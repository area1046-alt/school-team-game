-- 2026-12-04 저녁: 개인 순위 점수에도 '압도적 1등' 보너스(+1~2), 학생 스스로 나가기, 학생의 모둠 바꾸기 막기
-- 개인 점수(한 게임) = 참가자 수 - 순위 + 1 (운빨 핀볼은 떨어진 칸 점수). 1등이 혼자이고 크게 앞서면 보너스:
--   3명 이상: (1등-2등) 차이가 (2등-꼴찌) 차이 이상이면 +1, 두 배 이상이면 +2
--   2명이거나 2등=꼴찌: 1등이 2등의 1.5배 이상이면 +1, 2배 이상(또는 2등이 0 이하)이면 +2
create or replace function public.stg_session_pts(p_session uuid)
returns table(participant_id uuid, pts numeric, bonus int)
language sql stable security definer set search_path to 'public' as $$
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
$$;
revoke all on function public.stg_session_pts(uuid) from public, anon, authenticated;

create or replace function public.stg_leave(p_token uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  delete from stg_participants where token = p_token;
end $$;
revoke all on function public.stg_leave(uuid) from public; grant execute on function public.stg_leave(uuid) to anon, authenticated;

-- 학생은 모둠을 스스로 바꾸지 못해요 (선생님은 진행자 화면 명단에서 바꿔요)
create or replace function public.stg_set_team(p_token uuid, p_team integer)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  raise exception 'team_locked';
end $$;

CREATE OR REPLACE FUNCTION public.stg_public_state(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e stg_events; s stg_sessions;
begin
  select * into e from stg_events where code = p_code and deleted_at is null;
  if not found then return null; end if;
  select * into s from stg_sessions where event_id = e.id and status <> 'cancelled' order by created_at desc limit 1;
  return jsonb_build_object(
    'now', floor(extract(epoch from clock_timestamp())*1000),
    'title', e.title, 'stage', e.stage, 'ended', e.ended_at is not null,
    'cls', e.settings->>'className',
    'teams', (select coalesce(jsonb_agg(jsonb_build_object('idx',t.idx,'name',t.name,'color',t.color,
        'n',(select count(*) from stg_participants p where p.event_id = e.id and p.team_idx = t.idx)) order by t.idx),'[]')
      from stg_teams t where t.event_id = e.id),
    'totals', (select coalesce(jsonb_object_agg(t.idx,
        coalesce((select sum(ts.points) from stg_team_scores ts join stg_sessions ss on ss.id = ts.session_id where ts.event_id = e.id and ts.team_idx = t.idx and ss.status = 'confirmed'),0)
      + coalesce((select sum(a.delta) from stg_score_audit a where a.event_id = e.id and a.team_idx = t.idx),0)),'{}')
      from stg_teams t where t.event_id = e.id),
    'players', (select count(*) from stg_participants where event_id = e.id),
    'session', case when s.id is null then null else jsonb_build_object('id',s.id,'game',s.game_id,'mode',s.mode,'agg',s.agg,'seed',s.seed,
        'duration',s.duration,'difficulty',s.difficulty,'status',s.status,
        'start',floor(extract(epoch from s.started_at)*1000),'end',floor(extract(epoch from s.ends_at)*1000),'left',s.paused_left,
        'submitted',(select count(*) from stg_results x where x.session_id = s.id),'content',s.content) end,
    'result', case when s.status = 'confirmed' then jsonb_build_object(
        'best',(select jsonb_build_object('name',p.nickname,'team',x.team_idx,'label',x.label,'score',x.score) from stg_results x join stg_participants p on p.id = x.participant_id where x.session_id = s.id and x.status in ('ok','approved') order by x.score desc, x.submitted_at limit 1),
        'dayBest',(select jsonb_build_object('name',p.nickname,'team',x.team_idx,'label',x.label,'score',x.score,'sid',x.session_id) from stg_results x join stg_sessions ss on ss.id = x.session_id join stg_participants p on p.id = x.participant_id where ss.event_id = e.id and ss.game_id = s.game_id and ss.status = 'confirmed' and x.status in ('ok','approved') order by x.score desc, x.submitted_at limit 1),
        'plays',(select count(*) from stg_sessions ss where ss.event_id = e.id and ss.game_id = s.game_id and ss.status = 'confirmed'),
        'teams',(select coalesce(jsonb_agg(jsonb_build_object('idx',team_idx,'value',round(value,1),'n',n,'rank',rank,'points',points,'bonus',bonus) order by rank, team_idx),'[]') from stg_team_scores where session_id = s.id),
        'top',(select coalesce(jsonb_agg(z),'[]') from (
              select y.name, y.team, y.score, y.label, y.rk, y.pts, y.bonus,
                (select coalesce(sum(sp.pts),0) from stg_sessions ss cross join lateral stg_session_pts(ss.id) sp
                   where ss.event_id = e.id and ss.status = 'confirmed' and sp.participant_id = y.pid) total
              from (select x.participant_id pid, p.nickname name, x.team_idx team, x.score, x.label,
                      rank() over (order by x.score desc) rk, coalesce(sp.pts, 0) pts, coalesce(sp.bonus, 0) bonus
                    from stg_results x join stg_participants p on p.id = x.participant_id
                    left join stg_session_pts(s.id) sp on sp.participant_id = x.participant_id
                    where x.session_id = s.id and x.status in ('ok','approved')) y
              order by y.score desc limit 200) z)) end,
    'mvp', (select coalesce(jsonb_agg(m),'[]') from (
        select p.nickname name, p.team_idx team, sum(q.pts) pts from (
          select sp.participant_id, sp.pts from stg_sessions ss cross join lateral stg_session_pts(ss.id) sp where ss.event_id = e.id and ss.status = 'confirmed') q
        join stg_participants p on p.id = q.participant_id group by p.id order by pts desc limit 200) m),
    'draw', (select to_jsonb(d) from (select id, prize, method, winner, pool_size from stg_prize_draws where event_id = e.id order by id desc limit 1) d)
  );
end $function$;
