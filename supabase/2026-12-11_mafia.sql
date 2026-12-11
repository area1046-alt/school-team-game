-- 2026-12-11 🕶️ 마피아: 가면(동물) 이름으로만 지목·투표. 역할·밤 행동은 서버만 알고, 각자 자기 것만 조회
-- 시간표(초): 역할 확인 15 → [밤 25 · 아침 10 · 낮 토론 45 · 투표 15 · 처형 발표 8] × 최대 4일 (= 427초). JS TB.MF와 같아야 해요
create table if not exists stg_mafia_p (
  session_id uuid not null references stg_sessions(id) on delete cascade,
  participant_id uuid not null references stg_participants(id) on delete cascade,
  mask int not null, role text not null, alive boolean not null default true,
  died int, how text, hp int not null default 0, used boolean not null default false, contact boolean not null default false,
  primary key (session_id, participant_id), unique (session_id, mask));
create table if not exists stg_mafia_act (
  session_id uuid not null references stg_sessions(id) on delete cascade,
  participant_id uuid not null references stg_participants(id) on delete cascade,
  day int not null, kind text not null, target int not null, at timestamptz not null default now(),
  primary key (session_id, participant_id, day, kind));
create table if not exists stg_mafia_note (  -- 경찰·스파이가 밤에 알아낸 것 (본인만)
  session_id uuid not null references stg_sessions(id) on delete cascade,
  participant_id uuid not null references stg_participants(id) on delete cascade,
  day int not null, target int not null, info text not null,
  primary key (session_id, participant_id, day));
alter table stg_mafia_p enable row level security; alter table stg_mafia_act enable row level security; alter table stg_mafia_note enable row level security;

-- 지금 단계: 돌려주는 값 {ph, d, off}
create or replace function stg_mafia_ph(p_el numeric) returns jsonb language plpgsql immutable set search_path = public as $$
declare k numeric; d int; off numeric;
begin
  if p_el < 0 then return jsonb_build_object('ph','pre','d',0); end if;
  if p_el < 15 then return jsonb_build_object('ph','role','d',0); end if;
  d := floor((p_el - 15) / 103)::int; off := (p_el - 15) - d * 103;
  if d >= 4 then return jsonb_build_object('ph','end','d',3); end if;
  return jsonb_build_object('ph', case when off < 25 then 'night' when off < 35 then 'morning' when off < 80 then 'day' when off < 95 then 'vote' else 'exec' end, 'd', d, 'off', off);
end $$;

-- 공개 상태(content.mf) 다시 쓰기: 가면별 생존·사망 정보만 (역할은 기자 특종·처형 팀·끝난 뒤에만)
create or replace function stg_mafia_pub(p_session uuid, p_extra jsonb) returns void language plpgsql security definer set search_path = public as $$
declare masks jsonb; ca int; ma int;
begin
  select coalesce(jsonb_agg(jsonb_build_object('m', mask, 'a', alive, 'd', died, 'h', how) order by mask), '[]') into masks from stg_mafia_p where session_id = p_session;
  select count(*) filter (where alive and role not in ('mafia','spy')), count(*) filter (where alive and role in ('mafia','spy')) into ca, ma from stg_mafia_p where session_id = p_session;
  update stg_sessions set content = coalesce(case when jsonb_typeof(content) = 'object' then content end, '{}'::jsonb)
    || jsonb_build_object('mf', coalesce(content->'mf', '{}'::jsonb) || jsonb_build_object('masks', masks, 'ca', ca, 'ma', ma) || coalesce(p_extra, '{}'::jsonb)) where id = p_session;
end $$;

-- 진행자 화면이 1초마다 불러요: 처음엔 역할 배정, 그다음 밤·투표가 끝날 때마다 결과 처리 (여러 번 불러도 한 번만 처리)
create or replace function stg_mafia_tick(p_session uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare s stg_sessions; el numeric; ph jsonb; st int; want int; n int; nm int; d int; rec record; tgt int; doc int; kill_m int; res text; rep jsonb; vote jsonb; mf jsonb; win text; lg jsonb; changed boolean := false; acts jsonb; mal int; cal int;
begin
  select * into s from stg_sessions where id = p_session for update; if not found then raise exception 'no_session'; end if;
  perform stg_owner_check(s.event_id);
  if s.game_id <> 'mafia' or s.status not in ('playing','paused') then return jsonb_build_object('ok', false); end if;
  mf := coalesce(s.content->'mf', '{}'::jsonb); st := coalesce((mf->>'step')::int, -1);
  if mf ? 'win' then return jsonb_build_object('ok', true, 'win', mf->>'win', 'changed', false); end if;
  el := extract(epoch from (now() - s.started_at));
  -- ① 역할 배정 (한 번)
  if st < 0 then
    with vm as (select p.id pid from stg_participants p where p.event_id = s.event_id and p.last_seen > s.started_at - interval '20 minutes'
        and not exists(select 1 from stg_out o where o.event_id = s.event_id and o.participant_id = p.id) order by random() limit 40)
    insert into stg_mafia_p(session_id, participant_id, mask, role) select s.id, pid, (row_number() over (order by random())) - 1, 'citizen' from vm on conflict do nothing;
    select count(*) into n from stg_mafia_p where session_id = s.id;
    nm := case when n <= 6 then 1 when n <= 10 then 2 when n <= 15 then 3 when n <= 21 then 4 else 5 end;
    with o as (select participant_id, row_number() over (order by random()) rn from stg_mafia_p where session_id = s.id)
    update stg_mafia_p m set role = case
        when o.rn <= nm then 'mafia' when o.rn = nm + 1 then 'police' when o.rn = nm + 2 then 'doctor'
        when o.rn = nm + 3 and n >= 8 then 'spy' when o.rn = nm + 4 and n >= 10 then 'soldier'
        when o.rn = nm + 5 and n >= 12 then 'reporter' when o.rn = nm + 6 and n >= 14 then 'politician' else 'citizen' end,
      hp = case when o.rn = nm + 4 and n >= 10 then 1 else 0 end
      from o where m.session_id = s.id and m.participant_id = o.participant_id;
    perform stg_mafia_pub(s.id, jsonb_build_object('step', 0, 'n', n, 'nm', nm, 'log', '[]'::jsonb, 'roles', (select jsonb_object_agg(role, c) from (select role, count(*) c from stg_mafia_p where session_id = s.id group by role) q)));
    if n < 5 then perform stg_mafia_pub(s.id, jsonb_build_object('win', 'none', 'winAt', floor(extract(epoch from now()) * 1000))); end if;
    return jsonb_build_object('ok', true, 'changed', true, 'n', n);
  end if;
  -- ② 끝난 단계 처리: step 1 = 0일째 밤, 2 = 0일째 투표, 3 = 1일째 밤 …
  want := 0; for d in 0..3 loop
    if el >= 15 + d * 103 + 25 then want := 2 * d + 1; end if;
    if el >= 15 + d * 103 + 95 then want := 2 * d + 2; end if; end loop;
  while st < want loop
    st := st + 1; d := (st - 1) / 2; changed := true;
    select coalesce(content->'mf'->'log', '[]'::jsonb) into lg from stg_sessions where id = s.id;
    if st % 2 = 1 then -- 🌙 밤 결과
      -- 마피아가 고른 대상 (살아 있는 마피아들의 선택 중 가장 많은 것, 같으면 무작위)
      select a.target into tgt from stg_mafia_act a join stg_mafia_p m on m.session_id = a.session_id and m.participant_id = a.participant_id
        where a.session_id = s.id and a.day = d and a.kind = 'night' and m.role = 'mafia' and m.alive
          and exists(select 1 from stg_mafia_p t where t.session_id = s.id and t.mask = a.target and t.alive)
        group by a.target order by count(*) desc, random() limit 1;
      select a.target into doc from stg_mafia_act a join stg_mafia_p m on m.session_id = a.session_id and m.participant_id = a.participant_id
        where a.session_id = s.id and a.day = d and a.kind = 'night' and m.role = 'doctor' and m.alive limit 1;
      res := null; kill_m := null;
      if tgt is not null then
        if doc is not null and doc = tgt then res := 'saved';
        elsif exists(select 1 from stg_mafia_p where session_id = s.id and mask = tgt and hp > 0) then res := 'soldier'; update stg_mafia_p set hp = hp - 1 where session_id = s.id and mask = tgt;
        else res := 'dead'; kill_m := tgt; update stg_mafia_p set alive = false, died = d, how = 'night' where session_id = s.id and mask = tgt; end if;
      end if;
      -- 경찰·스파이 조사 결과 (본인만 보는 쪽지)
      insert into stg_mafia_note(session_id, participant_id, day, target, info)
      select s.id, m.participant_id, d, a.target, case when m.role = 'police' then (case when t.role = 'mafia' then 'mafia' else 'notmafia' end) else t.role end
        from stg_mafia_act a join stg_mafia_p m on m.session_id = a.session_id and m.participant_id = a.participant_id join stg_mafia_p t on t.session_id = s.id and t.mask = a.target
        where a.session_id = s.id and a.day = d and a.kind = 'night' and m.role in ('police','spy') and (m.alive or m.mask = kill_m)
      on conflict do nothing;
      update stg_mafia_p m set contact = true from stg_mafia_act a, stg_mafia_p t
        where m.session_id = s.id and m.role = 'spy' and a.session_id = s.id and a.participant_id = m.participant_id and a.day = d and a.kind = 'night' and t.session_id = s.id and t.mask = a.target and t.role = 'mafia';
      -- 📰 기자 특종 (한 번)
      rep := null;
      select jsonb_build_object('m', a.target, 'role', t.role) into rep from stg_mafia_act a join stg_mafia_p m on m.session_id = a.session_id and m.participant_id = a.participant_id join stg_mafia_p t on t.session_id = s.id and t.mask = a.target
        where a.session_id = s.id and a.day = d and a.kind = 'night' and m.role = 'reporter' and m.alive and not m.used limit 1;
      if rep is not null then update stg_mafia_p set used = true where session_id = s.id and role = 'reporter'; end if;
      select jsonb_build_object(
        'doctor', exists(select 1 from stg_mafia_act a join stg_mafia_p m on m.session_id = a.session_id and m.participant_id = a.participant_id where a.session_id = s.id and a.day = d and a.kind = 'night' and m.role = 'doctor'),
        'police', exists(select 1 from stg_mafia_act a join stg_mafia_p m on m.session_id = a.session_id and m.participant_id = a.participant_id where a.session_id = s.id and a.day = d and a.kind = 'night' and m.role = 'police'),
        'spy', exists(select 1 from stg_mafia_act a join stg_mafia_p m on m.session_id = a.session_id and m.participant_id = a.participant_id where a.session_id = s.id and a.day = d and a.kind = 'night' and m.role = 'spy'),
        'reporter', rep is not null) into acts;
      lg := lg || jsonb_build_array(jsonb_build_object('d', d, 'k', 'night', 'tgt', tgt, 'res', res, 'rep', rep, 'acts', acts));
    else -- ☀️ 투표 결과 (정치인 2표, 기권 -1, 동점이면 아무도 안 나가요)
      with v as (select a.target, sum(case when m.role = 'politician' then 2 else 1 end) w from stg_mafia_act a join stg_mafia_p m on m.session_id = a.session_id and m.participant_id = a.participant_id
          where a.session_id = s.id and a.day = d and a.kind = 'vote' and m.alive group by a.target),
        top as (select target, w, rank() over (order by w desc) rk from v)
      select jsonb_build_object('tally', coalesce((select jsonb_agg(jsonb_build_object('m', target, 'w', w) order by w desc) from v), '[]'),
        'out', case when (select count(*) from top where rk = 1) = 1 then (select target from top where rk = 1) else null end) into vote;
      tgt := nullif(vote->>'out', '')::int; if tgt = -1 then tgt := null; end if;
      if tgt is not null then update stg_mafia_p set alive = false, died = d, how = 'vote' where session_id = s.id and mask = tgt and alive;
        vote := vote || jsonb_build_object('team', (select case when role in ('mafia','spy') then 'm' else 'c' end from stg_mafia_p where session_id = s.id and mask = tgt));
      else vote := vote || jsonb_build_object('out', null); end if;
      lg := lg || jsonb_build_array(jsonb_build_object('d', d, 'k', 'vote') || vote);
    end if;
    -- 승리 확인
    select count(*) filter (where alive and role = 'mafia'), count(*) filter (where alive and role in ('mafia','spy')), count(*) filter (where alive and role not in ('mafia','spy')) into nm, mal, cal from stg_mafia_p where session_id = s.id;
    win := case when nm = 0 then 'citizen' when mal >= cal then 'mafia' when st >= 8 then 'mafia' else null end;
    perform stg_mafia_pub(s.id, jsonb_build_object('step', st, 'log', lg));
    if win is not null then
      perform stg_mafia_pub(s.id, jsonb_build_object('win', win, 'winAt', floor(extract(epoch from now()) * 1000),
        'reveal', (select jsonb_agg(jsonb_build_object('m', m.mask, 'role', m.role, 'name', p.nickname, 'a', m.alive) order by m.mask) from stg_mafia_p m join stg_participants p on p.id = m.participant_id where m.session_id = s.id)));
      exit;
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'changed', changed, 'win', win);
end $$;

-- 학생: 내 가면·역할·동료·쪽지
create or replace function stg_mafia_me(p_token uuid, p_session uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p stg_participants; s stg_sessions; me stg_mafia_p; ph jsonb;
begin
  select * into p from stg_participants where token = p_token; if not found then raise exception 'no_player'; end if;
  select * into s from stg_sessions where id = p_session and event_id = p.event_id; if not found then raise exception 'no_session'; end if;
  select * into me from stg_mafia_p where session_id = s.id and participant_id = p.id; if not found then return jsonb_build_object('ready', exists(select 1 from stg_mafia_p where session_id = s.id), 'in', false); end if;
  ph := stg_mafia_ph(extract(epoch from (now() - s.started_at)));
  return jsonb_build_object('ready', true, 'in', true, 'mask', me.mask, 'role', me.role, 'alive', me.alive, 'used', me.used, 'contact', me.contact,
    'mates', case when me.role = 'mafia' then (select coalesce(jsonb_agg(jsonb_build_object('m', mask, 'role', role, 'a', alive)), '[]') from stg_mafia_p where session_id = s.id and participant_id <> p.id and (role = 'mafia' or (role = 'spy' and contact)))
                  when me.role = 'spy' and me.contact then (select coalesce(jsonb_agg(jsonb_build_object('m', mask, 'role', role, 'a', alive)), '[]') from stg_mafia_p where session_id = s.id and role = 'mafia') else '[]'::jsonb end,
    'notes', (select coalesce(jsonb_agg(jsonb_build_object('d', day, 'm', target, 'info', info) order by day), '[]') from stg_mafia_note where session_id = s.id and participant_id = p.id),
    'pick', (select jsonb_object_agg(kind || day, target) from stg_mafia_act where session_id = s.id and participant_id = p.id),
    'mafiaPick', case when me.role = 'mafia' then (select coalesce(jsonb_agg(jsonb_build_object('d', a.day, 'm', a.target, 'by', m.mask)), '[]') from stg_mafia_act a join stg_mafia_p m on m.session_id = a.session_id and m.participant_id = a.participant_id where a.session_id = s.id and a.kind = 'night' and m.role = 'mafia') else null end);
end $$;

-- 학생: 밤 행동 또는 낮 투표 (target = 가면 번호, 투표는 -1 = 기권)
create or replace function stg_mafia_act(p_token uuid, p_session uuid, p_target int) returns jsonb language plpgsql security definer set search_path = public as $$
declare p stg_participants; s stg_sessions; me stg_mafia_p; ph jsonb; k text; d int;
begin
  select * into p from stg_participants where token = p_token; if not found then raise exception 'no_player'; end if;
  select * into s from stg_sessions where id = p_session and event_id = p.event_id; if not found then raise exception 'no_session'; end if;
  if s.status <> 'playing' or coalesce(s.content->'mf', '{}'::jsonb) ? 'win' then return jsonb_build_object('ok', false, 'why', 'closed'); end if;
  select * into me from stg_mafia_p where session_id = s.id and participant_id = p.id; if not found or not me.alive then return jsonb_build_object('ok', false, 'why', 'dead'); end if;
  ph := stg_mafia_ph(extract(epoch from (now() - s.started_at))); d := (ph->>'d')::int;
  if ph->>'ph' = 'night' then k := 'night';
    if me.role not in ('mafia','doctor','police','spy','reporter') then return jsonb_build_object('ok', false, 'why', 'role'); end if;
    if me.role = 'reporter' and me.used then return jsonb_build_object('ok', false, 'why', 'used'); end if;
  elsif ph->>'ph' = 'vote' then k := 'vote';
  else return jsonb_build_object('ok', false, 'why', 'phase'); end if;
  if p_target = -1 and k = 'vote' then null;
  elsif not exists(select 1 from stg_mafia_p where session_id = s.id and mask = p_target and alive) then return jsonb_build_object('ok', false, 'why', 'target');
  elsif p_target = me.mask and me.role <> 'doctor' then return jsonb_build_object('ok', false, 'why', 'self'); end if;
  if k = 'night' and me.role = 'mafia' and exists(select 1 from stg_mafia_p where session_id = s.id and mask = p_target and role = 'mafia') then return jsonb_build_object('ok', false, 'why', 'mate'); end if;
  insert into stg_mafia_act(session_id, participant_id, day, kind, target) values (s.id, p.id, d, k, p_target)
    on conflict (session_id, participant_id, day, kind) do update set target = excluded.target, at = now();
  return jsonb_build_object('ok', true, 'kind', k, 'd', d);
end $$;

-- 채점: 이긴 팀 +10, 살아남으면 +3
create or replace function stg_mafia_score(p_session uuid) returns void language plpgsql security definer set search_path = public as $$
declare s stg_sessions; w text;
begin
  select * into s from stg_sessions where id = p_session; if not found then raise exception 'no_session'; end if;
  perform stg_owner_check(s.event_id); w := s.content->'mf'->>'win';
  insert into stg_results(session_id, event_id, participant_id, team_idx, score, raw_score, label, status)
  select s.id, s.event_id, m.participant_id, p.team_idx, v, v, l, 'ok' from (
    select m.*, (case when (w = 'mafia' and m.role in ('mafia','spy')) or (w = 'citizen' and m.role not in ('mafia','spy')) then 10 else 0 end) + (case when m.alive then 3 else 0 end) v,
      (case m.role when 'mafia' then '마피아' when 'spy' then '스파이' when 'police' then '경찰' when 'doctor' then '의사' when 'soldier' then '군인' when 'reporter' then '기자' when 'politician' then '정치인' else '시민' end)
      || case when (w = 'mafia' and m.role in ('mafia','spy')) or (w = 'citizen' and m.role not in ('mafia','spy')) then ' · 승리' else '' end || case when m.alive then ' · 생존' else '' end l
    from stg_mafia_p m where m.session_id = s.id) m join stg_participants p on p.id = m.participant_id
  on conflict (session_id, participant_id) do update set score = excluded.score, raw_score = excluded.raw_score, label = excluded.label, status = 'ok';
end $$;

grant execute on function stg_mafia_me(uuid, uuid) to anon, authenticated;
grant execute on function stg_mafia_act(uuid, uuid, int) to anon, authenticated;
revoke all on function stg_mafia_pub(uuid, jsonb) from public, anon, authenticated;
insert into stg_game_limits(game_id, per_sec, max_abs, mode) values ('mafia', null, 13, 'individual') on conflict (game_id) do update set max_abs = 13;

-- 게임 길이 상한 300초 → 480초 (마피아 약 7분)
create or replace function stg_start(p_event uuid, p_game text, p_duration integer, p_difficulty integer, p_agg text default 'avg') returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; l stg_game_limits; e stg_events; v_content jsonb; v_stage jsonb;
begin
  perform stg_owner_check(p_event);
  select * into l from stg_game_limits where game_id = p_game;
  if not found then raise exception 'bad_game'; end if;
  select * into e from stg_events where id = p_event;
  v_content := e.settings->'content'->p_game;
  update stg_sessions set status = 'cancelled' where event_id = p_event and status in ('playing','paused');
  insert into stg_sessions(event_id, game_id, mode, agg, seed, duration, difficulty, content, status, started_at, ends_at)
    values (p_event, p_game, l.mode, coalesce(p_agg,'avg'), floor(random()*2000000000)::int, greatest(5,least(480,p_duration)),
            greatest(1,least(3,p_difficulty)), v_content, 'playing', now() + interval '4 seconds', now() + interval '4 seconds' + make_interval(secs => greatest(5,least(480,p_duration))))
    returning id into v_id;
  v_stage := jsonb_build_object('view','game');
  if e.stage ? 'groups' then v_stage := v_stage || jsonb_build_object('groups', e.stage->'groups', 'gl', e.stage->'gl'); end if;
  update stg_events set stage = v_stage where id = p_event;
  return v_id;
end $$;

create or replace function stg_submit(p_token uuid, p_session uuid, p_score integer, p_label text) returns jsonb language plpgsql security definer set search_path = public as $$
declare p stg_participants; s stg_sessions; l stg_game_limits; cap numeric; el numeric; v_score int := p_score; v_st text := 'ok';
begin
  select * into p from stg_participants where token = p_token;
  if not found then raise exception 'no_player'; end if;
  select * into s from stg_sessions where id = p_session and event_id = p.event_id;
  if not found then raise exception 'no_session'; end if;
  if s.mode = 'team' then raise exception 'team_game'; end if;
  if s.game_id in ('luck', 'vs', 'gun', 'swap', 'loyal', 'sum21', 'mafia') then return jsonb_build_object('ok',false,'why','server_only'); end if;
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
end $$;

-- 게임 길이 제한 칸도 480초까지
alter table stg_sessions drop constraint stg_sessions_duration_check;
alter table stg_sessions add constraint stg_sessions_duration_check check (duration >= 5 and duration <= 480);
