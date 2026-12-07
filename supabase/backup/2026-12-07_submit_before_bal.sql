-- 2026-12-07 밸런스 게임 추가 전 백업: stg_submit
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
  if s.game_id = 'luck' then return jsonb_build_object('ok',false,'why','server_only'); end if;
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
