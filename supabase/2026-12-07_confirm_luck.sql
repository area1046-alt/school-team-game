-- 2026-12-07: ① 시간이 남은 진행 중 게임은 확정하지 않음(먼저 종료) ② 운빨 핀볼 칸 점수·확률을 더 극적으로
CREATE OR REPLACE FUNCTION public.stg_confirm(p_session uuid, p_team_raw jsonb DEFAULT NULL::jsonb)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare s stg_sessions;
begin
  select * into s from stg_sessions where id = p_session; perform stg_owner_check(s.event_id);
  if s.status not in ('playing','paused','closed','confirmed') then raise exception 'bad_status'; end if;
  if s.status = 'playing' and now() < s.ends_at then raise exception 'still_playing'; end if;
  perform stg_recalc(p_session, p_team_raw);
  update stg_sessions set status = 'confirmed', ends_at = least(ends_at, now()) where id = p_session;
  update stg_events set stage = jsonb_build_object('view','result') where id = s.event_id;
end $function$;

CREATE OR REPLACE FUNCTION public.stg_luck_roll(p_session uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare s stg_sessions; vals int[] := array[20,10,5,2,1,2,5,10,20];
  cum int[] := array[6,15,27,41,59,73,85,94,100]; out jsonb;
begin
  select * into s from stg_sessions where id = p_session; if not found then raise exception 'no_session'; end if;
  perform stg_owner_check(s.event_id);
  if s.game_id <> 'luck' then raise exception 'bad_game'; end if;
  if s.status not in ('playing','paused') then raise exception 'bad_status'; end if;
  if not exists(select 1 from stg_results where session_id = s.id) then
    -- 9칸 확률(%): 6 9 12 14 18 14 12 9 6 → 양 끝 20점 대박이 한 반에 몇 명씩 나와요. 칸 번호는 raw_score, 점수는 score
    insert into stg_results(session_id, event_id, participant_id, team_idx, score, raw_score, label, status)
    select s.id, s.event_id, p.id, p.team_idx, vals[z.k + 1], z.k, vals[z.k + 1] || '점', 'ok'
    from stg_participants p
    cross join lateral (select floor(random() * 100)::int u where p.id is not null) r
    cross join lateral (select (min(i) - 1)::int k from generate_subscripts(cum, 1) i where cum[i] > r.u) z
    where p.event_id = s.event_id
    on conflict (session_id, participant_id) do update set score = excluded.score, raw_score = excluded.raw_score, label = excluded.label, status = 'ok';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('pid', r.participant_id, 'n', p.nickname, 't', r.team_idx, 'slot', r.raw_score, 'score', r.score) order by r.id), '[]')
    into out from stg_results r join stg_participants p on p.id = r.participant_id where r.session_id = s.id;
  update stg_sessions set content = coalesce(case when jsonb_typeof(content) = 'object' then content end, '{}'::jsonb) || jsonb_build_object('luck', out) where id = s.id;
  return out;
end $function$;
