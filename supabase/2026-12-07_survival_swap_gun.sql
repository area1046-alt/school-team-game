-- 2026-12-07: 🎳 볼링(bowl) · 🔨 멀리 날리기(throw) · 🔫 딱총 서바이벌(gun) · 🔀 점수 바꾸기(swap) · 🏆 서바이벌 모드
insert into stg_game_limits(game_id, per_sec, max_abs, mode) values ('bowl', 4, null, 'individual'), ('throw', null, 1500, 'individual'), ('gun', null, 200000, 'individual'), ('swap', null, 100000, 'individual')
  on conflict (game_id) do nothing;

-- 🏆 서바이벌 모드: 탈락한 학생 (게임 결과가 취소되면 그 게임의 탈락도 되돌려요)
create table if not exists stg_out (
  event_id uuid not null references stg_events(id) on delete cascade,
  participant_id uuid not null references stg_participants(id) on delete cascade,
  session_id uuid references stg_sessions(id) on delete cascade,
  ord int not null, at timestamptz not null default now(),
  primary key (event_id, participant_id));
alter table stg_out enable row level security;

create or replace function public.stg_survival_on(p_event uuid) returns boolean language sql stable security definer set search_path to 'public'
as $f$ select coalesce((select (settings->>'survival')::boolean from stg_events where id = p_event), false) $f$;

-- 확정된 게임마다: 아직 남은 학생 중 꼴등(기록을 안 낸 학생이 있으면 그 학생들)이 탈락. 모두가 꼴등이면(전원 동점) 아무도 탈락하지 않아요
create or replace function public.stg_survival_apply(p_session uuid) returns jsonb language plpgsql security definer set search_path to 'public'
as $f$
declare s stg_sessions; nrem int; nlos int; o int; out jsonb;
begin
  select * into s from stg_sessions where id = p_session; if not found then raise exception 'no_session'; end if;
  perform stg_owner_check(s.event_id);
  delete from stg_out where session_id = p_session;
  if not stg_survival_on(s.event_id) or s.status <> 'confirmed' or s.mode = 'team' or s.game_id = 'swap' then return '[]'::jsonb; end if;
  create temp table if not exists _sv(pid uuid, sc numeric) on commit drop; delete from _sv;
  insert into _sv select p.id, (select max(r.score) from stg_results r where r.session_id = s.id and r.participant_id = p.id and r.status in ('ok','approved'))
    from stg_participants p where p.event_id = s.event_id and not exists(select 1 from stg_out x where x.event_id = s.event_id and x.participant_id = p.id);
  select count(*) into nrem from _sv; if nrem <= 1 then return '[]'::jsonb; end if;
  if exists(select 1 from _sv where sc is null) then delete from _sv where sc is not null; else delete from _sv where sc > (select min(sc) from _sv); end if;
  select count(*) into nlos from _sv; if nlos = 0 or nlos >= nrem then return '[]'::jsonb; end if;
  select coalesce(max(ord), 0) + 1 into o from stg_out where event_id = s.event_id;
  insert into stg_out(event_id, participant_id, session_id, ord) select s.event_id, pid, s.id, o from _sv;
  select coalesce(jsonb_agg(p.nickname), '[]') into out from _sv v join stg_participants p on p.id = v.pid;
  return out;
end $f$;

create or replace function public.stg_survival_undo(p_session uuid) returns void language plpgsql security definer set search_path to 'public'
as $f$ declare s stg_sessions; begin select * into s from stg_sessions where id = p_session; perform stg_owner_check(s.event_id); delete from stg_out where session_id = p_session; end $f$;

-- 누구나 볼 수 있는 서바이벌 현황 (전광판·학생 폰)
create or replace function public.stg_survival_state(p_code text) returns jsonb language plpgsql stable security definer set search_path to 'public'
as $f$
declare e stg_events; n int; l int;
begin
  select * into e from stg_events where code = p_code and deleted_at is null; if not found then return null; end if;
  if not stg_survival_on(e.id) then return jsonb_build_object('on', false); end if;
  select count(*) into n from stg_participants where event_id = e.id;
  select count(*) into l from stg_out where event_id = e.id;
  return jsonb_build_object('on', true, 'total', n, 'left', n - l,
    'out', (select coalesce(jsonb_agg(jsonb_build_object('pid', o.participant_id, 'n', p.nickname, 'ord', o.ord, 'sid', o.session_id) order by o.ord desc, p.nickname), '[]') from stg_out o join stg_participants p on p.id = o.participant_id where o.event_id = e.id),
    'winner', case when n - l = 1 and n > 1 then (select p.nickname from stg_participants p where p.event_id = e.id and not exists(select 1 from stg_out o where o.event_id = e.id and o.participant_id = p.id) limit 1) end);
end $f$;

-- 🔫 딱총 서바이벌 결과: 진행자 화면이 계산한 순위 점수를 저장
create or replace function public.stg_gun_result(p_session uuid, p_rows jsonb) returns void language plpgsql security definer set search_path to 'public'
as $f$
declare s stg_sessions;
begin
  select * into s from stg_sessions where id = p_session; if not found then raise exception 'no_session'; end if;
  perform stg_owner_check(s.event_id);
  if s.game_id <> 'gun' then raise exception 'bad_game'; end if;
  insert into stg_results(session_id, event_id, participant_id, team_idx, score, raw_score, label, status)
  select s.id, s.event_id, p.id, p.team_idx, greatest(0, least(200000, (r->>'score')::int)), (r->>'score')::int, left(coalesce(r->>'label', ''), 60), 'ok'
  from jsonb_array_elements(coalesce(p_rows, '[]')) r join stg_participants p on p.id = (r->>'pid')::uuid and p.event_id = s.event_id
  on conflict (session_id, participant_id) do update set score = excluded.score, raw_score = excluded.raw_score, label = excluded.label, status = 'ok';
end $f$;

-- 🔀 점수 바꾸기: 행사 누적 점수를 바꿔요. 바꾼 만큼을 이 게임의 점수(+/-)로 기록해서, [결과 취소]하면 원래대로 돌아와요
create or replace function public.stg_swap_roll(p_session uuid) returns jsonb language plpgsql security definer set search_path to 'public'
as $f$
declare s stg_sessions; multi boolean; kind text; n int; items jsonb; ia int; ib int; out jsonb;
begin
  select * into s from stg_sessions where id = p_session; if not found then raise exception 'no_session'; end if;
  perform stg_owner_check(s.event_id);
  if s.game_id <> 'swap' then raise exception 'bad_game'; end if;
  if jsonb_typeof(s.content) = 'object' and s.content ? 'swap' then return s.content->'swap'; end if;
  if s.status not in ('playing','paused') then raise exception 'bad_status'; end if;
  select count(*) > 1 into multi from stg_teams where event_id = s.event_id;
  create temp table if not exists _sw(k text, nm text, tot numeric, rn int, nt numeric) on commit drop; delete from _sw;
  if multi then
    insert into _sw(k, nm, tot) select t.idx::text, t.name,
      coalesce((select sum(ts.points) from stg_team_scores ts join stg_sessions ss on ss.id = ts.session_id where ts.event_id = s.event_id and ts.team_idx = t.idx and ss.status = 'confirmed'), 0)
      + coalesce((select sum(a.delta) from stg_score_audit a where a.event_id = s.event_id and a.team_idx = t.idx), 0)
      from stg_teams t where t.event_id = s.event_id;
  else
    insert into _sw(k, nm, tot) select p.id::text, p.nickname,
      coalesce((select sum(sp.pts) from stg_sessions ss cross join lateral stg_session_pts(ss.id) sp where ss.event_id = s.event_id and ss.status = 'confirmed' and sp.participant_id = p.id), 0)
      from stg_participants p where p.event_id = s.event_id and not exists(select 1 from stg_out o where o.event_id = s.event_id and o.participant_id = p.id);
  end if;
  update _sw z set rn = q.r from (select k, row_number() over (order by tot desc, random()) r from _sw) q where q.k = z.k;
  select count(*) into n from _sw; if n < 2 then raise exception 'too_few'; end if;
  kind := (array['top_bottom','pair','rotate'])[1 + floor(random() * (case when n >= 3 then 3 else 2 end))::int];
  if kind = 'top_bottom' and (select max(tot) = min(tot) from _sw) then kind := 'pair'; end if;
  update _sw set nt = tot;
  if kind = 'top_bottom' then
    update _sw z set nt = (select tot from _sw where rn = n) where rn = 1; update _sw z set nt = (select tot from _sw where rn = 1) where rn = n;
  elsif kind = 'pair' then
    ia := 1 + floor(random() * n)::int; ib := 1 + floor(random() * (n - 1))::int; if ib >= ia then ib := ib + 1; end if;
    update _sw z set nt = case when rn = ia then (select tot from _sw where rn = ib) else (select tot from _sw where rn = ia) end where rn in (ia, ib);
  else -- rotate: 모두 한 칸씩 위 사람 점수 ← 아래 사람 점수, 꼴등은 1등 점수
    update _sw z set nt = coalesce((select tot from _sw y where y.rn = z.rn + 1), (select tot from _sw where rn = 1));
  end if;
  select jsonb_agg(jsonb_build_object('k', k, 'n', nm, 'b', tot, 'a', nt, 'r', rn) order by rn) into items from _sw;
  out := jsonb_build_object('kind', kind, 'multi', multi, 'items', items, 'at', floor(extract(epoch from clock_timestamp()) * 1000));
  update stg_sessions set content = coalesce(case when jsonb_typeof(content) = 'object' then content end, '{}'::jsonb) || jsonb_build_object('swap', out) where id = s.id;
  if not multi then
    insert into stg_results(session_id, event_id, participant_id, team_idx, score, raw_score, label, status)
    select s.id, s.event_id, p.id, p.team_idx, (z.nt - z.tot)::int, (z.nt - z.tot)::int, left('점수 바꾸기 ' || z.tot || '→' || z.nt, 60), 'ok'
    from _sw z join stg_participants p on p.id = z.k::uuid where z.nt <> z.tot
    on conflict (session_id, participant_id) do update set score = excluded.score, raw_score = excluded.raw_score, label = excluded.label, status = 'ok';
  end if;
  return out;
end $f$;

-- 점수 계산: 점수 바꾸기는 바뀐 만큼(+/-)이 그대로 개인 누적에, 모둠전이면 모둠 누적에 더해져요
CREATE OR REPLACE FUNCTION public.stg_session_pts(p_session uuid)
 RETURNS TABLE(participant_id uuid, pts numeric, bonus integer) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  with k as (
    select r.participant_id, r.score, ss.game_id,
           count(*) over () n, rank() over (order by r.score desc) rk, row_number() over (order by r.score desc) rn
    from stg_results r join stg_sessions ss on ss.id = r.session_id
    where r.session_id = p_session and r.status in ('ok','approved')),
  t as (select max(score) filter (where rn = 1) s1, max(score) filter (where rn = 2) s2, min(score) sl, count(*) n, count(*) filter (where rk = 1) n1, max(game_id) g from k),
  b as (select case
      when t.g in ('luck', 'swap') or t.n1 <> 1 or t.n < 2 or t.s1 <= t.s2 then 0
      when t.n >= 3 and t.s2 > t.sl then case when (t.s1 - t.s2) >= 2 * (t.s2 - t.sl) then 2 when (t.s1 - t.s2) >= (t.s2 - t.sl) then 1 else 0 end
      else case when t.s2 <= 0 or t.s1 >= t.s2 * 2 then 2 when t.s1 >= t.s2 * 1.5 then 1 else 0 end end bn from t)
  select k.participant_id,
         (case when k.game_id in ('luck', 'swap') then k.score else k.n - k.rk + 1 end) + (case when k.rk = 1 then b.bn else 0 end),
         case when k.rk = 1 then b.bn else 0 end
  from k cross join b
$function$;

CREATE OR REPLACE FUNCTION public.stg_recalc(p_session uuid, p_team_raw jsonb DEFAULT NULL::jsonb)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare s stg_sessions; v1 numeric; v2 numeric; n1 int; bn int := 0;
begin
  select * into s from stg_sessions where id = p_session;
  delete from stg_team_scores where session_id = p_session;
  if s.game_id = 'swap' then -- 모둠전: 모둠 누적 점수를 바꾼 만큼을 그대로
    if jsonb_typeof(s.content) = 'object' and (s.content->'swap'->>'multi')::boolean then
      insert into stg_team_scores(session_id, event_id, team_idx, value, n, rank, points, bonus)
      select p_session, s.event_id, (i->>'k')::int, (i->>'a')::numeric, 1, (i->>'r')::int, (i->>'a')::numeric - (i->>'b')::numeric, 0
      from jsonb_array_elements(s.content->'swap'->'items') i where exists(select 1 from stg_teams t where t.event_id = s.event_id and t.idx = (i->>'k')::int);
    end if;
    return;
  end if;
  if s.mode = 'team' then
    insert into stg_team_scores(session_id, event_id, team_idx, value, n, rank, points)
    select p_session, s.event_id, x.k::int, x.v::numeric, 1, rank() over (order by x.v::numeric desc), 0
    from jsonb_each_text(coalesce(p_team_raw,'{}')) x(k, v)
    where exists(select 1 from stg_teams t where t.event_id = s.event_id and t.idx = x.k::int);
  else
    insert into stg_team_scores(session_id, event_id, team_idx, value, n, rank, points)
    select p_session, s.event_id, team_idx, v, n, rank() over (order by v desc), 0 from (
      select team_idx, case s.agg when 'sum' then sum(score)::numeric when 'max' then max(score)::numeric else avg(score) end v, count(*) n
      from stg_results where session_id = p_session and status in ('ok','approved') group by team_idx) q;
  end if;
  update stg_team_scores ts set points = (select count(*) from stg_team_scores z where z.session_id = p_session) - ts.rank + 1, bonus = 0 where ts.session_id = p_session;
  select count(*) into n1 from stg_team_scores where session_id = p_session and rank = 1;
  if n1 = 1 then
    select value into v1 from stg_team_scores where session_id = p_session and rank = 1;
    select max(value) into v2 from stg_team_scores where session_id = p_session and rank > 1;
    if v2 is not null and v1 > 0 then
      if v2 <= 0 or v1 >= v2 * 2 then bn := 2; elsif v1 >= v2 * 1.5 then bn := 1; end if;
      if bn > 0 then update stg_team_scores set bonus = bn, points = points + bn where session_id = p_session and rank = 1; end if;
    end if;
  end if;
end $function$;

-- 결과 취소하면 그 게임의 서바이벌 탈락도 되돌려요
CREATE OR REPLACE FUNCTION public.stg_cancel(p_session uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare s stg_sessions;
begin
  select * into s from stg_sessions where id = p_session; perform stg_owner_check(s.event_id);
  delete from stg_team_scores where session_id = p_session;
  delete from stg_out where session_id = p_session;
  update stg_sessions set status = 'cancelled' where id = p_session;
  update stg_events set stage = jsonb_build_object('view','lobby') where id = s.event_id;
end $function$;

CREATE OR REPLACE FUNCTION public.stg_submit(p_token uuid, p_session uuid, p_score integer, p_label text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare p stg_participants; s stg_sessions; l stg_game_limits; cap numeric; el numeric; v_score int := p_score; v_st text := 'ok';
begin
  select * into p from stg_participants where token = p_token;
  if not found then raise exception 'no_player'; end if;
  select * into s from stg_sessions where id = p_session and event_id = p.event_id;
  if not found then raise exception 'no_session'; end if;
  if s.mode = 'team' then raise exception 'team_game'; end if;
  if s.game_id in ('luck', 'vs', 'gun', 'swap') then return jsonb_build_object('ok',false,'why','server_only'); end if;
  if exists(select 1 from stg_out o where o.event_id = s.event_id and o.participant_id = p.id) and stg_survival_on(s.event_id) then return jsonb_build_object('ok',false,'why','out'); end if;
  if s.status not in ('playing','paused') then return jsonb_build_object('ok',false,'why','closed'); end if;
  if now() < s.started_at - interval '2 seconds' then return jsonb_build_object('ok',false,'why','too_early'); end if;
  if s.status = 'playing' and now() > s.ends_at + interval '20 seconds' then return jsonb_build_object('ok',false,'why','too_late'); end if;
  if v_score is null then return jsonb_build_object('ok',false,'why','bad'); end if;
  select * into l from stg_game_limits where game_id = s.game_id;
  cap := coalesce(l.max_abs, ceil(l.per_sec * s.duration) + 5);
  if l.max_abs is null and l.per_sec is not null and s.status = 'playing' then
    el := greatest(0, extract(epoch from (now() - s.started_at)));
    cap := least(cap, ceil(l.per_sec * (el + 3)) + 5);
  end if;
  if cap is not null and (v_score > cap or v_score < -cap) then
    v_score := greatest(-cap, least(cap, v_score))::int; v_st := 'hold';
  end if;
  insert into stg_results(session_id, event_id, participant_id, team_idx, score, raw_score, label, status)
    values (s.id, s.event_id, p.id, p.team_idx, v_score, p_score, left(coalesce(p_label,''),60), v_st)
    on conflict (session_id, participant_id) do nothing;
  if not found then return jsonb_build_object('ok',false,'why','duplicate'); end if;
  return jsonb_build_object('ok',true,'hold', v_st = 'hold');
end $function$;

revoke all on function public.stg_survival_on(uuid) from public;
revoke all on function public.stg_survival_apply(uuid) from public;
revoke all on function public.stg_survival_undo(uuid) from public;
revoke all on function public.stg_survival_state(text) from public;
revoke all on function public.stg_gun_result(uuid, jsonb) from public;
revoke all on function public.stg_swap_roll(uuid) from public;
grant execute on function public.stg_survival_state(text) to anon, authenticated;
grant execute on function public.stg_survival_apply(uuid) to authenticated;
grant execute on function public.stg_survival_undo(uuid) to authenticated;
grant execute on function public.stg_gun_result(uuid, jsonb) to authenticated;
grant execute on function public.stg_swap_roll(uuid) to authenticated;
