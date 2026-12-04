-- 백업: 2026-12-04 저녁 변경 전 (stg_set_team, stg_public_state). 되돌릴 때 이 파일을 실행
CREATE OR REPLACE FUNCTION public.stg_set_team(p_token uuid, p_team integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p stg_participants;
begin
  select * into p from stg_participants where token = p_token;
  if not found then raise exception 'no_player'; end if;
  if not exists(select 1 from stg_teams where event_id = p.event_id and idx = p_team) then raise exception 'bad_team'; end if;
  update stg_participants set team_idx = p_team where id = p.id;
end $function$;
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
              select y.name, y.team, y.score, y.label, y.rk, y.pts,
                (select coalesce(sum(q.pts),0) from (
                   select r.participant_id, case when ss.game_id = 'luck' then r.score else (count(*) over (partition by r.session_id)) - (rank() over (partition by r.session_id order by r.score desc)) + 1 end pts
                   from stg_results r join stg_sessions ss on ss.id = r.session_id
                   where ss.event_id = e.id and ss.status = 'confirmed' and r.status in ('ok','approved')) q where q.participant_id = y.pid) total
              from (select x.participant_id pid, p.nickname name, x.team_idx team, x.score, x.label,
                      rank() over (order by x.score desc) rk,
                      case when s.game_id = 'luck' then x.score else (count(*) over ()) - (rank() over (order by x.score desc)) + 1 end pts
                    from stg_results x join stg_participants p on p.id = x.participant_id
                    where x.session_id = s.id and x.status in ('ok','approved')) y
              order by y.score desc limit 200) z)) end,
    'mvp', (select coalesce(jsonb_agg(m),'[]') from (
        select p.nickname name, p.team_idx team, sum(q.pts) pts from (
          select r.participant_id, case when ss.game_id = 'luck' then r.score else (count(*) over (partition by r.session_id)) - (rank() over (partition by r.session_id order by r.score desc)) + 1 end pts
          from stg_results r join stg_sessions ss on ss.id = r.session_id where ss.event_id = e.id and ss.status = 'confirmed' and r.status in ('ok','approved')) q
        join stg_participants p on p.id = q.participant_id group by p.id order by pts desc limit 200) m),
    'draw', (select to_jsonb(d) from (select id, prize, method, winner, pool_size from stg_prize_draws where event_id = e.id order by id desc limit 1) d)
  );
end $function$;
