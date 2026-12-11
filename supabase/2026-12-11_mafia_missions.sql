-- 2026-12-11 마피아: 닉네임 표시, 점수 조정(승리 +5 · 생존 +2), 미션 카드(+1, 36종)
-- 되돌리기: 2026-12-11_mafia.sql + 2026-12-11_mafia_v2.sql(git 929c73a)의 함수로 다시 만들면 돼요. 새 열(mis, saves, chg, first_at)은 남겨 둬도 예전 함수와 충돌하지 않아요.
alter table stg_mafia_p add column if not exists mis text;
alter table stg_mafia_p add column if not exists saves int not null default 0;
alter table stg_mafia_act add column if not exists chg int not null default 0;
alter table stg_mafia_act add column if not exists first_at timestamptz not null default now();

-- 미션 나눠 주기: 사람마다 가능한 미션 중에서, 이번 판에 아직 안 나온 것을 우선으로 골라요
create or replace function stg_mafia_assign(p_session uuid) returns void language plpgsql security definer set search_path = public as $$
declare rec record; pool text[]; cand text[]; used text[] := '{}'; pick text; n int; nm int;
  g_bird int[] := '{10,11,12,13,14}'; g_sea int[] := '{8,11,12,21,23,24,25,26,27,28,38}'; g_big int[] := '{1,4,5,6,18,22,26,30,31,32}';
  g_small int[] := '{8,10,15,20,24,36,37,39}'; g_farm int[] := '{6,7,10,12,18,34,35}';
begin
  select count(*), count(*) filter (where role = 'mafia') into n, nm from stg_mafia_p where session_id = p_session;
  for rec in select participant_id, mask, role from stg_mafia_p where session_id = p_session order by random() loop
    pool := array['V_OUT1','V_OUT2','V_ALL','V_DIFF','V_SAME','V_ABST','V_CHG','V_FIRST','V_LATE','V_QUICK','V_ALONE','V_MINOR','V_NEIGH','S_ALL','S_D2','S_NOVOTE','S_CLEAN'];
    if (select count(*) from unnest(g_bird) x where x < n and x <> rec.mask) >= 2 then pool := array_append(pool, 'V_BIRD'); end if;
    if (select count(*) from unnest(g_sea) x where x < n and x <> rec.mask) >= 2 then pool := array_append(pool, 'V_SEA'); end if;
    if (select count(*) from unnest(g_big) x where x < n and x <> rec.mask) >= 2 then pool := array_append(pool, 'V_BIG'); end if;
    if (select count(*) from unnest(g_small) x where x < n and x <> rec.mask) >= 2 then pool := array_append(pool, 'V_SMALL'); end if;
    if (select count(*) from unnest(g_farm) x where x < n and x <> rec.mask) >= 2 then pool := array_append(pool, 'V_FARM'); end if;
    if rec.role in ('mafia','spy') then pool := pool || array['M_CIT','M_SAFE']; else pool := pool || array['C_CATCH','C_CLEAN','C_VOTEM']; end if;
    if rec.role in ('mafia','doctor','police','spy') then pool := array_append(pool, 'R_NIGHT'); end if;
    if rec.role = 'police' then pool := array_append(pool, 'R_POLICE'); end if;
    if rec.role = 'doctor' then pool := array_append(pool, 'R_DOC'); end if;
    if rec.role = 'mafia' and nm >= 2 then pool := array_append(pool, 'R_MAFIA'); end if;
    if rec.role = 'reporter' then pool := array_append(pool, 'R_REP'); end if;
    if rec.role = 'soldier' then pool := array_append(pool, 'R_SOLDIER'); end if;
    if rec.role = 'politician' then pool := array_append(pool, 'R_POL'); end if;
    if rec.role = 'spy' then pool := array_append(pool, 'R_SPY'); end if;
    cand := array(select x from unnest(pool) x where not (x = any(used)));
    if cardinality(cand) = 0 then cand := pool; end if;
    pick := cand[1 + floor(random() * cardinality(cand))::int];
    used := array_append(used, pick);
    update stg_mafia_p set mis = pick where session_id = p_session and participant_id = rec.participant_id;
  end loop;
end $$;
revoke all on function stg_mafia_assign(uuid) from public, anon, authenticated;

-- 미션 성공 여부 (서버 기록만 보고 판단)
create or replace function stg_mafia_misok(p_session uuid, p_pid uuid) returns boolean language plpgsql security definer set search_path = public as $$
declare s stg_sessions; me stg_mafia_p; lg jsonb; r boolean := false; nv int;
begin
  select * into s from stg_sessions where id = p_session; select * into me from stg_mafia_p where session_id = p_session and participant_id = p_pid;
  if not found or me.mis is null then return false; end if;
  lg := coalesce(s.content->'mf'->'log', '[]'::jsonb);
  create temp table if not exists _mv(day int, target int, chg int, at timestamptz, first_at timestamptz) on commit drop; truncate _mv;
  insert into _mv select day, target, chg, at, first_at from stg_mafia_act where session_id = p_session and participant_id = p_pid and kind = 'vote';
  create temp table if not exists _o(d int, ot int, tl jsonb) on commit drop; truncate _o;
  insert into _o select (e->>'d')::int, nullif(e->>'out', '')::int, e->'tally' from jsonb_array_elements(lg) e where e->>'k' = 'vote';
  select count(*) into nv from _mv where target >= 0;
  r := case me.mis
    when 'V_OUT1' then exists(select 1 from _mv v join _o o on o.d = v.day where v.target = o.ot)
    when 'V_OUT2' then (select count(*) from _mv v join _o o on o.d = v.day where v.target = o.ot) >= 2
    when 'V_ALL' then exists(select 1 from _o where me.died is null or me.died > d or (me.died = d and me.how = 'vote'))
                      and not exists(select 1 from _o o where (me.died is null or me.died > o.d or (me.died = o.d and me.how = 'vote')) and not exists(select 1 from _mv v where v.day = o.d and v.target >= 0))
    when 'V_DIFF' then nv >= 2 and (select count(distinct target) from _mv where target >= 0) = nv
    when 'V_SAME' then exists(select 1 from _mv where target >= 0 group by target having count(*) >= 2)
    when 'V_ABST' then exists(select 1 from _mv where target = -1)
    when 'V_CHG' then exists(select 1 from _mv where chg >= 1)
    when 'V_FIRST' then exists(select 1 from _mv v where v.target >= 0 and v.first_at = (select min(a.first_at) from stg_mafia_act a where a.session_id = p_session and a.day = v.day and a.kind = 'vote'))
    when 'V_LATE' then exists(select 1 from _mv v where v.target >= 0 and v.at >= s.started_at + make_interval(secs => 20 + v.day * 100 + 85))
    when 'V_QUICK' then exists(select 1 from _mv v where v.target >= 0 and v.first_at <= s.started_at + make_interval(secs => 20 + v.day * 100 + 80))
    when 'V_ALONE' then exists(select 1 from _mv v where v.target >= 0 and (select count(*) from stg_mafia_act a where a.session_id = p_session and a.day = v.day and a.kind = 'vote' and a.target = v.target) = 1)
    when 'V_MINOR' then exists(select 1 from _mv v join _o o on o.d = v.day where v.target >= 0 and (o.ot is null or o.ot <> v.target))
    when 'V_NEIGH' then exists(select 1 from _mv where target >= 0 and abs(target - me.mask) = 1)
    when 'V_BIRD' then exists(select 1 from _mv where target = any('{10,11,12,13,14}'::int[]))
    when 'V_SEA' then exists(select 1 from _mv where target = any('{8,11,12,21,23,24,25,26,27,28,38}'::int[]))
    when 'V_BIG' then exists(select 1 from _mv where target = any('{1,4,5,6,18,22,26,30,31,32}'::int[]))
    when 'V_SMALL' then exists(select 1 from _mv where target = any('{8,10,15,20,24,36,37,39}'::int[]))
    when 'V_FARM' then exists(select 1 from _mv where target = any('{6,7,10,12,18,34,35}'::int[]))
    when 'S_ALL' then me.alive
    when 'S_D2' then exists(select 1 from jsonb_array_elements(lg) e where e->>'k' = 'night' and (e->>'d')::int = 1) and (me.died is null or me.died > 1 or (me.died = 1 and me.how = 'vote'))
    when 'S_NOVOTE' then coalesce(me.how, '') <> 'vote'
    when 'S_CLEAN' then exists(select 1 from _o where me.died is null or me.died > d or (me.died = d and me.how = 'vote'))
                        and not exists(select 1 from stg_mafia_act a where a.session_id = p_session and a.kind = 'vote' and a.target = me.mask)
    when 'C_CATCH' then exists(select 1 from _mv v join _o o on o.d = v.day join stg_mafia_p t on t.session_id = p_session and t.mask = o.ot where v.target = o.ot and t.role in ('mafia','spy'))
    when 'C_CLEAN' then nv >= 1 and not exists(select 1 from _mv v join stg_mafia_p t on t.session_id = p_session and t.mask = v.target where t.role not in ('mafia','spy'))
    when 'C_VOTEM' then exists(select 1 from _mv v join stg_mafia_p t on t.session_id = p_session and t.mask = v.target where t.role in ('mafia','spy'))
    when 'M_CIT' then exists(select 1 from _mv v join _o o on o.d = v.day join stg_mafia_p t on t.session_id = p_session and t.mask = o.ot where v.target = o.ot and t.role not in ('mafia','spy'))
    when 'M_SAFE' then exists(select 1 from _o) and not exists(select 1 from stg_mafia_p t where t.session_id = p_session and t.role in ('mafia','spy') and t.how = 'vote')
    when 'R_NIGHT' then exists(select 1 from jsonb_array_elements(lg) e where e->>'k' = 'night' and (me.died is null or me.died >= (e->>'d')::int))
                        and not exists(select 1 from jsonb_array_elements(lg) e where e->>'k' = 'night' and (me.died is null or me.died >= (e->>'d')::int)
                          and not exists(select 1 from stg_mafia_act a where a.session_id = p_session and a.participant_id = p_pid and a.kind = 'night' and a.day = (e->>'d')::int))
    when 'R_POLICE' then exists(select 1 from stg_mafia_note where session_id = p_session and participant_id = p_pid and info = 'mafia')
    when 'R_DOC' then me.saves >= 1
    when 'R_MAFIA' then exists(select 1 from stg_mafia_act a join stg_mafia_act b on b.session_id = a.session_id and b.day = a.day and b.kind = 'night' and b.target = a.target and b.participant_id <> a.participant_id
                          join stg_mafia_p bm on bm.session_id = b.session_id and bm.participant_id = b.participant_id and bm.role = 'mafia'
                          where a.session_id = p_session and a.participant_id = p_pid and a.kind = 'night')
    when 'R_REP' then me.role = 'reporter' and exists(select 1 from jsonb_array_elements(lg) e where e->>'k' = 'night' and e->'rep'->>'role' in ('mafia','spy'))
    when 'R_SOLDIER' then me.role = 'soldier' and me.hp = 0
    when 'R_POL' then exists(select 1 from _mv v join _o o on o.d = v.day where v.target = o.ot and (o.tl->0->>'w')::int - 2 <= coalesce((o.tl->1->>'w')::int, 0))
    when 'R_SPY' then me.contact
    else false end;
  return coalesce(r, false);
end $$;
revoke all on function stg_mafia_misok(uuid, uuid) from public, anon, authenticated;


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
    perform stg_mafia_pub(s.id, jsonb_build_object('step', 0, 'n', n, 'nm', nm, 'log', '[]'::jsonb, 'cfg', jsonb_build_object('teams', coalesce((e_set->>'teams')::boolean, true), 'names', coalesce((e_set->>'names')::boolean, true)), 'roles', (select jsonb_object_agg(role, c) from (select role, count(*) c from stg_mafia_p where session_id = s.id group by role) q),
      'names', (select jsonb_object_agg(m.mask::text, p.nickname) from stg_mafia_p m join stg_participants p on p.id = m.participant_id where m.session_id = s.id)));
    perform stg_mafia_assign(s.id);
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
        if doc is not null and doc = tgt then res := 'saved'; update stg_mafia_p set saves = saves + 1 where session_id = s.id and role = 'doctor';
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
        'reveal', (select jsonb_agg(jsonb_build_object('m', m.mask, 'role', m.role, 'name', case when coalesce((mf->'cfg'->>'names')::boolean, true) then p.nickname else null end, 'a', m.alive, 'mis', m.mis, 'ok', stg_mafia_misok(s.id, m.participant_id)) order by m.mask) from stg_mafia_p m join stg_participants p on p.id = m.participant_id where m.session_id = s.id)));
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
    on conflict (session_id, participant_id, day, kind) do update set target = excluded.target, at = now(), chg = stg_mafia_act.chg + case when stg_mafia_act.target <> excluded.target then 1 else 0 end;
  return jsonb_build_object('ok', true, 'kind', k, 'd', d);
end $$;

create or replace function stg_mafia_me(p_token uuid, p_session uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare p stg_participants; s stg_sessions; me stg_mafia_p; ph jsonb;
begin
  select * into p from stg_participants where token = p_token; if not found then raise exception 'no_player'; end if;
  select * into s from stg_sessions where id = p_session and event_id = p.event_id; if not found then raise exception 'no_session'; end if;
  select * into me from stg_mafia_p where session_id = s.id and participant_id = p.id; if not found then return jsonb_build_object('ready', exists(select 1 from stg_mafia_p where session_id = s.id), 'in', false); end if;
  ph := stg_mafia_ph(extract(epoch from (now() - s.started_at)));
  return jsonb_build_object('ready', true, 'in', true, 'mask', me.mask, 'role', me.role, 'alive', me.alive, 'used', me.used, 'contact', me.contact, 'mis', me.mis, 'misok', case when s.content->'mf' ? 'win' then stg_mafia_misok(s.id, p.id) else null end,
    'mates', case when me.role = 'mafia' then (select coalesce(jsonb_agg(jsonb_build_object('m', mask, 'role', role, 'a', alive)), '[]') from stg_mafia_p where session_id = s.id and participant_id <> p.id and (role = 'mafia' or (role = 'spy' and contact)))
                  when me.role = 'spy' and me.contact then (select coalesce(jsonb_agg(jsonb_build_object('m', mask, 'role', role, 'a', alive)), '[]') from stg_mafia_p where session_id = s.id and role = 'mafia') else '[]'::jsonb end,
    'notes', (select coalesce(jsonb_agg(jsonb_build_object('d', day, 'm', target, 'info', info) order by day), '[]') from stg_mafia_note where session_id = s.id and participant_id = p.id),
    'pick', (select jsonb_object_agg(kind || day, target) from stg_mafia_act where session_id = s.id and participant_id = p.id),
    'mafiaPick', case when me.role = 'mafia' then (select coalesce(jsonb_agg(jsonb_build_object('d', a.day, 'm', a.target, 'by', m.mask)), '[]') from stg_mafia_act a join stg_mafia_p m on m.session_id = a.session_id and m.participant_id = a.participant_id where a.session_id = s.id and a.kind = 'night' and m.role = 'mafia') else null end);
end $$;

create or replace function stg_mafia_score(p_session uuid) returns void language plpgsql security definer set search_path = public as $$
declare s stg_sessions; w text;
begin
  select * into s from stg_sessions where id = p_session; if not found then raise exception 'no_session'; end if;
  perform stg_owner_check(s.event_id); w := s.content->'mf'->>'win';
  -- 점수: 이긴 팀 +5, 살아남으면 +2, 미션 성공 +1
  insert into stg_results(session_id, event_id, participant_id, team_idx, score, raw_score, label, status)
  select s.id, s.event_id, m.participant_id, p.team_idx, v, v, l, 'ok' from (
    select m.*, (case when (w = 'mafia' and m.role in ('mafia','spy')) or (w = 'citizen' and m.role not in ('mafia','spy')) then 5 else 0 end) + (case when m.alive then 2 else 0 end) + (case when m.ok then 1 else 0 end) v,
      (case m.role when 'mafia' then '마피아' when 'spy' then '스파이' when 'police' then '경찰' when 'doctor' then '의사' when 'soldier' then '군인' when 'reporter' then '기자' when 'politician' then '정치인' else '시민' end)
      || case when (w = 'mafia' and m.role in ('mafia','spy')) or (w = 'citizen' and m.role not in ('mafia','spy')) then ' · 승리' else '' end || case when m.alive then ' · 생존' else '' end || case when m.ok then ' · 미션 성공' else '' end l
    from (select x.*, stg_mafia_misok(s.id, x.participant_id) ok from stg_mafia_p x where x.session_id = s.id) m) m join stg_participants p on p.id = m.participant_id
  on conflict (session_id, participant_id) do update set score = excluded.score, raw_score = excluded.raw_score, label = excluded.label, status = 'ok';
end $$;
insert into stg_game_limits(game_id, per_sec, max_abs, mode) values ('mafia', null, 13, 'individual') on conflict (game_id) do update set max_abs = 13;
