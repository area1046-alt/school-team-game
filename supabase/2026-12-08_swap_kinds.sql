-- 점수 바꾸기: 바꾸는 방법 10가지 (1등↔꼴등, 두 명, 한 칸 밀기/올리기, 순위 뒤집기, 모두 섞기, 1등↔중간, 상위3 섞기, 하위3 섞기, 위·아래 절반 바꾸기)
CREATE OR REPLACE FUNCTION public.stg_swap_roll(p_session uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s stg_sessions; multi boolean; kind text; ks text[]; n int; h int; items jsonb; ia int; ib int; out jsonb;
begin
  select * into s from stg_sessions where id = p_session; if not found then raise exception 'no_session'; end if;
  perform stg_owner_check(s.event_id);
  if s.game_id <> 'swap' then raise exception 'bad_game'; end if;
  if jsonb_typeof(s.content) = 'object' and s.content ? 'swap' then return s.content->'swap'; end if;
  if s.status not in ('playing','paused') then raise exception 'bad_status'; end if;
  select count(*) > 1 into multi from stg_teams where event_id = s.event_id;
  drop table if exists _sw; create temp table _sw(k text, nm text, tot numeric, rn int, nt numeric, src int) on commit drop; delete from _sw where true;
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
  -- 바꾸는 방법 10가지 중 무작위 (인원이 적으면 할 수 있는 것만). src = 이 사람이 받게 될 점수의 주인(등수)
  ks := array['top_bottom','pair','rotate'];
  if n >= 3 then ks := ks || array['rotate_up','reverse','shuffle','top_mid']; end if;
  if n >= 4 then ks := ks || array['top3','bottom3','halves']; end if;
  kind := ks[1 + floor(random() * array_length(ks, 1))::int];
  update _sw set src = rn where true;
  if kind = 'top_bottom' then update _sw set src = case rn when 1 then n else 1 end where rn in (1, n);
  elsif kind = 'pair' then
    ia := 1 + floor(random() * n)::int; ib := 1 + floor(random() * (n - 1))::int; if ib >= ia then ib := ib + 1; end if;
    update _sw set src = case when rn = ia then ib else ia end where rn in (ia, ib);
  elsif kind = 'rotate' then update _sw set src = case when rn = n then 1 else rn + 1 end where true;      -- 모두 한 칸씩 밀기 (꼴등이 1등 점수)
  elsif kind = 'rotate_up' then update _sw set src = case when rn = 1 then n else rn - 1 end where true;   -- 모두 한 칸씩 올리기 (1등이 꼴등 점수)
  elsif kind = 'reverse' then update _sw set src = n + 1 - rn where true;                                  -- 순위 통째로 뒤집기
  elsif kind = 'top_mid' then ia := (n + 1) / 2; update _sw set src = case rn when 1 then ia else 1 end where rn in (1, ia); -- 1등 ↔ 중간 등수
  elsif kind = 'halves' then h := n / 2; update _sw set src = case when rn <= h then rn + (n - h) when rn > n - h then rn - (n - h) else rn end where true; -- 위 절반 ↔ 아래 절반
  else -- shuffle(모두), top3(상위 3), bottom3(하위 3): 무작위로 섞기
    with a as (select rn, row_number() over (order by rn) i from _sw where kind = 'shuffle' or (kind = 'top3' and rn <= 3) or (kind = 'bottom3' and rn > n - 3)),
         b as (select rn as s2, row_number() over (order by random()) i from _sw where kind = 'shuffle' or (kind = 'top3' and rn <= 3) or (kind = 'bottom3' and rn > n - 3))
    update _sw z set src = b.s2 from a join b using (i) where z.rn = a.rn;
  end if;
  update _sw z set nt = (select y.tot from _sw y where y.rn = z.src) where true;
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
