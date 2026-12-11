-- 2026-12-11 함성 대결 → 회로 구조대 (새 게임 ID 'circuit'). 'cheer' 행은 예전 기록을 위해 그대로 둬요.
-- 점수 상한: 연습판 제외 최대 6판 × (100 + 빠르기 20 + 회전 10) = 780 → 800
insert into stg_game_limits(game_id, per_sec, max_abs, mode) values ('circuit', null, 800, 'individual') on conflict (game_id) do update set max_abs = 800;
