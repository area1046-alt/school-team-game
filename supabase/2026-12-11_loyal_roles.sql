-- 2026-12-11 의리게임 비밀 역할: 🐍 밀정(배신 25% 이상이면 +4), 🔍 정보원(투표 중 배신 수를 실시간으로 봄). 라운드마다 10명당 1명씩
create or replace function stg_vote_meta(p_session uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare s stg_sessions; m jsonb; sp jsonb; k int; nall int;
begin
  select * into s from stg_sessions where id = p_session; if not found then raise exception 'no_session'; end if;
  perform stg_owner_check(s.event_id);
  if jsonb_typeof(s.content) = 'object' and s.content ? 'vmeta' then return s.content->'vmeta'; end if;
  select coalesce(jsonb_object_agg(team::text, n), '{}'::jsonb), coalesce(sum(n), 0) into m, nall from (
    select p.team_idx team, count(*) n from stg_participants p where p.event_id = s.event_id
      and p.last_seen > s.started_at - interval '20 minutes'
      and not exists(select 1 from stg_out o where o.event_id = s.event_id and o.participant_id = p.id) group by p.team_idx) q;
  sp := stg_vote_spec(s.game_id);
  if s.game_id = 'sum21' then
    with vm as (select p.id pid, p.team_idx team from stg_participants p where p.event_id = s.event_id
        and p.last_seen > s.started_at - interval '20 minutes'
        and not exists(select 1 from stg_out o where o.event_id = s.event_id and o.participant_id = p.id)),
      big as (select team from vm group by team having count(*) >= 3)
    insert into stg_vote_roles(session_id, participant_id, round)
    select s.id, x.pid, g from generate_series(0, (sp->>'R')::int - 1) g
      cross join lateral (select distinct on (vm.team) vm.team, vm.pid from vm where vm.team in (select team from big) order by vm.team, random() + g * 0) x
    on conflict do nothing;
  elsif s.game_id = 'loyal' and nall >= 4 then
    k := greatest(1, round(nall / 10.0))::int;
    with vm as (select p.id pid from stg_participants p where p.event_id = s.event_id
        and p.last_seen > s.started_at - interval '20 minutes'
        and not exists(select 1 from stg_out o where o.event_id = s.event_id and o.participant_id = p.id))
    insert into stg_vote_roles(session_id, participant_id, round, role)
    select s.id, x.pid, g, case when x.rn <= k then 'mole' else 'info' end from generate_series(0, (sp->>'R')::int - 1) g
      cross join lateral (select vm.pid, row_number() over (order by random() + g * 0) rn from vm) x where x.rn <= 2 * k
    on conflict do nothing;
  end if;
  m := jsonb_build_object('m', m);
  update stg_sessions set content = coalesce(case when jsonb_typeof(content) = 'object' then content end, '{}'::jsonb) || jsonb_build_object('vmeta', m) where id = s.id;
  return m;
end $$;

-- 학생: 내 역할 (자기 것만). troll = 눈치 합계 훼방꾼 라운드, roles = {라운드: 역할}
create or replace function stg_vote_role(p_token uuid, p_session uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p stg_participants; s stg_sessions;
begin
  select * into p from stg_participants where token = p_token; if not found then raise exception 'no_player'; end if;
  select * into s from stg_sessions where id = p_session and event_id = p.event_id; if not found then raise exception 'no_session'; end if;
  if not (jsonb_typeof(s.content) = 'object' and s.content ? 'vmeta') then return jsonb_build_object('ready', false); end if;
  return jsonb_build_object('ready', true,
    'troll', coalesce((select jsonb_agg(round order by round) from stg_vote_roles where session_id = s.id and participant_id = p.id and role = 'troll'), '[]'::jsonb),
    'roles', coalesce((select jsonb_object_agg(round::text, role) from stg_vote_roles where session_id = s.id and participant_id = p.id), '{}'::jsonb));
end $$;

-- 🔍 정보원: 이번 라운드 투표 중에만, 지금까지 배신 수·투표 수를 알려 줘요 (정보원이 아니면 거절)
create or replace function stg_loyal_peek(p_token uuid, p_session uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p stg_participants; s stg_sessions; sp jsonb; el numeric; r int; off numeric;
begin
  select * into p from stg_participants where token = p_token; if not found then raise exception 'no_player'; end if;
  select * into s from stg_sessions where id = p_session and event_id = p.event_id; if not found then raise exception 'no_session'; end if;
  if s.game_id <> 'loyal' or s.status <> 'playing' then return jsonb_build_object('ok', false); end if;
  sp := stg_vote_spec('loyal'); el := extract(epoch from (now() - s.started_at)); if el < 0 then return jsonb_build_object('ok', false); end if;
  r := floor(el / (sp->>'L')::numeric)::int; off := el - r * (sp->>'L')::numeric;
  if r >= (sp->>'R')::int or off < (sp->>'T')::numeric - .5 or off > (sp->>'T')::numeric + (sp->>'V')::numeric + .5 then return jsonb_build_object('ok', false, 'why', 'phase'); end if;
  if not exists(select 1 from stg_vote_roles where session_id = s.id and participant_id = p.id and round = r and role = 'info') then return jsonb_build_object('ok', false, 'why', 'role'); end if;
  return jsonb_build_object('ok', true, 'r', r, 'n', (select count(*) from stg_bal_picks where session_id = s.id and round = r), 'b', (select count(*) from stg_bal_picks where session_id = s.id and round = r and choice = 1));
end $$;
grant execute on function stg_loyal_peek(uuid, uuid) to anon, authenticated;

-- 의리게임 채점: 기존 규칙 + 🐍 밀정 보너스(그 라운드 배신 25% 이상이면 +4, 밀정이 투표를 안 해도)
create or replace function stg_vote_score(p_session uuid) returns void language plpgsql security definer set search_path = public as $$
declare s stg_sessions; sp jsonb; meta jsonb;
begin
  select * into s from stg_sessions where id = p_session; if not found then raise exception 'no_session'; end if;
  perform stg_owner_check(s.event_id); sp := stg_vote_spec(s.game_id);
  if s.game_id = 'loyal' then
    with t as (select round, count(*) n, count(*) filter (where choice = 1) b from stg_bal_picks where session_id = s.id group by round),
    base as (select k.participant_id, sum(case when t.b = 0 then 3 when t.b::numeric / t.n < .25 then (case when k.choice = 1 then 2 else 1 end) else (case when k.choice = 1 then 1 else 0 end) end)::int v
           from stg_bal_picks k join t on t.round = k.round where k.session_id = s.id group by k.participant_id),
    mb as (select v.participant_id, (count(*) * 4)::int bonus from stg_vote_roles v join t on t.round = v.round where v.session_id = s.id and v.role = 'mole' and t.n > 0 and t.b::numeric / t.n >= .25 group by v.participant_id),
    who as (select participant_id from base union select participant_id from mb),
    sc as (select who.participant_id, coalesce(base.v, 0) + coalesce(mb.bonus, 0) v, coalesce(mb.bonus, 0) bonus from who left join base using (participant_id) left join mb using (participant_id))
    insert into stg_results(session_id, event_id, participant_id, team_idx, score, raw_score, label, status)
    select s.id, s.event_id, sc.participant_id, p.team_idx, sc.v, sc.v, sc.v || '점' || case when sc.bonus > 0 then ' (+밀정 ' || sc.bonus || ')' else '' end, 'ok' from sc join stg_participants p on p.id = sc.participant_id
    on conflict (session_id, participant_id) do update set score = excluded.score, raw_score = excluded.raw_score, label = excluded.label, status = 'ok';
  elsif s.game_id = 'sum21' then
    meta := coalesce(s.content->'vmeta'->'m', '{}'::jsonb);
    with who as (select distinct participant_id from stg_bal_picks where session_id = s.id union select participant_id from stg_vote_roles where session_id = s.id and role = 'troll'),
    tm as (select distinct p.team_idx from who join stg_participants p on p.id = who.participant_id),
    rr as (select tm.team_idx, g as round,
             coalesce((select sum(b.choice) from stg_bal_picks b join stg_participants p on p.id = b.participant_id where b.session_id = s.id and b.round = g and p.team_idx = tm.team_idx), 0) sm,
             stg_sum_target(stg_sum_base(s.seed, g), coalesce((meta->>(tm.team_idx::text))::int, 6)) tg
           from tm cross join generate_series(0, (sp->>'R')::int - 1) g),
    rp as (select team_idx, round, case when abs(sm - tg) = 0 then 5 when abs(sm - tg) <= 2 then 2 else 0 end pts, sm, tg from rr),
    pt as (select team_idx, sum(pts)::int v, string_agg(sm || '/' || tg, ' ' order by round) lab from rp group by team_idx),
    tb as (select v.participant_id, (count(*) * 4)::int bonus from stg_vote_roles v join stg_participants p on p.id = v.participant_id
             join rp on rp.team_idx = p.team_idx and rp.round = v.round where v.session_id = s.id and v.role = 'troll' and rp.pts = 0 group by v.participant_id)
    insert into stg_results(session_id, event_id, participant_id, team_idx, score, raw_score, label, status)
    select s.id, s.event_id, p.id, p.team_idx, pt.v + coalesce(tb.bonus, 0), pt.v + coalesce(tb.bonus, 0),
      left('모둠 ' || pt.v || '점 (' || pt.lab || ')' || case when tb.bonus > 0 then ' +훼방 ' || tb.bonus else '' end, 60), 'ok'
    from who join stg_participants p on p.id = who.participant_id join pt on pt.team_idx = p.team_idx left join tb on tb.participant_id = p.id
    on conflict (session_id, participant_id) do update set score = excluded.score, raw_score = excluded.raw_score, label = excluded.label, status = 'ok';
  else raise exception 'bad_game'; end if;
end $$;
update stg_game_limits set max_abs = 21 where game_id = 'loyal';
