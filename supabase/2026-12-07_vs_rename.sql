-- 2026-12-07: 밸런스 게임 id를 'bal'(색깔 풍선과 겹침)에서 'vs'로 바로잡음.
-- stg_submit의 server_only 목록, stg_bal_pick·stg_bal_score의 게임 확인을 'vs'로 바꿈 (적용한 내용은 2026-12-07_survival_swap_gun.sql의 stg_submit에 포함)
insert into stg_game_limits(game_id, per_sec, max_abs, mode) values ('vs', null, 8, 'individual') on conflict (game_id) do nothing;
