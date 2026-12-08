-- 점수 바꾸기: PostgREST 안전장치(pg_safeupdate)가 조건 없는 DELETE/UPDATE를 막아 항상 실패하던 문제 수정 (where true 추가)
CREATE OR REPLACE FUNCTION public.stg_swap_roll(p_session uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s stg_sessions; multi boolean; kind text; n int; items jsonb; ia int; ib int; out jsonb;
begin
  select * into s from stg_sessions where id = p_session; if not found then raise exception 'no_session'; end if;
  perform stg_owner_check(s.event_id);
  if s.game_id <> 'swap' then raise exception 'bad_game'; end if;
  if jsonb_typeof(s.content) = 'object' and s.content ? 'swap' then return s.content->'swap'; end if;
  if s.status not in ('playing','paused') then raise exception 'bad_status'; end if;
  select count(*) > 1 into multi from stg_teams where event_id = s.event_id;
  create temp table if not exists _sw(k text, nm text, tot numeric, rn int, nt numeric) on commit drop; delete from _sw where true;
  if multi then
    insert into _sw(k, nm, tot) select t.idx::text, t.name,
      coalesce((select sum(ts.points) from stg_team_scores ts join stg_sessions ss on ss.id = ts.session_id where ts.event_id = s.event_id and ts.team_idx = t.idx and ss.status = 'confirmed'), 0)
      + coalesce((select sum(a.delta) from stg_score_audit a where a.event_id = s.event_id and a.team_idx = t.idx), 0)
      from stg_teams t where t.event_id = s.event_id;
  else
    insert into _sw(k, nm, tot) select p.id::text, p.nickname,
      coalesce((select sum(sp.pts) from stg_sessions ss cross join lateral stg_session_pts(ss.id) sp where ss.event_id = s.event_id and ss.status = 'confirmed' and sp.participant_id = p.id), 0)
      from stg_participants p where p.event_id = s.event_id and not exists(select 1 from stg_out o where o.event_id = s.event_id and o.participant_id = p.id);
  end if;
  update _sw z set rn = q.r from (select k, row_number() over (order by tot desc, random()) r from _sw) q where q.k = z.k;
  select count(*) into n from _sw; if n < 2 then raise exception 'too_few'; end if;
  kind := (array['top_bottom','pair','rotate'])[1 + floor(random() * (case when n >= 3 then 3 else 2 end))::int];
  if kind = 'top_bottom' and (select max(tot) = min(tot) from _sw) then kind := 'pair'; end if;
  update _sw set nt = tot where true;
  if kind = 'top_bottom' then
    update _sw z set nt = (select tot from _sw where rn = n) where rn = 1; update _sw z set nt = (select tot from _sw where rn = 1) where rn = n;
  elsif kind = 'pair' then
    ia := 1 + floor(random() * n)::int; ib := 1 + floor(random() * (n - 1))::int; if ib >= ia then ib := ib + 1; end if;
    update _sw z set nt = case when rn = ia then (select tot from _sw where rn = ib) else (select tot from _sw where rn = ia) end where rn in (ia, ib);
  else
    update _sw z set nt = coalesce((select tot from _sw y where y.rn = z.rn + 1), (select tot from _sw where rn = 1)) where true;
  end if;
  select jsonb_agg(jsonb_build_object('k', k, 'n', nm, 'b', tot, 'a', nt, 'r', rn) order by rn) into items from _sw;
  out := jsonb_build_object('kind', kind, 'multi', multi, 'items', items, 'at', floor(extract(epoch from clock_timestamp()) * 1000));
  update stg_sessions set content = coalesce(case when jsonb_typeof(content) = 'object' then content end, '{}'::jsonb) || jsonb_build_object('swap', out) where id = s.id;
  if not multi then
    insert into stg_results(session_id, event_id, participant_id, team_idx, score, raw_score, label, status)
    select s.id, s.event_id, p.id, p.team_idx, (z.nt - z.tot)::int, (z.nt - z.tot)::int, left('점수 바꾸기 ' || z.tot || '→' || z.nt, 60), 'ok'
    from _sw z join stg_participants p on p.id = z.k::uuid where z.nt <> z.tot
    on conflict (session_id, participant_id) do update set score = excluded.score, raw_score = excluded.raw_score, label = excluded.label, status = 'ok';
  end if;
  return out;
end $function$;
