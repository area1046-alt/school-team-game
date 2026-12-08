-- 2026-12-08: 🎨 색깔 찾기(hue). 사진은 서버에 저장하지 않음(실시간 신호로만 전광판·진행자 화면에 잠깐 표시)
insert into stg_game_limits(game_id, per_sec, max_abs, mode) values ('hue', null, 3000, 'individual') on conflict (game_id) do nothing;
-- stg_hue_fix(p_session, p_pid, p_ok, p_sec): 선생님 정정 — 정답이면 기록 생성/복구, 오답이면 status 'void'
-- (적용한 함수 본문은 Supabase 마이그레이션 stg_hue_20261208 참고)
