-- 2026-12-11 투표형 게임 수정
-- ① 눈치 합계 21: 1~5를 저장 못 하던 오류 (선택 칸이 0·1만 받았어요)
alter table stg_bal_picks drop constraint if exists stg_bal_picks_choice_check;
alter table stg_bal_picks add constraint stg_bal_picks_choice_check check (choice between 0 and 5);

-- ② 시간표: 의리게임 설득 9초, 눈치 합계 의논 7초
create or replace function stg_vote_spec(p_game text) returns jsonb language sql immutable set search_path = public as $$ select case p_game
  when 'vs' then '{"T":11,"V":5,"L":19,"R":6,"lock":true}'::jsonb
  when 'loyal' then '{"T":9,"V":5,"L":17,"R":3,"lock":true}'::jsonb
  when 'sum21' then '{"T":7,"V":5,"L":16,"R":3,"lock":false}'::jsonb
  else null end $$;

-- ③ 눈치 합계 21 훼방꾼: 라운드마다 3명 이상 모둠에서 1명. 서버만 알아요 (학생은 자기 것만 물어볼 수 있어요)
create table if not exists stg_vote_roles (
  session_id uuid not null references stg_sessions(id) on delete cascade,
  participant_id uuid not null references stg_participants(id) on delete cascade,
  round int not null check (round between 0 and 7),
  role text not null default 'troll',
  primary key (session_id, round, participant_id));
alter table stg_vote_roles enable row level security; -- 정책 없음 = 직접 읽기 금지, 함수로만

create or replace function stg_vote_meta(p_session uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare s stg_sessions; m jsonb; sp jsonb;
begin
  select * into s from stg_sessions where id = p_session; if not found then raise exception 'no_session'; end if;
  perform stg_owner_check(s.event_id);
  if jsonb_typeof(s.content) = 'object' and s.content ? 'vmeta' then return s.content->'vmeta'; end if;
  select coalesce(jsonb_object_agg(team::text, n), '{}'::jsonb) into m from (
    select p.team_idx team, count(*) n from stg_participants p where p.event_id = s.event_id
      and p.last_seen > s.started_at - interval '20 minutes'
      and not exists(select 1 from stg_out o where o.event_id = s.event_id and o.participant_id = p.id) group by p.team_idx) q;
  if s.game_id = 'sum21' then sp := stg_vote_spec(s.game_id);
    with vm as (select p.id pid, p.team_idx team from stg_participants p where p.event_id = s.event_id
        and p.last_seen > s.started_at - interval '20 minutes'
        and not exists(select 1 from stg_out o where o.event_id = s.event_id and o.participant_id = p.id)),
      big as (select team from vm group by team having count(*) >= 3)
    insert into stg_vote_roles(session_id, participant_id, round)
    select s.id, x.pid, g from generate_series(0, (sp->>'R')::int - 1) g
      cross join lateral (select distinct on (vm.team) vm.team, vm.pid from vm where vm.team in (select team from big) order by vm.team, random() + g * 0) x
    on conflict do nothing; end if;
  m := jsonb_build_object('m', m);
  update stg_sessions set content = coalesce(case when jsonb_typeof(content) = 'object' then content end, '{}'::jsonb) || jsonb_build_object('vmeta', m) where id = s.id;
  return m;
end $$;

-- 학생: 내가 훼방꾼인 라운드 (자기 것만)
create or replace function stg_vote_role(p_token uuid, p_session uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p stg_participants; s stg_sessions;
begin
  select * into p from stg_participants where token = p_token; if not found then raise exception 'no_player'; end if;
  select * into s from stg_sessions where id = p_session and event_id = p.event_id; if not found then raise exception 'no_session'; end if;
  if not (jsonb_typeof(s.content) = 'object' and s.content ? 'vmeta') then return jsonb_build_object('ready', false); end if;
  return jsonb_build_object('ready', true, 'troll', coalesce((select jsonb_agg(round order by round) from stg_vote_roles where session_id = s.id and participant_id = p.id), '[]'::jsonb));
end $$;
grant execute on function stg_vote_role(uuid, uuid) to anon, authenticated;

create or replace function stg_vote_score(p_session uuid) returns void language plpgsql security definer set search_path = public as $$
declare s stg_sessions; sp jsonb; meta jsonb;
begin
  select * into s from stg_sessions where id = p_session; if not found then raise exception 'no_session'; end if;
  perform stg_owner_check(s.event_id); sp := stg_vote_spec(s.game_id);
  if s.game_id = 'loyal' then
    with t as (select round, count(*) n, count(*) filter (where choice = 1) b from stg_bal_picks where session_id = s.id group by round),
    sc as (select k.participant_id, sum(case when t.b = 0 then 3 when t.b::numeric / t.n < .25 then (case when k.choice = 1 then 2 else 1 end) else (case when k.choice = 1 then 1 else 0 end) end)::int v
           from stg_bal_picks k join t on t.round = k.round where k.session_id = s.id group by k.participant_id)
    insert into stg_results(session_id, event_id, participant_id, team_idx, score, raw_score, label, status)
    select s.id, s.event_id, sc.participant_id, p.team_idx, sc.v, sc.v, sc.v || '점', 'ok' from sc join stg_participants p on p.id = sc.participant_id
    on conflict (session_id, participant_id) do update set score = excluded.score, raw_score = excluded.raw_score, label = excluded.label, status = 'ok';
  elsif s.game_id = 'sum21' then
    meta := coalesce(s.content->'vmeta'->'m', '{}'::jsonb);
    with who as (select distinct participant_id from stg_bal_picks where session_id = s.id union select participant_id from stg_vote_roles where session_id = s.id),
    tm as (select distinct p.team_idx from who join stg_participants p on p.id = who.participant_id),
    rr as (select tm.team_idx, g as round,
             coalesce((select sum(b.choice) from stg_bal_picks b join stg_participants p on p.id = b.participant_id where b.session_id = s.id and b.round = g and p.team_idx = tm.team_idx), 0) sm,
             stg_sum_target(stg_sum_base(s.seed, g), coalesce((meta->>(tm.team_idx::text))::int, 6)) tg
           from tm cross join generate_series(0, (sp->>'R')::int - 1) g),
    rp as (select team_idx, round, case when abs(sm - tg) = 0 then 5 when abs(sm - tg) <= 2 then 2 else 0 end pts, sm, tg from rr),
    pt as (select team_idx, sum(pts)::int v, string_agg(sm || '/' || tg, ' ' order by round) lab from rp group by team_idx),
    tb as (select v.participant_id, (count(*) * 4)::int bonus from stg_vote_roles v join stg_participants p on p.id = v.participant_id
             join rp on rp.team_idx = p.team_idx and rp.round = v.round where v.session_id = s.id and rp.pts = 0 group by v.participant_id)
    insert into stg_results(session_id, event_id, participant_id, team_idx, score, raw_score, label, status)
    select s.id, s.event_id, p.id, p.team_idx, pt.v + coalesce(tb.bonus, 0), pt.v + coalesce(tb.bonus, 0),
      left('모둠 ' || pt.v || '점 (' || pt.lab || ')' || case when tb.bonus > 0 then ' +훼방 ' || tb.bonus else '' end, 60), 'ok'
    from who join stg_participants p on p.id = who.participant_id join pt on pt.team_idx = p.team_idx left join tb on tb.participant_id = p.id
    on conflict (session_id, participant_id) do update set score = excluded.score, raw_score = excluded.raw_score, label = excluded.label, status = 'ok';
  else raise exception 'bad_game'; end if;
end $$;

-- ④ 밸런스 게임: 가운데 2문제는 '소수파 승리' (JS TB.balMin과 같은 계산: 2·3번 중 하나, 4·5번 중 하나)
create or replace function stg_bal_score(p_session uuid) returns void language plpgsql security definer set search_path = public as $$
declare s stg_sessions; m1 int; m2 int;
begin
  select * into s from stg_sessions where id = p_session; if not found then raise exception 'no_session'; end if;
  perform stg_owner_check(s.event_id);
  if s.game_id <> 'vs' then raise exception 'bad_game'; end if;
  m1 := 1 + (abs(s.seed::bigint) % 2)::int; m2 := 3 + ((abs(s.seed::bigint) / 2) % 2)::int;
  with t as (select round, count(*) filter (where choice = 0) a, count(*) filter (where choice = 1) b from stg_bal_picks where session_id = s.id group by round),
  m as (select round, case when a = b then -1
      when round in (m1, m2) then (case when a = 0 or b = 0 then -2 when a < b then 0 else 1 end)
      when a > b then 0 else 1 end w from t),
  sc as (select k.participant_id, count(*) filter (where m.w = -1 or m.w = k.choice)::int n from stg_bal_picks k join m on m.round = k.round where k.session_id = s.id group by k.participant_id)
  insert into stg_results(session_id, event_id, participant_id, team_idx, score, raw_score, label, status)
  select s.id, s.event_id, sc.participant_id, p.team_idx, sc.n, sc.n, sc.n || '번 승리', 'ok'
  from sc join stg_participants p on p.id = sc.participant_id
  on conflict (session_id, participant_id) do update set score = excluded.score, raw_score = excluded.raw_score, label = excluded.label, status = 'ok';
end $$;
