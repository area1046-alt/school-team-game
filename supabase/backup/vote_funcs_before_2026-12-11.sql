-- 비밀 투표 공통 (밸런스 게임 vs · 의리게임 loyal · 눈치 합계 21 sum21)
-- 한 라운드 = 교실 설득(T초) → 폰 비밀 선택(V초) → 결과 공개. 시간표는 games.js의 TB.VOTE와 같아요
create or replace function public.stg_vote_spec(p_game text)
 returns jsonb language sql immutable set search_path to 'public'
as $f$ select case p_game
  when 'vs' then '{"T":11,"V":5,"L":19,"R":6,"lock":true}'::jsonb
  when 'loyal' then '{"T":13,"V":5,"L":21,"R":3,"lock":true}'::jsonb
  when 'sum21' then '{"T":15,"V":5,"L":24,"R":3,"lock":false}'::jsonb
  else null end $f$;

-- 합계 21 목표: 1라운드 21, 2·3라운드는 시드로 15~30 사이 다른 값 (games.js TB.sumBase와 같은 계산)
create or replace function public.stg_sum_base(p_seed bigint, p_r int)
 returns int language plpgsql immutable set search_path to 'public'
as $f$ declare L int[] := array[15,17,18,19,20,22,23,24,25,26,27,28,30]; a int; b int;
begin
  if p_r = 0 then return 21; end if;
  a := (abs(p_seed) % 13)::int; b := ((abs(p_seed) / 13) % 12)::int; if b >= a then b := b + 1; end if;
  return L[(case when p_r = 1 then a else b end) + 1];
end $f$;
-- 모둠 인원에 맞춘 목표 (6명 기준 값을 인원에 비례, 1~5로 만들 수 있는 범위 안)
create or replace function public.stg_sum_target(p_base int, p_m int)
 returns int language sql immutable set search_path to 'public'
as $f$ select case when p_m <= 1 then greatest(1, least(5, round(p_base / 6.0)::int))
  else greatest(p_m + 1, least(5 * p_m - 1, round(p_base * p_m / 6.0)::int)) end $f$;

-- 선택 보내기 (이름은 예전 그대로 stg_bal_pick: 폰 코드가 이 이름으로 불러요)
create or replace function public.stg_bal_pick(p_token uuid, p_session uuid, p_choice integer)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $f$
declare p stg_participants; s stg_sessions; sp jsonb; el numeric; r int; off numeric; t numeric; v numeric;
begin
  select * into p from stg_participants where token = p_token; if not found then raise exception 'no_player'; end if;
  select * into s from stg_sessions where id = p_session and event_id = p.event_id; if not found then raise exception 'no_session'; end if;
  sp := stg_vote_spec(s.game_id); if sp is null then raise exception 'bad_game'; end if;
  if s.status <> 'playing' then return jsonb_build_object('ok', false, 'why', 'closed'); end if;
  if (s.game_id = 'sum21' and p_choice not between 1 and 5) or (s.game_id <> 'sum21' and p_choice not in (0, 1)) then return jsonb_build_object('ok', false, 'why', 'bad'); end if;
  if exists(select 1 from stg_out o where o.event_id = s.event_id and o.participant_id = p.id) and stg_survival_on(s.event_id) then return jsonb_build_object('ok', false, 'why', 'out'); end if;
  el := extract(epoch from (now() - s.started_at)); if el < 0 then return jsonb_build_object('ok', false, 'why', 'too_early'); end if;
  r := floor(el / (sp->>'L')::numeric)::int; off := el - r * (sp->>'L')::numeric; t := (sp->>'T')::numeric; v := (sp->>'V')::numeric;
  if r >= (sp->>'R')::int or off > t + v + 0.4 then return jsonb_build_object('ok', false, 'why', 'closed'); end if;
  if off < t - 0.4 then return jsonb_build_object('ok', false, 'why', 'talk'); end if; -- 설득 시간에는 아직 못 골라요
  if (sp->>'lock')::boolean then
    insert into stg_bal_picks(session_id, participant_id, round, choice) values (s.id, p.id, r, p_choice) on conflict (session_id, participant_id, round) do nothing;
    if not found then return jsonb_build_object('ok', false, 'why', 'locked'); end if; -- 한 번 고르면 못 바꿔요
  else
    insert into stg_bal_picks(session_id, participant_id, round, choice) values (s.id, p.id, r, p_choice)
      on conflict (session_id, participant_id, round) do update set choice = excluded.choice, at = now(); -- 합계 21: 마지막 선택만
  end if;
  return jsonb_build_object('ok', true, 'r', r);
end $f$;

-- 밸런스 게임 집계 (라운드 수는 게임에 맞게)
create or replace function public.stg_bal_tally(p_session uuid)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $f$
declare s stg_sessions; out jsonb; sp jsonb;
begin
  select * into s from stg_sessions where id = p_session; if not found then raise exception 'no_session'; end if;
  perform stg_owner_check(s.event_id); sp := coalesce(stg_vote_spec(s.game_id), '{"R":8}'::jsonb);
  select jsonb_agg(jsonb_build_array(
      (select count(*) from stg_bal_picks b where b.session_id = s.id and b.round = g and b.choice = 0),
      (select count(*) from stg_bal_picks b where b.session_id = s.id and b.round = g and b.choice = 1)) order by g)
    into out from generate_series(0, (sp->>'R')::int - 1) g;
  return out;
end $f$;

-- 모둠 인원(합계 21 목표용): 처음 부를 때 정해서 세션에 적어 둬요 (점수 계산도 같은 값을 써요)
create or replace function public.stg_vote_meta(p_session uuid)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $f$
declare s stg_sessions; m jsonb;
begin
  select * into s from stg_sessions where id = p_session; if not found then raise exception 'no_session'; end if;
  perform stg_owner_check(s.event_id);
  if jsonb_typeof(s.content) = 'object' and s.content ? 'vmeta' then return s.content->'vmeta'; end if;
  select coalesce(jsonb_object_agg(team_idx::text, n), '{}'::jsonb) into m from (
    select p.team_idx, count(*) n from stg_participants p where p.event_id = s.event_id
      and p.last_seen > s.started_at - interval '20 minutes'
      and not exists(select 1 from stg_out o where o.event_id = s.event_id and o.participant_id = p.id)
    group by p.team_idx) q;
  m := jsonb_build_object('m', m);
  update stg_sessions set content = coalesce(case when jsonb_typeof(content) = 'object' then content end, '{}'::jsonb) || jsonb_build_object('vmeta', m) where id = s.id;
  return m;
end $f$;

-- 의리게임·합계 21 집계: 라운드마다 고른 사람 수, 선택별 인원, 모둠별 합 (공개는 진행자가 마감된 라운드만)
create or replace function public.stg_vote_tally(p_session uuid)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $f$
declare s stg_sessions; sp jsonb; out jsonb;
begin
  select * into s from stg_sessions where id = p_session; if not found then raise exception 'no_session'; end if;
  perform stg_owner_check(s.event_id); sp := stg_vote_spec(s.game_id); if sp is null then raise exception 'bad_game'; end if;
  select jsonb_agg(jsonb_build_object(
      'n', (select count(*) from stg_bal_picks b where b.session_id = s.id and b.round = g),
      'c', (select jsonb_agg((select count(*) from stg_bal_picks b where b.session_id = s.id and b.round = g and b.choice = k) order by k) from generate_series(0, 5) k),
      't', (select coalesce(jsonb_object_agg(team_idx::text, sm), '{}'::jsonb) from (select p.team_idx, sum(b.choice) sm from stg_bal_picks b join stg_participants p on p.id = b.participant_id where b.session_id = s.id and b.round = g group by p.team_idx) q)
    ) order by g) into out from generate_series(0, (sp->>'R')::int - 1) g;
  return out;
end $f$;

-- 의리게임·합계 21 점수 (진행자가 결과 확정 전에 불러요). 개인 선택은 결과 표시에 남기지 않아요
create or replace function public.stg_vote_score(p_session uuid)
 returns void language plpgsql security definer set search_path to 'public'
as $f$
declare s stg_sessions; sp jsonb; meta jsonb;
begin
  select * into s from stg_sessions where id = p_session; if not found then raise exception 'no_session'; end if;
  perform stg_owner_check(s.event_id); sp := stg_vote_spec(s.game_id);
  if s.game_id = 'loyal' then
    -- 라운드마다: 전원 의리 → 의리 +3 / 배신 25% 미만 → 의리 +1, 배신 +2 / 배신 25% 이상 → 의리 0, 배신 +1
    with t as (select round, count(*) n, count(*) filter (where choice = 1) b from stg_bal_picks where session_id = s.id group by round),
    sc as (select k.participant_id, sum(case when t.b = 0 then 3 when t.b::numeric / t.n < .25 then (case when k.choice = 1 then 2 else 1 end) else (case when k.choice = 1 then 1 else 0 end) end)::int v
           from stg_bal_picks k join t on t.round = k.round where k.session_id = s.id group by k.participant_id)
    insert into stg_results(session_id, event_id, participant_id, team_idx, score, raw_score, label, status)
    select s.id, s.event_id, sc.participant_id, p.team_idx, sc.v, sc.v, sc.v || '점', 'ok' from sc join stg_participants p on p.id = sc.participant_id
    on conflict (session_id, participant_id) do update set score = excluded.score, raw_score = excluded.raw_score, label = excluded.label, status = 'ok';
  elsif s.game_id = 'sum21' then
    meta := coalesce(s.content->'vmeta'->'m', '{}'::jsonb);
    -- 라운드마다 모둠 합(안 고른 사람 0)과 목표 비교: 정확히 → +5, ±2 이내 → +2. 그 판에 한 번이라도 고른 모둠원 모두 같은 모둠 점수
    with tm as (select distinct p.team_idx from stg_bal_picks b join stg_participants p on p.id = b.participant_id where b.session_id = s.id),
    rr as (select tm.team_idx, g as round,
             coalesce((select sum(b.choice) from stg_bal_picks b join stg_participants p on p.id = b.participant_id where b.session_id = s.id and b.round = g and p.team_idx = tm.team_idx), 0) sm,
             stg_sum_target(stg_sum_base(s.seed, g), coalesce((meta->>(tm.team_idx::text))::int, 6)) tg
           from tm cross join generate_series(0, (sp->>'R')::int - 1) g),
    pt as (select team_idx, sum(case when abs(sm - tg) = 0 then 5 when abs(sm - tg) <= 2 then 2 else 0 end)::int v, string_agg(sm || '/' || tg, ' ' order by round) lab from rr group by team_idx),
    who as (select distinct b.participant_id from stg_bal_picks b where b.session_id = s.id)
    insert into stg_results(session_id, event_id, participant_id, team_idx, score, raw_score, label, status)
    select s.id, s.event_id, p.id, p.team_idx, pt.v, pt.v, left('모둠 ' || pt.v || '점 (' || pt.lab || ')', 60), 'ok'
    from who join stg_participants p on p.id = who.participant_id join pt on pt.team_idx = p.team_idx
    on conflict (session_id, participant_id) do update set score = excluded.score, raw_score = excluded.raw_score, label = excluded.label, status = 'ok';
  else raise exception 'bad_game'; end if;
end $f$;

grant execute on function public.stg_vote_spec(text), public.stg_sum_base(bigint, int), public.stg_sum_target(int, int) to anon, authenticated;
revoke all on function public.stg_vote_meta(uuid), public.stg_vote_tally(uuid), public.stg_vote_score(uuid) from public, anon;
grant execute on function public.stg_vote_meta(uuid), public.stg_vote_tally(uuid), public.stg_vote_score(uuid) to authenticated;

-- 새 게임 점수 상한 (폰이 보내는 점수 검사용)
insert into stg_game_limits(game_id, per_sec, max_abs, mode) values
  ('burger', null, 800, 'individual'), ('recycle', null, 2000, 'individual'), ('bag', null, 800, 'individual'),
  ('mugung', null, 300, 'individual'), ('loyal', null, 9, 'individual'), ('sum21', null, 15, 'individual')
on conflict (game_id) do nothing;
update stg_game_limits set max_abs = 6 where game_id = 'vs';

-- 폰이 점수를 직접 보내지 않는 게임에 의리게임·합계 21 추가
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
  if s.game_id in ('luck', 'vs', 'gun', 'swap', 'loyal', 'sum21') then return jsonb_build_object('ok',false,'why','server_only'); end if;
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

-- stg_bal_score (12/11 소수파 문제 추가 전)
CREATE OR REPLACE FUNCTION public.stg_bal_score(p_session uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare s stg_sessions;
begin
  select * into s from stg_sessions where id = p_session; if not found then raise exception 'no_session'; end if;
  perform stg_owner_check(s.event_id);
  if s.game_id <> 'vs' then raise exception 'bad_game'; end if;
  with t as (select round, count(*) filter (where choice = 0) a, count(*) filter (where choice = 1) b from stg_bal_picks where session_id = s.id group by round),
  m as (select round, case when a > b then 0 when b > a then 1 else -1 end maj from t),
  sc as (select k.participant_id, count(*) filter (where m.maj = -1 or m.maj = k.choice)::int n from stg_bal_picks k join m on m.round = k.round where k.session_id = s.id group by k.participant_id)
  insert into stg_results(session_id, event_id, participant_id, team_idx, score, raw_score, label, status)
  select s.id, s.event_id, sc.participant_id, p.team_idx, sc.n, sc.n, sc.n || '번 다수파', 'ok'
  from sc join stg_participants p on p.id = sc.participant_id
  on conflict (session_id, participant_id) do update set score = excluded.score, raw_score = excluded.raw_score, label = excluded.label, status = 'ok';
end $function$;
