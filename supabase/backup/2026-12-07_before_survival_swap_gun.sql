-- 2026-12-07 서바이벌 모드·점수 바꾸기·딱총·볼링·멀리 날리기 추가 전 백업
CREATE OR REPLACE FUNCTION public.stg_cancel(p_session uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare s stg_sessions;
begin
  select * into s from stg_sessions where id = p_session; perform stg_owner_check(s.event_id);
  delete from stg_team_scores where session_id = p_session;
  update stg_sessions set status = 'cancelled' where id = p_session;
  update stg_events set stage = jsonb_build_object('view','lobby') where id = s.event_id;
end $function$;

CREATE OR REPLACE FUNCTION public.stg_recalc(p_session uuid, p_team_raw jsonb DEFAULT NULL::jsonb)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare s stg_sessions; v1 numeric; v2 numeric; n1 int; bn int := 0;
begin
  select * into s from stg_sessions where id = p_session;
  delete from stg_team_scores where session_id = p_session;
  if s.mode = 'team' then
    insert into stg_team_scores(session_id, event_id, team_idx, value, n, rank, points)
    select p_session, s.event_id, x.k::int, x.v::numeric, 1, rank() over (order by x.v::numeric desc), 0
    from jsonb_each_text(coalesce(p_team_raw,'{}')) x(k, v)
    where exists(select 1 from stg_teams t where t.event_id = s.event_id and t.idx = x.k::int);
  else
    insert into stg_team_scores(session_id, event_id, team_idx, value, n, rank, points)
    select p_session, s.event_id, team_idx, v, n, rank() over (order by v desc), 0 from (
      select team_idx, case s.agg when 'sum' then sum(score)::numeric when 'max' then max(score)::numeric else avg(score) end v, count(*) n
      from stg_results where session_id = p_session and status in ('ok','approved') group by team_idx) q;
  end if;
  update stg_team_scores ts set points = (select count(*) from stg_team_scores z where z.session_id = p_session) - ts.rank + 1, bonus = 0 where ts.session_id = p_session;
  select count(*) into n1 from stg_team_scores where session_id = p_session and rank = 1;
  if n1 = 1 then
    select value into v1 from stg_team_scores where session_id = p_session and rank = 1;
    select max(value) into v2 from stg_team_scores where session_id = p_session and rank > 1;
    if v2 is not null and v1 > 0 then
      if v2 <= 0 or v1 >= v2 * 2 then bn := 2; elsif v1 >= v2 * 1.5 then bn := 1; end if;
      if bn > 0 then update stg_team_scores set bonus = bn, points = points + bn where session_id = p_session and rank = 1; end if;
    end if;
  end if;
end $function$;

CREATE OR REPLACE FUNCTION public.stg_session_pts(p_session uuid)
 RETURNS TABLE(participant_id uuid, pts numeric, bonus integer) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  with k as (
    select r.participant_id, r.score, ss.game_id,
           count(*) over () n, rank() over (order by r.score desc) rk, row_number() over (order by r.score desc) rn
    from stg_results r join stg_sessions ss on ss.id = r.session_id
    where r.session_id = p_session and r.status in ('ok','approved')),
  t as (select max(score) filter (where rn = 1) s1, max(score) filter (where rn = 2) s2, min(score) sl, count(*) n, count(*) filter (where rk = 1) n1, max(game_id) g from k),
  b as (select case
      when t.g = 'luck' or t.n1 <> 1 or t.n < 2 or t.s1 <= t.s2 then 0
      when t.n >= 3 and t.s2 > t.sl then case when (t.s1 - t.s2) >= 2 * (t.s2 - t.sl) then 2 when (t.s1 - t.s2) >= (t.s2 - t.sl) then 1 else 0 end
      else case when t.s2 <= 0 or t.s1 >= t.s2 * 2 then 2 when t.s1 >= t.s2 * 1.5 then 1 else 0 end end bn from t)
  select k.participant_id,
         (case when k.game_id = 'luck' then k.score else k.n - k.rk + 1 end) + (case when k.rk = 1 then b.bn else 0 end),
         case when k.rk = 1 then b.bn else 0 end
  from k cross join b
$function$;
-- stg_submit 백업은 2026-12-07_submit_before_bal.sql (그 뒤 'vs' 추가만)
