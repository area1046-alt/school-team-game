-- 백업: 2026-12-09 수정 전 (밸런스 게임 설득 단계·의리게임·합계 21 추가 전)
CREATE OR REPLACE FUNCTION public.stg_bal_pick(p_token uuid, p_session uuid, p_choice integer)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare p stg_participants; s stg_sessions; el numeric; r int; off numeric;
begin
  select * into p from stg_participants where token = p_token; if not found then raise exception 'no_player'; end if;
  select * into s from stg_sessions where id = p_session and event_id = p.event_id; if not found then raise exception 'no_session'; end if;
  if s.game_id <> 'vs' then raise exception 'bad_game'; end if;
  if s.status <> 'playing' then return jsonb_build_object('ok', false, 'why', 'closed'); end if;
  if p_choice not in (0, 1) then return jsonb_build_object('ok', false, 'why', 'bad'); end if;
  el := extract(epoch from (now() - s.started_at)); if el < 0 then return jsonb_build_object('ok', false, 'why', 'too_early'); end if;
  r := floor(el / 8)::int; off := el - r * 8;
  if r > 7 or off > 5.3 then return jsonb_build_object('ok', false, 'why', 'closed'); end if;
  insert into stg_bal_picks(session_id, participant_id, round, choice) values (s.id, p.id, r, p_choice)
    on conflict (session_id, participant_id, round) do update set choice = excluded.choice, at = now();
  return jsonb_build_object('ok', true, 'r', r);
end $function$;

CREATE OR REPLACE FUNCTION public.stg_bal_score(p_session uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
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

CREATE OR REPLACE FUNCTION public.stg_bal_tally(p_session uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare s stg_sessions; out jsonb;
begin
  select * into s from stg_sessions where id = p_session; if not found then raise exception 'no_session'; end if;
  perform stg_owner_check(s.event_id);
  select jsonb_agg(jsonb_build_array(
      (select count(*) from stg_bal_picks b where b.session_id = s.id and b.round = g and b.choice = 0),
      (select count(*) from stg_bal_picks b where b.session_id = s.id and b.round = g and b.choice = 1)) order by g)
    into out from generate_series(0, 7) g;
  return out;
end $function$;

-- stg_submit: 'luck','vs','gun','swap'만 서버 계산 (server_only)이던 버전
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
