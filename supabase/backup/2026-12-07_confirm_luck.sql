-- 2026-12-07 변경 전 백업: stg_confirm, stg_luck_roll
CREATE OR REPLACE FUNCTION public.stg_confirm(p_session uuid, p_team_raw jsonb DEFAULT NULL::jsonb)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare s stg_sessions;
begin
  select * into s from stg_sessions where id = p_session; perform stg_owner_check(s.event_id);
  if s.status not in ('playing','paused','closed','confirmed') then raise exception 'bad_status'; end if;
  perform stg_recalc(p_session, p_team_raw);
  update stg_sessions set status = 'confirmed', ends_at = least(ends_at, now()) where id = p_session;
  update stg_events set stage = jsonb_build_object('view','result') where id = s.event_id;
end $function$;

CREATE OR REPLACE FUNCTION public.stg_luck_roll(p_session uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare s stg_sessions; vals int[] := array[10,6,4,2,1,2,4,6,10]; out jsonb;
begin
  select * into s from stg_sessions where id = p_session; if not found then raise exception 'no_session'; end if;
  perform stg_owner_check(s.event_id);
  if s.game_id <> 'luck' then raise exception 'bad_game'; end if;
  if s.status not in ('playing','paused') then raise exception 'bad_status'; end if;
  if not exists(select 1 from stg_results where session_id = s.id) then
    insert into stg_results(session_id, event_id, participant_id, team_idx, score, raw_score, label, status)
    select s.id, s.event_id, p.id, p.team_idx, vals[z.k + 1], z.k, vals[z.k + 1] || '점', 'ok'
    from stg_participants p
    cross join lateral (select count(*)::int k from generate_series(1, 8) g where random() < .5 and p.id is not null) z
    where p.event_id = s.event_id
    on conflict (session_id, participant_id) do update set score = excluded.score, raw_score = excluded.raw_score, label = excluded.label, status = 'ok';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('pid', r.participant_id, 'n', p.nickname, 't', r.team_idx, 'slot', r.raw_score, 'score', r.score) order by r.id), '[]')
    into out from stg_results r join stg_participants p on p.id = r.participant_id where r.session_id = s.id;
  update stg_sessions set content = coalesce(case when jsonb_typeof(content) = 'object' then content end, '{}'::jsonb) || jsonb_build_object('luck', out) where id = s.id;
  return out;
end $function$;
