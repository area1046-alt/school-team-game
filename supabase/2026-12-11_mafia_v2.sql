-- 2026-12-11 오후: GPT 검토안 반영 — 마피아 시간표(역할 20 · [밤 25 · 아침 10 · 토론 40 · 투표 15 · 결과 10]×4), 최소 6명, 마피아 동률이면 제거 실패, 의사 연속 자기 보호 금지,
-- 경찰·스파이는 '마피아 팀/그 외'만, 군인은 '공격을 막았다'만(역할 비공개), 교사 설정(생존 팀 인원·역할별 아침 소식 숨기기, 끝날 때 별명 공개 끄기)
create or replace function stg_mafia_ph(p_el numeric) returns jsonb language plpgsql immutable set search_path = public as $$
declare k numeric; d int; off numeric;
begin
  if p_el < 0 then return jsonb_build_object('ph','pre','d',0); end if;
  if p_el < 20 then return jsonb_build_object('ph','role','d',0); end if;
  d := floor((p_el - 20) / 100)::int; off := (p_el - 20) - d * 100;
  if d >= 4 then return jsonb_build_object('ph','end','d',3); end if;
  return jsonb_build_object('ph', case when off < 25 then 'night' when off < 35 then 'morning' when off < 75 then 'day' when off < 90 then 'vote' else 'exec' end, 'd', d, 'off', off);
end $$;

create or replace function stg_mafia_pub(p_session uuid, p_extra jsonb) returns void language plpgsql security definer set search_path = public as $$
declare masks jsonb; ca int; ma int; hide boolean;
begin
  select not coalesce((coalesce(content->'mf'->'cfg', p_extra->'cfg')->>'teams')::boolean, true) into hide from stg_sessions where id = p_session;
  select coalesce(jsonb_agg(jsonb_build_object('m', mask, 'a', alive, 'd', died, 'h', how) order by mask), '[]') into masks from stg_mafia_p where session_id = p_session;
  select count(*) filter (where alive and role not in ('mafia','spy')), count(*) filter (where alive and role in ('mafia','spy')) into ca, ma from stg_mafia_p where session_id = p_session;
  update stg_sessions set content = coalesce(case when jsonb_typeof(content) = 'object' then content end, '{}'::jsonb)
    || jsonb_build_object('mf', coalesce(content->'mf', '{}'::jsonb) || jsonb_build_object('masks', masks, 'alive', ca + ma, 'ca', case when hide then null else ca end, 'ma', case when hide then null else ma end) || coalesce(p_extra, '{}'::jsonb)) where id = p_session;
end $$;
create or replace function stg_mafia_tick(p_session uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare s stg_sessions; e_set jsonb; hide boolean; tg2 int; c1 int; c2 int; el numeric; ph jsonb; st int; want int; n int; nm int; d int; rec record; tgt int; doc int; kill_m int; res text; rep jsonb; vote jsonb; mf jsonb; win text; lg jsonb; changed boolean := false; acts jsonb; mal int; cal int;
begin
  select * into s from stg_sessions where id = p_session for update; if not found then raise exception 'no_session'; end if;
  perform stg_owner_check(s.event_id);
  if s.game_id <> 'mafia' or s.status not in ('playing','paused') then return jsonb_build_object('ok', false); end if;
  mf := coalesce(s.content->'mf', '{}'::jsonb); st := coalesce((mf->>'step')::int, -1);
  select coalesce(settings->'mafia', '{}'::jsonb) into e_set from stg_events where id = s.event_id; hide := not coalesce((mf->'cfg'->>'teams')::boolean, true);
  if mf ? 'win' then return jsonb_build_object('ok', true, 'win', mf->>'win', 'changed', false); end if;
  el := extract(epoch from (now() - s.started_at));
  -- ① 역할 배정 (한 번)
  if st < 0 then
    with vm as (select p.id pid from stg_participants p where p.event_id = s.event_id and p.last_seen > s.started_at - interval '20 minutes'
        and not exists(select 1 from stg_out o where o.event_id = s.event_id and o.participant_id = p.id) order by random() limit 40)
    insert into stg_mafia_p(session_id, participant_id, mask, role) select s.id, pid, (row_number() over (order by random())) - 1, 'citizen' from vm on conflict do nothing;
    select count(*) into n from stg_mafia_p where session_id = s.id;
    nm := case when n <= 7 then 1 when n <= 10 then 2 when n <= 15 then 3 when n <= 21 then 4 else 5 end;
    with o as (select participant_id, row_number() over (order by random()) rn from stg_mafia_p where session_id = s.id)
    update stg_mafia_p m set role = case
        when o.rn <= nm then 'mafia' when o.rn = nm + 1 then 'police' when o.rn = nm + 2 then 'doctor'
        when o.rn = nm + 3 and n >= 8 then 'spy' when o.rn = nm + 4 and n >= 10 then 'soldier'
        when o.rn = nm + 5 and n >= 12 then 'reporter' when o.rn = nm + 6 and n >= 14 then 'politician' else 'citizen' end,
      hp = case when o.rn = nm + 4 and n >= 10 then 1 else 0 end
      from o where m.session_id = s.id and m.participant_id = o.participant_id;
    perform stg_mafia_pub(s.id, jsonb_build_object('step', 0, 'n', n, 'nm', nm, 'log', '[]'::jsonb, 'cfg', jsonb_build_object('teams', coalesce((e_set->>'teams')::boolean, true), 'names', coalesce((e_set->>'names')::boolean, true)), 'roles', (select jsonb_object_agg(role, c) from (select role, count(*) c from stg_mafia_p where session_id = s.id group by role) q)));
    if n < 6 then perform stg_mafia_pub(s.id, jsonb_build_object('win', 'none', 'winAt', floor(extract(epoch from now()) * 1000))); end if;
    return jsonb_build_object('ok', true, 'changed', true, 'n', n);
  end if;
  -- ② 끝난 단계 처리: step 1 = 0일째 밤, 2 = 0일째 투표, 3 = 1일째 밤 …
  want := 0; for d in 0..3 loop
    if el >= 20 + d * 100 + 25 then want := 2 * d + 1; end if;
    if el >= 20 + d * 100 + 90 then want := 2 * d + 2; end if; end loop;
  while st < want loop
    st := st + 1; d := (st - 1) / 2; changed := true;
    select coalesce(content->'mf'->'log', '[]'::jsonb) into lg from stg_sessions where id = s.id;
    if st % 2 = 1 then -- 🌙 밤 결과
      -- 마피아 선택: 가장 많이 고른 한 명. 1등이 동률이면 제거 실패
      tgt := null; tg2 := null; c1 := null; c2 := null;
      for rec in select a.target, count(*) c from stg_mafia_act a join stg_mafia_p m on m.session_id = a.session_id and m.participant_id = a.participant_id
        where a.session_id = s.id and a.day = d and a.kind = 'night' and m.role = 'mafia' and m.alive
          and exists(select 1 from stg_mafia_p t where t.session_id = s.id and t.mask = a.target and t.alive)
        group by a.target order by count(*) desc limit 2 loop
        if c1 is null then tgt := rec.target; c1 := rec.c; else c2 := rec.c; end if; end loop;
      if c2 is not null and c2 = c1 then tgt := null; end if;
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
      select s.id, m.participant_id, d, a.target, case when t.role in ('mafia','spy') then 'mafia' else 'notmafia' end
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
      if hide then lg := lg || jsonb_build_array(jsonb_build_object('d', d, 'k', 'night', 'tgt', kill_m, 'res', case when kill_m is null then null else 'dead' end, 'rep', rep, 'hide', true));
      else lg := lg || jsonb_build_array(jsonb_build_object('d', d, 'k', 'night', 'tgt', tgt, 'res', res, 'rep', rep, 'acts', acts)); end if;
    else -- ☀️ 투표 결과 (정치인 2표, 기권 -1, 동점이면 아무도 안 나가요)
      with v as (select a.target, sum(case when m.role = 'politician' then 2 else 1 end) w from stg_mafia_act a join stg_mafia_p m on m.session_id = a.session_id and m.participant_id = a.participant_id
          where a.session_id = s.id and a.day = d and a.kind = 'vote' and m.alive group by a.target),
        top as (select target, w, rank() over (order by w desc) rk from v)
      select jsonb_build_object('tally', coalesce((select jsonb_agg(jsonb_build_object('m', target, 'w', w) order by w desc) from v), '[]'),
        'out', case when (select count(*) from top where rk = 1) = 1 then (select target from top where rk = 1) else null end) into vote;
      tgt := nullif(vote->>'out', '')::int; if tgt = -1 then tgt := null; end if;
      if tgt is not null then update stg_mafia_p set alive = false, died = d, how = 'vote' where session_id = s.id and mask = tgt and alive;
        vote := vote || jsonb_build_object('team', case when hide then null else (select case when role in ('mafia','spy') then 'm' else 'c' end from stg_mafia_p where session_id = s.id and mask = tgt) end); -- 숨기기 설정이면 처형된 사람의 팀도 비공개
      else vote := vote || jsonb_build_object('out', null); end if;
      lg := lg || jsonb_build_array(jsonb_build_object('d', d, 'k', 'vote') || vote);
    end if;
    -- 승리 확인
    select count(*) filter (where alive and role = 'mafia'), count(*) filter (where alive and role in ('mafia','spy')), count(*) filter (where alive and role not in ('mafia','spy')) into nm, mal, cal from stg_mafia_p where session_id = s.id;
    win := case when nm = 0 then 'citizen' when mal >= cal then 'mafia' when st >= 8 then 'mafia' else null end;
    perform stg_mafia_pub(s.id, jsonb_build_object('step', st, 'log', lg));
    if win is not null then
      perform stg_mafia_pub(s.id, jsonb_build_object('win', win, 'winAt', floor(extract(epoch from now()) * 1000),
        'reveal', (select jsonb_agg(jsonb_build_object('m', m.mask, 'role', m.role, 'name', case when coalesce((mf->'cfg'->>'names')::boolean, true) then p.nickname else null end, 'a', m.alive) order by m.mask) from stg_mafia_p m join stg_participants p on p.id = m.participant_id where m.session_id = s.id)));
      exit;
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'changed', changed, 'win', win);
end $$;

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
  if k = 'night' and me.role = 'doctor' and p_target = me.mask and d > 0 and exists(select 1 from stg_mafia_act where session_id = s.id and participant_id = p.id and day = d - 1 and kind = 'night' and target = me.mask) then return jsonb_build_object('ok', false, 'why', 'twice'); end if;
  if k = 'night' and me.role = 'mafia' and exists(select 1 from stg_mafia_p where session_id = s.id and mask = p_target and role = 'mafia') then return jsonb_build_object('ok', false, 'why', 'mate'); end if;
  insert into stg_mafia_act(session_id, participant_id, day, kind, target) values (s.id, p.id, d, k, p_target)
    on conflict (session_id, participant_id, day, kind) do update set target = excluded.target, at = now();
  return jsonb_build_object('ok', true, 'kind', k, 'd', d);
end $$;

