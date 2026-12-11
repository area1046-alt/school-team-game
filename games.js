/* SCHOOL TEAM GAME — 게임 목록(TB.G) + 공통 엔진 (진행자·전광판·참가자 화면 공용) */
const TB = {};
TB.rng = s => { let a = s >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
TB.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
TB.COLS = ['#ff5a5f', '#3d8bff', '#ffb020', '#2fd18b', '#b36bff', '#ff4fa3', '#25c7e8', '#c08a52', '#a6e22e', '#ff7a1a', '#6c7bff', '#ffd23f'];
TB.md = s => TB.esc(s).replace(/\*\*(.+?)\*\*/g, '<mark>$1</mark>').replace(/([^\s>])([.!?])(<\/mark>)?\s+/g, '$1$2$3<br>'); // 문장 끝에서만 줄바꿈 ("? 상자"처럼 앞이 빈칸이면 그대로)
TB.plain = s => String(s || '').replace(/\*\*/g, '');
/* 학생마다 다른 문제: 판 시드 + 내 참가자 id를 섞은 난수 (같은 학생이 다시 열어도 같은 문제) */
TB.mineRng = (seed, salt) => { let h = 2166136261 >>> 0; const k = String(TB.MYPID || '') + '|' + (salt || ''); for (let i = 0; i < k.length; i++) { h ^= k.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return TB.rng(((seed || 1) ^ h) >>> 0); };
TB.mineShuf = (R, a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
TB.ac = null; TB.sound = true; TB.RUNO = null; TB.MYPID = null; TB.LUCK = null;
TB.vib = p => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} };
TB.hcol = s => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return TB.COLS[h % 12]; };
try { TB.sound = localStorage.getItem('stg_sound') !== '0'; } catch (e) {}
TB.tilt = !(window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) ? 'na' : 'ask'; // 'na' 권한 필요 없음(안드로이드 등), 'ask' 아직, 'granted', 'denied'
/* 12/11 권한 정리: 화면을 누를 때는 '소리 출력'만 깨워요(권한 창 없음). 흔들기·기울기 센서는 그 게임에서 학생이 '센서 켜기'를 누를 때만 물어봐요 (TB.askMotion) */
TB.unlock = () => { const ps = []; try { TB.ac = TB.ac || new (window.AudioContext || window.webkitAudioContext)(); ps.push(TB.ac.resume()); } catch (e) {} return Promise.allSettled(ps); };
TB.askMotion = () => { const ps = []; // 아이폰만 허용 창이 떠요. 안드로이드 등은 바로 'na'
  try { if (window.DeviceMotionEvent && DeviceMotionEvent.requestPermission) ps.push(DeviceMotionEvent.requestPermission()); } catch (e) {}
  try { if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) ps.push(DeviceOrientationEvent.requestPermission().then(r => { TB.tilt = r; return r; })); } catch (e) {}
  return Promise.allSettled(ps).then(rs => { if (rs.some(r => r.status === 'rejected' || r.value === 'denied')) TB.tilt = 'denied'; return TB.tilt; }); };
TB.tone = (f, d = .15, when = 0, vol = .22) => {
  if (!TB.ac) { try { TB.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } const ac = TB.ac; if (!ac || !TB.sound) return; if (ac.state === 'suspended') { try { ac.resume(); } catch (e) {} }
  try { const o = ac.createOscillator(), g = ac.createGain(), t = when || ac.currentTime; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + .02); } catch (e) {}
};
/* 피아노 소리: 기음 + 배음, 부드럽게 사라짐 */
TB.piano = (f, d = .5, when = 0) => {
  if (!TB.ac) { try { TB.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } const ac = TB.ac; if (!ac || !TB.sound) return; if (ac.state === 'suspended') { try { ac.resume(); } catch (e) {} }
  try { const t = when || ac.currentTime, g = ac.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.62, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + d); g.connect(ac.destination);
    [[1, 'triangle', 1], [2, 'sine', .35], [3, 'sine', .12]].forEach(([m, ty, v]) => { const o = ac.createOscillator(), og = ac.createGain(); o.type = ty; o.frequency.value = f * m; og.gain.value = v; o.connect(og).connect(g); o.start(t); o.stop(t + d + .05); }); } catch (e) {}
};
TB.sfx = k => { if (k === 'go') { TB.tone(660, .12); TB.tone(990, .25, (TB.ac ? TB.ac.currentTime : 0) + .12); } else if (k === 'end') { TB.tone(520, .2); TB.tone(390, .35, (TB.ac ? TB.ac.currentTime : 0) + .18); } else if (k === 'tick') TB.tone(440, .06, 0, .12); };

/* 게임 실행기 */
/* 게임마다 필요한 것: 권한(센서·마이크), 대체 조작, 전광판 필요 여부 — 진행자·학생 화면이 같이 써요 */
TB.NEED = { mafia: { tv: 1 }, shake: { p: '📳 흔들기', alt: '버튼 연타로 대신' }, kart: { tv: 1 }, luck: { tv: 1 }, star: { p: '📱 기울기', alt: '원 안을 끌어서 대신', tv: 1 }, run: { tv: 1 }, vs: { tv: 1 }, loyal: { tv: 1 }, sum21: { tv: 1 }, mugung: { tv: 1 }, gun: { tv: 1 }, swap: { tv: 1 }, hue: { tv: 1 } };
/* 🔀 점수 바꾸기 시간표 (진행자·전광판·폰이 똑같이 계산): C = 카운트다운이 끝나는 순간(시작 5초 뒤 ~ 끝나기 8초 전 사이, 시드로 무작위), R = 1.5초 긴장 뒤 실제로 바꾸는 순간 */
TB.swapPlan = (seed, start, dur) => { const D = dur || 30, fr = (((seed || 1) * 9301 + 49297) % 233280) / 233280, C = start + (5 + fr * Math.max(1, D - 17)) * 1000; return { C, R: C + 1500 }; }; // 시간이 다 되기 전에 꼭 결과가 나오고, 종료는 진행자가 스페이스바로 해요
TB.calm = (() => { try { return localStorage.getItem('stg_calm') === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
/* 게임 공통 틀: 목표 한 줄 + 게임 칸 + 피드백 한 줄. 다시 만든 게임은 모두 이 틀을 써요 */
TB.shell = (c, goal, inner) => {
  c.ar.innerHTML = `<div class="gs"><div class="gs-goal" role="note">🎯 ${goal}</div><div class="gs-main">${inner}</div><div class="gs-fb" id="gsfb" aria-live="polite">&nbsp;</div></div>`;
  let ft = 0; c.fb = (t, tone) => { const e = c.$('#gsfb'); if (!e) return; e.textContent = t; e.className = 'gs-fb ' + (tone || '') + ' pop'; clearTimeout(ft); ft = setTimeout(() => { e.classList.remove('pop'); }, 360); };
  c.float = (host, x, y, t, col) => { if (!host) return; const f = document.createElement('div'); f.className = 'gs-float'; f.textContent = t; f.style.left = x + 'px'; f.style.top = y + 'px'; f.style.color = col || '#ffd23f'; host.appendChild(f); setTimeout(() => f.remove(), 720); };
  return c.ar.querySelector('.gs-main');
};
/* 캔버스 게임의 목표 한 줄 (공통 틀과 같은 모양) */
TB.GOAL = { lemon: '과일을 손가락으로 <b style="color:#ffd23f">쓱 그어서</b> 베요 · 💣 폭탄은 -3 · 연속으로 베면 콤보 보너스', tower: '움직이는 블록이 <b style="color:#ffd23f">아래 블록 위에 올 때</b> 탭! · 딱 맞추면 퍼펙트 +2점', lines: '◀ ▶ 옮기기 · <b style="color:#b36bff">🔄 돌리기</b>(판을 톡 눌러도 돼요) · <b style="color:#ff7a1a">⬇ 내리기</b> = 바로 떨어뜨리기', bomb: '모듈마다 <b style="color:#ffd23f">지시를 읽고</b> 풀어요 · 틀리면 실수 램프 +1, <b style="color:#ff5a5f">3번이면 펑</b>', meteor: '화면에 손가락을 대면 생기는 <b style="color:#25c7e8">🕹 조이스틱</b>으로 우주선을 움직여 <b style="color:#ffd23f">날아오는 것을 피해요</b> · 목숨 3개, 부딪히면 잠깐 무적', beat: '음표가 <b style="color:#ffd23f">노란 선에 닿는 순간</b> 그 줄을 탭 · 4줄 · 정확할수록 퍼펙트!', kart: '', bowl: '아래 버튼으로 <b style="color:#ffd23f">조준</b> → 레인 아래에서 <b style="color:#ffd23f">위로 짧게 쓱</b> · 옆으로 그으면 <b style="color:#25c7e8">회전(훅)</b>', throw: '콩주머니를 <b style="color:#ffd23f">뒤로 당겼다가 놓아요</b> · 많이 당길수록 세게 · <b style="color:#ffd23f">45° 근처</b>가 가장 멀리 · 3번 중 최고 기록' };
TB.goalHtml = id => TB.GOAL[id] ? `<div class="gs-goal" role="note" style="flex:none">🎯 ${TB.GOAL[id]}</div>` : '';
TB.run = (g, ar, hT, hS, o) => {
  let IV = [], TO = [], stops = [], fin = 0;
  const r = TB.rng(o.seed || 1), paused = () => !!(o.paused && o.paused());
  const stopAll = () => { IV.forEach(clearInterval); TO.forEach(clearTimeout); stops.forEach(f => { try { f(); } catch (e) {} }); IV = []; TO = []; stops = []; document.onkeydown = null; };
  const c = {
    ar, r, lv: o.lv || 2, D: o.dur || 0, sid: o.sid || null, vsPick: o.pick, myRole: o.myRole, peek: o.peek, mafiaMe: o.mafiaMe, mafiaAct: o.mafiaAct, nick: o.nick || '', teamN: o.teamN || 0, myTeam: o.myTeam, /* 밸런스 게임 선택을 서버로 보내는 함수 (c.pick이라는 이름은 폭탄 해체의 '무작위 고르기'와 겹쳐서 바꿨어요) */ seedRaw: o.seed || 1, t0: o.t0 || 0, now: o.now || (() => Date.now()), flag: f => o.flag && o.flag(f), live: v => o.live && o.live(v), content: o.content || null, ri: n => Math.floor(r() * n),
    shuf(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
    $: s => ar.querySelector(s),
    every: (f, ms) => { const i = setInterval(() => { if (!paused()) f(); }, ms); IV.push(i); return i; },
    after: (f, ms) => { const i = setTimeout(f, ms); TO.push(i); return i; },
    onStop: f => stops.push(f), over: () => fin, paused,
    score(v, txt) { hS.textContent = txt != null ? txt : Math.round(v) + '점'; o.live && o.live(Math.round(v)); },
    time(secs, end) {
      let left = (o.dur || secs) * 1000; if (o.maxMs != null) left = Math.min(left, o.maxMs);
      let last = performance.now(), warned = 0;
      const t = () => { const n = performance.now(); if (!paused()) left -= n - last; last = n; const x = Math.max(0, left / 1000); hT.textContent = g.noTime ? '' : g.hideTime ? '⏱ ?' : x.toFixed(1) + '초'; hT.classList.toggle('hot', !g.hideTime && !g.noTime && x <= 5); if (!g.hideTime && !g.noTime && x <= 3 && Math.ceil(x) !== warned && x > 0) { warned = Math.ceil(x); TB.sfx('tick'); } if (x <= 0 && !fin) end(); };
      t(); const i = setInterval(t, 100); IV.push(i);
    },
    done(s, l) { if (fin) return; fin = 1; stopAll(); TB.sfx('end'); o.done(Math.round(s), String(l)); },
    send: p => o.send && o.send(p),
    host: null,
    canvas(extra, fit) {
      ar.innerHTML = TB.goalHtml(g.id) + '<canvas class="cv"></canvas>' + (extra || '');
      const cv = ar.querySelector('canvas');
      if (fit) { // 폰 높이에 맞춰 게임판 + 아래 버튼이 한 화면에 들어오게 줄여요
        ar.style.minHeight = '0'; const below = [...ar.children].filter(e => e !== cv && e.getBoundingClientRect().top >= cv.getBoundingClientRect().top).reduce((a, e) => a + e.getBoundingClientRect().height + 14, 0);
        const top = cv.getBoundingClientRect().top + (scrollY || 0), avail = (innerHeight || 640) - top - below - 16; cv.style.height = Math.max(200, Math.min(560, avail)) + 'px'; try { scrollTo(0, Math.max(0, ar.getBoundingClientRect().top + scrollY - 4)); } catch (e) {} }
      const W = cv.clientWidth, H = cv.clientHeight, d = devicePixelRatio || 1;
      cv.width = W * d; cv.height = H * d; const x = cv.getContext('2d'); x.scale(d, d); return { cv, x, W, H };
    }
  };
  hT.textContent = ''; hS.textContent = '';
  try { g.run(c); TB.sfx('go'); } catch (e) { console.error(e); c.done(0, '오류'); }
  return { stop() { fin = 1; stopAll(); }, host: v => { if (c.host) c.host(v); } };
};

/* 🔫 딱총 서바이벌: 경기장(1000×600)과 상자 배치는 시드로 정해서 진행자·전광판이 똑같이 그려요 */
TB.GUN = { W: 1000, H: 600, SP: 210, BS: 1500, BL: .6, CD: .05, HR: 20, PR: 16 }; // 이동 초속 210, 탄환 초속 1500(사거리 900), 0.05초마다 발사
TB.gunMap = seed => { const R = TB.rng((seed || 1) ^ 0x2c1b3c6d), C = []; let g = 0;
  while (C.length < 7 && g++ < 200) { const w = 60 + R() * 70, h = 40 + R() * 60, x = 80 + R() * (1000 - 160 - w), y = 70 + R() * (600 - 140 - h); if (Math.hypot(x + w / 2 - 500, y + h / 2 - 300) < 90) continue; if (C.some(q => x < q.x + q.w + 50 && x + w + 50 > q.x && y < q.y + q.h + 50 && y + h + 50 > q.y)) continue; C.push({ x, y, w, h }); }
  return C; };
TB.gunDraw = (cv, S, me) => { const dpr = devicePixelRatio || 1, Wc = cv.clientWidth, Hc = cv.clientHeight; if (!Wc || !Hc) return; if (cv.width !== Math.round(Wc * dpr)) { cv.width = Wc * dpr; cv.height = Hc * dpr; } const x = cv.getContext('2d'), k = Math.min(Wc / 1000, Hc / 600), ox = (Wc - 1000 * k) / 2, oy = (Hc - 600 * k) / 2;
  const now = performance.now(); if (cv._gunSid !== S.sid) { cv._gunSid = S.sid; cv._gunSmooth = {}; cv._gunAt = now; } const cache = cv._gunSmooth || (cv._gunSmooth = {}), dt = Math.min(.05, Math.max(.001, (now - (cv._gunAt || now)) / 1000)); cv._gunAt = now;
  x.setTransform(dpr, 0, 0, dpr, 0, 0); x.fillStyle = '#0d0b16'; x.fillRect(0, 0, Wc, Hc); x.translate(ox, oy); x.scale(k, k);
  const g = x.createLinearGradient(0, 0, 0, 600); g.addColorStop(0, '#286341'); g.addColorStop(1, '#153d2d'); x.fillStyle = g; x.fillRect(0, 0, 1000, 600);
  x.strokeStyle = '#ffffff0c'; x.lineWidth = 1; for (let i = 50; i < 1000; i += 50) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 600); x.stroke(); } for (let i = 50; i < 600; i += 50) { x.beginPath(); x.moveTo(0, i); x.lineTo(1000, i); x.stroke(); }
  x.strokeStyle = '#b8f1c422'; x.lineWidth = 3; x.beginPath(); if (x.roundRect) x.roundRect(18, 18, 964, 564, 28); else x.rect(18, 18, 964, 564); x.stroke();
  // 건물: 위에서 비스듬히 내려다본 작은 건물 (옥상 + 앞벽 창문 + 그림자). 충돌 범위는 바닥 사각형(q) 그대로
  (S.C || []).forEach(q => { const rr = Math.abs(Math.round(q.x * 7 + q.y * 13)) % 4, PAL = [['#d9725a', '#a8483a', '#7a2f27', '#f3c7a8'], ['#5fa7b5', '#3d7685', '#28505b', '#cdeef2'], ['#8d93a8', '#5f6578', '#3e4352', '#e2e5ef'], ['#d8b26e', '#a7813f', '#755a2a', '#fbe8bf']][rr], d = Math.max(12, Math.min(26, q.h * .32)), rh = q.h - d, rad = 8;
    const rnd = (X, Y, W, H, R) => { x.beginPath(); if (x.roundRect) x.roundRect(X, Y, W, H, R); else x.rect(X, Y, W, H); };
    x.save(); x.fillStyle = '#00000055'; x.filter = 'blur(6px)'; rnd(q.x + 8, q.y + 10, q.w, q.h, rad); x.fill(); x.restore(); // 부드러운 그림자
    const fw = x.createLinearGradient(0, q.y + rh, 0, q.y + q.h); fw.addColorStop(0, PAL[1]); fw.addColorStop(1, PAL[2]); x.fillStyle = fw; rnd(q.x, q.y + rh - rad, q.w, d + rad, rad); x.fill(); // 앞벽
    const nw = Math.max(1, Math.floor((q.w - 14) / 22)), ww = 10, gap = (q.w - nw * ww) / (nw + 1); // 앞벽 창문 (불 켜진 창 몇 개)
    for (let i = 0; i < nw; i++) { const lit = (Math.abs(Math.round(q.x + i * 31 + q.y)) % 3) === 0; x.fillStyle = lit ? '#ffe9a3' : '#1d2433cc'; rnd(q.x + gap + i * (ww + gap), q.y + rh + d * .25, ww, d * .5, 2); x.fill(); if (lit) { x.fillStyle = '#ffe9a344'; rnd(q.x + gap + i * (ww + gap) - 2, q.y + rh + d * .25 - 2, ww + 4, d * .5 + 4, 3); x.fill(); } }
    const rg = x.createLinearGradient(q.x, q.y, q.x + q.w, q.y + rh); rg.addColorStop(0, PAL[0]); rg.addColorStop(1, PAL[1]); x.fillStyle = rg; rnd(q.x, q.y, q.w, rh, rad); x.fill(); // 옥상
    x.strokeStyle = PAL[3] + 'aa'; x.lineWidth = 2.5; rnd(q.x + 1.5, q.y + 1.5, q.w - 3, rh - 3, rad - 1); x.stroke(); // 옥상 난간 빛
    x.strokeStyle = '#00000030'; x.lineWidth = 2; rnd(q.x + 7, q.y + 7, q.w - 14, rh - 14, 5); x.stroke(); // 안쪽 난간
    if (q.w > 54 && rh > 38) { const ax = q.x + q.w * .62, ay = q.y + rh * .22, aw = Math.min(26, q.w * .26), ah = Math.min(18, rh * .3); x.fillStyle = '#00000033'; rnd(ax + 3, ay + 4, aw, ah, 3); x.fill(); x.fillStyle = '#dfe4ea'; rnd(ax, ay, aw, ah, 3); x.fill(); x.strokeStyle = '#9aa3ad'; x.lineWidth = 1.5; for (let k = 1; k < 4; k++) { x.beginPath(); x.moveTo(ax + 3, ay + ah * k / 4); x.lineTo(ax + aw - 3, ay + ah * k / 4); x.stroke(); } } // 실외기
    if (q.w > 40 && rh > 30) { const tx2 = q.x + q.w * .28, ty2 = q.y + rh * .58, tr = Math.min(10, q.w * .1, rh * .18); x.fillStyle = '#00000033'; x.beginPath(); x.arc(tx2 + 2, ty2 + 3, tr, 0, 7); x.fill(); const tg2 = x.createRadialGradient(tx2 - tr * .3, ty2 - tr * .3, 1, tx2, ty2, tr); tg2.addColorStop(0, '#ffffff'); tg2.addColorStop(1, '#8fa0b3'); x.fillStyle = tg2; x.beginPath(); x.arc(tx2, ty2, tr, 0, 7); x.fill(); } // 물탱크
    x.strokeStyle = '#00000055'; x.lineWidth = 1.5; rnd(q.x, q.y, q.w, q.h, rad); x.stroke(); });
  // 탄환: 짧은 빛 궤적 + 밝은 머리 ([x, y, 각도])
  // 총알: 캐릭터(반지름 약 16)에 비해 눈에 잘 띄게 — 긴 꼬리 + 빛 번짐 + 밝은 심 (맞는 범위는 진행자 화면 계산 그대로)
  (S.B || []).forEach(b => { const a = b[2] || 0, tx = b[0] - Math.cos(a) * 78, ty = b[1] - Math.sin(a) * 78, tg = x.createLinearGradient(tx, ty, b[0], b[1]); tg.addColorStop(0, '#ff7a1a00'); tg.addColorStop(.6, '#ffb23f88'); tg.addColorStop(1, '#fff6c8');
    x.strokeStyle = tg; x.lineWidth = 10; x.lineCap = 'round'; x.beginPath(); x.moveTo(tx, ty); x.lineTo(b[0], b[1]); x.stroke();
    const gl = x.createRadialGradient(b[0], b[1], 2, b[0], b[1], 18); gl.addColorStop(0, '#fff6c8ee'); gl.addColorStop(.45, '#ffd23f88'); gl.addColorStop(1, '#ffd23f00'); x.fillStyle = gl; x.beginPath(); x.arc(b[0], b[1], 18, 0, 7); x.fill();
    x.fillStyle = '#fffbe6'; x.beginPath(); x.arc(b[0], b[1], 7, 0, 7); x.fill(); x.strokeStyle = '#ff9a1a'; x.lineWidth = 2; x.stroke(); });
  // 캐릭터: 우리반 달리기와 같은 둥근 몸·얼굴 (TB.chibi). 움직이면 팔다리가 달리고, 보는 쪽으로 좌우가 바뀌어요
  (S.P || []).slice().sort((a, b) => (a.l > 0) - (b.l > 0) || a.y - b.y).forEach((p, ix) => { const out = p.l <= 0, mine = p.k === me, old = cache[p.k] || (cache[p.k] = { x: p.x, y: p.y, d: p.d || 0, ph: 0 });
    const kx = S.raw ? 1 : 1 - Math.exp(-dt * 12); old.x += (p.x - old.x) * kx; old.y += (p.y - old.y) * kx; const da = Math.atan2(Math.sin((p.d || 0) - old.d), Math.cos((p.d || 0) - old.d)); old.d += da * (1 - Math.exp(-dt * 16));
    if (p.m) old.ph += dt * 9; const px = old.x, py = old.y, face = Math.cos(old.d) >= 0 ? 1 : -1, sz = 30;
    x.save(); x.globalAlpha = out ? .5 : p.i && Math.floor(now / 90) % 2 ? .45 : 1;
    x.fillStyle = '#00000045'; x.beginPath(); x.ellipse(px, py + 3, sz * .7, sz * .22, 0, 0, 7); x.fill();
    if (mine && !out) { const pu = 1 + Math.sin(now / 160) * .12; x.fillStyle = '#ffd23f30'; x.beginPath(); x.arc(px, py - sz * .6, sz * 1.25 * pu, 0, 7); x.fill(); x.strokeStyle = '#ffd23f'; x.lineWidth = 3; x.beginPath(); x.arc(px, py - sz * .6, sz * 1.35 * pu, 0, 7); x.stroke();
      x.fillStyle = '#ffd23f'; x.beginPath(); const ay = py - sz * 2.35 - Math.sin(now / 200) * 4; x.moveTo(px, ay + 12); x.lineTo(px - 10, ay); x.lineTo(px + 10, ay); x.fill(); x.font = "400 15px 'Black Han Sans',sans-serif"; x.textAlign = 'center'; x.fillText('나', px, ay - 3); } // 내 캐릭터: 금색 테두리 + ▼나 화살표
    x.translate(px, py); x.scale(face, 1); if (out) x.rotate(-1.35);
    TB.chibi(x, sz, { color: p.c || '#25c7e8', me: mine, stun: out }, old.ph * 1.2, { arm: out ? null : (face > 0 ? old.d : Math.PI - old.d), still: !p.m });
    x.restore();
    if (!out) for (let h = 0; h < 3; h++) { x.fillStyle = h < p.l ? '#ff6675' : '#ffffff35'; x.beginPath(); x.arc(px - 10 + h * 10, py - sz * 1.65, 4, 0, 7); x.fill(); }
    x.save(); x.globalAlpha = out ? .55 : 1; x.fillStyle = mine ? '#fff1a8' : '#fff'; x.font = "800 14px 'Gothic A1',sans-serif"; x.textAlign = 'center'; x.shadowColor = '#000'; x.shadowBlur = 5; x.fillText((out ? '💀 ' : '') + (p.n || ''), px, py + 20); x.restore(); });
};
/* 🎨 색깔 찾기: 목표 색은 시드로 정해요(모두 같은 색). 판정은 HSV 범위로 넉넉하게 (조명·그림자 여유) */
TB.HUES = [{ k: 'red', name: '빨간색', css: '#ff3b3b', h: [[0, 18], [335, 360]] }, { k: 'yellow', name: '노란색', css: '#ffd400', h: [[38, 72]] }, { k: 'blue', name: '파란색', css: '#2f6dff', h: [[185, 258]] }, { k: 'green', name: '초록색', css: '#22b45a', h: [[78, 165]] }];
TB.hueTarget = seed => TB.HUES[Math.floor(TB.rng((seed || 1) ^ 0x1f3a5c7e)() * TB.HUES.length)];
TB.hueMatch = (T, r, g, b) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), v = mx / 255, s = mx ? (mx - mn) / mx : 0; if (v < .22 || s < (T.k === 'yellow' ? .38 : .32)) return false;
  let h; const dd = mx - mn; if (mx === r) h = ((g - b) / dd) % 6; else if (mx === g) h = (b - r) / dd + 2; else h = (r - g) / dd + 4; h = (h * 60 + 360) % 360;
  return T.h.some(([a, z]) => h >= a && h <= z); };
/* ⚖️ 밸런스 게임: 정말 고르기 어려운 둘 중 하나 (진행자가 행사마다 바꿀 수 있어요). 한 판 8문제, 한 문제 8초(고르기 5초 + 결과 3초). 기본 문제 214개 */
TB.BALQ = [["매일 급식 후식 두 개", "일주일에 한 번 좋아하는 메뉴"], ["시험은 없지만 매일 숙제 30분", "숙제는 없지만 시험 두 번"], ["교실 자리 1년 동안 고정", "매주 자리 바꾸기"], ["쉬는 시간마다 5분 더", "점심시간 15분 더"], ["수업 중 졸리지 않지만 밤 10시에 잠듦", "새벽 2시까지 안 졸리지만 아침에 피곤함"], ["평생 치킨 소스 하나만", "매번 랜덤 소스"], ["라면에 계란 무조건", "라면에 치즈 무조건"], ["피자 끝부분부터 먹기", "가운데부터 먹기"], ["민트초코만 먹기", "민트초코 절대 못 먹기"], ["떡볶이 평생 순한 맛", "평생 매운맛만"], ["급식 메뉴를 하루 먼저 알기", "급식 후식을 두 배로 받기"], ["체육 시간 종목 직접 고르기", "체육 시간마다 10분 일찍 끝내기"], ["시험 범위 미리 알려주기", "시험 시간 20분 더 주기"], ["모든 발표를 노래로 하기", "모든 발표를 랩으로 하기"], ["발표는 늘 첫 번째", "발표는 늘 마지막"], ["수행평가 점수 100점 보장, 대신 5분 발표", "발표는 없지만 점수는 노력만큼"], ["교과서가 매일 가벼워짐", "필통이 영원히 안 무거워짐"], ["필기하면 자동으로 예쁜 글씨", "필기 내용이 자동으로 정리됨"], ["수업 내용을 한 번에 외우기", "배운 걸 평생 안 까먹기"], ["모든 과목 1등", "좋아하는 한 과목만 전국 1등"], ["하루 동안 선생님 마음 읽기", "하루 동안 친구들 마음 읽기"], ["급식 줄 맨 앞 고정", "매점 줄 맨 앞 고정"], ["학교에 엘리베이터 생기기", "교실 의자가 소파로 바뀌기"], ["교실 에어컨 항상 딱 맞음", "교실 조명이 항상 딱 맞음"], ["내가 고른 노래가 쉬는 시간마다 나옴", "내가 고른 간식이 매일 나옴"], ["휴대폰 배터리 항상 100%", "와이파이가 언제나 초고속"], ["단톡방 알림이 전부 한 번에 옴", "알림은 없지만 직접 확인해야 함"], ["메시지 보내면 1초 만에 답장", "답장은 늦지만 항상 긴 답장"], ["사진마다 눈 감은 순간만 찍힘", "사진마다 표정이 너무 진지함"], ["셀카는 완벽하지만 풍경 사진은 흔들림", "풍경은 완벽하지만 셀카는 흔들림"], ["노래방에서 항상 첫 곡", "노래방에서 항상 마지막 곡"], ["친구들이 내 플레이리스트만 듣기", "내가 친구들 플레이리스트만 듣기"], ["게임에서 늘 좋은 아이템", "게임에서 늘 숨은 지름길 발견"], ["게임 실력 두 배", "게임 운 두 배"], ["버스가 기다려 줌", "엘리베이터가 기다려 줌"], ["어디든 순간이동, 단 하루 세 번", "하늘을 날기, 단 자전거 속도"], ["투명인간 10분", "동물과 대화 10분"], ["하루 동안 모든 문이 자동으로 열림", "하루 동안 모든 줄이 바로 줄어듦"], ["시간을 10초 되돌리기 하루 한 번", "미래를 10초 보기 하루 한 번"], ["내 방 청소가 자동", "빨래 개기가 자동"], ["평생 비 오는 날 우산 필요 없음", "평생 더운 날 땀 안 남"], ["여름 방학 하루 더", "겨울 방학 하루 더"], ["방학은 짧지만 매일 2시간 일찍 하교", "방학은 길지만 평소 하교 시간 그대로"], ["일주일 동안 교복 대신 편한 옷", "한 달 동안 가방 없이 등교"], ["학교에서 간식 한 번 무료", "학교에서 음료 한 번 무료"], ["친구와 급식 메뉴 바꾸기", "친구와 자리 바꾸기"], ["내가 만든 게임이 우리 반 인기 1위", "내가 만든 밈이 전교에서 유행"], ["내 별명이 멋지게 바뀜", "내 프로필 사진을 하루 동안 친구가 정함"], ["하루 동안 말끝마다 '대박' 붙이기", "하루 동안 모든 대답을 운율 맞춰 하기"], ["웃으면 박수 소리", "놀라면 효과음"], ["걸을 때마다 배경음악", "문 열 때마다 등장 효과"], ["모든 음식이 예쁘게 나옴", "모든 음식이 엄청 빨리 나옴"], ["평생 한 가지 음식만 최고로 맛있게", "매일 다른 음식이 무난하게 맛있게"], ["김밥 꼬다리만 먹기", "김밥 가운데만 먹기"], ["과자 봉지 마지막 한 조각 항상 내 것", "음료 마지막 한 모금 항상 내 것"], ["치킨 다리 먼저 고르기", "피자 마지막 조각 먼저 고르기"], ["아이스크림이 절대 녹지 않음", "탄산이 절대 김 빠지지 않음"], ["매일 1시간 더 자기", "매일 1시간 더 놀기"], ["일주일 동안 꿈을 영화처럼 기억", "일주일 동안 꿈을 내가 선택"], ["하루 동안 모든 동물이 나를 좋아함", "하루 동안 모든 식물이 쑥쑥 자람"], ["고양이처럼 균형 감각", "강아지처럼 후각"], ["바다 속에서 숨 쉬기", "우주에서 1분 떠 있기"], ["공룡 한 마리와 안전하게 산책", "아기 용 한 마리와 안전하게 산책"], ["작아져서 장난감 성 탐험", "커져서 구름 위 산책"], ["내 방에 비밀 미끄럼틀", "교실에 비밀 간식 서랍"], ["학교 종이 내가 고른 효과음", "급식 종이 내가 고른 노래"], ["시험 전 정답 힌트 한 개", "시험 후 점수 보너스 5점"], ["모든 문제 객관식", "모든 문제 OX"], ["수학 문제를 그림으로 보기", "영어 단어를 노래로 외우기"], ["친구와 팀 하면 능력치 상승", "혼자 하면 보상 두 배"], ["모둠 이름을 내가 정하기", "모둠 구호를 내가 정하기"], ["우리 반이 하루 동안 놀이공원", "우리 반이 하루 동안 영화관"], ["학교 축제에서 무대 주인공", "학교 축제에서 푸드트럭 사장"], ["우리 반에 보물찾기", "우리 반에 방탈출"], ["하루 동안 초능력 하나: 순간이동", "하루 동안 초능력 하나: 시간 멈추기"], ["평생 길 찾기 완벽", "평생 물건 찾기 완벽"], ["매일 새로운 모험 하나", "매일 완벽하게 계획된 하루"], ["모두가 내 농담에 웃음", "모두가 내 조언을 믿음"], ["친구와 1등 한 번", "친구 모두와 완주 한 번"], ["내가 좋아하는 일을 매일 1시간", "아무것도 안 해도 되는 하루 한 번"], ["한 달 동안 모든 일이 조금씩 잘 풀림", "하루 동안 한 가지 일이 완벽하게 풀림"], ["평생 여름만 있는 나라", "평생 겨울만 있는 나라"], ["과거로 딱 한 번 돌아가기", "미래를 딱 한 번 엿보기"], ["투명 인간 되기", "하늘을 나는 사람 되기"], ["친구 많지만 얕은 사이", "친구 적지만 깊은 사이"], ["좋아하는 일 + 적은 월급", "싫은 일 + 많은 월급"], ["1년 동안 스마트폰 없이", "1년 동안 친구 못 만나기"], ["지금 당장 1억 원", "10년 뒤 5억 원"], ["약속마다 늘 10분 지각", "약속마다 늘 1시간 일찍 도착"], ["하루 종일 말 못 하기", "하루 종일 못 듣기"], ["기억력 2배", "체력 2배"], ["잠 안 자도 되는 몸", "안 먹어도 되는 몸"], ["짜장면", "짬뽕"], ["탕수육 부먹", "탕수육 찍먹"], ["꼼꼼한 계획 여행", "발길 닿는 대로 즉흥 여행"], ["10년 전으로 돌아가기", "10년 뒤로 건너뛰기"], ["공부 잘하게 되는 약", "운동 잘하게 되는 약"], ["모든 시험 객관식", "모든 시험 서술형"], ["유명하지만 평범한 재산", "아무도 모르는 부자"], ["답을 바로 알려 주는 AI", "끝까지 질문만 던지는 스승"], ["진실을 알고 불행하기", "모르고 행복하기"], ["순간 이동 능력", "시간 멈추기 능력"], ["매일 1만 원씩 1년", "지금 한 번에 300만 원"], ["내가 모두의 비밀을 아는 세상", "모두가 내 비밀을 아는 세상"], ["시험 1등이지만 친구 없음", "꼴등이지만 친구 최고 많음"], ["한 달 방학 두 번", "두 달 방학 한 번"], ["모든 과목 80점", "한 과목 100점, 나머지 60점"], ["평생 같은 옷만 입기", "평생 같은 음식만 먹기"], ["자연 속 조용한 시골", "모든 게 편한 도시"], ["맛있지만 몸에 나쁜 음식만", "맛없지만 몸에 좋은 음식만"], ["말할 때마다 노래로", "걸을 때마다 춤추며"], ["내 미래 직업 미리 알기", "모르고 찾아가기"], ["공부 1시간이 2시간 효과", "잠 1시간이 2시간 효과"], ["고양이", "강아지"], ["바다 여행", "산 여행"], ["아이돌로 데뷔", "프로게이머로 데뷔"], ["다시 초등학생으로", "바로 서른 살로"], ["단톡방 알림 하루 500개", "하루 종일 읽씹 당하기"], ["시험 전날 밤새 공부", "시험 전날 푹 자기"], ["잘하는 일을 직업으로", "좋아하는 일을 직업으로"], ["모두에게 사랑받는 평범한 사람", "몇 명에게만 존경받는 천재"], ["자유롭지만 불안한 삶", "안정적이지만 지루한 삶"], ["친구와의 약속을 위해 거짓말", "정직하려고 약속 깨기"], ["거짓말을 알아채는 능력", "거짓말해도 절대 안 들키는 능력"], ["노벨상 받기", "올림픽 금메달"], ["평생 비행기 공짜", "평생 배달 음식 공짜"], ["평생 라면 금지", "평생 치킨 금지"], ["평생 아침형 인간", "평생 밤형 인간"], ["동물과 대화하기", "모든 외국어 하기"], ["수업 1시간 + 쉬는 시간 20분", "수업 30분 + 쉬는 시간 5분"], ["여행 가서 사진 많이 찍기", "사진 없이 눈으로만 담기"], ["영화 결말 미리 듣고 보기", "영화 대신 줄거리만 듣기"], ["엄청 덥지만 맑은 날", "시원하지만 비 오는 날"], ["혼자 하는 1등", "모둠과 함께 하는 3등"], ["남이 다 정해 주는 편한 삶", "내가 다 정해야 하는 피곤한 삶"], ["어려운 문제 끝까지 혼자 풀기", "바로 답 보고 이해하기"], ["100명 앞에서 발표", "1:1로 선생님께 혼나기"], ["매일 일기 쓰기", "매일 운동 30분"], ["늘 정답만 말하는 친구", "늘 재밌는 친구"], ["외계인이 있다는 증거 보기", "사후 세계가 있다는 증거 보기"], ["하고 싶은 말 다 하고 미움받기", "참고 사랑받기"], ["한 번 들으면 다 외우는 귀", "한 번 보면 다 외우는 눈"], ["평생 엘리베이터 금지", "평생 에스컬레이터 금지"], ["규칙은 지키되 재미없는 반", "재밌지만 규칙 없는 반"], ["1년 동안 유튜브 금지", "1년 동안 게임 금지"], ["평생 여름 방학만 있음", "평생 겨울 방학만 있음"], ["친구의 비밀 하나 알기", "내 비밀 하나 지켜지기"], ["모든 사람이 내 이름을 기억", "모든 사람이 내 얼굴을 기억"], ["평생 엘리베이터 없는 5층 집", "평생 에어컨 없는 1층 집"], ["10년 동안 같은 반 친구들", "매년 완전히 새로운 반"], ["말하면 무조건 진실만 나옴", "거짓말을 해도 아무도 모름"], ["세상 모든 책을 읽은 사람", "세상 모든 나라를 가 본 사람"], ["천재지만 게으름", "평범하지만 성실함"], ["혼자 무인도 1주일", "싫어하는 사람과 호텔 1주일"], ["평생 핸드폰 화면 깨진 채로", "평생 배터리 50%까지만"], ["졸업할 때까지 지각 0번", "졸업할 때까지 결석 0번 대신 지각 자유"], ["다른 사람 꿈에 들어가기", "내 꿈을 원하는 대로 꾸기"], ["과거의 나에게 편지 한 통", "미래의 나에게서 편지 한 통"], ["좋아하는 가수 콘서트 맨 앞자리", "좋아하는 가수와 10분 대화"], ["평생 자막 없이 영화", "평생 소리 없이 영화"], ["모든 노래 가사를 다 외움", "모든 춤을 바로 따라 함"], ["항상 5분 일찍 일어남", "항상 5분 늦게 잠듦"], ["똑똑하다는 소리 듣기", "착하다는 소리 듣기"], ["재미있는 사람", "믿음직한 사람"], ["1등 친구의 노트 빌리기", "1등 친구와 같이 공부하기"], ["사과할 일 안 만들기", "사과를 잘하는 사람 되기"], ["부모님 마음 읽기", "선생님 마음 읽기"], ["내 방이 두 배로 넓어짐", "내 방에 원하는 가구 하나"], ["평생 무료 버스", "평생 무료 택시 한 달에 한 번"], ["모든 시험 오픈북", "모든 시험 1시간 더"], ["어떤 운동이든 중간 실력", "한 가지 운동만 국가대표 실력"], ["말 잘하는 능력", "글 잘 쓰는 능력"], ["그림 실력 최고", "노래 실력 최고"], ["하루 24시간이 30시간", "일주일이 6일, 쉬는 날 이틀"], ["혼자 사는 넓은 집", "친구들과 사는 작은 집"], ["바닷가 마을에서 살기", "산속 마을에서 살기"], ["100년 전 과거 여행", "100년 뒤 미래 여행"], ["로봇 친구 한 명", "외계인 친구 한 명"], ["내 인생 영화로 만들어짐", "내 인생 책으로 쓰여짐"], ["평생 짝수 날만 행운", "평생 홀수 날만 행운"], ["모든 사람이 나를 좋아하지만 진짜 친구 없음", "몇 명만 나를 좋아하지만 진짜 친구"], ["실수해도 아무도 모름", "실수해도 모두가 웃으며 넘어감"], ["평생 키 5cm 더", "평생 시력 1.5"], ["지금 받는 칭찬 10번", "나중에 받는 큰 상 1번"], ["하고 싶은 일을 일찍 찾기", "늦게 찾지만 더 잘 맞는 일"], ["항상 정답을 아는 친구", "항상 내 편인 친구"], ["평생 단 음식 금지", "평생 짠 음식 금지"], ["평생 밥 금지", "평생 빵 금지"], ["평생 콜라 금지", "평생 아이스크림 금지"], ["삼겹살", "치킨"], ["떡볶이", "라면"], ["붕어빵 팥", "붕어빵 슈크림"], ["물냉면", "비빔냉면"], ["찍먹 소스 듬뿍", "소스 없이 담백하게"], ["짝사랑 성공 확률 50%", "고백 안 하고 평생 좋은 친구"], ["친구 생일을 절대 안 까먹음", "친구 이름을 절대 안 까먹음"], ["조별 과제 조장", "조별 과제 발표자"], ["수학 100점 국어 50점", "수학 50점 국어 100점"], ["영어 원어민처럼 말하기", "수학 문제 척척 풀기"], ["외우는 과목만 있는 학교", "이해하는 과목만 있는 학교"], ["교복 대신 체육복 매일", "교복 대신 정장 매일"], ["매일 아침 운동장 한 바퀴", "매일 저녁 책 10쪽"], ["수학여행 제주도", "수학여행 해외 한 곳"], ["반장이 되기", "부반장이 되기"], ["모두가 아는 유명인", "아무도 모르지만 세상을 바꾼 사람"], ["돈을 많이 버는 직업", "시간이 많은 직업"], ["사랑받는 막내", "믿음직한 첫째"], ["혼자 하는 여행", "친구 10명과 가는 여행"], ["100점 받고 아무도 모름", "80점 받고 모두에게 칭찬"], ["지금 하고 싶은 걸 참기", "지금 하고 나중에 후회 조금"], ["평생 계단 오를 때 숨 안 참", "평생 달릴 때 안 지침"], ["불편한 진실을 말하는 친구", "편한 거짓말을 하는 친구"], ["나만 아는 맛집", "모두가 아는 줄 서는 맛집"], ["새 폰 지금", "더 좋은 폰 1년 뒤"]];
/* 비밀 투표 게임 시간표 (서버 stg_vote_spec과 같아요): T = 교실 설득 시간, V = 폰 비밀 선택, L = 한 라운드 길이(나머지는 결과 공개), R = 라운드 수 */
TB.VOTE = { vs: { T: 11, V: 5, L: 19, R: 6, lock: 1 }, loyal: { T: 9, V: 5, L: 17, R: 3, lock: 1 }, sum21: { T: 7, V: 5, L: 16, R: 3, lock: 0 } }; // 서버 stg_vote_spec과 같아야 해요
TB.votePh = (g, t) => { const V = TB.VOTE[g]; if (t < 0) return { r: 0, ph: 'pre', left: -t }; const r = Math.floor(t / V.L), off = t - r * V.L; if (r >= V.R) return { r: V.R - 1, ph: 'end', left: 0 };
  return off < V.T ? { r, ph: 'talk', left: V.T - off, off } : off < V.T + V.V ? { r, ph: 'vote', left: V.T + V.V - off, off } : { r, ph: 'show', left: V.L - off, off }; };
// 눈치 합계 21 목표 (서버 stg_sum_base·stg_sum_target과 같은 계산)
// ⚖️ 밸런스 게임 '소수파 승리' 문제: 6문제 중 가운데 2문제(2·3번 중 하나, 4·5번 중 하나)를 판마다 시드로 골라요
TB.balMin = seed => { const sd = Math.abs(seed || 0); return [1 + (sd % 2), 3 + (Math.floor(sd / 2) % 2)]; };
// 이긴 쪽: 0(A)·1(B)·-1(동점, 모두 인정)·-2(아무도 못 이김: 소수파 문제인데 한쪽이 0명)
TB.balWin = (T, minor) => { if (T[0] === T[1]) return -1; if (!minor) return T[0] > T[1] ? 0 : 1; if (!T[0] || !T[1]) return -2; return T[0] < T[1] ? 0 : 1; };
// 🤝 의리게임 라운드 주제: 판마다 시드로 3개를 골라요 (폰·전광판 같은 주제)
TB.LOYALT = ['🍰 급식 마지막 디저트 1개! 다 같이 나눌까, 몰래 챙길까?', '🗺️ 보물 지도를 함께 찾았다! 보물을 나눌까, 들고 튈까?', '📝 조별과제 발표 전날! 다 같이 밤샘할까, 나만 쉴까?',
  '📸 단체 사진 명당 자리! 양보할까, 먼저 차지할까?', '🏀 체육대회 계주! 바통을 믿고 넘길까, 혼자 튈까?', '🍕 피자 한 판에 조각이 하나 모자라!', '☂️ 갑자기 소나기! 우산 하나를 같이 쓸까?',
  '🎁 반 공동 선물 모으기! 다 같이 낼까, 이름만 올릴까?', '🧹 대청소 시간! 다 같이 할까, 몰래 쉴까?', '🎤 장기자랑 무대! 끝까지 같이 설까, 빠질까?', '🚌 수학여행 버스 맨 뒷자리 쟁탈전!',
  '🍫 간식 한 봉지를 함께 받았다! 공평하게 나눌까?', '🧩 방탈출 마지막 단서! 같이 풀까, 혼자 나갈까?', '🏝️ 무인도 탈출 뗏목! 끝까지 같이 노를 저을까?', '🎮 협동 게임 보스전! 아이템을 나눌까, 독차지할까?',
  '🧪 과학실 실험 성공! 공을 함께 나눌까?', '⚽ 승부차기 직전! 팀을 믿을까?', '🍜 라면 하나에 젓가락 여럿!', '🏕️ 캠핑장 텐트 치기! 같이 칠까, 구경할까?', '🎈 학급 축제 부스 운영! 끝까지 지킬까?',
  '🚀 우주선 탈출 캡슐! 다 함께 탈까?', '🐉 용의 보물 동굴! 함께 들어갈까?', '🕵️ 비밀 작전 팀! 서로를 믿을까?', '🏆 마지막 라운드! 의리로 끝낼까, 배신으로 뒤집을까?'];
TB.loyalTopics = seed => { const R = TB.rng(((seed || 1) ^ 0x51ed27) >>> 0), a = TB.LOYALT.slice(0, -1); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return [a[0], a[1], R() < .5 ? TB.LOYALT[TB.LOYALT.length - 1] : a[2]]; };
TB.sumBase = (seed, r) => { if (!r) return 21; const L = [15, 17, 18, 19, 20, 22, 23, 24, 25, 26, 27, 28, 30], sd = Math.abs(seed || 0), a = sd % 13; let b = Math.floor(sd / 13) % 12; if (b >= a) b++; return L[r === 1 ? a : b]; };
TB.sumTarget = (base, m) => m <= 1 ? Math.max(1, Math.min(5, Math.round(base / 6))) : Math.max(m + 1, Math.min(5 * m - 1, Math.round(base * m / 6)));
TB.BALR = 6; TB.BALL = 19; TB.BALC = 5; TB.BALT = null;
TB.balQs = (seed, content) => { const base = Array.isArray(content) && content.length >= 2 ? content.filter(q => Array.isArray(q) && q[0] && q[1]) : TB.BALQ, R = TB.rng((seed || 1) ^ 0x5bd1e995), a = [...base];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } while (a.length < TB.BALR) a.push(...a.slice(0, TB.BALR - a.length)); return a.slice(0, TB.BALR); };
TB.parseBal = t => String(t || '').split('\n').map(l => l.split('|').map(x => x.trim())).filter(x => x[0] && x[1]).map(x => [x[0].slice(0, 40), x[1].slice(0, 40)]).slice(0, 200);
/* 기본 문제 (진행자가 행사마다 바꿀 수 있음) */
/* 초성 퀴즈 기본 문제: h = 첫 힌트, h2 = 두 번째 힌트 (사자성어 포함) */
TB.WORDS = [{w: '떡볶이', h: '분식', h2: '빨간 떡'}, {w: '아이스크림', h: '여름 간식', h2: '차갑고 달콤'}, {w: '김치찌개', h: '국물 요리', h2: '김치가 들어가요'}, {w: '치킨', h: '배달 1위', h2: '후라이드·양념'}, {w: '삼겹살', h: '고기', h2: '구워 먹는 돼지고기'}, {w: '비빔밥', h: '섞어 먹는 밥', h2: '고추장 넣고 쓱쓱'}, {w: '탕후루', h: '과일 간식', h2: '설탕 코팅'}, {w: '마라탕', h: '얼얼한 맛', h2: '중국에서 온 매운 국'}, {w: '붕어빵', h: '겨울 간식', h2: '물고기 모양'}, {w: '편의점', h: '24시간', h2: '삼각김밥 파는 곳'}, {w: '놀이공원', h: '롤러코스터', h2: '자유이용권'}, {w: '수학여행', h: '학교 행사', h2: '친구들과 떠나는 여행'}, {w: '운동회', h: '청팀 백팀', h2: '달리기·줄다리기'}, {w: '급식실', h: '점심시간', h2: '식판'}, {w: '도서관', h: '책', h2: '조용히 해야 하는 곳'}, {w: '체육대회', h: '학교 행사', h2: '반 대항 경기'}, {w: '졸업식', h: '꽃다발', h2: '학교를 마치는 날'}, {w: '방학식', h: '신나는 날', h2: '방학이 시작되는 날'}, {w: '기린', h: '목이 긴 동물', h2: '아프리카 초원'}, {w: '코끼리', h: '코가 긴 동물', h2: '귀가 커요'}, {w: '고양이', h: '야옹', h2: '츄르'}, {w: '강아지', h: '멍멍', h2: '산책 좋아함'}, {w: '펭귄', h: '남극', h2: '뒤뚱뒤뚱 걷는 새'}, {w: '햄스터', h: '작은 반려동물', h2: '해바라기씨'}, {w: '스마트폰', h: '손 안의 컴퓨터', h2: '카톡'}, {w: '노트북', h: '들고 다니는 컴퓨터', h2: '접히는 컴퓨터'}, {w: '유튜브', h: '동영상', h2: '구독과 좋아요'}, {w: '이어폰', h: '귀', h2: '음악 들을 때'}, {w: '축구', h: '월드컵', h2: '손 쓰면 반칙'}, {w: '농구', h: '덩크슛', h2: '링에 공 넣기'}, {w: '야구', h: '홈런', h2: '투수와 타자'}, {w: '배드민턴', h: '셔틀콕', h2: '라켓'}, {w: '태권도', h: '우리나라 무술', h2: '발차기'}, {w: '피아노', h: '건반', h2: '흰 건반 검은 건반'}, {w: '기타', h: '줄 여섯 개', h2: '통기타'}, {w: '무지개', h: '일곱 색깔', h2: '비 온 뒤 하늘'}, {w: '눈사람', h: '겨울', h2: '당근 코'}, {w: '크리스마스', h: '산타', h2: '12월 25일'}, {w: '생일파티', h: '케이크', h2: '촛불 끄기'}, {w: '롤러코스터', h: '놀이기구', h2: '뒤집히는 놀이기구'}, {w: '떡국', h: '설날', h2: '먹으면 한 살 더'}, {w: '송편', h: '추석', h2: '반달 모양 떡'}, {w: '한강', h: '서울', h2: '라면 먹는 공원'}, {w: '제주도', h: '섬', h2: '감귤'}, {w: '독도', h: '우리 땅', h2: '동해의 섬'}, {w: '세종대왕', h: '한글', h2: '만 원 지폐'}, {w: '이순신', h: '거북선', h2: '백 원 동전'}, {w: '짜장면', h: '중국집', h2: '까만 면'}, {w: '라면', h: '꼬불꼬불', h2: '끓는 물 3분'}, {w: '김밥', h: '소풍', h2: '말아서 썰어요'}, {w: '제육볶음', h: '매콤한 돼지고기', h2: '점심 메뉴 단골'}, {w: '된장찌개', h: '구수한 국물', h2: '콩으로 만든 장'}, {w: '불고기', h: '달달한 양념 고기', h2: '한식 대표'}, {w: '잡채', h: '당면', h2: '잔칫날 음식'}, {w: '순대', h: '분식', h2: '속을 채운 음식'}, {w: '어묵', h: '꼬치', h2: '국물과 함께'}, {w: '호떡', h: '겨울 길거리 간식', h2: '안에 설탕'}, {w: '팥빙수', h: '여름 디저트', h2: '얼음 위에 팥'}, {w: '냉면', h: '여름 면 요리', h2: '물·비빔'}, {w: '칼국수', h: '칼로 썬 면', h2: '바지락'}, {w: '돈가스', h: '바삭한 튀김 고기', h2: '소스 뿌려 먹어요'}, {w: '햄버거', h: '패스트푸드', h2: '빵 사이에 패티'}, {w: '감자튀김', h: '패스트푸드 짝꿍', h2: '케첩'}, {w: '샌드위치', h: '빵 사이에 재료', h2: '도시락'}, {w: '컵라면', h: '편의점', h2: '뜨거운 물 붓기'}, {w: '삼각김밥', h: '편의점', h2: '세모 모양'}, {w: '주먹밥', h: '손으로 뭉친 밥', h2: '소풍'}, {w: '초코우유', h: '갈색 우유', h2: '달콤한 음료'}, {w: '바나나우유', h: '노란 우유', h2: '목욕탕'}, {w: '식혜', h: '밥알이 동동', h2: '전통 음료'}, {w: '수박', h: '여름 과일', h2: '줄무늬'}, {w: '딸기', h: '봄 과일', h2: '빨갛고 씨가 밖에'}, {w: '귤', h: '겨울 과일', h2: '제주도'}, {w: '복숭아', h: '여름 과일', h2: '털이 보송'}, {w: '포도', h: '송이송이', h2: '보라색'}, {w: '고구마', h: '겨울 간식', h2: '군○○○'}, {w: '옥수수', h: '알갱이', h2: '팝콘 재료'}, {w: '김치볶음밥', h: '볶음 요리', h2: '김치와 밥'}, {w: '부대찌개', h: '햄·소시지', h2: '라면 사리'}, {w: '떡꼬치', h: '분식', h2: '꼬치에 꽂은 떡'}, {w: '핫도그', h: '막대기', h2: '소시지'}, {w: '와플', h: '격자무늬 빵', h2: '디저트'}, {w: '마카롱', h: '알록달록 과자', h2: '프랑스 디저트'}, {w: '젤리', h: '말랑말랑', h2: '곰 모양'}, {w: '솜사탕', h: '구름 같은 사탕', h2: '놀이공원'}, {w: '팝콘', h: '영화관 간식', h2: '톡톡 튀겨요'}, {w: '콜라', h: '검은 탄산음료', h2: '톡 쏘는 맛'}, {w: '짬뽕', h: '빨간 국물 면', h2: '중국집'}, {w: '탕수육', h: '부먹 찍먹', h2: '중국집'}, {w: '만두', h: '속을 빚은 음식', h2: '군·물·찐'}, {w: '교과서', h: '수업 시간 책', h2: '학년마다 바뀌어요'}, {w: '필통', h: '연필 넣는 통', h2: '책상 위'}, {w: '지우개', h: '틀린 글씨', h2: '고무'}, {w: '칠판', h: '분필', h2: '교실 앞'}, {w: '출석부', h: '이름 부르기', h2: '담임 선생님'}, {w: '시간표', h: '몇 교시 무슨 과목', h2: '요일별'}, {w: '쉬는시간', h: '10분', h2: '종이 울리면'}, {w: '점심시간', h: '급식', h2: '가장 기다리는 시간'}, {w: '중간고사', h: '학기 중간 시험', h2: '시험 기간'}, {w: '기말고사', h: '학기 끝 시험', h2: '성적'}, {w: '수행평가', h: '과제와 발표', h2: '점수에 들어가요'}, {w: '동아리', h: '같은 관심 친구들', h2: '창체'}, {w: '담임선생님', h: '우리 반 선생님', h2: '조회·종례'}, {w: '교복', h: '학교 옷', h2: '넥타이'}, {w: '사물함', h: '교실 뒤 보관함', h2: '자물쇠'}, {w: '운동장', h: '체육 시간', h2: '넓은 흙바닥'}, {w: '체육관', h: '실내 운동', h2: '농구 골대'}, {w: '과학실', h: '실험', h2: '비커'}, {w: '음악실', h: '악기', h2: '노래'}, {w: '보건실', h: '아플 때', h2: '보건 선생님'}, {w: '매점', h: '쉬는 시간 간식', h2: '학교 안 가게'}, {w: '수능', h: '고3', h2: '11월 시험'}, {w: '생활기록부', h: '생기부', h2: '학교생활 기록'}, {w: '모의고사', h: '실전 연습 시험', h2: '전국 등수'}, {w: '자율학습', h: '스스로 공부', h2: '야간에도'}, {w: '졸업앨범', h: '추억 사진첩', h2: '단체 사진'}, {w: '학생회', h: '학생 대표 모임', h2: '선거'}, {w: '반장', h: '학급 대표', h2: '차렷 경례'}, {w: '짝꿍', h: '옆자리 친구', h2: '자리 바꾸기'}, {w: '독서실', h: '칸막이', h2: '조용히 공부'}, {w: '호랑이', h: '줄무늬', h2: '산의 왕'}, {w: '사자', h: '갈기', h2: '동물의 왕'}, {w: '판다', h: '흑백 곰', h2: '대나무'}, {w: '코알라', h: '유칼립투스', h2: '호주'}, {w: '캥거루', h: '주머니', h2: '깡충깡충'}, {w: '돌고래', h: '똑똑한 바다 동물', h2: '초음파'}, {w: '고래', h: '가장 큰 바다 동물', h2: '숨구멍'}, {w: '거북이', h: '등껍질', h2: '느릿느릿'}, {w: '다람쥐', h: '도토리', h2: '줄무늬'}, {w: '부엉이', h: '밤에 우는 새', h2: '눈이 큼'}, {w: '독수리', h: '하늘의 사냥꾼', h2: '날카로운 발톱'}, {w: '나비', h: '꽃 사이', h2: '애벌레의 변신'}, {w: '잠자리', h: '투명한 날개', h2: '가을 하늘'}, {w: '개구리', h: '개굴개굴', h2: '올챙이'}, {w: '악어', h: '큰 입', h2: '늪'}, {w: '얼룩말', h: '흑백 줄무늬', h2: '초원'}, {w: '공룡', h: '멸종', h2: '쥐라기'}, {w: '해바라기', h: '해를 따라 도는 꽃', h2: '노란 꽃'}, {w: '벚꽃', h: '봄', h2: '분홍 꽃잎'}, {w: '단풍', h: '가을', h2: '빨간 잎'}, {w: '소나기', h: '갑자기 내리는 비', h2: '여름'}, {w: '태풍', h: '강한 비바람', h2: '이름이 붙어요'}, {w: '번개', h: '하늘의 빛', h2: '천둥'}, {w: '지진', h: '땅의 흔들림', h2: '대피'}, {w: '화산', h: '용암', h2: '폭발'}, {w: '사막', h: '모래', h2: '낙타'}, {w: '북극곰', h: '흰 곰', h2: '얼음'}, {w: '바다', h: '파도', h2: '짠물'}, {w: '폭포', h: '떨어지는 물', h2: '나이아가라'}, {w: '은하수', h: '밤하늘 별의 강', h2: '견우와 직녀'}, {w: '냉장고', h: '차갑게 보관', h2: '부엌'}, {w: '세탁기', h: '빨래', h2: '통이 빙글빙글'}, {w: '에어컨', h: '여름 필수', h2: '시원한 바람'}, {w: '선풍기', h: '날개가 돌아요', h2: '여름'}, {w: '전자레인지', h: '데우기', h2: '땡!'}, {w: '우산', h: '비 오는 날', h2: '펼쳐요'}, {w: '자전거', h: '두 바퀴', h2: '페달'}, {w: '지하철', h: '땅속 기차', h2: '환승'}, {w: '비행기', h: '하늘을 나는', h2: '공항'}, {w: '기차', h: '철길', h2: 'KTX'}, {w: '택시', h: '손 들고 타요', h2: '미터기'}, {w: '엘리베이터', h: '올라가고 내려가는 상자', h2: '버튼'}, {w: '영화관', h: '팝콘', h2: '큰 화면'}, {w: '노래방', h: '마이크', h2: '점수'}, {w: '피시방', h: '컴퓨터 게임', h2: '시간 충전'}, {w: '병원', h: '의사', h2: '진료'}, {w: '약국', h: '약사', h2: '처방전'}, {w: '우체국', h: '편지', h2: '택배'}, {w: '경찰서', h: '112', h2: '경찰관'}, {w: '소방서', h: '119', h2: '불 끄는 곳'}, {w: '박물관', h: '유물 전시', h2: '관람'}, {w: '수족관', h: '물고기 구경', h2: '아쿠아리움'}, {w: '동물원', h: '동물 구경', h2: '사육사'}, {w: '캠핑', h: '텐트', h2: '바비큐'}, {w: '여행가방', h: '캐리어', h2: '바퀴'}, {w: '달력', h: '날짜', h2: '한 장씩 넘겨요'}, {w: '알람시계', h: '아침에 울려요', h2: '기상'}, {w: '손거울', h: '작은 거울', h2: '얼굴 보기'}, {w: '충전기', h: '배터리', h2: '케이블'}, {w: '블루투스', h: '무선 연결', h2: '이어폰'}, {w: '와이파이', h: '무선 인터넷', h2: '비밀번호'}, {w: '인스타그램', h: '사진 SNS', h2: '스토리'}, {w: '이모티콘', h: '감정 그림', h2: '카톡'}, {w: '게임기', h: '게임하는 기계', h2: '닌텐도'}, {w: '보드게임', h: '판 위의 놀이', h2: '주사위'}, {w: '줄넘기', h: '폴짝폴짝', h2: '이단 뛰기'}, {w: '수영장', h: '물놀이', h2: '수영모'}, {w: '스키장', h: '겨울 스포츠', h2: '눈 위에서'}, {w: '마라톤', h: '42.195킬로미터', h2: '달리기'}, {w: '올림픽', h: '4년마다', h2: '금메달'}, {w: '월드컵', h: '축구 대회', h2: '4년마다'}, {w: '응원단', h: '치어리더', h2: '파이팅'}, {w: '민주주의', h: '국민이 주인', h2: '선거'}, {w: '선거', h: '투표', h2: '대표를 뽑아요'}, {w: '헌법', h: '최고의 법', h2: '제1조'}, {w: '인권', h: '사람이라면 누구나', h2: '존엄'}, {w: '평등', h: '차별 없이', h2: '똑같이'}, {w: '자유', h: '억압 없이', h2: '스스로 선택'}, {w: '정의', h: '공정함', h2: '롤스'}, {w: '행복', h: '기쁨', h2: '삶의 목표'}, {w: '양심', h: '마음속 도덕', h2: '부끄러움'}, {w: '봉사활동', h: '남을 돕는 일', h2: '시간 인증'}, {w: '환경보호', h: '지구 지키기', h2: '분리수거'}, {w: '분리수거', h: '재활용', h2: '플라스틱·종이'}, {w: '기후변화', h: '지구 온난화', h2: '탄소'}, {w: '철학자', h: '생각하는 사람', h2: '소크라테스'}, {w: '거북선', h: '조선 수군 배', h2: '임진왜란'}, {w: '훈민정음', h: '한글의 옛 이름', h2: '백성을 가르치는 바른 소리'}, {w: '광복절', h: '8월 15일', h2: '해방'}, {w: '한글날', h: '10월 9일', h2: '세종대왕'}, {w: '태극기', h: '우리나라 국기', h2: '건곤감리'}, {w: '무궁화', h: '나라꽃', h2: '피고 또 피는 꽃'}, {w: '애국가', h: '나라 노래', h2: '동해 물과'}, {w: '경복궁', h: '조선 궁궐', h2: '광화문'}, {w: '첨성대', h: '신라', h2: '별을 보던 곳'}, {w: '석굴암', h: '불상', h2: '경주'}, {w: '고인돌', h: '선사 시대 무덤', h2: '큰 돌'}, {w: '일석이조', h: '돌 하나로 새 두 마리', h2: '한 번에 두 가지 이득'}, {w: '작심삼일', h: '결심이 오래가지 못함', h2: '사흘'}, {w: '동문서답', h: '엉뚱한 대답', h2: '묻는 말과 다른 답'}, {w: '이심전심', h: '마음에서 마음으로', h2: '말 안 해도 통함'}, {w: '우왕좌왕', h: '이리저리 갈팡질팡', h2: '왼쪽 오른쪽'}, {w: '유비무환', h: '미리 준비하면 걱정 없음', h2: '대비'}, {w: '자업자득', h: '자기가 한 일의 결과', h2: '스스로 받는 벌'}, {w: '죽마고우', h: '어릴 때부터 친구', h2: '대나무 말'}, {w: '금상첨화', h: '좋은 일에 좋은 일이 더', h2: '비단 위에 꽃'}, {w: '설상가상', h: '나쁜 일에 나쁜 일이 더', h2: '눈 위에 서리'}, {w: '대기만성', h: '큰 그릇은 늦게 이뤄짐', h2: '늦게 성공'}, {w: '어부지리', h: '둘이 싸울 때 셋째가 이득', h2: '어부'}, {w: '고진감래', h: '고생 끝에 낙이 온다', h2: '쓴 것이 다하면 단 것'}, {w: '견물생심', h: '물건을 보면 욕심이 생김', h2: '보면 갖고 싶다'}, {w: '다다익선', h: '많을수록 좋다', h2: '많으면 많을수록'}, {w: '과유불급', h: '지나침은 모자람과 같다', h2: '공자'}, {w: '역지사지', h: '처지를 바꿔 생각', h2: '입장 바꾸기'}, {w: '일편단심', h: '변하지 않는 마음', h2: '충성'}, {w: '천고마비', h: '하늘은 높고 말은 살찜', h2: '가을'}, {w: '타산지석', h: '남의 잘못도 배움이 됨', h2: '다른 산의 돌'}, {w: '청출어람', h: '제자가 스승보다 나음', h2: '쪽빛보다 푸름'}, {w: '온고지신', h: '옛것을 익혀 새것을 앎', h2: '공자'}, {w: '새옹지마', h: '좋은 일 나쁜 일은 바뀜', h2: '변방 노인의 말'}, {w: '오리무중', h: '갈피를 잡을 수 없음', h2: '안개 속'}, {w: '일취월장', h: '나날이 발전', h2: '날로 달로'}, {w: '주경야독', h: '낮에 일하고 밤에 공부', h2: '고학'}, {w: '지피지기', h: '적을 알고 나를 앎', h2: '백전불태'}, {w: '호연지기', h: '넓고 큰 기운', h2: '맹자'}, {w: '살신성인', h: '자신을 희생해 인을 이룸', h2: '공자'}, {w: '측은지심', h: '불쌍히 여기는 마음', h2: '맹자 사단'}, {w: '수어지교', h: '물과 물고기 같은 사이', h2: '아주 친한 사이'}, {w: '막상막하', h: '누가 낫다 할 수 없음', h2: '실력이 비슷'}, {w: '사필귀정', h: '모든 일은 바른 길로 돌아감', h2: '정의는 이긴다'}, {w: '심사숙고', h: '깊이 생각함', h2: '신중하게'}, {w: '일장춘몽', h: '한바탕 봄꿈', h2: '덧없는 일'}, {w: '적반하장', h: '도둑이 매를 듦', h2: '잘못한 사람이 화냄'}, {w: '조삼모사', h: '아침에 셋 저녁에 넷', h2: '원숭이'}, {w: '토사구팽', h: '쓸모 없어지면 버림', h2: '사냥개'}, {w: '함흥차사', h: '소식이 없음', h2: '심부름 간 사람'}, {w: '우공이산', h: '꾸준하면 산도 옮김', h2: '어리석은 노인'}];
TB.EAST = ['공자', '맹자', '순자', '노자', '장자', '주희', '왕수인', '석가모니', '원효', '의천', '지눌', '이황', '이이', '정약용', '묵자', '한비자'];
TB.WEST = ['소크라테스', '플라톤', '아리스토텔레스', '칸트', '벤담', '밀', '롤스', '니체', '사르트르', '흄', '홉스', '로크', '루소', '하버마스', '길리건', '싱어'];
TB.QUIZ = [
  ['태양계에서 가장 큰 행성은?', '목성', '토성', '지구', '해왕성'], ['물의 화학식은?', 'H₂O', 'CO₂', 'O₂', 'NaCl'],
  ['한글(훈민정음)을 만든 왕은?', '세종대왕', '태조', '정조', '영조'], ['빛의 삼원색이 아닌 것은?', '노랑', '빨강', '초록', '파랑'],
  ['지구에서 가장 넓은 바다는?', '태평양', '대서양', '인도양', '북극해'], ['올림픽 오륜기의 고리는 몇 개?', '5개', '4개', '6개', '7개'],
  ['모나리자를 그린 화가는?', '레오나르도 다빈치', '미켈란젤로', '라파엘로', '고흐'], ['대한민국 헌법 제1조 ①항: 대한민국은 ○○○○이다', '민주공화국', '입헌군주국', '연방국가', '복지국가'],
  ['남한에서 가장 높은 산은?', '한라산', '지리산', '설악산', '태백산'],
  ['축구 경기에서 한 팀이 동시에 뛰는 인원은?', '11명', '9명', '10명', '12명'], ['현존하는 가장 오래된 금속활자 인쇄본은?', '직지심체요절', '팔만대장경', '동의보감', '삼국사기'],
  ['식물이 광합성에 쓰는 기체는?', '이산화탄소', '산소', '질소', '수소'], ['프랑스의 수도는?', '파리', '런던', '로마', '베를린'],
  ['한산도 대첩을 이끈 장군은?', '이순신', '권율', '김시민', '강감찬'], ['컴퓨터의 "두뇌"라고 불리는 장치는?', 'CPU', '모니터', '키보드', '스피커'],
  ['원소 기호 Au는 무엇?', '금', '은', '구리', '알루미늄'], ['4분음표 2개와 길이가 같은 음표는?', '2분음표', '8분음표', '온음표', '16분음표'],
  ['삼권분립의 세 권력이 아닌 것은?', '언론권', '입법권', '행정권', '사법권'], ['대한민국 국회의원의 임기는?', '4년', '5년', '6년', '3년'],
  ['대한민국 대통령의 임기는?', '5년', '4년', '6년', '7년'], ['남극점에 처음 도달한 탐험가는?', '아문센', '스콧', '콜럼버스', '마젤란'], ['1부터 10까지 모두 더하면?', '55', '50', '45', '100'],
  ['정육면체의 면은 몇 개?', '6개', '8개', '4개', '12개'], ['2의 10제곱은?', '1024', '1000', '512', '2048'],
  ['무지개는 몇 가지 색?', '7가지', '5가지', '6가지', '8가지'], ['일주일 중 주말이 아닌 날은?', '수요일', '토요일', '일요일', '일요일 전날'], ['피자의 고향으로 알려진 나라는?', '이탈리아', '미국', '프랑스', '스페인'], ['초밥의 나라는?', '일본', '중국', '태국', '베트남'], ['축구공은 보통 몇 각형 조각?', '오각형과 육각형', '사각형', '삼각형', '팔각형'], ['한국 프로야구 한 팀 경기 인원은?', '9명', '11명', '10명', '8명'], ['얼음이 녹는 온도는?', '0℃', '10℃', '-10℃', '4℃'], ['하늘이 파랗게 보이는 까닭과 관련된 것은?', '빛의 산란', '바다 반사', '구름 색', '오존'],
  ['사람 몸에서 가장 큰 장기는?', '피부', '간', '폐', '뇌'], ['훈민정음이 반포된 해는?', '1446년', '1392년', '1592년', '1876년'],
  ['물이 끓는 온도(1기압)는?', '100℃', '90℃', '80℃', '120℃'],
  ['고래는 포유류이다.', 'O', 'X'], ['달은 스스로 빛을 낸다.', 'X', 'O'], ['우리나라 국보 제1호는 숭례문이었다.', 'O', 'X'],
  ['소리는 진공 속에서도 전달된다.', 'X', 'O'], ['거미는 곤충이다.', 'X', 'O']
].map(([q, a, ...w]) => ({ q, a, w }));
/* 왼쪽 오른쪽: [문제, 정답, 오답] — 넌센스 퀴즈 + 쉬운 생활 상식 (글로만) */
TB.LR = [
  // 넌센스 (잘 알려진 것 위주)
  ['세상에서 가장 가난한 왕은?', '최저임금', '세종대왕'], ['왕이 넘어지면?', '킹콩', '왕쾅'],
  ['소가 노래하면?', '소송', '음메송'], ['세상에서 가장 빠른 닭은?', '후다닭', '통닭'],
  ['도둑이 가장 싫어하는 아이스크림은?', '누가바', '메로나'], ['물고기의 반대말은?', '불고기', '산고기'],
  ['세상에서 가장 무서운 비는?', '사이비', '소나기'], ['가장 억울한 도형은?', '원통', '삼각형'],
  ['미소의 반대말은?', '당기소', '울상'], ['개가 사람을 가르치면?', '개인지도', '개교'],
  ['아홉 명의 자식을 세 글자로?', '아이구', '구남매'], ['자동차를 톡 치면?', '카톡', '차톡'],
  ['오리가 얼면?', '언덕', '얼음오리'], ['세상에서 가장 지루한 중학교는?', '로딩중', '방학중'],
  ['왕이 궁에 들어가기 싫을 때 하는 말은?', '궁시렁궁시렁', '왕왕'], ['반성문을 영어로 하면?', '글로벌', '리포트'],
  ['칼이 정색하면?', '검정색', '칼색'], ['차를 발로 차면?', '카놀라유', '차차차'],
  ['별 중에 가장 슬픈 별은?', '이별', '북극성'], ['사람이 가장 무거울 때는?', '철들 때', '밥 먹은 뒤'],
  ['세상에서 가장 큰 코는?', '멕시코', '코끼리코'], ['세상에서 가장 착한 사자는?', '자원봉사자', '사자왕'],
  ['화장실에서 막 나온 사람은?', '일본사람', '화장한 사람'], ['엄마가 길을 잃으면?', '맘마미아', '미아엄마'],
  ['깨뜨리고도 칭찬받는 것은?', '기록', '접시'], ['펭귄이 다니는 중학교는?', '냉방중', '남극중'],
  ['아몬드가 죽으면?', '다이아몬드', '아몬드밀크'], ['진짜 문제투성이인 것은?', '시험지', '교과서'],
  ['신발이 화나면?', '신발끈', '구두쇠'], ['바나나가 웃으면?', '바나나킥', '바나나우유'],
  // 상식 (고등학생 눈높이)
  ['대한민국 헌법 제1조: 대한민국은 ○○공화국', '민주', '연방'], ['광복절은 며칠?', '8월 15일', '3월 1일'],
  ['3·1 운동이 일어난 해는?', '1919년', '1945년'], ['6·25 전쟁이 시작된 해는?', '1950년', '1945년'],
  ['조선을 세운 사람은?', '이성계', '왕건'], ['고려를 세운 사람은?', '왕건', '이성계'],
  ['한산도 대첩을 이끈 장군은?', '이순신', '김유신'], ['훈민정음을 만든 왕은?', '세종', '정조'],
  ['5만 원권 지폐의 인물은?', '신사임당', '유관순'], ['천 원권 지폐의 인물은?', '퇴계 이황', '율곡 이이'],
  ['대통령 임기는?', '5년', '4년'], ['국회의원 임기는?', '4년', '5년'],
  ['선거권이 생기는 나이는?', '만 18세', '만 20세'], ['국제연합의 영어 약자는?', 'UN', 'EU'],
  ['"너 자신을 알라"로 유명한 철학자는?', '소크라테스', '니체'], ['"나는 생각한다, 고로 존재한다"', '데카르트', '칸트'],
  ['성선설을 주장한 사상가는?', '맹자', '순자'], ['"최대 다수의 최대 행복"', '벤담', '칸트'],
  ['물의 화학식은?', 'H₂O', 'CO₂'], ['산소의 원소 기호는?', 'O', 'S'],
  ['금의 원소 기호는?', 'Au', 'Ag'], ['소금의 주성분은?', '염화나트륨', '탄산칼슘'],
  ['식물이 빛으로 양분을 만드는 것은?', '광합성', '호흡'], ['DNA의 모양은?', '이중 나선', '삼중 고리'],
  ['피를 온몸으로 보내는 기관은?', '심장', '폐'], ['빛의 삼원색에 들어가는 색은?', '초록', '노랑'],
  ['태양계에서 가장 큰 행성은?', '목성', '토성'], ['고리가 가장 뚜렷한 행성은?', '토성', '화성'],
  ['지구에서 가장 가까운 별(항성)은?', '태양', '북극성'], ['만유인력을 발견한 과학자는?', '뉴턴', '에디슨'],
  ['상대성 이론을 만든 과학자는?', '아인슈타인', '갈릴레이'], ['세계에서 가장 넓은 바다는?', '태평양', '대서양'],
  ['세계에서 가장 높은 산은?', '에베레스트', '킬리만자로'], ['남한에서 가장 높은 산은?', '한라산', '지리산'],
  ['남한에서 가장 긴 강은?', '낙동강', '한강'], ['가장 넓은 대륙은?', '아시아', '아프리카'],
  ['올림픽 오륜기의 고리 수는?', '5개', '6개'], ['월드컵은 몇 년마다 열릴까?', '4년', '2년'],
  ['모나리자를 그린 화가는?', '레오나르도 다빈치', '피카소'], ['〈햄릿〉을 쓴 작가는?', '셰익스피어', '괴테'],
  ['오각형 내각의 합은?', '540°', '360°'], ['2의 10제곱은?', '1024', '1000'],
  ['소수(素數)인 것은?', '17', '21'], ['√144 는?', '12', '14'],
  ['0.25를 분수로 하면?', '1/4', '1/25'], ['1 + 2 × 3 은?', '7', '9'],
  ["'library'의 뜻은?", '도서관', '실험실'], ["'borrow'의 뜻은?", '빌리다', '빌려주다'],
  ['독도는 어느 도에 속할까?', '경상북도', '강원도'], ['불이 나면 거는 번호는?', '119', '112']
];
TB.hand = i => {
  const sk = 'fill="#ffd2a6" stroke="#b9794a" stroke-width="3" stroke-linejoin="round"';
  if (i === 1) return `<svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true"><rect x="20" y="30" width="60" height="52" rx="22" ${sk}/><path d="M34 34v18M47 32v20M60 34v18" stroke="#b9794a" stroke-width="3" fill="none"/><ellipse cx="24" cy="60" rx="9" ry="14" ${sk} transform="rotate(-20 24 60)"/></svg>`;
  if (i === 2) return `<svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true">${[[24, 22], [37, 12], [50, 10], [63, 16]].map(([a, b]) => `<rect x="${a}" y="${b}" width="12" height="48" rx="6" ${sk}/>`).join('')}<rect x="14" y="50" width="16" height="30" rx="8" ${sk} transform="rotate(-35 22 65)"/><rect x="22" y="46" width="56" height="44" rx="16" ${sk}/></svg>`;
  return `<svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true"><rect x="30" y="8" width="13" height="52" rx="6.5" ${sk} transform="rotate(-14 36 50)"/><rect x="52" y="8" width="13" height="52" rx="6.5" ${sk} transform="rotate(14 58 50)"/><rect x="22" y="50" width="56" height="40" rx="16" ${sk}/><path d="M40 60h28M40 72h26" stroke="#b9794a" stroke-width="3"/></svg>`;
};
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
TB.cho = w => [...w].map(ch => { const k = ch.charCodeAt(0) - 44032; return k >= 0 && k < 11172 ? CHO[Math.floor(k / 588)] : ch; }).join('');
/* 진행자가 입력한 문제 해석: 초성 "정답 | 힌트", 퀴즈 "문제 | 정답 | 오답 | 오답 | 오답 | 해설" (OX는 "문제 | O | X | | | 해설") */
TB.parseCho = t => String(t || '').split('\n').map(l => l.split('|').map(s => s.trim())).filter(a => a[0]).map(([w, h]) => ({ w: w.replace(/\s/g, ''), h: h || '' })).slice(0, 200);
TB.parseQuiz = t => String(t || '').split('\n').map(l => l.split('|').map(s => s.trim())).filter(a => a[0] && a[1] && a[2]).map(a => ({ q: a[0], a: a[1], w: a.slice(2, 5).filter(Boolean), x: a[5] || '' })).slice(0, 200);

/* 아이콘 (직접 그린 단순 도형) */
TB.ICON = {
  burger: '<path d="M4 10c0-5 16-5 16 0z"/><rect x="3" y="12" width="18" height="3" rx="1.5"/><path d="M4 17h16v1c0 2-2 3-4 3H8c-2 0-4-1-4-3z"/>',
  recycle: '<path d="M12 3l3 5h-6zM20 17l-5 1 2-4zM4 17l2-4 3 4z"/><path d="M9 8L5 14M15 8l4 6M7 18h10" fill="none" stroke-width="2.5"/>',
  bag: '<path d="M8 7a4 4 0 0 1 8 0" fill="none" stroke-width="2.5"/><rect x="4" y="7" width="16" height="14" rx="4"/>',
  bolt: '<path d="M13 2L4 14h7l-2 8 9-12h-7z"/>',
  mask: '<path d="M3 9c3-3 15-3 18 0-1 5-4 7-7 5-1-1-3-1-4 0-3 2-6 0-7-5z"/><path d="M12 15v5M9 20h6" stroke="currentColor" stroke-width="2" fill="none"/>',
  flower: '<circle cx="12" cy="7" r="3.5"/><circle cx="17" cy="11" r="3.5"/><circle cx="15" cy="17" r="3.5"/><circle cx="9" cy="17" r="3.5"/><circle cx="7" cy="11" r="3.5"/><circle cx="12" cy="12" r="2.5" fill="#fff"/>',
  tap: '<circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="9" fill="none" stroke-width="2"/>',
  wave: '<path d="M3 12c3-6 6 6 9 0s6 6 9 0" fill="none" stroke-width="3"/>',
  clock: '<circle cx="12" cy="12" r="9" fill="none" stroke-width="2.5"/><path d="M12 7v5l3 3" fill="none" stroke-width="2.5"/>',
  brain: '<path d="M8 4a4 4 0 0 0-4 4 4 4 0 0 0 1 7 4 4 0 0 0 7 3V5a3 3 0 0 0-4-1zm8 0a4 4 0 0 1 4 4 4 4 0 0 1-1 7 4 4 0 0 1-7 3V5a3 3 0 0 1 4-1z"/>',
  team: '<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M2 20c0-4 3-6 6-6s6 2 6 6zm8 0c0-4 3-6 6-6s6 2 6 6z"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3" fill="none" stroke-width="2"/>',
  grid: '<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>',
  quiz: '<path d="M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2" fill="none" stroke-width="2.5"/><circle cx="12" cy="18" r="1.6"/>',
  run: '<circle cx="14" cy="4" r="2.5"/><path d="M13 8l-4 4 3 3-2 6M13 8l3 4 4 1M9 12l-4 1" fill="none" stroke-width="2.5" stroke-linecap="round"/>',
  car: '<path d="M4 15l2-6h12l2 6v4H4z"/><circle cx="8" cy="19" r="2"/><circle cx="16" cy="19" r="2"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  music: '<path d="M9 18V5l11-2v13" fill="none" stroke-width="2.5"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  bomb: '<circle cx="11" cy="14" r="7"/><path d="M15 8l3-3m0 0l2 1m-2-1l1-2" fill="none" stroke-width="2"/>'
};
TB.icon = (k, col) => `<svg viewBox="0 0 24 24" width="28" height="28" fill="${col}" stroke="${col}" aria-hidden="true">${TB.ICON[k] || TB.ICON.tap}</svg>`;

/* 게임 목록 (개수는 TB.G.length). cat=유형, kind=자동 편성용 성격(warm 몸풀기, speed 순발력, brain 두뇌, team 협동, all 전체참여, tense 긴장감), est=예상 분(설명 포함), lv=난이도 사용 여부 */
/* 🎼 12/11 곡 카탈로그: 피아노(piano)와 박자왕(beat)은 곡이 완전히 따로예요. orig = 원곡 식별자 (같은 원곡이 두 게임에 들어가면 안 돼요 → TB.MUSIC_CHECK)
   모든 곡은 작곡가 사후 70년이 지난 퍼블릭 도메인 작품이거나 전래·민요이고, 음표는 직접 입력한 '게임용 편곡'이에요(외부 악보·MIDI·녹음 사용 안 함). 출처 기록: MUSIC_SOURCES.md
   피아노: 음 = 0~6(도~시), '음:박자'(1 = 한 박). 박자왕: [MIDI 음높이, 8분음표 개수], bass = 마디(8분음표 8개)마다 베이스. d = 난도(1 쉬움 ~ 3 어려움), cl = 클래식 */
TB.MUSIC = {
  piano: [
    { id: 'p-butterfly', orig: 'nabiya', t: '나비야', by: '독일 민요', d: 1, m: '4 2 2:2 3 1 1:2 0 1 2 3 4 4 4:2 4 2 2 2 3 1 1 1 0 2 4 4 2 2 2:2' },
    { id: 'p-airplane', orig: 'mary-lamb', t: '비행기', by: '미국 민요', d: 1, m: '2:1.5 1:.5 0 1 2 2 2:2 1 1 1:2 2 4 4:2 2:1.5 1:.5 0 1 2 2 2:2 1 1 2:1.5 1:.5 0:4' },
    { id: 'p-joy', orig: 'beethoven-sym9-joy', t: '환희의 송가', by: '베토벤 교향곡 9번', cl: 1, d: 1, m: '2 2 3 4 4 3 2 1 0 0 1 2 2:1.5 1:.5 1:2 2 2 3 4 4 3 2 1 0 0 1 2 1:1.5 0:.5 0:2' },
    { id: 'p-largo', orig: 'dvorak-sym9-largo', t: '신세계 교향곡 2악장', by: '드보르자크', cl: 1, d: 1, m: '2:1.5 4:.5 4:2 2:1.5 1:.5 0:2 1 2 4 2 1:3 2:1.5 4:.5 4:2 2:1.5 1:.5 0:2 1 2 1 0 0:3' },
    { id: 'p-jacques', orig: 'frere-jacques', t: '프레르 자크', by: '프랑스 민요', d: 2, m: '0 1 2 0 0 1 2 0 2 3 4:2 2 3 4:2 4:.75 5:.25 4:.5 3:.5 2 0 4:.75 5:.25 4:.5 3:.5 2 0' },
    { id: 'p-spring', orig: 'vivaldi-spring', t: '사계 중 「봄」', by: '비발디', cl: 1, d: 2, m: '0 2:.5 2:.5 2 1:.5 0:.5 4:2 4:.5 3:.5 2:.5 2:.5 2 1:.5 0:.5 4:2 4:.5 3:.5 2:.5 3:.5 4 3 2:2' },
    { id: 'p-twinkle', orig: 'twinkle-mozart-k265', t: '작은 별 변주곡 주제', by: '모차르트', cl: 1, d: 2, m: '0 0 4 4 5 5 4:2 3 3 2 2 1 1 0:2 4 4 3 3 2 2 1:2 4 4 3 3 2 2 1:2' },
    { id: 'p-london', orig: 'london-bridge', t: '런던 다리', by: '영국 민요', d: 2, m: '4:1.5 5:.5 4 3 2 3 4:2 1 2 3:2 2 3 4:2 4:1.5 5:.5 4 3 2 3 4:2 1:2 4:2 2 0:2' },
    { id: 'p-morning', orig: 'grieg-morning', t: '아침 기분 (페르 귄트)', by: '그리그', cl: 1, d: 3, m: '4 2 1 0 1 2:2 4 2 1 0 1 2:2 4 2 4 5 2 5 4 2 1 0:3 4 2 1 0 1 2:2 4 2 1 0 1 2:2 4 2 4 5 2 5 4:3' }
  ],
  beat: [
    { id: 'b-jingle', orig: 'jingle-bells', t: '징글벨', by: '피어폰트', d: 1, m: [[76,2],[76,2],[76,4],[76,2],[76,2],[76,4],[76,2],[79,2],[72,3],[74,1],[76,8],[77,2],[77,2],[77,3],[77,1],[77,2],[76,2],[76,2],[76,1],[76,1],[76,2],[74,2],[74,2],[76,2],[74,4],[79,4]], bass: [60, 60, 65, 60, 67, 60, 67, 60] },
    { id: 'b-susanna', orig: 'oh-susanna', t: '오 수재너', by: '포스터', d: 1, m: [[60,1],[62,1],[64,2],[67,2],[67,3],[69,1],[67,2],[64,2],[60,3],[62,1],[64,2],[64,2],[62,2],[60,2],[62,6],[60,1],[62,1],[64,2],[67,2],[67,3],[69,1],[67,2],[64,2],[60,3],[62,1],[64,2],[64,2],[62,2],[62,2],[60,6]], bass: [60, 67, 60, 67, 60, 67, 67, 60] },
    { id: 'b-fate', orig: 'beethoven-sym5', t: '운명 교향곡 (5번)', by: '베토벤', cl: 1, d: 2, m: [[67,1],[67,1],[67,1],[63,5],[65,1],[65,1],[65,1],[62,5],[67,1],[67,1],[67,1],[63,1],[68,1],[68,1],[68,1],[67,1],[75,1],[75,1],[75,1],[72,5]], bass: [48, 46, 48, 44, 43, 48] },
    { id: 'b-nacht', orig: 'mozart-k525', t: '아이네 클라이네 나흐트무지크', by: '모차르트', cl: 1, d: 2, m: [[67,3],[62,1],[67,3],[62,1],[67,1],[62,1],[67,1],[71,1],[74,4],[72,3],[69,1],[72,3],[69,1],[72,1],[69,1],[66,1],[69,1],[62,4]], bass: [55, 55, 50, 50] },
    { id: 'b-minuet', orig: 'petzold-minuet-g', t: '미뉴에트 G장조', by: '페촐트 (바흐 「안나 막달레나를 위한 노트」)', cl: 1, d: 2, m: [[74,2],[67,1],[69,1],[71,1],[72,1],[74,2],[67,2],[67,2],[76,2],[72,1],[74,1],[76,1],[78,1],[79,2],[67,2],[67,2],[72,2],[74,1],[72,1],[71,1],[69,1],[71,2],[72,1],[71,1],[69,1],[67,1],[66,2],[67,1],[69,1],[71,1],[67,1],[69,6]], bass: [55, 59, 60, 59, 57, 55, 50] },
    { id: 'b-tell', orig: 'rossini-tell', t: '윌리엄 텔 서곡', by: '로시니', cl: 1, d: 3, m: [[67,1],[67,1],[67,2],[67,1],[67,1],[67,2],[67,1],[67,1],[72,2],[74,2],[76,2],[67,1],[67,1],[67,2],[67,1],[67,1],[67,2],[67,1],[67,1],[72,2],[76,2],[74,2],[67,1],[67,1],[67,2],[67,1],[67,1],[67,2],[67,1],[67,1],[72,2],[74,2],[76,2],[72,2],[76,2],[74,2],[71,2],[67,4]], bass: [48, 48, 55, 48, 48, 55, 48, 55] },
    { id: 'b-cancan', orig: 'offenbach-cancan', t: '캉캉 (천국과 지옥)', by: '오펜바흐', cl: 1, d: 3, m: [[60,2],[62,1],[65,1],[64,1],[62,1],[67,2],[67,2],[67,1],[69,1],[64,1],[65,1],[62,2],[62,2],[62,1],[65,1],[64,1],[62,1],[60,1],[72,1],[71,1],[69,1],[67,1],[65,1],[64,1],[62,1],[60,4]], bass: [48, 55, 50, 55, 48, 53, 55, 48] }
  ]
};
/* 두 게임 카탈로그에 같은 원곡이 있으면 콘솔에 알리고 박자왕에서 빼요 (자동·무작위 선곡 경로에서도 겹치지 않게) */
TB.MUSIC_CHECK = () => { const P = new Set(TB.MUSIC.piano.map(x => x.orig)), dup = TB.MUSIC.beat.filter(x => P.has(x.orig)); if (dup.length) { console.warn('피아노·박자왕 곡 중복:', dup.map(x => x.t)); TB.MUSIC.beat = TB.MUSIC.beat.filter(x => !P.has(x.orig)); } return dup.length; };
TB.MUSIC_CHECK();
TB.G = [
{ id: 'tap', n: '연타왕', cat: '순발력', icon: 'tap', kind: 'warm', est: 3, dur: 10, d: '**화면 아무 곳이나** 최대한 **많이 터치**하기! 손가락 여러 개도 OK', run(c) {
  let n = 0, fever = 0; const hits = [], dur = c.D || 10;
  const m = TB.shell(c, `${dur}초 동안 아래 칸을 <b style="color:#ffd23f">최대한 많이</b> 두드려요 · 손가락 여러 개 OK`,
    `<div id="tp" style="position:relative;width:100%;flex:1;min-height:46vh;display:grid;place-items:center;align-content:center;gap:6px;background:linear-gradient(135deg,#ff5a5f,#ff7a1a);border-radius:22px;touch-action:none;overflow:hidden;cursor:pointer;user-select:none;-webkit-user-select:none;transition:box-shadow .2s">
      <div class="gs-big" id="v" style="color:#fff;pointer-events:none">0</div><div style="font:400 26px 'Black Han Sans';color:#fff;pointer-events:none">어디든 두드려!</div></div>
     <div class="gs-meter" aria-hidden="true"><i id="sp"></i></div><div class="gs-sub" id="m">초당 0회</div>`);
  const p = c.$('#tp'), spd = () => { const t = performance.now(); while (hits.length && t - hits[0] > 1000) hits.shift(); return hits.length; };
  p.onpointerdown = e => {
    e.preventDefault(); if (c.paused()) return; n++; hits.push(performance.now()); c.score(n, n + '회'); c.$('#v').textContent = n;
    if (n % 25 === 0) c.fb(`${n}회 돌파!`, 'gold');
    const r = p.getBoundingClientRect(), d = document.createElement('i');
    d.style.cssText = `position:absolute;left:${e.clientX - r.left - 34}px;top:${e.clientY - r.top - 34}px;width:68px;height:68px;border-radius:50%;border:5px solid #fff;pointer-events:none;animation:tbpop .4s ease-out forwards`;
    if (!TB.calm) { p.appendChild(d); setTimeout(() => d.remove(), 420); }
    p.style.background = `linear-gradient(135deg,hsl(${(n * 9) % 360} 90% 58%),hsl(${(n * 9 + 40) % 360} 95% 52%))`;
  };
  c.every(() => { const v = spd(); c.$('#sp').style.width = Math.min(100, v / 12 * 100) + '%'; c.$('#m').textContent = `초당 ${v}회` + (v >= 9 ? ' · 🔥 불꽃 연타!' : '');
    const f = v >= 9; if (f !== !!fever) { fever = f ? 1 : 0; p.style.boxShadow = f ? '0 0 0 6px #ffd23f, 0 0 40px #ffd23f88' : ''; if (f) c.fb('🔥 불꽃 연타!', 'gold'); } }, 120);
  c.time(dur, () => c.done(n, n + '회'));
} },
{ id: 'shake', n: '흔들흔들', cat: '센서', icon: 'wave', kind: 'warm', est: 3, dur: 13, fixDur: 13, d: '폰을 꼭 쥐고 **손목으로 흔든 횟수** 대결! 처음 **3초는 내 폰에 맞추는 보정**(점수 없음), 그다음 **10초 동안** 흔들어요. 센서가 없거나 약하면 **버튼 연타**로 똑같이 참여해요', run(c) {
  /* 12/11 기기별 보정: 0~1초 가만히(잡음 측정) → 1~3초 가볍게 흔들기(이 폰의 흔들림 크기 측정, 점수 없음) → 3초부터 본게임 10초.
     기준 = 잡음의 5배와 보정 흔들림의 절반 중 큰 값(1.8~7 m/s² 안으로 제한). 방향과 상관없는 벡터 크기를 쓰고,
     기준을 넘었다가 45% 아래로 내려와야(히스테리시스) + 0.06초가 지나야(최소 간격) 봉우리 1개, 봉우리 2개(밀고 당기기) = 1회. 본게임 중에는 기준을 바꾸지 않아요.
     버튼 대체도 같은 최소 간격(초당 최대 8회)을 써서 같은 점수 범위예요. 센서 원시값은 서버로 보내지 않아요 */
  let n = 0, pk2 = 0, arm = 1, got = 0, w = 0, mode = 'cal', th = 3, noise = [], calPk = [], calLast = 0; const CAL = 3, dur = c.D || 13, T0 = performance.now(), REF = 120;
  const m = TB.shell(c, `폰을 <b style="color:#ffd23f">꽉 쥐고 위아래로</b> 힘껏 흔들어요 · 한 번 흔들 때마다 1회`,
    `<div class="gs-big" id="v">0</div>
     <div id="ch" style="width:min(50vw,210px);aspect-ratio:1;transform-origin:50% 90%"><svg viewBox="0 0 120 120" width="100%" height="100%" aria-hidden="true"><ellipse cx="60" cy="112" rx="34" ry="6" fill="#0005"/><path id="bd" d="M60 14c30 0 46 24 46 52s-18 42-46 42-46-14-46-42 16-52 46-52z" fill="#2fd18b"/><circle cx="44" cy="56" r="9" fill="#fff"/><circle cx="76" cy="56" r="9" fill="#fff"/><circle id="e1" cx="45" cy="57" r="4.5" fill="#16141d"/><circle id="e2" cx="77" cy="57" r="4.5" fill="#16141d"/><path id="mo" d="M48 78q12 10 24 0" stroke="#16141d" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="34" cy="72" r="5" fill="#ff7aa8aa"/><circle cx="86" cy="72" r="5" fill="#ff7aa8aa"/></svg></div>
     <!-- 📈 12/11 그림 고도화(흔들흔들): 흔들 때마다 지진계처럼 그래프가 튀어 올라요 -->
     <svg id="sg" viewBox="0 0 200 40" preserveAspectRatio="none" style="width:min(80vw,320px);height:38px;border-radius:10px;background:repeating-linear-gradient(90deg,#ffffff08 0 1px,#0000 1px 20px),linear-gradient(#1a2a24,#0f1a16);box-shadow:inset 0 0 0 1.5px #2fd18b44" aria-hidden="true"><polyline id="sgl" fill="none" stroke="#2fd18b" stroke-width="1.6" points=""/></svg>
     <div class="gs-meter" aria-hidden="true"><i id="pw"></i></div><div class="gs-sub" id="m">흔드는 힘</div>
     <div class="row" id="perm" style="display:none;justify-content:center;gap:8px"><button class="pri" id="pon" style="min-height:58px">📳 흔들기 센서 켜기</button><button class="ghost" id="poff" style="min-height:58px">버튼으로 할게요</button></div>
     <button id="alt" class="pri" hidden style="min-height:84px;width:min(80vw,320px);font:400 26px 'Black Han Sans'">👊 여기를 연타!</button>`);
  c.$('#v').textContent = '보정'; c.$('#m').textContent = '🤲 가만히 들고 있어요 (보정)';
  const ch = c.$('#ch'), BC = ['#2fd18b', '#25c7e8', '#3d8bff', '#b36bff', '#ff4fa3', '#ff7a1a', '#ffd23f'];
  const up = () => { if (mode !== 'play' && mode !== 'btn') return; c.score(n, n + '회'); c.$('#v').textContent = n; w = Math.min(28, w + 9); c.$('#bd').setAttribute('fill', BC[Math.floor(n / 10) % BC.length]); c.$('#mo').setAttribute('d', n % 2 ? 'M46 76q14 16 28 0' : 'M48 78q12 10 24 0'); if (n % 10 === 0) c.fb(`${n}회! 색이 바뀌었어요`, 'gold'); };
  let ph = 0; const SG = Array(100).fill(20); c.every(() => { ph += .9; w *= .9; c.$('#pw').style.width = Math.min(100, w / 28 * 100) + '%'; SG.shift(); SG.push(20 + Math.sin(ph * 2.3) * Math.min(19, w * .8)); c.$('#sgl').setAttribute('points', SG.map((v, i) => `${i * 2},${v.toFixed(1)}`).join(' ')); if (TB.calm) return; ch.style.transform = `rotate(${Math.sin(ph) * w}deg) translateY(${-Math.abs(Math.sin(ph)) * w * .6}px)`; const o = Math.sin(ph * 1.7) * w * .12; c.$('#e1').setAttribute('cx', 45 + o); c.$('#e2').setAttribute('cx', 77 + o); }, 30);
  let gx = 0, gy = 0, gz = 0, gInit = 0, lastHit = 0;
  const el = () => (performance.now() - T0) / 1000;
  const h = e => { if (c.paused()) return; let a = e.acceleration, lin = a && a.x != null; if (!lin) a = e.accelerationIncludingGravity; if (!a || a.x == null) return; got = 1;
    let x = +a.x || 0, y = +a.y || 0, z = +a.z || 0;
    if (!lin) { if (!gInit) { gx = x; gy = y; gz = z; gInit = 1; } gx += (x - gx) * .08; gy += (y - gy) * .08; gz += (z - gz) * .08; x -= gx; y -= gy; z -= gz; }
    const dv = Math.hypot(x, y, z), t = performance.now(), s0 = el(); // 방향과 상관없는 흔들림 크기
    if (mode === 'cal') { if (s0 < 1) noise.push(dv); else { w = Math.min(28, w + dv * .6); if (dv > (calLast || 0)) calLast = dv; else if (calLast > 0) { calPk.push(calLast); calLast = 0; } } return; }
    if (mode !== 'play') return;
    if (arm && dv > th && t - lastHit >= REF / 2) { arm = 0; lastHit = t; pk2++; if (pk2 % 2 === 0) { n++; up(); } } else if (dv < th * .45) arm = 1; }; // 왕복 한 번 = 봉우리 2개(밀고 당기기)
  const listen = () => { addEventListener('devicemotion', h); c.onStop(() => removeEventListener('devicemotion', h)); };
  const btnMode = why => { mode = 'btn'; const b = c.$('#alt'); b.hidden = false; c.$('#perm').style.display = 'none'; c.$('#v').textContent = n; c.$('#m').textContent = why + ' · 버튼 연타로 참여해요'; c.fb('👊 버튼을 연타하세요!', '');
    let lb = 0; b.onpointerdown = e => { e.preventDefault(); if (c.paused() || el() < CAL) return; const t = performance.now(); if (t - lb < REF) return; lb = t; n++; up(); }; };
  if (TB.tilt === 'ask') { c.$('#perm').style.display = 'flex'; c.$('#m').textContent = '📳 센서를 켜면 흔들기, 아니면 버튼으로 해요';
    c.$('#pon').onclick = () => TB.askMotion().then(r => { c.$('#perm').style.display = 'none'; if (r === 'denied') btnMode('센서가 꺼져 있어요'); else c.$('#m').textContent = '🤲 가만히 → 가볍게 흔들기 (보정)'; });
    c.$('#poff').onclick = () => btnMode('버튼을 골랐어요'); } listen();
  c.every(() => { const s0 = el(); if (mode !== 'cal') return;
    if (s0 >= 1 && s0 < CAL) c.$('#m').textContent = '🤚 손목으로 가볍게 흔들어 봐요 (보정)';
    if (s0 >= CAL) { // 보정 끝: 기준 정하기
      if (!got) { btnMode(TB.tilt === 'ask' ? '센서를 켜지 않았어요' : '흔들기 센서를 못 읽어요'); return; }
      const rms = Math.sqrt(noise.reduce((q, v) => q + v * v, 0) / Math.max(1, noise.length)) || .2, pk = calPk.sort((a, b) => a - b), p70 = pk.length ? pk[Math.floor(pk.length * .7)] : 0;
      if (p70 < Math.max(1.5, rms * 3)) { btnMode('센서 신호가 약해요'); return; }
      th = Math.max(1.8, Math.min(7, Math.max(rms * 5, p70 * .5))); mode = 'play'; c.$('#v').textContent = '0'; c.$('#m').textContent = '✅ 보정 완료! 흔드는 힘'; c.fb('📳 이제 흔들어요! 10초', 'gold'); TB.tone(880, .1); } }, 100);
  c.time(dur, () => c.done(n, n + '회'));
} },
{ id: 'rub', n: '문질문질', cat: '순발력', icon: 'wave', kind: 'warm', est: 3, dur: 10, d: '손가락을 대고 **좌우로 끌어서 빠르게 문지르면** 선 위의 공이 따라 움직여요 (누르기만 하면 안 움직여요). **양 끝을 찍고 돌아오면 1왕복!**', run(c) {
  let n = 0, half = 0, lastEnd = -1, tx = null, kx = 0, flash = [0, 0], trail = [], lastTrip = 0, streak = 0; const dur = c.D || 10;
  TB.shell(c, `공을 <b style="color:#ffd23f">왼쪽 끝 ↔ 오른쪽 끝</b>까지 쭉쭉 문질러요 · 양 끝을 찍고 돌아오면 1왕복`,
    `<div class="gs-big" id="v">0</div><div class="gs-sub" style="margin-top:-6px">왕복</div><canvas id="rcv" class="cv" style="width:100%;height:30vh;min-height:170px;touch-action:none;display:block"></canvas>`);
  const cv = c.$('#rcv'), d0 = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; cv.width = W * d0; cv.height = H * d0; const x = cv.getContext('2d'); x.scale(d0, d0);
  const stopT = e => { if (e.cancelable) e.preventDefault(); }; c.ar.addEventListener('touchstart', stopT, { passive: false }); c.ar.addEventListener('touchmove', stopT, { passive: false }); c.onStop(() => { c.ar.removeEventListener('touchstart', stopT); c.ar.removeEventListener('touchmove', stopT); });
  const L = W * [.12, .1, .08][c.lv - 1], R = W - L, Y = H * .5, ez = (R - L) * [.3, .26, .22][c.lv - 1]; kx = W / 2; // 끝 칸을 넓혀서 끝까지 안 가도 인정 (예전 5% → 22~30%)
  const fx = e => { const r = cv.getBoundingClientRect(); return Math.max(L, Math.min(R, e.clientX - r.left)); };
  // 끌어서 움직인 거리만큼만 공이 움직여요 (양 끝을 톡톡 누르기만 하면 공이 움직이지 않아요)
  let fx0 = null, rid = null;
  const rx = e => { const r = cv.getBoundingClientRect(); return e.clientX - r.left; };
  cv.onpointerdown = e => { if (rid !== null) return; rid = e.pointerId; fx0 = rx(e); tx = kx; try { cv.setPointerCapture(e.pointerId); } catch (er) {} };
  cv.onpointermove = e => { if (e.pointerId !== rid || tx === null || c.paused()) return; const nx = rx(e); tx = Math.max(L, Math.min(R, tx + (nx - fx0))); fx0 = nx; };
  cv.onpointerup = cv.onpointercancel = e => { if (e.pointerId !== rid) return; rid = null; tx = null; };
  c.every(() => {
    if (tx !== null && !c.paused()) kx += (tx - kx) * .9; // 손가락을 거의 바로 따라가요
    const end = kx <= L + ez ? 0 : kx >= R - ez ? 1 : -1;
    if (end >= 0 && end !== lastEnd) { if (lastEnd >= 0) { half++; if (half % 2 === 0) { n++; const t = performance.now(); streak = t - lastTrip < 700 ? streak + 1 : 1; lastTrip = t; c.score(n, n + '왕복'); c.$('#v').textContent = n; if (streak && streak % 5 === 0) c.fb(`🔥 ${streak}연속 쾌속 왕복!`, 'gold'); } } lastEnd = end; flash[end] = 10; }
    trail.push(kx); if (trail.length > 10) trail.shift();
    /* 🎳 12/11 그림 고도화(문질문질): 금속 레일 위를 구르는 고무공. 양 끝은 체크무늬 기둥이 있는 도착 구역(찍으면 초록으로 켜져요),
       공은 움직인 만큼 굴러서 줄무늬가 돌아가고, 빠르면 잔상이 늘어나요. 판정 구역(L+ez, R-ez)은 그대로예요 */
    x.clearRect(0, 0, W, H); x.lineCap = 'round';
    [[L - 26, L + ez], [R - ez, R + 26]].forEach(([a2, b2], i) => { const on = flash[i] > 0, cur = i === lastEnd; const g = x.createLinearGradient(0, Y - 44, 0, Y + 44); g.addColorStop(0, on ? '#2fd18b55' : cur ? '#ffd23f30' : '#ffffff10'); g.addColorStop(1, '#0000'); x.fillStyle = g; x.beginPath(); if (x.roundRect) x.roundRect(a2, Y - 44, b2 - a2, 88, 14); else x.rect(a2, Y - 44, b2 - a2, 88); x.fill();
      x.strokeStyle = on ? '#2fd18b' : cur ? '#ffd23f99' : '#ffffff22'; x.lineWidth = 2; x.setLineDash([6, 5]); x.stroke(); x.setLineDash([]);
      const px = i ? R + 4 : L - 4; for (let k = 0; k < 6; k++) { x.fillStyle = (k + i) % 2 ? '#fff' : '#1b1b22'; x.fillRect(px - 5, Y - 42 + k * 9, 10, 9); }
      x.fillStyle = on ? '#2fd18b' : cur ? '#ffd23f' : '#8a84a6'; x.font = '400 15px "Black Han Sans",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(i ? '▶▶ 끝' : '끝 ◀◀', (a2 + b2) / 2, Y + 32); flash[i] = Math.max(0, flash[i] - 1); });
    const rg = x.createLinearGradient(0, Y - 10, 0, Y + 10); rg.addColorStop(0, '#e9edf5'); rg.addColorStop(.45, '#8f97ad'); rg.addColorStop(1, '#3d4252'); x.strokeStyle = '#0006'; x.lineWidth = 20; x.beginPath(); x.moveTo(L, Y + 3); x.lineTo(R, Y + 3); x.stroke(); x.strokeStyle = rg; x.lineWidth = 16; x.beginPath(); x.moveTo(L, Y); x.lineTo(R, Y); x.stroke();
    x.fillStyle = '#0005'; x.beginPath(); x.ellipse(kx, Y + 34, 26, 6, 0, 0, 7); x.fill();
    if (!TB.calm) trail.forEach((t2, i) => { x.fillStyle = `rgba(255,79,163,${i / trail.length * .28})`; x.beginPath(); x.ellipse(t2, Y - 8, 28, 26, 0, 0, 7); x.fill(); });
    const sq = Math.min(.18, Math.abs(trail.length > 1 ? trail[trail.length - 1] - trail[trail.length - 2] : 0) / 120), bx = kx, by = Y - 8;
    x.save(); x.translate(bx, by); x.scale(1 + sq, 1 - sq * .7); const bg = x.createRadialGradient(-10, -12, 4, 0, 0, 32); bg.addColorStop(0, '#ff9ccb'); bg.addColorStop(.6, '#ff4fa3'); bg.addColorStop(1, '#b8226e'); x.fillStyle = bg; x.beginPath(); x.arc(0, 0, 30, 0, 7); x.fill();
    x.save(); x.beginPath(); x.arc(0, 0, 30, 0, 7); x.clip(); x.rotate(kx / 30); x.fillStyle = '#ffffff55'; x.fillRect(-40, -5, 80, 10); x.fillRect(-5, -40, 10, 80); x.restore();
    x.fillStyle = '#ffffff99'; x.beginPath(); x.ellipse(-11, -14, 8, 5, -.6, 0, 7); x.fill(); x.restore();
    x.fillStyle = '#a59fba'; x.font = '800 15px "Gothic A1",sans-serif'; x.textAlign = 'center'; x.fillText(tx === null ? '👆 손가락을 대고 좌우로 쓱쓱!' : '양 끝까지 쭉쭉!', W / 2, H * .88);
  }, 16);
  c.time(dur, () => c.done(n, n + '왕복'));
} },
/* 🐹 12/11 그림 고도화(두더지): 잔디 정원의 흙 둔덕 구멍. 갈색·금빛(왕관)·폭탄(헬멧+심지) 두더지를 모양으로도 구별해요 */
{ id: 'mole', n: '두더지', cat: '순발력', icon: 'tap', kind: 'speed', est: 3, dur: 20, d: '튀어나오는 **두더지를 빠르게 잡기!** 갈색 두더지 +1, **금빛 두더지 +2**, **폭탄 두더지는 누르면 -2**. 갈수록 **빨라지고 여러 마리**가 나와요. 빈 구멍은 눌러도 괜찮아요', run(c) {
  let n = 0, k = 0, combo = 0; const base = [560, 460, 380][c.lv - 1], dur = c.D || 20, t0 = performance.now();
  TB.shell(c, `<b>갈색 +1</b> · <b style="color:#ffd23f">금빛 +2</b> · <b style="color:#ff5a5f">폭탄은 누르지 마세요 -2</b>`,
    `<style>
      #hb{padding:12px;border-radius:22px;gap:10px!important;background:radial-gradient(ellipse at 50% 0,#9fdc7a,#5fae4a 55%,#3f8a36);box-shadow:inset 0 -10px 0 #2f6e2a55,0 8px 18px #0006}
      #hb .hole{background:radial-gradient(ellipse 40% 34% at 50% 60%,#120a06 0 62%,#3b2414 70%,#6b4426 86%,#8a5a32 97%,transparent 100%)!important;box-shadow:none!important;border-radius:0!important;overflow:hidden!important}
      #hb .hole::after{content:'';position:absolute;left:4%;right:4%;bottom:6%;height:30%;border-radius:50%;background:radial-gradient(ellipse at 50% 20%,#9a6a3c,#6b4426 70%);z-index:2;pointer-events:none;box-shadow:0 4px 0 #3f8a3644}
      #hb .mole{left:12%!important;right:12%!important;height:84%!important;bottom:-90%!important;background:none!important;border:0!important;box-shadow:none!important;border-radius:0!important;z-index:1;transition:bottom .13s cubic-bezier(.3,1.4,.6,1)!important}
      #hb .mole::before,#hb .mole::after{display:none}
      #hb .hole.up .mole{bottom:16%!important}
      #hb .mk{position:absolute;inset:0;width:100%;height:100%;display:none;filter:drop-shadow(0 3px 0 #0004)}
      #hb .hole[data-k=n] .mk-n,#hb .hole[data-k=g] .mk-g,#hb .hole[data-k=b] .mk-b{display:block}
      #hb .hole[data-k=g].up .mk-g{filter:drop-shadow(0 0 8px #ffd23f) drop-shadow(0 3px 0 #0004)}
      #hb .hole.hit .mole{transform:scale(1.08,.86);transform-origin:50% 100%}
      #hb .hole.shake{animation:tbshk .2s}
    </style><svg width="0" height="0" style="position:absolute"><defs><radialGradient id="mlb" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#c58a55"/><stop offset="1" stop-color="#7a4a26"/></radialGradient><radialGradient id="mlg" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#ffe98a"/><stop offset="1" stop-color="#d79b12"/></radialGradient></defs></svg><div class="gs-big" id="mv" style="font-size:clamp(34px,10vw,52px)">0</div><div class="gs-sub" id="m" style="margin-top:-6px">속도 1단계</div><div class="cells c3" id="hb" style="width:100%;position:relative;touch-action:manipulation">${'<button class="hole" aria-label="구멍" style="touch-action:manipulation"><i class="mole" style="pointer-events:none"><svg viewBox="0 0 100 100" class="mk mk-n"><ellipse cx="50" cy="66" rx="36" ry="40" fill="url(#mlb)"/><ellipse cx="50" cy="78" rx="22" ry="20" fill="#e8c39a"/><ellipse cx="38" cy="50" rx="5" ry="6.5" fill="#1b1420"/><ellipse cx="62" cy="50" rx="5" ry="6.5" fill="#1b1420"/><circle cx="39.5" cy="48" r="1.8" fill="#fff"/><circle cx="63.5" cy="48" r="1.8" fill="#fff"/><ellipse cx="50" cy="62" rx="8" ry="6" fill="#ff8fa3"/><path d="M28 64h-14M29 69l-13 4M72 64h14M71 69l13 4" stroke="#5a3a22" stroke-width="1.6" stroke-linecap="round"/><path d="M44 71q6 5 12 0" stroke="#5a3a22" stroke-width="2" fill="none" stroke-linecap="round"/><ellipse cx="30" cy="92" rx="10" ry="6" fill="#f2c9a0"/><ellipse cx="70" cy="92" rx="10" ry="6" fill="#f2c9a0"/></svg><svg viewBox="0 0 100 100" class="mk mk-g"><ellipse cx="50" cy="66" rx="36" ry="40" fill="url(#mlg)"/><ellipse cx="50" cy="78" rx="22" ry="20" fill="#fff1b8"/><path d="M33 30l6-14 11 10 11-10 6 14z" fill="#ffcf2e" stroke="#b8860b" stroke-width="2" stroke-linejoin="round"/><circle cx="50" cy="22" r="3" fill="#ff5a7a"/><path d="M33 52q5-6 10 0M57 52q5-6 10 0" stroke="#5a3a10" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="50" cy="62" rx="8" ry="6" fill="#ff8fa3"/><path d="M42 70q8 8 16 0" stroke="#5a3a10" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M84 30l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#fff"/><ellipse cx="30" cy="92" rx="10" ry="6" fill="#fff1b8"/><ellipse cx="70" cy="92" rx="10" ry="6" fill="#fff1b8"/></svg><svg viewBox="0 0 100 100" class="mk mk-b"><ellipse cx="50" cy="70" rx="34" ry="36" fill="#55506a"/><ellipse cx="50" cy="80" rx="20" ry="17" fill="#8d88a3"/><circle cx="50" cy="34" r="24" fill="#23202e" stroke="#ff5a5f" stroke-width="3"/><path d="M62 15q8-8 14-2" stroke="#c9a46b" stroke-width="3" fill="none"/><circle cx="77" cy="12" r="5" fill="#ffb020"/><circle cx="77" cy="12" r="2.5" fill="#fff3c4"/><text x="50" y="43" font-size="24" font-weight="900" text-anchor="middle" fill="#ff5a5f" font-family="sans-serif">!</text><path d="M36 60l8 4M64 60l-8 4" stroke="#1b1420" stroke-width="3" stroke-linecap="round"/><ellipse cx="40" cy="66" rx="3.5" ry="4" fill="#1b1420"/><ellipse cx="60" cy="66" rx="3.5" ry="4" fill="#1b1420"/><path d="M43 80q7-5 14 0" stroke="#1b1420" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg></i></button>'.repeat(9)}</div>`);
  const hb = c.$('#hb'), hs = [...c.ar.querySelectorAll('.hole')];
  const pt = (h, t, col) => { const r = h.getBoundingClientRect(), b = hb.getBoundingClientRect(); c.float(hb, r.left - b.left + r.width / 2 - 22, r.top - b.top - 4, t, col); const f = hb.lastElementChild; if (f && f.classList.contains('gs-float')) { f.style.fontSize = '46px'; f.style.zIndex = 5; } };
  hs.forEach(h => h.onpointerdown = e => {
    e.preventDefault(); if (c.paused()) return;
    // 들어가는 중인 두더지도 0.3초 동안은 잡은 걸로 인정 (손이 조금 늦어도 OK)
    const live = h.classList.contains('up') || (!h._got && performance.now() < (h._grace || 0));
    if (!live) { h.classList.add('shake'); setTimeout(() => h.classList.remove('shake'), 220); return; }   // 빈 구멍: 감점 없음
    const kind = h.dataset.k; h._got = 1; h._grace = 0; h._cool = performance.now() + 550; h._tok = (h._tok || 0) + 1; /* 잡은 구멍은 잠깐 비워 둬요 */ h.classList.remove('up'); h.classList.add('hit'); setTimeout(() => h.classList.remove('hit'), 180);
    if (kind === 'b') { n -= 2; combo = 0; pt(h, '-2', '#ff5a5f'); c.fb('💣 폭탄! -2', 'bad'); TB.vib([90, 40, 90]); TB.tone(150, .25); }
    else { const v = kind === 'g' ? 2 : 1; n += v; combo++; pt(h, '+' + v, kind === 'g' ? '#ffd23f' : '#2fd18b'); TB.vib(kind === 'g' ? 60 : 35); TB.tone(kind === 'g' ? 1200 : 880, .06);
      if (combo % 5 === 0) { n += 1; c.fb(`🔥 ${combo}연속! 보너스 +1`, 'gold'); } else c.fb(kind === 'g' ? '✨ 금빛 두더지 +2' : '잡았다! +1', kind === 'g' ? 'gold' : 'good'); }
    c.$('#mv').textContent = n; c.score(n, n + '점');
  });
  // 구멍마다 번호표(_tok)를 둬서, 예전 타이머가 새로 나온 두더지를 일찍 숨기지 않게 해요
  const pop = ms => { const nw = performance.now(), free = hs.filter(h => !h.classList.contains('up') && nw >= (h._grace || 0) && nw >= (h._cool || 0)); if (!free.length) return; const h = free[c.ri(free.length)], late = nw - t0 > 5000, r = c.r();
    const tok = h._tok = (h._tok || 0) + 1; h._got = 0; h._grace = 0;
    h.dataset.k = late && r < .14 ? 'b' : r > .86 ? 'g' : 'n'; h.classList.add('up');
    c.after(() => { if (h._tok !== tok || !h.classList.contains('up')) return; if (h.dataset.k !== 'b') combo = 0; h._grace = performance.now() + 300; h._cool = performance.now() + 350; h.classList.remove('up'); }, Math.max(520, ms * 1.15 + 160)); };
  const tick = () => { if (c.over()) return; if (c.paused()) { c.after(tick, 150); return; } k++; const cnt = k <= 12 ? 1 : k <= 26 ? 2 : 3, ms = Math.max(cnt > 1 ? 340 : 240, base * Math.pow(.96, k)); for (let i = 0; i < cnt; i++) pop(ms); c.$('#m').textContent = `속도 ${1 + Math.floor(k / 8)}단계 · 한 번에 ${cnt}마리`; c.after(tick, ms); };
  c.after(tick, 300); c.time(dur, () => c.done(n, n + '점'));
} },
{ id: 'rps', n: '가위바위보', cat: '두뇌', icon: 'brain', kind: 'speed', est: 3, dur: 25, d: '화면 속 손과 **지시(이겨라·져라·비겨라)**를 보고 **제한 시간 안에** 내기! 틀리거나 **늦으면 -1점**, 점수가 **마이너스**도 돼요. 점점 빨라져요', run(c) {
  const Hn = ['가위', '바위', '보']; let s = 0, cpu = 0, ord = 0, st = 0, k = 0, lock = 1, dl = 0, lim = 0; const dur = c.D || 25;
  TB.shell(c, `위의 손을 보고 <b style="color:#ffd23f">지시대로</b> 내요 · 맞히면 +1, 틀리거나 늦으면 -1 · 5연속마다 +2`,
    `<style>/* ✊ 12/11 그림 고도화(가위바위보): 대결 무대. 위에는 조명 받는 상대 손, 지시는 색 + 아이콘(이겨라 👑·져라 🏳️·비겨라 🤝)이 달린 현수막 */
      .rp-stage{position:relative;width:100%;display:grid;place-items:center;padding:10px 0 18px;border-radius:20px;background:radial-gradient(ellipse at 50% 0,#ffe9a833,transparent 60%),linear-gradient(#2b2440,#191526)}
      .rp-stage::after{content:'';position:absolute;left:20%;right:20%;bottom:8px;height:14px;border-radius:50%;background:radial-gradient(#0009,transparent 70%)}
      #h{filter:drop-shadow(0 8px 6px #0008)}
      #o{padding:4px 18px;border-radius:12px;background:#ffffff10;box-shadow:inset 0 0 0 2px currentColor}
      #op button{background:linear-gradient(#2c2640,#1a1626)!important;box-shadow:0 5px 0 #0006,inset 0 1px 0 #ffffff22;border-radius:18px!important}
    </style><div class="bt sm" id="o" style="font-size:clamp(30px,9vw,50px)"></div><div class="rp-stage"><div id="h" style="width:min(36vw,150px);aspect-ratio:1"></div><span class="gs-badge" id="stb" hidden></span></div>
     <div class="gs-meter" aria-hidden="true"><i id="bar" style="width:100%;transition:none;background:#ffd23f"></i></div>
     <div class="opts three" id="op" style="width:100%">${Hn.map((h, i) => `<button data-i="${i}" aria-label="${h}" style="min-height:100px;padding:6px;background:#262233;display:grid;place-items:center;gap:2px"><span style="width:58px;height:58px">${TB.hand(i)}</span><small style="font:400 18px 'Black Han Sans';color:#fff">${h}</small></button>`).join('')}</div>`);
  const q = () => { k++; cpu = c.ri(3); ord = c.ri(3); c.$('#h').innerHTML = TB.hand(cpu); const o = c.$('#o'); o.textContent = ['👑 이겨라!', '🏳️ 져라!', '🤝 비겨라!'][ord]; o.style.color = ['#ff5a5f', '#3d8bff', '#ffb020'][ord]; lim = Math.max([700, 600, 520][c.lv - 1], [2600, 2200, 1900][c.lv - 1] * Math.pow(.95, k)); dl = lim; lock = 0; };
  const stb = () => { const b = c.$('#stb'); b.hidden = st < 2; b.textContent = `🔥 ${st}연속`; };
  const judge = i => { lock = 1; if (i < 0) { s--; st = 0; c.fb('⏰ 늦었어요! -1', 'bad'); } else { const res = (i - cpu + 3) % 3; if ([1, 2, 0][ord] === res) { s++; st++; if (st % 5 === 0) { s += 2; c.fb(`🔥 ${st}연속! +2 보너스`, 'gold'); } else c.fb('정답! +1', 'good'); } else { s--; st = 0; c.fb('땡! -1', 'bad'); navigator.vibrate && navigator.vibrate(80); } } stb(); c.score(s, s + '점'); c.after(q, 380); };
  c.$('#op').onpointerdown = e => { const b = e.target.closest('button'); if (!b || lock || c.paused()) return; judge(+b.dataset.i); };
  let last = performance.now();
  c.every(() => { const nw = performance.now(), dt = nw - last; last = nw; if (lock || c.paused()) return; dl -= dt; const b = c.$('#bar'); b.style.width = Math.max(0, dl / lim * 100) + '%'; b.style.background = dl < lim * .3 ? '#ff5a5f' : '#ffd23f'; if (dl <= 0) judge(-1); }, 30);
  q(); c.time(dur, () => c.done(s, s + '점'));
} },
{ id: 'piano', n: '피아노', u: '음', cat: '두뇌', icon: 'music', kind: 'brain', est: 4, dur: 90, d: '**동요와 클래식 명곡(환희의 송가·신세계·봄·아침 기분 등)의 멜로디**가 **박자대로** 한 음씩 늘어나며 연주돼요. 쉬운 곡부터 어려운 곡으로 이어지고, 한 곡을 다 치면 **다른 곡으로** 이어져요. 잘 듣고 **순서대로 똑같이 누르기**! 건반을 누르면 **피아노 소리**가 나요 (무음 모드는 꺼 주세요). 틀리면 끝!', run(c) {
  // 곡은 모두 저작권이 끝난 옛 노래 (0=도 1=레 2=미 3=파 4=솔 5=라 6=시). '음:박자' (1 = 한 박, .5 = 반 박, 2 = 두 박)
  const P = t => t.trim().split(/\s+/).map(q => { const [n, b] = q.split(':'); return [+n, +(b || 1)]; });
  const SONGS = TB.MUSIC.piano.map(x => [x.t, P(x.m), x]); // 12/11: 곡 카탈로그(TB.MUSIC.piano)에서 가져와요. 박자왕과 겹치는 곡 없음
  const nk = [5, 6, 7][c.lv - 1], F = [262, 294, 330, 349, 392, 440, 494], K = ['#ff5a5f', '#ff7a1a', '#ffb020', '#2fd18b', '#25c7e8', '#3d8bff', '#b36bff'], NM = ['도', '레', '미', '파', '솔', '라', '시'];
  // 곡이 끝나면 다른 곡으로 이어져요 (무작위 순서). MEL = [음, 박자], NAME[i] = i번째 음이 속한 곡
  /* 12/11 난도: 쉬운 곡 → 어려운 곡 순서로 이어져요(같은 난도 안에서는 학생마다 순서가 달라요). 1단계는 난도 3 곡을 빼요.
     단계별로 건반 수(5·6·7개), 처음 외울 음 수(3·4·5음), 한 박 길이(느림 → 빠름)가 달라져요 */
  const RNG = TB.mineRng(c.seedRaw, 'piano'), fit = SONGS.filter(([, m, x]) => Math.max(...m.map(q => q[0])) < nk && (c.lv > 1 || x.d < 3)),
    pool = [1, 2, 3].flatMap(d => TB.mineShuf(RNG, fit.filter(q => q[2].d === d))), MEL = [], NAME = [], START = [], BY = {};
  fit.forEach(([n, , x]) => { BY[n] = x.by; });
  for (let r = 0; r < 3; r++) pool.forEach(([n, m]) => { START.push(MEL.length); m.forEach(q => { MEL.push(q); NAME.push(n); }); });
  const song = [NAME[0]];
  let L = [2, 3, 4][c.lv - 1], k = 0, lock = 1, songs = 1;
  const seq = () => MEL.slice(0, L).map(q => q[0]);
  TB.shell(c, `🎵 첫 곡 <b style="color:#ffd23f">「${song[0]}」</b> · 박자까지 잘 듣고 똑같이 눌러요 · 곡이 끝나면 다음 곡! · 틀리면 끝`,
    `<style>/* 🎹 12/11 그림 고도화(피아노): 무대 조명 아래 진짜 건반. 상아색 흰 건반 위쪽에 음마다 색 조명 띠, 누르거나 연주될 때 건반이 눌리며 그 색으로 빛나요.
       건반 사이 검은 건반은 장식(누를 수 없음) */
      .pn-wrap{position:relative;width:min(94vw,460px);padding:14px 10px 12px;border-radius:18px;background:linear-gradient(#2a1d17,#140d0a);box-shadow:inset 0 2px 0 #ffffff1a,0 12px 22px #0008;box-sizing:border-box}
      .pn-wrap::before{content:'';position:absolute;left:12px;right:12px;top:5px;height:4px;border-radius:2px;background:linear-gradient(90deg,#c9a46b,#f3d9a4,#c9a46b)}
      .pn-wrap .keys{width:100%;gap:3px;position:relative;height:min(34vh,250px)}
      .pn-wrap .keys button{opacity:1!important;background:linear-gradient(#fffdf6,#efe6d2 80%,#d8ccb2)!important;border-radius:4px 4px 10px 10px!important;box-shadow:inset 0 -6px 0 #c9bd9f,0 3px 0 #0006;color:#5a4a36!important;position:relative;transition:transform .06s,box-shadow .06s}
      .pn-wrap .keys button::before{content:'';position:absolute;left:12%;right:12%;top:8px;height:8px;border-radius:4px;background:var(--k);opacity:.55}
      .pn-wrap .keys button.lit{transform:translateY(3px)!important;background:linear-gradient(#fff,color-mix(in srgb,var(--k) 35%,#fff))!important;box-shadow:inset 0 -2px 0 #c9bd9f,0 0 22px var(--k)!important}
      .pn-wrap .keys button.lit::before{opacity:1;box-shadow:0 0 10px var(--k)}
      .pn-blk{position:absolute;top:14px;height:30%;width:5%;opacity:.9;border-radius:0 0 4px 4px;background:linear-gradient(#3a3a44,#111);box-shadow:0 3px 0 #000a;pointer-events:none;z-index:2;transform:translateX(-50%)}
    </style><div class="gs-big" id="v">0</div><div class="gs-sub" id="m" style="margin-top:-6px">음 성공</div>
     <div id="dots" style="display:flex;gap:5px;flex-wrap:wrap;justify-content:center;min-height:16px;max-width:100%"></div>
     <div class="pn-wrap"><div class="keys" style="grid-template-columns:repeat(${nk},1fr)">${F.slice(0, nk).map((f, i) => `<button data-i="${i}" style="--k:${K[i]};display:flex;align-items:flex-end;justify-content:center;padding-bottom:12px;font:800 15px 'Gothic A1'" aria-label="${NM[i]}">${NM[i]}</button>`).join('')}</div>${[...Array(nk - 1)].map((_, i) => [0, 1, 3, 4, 5, 7, 8].includes(i % 7) ? `<i class="pn-blk" style="left:calc(10px + (100% - 20px) * ${(i + 1) / nk})"></i>` : '').join('')}</div>`);
  const bs = [...c.ar.querySelectorAll('.keys button')];
  const dots = (on, col) => { const q = seq(); c.$('#dots').innerHTML = q.map((v, j) => `<i style="width:12px;height:12px;border-radius:50%;background:${j < on ? (col || K[v]) : '#3a3550'}"></i>`).join(''); };
  const lit = (i, ms) => { bs[i].classList.add('lit'); TB.piano(F[i], Math.max(.4, Math.min(.8, ms / 500))); c.after(() => bs[i].classList.remove('lit'), ms); };
  const end = () => c.done(Math.max(0, L - 1), Math.max(0, L - 1) + '음 성공');
  // 박자대로 연주해요: 한 박 길이는 난이도가 높을수록, 음이 늘수록 짧아져요 (리듬감!)
  const round = () => { L++; k = 0; lock = 1; const q = seq(), beat = Math.max(170, [330, 290, 250][c.lv - 1] - L * 5), nm = NAME[L - 1], newSong = START.includes(L - 1);
    c.fb(newSong && L > 4 ? `🎶 다음 곡 「${nm}」 (${BY[nm] || ''})로 넘어가요!` : L <= 5 && START.includes(0) && songs === 1 && k === 0 ? `👂 「${nm}」 첫 ${L}음! · ${BY[nm] || ''}` : `👂 「${nm}」 ${L}음을 잘 들어요`, newSong && L > 4 ? 'gold' : ''); dots(0);
    let t = 450; q.forEach((v, j) => { const len = beat * MEL[j][1]; c.after(() => { lit(v, Math.max(120, len * .8)); dots(j + 1); }, t); t += len; });
    c.after(() => { lock = 0; dots(0); c.fb('👉 이제 따라 치세요!', 'good'); }, t + 80); };
  bs.forEach((b, i) => b.onpointerdown = () => { TB.unlock(); if (c.paused()) return; if (lock) { TB.piano(F[i], .35); return; }
    const q = seq(); lit(i, 170);
    if (i === q[k]) { k++; dots(k, '#2fd18b'); if (k === q.length) { lock = 1; const v = q.length; c.score(v, v + '음'); c.$('#v').textContent = v;
        if (START.includes(v)) { songs++; c.fb(`🎉 「${NAME[v - 1]}」 한 곡 완주! 다음 곡으로!`, 'gold'); } else c.fb(v % 5 === 0 ? `🎉 ${v}음 돌파!` : '정답! 한 음 더 늘어나요', v % 5 === 0 ? 'gold' : 'good'); c.after(round, 700); } }
    else { lock = 1; bs[q[k]].classList.add('lit'); c.fb(`앗! ${k + 1}번째 음이 달랐어요 · 정답은 ${NM[q[k]]}`, 'bad'); c.after(end, 900); } });
  c.time(90, end); round();
} },
{ id: 'ten', n: '10초를 멈춰라', cat: '감각', icon: 'clock', kind: 'warm', est: 2, dur: 20, fixDur: 20, hideTime: 1, d: '시작하면 시계가 바로 가기 시작해요. **5초까지만 보여 주고** 그다음은 사라져요! 속으로 세다가 **정확히 10초에 멈춰!** 기회는 **한 번**, 10초에 가까울수록 높은 점수', run(c) {
  // 게임 시작과 동시에 시계가 가요. 5초까지 보이고, 그 뒤는 속으로 세기. 한 번만 누를 수 있어요 (게임 시간 15초)
  const HIDE = 5, TOT = Math.max(20, c.D || 20); /* 시계는 10초가 지나도 계속 가요. 멈추는 건 학생! */ let st = 1, t0 = performance.now(), pz = 0, pzAt = 0;
  TB.shell(c, `시계는 <b style="color:#ffd23f">5초까지만</b> 보여요 · 속으로 세다가 <b style="color:#ffd23f">딱 10.00초</b>에 멈춰! (기회 한 번)`,
    `<div style="position:relative;width:min(62vw,240px);aspect-ratio:1"><svg viewBox="-6 -14 112 120" width="100%" height="100%" aria-hidden="true" style="overflow:visible;filter:drop-shadow(0 8px 10px #0008)"><!-- ⏱️ 12/11 그림 고도화(10초를 멈춰라): 은색 스톱워치. 5초 뒤엔 숫자판이 김 서린 유리처럼 흐려져요 -->
       <defs><linearGradient id="swm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1f4fa"/><stop offset=".5" stop-color="#9aa3b5"/><stop offset="1" stop-color="#5d6578"/></linearGradient><radialGradient id="swf" cx="45%" cy="35%" r="70%"><stop offset="0" stop-color="#2b2f3e"/><stop offset="1" stop-color="#12141c"/></radialGradient></defs>
       <rect x="43" y="-12" width="14" height="9" rx="3" fill="url(#swm)"/><rect x="47" y="-4" width="6" height="6" fill="#7a8396"/><rect x="74" y="0" width="10" height="7" rx="2" fill="url(#swm)" transform="rotate(40 79 4)"/>
       <circle cx="50" cy="50" r="50" fill="url(#swm)"/><circle cx="50" cy="50" r="44" fill="url(#swf)" stroke="#3a3550" stroke-width="6"/><line x1="50" y1="9" x2="50" y2="16" stroke="#ffffff88" stroke-width="1.6" transform="rotate(0 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(6 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(12 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(18 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(24 50 50)"/><line x1="50" y1="9" x2="50" y2="16" stroke="#ffffff88" stroke-width="1.6" transform="rotate(30 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(36 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(42 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(48 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(54 50 50)"/><line x1="50" y1="9" x2="50" y2="16" stroke="#ffffff88" stroke-width="1.6" transform="rotate(60 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(66 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(72 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(78 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(84 50 50)"/><line x1="50" y1="9" x2="50" y2="16" stroke="#ffffff88" stroke-width="1.6" transform="rotate(90 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(96 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(102 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(108 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(114 50 50)"/><line x1="50" y1="9" x2="50" y2="16" stroke="#ffffff88" stroke-width="1.6" transform="rotate(120 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(126 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(132 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(138 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(144 50 50)"/><line x1="50" y1="9" x2="50" y2="16" stroke="#ffffff88" stroke-width="1.6" transform="rotate(150 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(156 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(162 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(168 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(174 50 50)"/><line x1="50" y1="9" x2="50" y2="16" stroke="#ffffff88" stroke-width="1.6" transform="rotate(180 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(186 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(192 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(198 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(204 50 50)"/><line x1="50" y1="9" x2="50" y2="16" stroke="#ffffff88" stroke-width="1.6" transform="rotate(210 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(216 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(222 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(228 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(234 50 50)"/><line x1="50" y1="9" x2="50" y2="16" stroke="#ffffff88" stroke-width="1.6" transform="rotate(240 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(246 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(252 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(258 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(264 50 50)"/><line x1="50" y1="9" x2="50" y2="16" stroke="#ffffff88" stroke-width="1.6" transform="rotate(270 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(276 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(282 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(288 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(294 50 50)"/><line x1="50" y1="9" x2="50" y2="16" stroke="#ffffff88" stroke-width="1.6" transform="rotate(300 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(306 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(312 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(318 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(324 50 50)"/><line x1="50" y1="9" x2="50" y2="16" stroke="#ffffff88" stroke-width="1.6" transform="rotate(330 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(336 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(342 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(348 50 50)"/><line x1="50" y1="9" x2="50" y2="13" stroke="#ffffff33" stroke-width="0.8" transform="rotate(354 50 50)"/><circle id="ring" cx="50" cy="50" r="44" fill="none" stroke="#ffd23f" stroke-width="6" stroke-linecap="round" stroke-dasharray="276.5" stroke-dashoffset="276.5" transform="rotate(-90 50 50)"/><line x1="50" y1="2" x2="50" y2="12" stroke="#2fd18b" stroke-width="3" transform="rotate(${10 / 20 * 360} 50 50)"/></svg>
       <div class="gs-big" id="t" style="position:absolute;inset:0;display:grid;place-items:center;font-size:clamp(40px,13vw,64px)">0.00</div></div>
     <button class="pri" id="b" style="min-height:110px;width:min(84vw,340px);font:400 40px 'Black Han Sans'">멈춰!</button>`);
  const el = () => (performance.now() - t0 - pz) / 1000, ring = v => c.$('#ring').setAttribute('stroke-dashoffset', 276.5 * (1 - Math.min(1, v / 20)));
  c.fb('시계가 가고 있어요! 5초 뒤엔 사라져요', '');
  c.every(() => { if (c.paused()) { if (!pzAt) pzAt = performance.now(); return; } if (pzAt) { pz += performance.now() - pzAt; pzAt = 0; } if (st !== 1) return; const v = el(), sh = v < HIDE;
    c.$('#t').textContent = sh ? v.toFixed(2) : '?.??'; ring(sh ? v : 0); c.$('#t').style.filter = sh ? '' : 'blur(1.2px)'; c.$('#t').style.opacity = sh ? 1 : .55; if (!sh && !c.$('#t').dataset.h) { c.$('#t').dataset.h = 1; c.fb('🙈 이제 속으로 세요!', 'gold'); } }, 30);
  const stop = v => { st = 2; const d = Math.abs(v - 10); c.$('#t').style.filter = ''; c.$('#t').style.opacity = 1; c.$('#t').textContent = v.toFixed(2); ring(v); c.$('#b').textContent = '끝!';
    c.fb(d < .1 ? `🎯 완벽해요! 오차 ${d.toFixed(2)}초` : d < .5 ? `아깝다! ${v < 10 ? '조금 빨랐어요' : '조금 늦었어요'} (오차 ${d.toFixed(2)})` : v < 10 ? `너무 빨라요 (오차 ${d.toFixed(2)})` : `너무 늦었어요 (오차 ${d.toFixed(2)})`, d < .1 ? 'gold' : d < .5 ? 'good' : 'bad');
    c.done(Math.max(0, Math.round(10000 - d * 1000)), `${v.toFixed(2)}초 (오차 ${d.toFixed(2)})`); };
  c.$('#b').onpointerdown = e => { e.preventDefault(); if (st !== 1 || c.paused()) return; stop(el()); };
  c.time(TOT, () => { if (st === 1) { st = 2; c.$('#t').textContent = '시간 끝'; c.fb('못 눌렀어요!', 'bad'); c.done(0, '못 누름'); } });
} },
{ id: 'beat', n: '박자왕', u: '점', cat: '리듬', icon: 'music', kind: 'all', est: 3, dur: 30, fixDur: 31, d: '**노래에 맞춰 누르는 4줄 리듬게임!** 징글벨 같은 **다 아는 노래**와 **운명 교향곡·윌리엄 텔·캉캉 같은 클래식**이 나오고(피아노와 다른 곡), 음표 하나하나가 노래의 멜로디예요. 음표가 **노란 선에 닿는 순간 그 줄을 탭**! 정확하면 퍼펙트, 콤보가 이어지면 점수가 쑥쑥 (무음 모드는 꺼 주세요)', run(c) {
  /* 12/11: 곡은 박자왕 전용 카탈로그(TB.MUSIC.beat)에서 골라요(피아노와 겹치는 곡 없음). 1단계는 쉬운 곡·클래식 위주, 3단계는 빠른 곡까지 */
  const CAT = TB.MUSIC.beat.filter(x => c.lv === 1 ? x.d <= 2 : c.lv === 2 ? x.d >= 1 : x.d >= 2), SONGS = CAT.map(x => [x.t, x.m, x.bass, x]);
  const song = SONGS[c.ri(SONGS.length)], bpm = [[154, 165], [174, 185], [194, 205]][c.lv - 1][c.ri(2)], e8 = 30 / bpm, LEAD = 2.2, END = 28.4, LN = 4, N = [];
  // 음표 만들기: 곡을 끝까지 → 시간이 남으면 처음부터 한 번 더. 줄은 멜로디 모양을 따라가요 (올라가면 오른쪽, 내려가면 왼쪽, 같은 음은 옆 줄로 번갈아)
  { let t = LEAD, lane = 1, prev = null, pp = 1, bar = 0, k8 = 0; const bars = [];
    for (let rep = 0; rep < 3 && t < END; rep++) for (const [m, d] of song[1]) { if (t > END) break; if (k8 % 8 === 0) bars.push({ t, r: song[2][(bars.length) % song[2].length] });
      if (prev != null) { const df = m - prev; if (df > 0) lane += df >= 4 && c.lv > 1 ? 2 : 1; else if (df < 0) lane -= df <= -4 && c.lv > 1 ? 2 : 1; else { lane += pp; } if (lane > 3) { lane = 2; pp = -1; } if (lane < 0) { lane = 1; pp = 1; } if (df === 0 && (lane === 0 || lane === 3)) pp = -pp; }
      N.push({ t, l: lane, m, f: 440 * Math.pow(2, (m - 69) / 12), h: 0, x: 0 });
      // 노트를 더 많이: 긴 음은 반으로 쪼개 한 번 더(옆 줄), 박자 머리에는 화음 노트(난이도가 높을수록 자주)
      /* 단계별 차트(12/11): 1단계 = 멜로디 음만(긴 음 쪼개기·화음 없음), 2단계 = 긴 음 쪼개기 + 마디 첫 박 화음 가끔, 3단계 = 쪼개기 + 박마다 화음 자주.
         화음 여부는 판 시드(c.r)로 정해서 모두 같은 차트예요 */
      if (d >= 3 && c.lv > 1) { const l2 = lane === 3 ? 2 : lane + 1; N.push({ t: t + Math.floor(d / 2) * e8, l: l2, m, f: 440 * Math.pow(2, (m - 69) / 12), h: 0, x: 0 }); }
      if (c.lv > 1 && (c.lv === 3 ? k8 % 2 === 0 : k8 % 8 === 0) && d >= 2 && c.r() < [0, .5, .6][c.lv - 1]) N.push({ t, l: (lane + 2) % 4, m: m - 12, f: 440 * Math.pow(2, (m - 81) / 12), h: 0, x: 0 });
      prev = m; t += d * e8; k8 += d; }
    N.bars = bars; }
  const { cv, x, W, H } = c.canvas(`<div class="row" style="justify-content:center;font:400 18px 'Black Han Sans';color:#ffd23f">🎵 ${song[0]} <small style="font:800 12px 'Gothic A1';color:#a59fba">${song[3].by} · 게임용 편곡 · ${['입문', '도전', '고수'][c.lv - 1]}</small></div>`); cv.style.touchAction = 'none';
  let lat = 0; try { lat = (TB.ac && (TB.ac.outputLatency || TB.ac.baseLatency)) || 0; lat += (+localStorage.getItem('stg_lat') || 0) / 1000; } catch (e) {}
  const hy = H - 90, sp = H * [1.0, 1.2, 1.4][c.lv - 1], lw = W / LN, t0 = performance.now() + 300, LC = ['#ff4fa3', '#ffb020', '#2fd18b', '#25c7e8'];
  let s = 0, combo = 0, best = 0, pausedAt = 0, shift = 0, fl = [0, 0, 0, 0], jt = null, parts = [], rings = [], pf = 0, gd = 0, ms = 0;
  if (TB.ac && TB.sound) { const a0 = TB.ac.currentTime + .3, f = m => 440 * Math.pow(2, (m - 69) / 12);
    N.bars.forEach(({ t, r }) => { for (let q = 0; q < 4; q++) { const tq = a0 + t + q * e8 * 2; TB.tone(f(r - 12), e8 * 1.8, tq, .15); TB.tone(55, .09, tq, q % 2 ? .12 : .26); TB.tone(2800, .025, tq + e8, .05); } [0, 4, 7].forEach(iv => TB.tone(f(r + iv), e8 * 7.5, a0 + t, .025)); });
    for (let q = 0; q < 4; q++) TB.tone(1046, .05, a0 + LEAD - (4 - q) * e8 * 2, .14); // 시작 전 딱딱딱딱
    N.forEach(n => TB.tone(n.f, e8 * 1.6, a0 + n.t, .07)); } // 노래 멜로디 (작게 깔리고, 맞히면 피아노로 크게)
  const now = () => (performance.now() - t0 - shift) / 1000 - lat;
  const burst = (l, col, big) => { const cx = (l + .5) * lw; rings.push({ x: cx, t: performance.now(), c: col, big }); if (TB.calm) return; for (let i = 0; i < (big ? 14 : 8); i++) { const an = Math.random() * Math.PI * 2, v = 120 + Math.random() * (big ? 260 : 160); parts.push({ x: cx, y: hy, vx: Math.cos(an) * v, vy: Math.sin(an) * v - 120, c: col, life: 1 }); } };
  let lastF = performance.now();
  c.every(() => { const T = now(), nw = performance.now(), dt = Math.min(.05, (nw - lastF) / 1000); lastF = nw;
    // 박자마다 배경이 살짝 숨 쉬어요
    const beatPh = T > 0 ? ((T - LEAD) / (e8 * 2)) % 1 : 1, pulse = T > LEAD - .1 && T < END + 1 ? Math.max(0, 1 - beatPh * 4) : 0;
    x.fillStyle = '#100d1c'; x.fillRect(0, 0, W, H);
    for (let l = 0; l < LN; l++) { x.fillStyle = l % 2 ? '#191428' : '#1d1730'; x.fillRect(l * lw + 2, 0, lw - 4, H); if (fl[l] > 0) { const g = x.createLinearGradient(0, hy, 0, 0); g.addColorStop(0, LC[l] + '88'); g.addColorStop(1, LC[l] + '00'); x.fillStyle = g; x.fillRect(l * lw + 2, 0, lw - 4, hy); fl[l] -= dt * 4; } }
    x.fillStyle = `rgba(255,210,63,${.75 + pulse * .25})`; x.fillRect(0, hy - 3 - pulse * 2, W, 6 + pulse * 4);
    for (let l = 0; l < LN; l++) { x.strokeStyle = LC[l]; x.lineWidth = 3; x.beginPath(); x.arc((l + .5) * lw, hy, Math.min(lw * .32, 28) + pulse * 3, 0, 7); x.stroke(); }
    for (const n of N) { if (!n.h && !n.x && T - n.t > .12) { n.x = 1; combo = 0; ms++; jt = { t: nw, l: n.l, k: 0 }; } if (n.h) continue; const y = hy - (n.t - T) * sp; if (y < -30 || y > H + 30) continue;
      const cx = (n.l + .5) * lw, w = lw * .78; x.fillStyle = n.x ? '#444' : LC[n.l]; x.beginPath(); if (x.roundRect) x.roundRect(cx - w / 2, y - 13, w, 26, 12); else x.rect(cx - w / 2, y - 13, w, 26); x.fill(); if (!n.x) { x.fillStyle = '#ffffff66'; x.fillRect(cx - w / 2 + 8, y - 9, w - 16, 4); } }
    rings = rings.filter(r => { const a = 1 - (nw - r.t) / 380; if (a <= 0) return false; x.strokeStyle = r.c; x.globalAlpha = a; x.lineWidth = 5 * a + 1; x.beginPath(); x.arc(r.x, hy, (r.big ? 26 : 18) + (1 - a) * (r.big ? 60 : 38), 0, 7); x.stroke(); x.globalAlpha = 1; return true; });
    parts = parts.filter(p => { p.life -= dt * 1.8; if (p.life <= 0) return false; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 600 * dt; x.globalAlpha = p.life; x.fillStyle = p.c; x.fillRect(p.x - 3, p.y - 3, 6, 6); x.globalAlpha = 1; return true; });
    if (combo >= 4) { x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = combo >= 20 ? '#ffd23f' : '#ffffffcc'; x.font = `400 ${Math.min(64, 30 + combo)}px "Black Han Sans",sans-serif`; x.globalAlpha = .9; x.fillText(combo + ' COMBO', W / 2, H * .3); x.globalAlpha = 1; }
    if (jt && nw - jt.t < 480) { const a = 1 - (nw - jt.t) / 480; x.globalAlpha = a; x.fillStyle = jt.k === 2 ? '#ffd23f' : jt.k === 1 ? '#2fd18b' : '#ff5a5f'; x.font = `400 ${(jt.k === 2 ? 34 : 26) * (1 + (1 - a) * .25)}px "Black Han Sans",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(jt.k === 2 ? '퍼펙트!' : jt.k === 1 ? '굿!' : '미스', (jt.l + .5) * lw, hy - 48 - (1 - a) * 24); x.globalAlpha = 1; }
    if (T < LEAD - .2) { x.fillStyle = '#ffffffdd'; x.font = '800 16px "Gothic A1",sans-serif'; x.textAlign = 'center'; x.fillText('음표가 노란 선에 닿을 때 그 줄을 탭!', W / 2, hy - 110); const n = Math.ceil((LEAD - T) / (e8 * 2)); if (n <= 4 && T > 0) { x.font = `400 ${Math.min(W, H) * .2}px "Black Han Sans",sans-serif`; x.fillStyle = '#ffd23f'; x.fillText(n, W / 2, H * .45); } }
    x.textAlign = 'left'; x.fillStyle = '#ffffffaa'; x.font = '800 13px "Gothic A1",sans-serif'; x.fillText(`퍼펙트 ${pf} · 굿 ${gd} · 미스 ${ms}`, 10, 22);
  }, 16);
  const pz = setInterval(() => { if (c.paused()) { if (!pausedAt) pausedAt = performance.now(); } else if (pausedAt) { shift += performance.now() - pausedAt; pausedAt = 0; } }, 50); c.onStop(() => clearInterval(pz));
  const hit = l => { if (c.paused()) return; const T = now(); let bst = null, bd = 9; fl[l] = 1; for (const n of N) { if (n.h || n.x || n.l !== l) continue; const d = Math.abs(n.t - T); if (d < bd) { bd = d; bst = n; } }
    if (bst && bd < .10) { /* 판정 범위를 좁혔어요 (12/11): 굿 ±0.10초, 퍼펙트 ±0.04초 */ bst.h = 1; combo++; best = Math.max(best, combo); const per = bd < .04; if (per) pf++; else gd++; if (TB.sound) TB.piano(bst.f, .32); const p = (per ? 3 : 1) + (combo >= 20 ? 3 : combo >= 10 ? 2 : combo >= 4 ? 1 : 0); s += p; c.score(s); jt = { t: performance.now(), l, k: per ? 2 : 1 }; burst(l, per ? '#ffd23f' : LC[l], per); if (combo % 10 === 0) navigator.vibrate && navigator.vibrate(30); }
    else { combo = 0; jt = { t: performance.now(), l, k: 0 }; } };
  cv.onpointerdown = e => { const r = cv.getBoundingClientRect(); hit(Math.max(0, Math.min(3, Math.floor((e.clientX - r.left) / lw)))); };
  document.onkeydown = e => { const i = ['d', 'f', 'j', 'k'].indexOf(e.key.toLowerCase()); if (i >= 0) hit(i); };
  c.time(30, () => c.done(s, `${s}점 (퍼펙트 ${pf} · 최고 ${best}콤보)`));
} },
{ id: 'lemon', n: '과일 베기', u: '점', cat: '조작', icon: 'star', kind: 'speed', est: 3, dur: 25, d: '튀어오르는 과일을 **손가락으로 쓱 그어서 베기!** **연속으로 베면 콤보**, 3콤보부터 **보너스 점수**! **폭탄을 베면 -3점**. 점점 많이 올라와요', run(c) {
  const { cv, x, W, H } = c.canvas('<div class="msg" id="m">과일을 쓱 그어 보세요</div>'); cv.style.touchAction = 'none';
  const FR = [['#ff4b3e', '#ffd0c8'], ['#ffcc00', '#fff6c2'], ['#2fd18b', '#dcffe9'], ['#b36bff', '#eedfff'], ['#ff7a1a', '#ffe2c8']], G = H * 1.25;
  /* 🍎 12/11 그림 고도화(과일 베기): 나무 도마 위 과일 시장. 사과·레몬·수박·자두·오렌지를 모양과 단면으로 구별하고, 폭탄은 심지가 타는 만화 폭탄.
     자른 자리에는 과즙 자국이 잠깐 남아요. 판정(반지름 f.r)·점수는 그대로예요 */
  const lay = (w, h, fn) => { const o = document.createElement('canvas'), d = devicePixelRatio || 1; o.width = w * d; o.height = h * d; const g = o.getContext('2d'); g.scale(d, d); fn(g); return o; };
  const BOARD = lay(W, H, g => { const pw = Math.max(70, W / 5); for (let i = 0; i * pw < W + pw; i++) { const gr = g.createLinearGradient(i * pw, 0, i * pw + pw, 0); const b = [['#8a5a34', '#7a4c2a'], ['#94623a', '#83552f'], ['#7f5230', '#6f4527']][i % 3]; gr.addColorStop(0, b[0]); gr.addColorStop(1, b[1]); g.fillStyle = gr; g.fillRect(i * pw, 0, pw, H);
      g.strokeStyle = '#00000022'; g.lineWidth = 1; for (let k = 0; k < 7; k++) { const xx = i * pw + 8 + k * pw / 7; g.beginPath(); g.moveTo(xx, 0); for (let yy = 0; yy <= H; yy += 30) g.lineTo(xx + Math.sin(yy / 50 + k + i) * 3, yy); g.stroke(); } g.fillStyle = '#00000040'; g.fillRect(i * pw + pw - 2, 0, 2, H); }
    const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .3, W / 2, H / 2, Math.max(W, H) * .75); v.addColorStop(0, '#0000'); v.addColorStop(1, '#0008'); g.fillStyle = v; g.fillRect(0, 0, W, H); });
  const SKIN = [['#e8382e', '#9e1a16'], ['#ffd52e', '#d9a40a'], ['#2f9e4a', '#1d6a30'], ['#8a3fc4', '#55207f'], ['#ff8a1a', '#d4600a']], FLESH = ['#fff3d6', '#fff6a8', '#ff4f5e', '#ffd86b', '#ffb347'];
  let splats = [];
  const fruit = (k, r) => { const [c1, c2] = SKIN[k], g = x.createRadialGradient(-r * .35, -r * .4, r * .1, 0, 0, r * 1.05); g.addColorStop(0, c1); g.addColorStop(1, c2); x.fillStyle = g; x.beginPath();
    if (k === 1) x.ellipse(0, 0, r * 1.15, r * .85, 0, 0, 7); else if (k === 0) { x.moveTo(0, -r * .7); x.bezierCurveTo(r * 1.2, -r * 1.2, r * 1.3, r * .6, 0, r); x.bezierCurveTo(-r * 1.3, r * .6, -r * 1.2, -r * 1.2, 0, -r * .7); } else x.arc(0, 0, r, 0, 7); x.fill();
    if (k === 2) { x.strokeStyle = '#174f25'; x.lineWidth = r * .12; for (let j = -2; j <= 2; j++) { x.beginPath(); x.ellipse(0, 0, Math.abs(j) * r * .3 + r * .05, r, 0, 0, 7); x.stroke(); } }
    if (k === 1) { x.fillStyle = c2; x.beginPath(); x.ellipse(r * 1.1, 0, r * .16, r * .12, 0, 0, 7); x.ellipse(-r * 1.1, 0, r * .16, r * .12, 0, 0, 7); x.fill(); }
    if (k === 4) { x.fillStyle = '#00000022'; for (let j = 0; j < 9; j++) { const a = j * 2.3; x.beginPath(); x.arc(Math.cos(a) * r * .55, Math.sin(a) * r * .55, r * .05, 0, 7); x.fill(); } }
    if (k === 3) { x.strokeStyle = '#ffffff33'; x.lineWidth = r * .08; x.beginPath(); x.arc(r * .1, 0, r * .8, -1.2, 1.2); x.stroke(); }
    x.fillStyle = '#ffffff66'; x.beginPath(); x.ellipse(-r * .38, -r * .42, r * .26, r * .16, -.6, 0, 7); x.fill();
    if (k === 0 || k === 4 || k === 3) { x.strokeStyle = '#5a3a1a'; x.lineWidth = Math.max(2, r * .1); x.lineCap = 'round'; x.beginPath(); x.moveTo(0, -r * .75); x.lineTo(r * .08, -r * 1.12); x.stroke(); x.lineCap = 'butt'; x.fillStyle = '#3fae4a'; x.beginPath(); x.ellipse(r * .32, -r * 1.05, r * .3, r * .13, -.5, 0, 7); x.fill(); } };
  /* 조각: 실제로 그은 선(방향·위치) 그대로 잘라요. 선이 가운데를 지나면 반반, 가장자리를 지나면 큰 조각·작은 조각.
     절단면은 과일마다 다르고(씨·과육 결·껍질 두께), 씨 위치와 과즙 방울은 자를 때마다 달라요 */
  const piece = q => { const r = q.r, th = q.th, nx = Math.cos(th), ny = Math.sin(th), ux = -ny, uy = nx, L = r * 3, dc = q.dc, sg = q.sg;
    x.save(); x.beginPath(); x.moveTo(nx * dc + ux * L, ny * dc + uy * L); x.lineTo(nx * dc - ux * L, ny * dc - uy * L); x.lineTo(nx * (dc + sg * L) - ux * L, ny * (dc + sg * L) - uy * L); x.lineTo(nx * (dc + sg * L) + ux * L, ny * (dc + sg * L) + uy * L); x.closePath(); x.clip();
    x.save(); x.rotate(q.w); fruit(q.k, r); x.restore();
    // 절단면: 자른 선을 따라 길쭉한 단면 (조각 쪽으로 살짝 기울어 보여요)
    const hl = Math.sqrt(Math.max(0, r * r - dc * dc)) * (q.k === 1 ? 1.08 : 1), th2 = r * q.fz, cx = nx * (dc + sg * th2 * .55), cy = ny * (dc + sg * th2 * .55);
    x.translate(cx, cy); x.rotate(th + Math.PI / 2); const rind = [.1, .12, .2, .08, .14][q.k];
    x.fillStyle = q.k === 2 ? '#e9ffe9' : q.k === 1 ? '#fff7c2' : SKIN[q.k][0]; x.beginPath(); x.ellipse(0, 0, hl, th2, 0, 0, 7); x.fill();
    const fg = x.createRadialGradient(0, 0, 1, 0, 0, hl); fg.addColorStop(0, FLESH[q.k]); fg.addColorStop(1, q.k === 2 ? '#ff2f45' : q.k === 0 ? '#ffe7b8' : FLESH[q.k]); x.fillStyle = fg; x.beginPath(); x.ellipse(0, 0, hl * (1 - rind), th2 * (1 - rind * 1.6), 0, 0, 7); x.fill();
    if (q.k === 1 || q.k === 4) { x.strokeStyle = '#ffffffb0'; x.lineWidth = 1.1; for (let j = 0; j < q.seg; j++) { const a = j / q.seg * Math.PI * 2 + q.so; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a) * hl * .86, Math.sin(a) * th2 * .7); x.stroke(); } }
    if (q.k === 0) { x.strokeStyle = '#e8c890'; x.lineWidth = 1; x.beginPath(); x.ellipse(0, 0, hl * .35, th2 * .45, 0, 0, 7); x.stroke(); }
    if (q.k === 3) { x.fillStyle = '#9a4a24'; x.beginPath(); x.ellipse(q.seeds[0][0] * hl * .3, 0, hl * .2, th2 * .45, 0, 0, 7); x.fill(); }
    if (q.k === 0 || q.k === 2) { x.fillStyle = '#2a1a10'; q.seeds.forEach(([a, b]) => { if (Math.abs(a) < .9) { x.beginPath(); x.ellipse(a * hl * (q.k === 0 ? .3 : .75), b * th2 * .5, Math.max(1.2, r * .05), Math.max(.8, r * .028), 0, 0, 7); x.fill(); } }); }
    x.fillStyle = '#ffffff44'; x.beginPath(); x.ellipse(-hl * .3, -th2 * .25, hl * .25, th2 * .18, 0, 0, 7); x.fill();
    x.restore(); };
  const bombD = (r, tt) => { x.fillStyle = '#8a8f9e'; x.fillRect(-r * .28, -r * 1.12, r * .56, r * .3); const g = x.createRadialGradient(-r * .35, -r * .35, r * .1, 0, 0, r); g.addColorStop(0, '#5a5f70'); g.addColorStop(1, '#14151c'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill();
    x.strokeStyle = '#ff5a5f'; x.lineWidth = r * .14; x.beginPath(); x.arc(0, 0, r * .62, 0, 7); x.stroke(); x.fillStyle = '#ff5a5f'; x.font = `900 ${r * .9}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('!', 0, r * .05); x.textBaseline = 'alphabetic';
    x.strokeStyle = '#c9a46b'; x.lineWidth = r * .1; x.beginPath(); x.moveTo(0, -r * 1.1); x.quadraticCurveTo(r * .5, -r * 1.6, r * .7, -r * 1.35); x.stroke(); const sp = .6 + .4 * Math.sin(tt * 40); x.fillStyle = '#ffb020'; x.beginPath(); x.arc(r * .72, -r * 1.36, r * .2 * sp + r * .08, 0, 7); x.fill(); x.fillStyle = '#fff3c4'; x.beginPath(); x.arc(r * .72, -r * 1.36, r * .08, 0, 7); x.fill(); };
  let F = [], P = [], trail = [], s = 0, t = 0, acc = 0, last = performance.now(), down = 0, lp = null, ok = 0, boom = 0, flash = 0, combo = 0, lastCut = 0, best = 0, pops = [];
  const spawn = () => { const x0 = W * (.15 + .7 * c.r()), apex = H * (.12 + .3 * c.r()), vy = -Math.sqrt(2 * G * (H + 30 - apex)), bomb = c.r() < Math.min(.28, .08 + t * .008); F.push({ x: x0, y: H + 30, vx: (W / 2 - x0) * (.2 + c.r() * .5), vy, r: Math.min(W, H) * (.055 + c.r() * .02), k: bomb ? -1 : c.ri(FR.length), rot: 0 }); };
  const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const seg = (a, b, p) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)); return Math.hypot(a[0] + u * dx - p[0], a[1] + u * dy - p[1]); };
  cv.onpointerdown = e => { down = 1; lp = pos(e); trail = [[...lp, performance.now()]]; try { cv.setPointerCapture(e.pointerId); } catch (er) {} };
  cv.onpointermove = e => {
    if (!down || c.paused()) return; const p = pos(e); trail.push([...p, performance.now()]);
    for (const f of F) { if (f.cut || seg(lp, p, [f.x, f.y]) > f.r) continue; f.cut = 1; if (f.k < 0) { s -= 3; boom++; flash = 12; combo = 0; splats.push({ x: f.x, y: f.y, c: '#2a2a33', l: 1.4, b: [...Array(8)].map(() => [(Math.random() - .5) * f.r * 3, (Math.random() - .5) * f.r * 3, f.r * (.3 + Math.random() * .4)]) }); c.$('#m').textContent = '펑! -3점 (콤보 끊김)'; } else { const nw2 = performance.now(); combo = nw2 - lastCut < 700 ? combo + 1 : 1; lastCut = nw2; best = Math.max(best, combo); const bonus = combo >= 3 ? Math.min(3, combo - 2) : 0; s += 1 + bonus; ok++; if (ok % 10 === 0) pops.push({ x: W / 2, y: H * .45, t: `🎉 ${ok}개 돌파!`, life: 1.1 }); if (combo >= 2) { c.$('#m').textContent = `${combo}콤보!` + (bonus ? ` 보너스 +${bonus}` : ''); pops.push({ x: f.x, y: f.y, t: `${combo}콤보${bonus ? ' +' + (1 + bonus) : ''}`, life: .9 }); TB.tone(600 + combo * 70, .07, 0, .14); } const ang = Math.atan2(p[1] - lp[1], p[0] - lp[0]) + Math.PI / 2; splats.push({ x: f.x, y: f.y, c: FLESH[f.k], l: 1.6, b: [...Array(6)].map(() => [(Math.random() - .5) * f.r * 2, (Math.random() - .5) * f.r * 2, f.r * (.15 + Math.random() * .3)]) }); if (splats.length > 14) splats.shift(); const dc = Math.max(-f.r * .72, Math.min(f.r * .72, (lp[0] - f.x) * Math.cos(ang) + (lp[1] - f.y) * Math.sin(ang))), w0 = Math.sin(f.rot) * .35, seeds = [...Array(5)].map(() => [Math.random() * 2 - 1, Math.random() * 2 - 1]), seg = 6 + Math.floor(Math.random() * 4), so = Math.random() * 6, fz = .16 + Math.random() * .14;
      for (const sg of [-1, 1]) { const big = sg * dc < 0 ? 1 : .7; P.push({ x: f.x, y: f.y, vx: f.vx + Math.cos(ang) * sg * 120 * (2 - big), vy: f.vy * .3 + Math.sin(ang) * sg * 120 * (2 - big) - 80, r: f.r, k: f.k, th: ang, dc, sg, w: w0, a: 0, sp: (Math.random() - .5) * 4 * (2 - big), seeds, seg, so, fz, life: 1.2 }); } } c.score(s, s + '점'); }
    lp = p;
  };
  cv.onpointerup = cv.onpointercancel = () => { down = 0; };
  c.every(() => {
    const nw = performance.now(), dt = Math.min(.05, (nw - last) / 1000); last = nw; if (c.paused()) return; t += dt; acc += dt;
    if (acc > Math.max(.32, 1.05 - t * .03)) { acc = 0; spawn(); if (t > 8 && c.r() < .4) spawn(); if (t > 16 && c.r() < .4) spawn(); }
    x.drawImage(BOARD, 0, 0, W, H); splats = splats.filter(q => (q.l -= dt) > 0); splats.forEach(q => { x.globalAlpha = Math.min(.55, q.l * .5); x.fillStyle = q.c; q.b.forEach(([bx, by, br]) => { x.beginPath(); x.arc(q.x + bx, q.y + by, br, 0, 7); x.fill(); }); x.globalAlpha = 1; });
    if (flash > 0) { x.fillStyle = `rgba(40,30,30,${flash / 24})`; x.fillRect(0, 0, W, H); } flash = Math.max(0, flash - 1);
    for (const f of F) { f.vy += G * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += dt * 2; if (f.cut) continue;
      x.save(); x.translate(f.x, f.y); x.fillStyle = '#0003'; x.beginPath(); x.ellipse(f.r * .15, f.r * 1.05, f.r * .8, f.r * .18, 0, 0, 7); x.fill(); if (f.k < 0) bombD(f.r, t); else { x.rotate(Math.sin(f.rot) * .35); fruit(f.k, f.r); } x.restore(); }
    F = F.filter(f => !f.cut && f.y < H + 80 || (f.cut && false));
    for (const p of P) { p.vy += G * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; p.a += p.sp * dt; x.save(); x.translate(p.x, p.y); x.rotate(p.a); piece(p); x.restore(); }
    P = P.filter(p => p.life > 0);
    if (combo >= 2) { x.fillStyle = '#16141dcc'; x.beginPath(); if (x.roundRect) x.roundRect(W - 118, 10, 108, 40, 20); else x.rect(W - 118, 10, 108, 40); x.fill(); x.fillStyle = '#ffd23f'; x.font = '400 24px "Black Han Sans",sans-serif'; x.textAlign = 'center'; x.fillText(`🔥 ${combo}콤보`, W - 64, 39); }
    x.fillStyle = '#ffffffcc'; x.font = '800 15px "Gothic A1",sans-serif'; x.textAlign = 'left'; x.fillText(`🍉 ${ok}개 · 최고 ${best}콤보`, 12, 26);
    pops = pops.filter(p => (p.life -= dt) > 0); pops.forEach(p => { p.y -= 60 * dt; x.globalAlpha = Math.min(1, p.life * 2); x.fillStyle = '#ffd23f'; x.font = '400 28px "Black Han Sans",sans-serif'; x.textAlign = 'center'; x.fillText(p.t, p.x, p.y); x.globalAlpha = 1; });
    if (combo && performance.now() - lastCut > 700) combo = 0;
    trail = trail.filter(p => nw - p[2] < 180); if (trail.length > 1) { x.lineCap = 'round'; for (let i = 1; i < trail.length; i++) { const k2 = i / trail.length; x.strokeStyle = `rgba(220,245,255,${.25 + k2 * .7})`; x.lineWidth = 2 + k2 * 7; x.beginPath(); x.moveTo(trail[i - 1][0], trail[i - 1][1]); x.lineTo(trail[i][0], trail[i][1]); x.stroke(); } x.lineCap = 'butt'; } // 칼날 자국: 뒤로 갈수록 가늘고 흐려져요
  }, 16);
  c.time(25, () => c.done(s, `${s}점 (과일 ${ok}·최고 ${best}콤보)`));
} },
{ id: 'react', n: '순간포착', cat: '순발력', icon: 'clock', kind: 'speed', est: 3, dur: 25, d: '색이 계속 바뀌어요. **초록색일 때만 탭!** 다른 색에서 누르면 **-1점**. 점점 빨라져요', run(c) {
  const C = [['초록', '#2fd18b'], ['노랑', '#ffcc00'], ['빨강', '#ff4b3e'], ['파랑', '#3d8bff']]; let s = 0, cur = 1, got = 0, k = 0, hit = 0, miss = 0, st = 0, shown = 0;
  TB.shell(c, `판이 <b style="color:#2fd18b">초록색</b>일 때만 한 번 탭! · 다른 색에서 누르면 -1 · 5연속마다 +1`,
    `<style>/* 🚦 12/11 그림 고도화(순간포착): 반응 훈련 신호 장치. 색마다 모양이 달라요(초록 = 동그라미+체크, 노랑 = 세모, 빨강 = 엑스, 파랑 = 마름모), 초록이 아닐 땐 빗금 무늬 */
      #p{background:linear-gradient(#2a2f3d,#171a22)!important;border:0!important;box-shadow:inset 0 0 0 3px #ffffff14,0 10px 20px #0007;overflow:hidden}
      #p .rl{position:absolute;inset:7%;border-radius:20px;background:var(--rc);box-shadow:inset 0 -14px 26px #0005,inset 0 10px 22px #ffffff44,0 0 40px var(--rc);transition:background .08s}
      #p[data-c="1"] .rl,#p[data-c="2"] .rl,#p[data-c="3"] .rl{background-image:repeating-linear-gradient(135deg,#0000 0 14px,#00000022 14px 22px);background-color:var(--rc);box-shadow:inset 0 -14px 26px #0005,0 0 18px var(--rc)}
      #p .rs{position:absolute;top:50%;left:50%;width:min(30vw,120px);height:min(30vw,120px);transform:translate(-50%,-78%);pointer-events:none;opacity:.9}
      #pl{position:relative;margin-top:min(34vw,140px)}
    </style><div class="pad" id="p" style="width:100%;flex:1;min-height:44vh;border-radius:24px;display:grid;place-items:center;position:relative;touch-action:manipulation"><i class="rl"></i><svg class="rs" id="rs" viewBox="0 0 100 100" aria-hidden="true"></svg><div id="pl" style="font:400 clamp(36px,11vw,64px) 'Black Han Sans';color:#fff;text-shadow:0 3px 0 #0005;pointer-events:none"></div><span class="gs-badge" id="stb" hidden></span></div>
     <div class="gs-sub" id="m">점수 0</div>`);
  const p = c.$('#p'), pl = c.$('#pl');
  const stb = () => { const b = c.$('#stb'); b.hidden = st < 2; b.textContent = `🔥 ${st}연속`; };
  const step = () => { if (c.over()) return; if (c.paused()) { c.after(step, 150); return; }
    if (cur === 0 && !got && shown) { st = 0; stb(); c.fb('초록을 놓쳤어요', ''); }
    k++; let nx = c.r() < .36 ? 0 : 1 + c.ri(3); if (nx === cur) nx = (nx + 1 + c.ri(3)) % 4; cur = nx; got = 0; shown = 1; p.style.setProperty('--rc', C[cur][1]); p.dataset.c = cur; pl.textContent = cur === 0 ? '지금!' : C[cur][0]; c.$('#rs').innerHTML = ['<circle cx="50" cy="50" r="40" fill="#fff"/><path d="M30 52l13 13 28-30" stroke="#1f9e63" stroke-width="11" fill="none" stroke-linecap="round" stroke-linejoin="round"/>', '<path d="M50 10L92 86H8z" fill="#fff" stroke="#0003" stroke-width="3" stroke-linejoin="round"/>', '<path d="M22 22L78 78M78 22L22 78" stroke="#fff" stroke-width="16" stroke-linecap="round"/>', '<path d="M50 8L92 50 50 92 8 50z" fill="#fff"/>'][cur];
    c.after(step, Math.max(340, [1350, 1200, 1050][c.lv - 1] * Math.pow(.965, k))); };
  p.onpointerdown = e => { e.preventDefault(); if (c.paused()) return; const r = p.getBoundingClientRect();
    if (cur === 0 && !got) { got = 1; s++; hit++; st++; let t = '+1'; if (st % 5 === 0) { s++; t = '+2'; c.fb(`🔥 ${st}연속! 보너스 +1`, 'gold'); } else c.fb('좋아요!', 'good'); c.float(p, e.clientX - r.left - 14, e.clientY - r.top - 20, t, '#fff'); TB.tone(880, .06); }
    else { s--; miss++; st = 0; c.float(p, e.clientX - r.left - 14, e.clientY - r.top - 20, '-1', '#16141d'); c.fb(cur === 0 ? '한 번만 눌러요!' : C[cur][0] + '은 안 돼요! -1', 'bad'); p.classList.remove('shake'); void p.offsetWidth; p.classList.add('shake'); navigator.vibrate && navigator.vibrate(60); }
    stb(); c.score(s, s + '점'); c.$('#m').textContent = `점수 ${s} · 성공 ${hit} · 실수 ${miss}`; };
  step(); c.time(25, () => c.done(s, `${s}점 (성공 ${hit}·실수 ${miss})`));
} },
{ id: 'tower', n: '탑 쌓기', cat: '조작', icon: 'grid', kind: 'tense', est: 4, dur: 60, u: '층', d: '움직이는 블록을 **타이밍 맞춰 탭!** 아래 블록 밖으로 **삐져나온 부분은 잘려 나가서** 블록이 점점 작아져요. **완전히 빗나가면 와르르!** 딱 맞추면(**퍼펙트**) **+2점 보너스**에 블록이 조금 다시 커지고, **퍼펙트 3연속부터는 더 많이** 커져요. **높이 쌓은 층수**가 기록!', run(c) {
  const { cv, x, W, H } = c.canvas('<div class="msg" id="m">화면을 탭하면 블록이 떨어져요</div>'); const bh = Math.max(20, Math.min(30, H / 18)), bw0 = W * [.5, .44, .38][c.lv - 1];
  let pst = 0, st = [{ x: (W - bw0) / 2, w: bw0 }], mv = { x: 0, d: 1, w: bw0 }, sp = [2.4, 3, 3.6][c.lv - 1], over = 0, s = 0, perf = 0, chips = [], fall = null, camY = 0, flash = 0;
  /* 🏗️ 12/11 그림 고도화: 해 질 녘 공사 현장. 크레인이 층(창문 달린 건물 한 층)을 매달고 좌우로 움직여요.
     판정·좌표(블록 x·w·높이 bh)는 그대로, 그림만 바꿨어요. 빛은 왼쪽 위에서 와요 */
  const MAT = [['#e8734a', '#b9502e', '#ffd9a8'], ['#3fb8c9', '#23808f', '#e6fbff'], ['#f2c14e', '#c4912a', '#fff3c9'], ['#8f7ae6', '#6450b8', '#f0e9ff'], ['#5fcf8a', '#37975c', '#eaffef'], ['#e85a7a', '#a93653', '#ffe0e8']];
  const lay = (w, h, fn) => { const o = document.createElement('canvas'), d = devicePixelRatio || 1; o.width = w * d; o.height = h * d; const g = o.getContext('2d'); g.scale(d, d); fn(g); return o; };
  const SKY = lay(W, H, g => { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#1f2350'); gr.addColorStop(.55, '#6b4a7a'); gr.addColorStop(1, '#f19a6b'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const sun = g.createRadialGradient(W * .78, H * .86, 4, W * .78, H * .86, W * .5); sun.addColorStop(0, '#ffd59acc'); sun.addColorStop(.25, '#ffb07a55'); sun.addColorStop(1, '#ffb07a00'); g.fillStyle = sun; g.fillRect(0, 0, W, H); });
  const city = (far) => lay(W, H * .5, g => { let xx = -10; const hh = H * .5; let k = far ? 3 : 7;
    while (xx < W + 10) { const bw = (far ? 26 : 34) + ((k * 37) % 30), bhh = hh * ((far ? .35 : .22) + ((k * 53) % 40) / 100); g.fillStyle = far ? '#3d3a68' : '#2a2446'; g.fillRect(xx, hh - bhh, bw, bhh);
      if (!far) { g.fillStyle = '#ffd98a'; for (let yy = hh - bhh + 8; yy < hh - 6; yy += 11) for (let wx = xx + 5; wx < xx + bw - 6; wx += 9) if (((wx * 7 + yy * 3 + k) % 5) === 0) g.fillRect(wx, yy, 4, 5); }
      xx += bw + (far ? 2 : 6); k++; } });
  const FAR = city(1), NEAR = city(0);
  const floor = (bx, y, w, i, glow) => { const m = MAT[(i - 1 + 600) % MAT.length], h = bh - 2; if (w < 1) return;
    const gr = x.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, m[0]); gr.addColorStop(1, m[1]); x.fillStyle = gr; x.fillRect(bx, y, w, h);
    x.fillStyle = '#ffffff40'; x.fillRect(bx, y, w, 3); x.fillStyle = '#00000030'; x.fillRect(bx + w - 4, y, 4, h); x.fillStyle = '#0000003a'; x.fillRect(bx, y + h - 3, w, 3);
    if (w > 22 && h > 14) { const n = Math.max(1, Math.floor((w - 8) / 16)), gap = (w - 8) / n; for (let j = 0; j < n; j++) { const on = ((i * 13 + j * 7) % 3) !== 0; x.fillStyle = on ? m[2] : '#00000055'; x.fillRect(bx + 4 + j * gap + gap * .22, y + 6, gap * .56, h - 12); } }
    if (glow) { x.save(); x.shadowColor = '#ffd23f'; x.shadowBlur = 18 * glow; x.strokeStyle = `rgba(255,224,120,${glow})`; x.lineWidth = 3; x.strokeRect(bx - 1, y - 1, w + 2, h + 2); x.restore(); } };
  const draw = () => {
    const want = Math.max(0, (st.length + 4) * bh - H * .7); camY += (want - camY) * .12;
    x.drawImage(SKY, 0, 0, W, H); x.drawImage(FAR, 0, H * .5 + camY * .12, W, H * .5); x.drawImage(NEAR, 0, H * .5 + 20 + camY * .3, W, H * .5);
    const gy = H - bh + camY; // 땅: 공사장 바닥 + 노랑·검정 안전 띠
    if (gy < H + 10) { x.fillStyle = '#3a3140'; x.fillRect(0, gy + bh - 2, W, H); x.fillStyle = '#2b2430'; x.fillRect(0, gy + bh + 6, W, H);
      for (let k = -1; k < W / 16 + 1; k++) { x.fillStyle = k % 2 ? '#ffd23f' : '#1b1b22'; x.beginPath(); x.moveTo(k * 16, gy + bh - 2); x.lineTo(k * 16 + 16, gy + bh - 2); x.lineTo(k * 16 + 10, gy + bh + 6); x.lineTo(k * 16 - 6, gy + bh + 6); x.fill(); } }
    st.forEach((b, i) => { const y = H - (i + 1) * bh + camY; if (y > H + bh || y < -bh * 2) return;
      if (i === 0) { const gr = x.createLinearGradient(0, y, 0, y + bh); gr.addColorStop(0, '#a9a3b8'); gr.addColorStop(1, '#6d6780'); x.fillStyle = gr; x.fillRect(b.x, y, b.w, bh - 2); x.fillStyle = '#ffffff55'; x.fillRect(b.x, y, b.w, 3); x.fillStyle = '#00000033'; for (let k = b.x + 10; k < b.x + b.w - 4; k += 22) x.fillRect(k, y + 6, 2, bh - 12); return; }
      floor(b.x, y, b.w, i, i === st.length - 1 && flash > 0 ? flash / 14 : 0); });
    chips = chips.filter(p => p.y < H + 60); chips.forEach(p => { p.v += .5; p.y += p.v; p.a += p.r; x.save(); x.translate(p.x + p.w / 2, p.y + bh / 2); x.rotate(p.a); x.globalAlpha = .9; floor(-p.w / 2, -bh / 2, p.w, p.i || 1, 0); x.restore(); });
    if (fall) { fall.v += .6; fall.y += fall.v; fall.a += fall.r; x.save(); x.translate(fall.x + fall.w / 2, fall.y + bh / 2); x.rotate(fall.a); floor(-fall.w / 2, -bh / 2, fall.w, fall.i || 1, 0); x.restore(); }
    for (let f = 5; f < st.length + 6; f += 5) { const yy = H - f * bh + camY; if (yy < 40 || yy > H) continue; // 5층마다 높이 표시 깃발
      x.fillStyle = '#ffffff30'; x.fillRect(W - 40, yy - 1, 34, 2); x.fillStyle = '#ff6a4a'; x.beginPath(); x.moveTo(W - 8, yy - 18); x.lineTo(W - 8, yy); x.lineTo(W - 10, yy); x.lineTo(W - 10, yy - 18); x.fill();
      x.beginPath(); x.moveTo(W - 10, yy - 18); x.lineTo(W - 34, yy - 13); x.lineTo(W - 10, yy - 8); x.fill(); x.fillStyle = '#fff'; x.font = '800 10px "Gothic A1",sans-serif'; x.textAlign = 'center'; x.fillText(f + '층', W - 23, yy - 10.5); }
    if (!over && !TB.calm) { const tp = st[st.length - 1], yb = H - st.length * bh + camY; x.fillStyle = '#ffe9a812'; x.fillRect(tp.x, yb - bh * 2.4, tp.w, bh * 2.4); x.strokeStyle = '#ffd23f66'; x.setLineDash([4, 4]); x.beginPath(); x.moveTo(tp.x, yb); x.lineTo(tp.x, yb - bh * 2.4); x.moveTo(tp.x + tp.w, yb); x.lineTo(tp.x + tp.w, yb - bh * 2.4); x.stroke(); x.setLineDash([]); }
    // 크레인: 위쪽 철골 팔 + 움직이는 도르래 + 줄 + 갈고리
    const JY = 44; x.fillStyle = '#f2b51f'; x.fillRect(0, JY, W, 8); x.strokeStyle = '#b9850f'; x.lineWidth = 1.5; x.beginPath(); for (let k = 0; k < W; k += 14) { x.moveTo(k, JY); x.lineTo(k + 7, JY + 8); x.lineTo(k + 14, JY); } x.stroke(); x.fillStyle = '#00000033'; x.fillRect(0, JY + 8, W, 2);
    if (!over) { const y = H - (st.length + 1) * bh + camY - bh * 1.2, cx = mv.x + mv.w / 2; x.fillStyle = '#4a4458'; x.fillRect(cx - 12, JY + 6, 24, 10); x.fillStyle = '#1b1b22'; x.beginPath(); x.arc(cx - 6, JY + 16, 3, 0, 7); x.arc(cx + 6, JY + 16, 3, 0, 7); x.fill();
      x.strokeStyle = '#2b2734'; x.lineWidth = 2; x.beginPath(); x.moveTo(cx, JY + 16); x.lineTo(cx, y - 10); x.moveTo(cx, y - 10); x.lineTo(mv.x + 6, y); x.moveTo(cx, y - 10); x.lineTo(mv.x + mv.w - 6, y); x.stroke(); x.fillStyle = '#c9c3d6'; x.beginPath(); x.arc(cx, y - 11, 4, 0, 7); x.fill();
      floor(mv.x, y, mv.w, st.length, 0); }
    if (pst >= 2 && !over) { x.fillStyle = '#ffd23f'; x.font = '400 18px "Black Han Sans",sans-serif'; x.textAlign = 'right'; x.fillText(`✨ 퍼펙트 ${pst}연속`, W - 12, 32); }
    if (flash > 0) flash--;
    x.fillStyle = '#fff'; x.font = '400 22px "Black Han Sans",sans-serif'; x.textAlign = 'left'; x.shadowColor = '#0008'; x.shadowBlur = 4; x.fillText((st.length - 1) + '층', 12, 32); x.shadowBlur = 0;
  };
  const fin = lab => { over = 2; c.done(s, lab); };
  c.every(() => { if (fall && fall.y > H + 40) { fall = null; fin((st.length - 1) + '층 (와르르)' + (perf ? ` · 퍼펙트 ${perf}` : '')); } if (over === 2) return;
    if (!over && !c.paused()) { mv.x += mv.d * sp; if (mv.x < 0) { mv.x = 0; mv.d = 1; } if (mv.x + mv.w > W) { mv.x = W - mv.w; mv.d = -1; } } draw(); }, 16);
  cv.onpointerdown = () => {
    if (over || c.paused()) return; const t = st[st.length - 1], col = TB.COLS[st.length % 12];
    const l = Math.max(mv.x, t.x), r = Math.min(mv.x + mv.w, t.x + t.w), ov = r - l;
    if (ov <= 2) { over = 1; fall = { x: mv.x, y: H - (st.length + 1) * bh + camY - bh * 1.2, w: mv.w, v: 0, a: 0, r: (mv.x < t.x ? -1 : 1) * .06, c: col, i: st.length }; c.$('#m').textContent = '와르르! 완전히 빗나갔어요'; TB.tone(160, .3); return; }
    let nx = l, nw = ov;
    if (Math.abs(mv.x - t.x) < Math.max(3, t.w * .025)) { nx = t.x; /* 퍼펙트 판정 폭을 절반으로 좁혔어요 */ pst++; nw = Math.min(bw0, t.w + (pst >= 3 ? 12 : 6)); perf++; flash = 8; c.$('#m').textContent = pst >= 3 ? `✨ 퍼펙트 ${pst}연속! +2점 · 블록이 많이 커졌어요` : '✨ 퍼펙트! +2점 · 블록이 조금 커졌어요'; TB.tone(990 + pst * 60, .1); }
    else { const cutX = mv.x < t.x ? mv.x : r, cutW = mv.w - ov; chips.push({ x: cutX, y: H - (st.length + 1) * bh + camY, w: cutW, v: 0, a: 0, r: (mv.x < t.x ? -1 : 1) * .05, c: col, i: st.length }); pst = 0; c.$('#m').textContent = nw / bw0 < .3 ? `조심! 블록이 많이 작아졌어요 (${Math.round(nw / bw0 * 100)}%)` : `잘려 나감! 남은 폭 ${Math.round(nw / bw0 * 100)}%`; TB.tone(520, .06); }
    st.push({ x: nx, w: nw }); s = st.length - 1 + perf * 2; c.score(s, `${st.length - 1}층` + (perf ? ` +퍼펙트 ${perf * 2}` : '')); if (s % 10 === 0) { flash = 14; c.$('#m').textContent = `🎉 ${s}층 돌파!`; }
    sp = Math.min(9, sp + .2 + (st.length > 15 ? .1 : 0)); const fromL = c.ri(2); mv = { x: fromL ? 0 : W - nw, d: fromL ? 1 : -1, w: nw };
  };
  c.time(60, () => { if (!fall && over !== 2) fin((st.length - 1) + '층' + (perf ? ` · 퍼펙트 ${perf}` : '')); }); draw();
} },
{ id: 'lines', n: '줄 지우기', u: '점', cat: '두뇌', icon: 'grid', kind: 'brain', est: 4, dur: 90, d: '떨어지는 블록을 **◀ ▶로 옮기고**, **🔄 돌리기** 버튼(또는 판을 톡)으로 돌려요. **⬇ 내리기** 버튼은 바로 떨어뜨려요. 가로줄을 꽉 채우면 지워져요. **12초마다 속도가 올라가요**. 꼭대기까지 쌓이면 끝! **끝까지 살아남으면 생존 보너스 +200점**(판이 깨끗할수록 더)', run(c) {
  const CW = 10, CH = 20, B = Array(CW * CH).fill(0), SH = [[[0, 1], [1, 1], [2, 1], [3, 1]], [[0, 0], [1, 0], [0, 1], [1, 1]], [[1, 0], [0, 1], [1, 1], [2, 1]], [[0, 0], [0, 1], [1, 1], [2, 1]], [[2, 0], [0, 1], [1, 1], [2, 1]], [[1, 0], [2, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [1, 1], [2, 1]]], COL = ['#25c7e8', '#ffd23f', '#b36bff', '#3d8bff', '#ff7a1a', '#2fd18b', '#ff5a5f'];
  let clr = null, bag = [], cur = null, s = 0, lines = 0, t = 0, fallAcc = 0, last = performance.now(), dead = 0;
  c.ar.innerHTML = TB.goalHtml('lines') + '<div class="msg" id="m">지운 줄 0개 · 속도 1단계</div><canvas id="tc" style="flex:none;background:#0d0b16;border-radius:10px;display:block;cursor:pointer"></canvas><div class="row" style="gap:8px;justify-content:center;width:100%;max-width:420px;margin:0 auto"><button data-k="L" aria-label="왼쪽" style="flex:1;min-height:64px;font-size:30px">◀</button><button data-k="U" aria-label="돌리기" style="flex:1.3;min-height:64px;font:400 22px Black Han Sans,sans-serif;background:#b36bff;color:#fff">🔄 돌리기</button><button data-k="R" aria-label="오른쪽" style="flex:1;min-height:64px;font-size:30px">▶</button></div><button data-k="X" style="width:100%;max-width:420px;margin:0 auto;min-height:58px;font:400 24px Black Han Sans,sans-serif;background:#ff7a1a;color:#fff">⬇ 내리기 (바로 떨어뜨리기)</button>';
  const cv = c.$('#tc'), dpr = devicePixelRatio || 1; const cw = Math.floor(Math.min(innerWidth * .62, innerHeight * .27, 250) / 10) * 10, chh = cw * 2; cv.style.width = cw + 'px'; cv.style.height = chh + 'px'; cv.width = cw * dpr; cv.height = chh * dpr; const x = cv.getContext('2d'); x.scale(dpr, dpr); const cs = cw / CW;
  const next = () => { if (!bag.length) bag = c.shuf([0, 1, 2, 3, 4, 5, 6]); const k = bag.pop(); cur = { k, p: SH[k].map(q => [...q]), x: 3, y: 0 }; if (!ok(cur.p, cur.x, cur.y)) { dead = 1; c.done(s, `${s}점 (${lines}줄)`); } };
  const ok = (p, ox, oy) => p.every(([a, b]) => { const X = ox + a, Y = oy + b; return X >= 0 && X < CW && Y < CH && (Y < 0 || !B[Y * CW + X]); });
  const rot = () => { if (cur.k === 1) return; const r = cur.p.map(([a, b]) => [2 - b, a]); for (const dx of [0, -1, 1, -2, 2]) if (ok(r, cur.x + dx, cur.y)) { cur.p = r; cur.x += dx; return; } };
  const lock = () => { cur.p.forEach(([a, b]) => { const Y = cur.y + b; if (Y >= 0) B[Y * CW + cur.x + a] = cur.k + 1; }); let n = 0; for (let y = CH - 1; y >= 0; y--) { if (B.slice(y * CW, y * CW + CW).every(v => v)) { B.splice(y * CW, CW); B.unshift(...Array(CW).fill(0)); n++; y++; } } if (n) { clr = { n, t: performance.now() }; TB.tone(700 + n * 150, .12); navigator.vibrate && navigator.vibrate(40); lines += n; s += [0, 100, 300, 500, 800][n]; c.score(s, `${lines}줄 · ${s}점`); c.$('#m').textContent = `지운 줄 ${lines}개` + (n > 1 ? ` · ${n}줄 콤보!` : '') + ` · 속도 ${typeof lvl === 'number' ? lvl : 1}단계`; } s += 2; c.score(s, s + '점'); next(); };
  const down = () => { if (ok(cur.p, cur.x, cur.y + 1)) { cur.y++; return 1; } lock(); return 0; };
  const act = k => { if (dead || c.paused() || !cur) return; if (k === 'L' && ok(cur.p, cur.x - 1, cur.y)) cur.x--; if (k === 'R' && ok(cur.p, cur.x + 1, cur.y)) cur.x++; if (k === 'U') rot(); if (k === 'D') { if (down()) s += 1; } if (k === 'X') { while (down()) s += 1; } if (k === 'D' || k === 'X') c.score(s, `${lines}줄 · ${s}점`); draw(); };
  let rep = null; const stopRep = () => { clearTimeout(rep); clearInterval(rep); rep = null; };
  c.ar.querySelectorAll('[data-k]').forEach(b => { b.onpointerdown = e => { e.preventDefault(); act(b.dataset.k); stopRep(); if (b.dataset.k !== 'U' && b.dataset.k !== 'X') rep = setTimeout(() => { rep = setInterval(() => act(b.dataset.k), 70); }, 260); }; b.onpointerup = b.onpointerleave = b.onpointercancel = stopRep; }); c.onStop(stopRep);
  document.onkeydown = e => { const m = { ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'U', ArrowDown: 'D', ' ': 'X' }[e.key]; if (m) { e.preventDefault(); act(m); } };
  cv.style.touchAction = 'none'; cv.onpointerdown = e => { e.preventDefault(); act('U'); }; // 판 터치 = 돌리기
  /* 🧱 12/11 그림 고도화(줄 지우기): 깊이 있는 아케이드 보드. 블록은 보석처럼 깎인 면(위·왼쪽 밝게, 아래·오른쪽 어둡게),
     떨어질 자리는 점선 그림자, 위쪽 4줄은 쌓이면 붉게 경고해요. 판정·점수는 그대로예요 */
  const cell = (X, Y, col, a) => { const px = X * cs, py = Y * cs, e = Math.max(2, cs * .16); x.globalAlpha = a || 1;
    x.fillStyle = col; x.fillRect(px + 1, py + 1, cs - 2, cs - 2);
    x.fillStyle = '#ffffff55'; x.beginPath(); x.moveTo(px + 1, py + 1); x.lineTo(px + cs - 1, py + 1); x.lineTo(px + cs - 1 - e, py + 1 + e); x.lineTo(px + 1 + e, py + 1 + e); x.lineTo(px + 1 + e, py + cs - 1 - e); x.lineTo(px + 1, py + cs - 1); x.fill();
    x.fillStyle = '#00000059'; x.beginPath(); x.moveTo(px + cs - 1, py + cs - 1); x.lineTo(px + 1, py + cs - 1); x.lineTo(px + 1 + e, py + cs - 1 - e); x.lineTo(px + cs - 1 - e, py + cs - 1 - e); x.lineTo(px + cs - 1 - e, py + 1 + e); x.lineTo(px + cs - 1, py + 1); x.fill();
    x.fillStyle = '#ffffff22'; x.fillRect(px + 1 + e, py + 1 + e, (cs - 2 - e * 2) * .45, (cs - 2 - e * 2) * .3); x.globalAlpha = 1; };
  const draw = () => { const bg = x.createLinearGradient(0, 0, 0, chh); bg.addColorStop(0, '#1a1236'); bg.addColorStop(1, '#0a0816'); x.fillStyle = bg; x.fillRect(0, 0, cw, chh);
    for (let i = 0; i < CW; i += 2) { x.fillStyle = '#ffffff06'; x.fillRect(i * cs, 0, cs, chh); }
    const top = B.findIndex(v => v), topRow = top < 0 ? CH : Math.floor(top / CW); if (topRow < 6) { const dg = x.createLinearGradient(0, 0, 0, cs * 4); dg.addColorStop(0, `rgba(255,70,90,${.38 - topRow * .05})`); dg.addColorStop(1, 'rgba(255,70,90,0)'); x.fillStyle = dg; x.fillRect(0, 0, cw, cs * 4); }
    x.strokeStyle = '#ff5a6a55'; x.setLineDash([4, 4]); x.beginPath(); x.moveTo(0, cs * 4); x.lineTo(cw, cs * 4); x.stroke(); x.setLineDash([]);
    B.forEach((v, i) => { if (v) cell(i % CW, Math.floor(i / CW), COL[v - 1]); });
    if (cur) { let gy = cur.y; while (ok(cur.p, cur.x, gy + 1)) gy++; cur.p.forEach(([a, b]) => { x.fillStyle = COL[cur.k] + '22'; x.fillRect((cur.x + a) * cs + 2, (gy + b) * cs + 2, cs - 4, cs - 4); x.strokeStyle = COL[cur.k] + 'aa'; x.setLineDash([3, 3]); x.strokeRect((cur.x + a) * cs + 2.5, (gy + b) * cs + 2.5, cs - 5, cs - 5); x.setLineDash([]); }); cur.p.forEach(([a, b]) => { if (cur.y + b >= 0) cell(cur.x + a, cur.y + b, COL[cur.k]); }); }
    if (clr) { const a = 1 - (performance.now() - clr.t) / 800; if (a <= 0) clr = null; else { x.globalAlpha = a; x.fillStyle = '#ffd23f'; x.font = `400 ${cw * .14}px "Black Han Sans",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(clr.n > 1 ? `${clr.n}줄 콤보! +${[0, 100, 300, 500, 800][clr.n]}` : '한 줄! +100', cw / 2, chh * .4 - (1 - a) * 30); x.globalAlpha = 1; } } };
  next(); draw(); c.score(0, '0줄 · 0점');
  let lvl = 1; c.every(() => { const nw = performance.now(), dt = nw - last; last = nw; if (dead || c.paused()) return; t += dt / 1000; fallAcc += dt;
    const L2 = 1 + Math.floor(t / 12) + Math.floor(lines / 4); if (L2 > lvl) { lvl = L2; const m = c.$('#m'); m.textContent = `⚡ 속도 ${lvl}단계! · 지운 줄 ${lines}개`; m.style.color = '#ffd23f'; setTimeout(() => m.style.color = '', 900); TB.tone(880, .1); }
    const iv = Math.max(70, [700, 580, 470][c.lv - 1] * Math.pow(.84, lvl - 1)); if (fallAcc >= iv) { fallAcc = 0; down(); draw(); } }, 30);
  // 끝까지 살아남으면 생존 보너스: 기본 200점 + 판이 깨끗할수록(빈 줄이 많을수록) 줄마다 10점
  c.time(90, () => { if (dead) return; let empty = 0; for (let y = 0; y < CH; y++) if (B.slice(y * CW, y * CW + CW).every(v => !v)) empty++; const bonus = 200 + empty * 10; s += bonus; c.score(s, `${lines}줄 · ${s}점`); c.done(s, `${s}점 (${lines}줄 · 생존 +${bonus})`); });
} },
{ id: 'bomb', n: '폭탄 해체', u: '점', cat: '두뇌', icon: 'bomb', kind: 'brain', est: 3, dur: 45, d: '장치에 붙은 **모듈을 하나씩 풀어** 멈춰요. 모듈마다 **위에 쓰인 지시대로** 전선 끊기·순서 누르기·모양 찾기·스위치를 해요. 풀면 **+3점**(빠르면 더), 틀리면 -1점, **실수 3번이면 펑!**(-3점)', run(c) {
  const TOT = c.D || 45, nMod = [3, 4, 5][c.lv - 1];
  const WC = [['빨간', '#ff4b3e'], ['파란', '#3d8bff'], ['노란', '#ffcc00'], ['초록', '#2fd18b'], ['흰', '#f2f2f2']];
  const PT = [['실선', ''], ['긴 점선', '14 8'], ['짧은 점선', '2 9'], ['두 줄', 'D']], SHP = ['●', '▲', '■', '◆', '★'];
  let s = 0, dev = 0, solved = 0, strikes = 0, mods = [], mi = 0, lock = 1, left = TOT * 1000, mT0 = 0, cur = null;
  c.ar.innerHTML = TB.goalHtml('bomb') + `<style>
    .bx{width:100%;max-width:480px;flex:1;display:flex;flex-direction:column;gap:8px;background:linear-gradient(#4a4560,#2c283c);border:3px solid #6b6585;border-radius:22px;padding:10px;box-shadow:inset 0 2px 0 #ffffff22,0 8px 0 #0006;position:relative}
    .bx::before,.bx::after{content:"";position:absolute;top:8px;width:10px;height:10px;border-radius:50%;background:#8a84a6;box-shadow:inset 0 -2px 0 #0005}.bx::before{left:8px}.bx::after{right:8px}
    .bhd{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 14px}
    .seg{font:700 clamp(30px,9vw,40px) ui-monospace,Menlo,monospace;color:#ff5a5f;background:#120c10;border:2px solid #000;border-radius:10px;padding:2px 12px;letter-spacing:2px;text-shadow:0 0 8px #ff5a5f88;min-width:4.2em;text-align:center}
    .seg.hot{color:#ffd23f;text-shadow:0 0 8px #ffd23f99}
    .lmp{display:flex;gap:6px;align-items:center;font:800 12px 'Gothic A1';color:#cfc9e6}.lmp i{width:18px;height:18px;border-radius:50%;background:#3a1418;border:2px solid #000}.lmp i.on{background:#ff4b3e;box-shadow:0 0 10px #ff4b3e}
    .prg{display:flex;gap:6px;justify-content:center}.prg i{width:22px;height:8px;border-radius:4px;background:#1b1826}.prg i.ok{background:#2fd18b;box-shadow:0 0 6px #2fd18b}.prg i.now{background:#ffd23f}
    .mod{flex:1;background:#1b1826;border:2px solid #0006;border-radius:16px;padding:10px;display:flex;flex-direction:column;gap:8px;align-items:center;justify-content:center;position:relative;overflow:hidden}
    .mod .tag{position:absolute;left:10px;top:8px;font:800 11px 'Gothic A1';color:#8f88ad;letter-spacing:1px}
    .mod .led{position:absolute;right:10px;top:8px;width:14px;height:14px;border-radius:50%;background:#ff4b3e;box-shadow:0 0 8px #ff4b3e}
    .mod.ok .led{background:#2fd18b;box-shadow:0 0 10px #2fd18b}
    .rule{font:800 clamp(17px,4.8vw,22px) 'Gothic A1';text-align:center;line-height:1.45;background:#0f0d16;border:1px solid #ffffff1a;border-radius:12px;padding:8px 12px;width:100%;margin-top:14px}
    .rule b{color:#ffd23f}
    .kp{display:grid;grid-template-columns:1fr 1fr;gap:10px;width:100%}
    .kp button{min-height:clamp(70px,11vh,96px);font:400 clamp(30px,9vw,40px) 'Black Han Sans';background:#e9e4d8;color:#2a2438;border-radius:14px;box-shadow:0 6px 0 #9c9584}
    .kp button.dn{background:#2fd18b;color:#fff;box-shadow:0 2px 0 #1b8a58;transform:translateY(4px)}
    .sw{display:flex;gap:10px;justify-content:center;width:100%}
    .sw button{width:clamp(50px,15vw,64px);height:clamp(92px,15vh,120px);border-radius:14px;background:#0f0d16;border:2px solid #4a4560;position:relative;padding:0}
    .sw button i{position:absolute;left:8px;right:8px;height:44%;border-radius:10px;background:#cfc9e6;transition:top .12s;top:52%}
    .sw button.up i{top:4%;background:#ffd23f}
    .sw button small{position:absolute;bottom:-20px;left:0;right:0;font:800 12px 'Gothic A1';color:#8f88ad}
    .lr{display:flex;gap:10px;justify-content:center}.lr i{width:clamp(50px,15vw,64px);height:18px;border-radius:9px;background:#2a2438;border:2px solid #000}.lr i.on{background:#25c7e8;box-shadow:0 0 10px #25c7e8}
    .pg{display:grid;grid-template-columns:repeat(3,1fr);gap:3px;aspect-ratio:1;background:#0f0d16;padding:4px;border-radius:8px}.pg i{background:#2a2438;border-radius:3px}.pg i.on{background:#25c7e8}
    .po{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;width:100%}.po button{padding:6px;background:#262233;border:3px solid #3a3550;border-radius:12px;display:flex;flex-direction:column;gap:4px;align-items:center;font:400 18px 'Black Han Sans';color:#cfc9e6}
    .po button .pg{width:100%}
    .boom{position:absolute;inset:0;display:grid;place-items:center;background:#16141dee;z-index:5;border-radius:20px;text-align:center;font:400 clamp(30px,9vw,44px) 'Black Han Sans';color:#ff7a1a}
    .boom small{display:block;font:800 15px 'Gothic A1';color:#cfc9e6;margin-top:6px}
    .cfm{min-height:56px;width:100%;font:400 24px 'Black Han Sans'}
  </style>
  <div class="bx" id="bx"><div class="bhd"><div class="lmp" aria-label="실수 램프">실수 <i></i><i></i><i></i></div><div class="seg" id="tm">0:45</div><div style="font:400 18px 'Black Han Sans';color:#ffd23f;min-width:3.2em;text-align:right" id="sc">0점</div></div>
  <div class="prg" id="pr"></div><div class="mod" id="md"></div><div class="gs-fb" id="gsfb" aria-live="polite" style="min-height:1.4em">&nbsp;</div></div>`;
  let ft = 0; const fb = (t, tone) => { const e = c.$('#gsfb'); e.textContent = t; e.className = 'gs-fb ' + (tone || '') + ' pop'; clearTimeout(ft); ft = setTimeout(() => e.classList.remove('pop'), 360); };
  const md = c.$('#md'), buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
  const eff = () => Math.min(c.lv, 1 + Math.floor(dev / 2)); // 쉬운 지시부터 시작해서, 고른 난이도까지만 올라가요
  const lamps = () => c.ar.querySelectorAll('.lmp i').forEach((e, i) => e.classList.toggle('on', i < strikes));
  const prog = () => { c.$('#pr').innerHTML = mods.map((_, i) => `<i class="${i < mi ? 'ok' : i === mi ? 'now' : ''}"></i>`).join(''); };
  const scr = () => { c.score(s, s + '점'); c.$('#sc').textContent = s + '점'; };
  /* ---- 모듈 만들기: 모두 정답이 정확히 하나인지 확인하고 만들어요 ---- */
  const MAKE = {
    wire(L) { // 전선: 왼쪽 단자(번호·모양) → 오른쪽 단자(A~)
      for (let tr = 0; tr < 60; tr++) {
        const n = L === 1 ? 4 : 5, col = c.shuf([0, 1, 2, 3, 4]).slice(0, n), pat = [...Array(n)].map(() => c.ri(4)), pm = c.shuf([...Array(n)].map((_, i) => i));
        const W = col.map((k, i) => ({ i, k, p: pat[i], to: pm[i] })), nm = w => `${w.i + 1}번(${WC[w.k][0]})`;
        const kind = L === 1 ? 'col' : L === 2 ? c.pick(['col', 'pat']) : c.pick(['pat', 'port']);
        let ans = -1, text = '';
        if (kind === 'col') { const w = c.pick(W); ans = w.i; text = `<b>${WC[w.k][0]} 선</b>을 끊어요`; }
        else if (kind === 'pat') { const cnt = [0, 1, 2, 3].filter(p => W.filter(w => w.p === p).length === 1); if (!cnt.length) continue; const p = c.pick(cnt); ans = W.find(w => w.p === p).i; text = `무늬가 <b>${PT[p][0]}</b>인 선을 끊어요`; }
        else if (kind === 'port') { const t = c.ri(n), w = W.find(q => q.to === t); ans = w.i; text = `오른쪽 <b>${'ABCDE'[t]} 단자</b>에 꽂힌 선을 끊어요`; }
        else if (kind === 'colpat') { const w = c.pick(W); if (W.filter(q => q.p === w.p).length < 2) continue; ans = w.i; text = `<b>${PT[w.p][0]}</b> 무늬 중 <b>${WC[w.k][0]} 선</b>을 끊어요`; }
        else { const X = (a, b) => (a.i < b.i) !== (a.to < b.to), one = W.filter(w => W.filter(q => q !== w && X(w, q)).length === 1); if (!one.length) continue; const w = c.pick(one); ans = W.find(q => q !== w && X(w, q)).i; text = `<b>${nm(w)}</b> 선과 <b>X자로 엇갈리는</b> 선을 끊어요`; }
        if (W.filter(w => w.i === ans).length !== 1) continue;
        return { type: 'wire', W, ans, text, n };
      }
      return { type: 'wire', W: [0, 1, 2, 3].map(i => ({ i, k: i, p: 0, to: i })), ans: 2, text: '<b>노란 선</b>을 끊어요', n: 4 }; // 대체 문제
    },
    order(L) { // 순서 누르기
      for (let tr = 0; tr < 60; tr++) {
        const v = c.shuf([...Array(L === 1 ? 9 : 30)].map((_, i) => i + 1)).slice(0, 4), kind = L === 1 ? 'up' : L === 2 ? c.pick(['up', 'down']) : 'down';
        let seq; if (kind === 'up') seq = [...v].sort((a, b) => a - b); else if (kind === 'down') seq = [...v].sort((a, b) => b - a); else { const e = v.filter(x => x % 2 === 0).sort((a, b) => a - b), o = v.filter(x => x % 2).sort((a, b) => a - b); if (!e.length || !o.length) continue; seq = [...e, ...o]; }
        if (new Set(v).size !== 4) continue;
        return { type: 'order', v, seq, text: kind === 'up' ? '<b>작은 수부터</b> 차례로 눌러요' : kind === 'down' ? '<b>큰 수부터</b> 차례로 눌러요' : '<b>짝수</b>를 작은 순으로 누른 뒤 <b>홀수</b>를 작은 순으로 눌러요' };
      }
      return { type: 'order', v: [7, 2, 9, 4], seq: [2, 4, 7, 9], text: '<b>작은 수부터</b> 차례로 눌러요' };
    },
    shape(L) { // 모양 찾기 (3×3 램프)
      const rot = g => [6, 3, 0, 7, 4, 1, 8, 5, 2].map(i => g[i]), mir = g => [2, 1, 0, 5, 4, 3, 8, 7, 6].map(i => g[i]), key = g => g.join('');
      for (let tr = 0; tr < 200; tr++) {
        const g = [...Array(9)].map(() => 0); c.shuf([...Array(9).keys()]).slice(0, 4).forEach(i => g[i] = 1);
        const R1 = rot(g), R2 = rot(R1), R3 = rot(R2), M = mir(g); let want, opts, text;
        if (L === 1) { const d = [...g]; const a = c.ri(9); d[a] = 1 - d[a]; const d2 = [...g]; const b = (a + 1 + c.ri(8)) % 9; d2[b] = 1 - d2[b]; const d3 = [...g]; const e = (b + 1 + c.ri(8)) % 9; d3[e] = 1 - d3[e]; want = g; opts = [g, d, d2, d3]; text = '위 모양과 <b>똑같은 것</b>을 골라요'; }
        else if (L === 2) { want = R1; opts = [R1, g, R3, M]; text = '위 모양을 <b>시계 방향으로 한 번(90°) 돌린 것</b>을 골라요'; }
        else { want = R2; opts = [R2, g, R1, R3]; text = '위 모양을 <b>거꾸로(180°) 돌린 것</b>을 골라요'; }
        if (new Set(opts.map(key)).size !== 4) continue; // 보기 네 개가 모두 달라야 정답이 하나
        const sh = c.shuf(opts); return { type: 'shape', g, opts: sh, ans: sh.findIndex(o => key(o) === key(want)), text };
      }
      return MAKE.order(L);
    },
    sw(L) { // 스위치 맞추기
      const n = L === 3 ? 5 : 4; let lit; do { lit = [...Array(n)].map(() => c.ri(2)); } while (lit.every(v => v) || lit.every(v => !v));
      const kind = L === 3 ? c.pick(['same', 'inv']) : 'same';
      const want = kind === 'same' ? lit : kind === 'inv' ? lit.map(v => 1 - v) : [...lit].reverse();
      if (want.every(v => !v)) return MAKE.sw(L);
      return { type: 'sw', lit, want, st: lit.map(() => 0), text: kind === 'same' ? '파란 램프가 <b>켜진 자리</b>의 스위치만 올리고 확인!' : kind === 'inv' ? '램프가 <b>꺼진 자리</b>의 스위치만 올리고 확인!' : '램프 줄을 <b>좌우로 뒤집은 자리</b>의 스위치만 올리고 확인!' };
    }
  };
  c.pick = a => a[c.ri(a.length)]; // 폭탄 해체 전용 무작위 고르기
  const pg = (g, cls = '') => `<div class="pg ${cls}">${g.map(v => `<i class="${v ? 'on' : ''}"></i>`).join('')}</div>`;
  /* ---- 그리기 ---- */
  const draw = () => {
    const m = cur, L = eff(); md.className = 'mod'; prog();
    const head = `<span class="tag">모듈 ${mi + 1}/${mods.length} · ${{ wire: '전선 끊기', order: '순서 누르기', shape: '모양 찾기', sw: '스위치' }[m.type]}</span><span class="led"></span><div class="rule">${m.text}</div>`;
    if (m.type === 'wire') {
      const n = m.n, Y = i => 30 + i * (200 / (n - 1)) * .85, ex = 268;
      let svg = `<svg viewBox="0 0 300 220" style="width:100%;max-height:34vh;touch-action:manipulation" id="ws"><rect x="10" y="10" width="36" height="200" rx="8" fill="#0f0d16"/><rect x="254" y="10" width="36" height="200" rx="8" fill="#0f0d16"/>`;
      m.W.forEach(w => { const y1 = Y(w.i), y2 = Y(w.to), d = `M46 ${y1} C 150 ${y1}, 150 ${y2}, 254 ${y2}`, col = WC[w.k][1], pt = PT[w.p][1];
        svg += `<g data-w="${w.i}" style="cursor:pointer">` + (w.cut ? `<path d="M46 ${y1} C 90 ${y1}, 100 ${y1 + 6}, 120 ${(y1 + y2) / 2 + 14}" stroke="${col}" stroke-width="9" fill="none" stroke-linecap="round" opacity=".7"/><path d="M180 ${(y1 + y2) / 2 + 14} C 200 ${y2 - 6}, 210 ${y2}, 254 ${y2}" stroke="${col}" stroke-width="9" fill="none" stroke-linecap="round" opacity=".7"/>` :
          `<path d="${d}" stroke="transparent" stroke-width="30" fill="none"/><path d="${d}" stroke="#000a" stroke-width="13" fill="none"/>` + (pt === 'D' ? `<path d="${d}" stroke="${col}" stroke-width="11" fill="none"/><path d="${d}" stroke="#1b1826" stroke-width="4" fill="none"/>` : `<path d="${d}" stroke="${col}" stroke-width="9" fill="none" stroke-linecap="round" ${pt ? `stroke-dasharray="${pt}"` : ''}/>`)) + `</g>`; });
      m.W.forEach(w => { svg += `<g data-w="${w.i}" style="cursor:pointer"><circle cx="28" cy="${Y(w.i)}" r="15" fill="${WC[w.k][1]}" stroke="#000" stroke-width="2"/><text x="28" y="${Y(w.i) + 6}" text-anchor="middle" font-size="17" font-weight="900" fill="#16141d">${w.i + 1}</text></g><text x="${ex + 4}" y="${Y(w.i) + 6}" text-anchor="middle" font-size="17" font-weight="900" fill="#cfc9e6">${'ABCDE'[w.i]}</text><circle cx="254" cy="${Y(w.i)}" r="5" fill="#8f88ad"/>`; });
      md.innerHTML = head + svg + '</svg>' + `<div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;font:800 12px 'Gothic A1';color:#a59fba">${m.W.map(w => `<span>${w.i + 1}:${WC[w.k][0]}·${PT[w.p][0]}</span>`).join('')}</div>`;
      c.$('#ws').onpointerdown = e => { const g = e.target.closest('[data-w]'); if (g) answer(+g.dataset.w); };
    } else if (m.type === 'order') {
      md.innerHTML = head + `<div class="kp">${m.v.map((v, i) => `<button data-i="${i}" class="${m.seq.indexOf(v) < (m.k || 0) ? 'dn' : ''}"><span style="font-size:.5em;opacity:.6;margin-right:4px">${SHP[i]}</span>${v}</button>`).join('')}</div>`;
      c.ar.querySelectorAll('.kp button').forEach(b => b.onpointerdown = e => { e.preventDefault(); answer(+b.dataset.i); });
    } else if (m.type === 'shape') {
      md.innerHTML = head + `<div style="width:min(30vw,118px)">${pg(m.g)}</div><div class="po">${m.opts.map((o, i) => `<button data-i="${i}">${pg(o)}<span>${'가나다라'[i]}</span></button>`).join('')}</div>`;
      c.ar.querySelectorAll('.po button').forEach(b => b.onpointerdown = e => { e.preventDefault(); answer(+b.dataset.i); });
    } else {
      md.innerHTML = head + `<div class="lr">${m.lit.map(v => `<i class="${v ? 'on' : ''}"></i>`).join('')}</div><div class="sw">${m.st.map((v, i) => `<button data-i="${i}" class="${v ? 'up' : ''}" aria-label="스위치 ${i + 1} ${v ? '올림' : '내림'}"><i></i><small>${i + 1}</small></button>`).join('')}</div><div style="height:14px"></div><button class="pri cfm" id="cf">✔ 확인</button>`;
      c.ar.querySelectorAll('.sw button').forEach(b => b.onpointerdown = e => { e.preventDefault(); if (lock || c.paused()) return; const i = +b.dataset.i; m.st[i] = 1 - m.st[i]; b.classList.toggle('up', !!m.st[i]); TB.tone(m.st[i] ? 660 : 440, .04); });
      c.$('#cf').onpointerdown = e => { e.preventDefault(); answer(-1); };
    }
  };
  /* ---- 판정: 상태는 cur 하나만 보고, 처리 중에는 잠가요 ---- */
  const answer = v => {
    if (lock || c.paused() || c.over()) return; const m = cur; let ok;
    if (m.type === 'wire') { ok = v === m.ans; if (!ok) { fb('그 선이 아니에요!', 'bad'); } }
    else if (m.type === 'order') { const want = m.seq[m.k || 0]; if (m.v[v] === want) { m.k = (m.k || 0) + 1; TB.tone(500 + m.k * 120, .05); draw(); if (m.k < 4) return; ok = true; } else { ok = false; m.k = 0; fb(`순서가 틀렸어요 · 처음부터 다시`, 'bad'); } }
    else if (m.type === 'shape') { ok = v === m.ans; if (!ok) fb('다른 모양이에요!', 'bad'); }
    else { ok = m.st.every((x, i) => x === m.want[i]); if (!ok) fb('스위치 자리가 달라요!', 'bad'); }
    if (ok) {
      lock = 1; solved++; const sec = (performance.now() - mT0) / 1000, bon = sec < 5 ? 2 : sec < 9 ? 1 : 0; s += 3 + bon; scr();
      if (m.type === 'wire') { m.W[m.ans].cut = 1; draw(); }
      md.classList.add('ok'); TB.tone(880, .08); TB.tone(1320, .12, (TB.ac ? TB.ac.currentTime : 0) + .08); buzz(30);
      fb(`🔓 모듈 해제! +${3 + bon}${bon ? ' (빠른 해제 보너스)' : ''}`, 'good'); mi++;
      if (mi >= mods.length) { s += 5; scr(); c.after(() => { fb(`🎉 장치 ${dev + 1}대 해체 완료! 보너스 +5`, 'gold'); md.innerHTML = '<div style="font:400 clamp(30px,9vw,44px) \'Black Han Sans\';color:#2fd18b;text-align:center">✅ 해체 완료!<br><small style="font:800 15px \'Gothic A1\';color:#cfc9e6">다음 장치를 준비해요…</small></div>'; prog(); }, 450); c.after(newDev, 1600); }
      else c.after(next, 650);
    } else {
      strikes++; s -= 1; scr(); lamps(); buzz(120); TB.tone(150, .25); md.classList.remove('shake'); void md.offsetWidth; if (!TB.calm) md.classList.add('shake');
      if (strikes >= 3) { lock = 1; s -= 3; scr(); const bx = c.$('#bx'), o = document.createElement('div'); o.className = 'boom'; o.innerHTML = '💥 펑!<small>실수 3번 · -3점 · 새 장치로 다시 도전!</small>'; bx.appendChild(o); TB.tone(90, .5); c.after(() => { o.remove(); newDev(1); }, 1700); }
      else if (m.type === 'order') draw();
    }
  };
  const next = () => { cur = mods[mi]; mT0 = performance.now(); draw(); lock = 0; };
  const newDev = boom => { if (c.over()) return; if (!boom) dev++; strikes = 0; lamps(); const L = eff(), pool = c.shuf(['wire', 'order', 'shape', 'sw']); mods = [...Array(nMod)].map((_, i) => MAKE[pool[i % 4]](L)); mi = 0; next(); fb(boom ? '새 장치! 침착하게' : dev ? `${dev + 1}번째 장치 · 조금 더 어려워져요` : '모듈 지시를 읽고 하나씩 풀어요', ''); };
  if (window.__T) window.__T.bomb = { get cur() { return cur; }, answer, get lock() { return lock; } };
  let last = performance.now();
  c.every(() => { const nw = performance.now(), dt = nw - last; last = nw; if (c.paused()) return; left = Math.max(0, left - dt); const sx = Math.ceil(left / 1000), e = c.$('#tm'); if (e) { e.textContent = `${Math.floor(sx / 60)}:${String(sx % 60).padStart(2, '0')}`; e.classList.toggle('hot', sx <= 10); } }, 100);
  newDev(1); dev = 0; fb('모듈 지시를 읽고 하나씩 풀어요', '');
  c.time(TOT, () => c.done(s, `${solved}개 모듈 해제 · 장치 ${dev}대 해체 (${s}점)`));
} },
{ id: 'meteor', n: '장애물 피하기', cat: '조작', icon: 'star', kind: 'tense', est: 3, dur: 40, d: '화면 아무 곳에나 손가락을 대면 **그 자리에 조이스틱**이 생겨요(손가락을 따라오지 않고 그 자리에 있어요). 밀어서 우주선을 **앞뒤좌우 자유롭게** 움직여 피하기! **위·대각선·옆·아래**에서 날아오고 **폭발해서 사방으로 퍼지기도** 해요. **목숨은 3개**, 부딪히면 잠깐 무적이에요. **오래 버틴 시간**이 기록! 점점 많고 빨라져요', run(c) {
  // 조이스틱: 게임 화면 안, 손가락을 댄 자리에 나타나요. 살짝 밀면 천천히, 끝까지 밀면 빠르게. 손을 떼면 그 자리에서 바로 멈춰요(관성 없음)
  const { cv, x, W, H } = c.canvas(); cv.style.touchAction = 'none'; let life = 3, inv = 0, ms = 10, px = W / 2, py = H * .6, M = [], Mines = [], t = 0, last = performance.now(), acc = 0, accM = 0, pops = []; const k = [.85, 1, 1.2][c.lv - 1];
  const JR = 52, keys = {}; let jx = 0, jy = 0, jid = null, bx = 0, by = 0;
  const jb = document.createElement('div'), jk = document.createElement('div');
  jb.setAttribute('aria-hidden', 'true'); jb.style.cssText = `position:absolute;z-index:20;width:${JR * 2}px;height:${JR * 2}px;margin:${-JR}px 0 0 ${-JR}px;border-radius:50%;background:radial-gradient(circle,#ffffff14 0 58%,#ffffff22 60%);border:2px solid #ffffff55;pointer-events:none;display:none`;
  jk.style.cssText = 'position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#a6f0ff,#25c7e8);box-shadow:0 3px 0 #0006;opacity:.92';
  jb.appendChild(jk); c.ar.appendChild(jb);
  const loc = e => { const r = c.ar.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const jset = e => { const [ex, ey] = loc(e); let dx = ex - bx, dy = ey - by; const L = Math.hypot(dx, dy); if (L > JR) { dx = dx / L * JR; dy = dy / L * JR; } jx = dx / JR; jy = dy / JR; jk.style.transform = `translate(${dx}px,${dy}px)`; }; // 조이스틱 받침은 처음 누른 자리에 그대로 (손가락을 따라오지 않아요)
  const jend = e => { if (e && e.pointerId !== jid) return; jid = null; jx = 0; jy = 0; jk.style.transform = ''; jb.style.display = 'none'; };
  cv.onpointerdown = e => { e.preventDefault(); if (jid !== null) return; jid = e.pointerId; [bx, by] = loc(e); jb.style.left = bx + 'px'; jb.style.top = by + 'px'; jb.style.display = 'block'; try { cv.setPointerCapture(e.pointerId); } catch (er) {} jset(e); };
  cv.onpointermove = e => { if (e.pointerId === jid) jset(e); };
  cv.onpointerup = cv.onpointercancel = cv.onlostpointercapture = jend;
  const kd = e => { if (e.key.startsWith('Arrow')) { keys[e.key] = 1; e.preventDefault(); } }, ku = e => { keys[e.key] = 0; };
  addEventListener('keydown', kd); addEventListener('keyup', ku); c.onStop(() => { removeEventListener('keydown', kd); removeEventListener('keyup', ku); jb.remove(); });
  // 기울기 조종은 뺐어요: 폰을 들고 있기만 해도 우주선이 저절로 움직여서 헷갈렸어요
  const sp = () => (140 + t * 7) * k;
  /* 🚀 12/11 그림 고도화: 깊은 우주 + 성운, 바위 운석(울퉁불퉁한 모양·명암), 폭발 직전 깜빡이는 우주 기뢰, 보호막 거품, 직접 그린 우주선.
     충돌 판정(반지름)·생성 순서(c.r)는 그대로예요. 그림에 쓰는 무작위는 Math.random이라 게임 결과에 영향이 없어요 */
  const lay = (w, h, fn) => { const o = document.createElement('canvas'), d = devicePixelRatio || 1; o.width = w * d; o.height = h * d; const g = o.getContext('2d'); g.scale(d, d); fn(g); return o; };
  const BG = lay(W, H, g => { g.fillStyle = '#070815'; g.fillRect(0, 0, W, H);
    [[.2, .25, '#3b1d6e'], [.85, .6, '#123d6b'], [.4, .9, '#5a1f4f']].forEach(([fx, fy, col]) => { const r = g.createRadialGradient(W * fx, H * fy, 0, W * fx, H * fy, Math.max(W, H) * .55); r.addColorStop(0, col + 'aa'); r.addColorStop(1, col + '00'); g.fillStyle = r; g.fillRect(0, 0, W, H); });
    const px0 = W * .92, py0 = H * .12, pr = Math.min(W, H) * .16, pg = g.createRadialGradient(px0 - pr * .4, py0 - pr * .4, pr * .1, px0, py0, pr); pg.addColorStop(0, '#f6b26b'); pg.addColorStop(.7, '#b8553a'); pg.addColorStop(1, '#40142a'); g.fillStyle = pg; g.beginPath(); g.arc(px0, py0, pr, 0, 7); g.fill();
    g.strokeStyle = '#f6c99a55'; g.lineWidth = 2; g.beginPath(); g.ellipse(px0, py0, pr * 1.6, pr * .35, -.35, 0, 7); g.stroke(); });
  const STARS = [0, 1].map(L => [...Array(L ? 14 : 26)].map(() => ({ x: Math.random() * W, y: Math.random() * H, r: L ? 1.4 : .8 })));
  const rock = m => { if (!m.sh) { const n = 9; m.sh = [...Array(n)].map((_, i) => .78 + Math.random() * .3); m.rot = Math.random() * 6; m.spin = (Math.random() - .5) * 2; m.cr = [...Array(2)].map(() => [Math.random() * .8 - .4, Math.random() * .8 - .4, .15 + Math.random() * .15]); } return m.sh; };
  const drawRock = (m, dt) => { const sh = rock(m); m.rot += m.spin * dt; const sv = Math.hypot(m.vx, m.vy) || 1;
    if (sv > 160) { const tl = Math.min(3.2, sv / 120) * m.r; const tg = x.createLinearGradient(m.x, m.y, m.x - m.vx / sv * tl, m.y - m.vy / sv * tl); tg.addColorStop(0, '#ffb47a55'); tg.addColorStop(1, '#ffb47a00'); x.strokeStyle = tg; x.lineWidth = m.r * 1.2; x.lineCap = 'round'; x.beginPath(); x.moveTo(m.x, m.y); x.lineTo(m.x - m.vx / sv * tl, m.y - m.vy / sv * tl); x.stroke(); x.lineCap = 'butt'; }
    x.save(); x.translate(m.x, m.y); x.rotate(m.rot); const g = x.createRadialGradient(-m.r * .4, -m.r * .4, m.r * .1, 0, 0, m.r * 1.1); g.addColorStop(0, '#c9a27e'); g.addColorStop(.6, '#7b5a45'); g.addColorStop(1, '#3a2a25'); x.fillStyle = g;
    x.beginPath(); sh.forEach((v, i) => { const a = i / sh.length * Math.PI * 2, rr = m.r * v * 1.05; i ? x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : x.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }); x.closePath(); x.fill(); x.strokeStyle = '#2a1d1a'; x.lineWidth = 1.5; x.stroke();
    x.fillStyle = '#00000038'; m.cr.forEach(([cx, cy, cr]) => { x.beginPath(); x.arc(cx * m.r, cy * m.r, cr * m.r, 0, 7); x.fill(); }); x.restore(); };
  const drawShard = m => { x.save(); x.shadowColor = '#ff7a1a'; x.shadowBlur = 10; x.fillStyle = '#ffb347'; x.beginPath(); x.moveTo(m.x + m.vx * .03, m.y + m.vy * .03); const a = Math.atan2(m.vy, m.vx) + Math.PI / 2; x.lineTo(m.x + Math.cos(a) * m.r * .7, m.y + Math.sin(a) * m.r * .7); x.lineTo(m.x - m.vx * .02, m.y - m.vy * .02); x.lineTo(m.x - Math.cos(a) * m.r * .7, m.y - Math.sin(a) * m.r * .7); x.closePath(); x.fill(); x.fillStyle = '#fff3c4'; x.beginPath(); x.arc(m.x, m.y, m.r * .35, 0, 7); x.fill(); x.restore(); };
  let tilt = 0, opx = px; const rings = [];
  const ship = (sx, sy, sc, tl) => { x.save(); x.translate(sx, sy); x.rotate(tl); x.scale(sc, sc);
    x.fillStyle = '#ff9a2e'; x.beginPath(); x.moveTo(-5, 12); x.lineTo(0, 22 + Math.random() * 7); x.lineTo(5, 12); x.fill(); x.fillStyle = '#fff1b8'; x.beginPath(); x.moveTo(-2.5, 12); x.lineTo(0, 17 + Math.random() * 3); x.lineTo(2.5, 12); x.fill();
    x.fillStyle = '#3d6fd6'; x.beginPath(); x.moveTo(-6, 0); x.lineTo(-17, 12); x.lineTo(-15, 15); x.lineTo(-5, 10); x.closePath(); x.moveTo(6, 0); x.lineTo(17, 12); x.lineTo(15, 15); x.lineTo(5, 10); x.closePath(); x.fill();
    const bg = x.createLinearGradient(-8, 0, 8, 0); bg.addColorStop(0, '#f4f7ff'); bg.addColorStop(.6, '#c5d0e6'); bg.addColorStop(1, '#8a97b5'); x.fillStyle = bg; x.beginPath(); x.moveTo(0, -19); x.quadraticCurveTo(9, -6, 7, 12); x.lineTo(-7, 12); x.quadraticCurveTo(-9, -6, 0, -19); x.fill(); x.strokeStyle = '#59627a'; x.lineWidth = 1.2; x.stroke();
    const cg = x.createLinearGradient(-3, -11, 3, -3); cg.addColorStop(0, '#bff4ff'); cg.addColorStop(1, '#1f8fb8'); x.fillStyle = cg; x.beginPath(); x.ellipse(0, -7, 3.6, 5.5, 0, 0, 7); x.fill();
    x.fillStyle = '#e8534a'; x.fillRect(-7, 6, 14, 2.5); x.restore(); };
  const add = () => { const ty2 = c.r(), v = sp() * (.8 + c.r() * .5), r = 8 + c.r() * 12;
    if (ty2 < .45 || t < 4) M.push({ x: c.r() * W, y: -20, vx: 0, vy: v, r });
    else if (ty2 < .72) { const L = c.r() < .5; M.push({ x: L ? -20 : W + 20, y: c.r() * H * .3, vx: (L ? 1 : -1) * v * .6, vy: v * .8, r }); }
    else if (ty2 < .9) { const L = c.r() < .5; M.push({ x: L ? -20 : W + 20, y: H * (.2 + c.r() * .7), vx: (L ? 1 : -1) * v, vy: 0, r }); }
    else M.push({ x: c.r() * W, y: H + 20, vx: 0, vy: -v * .8, r }); };
  c.every(() => {
    const now = performance.now(), dt = Math.min(.05, (now - last) / 1000); last = now; if (c.paused()) return; t += dt; acc += dt; accM += dt;
    { let vx = jx, vy = jy; if (!vx && !vy) { vx = ((keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0)) * .8; vy = ((keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0)) * .8; }
      // 감도: 아주 조금만 무시하고, 조금 밀어도 바로 움직여요. 70%만 밀어도 최고 속도
      const mag = Math.hypot(vx, vy), m2 = mag < .05 ? 0 : Math.min(1, (mag - .05) / .65), SPD = Math.max(240, Math.min(W, H) * .9);
      if (mag > 0) { px = Math.max(14, Math.min(W - 14, px + vx / mag * m2 * SPD * dt)); py = Math.max(18, Math.min(H - 14, py + vy / mag * m2 * SPD * dt)); } }
    if (acc > Math.max(.09, .55 / k - t * .012)) { acc = 0; add(); if (t > 15) add(); }
    if (t > 5 && accM > Math.max(1.4, 3.2 - t * .05)) { accM = 0; Mines.push({ x: 40 + c.r() * (W - 80), y: 40 + c.r() * (H * .6), life: 1 }); }
    x.drawImage(BG, 0, 0, W, H); STARS.forEach((L, li) => { x.fillStyle = li ? '#ffffffaa' : '#ffffff55'; L.forEach(st => { st.y = (st.y + (li ? 60 : 22) * (1 + t * .03) * dt) % H; x.fillRect(st.x, st.y, st.r, st.r * (li ? 2.2 : 1)); }); });
    for (const m of Mines) { m.life -= dt; const bl = Math.floor(m.life * (m.life < .4 ? 16 : 6)) % 2; // 우주 기뢰: 남은 시간 고리가 줄어들고, 터질 때가 가까울수록 빨리 깜빡여요
      x.strokeStyle = '#ff4b3e44'; x.lineWidth = 2; x.setLineDash([5, 5]); x.beginPath(); x.arc(m.x, m.y, 28 + (1 - m.life) * 10, 0, 7); x.stroke(); x.setLineDash([]);
      x.strokeStyle = '#ffcc00'; x.lineWidth = 3; x.beginPath(); x.arc(m.x, m.y, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, m.life)); x.stroke();
      x.fillStyle = '#3a3f52'; for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + t; x.beginPath(); x.arc(m.x + Math.cos(a) * 11, m.y + Math.sin(a) * 11, 3, 0, 7); x.fill(); }
      const mg = x.createRadialGradient(m.x - 3, m.y - 3, 1, m.x, m.y, 11); mg.addColorStop(0, '#8d93a8'); mg.addColorStop(1, '#2c3040'); x.fillStyle = mg; x.beginPath(); x.arc(m.x, m.y, 10, 0, 7); x.fill();
      x.fillStyle = bl ? '#ff4b3e' : '#5a1a1a'; x.beginPath(); x.arc(m.x, m.y, 4, 0, 7); x.fill();
      if (m.life <= 0) { rings.push({ x: m.x, y: m.y, l: .5, c: '#ffb347' }); const n = 8 + Math.floor(t / 6); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; M.push({ x: m.x, y: m.y, vx: Math.cos(a) * sp() * .9, vy: Math.sin(a) * sp() * .9, r: 7, b: 1 }); } } }
    Mines = Mines.filter(m => m.life > 0);
    inv = Math.max(0, inv - dt); if (inv > 0) { const sg = x.createRadialGradient(px, py, 10, px, py, 27); sg.addColorStop(0, '#25c7e800'); sg.addColorStop(.8, '#25c7e833'); sg.addColorStop(1, '#a6f0ffcc'); x.fillStyle = sg; x.beginPath(); x.arc(px, py, 27, 0, 7); x.fill();
      x.strokeStyle = '#a6f0ff88'; x.lineWidth = 1; x.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + t * 1.5; x.lineTo(px + Math.cos(a) * 27, py + Math.sin(a) * 27); } x.closePath(); x.stroke(); }
    if (t >= ms) { pops.push({ t: `🚀 ${ms}초 버텼어요!`, l: 1.2 }); ms += 10; TB.tone(990, .1); }
    tilt += (Math.max(-.35, Math.min(.35, (px - opx) * .06)) - tilt) * .25; opx = px; x.globalAlpha = inv > 0 && Math.floor(inv * 8) % 2 ? .6 : 1; ship(px, py, 1, tilt); x.globalAlpha = 1;
    rings.forEach(r => { r.l -= dt; x.strokeStyle = r.c; x.globalAlpha = Math.max(0, r.l * 2); x.lineWidth = 3; x.beginPath(); x.arc(r.x, r.y, 10 + (0.5 - r.l) * 90, 0, 7); x.stroke(); x.globalAlpha = 1; }); for (let i = rings.length - 1; i >= 0; i--) if (rings[i].l <= 0) rings.splice(i, 1);
    x.textBaseline = 'alphabetic'; for (let k = 0; k < 3; k++) { x.globalAlpha = k < life ? 1 : .22; ship(20 + k * 24, 22, .55, 0); } x.globalAlpha = 1; // 목숨 = 작은 우주선 3대
    pops = pops.filter(p => (p.l -= dt) > 0); pops.forEach(p => { x.globalAlpha = Math.min(1, p.l * 2); x.fillStyle = '#ffd23f'; x.font = '400 30px "Black Han Sans",sans-serif'; x.textAlign = 'center'; x.fillText(p.t, W / 2, H * .35); x.globalAlpha = 1; });
    for (const m of M) { m.x += m.vx * dt; m.y += m.vy * dt; if (m.b) drawShard(m); else drawRock(m, dt); if (!inv && !m.hit && Math.hypot(m.x - px, m.y - py) < m.r + 10) { m.hit = 1; life--; rings.push({ x: px, y: py, l: .5, c: '#ff6a5a' }); navigator.vibrate && navigator.vibrate(120); TB.tone(160, .25); if (life <= 0) { c.done(t * 10, `${t.toFixed(1)}초 생존`); return; } inv = 1.5; pops.push({ t: `쾅! 남은 목숨 ${life}`, l: 1 }); } }
    M = M.filter(m => !m.hit);
    M = M.filter(m => m.x > -60 && m.x < W + 60 && m.y > -60 && m.y < H + 60); c.score(t * 10, t.toFixed(1) + '초');
  }, 16);
  c.time(40, () => c.done(t * 10, `${t.toFixed(1)}초 완주!`));
} },
{ id: 'kart', n: '카트 레이스', u: 'm', cat: '조작', icon: 'car', kind: 'tense', est: 4, dur: 45, d: '**혼자 달리는 기록 경주!** 왼손 **◀ ▶로 핸들**, 오른손 **가속 버튼을 꾹**. **빠를수록 핸들이 무거워서** 급커브(⚠) 앞에선 가속을 떼고 속도를 줄여요. 커브에서 **드리프트 버튼을 꾹 누르고 돌면 게이지가 차고, 떼면 부스터!** 길 밖 풀밭으로 나가면 느려져요. 초록 화살표 판은 부스터, 검은 웅덩이는 기름. **1200m 결승선까지 빨리 들어올수록** 높은 기록! (📱 기울기 조종은 켜고 끌 수 있어요)', run(c) {
  const ctl = `<div class="kc" style="flex:none;width:100%;display:grid;grid-template-columns:1fr 1fr auto 1fr 1.3fr;gap:8px;align-items:stretch;padding:2px 0 4px;touch-action:none;user-select:none;-webkit-user-select:none">
    <button data-k="L" aria-label="왼쪽" style="min-height:clamp(56px,10vh,84px);font-size:34px;background:#262233;color:#fff;border-radius:18px">◀</button>
    <button data-k="R" aria-label="오른쪽" style="min-height:clamp(56px,10vh,84px);font-size:34px;background:#262233;color:#fff;border-radius:18px">▶</button>
    <button data-k="T" aria-label="기울기 조종" style="min-height:clamp(56px,10vh,84px);min-width:54px;font:800 12px 'Gothic A1';background:#16141d;color:#a59fba;border:1px solid #3a3550;border-radius:14px;padding:4px">📱<br>기울기<br><b id="kt">끔</b></button>
    <button data-k="D" aria-label="드리프트" style="min-height:clamp(56px,10vh,84px);font:400 20px 'Black Han Sans';background:#b36bff;color:#fff;border-radius:18px;line-height:1.1">드리<br>프트</button>
    <button data-k="A" aria-label="가속" style="min-height:clamp(56px,10vh,84px);font:400 26px 'Black Han Sans';background:#2fd18b;color:#fff;border-radius:18px">가속</button></div>`;
  const { cv, x, W, H } = c.canvas(ctl, 1); cv.style.touchAction = 'none';
  const ph = c.r() * 9, rw = W * [.72, .66, .58][c.lv - 1], FIN = 12000, VMAX = [12, 13, 14][c.lv - 1], SC = W / 400, HY = H * .36, KZ = 170;
  let d = 0, sp = 0, cx = W / 2, t = 0, last = performance.now(), done = 0, bump = 0, crash = 0, boost = 0, slip = 0, slipDir = 0, crashes = 0, wasGrass = false, note = '', noteT = 0, drift = 0, dg = 0, dDir = 0, tiltOn = 0, tilt = null, steerS = 0, bg = 0, pops = [], best = 0;
  // 맵 난이도: 커브 3겹, 뒤로 갈수록 굽이가 커지고 잦아져요 (길 폭은 그대로)
  const AMP = [1, 1.12, 1.25][c.lv - 1], ramp = y => .75 + .45 * Math.min(1, y / 7000);
  /* 코스 구간: 🟦 직선(굽이가 거의 없음) · 🔁 헤어핀(크게 한쪽으로 꺾였다 돌아옴) · 〰 S자 시케인(좌우로 빠르게) 을 무작위로 섞어요.
     바탕의 완만한 굽이에 구간 모양을 더하고, 화면 밖으로 나가지 않게 부드럽게 눌러 담아요 */
  const SECS = []; { let y = 700; const nSec = [5, 6, 7][c.lv - 1]; while (y < FIN - 500 && SECS.length < 40) { const k = c.r(), t = k < .3 ? 'str' : k < .62 ? 'hair' : 'chi', len = t === 'str' ? 700 + c.r() * 500 : t === 'hair' ? 420 + c.r() * 260 - c.lv * 30 : 520 + c.r() * 200; SECS.push({ t, y0: y, len, A: (c.r() < .5 ? -1 : 1) }); y += len + Math.max(120, 600 / nSec * 4 * c.r()); } }
  const win = (y, q) => { const u = (y - q.y0) / q.len; return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u); };
  const base = y => Math.sin(y * .0045 + ph) * W * .2 + Math.sin(y * .0125 + ph * 2) * W * .09 * ramp(y) + Math.sin(y * .027 + ph * 3) * W * .035 * ramp(y);
  const road = y => { let off = base(y), calm = 0; for (const q of SECS) { if (y < q.y0 - 10 || y > q.y0 + q.len + 10) continue; const w = win(y, q), u = (y - q.y0) / q.len;
      if (q.t === 'str') calm = Math.max(calm, w); else if (q.t === 'hair') off += q.A * W * .26 * Math.pow(Math.sin(Math.PI * u), 2) * (u > 0 && u < 1 ? 1 : 0); else off += q.A * W * .13 * Math.sin(Math.PI * 3 * u) * w; }
    off = off * (1 - .75 * Math.min(1, calm * 1.4)) * AMP; const M = W * .33; return W / 2 + M * Math.tanh(off / M); };
  const secAt = y => SECS.find(q => y >= q.y0 && y < q.y0 + q.len), KSEC = { last: null };
  const slope = y => (road(y + 20) - road(y - 20)) / 40;
  const sharp = y => { let m = 0; for (let k = 0; k < 6; k++) m = Math.max(m, Math.abs(slope(y + k * 60))); return m; };
  const cones = [], pads = [], oils = []; for (let y = 450; y < FIN - 200; y += [210, 160, 120][c.lv - 1] + c.r() * 180) { const k = c.r(), o = (c.r() - .5) * .7; (k < .62 ? cones : k < .82 ? pads : oils).push({ y, o, hit: 0 }); }
  // 피할 수 있게: 한 지점에 하나만, 앞뒤 간격 확보 (위에서 이미 150 이상 떨어져 있어요)
  const btn = {}, keys = {};
  c.ar.querySelectorAll('.kc [data-k]').forEach(b => { const k = b.dataset.k;
    b.onpointerdown = e => { e.preventDefault(); TB.unlock(); if (k === 'T' && TB.tilt === 'ask') TB.askMotion(); if (k === 'T') { if (TB.tilt === 'denied') { note = '기울기가 꺼져 있어요 · 버튼으로 조종해요'; noteT = 2; return; } tiltOn = !tiltOn; c.$('#kt').textContent = tiltOn ? '켬' : '끔'; note = tiltOn ? '📱 폰을 좌우로 기울여 핸들 (버튼이 우선)' : '버튼으로 조종해요'; noteT = 1.6; return; } btn[k] = 1; b.style.filter = 'brightness(1.35)'; try { b.setPointerCapture(e.pointerId); } catch (er) {} };
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => { btn[k] = 0; b.style.filter = ''; }; });
  const ori = e => { if (e.gamma != null) tilt = e.gamma; }; addEventListener('deviceorientation', ori);
  const kd = e => { keys[e.key] = 1; if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault(); }, ku = e => { keys[e.key] = 0; };
  addEventListener('keydown', kd); addEventListener('keyup', ku); c.onStop(() => { removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('deviceorientation', ori); });
  const cl = v => Math.max(-1, Math.min(1, v));
  const RR = (a, b, w, h, r) => { x.beginPath(); if (x.roundRect) x.roundRect(a, b, w, h, r); else x.rect(a, b, w, h); };
  /* 화면 좌표: 화면 아래가 내 카트, 위로 갈수록 먼 길 (z = 앞쪽 거리) */
  const rowZ = sy => KZ * ((H - HY) / Math.max(1, sy - HY) - 1);
  const zRow = z => HY + (H - HY) / (1 + z / KZ), zSc = z => 1 / (1 + z / KZ);
  const sx = (wx, z) => W / 2 + (wx - cx) * zSc(z) * 1.25;
  const beep = (f, dd) => TB.tone(f, dd);
  c.every(() => {
    const now = performance.now(), dt = Math.min(.05, (now - last) / 1000); last = now; if (c.paused() || done) return; t += dt;
    // ---- 입력: 버튼·키보드가 먼저, 아무것도 안 누르면 기울기 ----
    const L = btn.L || keys.ArrowLeft, R = btn.R || keys.ArrowRight; let steer = (R ? 1 : 0) - (L ? 1 : 0);
    if (!steer && tiltOn && tilt != null) { steer = cl(tilt / 27); if (Math.abs(steer) < .12) steer = 0; } // 기울기: 27°에서 최대 (예전 22°보다 약 18% 둔하게)
    steerS += (steer - steerS) * .28; // 짧게 보간 (약 0.06초): 튀지 않되 늦지 않게
    const acc = btn.A || keys.ArrowUp, dk = btn.D || keys[' '] || keys.Shift;
    // ---- 드리프트: 드리프트를 누른 채 방향을 잡고 있으면 게이지, 떼면 부스터 ----
    if (dk && Math.abs(steerS) > .3 && sp > VMAX * .45 && crash <= 0) { if (!drift) { drift = 1; dDir = Math.sign(steerS); beep(520, .05); } dg = Math.min(1, dg + Math.abs(slope(d)) * sp * dt * .9 + dt * .12); }
    else if (drift) { drift = 0; if (dg >= .5) { boost = .5 + dg * .6; note = dg >= 1 ? '🔥 드리프트 부스터 MAX!' : '💨 드리프트 부스터!'; noteT = 1; beep(880, .12); pops.push({ t: dg >= 1 ? 'MAX!' : 'BOOST', l: .9 }); } dg = 0; }
    if (crash > 0) { crash -= dt; sp = 0; steer = 0; drift = 0; dg = 0; if (crash <= 0) { cx = road(d); sp = 1; note = '다시 출발!'; noteT = .8; } }
    if (slip > 0) { slip -= dt; steerS = slipDir * .7; }
    const steerRate = Math.max(1.0, 7.5 - Math.min(sp, VMAX) * .52) * SC * (drift ? 1.25 : 1) * .82; // 빠를수록 핸들이 무거워요 · 전체 민감도 18% 낮춤
    // 길이 휘면 카트는 그대로 가려 해요 → 핸들로 따라가야 해요 (드리프트 중에는 덜 밀려요)
    const dd = sp * dt * 60, shift = road(d + dd) - road(d); cx += steerS * steerRate - shift * (drift ? .55 : 0) + (drift ? 0 : 0); cx = Math.max(-W, Math.min(2 * W, cx));
    const rel = cx - road(d + dd), off = Math.abs(rel) > rw / 2 - 10 * SC;
    // 길 밖(풀밭): 멈추지 않고 느려지기만 해요. 너무 멀리 나가지 않게 길 가장자리 근처에서 붙잡아요
    const grass = Math.abs(rel) > rw / 2 + 10 * SC, LIM = rw / 2 + 70 * SC;
    if (Math.abs(rel) > LIM) cx = road(d + dd) + Math.sign(rel) * LIM;
    if (grass && !wasGrass) { crashes++; bump = .25; note = '풀밭! 느려져요 · 길로 돌아가요'; noteT = 1.1; TB.tone(150, .15); try { navigator.vibrate && navigator.vibrate(60); } catch (e) {} }
    wasGrass = grass; if (grass) { sp = Math.min(sp, VMAX * .35); drift = 0; dg = 0; }
    // ---- 속도: 가속을 누르면 최고 속도로, 떼면 천천히 느려져요, 드리프트 버튼만 누르면 브레이크 ----
    let target = acc ? VMAX : dk && !drift ? 1.5 : 3; if (boost > 0) { boost -= dt; target = VMAX * 1.3; } if (crash > 0) target = 0;
    const rate = target > sp ? (boost > 0 ? .25 : .085) : dk && !drift ? .35 : .08;
    if (crash <= 0) sp += Math.max(-rate, Math.min(rate, target - sp)); if (drift) sp = Math.max(VMAX * .4, sp - .02); if (off && crash <= 0) sp = Math.max(Math.min(sp, VMAX * .35), sp - .25); // 길 가장자리·풀밭: 천천히 느려지기만
    for (const k of cones) if (!k.hit && Math.abs(k.y - d) < 14 && Math.abs(road(k.y) + k.o * rw / 2 - cx) < 22 * SC) { k.hit = 1; sp = Math.min(sp, 1.5); bump = .4; drift = 0; dg = 0; note = '콘에 쿵!'; noteT = .9; TB.tone(200, .12); }
    for (const k of pads) if (!k.hit && Math.abs(k.y - d) < 16 && Math.abs(road(k.y) + k.o * rw / 2 - cx) < 28 * SC) { k.hit = 1; boost = 1.1; note = '🚀 부스터!'; noteT = 1; beep(990, .12); }
    for (const k of oils) if (!k.hit && Math.abs(k.y - d) < 16 && Math.abs(road(k.y) + k.o * rw / 2 - cx) < 26 * SC) { k.hit = 1; slip = .6; slipDir = (k.y % 2) ? -1 : 1; sp *= .8; drift = 0; dg = 0; note = '기름에 미끄덩!'; noteT = 1; }
    if (bump > 0) bump -= dt;
    d += dd; bg += shift * .004;
    // ---- 그리기 ----
    const sky = x.createLinearGradient(0, 0, 0, HY); sky.addColorStop(0, '#5ec8ff'); sky.addColorStop(1, '#c9f0ff'); x.fillStyle = sky; x.fillRect(0, 0, W, HY + 1);
    x.fillStyle = '#ffffffcc'; for (let k = 0; k < 4; k++) { const ox = ((k * 173 - bg * 60) % (W + 160) + W + 160) % (W + 160) - 80, oy = HY * (.18 + (k % 2) * .16); x.beginPath(); x.ellipse(ox, oy, 34, 11, 0, 0, 7); x.ellipse(ox + 22, oy - 6, 22, 10, 0, 0, 7); x.fill(); }
    x.fillStyle = '#7fb3e8'; x.beginPath(); x.moveTo(0, HY); for (let px2 = 0; px2 <= W; px2 += 8) x.lineTo(px2, HY - 26 - Math.sin((px2 + bg * 140) * .02) * 14 - Math.sin((px2 + bg * 140) * .05) * 6); x.lineTo(W, HY); x.fill();
    x.fillStyle = '#4d9a5a'; x.beginPath(); x.moveTo(0, HY); for (let px2 = 0; px2 <= W; px2 += 8) x.lineTo(px2, HY - 10 - Math.sin((px2 + bg * 260) * .035) * 7); x.lineTo(W, HY); x.fill();
    // 학교 건물 실루엣
    { const bx2 = ((W * .7 - bg * 200) % (W + 200) + W + 200) % (W + 200) - 100; x.fillStyle = '#e8d9b8'; x.fillRect(bx2, HY - 34, 70, 26); x.fillStyle = '#c96b4b'; x.fillRect(bx2 - 4, HY - 38, 78, 6); x.fillStyle = '#5a7fb0'; for (let k = 0; k < 4; k++) x.fillRect(bx2 + 6 + k * 16, HY - 28, 9, 7); x.fillStyle = '#fff'; x.fillRect(bx2 + 31, HY - 50, 8, 12); }
    for (let sy = Math.floor(HY); sy < H; sy += 2) { const z = rowZ(sy), wz = d + z, sc = zSc(z), rc = sx(road(wz), z), hw = rw / 2 * sc * 1.25, band = Math.floor(wz / 45) % 2;
      x.fillStyle = band ? '#5fbf5a' : '#55b351'; x.fillRect(0, sy, W, 2);
      const fin = Math.abs(wz - FIN) < 28;
      x.fillStyle = fin ? (Math.floor(sy / 4) % 2 ? '#fff' : '#111') : band ? '#5b5870' : '#555268'; x.fillRect(rc - hw, sy, hw * 2, 2);
      const kw = Math.max(2, hw * .09); x.fillStyle = band ? '#ff5a5f' : '#fff'; x.fillRect(rc - hw - kw, sy, kw, 2); x.fillRect(rc + hw, sy, kw, 2);
      if (!fin && Math.floor(wz / 60) % 2) { x.fillStyle = '#ffffffcc'; x.fillRect(rc - Math.max(1, hw * .02), sy, Math.max(2, hw * .04), 2); } }
    // 결승 아치
    { const z = FIN - d; if (z > 0 && z < 2600) { const sy = zRow(z), sc = zSc(z), rc = sx(road(FIN), z), hw = rw / 2 * sc * 1.25, ah = 90 * sc * 2.2; x.fillStyle = '#ff5a5f'; x.fillRect(rc - hw - 6 * sc, sy - ah, 8 * sc + 2, ah); x.fillRect(rc + hw - 2, sy - ah, 8 * sc + 2, ah); x.fillStyle = '#ffd23f'; RR(rc - hw - 8 * sc, sy - ah - 22 * sc, hw * 2 + 20 * sc, 26 * sc, 6 * sc); x.fill(); x.fillStyle = '#16141d'; x.font = `400 ${Math.max(8, 18 * sc)}px "Black Han Sans",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🏁 결승', rc, sy - ah - 9 * sc); x.textBaseline = 'alphabetic'; } }
    // 물건들 (먼 것부터)
    const objs = []; for (const k of cones) objs.push(['c', k]); for (const k of pads) objs.push(['p', k]); for (const k of oils) objs.push(['o', k]);
    objs.filter(([, k]) => k.y - d > -10 && k.y - d < 2200).sort((a, b) => b[1].y - a[1].y).forEach(([ty, k]) => { const z = Math.max(1, k.y - d), sy = zRow(z), sc = zSc(z) * 1.25 * SC, ox = sx(road(k.y) + k.o * rw / 2, z);
      if (ty === 'c') { x.fillStyle = k.hit ? '#888' : '#ff7a1a'; x.beginPath(); x.moveTo(ox, sy - 30 * sc); x.lineTo(ox - 13 * sc, sy); x.lineTo(ox + 13 * sc, sy); x.fill(); x.fillStyle = '#fff'; x.fillRect(ox - 7 * sc, sy - 17 * sc, 14 * sc, 5 * sc); x.fillStyle = '#0004'; x.fillRect(ox - 16 * sc, sy - 2 * sc, 32 * sc, 4 * sc); }
      else if (ty === 'p') { x.fillStyle = k.hit ? '#2fd18b44' : '#2fd18b'; x.beginPath(); x.moveTo(ox - 24 * sc, sy); x.lineTo(ox + 24 * sc, sy); x.lineTo(ox + 18 * sc, sy - 12 * sc); x.lineTo(ox - 18 * sc, sy - 12 * sc); x.fill(); x.fillStyle = '#fff'; x.font = `900 ${Math.max(6, 14 * sc)}px sans-serif`; x.textAlign = 'center'; x.fillText('⇧⇧', ox, sy - 2 * sc); }
      else { x.fillStyle = k.hit ? '#1116' : '#14121c'; x.beginPath(); x.ellipse(ox, sy - 4 * sc, 26 * sc, 8 * sc, 0, 0, 7); x.fill(); x.fillStyle = '#7b6bff66'; x.beginPath(); x.ellipse(ox - 6 * sc, sy - 6 * sc, 9 * sc, 3 * sc, 0, 0, 7); x.fill(); } });
    // 속도선
    if ((sp > VMAX * .8 || boost > 0) && !TB.calm) { x.strokeStyle = boost > 0 ? '#ffd23f88' : '#ffffff55'; x.lineWidth = 2; for (let k = 0; k < 8; k++) { const a = (k * 97 + t * 900) % H; const side = k % 2 ? W - 20 - (k * 13) % 50 : 20 + (k * 13) % 50; x.beginPath(); x.moveTo(side, a); x.lineTo(side + (k % 2 ? 10 : -10), a + 40); x.stroke(); } }
    // 내 카트
    { const ky = H - 46 * SC, jx = bump > 0 && !TB.calm ? Math.sin(t * 50) * 3 : 0, yaw = crash > 0 ? t * 10 : drift ? dDir * .35 : steerS * .14, k2 = SC * 1.1;
      x.fillStyle = '#0005'; x.beginPath(); x.ellipse(W / 2 + jx, ky + 18 * k2, 30 * k2, 8 * k2, 0, 0, 7); x.fill();
      if (drift && !TB.calm) { x.fillStyle = dg >= 1 ? '#ff7a1a99' : dg >= .5 ? '#ffd23f99' : '#ffffff77'; for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(W / 2 - dDir * (26 + k * 9) * k2 + jx, ky + 16 * k2 - k * 2, (5 + k * 2) * k2, 0, 7); x.fill(); } }
      if (boost > 0) { x.fillStyle = '#ff7a1a'; x.beginPath(); x.moveTo(W / 2 - 8 * k2, ky + 20 * k2); x.lineTo(W / 2, ky + (34 + Math.random() * 14) * k2); x.lineTo(W / 2 + 8 * k2, ky + 20 * k2); x.fill(); }
      x.save(); x.translate(W / 2 + jx, ky); x.rotate(yaw);
      x.fillStyle = '#16141d'; [[-22, -14], [14, -14], [-24, 8], [16, 8]].forEach(([a, b]) => { RR(a * k2, b * k2, 9 * k2, 13 * k2, 3 * k2); x.fill(); });
      const bodyG = x.createLinearGradient(0, -22 * k2, 0, 18 * k2); bodyG.addColorStop(0, '#ff8a8d'); bodyG.addColorStop(1, '#e0393f'); x.fillStyle = bodyG; RR(-18 * k2, -22 * k2, 36 * k2, 40 * k2, 10 * k2); x.fill();
      x.fillStyle = '#ffd23f'; RR(-20 * k2, 12 * k2, 40 * k2, 7 * k2, 3 * k2); x.fill();
      x.fillStyle = '#2a2438'; x.beginPath(); x.arc(0, -2 * k2, 10 * k2, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(0, -4 * k2, 8 * k2, Math.PI, 0); x.fill(); x.fillStyle = '#3d8bff'; x.fillRect(-8 * k2, -5 * k2, 16 * k2, 3 * k2);
      x.restore(); }
    // ---- 계기판 (위쪽 가장자리, 길을 가리지 않게) ----
    const prog = Math.min(1, d / FIN); x.fillStyle = '#16141dcc'; RR(8, 8, W * .52, 34, 17); x.fill(); x.fillStyle = '#ffd23f'; RR(10, 10, Math.max(14, (W * .52 - 4) * prog), 30, 15); x.fill();
    x.fillStyle = prog > .45 ? '#16141d' : '#fff'; x.font = '800 14px "Gothic A1",sans-serif'; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(`${Math.floor(d / 10)}m · 남은 ${Math.max(0, 1200 - Math.floor(d / 10))}m`, 18, 25);
    const kmh = Math.round(sp * 15); x.fillStyle = '#16141dcc'; RR(W - 108, 8, 100, 50, 14); x.fill(); x.fillStyle = sp > VMAX * .85 ? '#ff5a5f' : '#fff'; x.font = '400 30px "Black Han Sans",sans-serif'; x.textAlign = 'right'; x.fillText(kmh, W - 46, 30); x.font = '800 11px "Gothic A1",sans-serif'; x.fillText('km/h', W - 14, 32);
    x.fillStyle = '#2a2438'; RR(W - 102, 44, 88, 8, 4); x.fill(); x.fillStyle = dg >= 1 ? '#ff7a1a' : dg >= .5 ? '#ffd23f' : '#b36bff'; RR(W - 102, 44, 88 * dg, 8, 4); x.fill();
    x.textBaseline = 'alphabetic';
    const chip = drift ? (dg >= .5 ? '드리프트! 떼면 부스터' : '드리프트 중…') : boost > 0 ? '🚀 부스터' : off && crash <= 0 ? '길 밖! 감속 중' : '';
    if (chip) { x.font = '800 15px "Gothic A1",sans-serif'; const w2 = x.measureText(chip).width + 22; x.fillStyle = drift ? '#b36bffdd' : boost > 0 ? '#ff7a1add' : '#ff5a5fdd'; RR(W / 2 - w2 / 2, 66, w2, 28, 14); x.fill(); x.fillStyle = '#fff'; x.textAlign = 'center'; x.fillText(chip, W / 2, 85); }
    { const sh = sharp(d + 180), lim = (Math.max(1.0, 7.5 - VMAX * .7 * .52) * SC) / Math.max(1, VMAX * .7); if (sh > lim && crash <= 0) { const dir = slope(d + 300) > 0 ? '▶' : '◀'; x.fillStyle = '#ffd23f'; RR(W / 2 - 96, 100, 192, 36, 10); x.fill(); x.fillStyle = '#16141d'; x.font = '400 20px "Black Han Sans",sans-serif'; x.textAlign = 'center'; x.fillText(`⚠ 급커브 ${dir} 가속 떼기!`, W / 2, 125); } }
    if (noteT > 0) { noteT -= dt; x.font = '800 17px "Gothic A1",sans-serif'; const w2 = x.measureText(note).width + 26; x.fillStyle = '#16141ddd'; RR(W / 2 - w2 / 2, 142, w2, 34, 17); x.fill(); x.fillStyle = '#fff'; x.textAlign = 'center'; x.fillText(note, W / 2, 165); }
    pops = pops.filter(p => (p.l -= dt) > 0); pops.forEach(p => { x.globalAlpha = Math.min(1, p.l * 2); x.fillStyle = '#ffd23f'; x.font = '400 40px "Black Han Sans",sans-serif'; x.textAlign = 'center'; x.fillText(p.t, W / 2, H * .6 - (1 - p.l) * 40); x.globalAlpha = 1; });
    if (crash > 0) { x.fillStyle = '#ff5a5f'; x.font = '400 34px "Black Han Sans",sans-serif'; x.textAlign = 'center'; x.fillText('💥 꽈당!', W / 2, H * .44); }
    if (t < 3.5) { x.fillStyle = '#16141ddd'; RR(W / 2 - 150, H * .3, 300, 58, 14); x.fill(); x.fillStyle = '#fff'; x.font = '800 14px "Gothic A1",sans-serif'; x.textAlign = 'center'; x.fillText('◀ ▶ 핸들 · 가속 버튼을 꾹!', W / 2, H * .3 + 24); x.fillText('커브에서 드리프트를 꾹 → 떼면 부스터', W / 2, H * .3 + 45); }
    c.score(Math.min(1199, d / 10), Math.floor(d / 10) + 'm');
    { const nq = secAt(d + 260); if (nq && nq !== KSEC.last && noteT <= .3) { KSEC.last = nq; note = nq.t === 'str' ? '🟦 직선 구간! 가속!' : nq.t === 'hair' ? `🔁 헤어핀 ${nq.A > 0 ? '▶' : '◀'} 속도를 줄여요!` : '〰 S자 구간! 좌우로!'; noteT = 1.3; } } // 다음 구간 미리 알려 주기
    if (d >= FIN) { done = 1; TB.tone(1046, .2); c.done(1200 + Math.max(0, Math.round(1400 - t * 30)), `${t.toFixed(1)}초 완주!${crashes ? ` (꽈당 ${crashes}번)` : ''}`); }
  }, 16);
  if (window.__T) window.__T.kart = { get d() { return d; }, get sp() { return sp; }, get rel() { return cx - road(d); }, road, slope, btn, get crash() { return crash; }, get crashes() { return crashes; }, get t() { return t; }, VMAX, rw, sharp };
  c.time(45, () => c.done(d / 10, Math.floor(d / 10) + 'm (미완주)'));
} },
{ id: 'run', n: '우리반 달리기', u: 'm', cat: '조작', icon: 'run', kind: 'tense', est: 5, dur: 100, d: '모두 같은 **꼬불꼬불 길**을 달려요. **🏃 달리기**를 꾹 누르면 달리고, 오래 달리면 지쳐요. 길을 가로막는 장애물은 **⬆ 점프**, **⬆⬆ 2단 점프**, **🔄 구르기**(물에선 잠수)로 넘어요. **조이스틱**으로 위아래로 살짝 움직여 **? 상자**를 주워요. **? 상자를 먹으면 아이템 효과가 바로 나와요**. 마지막 급식실에선 떨어지는 **컵케이크**를 조심해요', run(c) {
  const RC = TB.runCourse(c.seedRaw || 1), FIN = RC.fin, live = !!c.t0, p0 = performance.now(), K = TB.RUNK, IT = k => TB.RUNITEM.find(q => q[0] === k) || ['', '', '', ''];
  const clock = () => live ? (c.now() - c.t0) / 1000 : (performance.now() - p0) / 1000, srv = () => live ? c.now() : 0;
  const S = { d: 0, v: 0, vt: K.WALK, combo: 0, st: 100, ex: false, run: false, air: 0, ad: 0, ah: 1, dbl: false, hold: 0, roll: 0, rec: 0, stun: 0, fly: null, eff: '', effT: 0, it: '', itT: 0, cleared: 0, taken: new Set(), y: 0, vy: 0, joy: 0, item: '', buf: 0, pend: null };
  let sens = 1; try { sens = +localStorage.getItem('stg_joy') || 1; } catch (e) {}
  let last = performance.now(), t = 0, done = 0, best = 0, lastSend = 0, sent0 = 0, lastZone = '', uiLast = 0;
  c.ar.style.minHeight = '84vh';
  const btn = (id, bg, sh, big, small, extra) => `<button id="${id}" style="border:0;border-radius:20px;background:${bg};color:#fff;box-shadow:0 7px 0 ${sh},inset 0 -6px 0 #0002;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;touch-action:none;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;min-height:0;padding:2px;${extra || ''}"><span class="bi" style="font:400 clamp(26px,8vw,46px) 'Black Han Sans';line-height:1;pointer-events:none">${big}</span><span class="bs" style="font:800 12px 'Gothic A1';opacity:.95;pointer-events:none">${small}</span></button>`;
  c.ar.innerHTML = `<div style="position:absolute;inset:0;display:flex;flex-direction:column;gap:6px;touch-action:none;user-select:none;-webkit-user-select:none">
    <canvas id="rpv" style="width:100%;height:clamp(210px,38vh,360px);border-radius:14px;display:block;touch-action:none"></canvas>
    <div style="display:flex;align-items:center;gap:8px"><div style="flex:1;height:10px;border-radius:5px;background:#ffffff22;overflow:hidden"><div id="rbar" style="height:100%;width:0;background:linear-gradient(90deg,#2fd18b,#ffd23f)"></div></div><b id="rz" style="font:400 15px 'Black Han Sans';min-width:110px;text-align:right">🏫 교실</b></div>
    <div style="display:flex;align-items:center;gap:8px;font:800 13px 'Gothic A1'"><span style="width:34px">체력</span><div style="flex:1;height:14px;border-radius:7px;background:#ffffff22;overflow:hidden"><div id="rst" style="height:100%;width:100%;background:#2fd18b;transition:width .1s"></div></div><span id="rcb" style="width:46px;text-align:right;color:#ffd23f">⚡0</span><span id="rv" style="width:60px;text-align:right">0m</span></div>
    <div style="display:flex;align-items:center;gap:8px;background:#ffffff0d;border:1px solid #ffffff1a;border-radius:14px;padding:4px 6px 4px 10px">
      <div id="rslot" style="width:42px;height:42px;border-radius:12px;background:#16141d;border:2px dashed #ffffff33;display:grid;place-items:center;font-size:26px"></div>
      <div style="flex:1;min-width:0;font:800 13px 'Gothic A1';line-height:1.3"><div id="rin">아이템 없음</div><div id="ref" style="color:#7fe7ff;font-size:12px">&nbsp;</div></div>
      <button id="ruse" disabled hidden style="min-height:46px;min-width:92px;border-radius:14px;font:400 20px 'Black Han Sans';background:#ffd23f;color:#16141d;touch-action:none">사용</button></div>
    <div id="rmsg" style="text-align:center;font:800 16px 'Gothic A1';min-height:22px;line-height:1.3">🏃 달리기 버튼을 꾹!</div>
    <div style="flex:1;display:grid;grid-template-columns:1.15fr 1fr .75fr;grid-template-rows:1fr 1fr;gap:9px;min-height:27vh">
      ${btn('rrun', 'radial-gradient(circle at 50% 30%,#ffb36b,#ff7a1a 65%)', '#b04f08', '🏃', '달리기 (꾹)', 'grid-row:1/3')}
      ${btn('rjmp', 'radial-gradient(circle at 50% 30%,#8fd8ff,#3d8bff 65%)', '#1f4597', '⬆', '점프 (길게=높이)')}
      <div id="rjoy" style="grid-column:3;grid-row:1/3;position:relative;border-radius:20px;background:#16141d;border:2px solid #3a3550;touch-action:none;display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px 4px">
        <span style="font:800 12px 'Gothic A1';color:#a59fba">▲</span>
        <div id="rjt" style="position:relative;width:52px;flex:1;min-height:80px;border-radius:26px;background:#262233;box-shadow:inset 0 3px 8px #0008"><div id="rjk" style="position:absolute;left:50%;top:50%;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#fff,#cfc9e6);box-shadow:0 3px 0 #0006;pointer-events:none"></div></div>
        <span style="font:800 12px 'Gothic A1';color:#a59fba">▼</span>
        <button id="rsen" style="min-height:36px;width:100%;padding:0 4px;border-radius:10px;font:800 11px 'Gothic A1';background:#262233;color:#cfc9e6;border:0;line-height:1.2">감도<br>보통</button></div>
      ${btn('rrol', 'radial-gradient(circle at 50% 30%,#d4b0ff,#9b5cff 65%)', '#5b2fa8', '🔄', '구르기')}
    </div></div>`;
  const msgE = c.$('#rmsg'), bR = c.$('#rrun'), bJ = c.$('#rjmp'), bO = c.$('#rrol'), bI = c.$('#ruse'), jT = c.$('#rjt'), jK = c.$('#rjk'), bS = c.$('#rsen');
  let msgT = 0; const say = (m, col, d) => { msgE.textContent = m; msgE.style.color = col || '#fff'; msgT = d || 1.2; };
  const zone = () => TB.runZone(S.d), water = () => !!zone().water;
    const target = () => { if (S.stun > 0) return 0; if (S.fly) return S.fly.v; let b = water() ? (S.run && !S.ex ? K.SWIM : K.WADE) : (S.run && !S.ex ? TB.runSpeed(S.combo) : K.WALK); if (S.eff === 'boost') b = water() ? K.SWIM + 2.2 : K.BOOST; return b; };
  const send = () => { const n = srv(); S.vt = target(); c.flag && c.flag({ d: +S.d.toFixed(2), v: +S.v.toFixed(2), vt: +S.vt.toFixed(2), a: S.fly ? 0 : (S.vt > S.v ? K.UP : K.DOWN), at: Math.round(n), su: S.stun > 0 ? Math.round(n + S.stun * 1000) : 0, au: S.air > 0 ? Math.round(n + S.air * 1000) : 0, ad: Math.round(S.ad * 1000), ah: +S.ah.toFixed(2), ru: S.roll > 0 ? Math.round(n + S.roll * 1000) : 0, fu: S.fly ? Math.round(n + S.fly.left * 1000) : 0, cb: S.combo, r: S.run ? 1 : 0, sw: water() ? 1 : 0, ex: S.ex ? 1 : 0, it: S.it, iu: S.itT > 0 ? Math.round(n + S.itT * 1000) : 0, y: +S.y.toFixed(2), ef: S.eff, eu: S.effT > 0 ? Math.round(n + S.effT * 1000) : 0, ho: S.item }); };
  const press = (b, on, sh) => { b.style.transform = on ? 'translateY(5px) scale(.98)' : ''; b.style.boxShadow = on ? `0 2px 0 ${sh},inset 0 -6px 0 #0002` : `0 7px 0 ${sh},inset 0 -6px 0 #0002`; };
  const setRun = on => { if (S.run === on) return; S.run = on; press(bR, on, '#b04f08'); if (!done && clock() >= 0) send(); };
  const runIds = new Set();
  bR.onpointerdown = e => { e.preventDefault(); if (c.paused() || done) return; runIds.add(e.pointerId); try { bR.setPointerCapture(e.pointerId); } catch (er) {} setRun(true); };
  const runUp = e => { runIds.delete(e.pointerId); if (!runIds.size) setRun(false); };
  bR.onpointerup = runUp; bR.onpointercancel = runUp; bR.onlostpointercapture = runUp;
  [bR, bJ, bO, bI, jT].forEach(b => b.oncontextmenu = e => e.preventDefault());
  const flash = (b, sh) => { press(b, true, sh); setTimeout(() => press(b, false, sh), 110); };
  const can = () => !(c.paused() || done || clock() < 0);
  // ---- 조이스틱: 위아래로만, 좁은 범위에서 부드럽게 (손가락 하나만 따라가요) ----
  let jid = null; const jset = e => { const r = jT.getBoundingClientRect(), half = r.height / 2 - 22; let v = (e.clientY - (r.top + r.height / 2)) / Math.max(20, half); v = Math.max(-1, Math.min(1, v)); S.joy = Math.abs(v) < .15 ? 0 : v; jK.style.transform = `translateY(${v * half}px)`; }; // 위아래로 살짝 (손가락 하나만)
  jT.onpointerdown = e => { e.preventDefault(); if (jid != null) return; jid = e.pointerId; try { jT.setPointerCapture(e.pointerId); } catch (er) {} jset(e); };
  jT.onpointermove = e => { if (e.pointerId === jid) jset(e); };
  jT.onpointerup = jT.onpointercancel = jT.onlostpointercapture = e => { if (e.pointerId !== jid) return; jid = null; S.joy = 0; jK.style.transform = ''; };
  const SENS = [[.7, '낮음'], [1, '보통'], [1.4, '높음']]; const sl = () => { bS.innerHTML = '감도<br>' + (SENS.find(q => q[0] === sens) || SENS[1])[1]; }; sl();
  bS.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); const i = SENS.findIndex(q => q[0] === sens); sens = SENS[(i + 1) % 3][0]; try { localStorage.setItem('stg_joy', sens); } catch (er) {} sl(); };
  // ---- 점프: 누르는 시간만큼 높이, 착지 직전 입력은 기억(버퍼) ----
  const startJump = () => { S.air = S.ad = K.AIR * .82; S.ah = .85; S.hold = .2; S.dbl = false; S.cleared = 0; S.buf = 0; TB.tone(620, .07, 0, .12); try { navigator.vibrate && navigator.vibrate(10); } catch (e) {} send(); };
  const jump = e => { if (e) e.preventDefault(); if (!can() || S.stun > 0 || S.fly) return; flash(bJ, '#1f4597'); S.jHeld = 1;
    if (S.roll > 0) { S.buf = .15; return; }
    if (S.air <= 0 && S.rec <= 0) startJump();
    else if (S.air > .06 && !S.dbl) { S.dbl = true; S.air = S.ad = K.AIR2 + S.air * .5; S.ah = 2; S.hold = 0; TB.tone(880, .07, 0, .12); say('2단 점프!', '#9dd8ff', .7); send(); }
    else S.buf = .15; };
  const jumpUp = () => { if (S.jHeld) { S.jHeld = 0; if (S.hold > 0) { S.hold = 0; send(); } } };
  bJ.onpointerdown = jump; bJ.onpointerup = bJ.onpointercancel = bJ.onpointerleave = jumpUp;
  const roll = e => { if (e) e.preventDefault(); if (!can() || S.stun > 0 || S.fly || S.air > 0 || S.roll > 0) return; flash(bO, '#5b2fa8'); S.roll = K.ROLL; S.cleared = 0; TB.tone(330, .08, 0, .12); send(); };
  bO.onpointerdown = roll;
  // ---- 아이템 사용 ----
  const use = (e, auto) => { if (e) e.preventDefault(); if (!S.item || (!auto && (!can() || S.stun > 0))) return; const k = S.item, I = IT(k); S.item = '';
    if (k === 'stam') { S.st = 100; S.ex = false; } else if (k === 'dash') { const to = Math.min(FIN, S.d + 7), dur = .7; S.fly = { v: (to - S.d) / dur, left: dur, to }; S.v = S.fly.v; S.air = S.ad = dur; S.ah = 1.3; S.roll = 0; S.pend = null; }
    else { S.eff = k; S.effT = TB.RUNEFF[k]; }
    S.it = k; S.itT = 1.6; S.burst = 1; say(`${I[1]} ${I[2]}! ${I[3]}`, '#ffd23f', 1.8); if (!TB.calm && pcv && pcv.animate) pcv.animate([{ boxShadow: '0 0 0 6px #ffd23f, 0 0 40px #ffd23f' }, { boxShadow: '0 0 0 0 transparent' }], 600); TB.tone(1046, .1); TB.tone(1318, .12, (TB.ac ? TB.ac.currentTime : 0) + .08); try { navigator.vibrate && navigator.vibrate(25); } catch (er) {} send(); };
  bI.onpointerdown = use;
  const pcv = c.$('#rpv'), pcam = { min: 15, follow: 1 };
  // 친구들: 진행자 화면이 1초마다 보내는 모든 주자 상태로 전광판과 같은 장면을 그려요
  const others = () => { const R0 = TB.RUNO; if (!R0 || Date.now() - (R0.rcv || 0) > 5000) return []; const n = live ? c.now() : Date.now(); return (R0.P || []).filter(q => q.k !== TB.MYPID).map(q => { const done = q.fin, ps = q.f ? TB.runPos(q.f, n) : { d: Math.min(FIN, q.s || 0) }; return { k: q.k, name: q.n, color: q.c || '#888', d: done ? FIN : Math.min(FIN, ps.d), air: done ? 0 : ps.air, roll: !done && ps.roll, fly: !done && ps.fly, sw: !done && ps.sw && !ps.air, stun: !done && ps.stun, ex: !done && ps.ex, run: !done && ps.run, combo: done ? 0 : ps.cb, y: ps.y || 0, ef: done ? '' : ps.ef, done }; }); };
  const slotOf = (k, all) => { const i = all.indexOf(k); return ((i % 5) - 2) / 2; };
  const kd = e => { if (e.repeat) return; const k = e.key; if (k === ' ' || k === 'ArrowUp') jump(e); else if (k === 'ArrowDown') roll(e); else if (k === 'w' || k === 'W') S.joy = -1; else if (k === 's' || k === 'S') S.joy = 1; else if (k === 'Shift') setRun(true); else if (k === 'e' || k === 'E' || k === 'Enter') use(e); };
  const ku = e => { if (e.key === 'Shift') setRun(false); if (e.key === ' ' || e.key === 'ArrowUp') jumpUp(); if ('wWsS'.includes(e.key) && jid == null) S.joy = 0; };
  addEventListener('keydown', kd); addEventListener('keyup', ku); c.onStop(() => { removeEventListener('keydown', kd); removeEventListener('keyup', ku); });
  const hit = (m, back, st) => { if (S.eff === 'shield') { S.eff = ''; S.effT = 0; say('🛡 보호막이 막아 줬어요!', '#7fe7ff', 1.2); TB.tone(990, .1); send(); return false; }
    S.stun = st; S.combo = 0; S.v = 0; S.air = 0; S.roll = 0; S.pend = null; S.d = Math.max(0, S.d - back); say(m, '#ffb3b3'); try { navigator.vibrate && navigator.vibrate([70, 40, 70]); } catch (e) {} TB.tone(170, .25); send(); return true; };
  const okFor = rq => rq === 'roll' ? S.roll > 0 : rq === 'jump2' ? S.air > 0 && S.ah >= 2 : S.air > 0;
  const clear = (o, rq, z) => { S.cleared = 1; S.combo++; best = Math.max(best, S.combo); say(rq === 'jump2' ? `2단 점프 성공! ${S.combo}콤보` : rq === 'roll' ? (z.water ? `잠수 성공! ${S.combo}콤보` : `구르기 성공! ${S.combo}콤보`) : `나이스! ${S.combo}콤보`, '#9dffcf', .9); TB.tone(780 + S.combo * 20, .08, 0, .14); send(); };
  const failMsg = (rq, z) => rq === 'jump2' ? '꽈당! 높은 뜀틀은 점프 두 번!' : rq === 'roll' ? (z.water ? '꽈당! 튜브는 🤿 잠수!' : '쿵! 낮은 막대는 🔄 구르기!') : (S.roll > 0 ? '꽈당! 이건 점프로 넘어요!' : '꽈당! 장애물 앞에서 ⬆ 점프!');
  c.every(() => {
    const now = performance.now(), dt = Math.min(.05, (now - last) / 1000); last = now; if (c.paused() || done) return;
    const ct = clock(), z = zone();
    if (ct < 0) { if (pcv) TB.runDraw(pcv, RC, [{ k: 'me', name: '나', color: '#ffd23f', d: 0, me: 1, y: 0 }], ct, pcam); return; }
    t += dt; if (!sent0) { sent0 = 1; send(); }
    if (z.n !== lastZone) { lastZone = z.n; say(z.ic + ' ' + z.tip, '#ffd23f', 2.6); bR.querySelector('.bi').textContent = z.water ? '🏊' : '🏃'; bR.querySelector('.bs').textContent = z.water ? '헤엄 (꾹)' : '달리기 (꾹)'; bO.querySelector('.bi').textContent = z.water ? '🤿' : '🔄'; bO.querySelector('.bs').textContent = z.water ? '잠수' : '구르기'; send(); }
    if (S.effT > 0) { S.effT -= dt; if (S.effT <= 0) { S.effT = 0; S.eff = ''; send(); } }
    if (S.itT > 0) S.itT -= dt;
    // 옆으로 살짝: 입력 → 목표 속도, 속도는 서서히 따라가요
    { const vt = S.stun > 0 ? 0 : S.joy * 1.6 * sens; S.vy += (vt - S.vy) * Math.min(1, dt * (S.joy ? 7 : 12)); /* 손을 떼면 짧게 멈춰요 */ S.y += S.vy * dt; if (S.y < -1 || S.y > 1) { S.y = Math.max(-1, Math.min(1, S.y)); S.vy = 0; } if (Math.abs(S.y - (S.ySent || 0)) > .08 && now - (S.yAt || 0) > 120) { S.ySent = S.y; S.yAt = now; send(); } }
    if (S.stun > 0) { S.stun -= dt; if (S.stun <= 0) { S.stun = 0; send(); } }
    // 체력
    const moving = S.run && !S.ex && S.stun <= 0 && !S.fly && S.eff !== 'boost';
    if (moving) { S.st -= (z.water ? K.ST_SWIM : K.ST_RUN) * dt; if (S.st <= 0) { S.st = 0; S.ex = true; say('😮‍💨 지쳤어요! 걸으면서 체력 회복', '#ffd0a0', 1.6); send(); } }
    else { S.st = Math.min(100, S.st + K.ST_REG * dt); if (S.ex && S.st >= K.ST_WAKE) { S.ex = false; say('💪 다시 달릴 수 있어요!', '#9dffcf'); send(); } }
    const tv = target(); if (Math.abs(tv - S.vt) > .01) { S.vt = tv; send(); }
    if (S.fly) S.v = S.fly.v; else if (S.v < tv) S.v = Math.min(tv, S.v + K.UP * dt); else S.v = Math.max(tv, S.v - K.DOWN * dt);
    const pd = S.d; if (S.stun <= 0) S.d = Math.max(0, Math.min(FIN, S.d + S.v * dt));
    if (S.fly) { S.fly.left -= dt; if (S.fly.left <= 0) { S.d = S.fly.to; S.fly = null; S.air = 0; S.v = Math.min(S.v, target()); send(); } }
    // 점프 높이: 누르고 있는 동안 조금 더 높이·오래
    if (S.air > 0 && S.hold > 0 && S.jHeld && !S.dbl) { const k = Math.min(dt, S.hold); S.hold -= k; S.air += k * .9; S.ad += k * .9; S.ah = Math.min(1.3, S.ah + k * 2.2); if (S.hold <= 0) send(); }
    // 유예 중인 충돌: 0.1초 안에 맞는 동작을 하면 통과
    if (S.pend) { const o = S.pend.o, rq = TB.RUNREQ[o.type]; if (okFor(rq)) { S.pend = null; clear(o, rq, z); } else if ((S.pend.t -= dt) <= 0) { S.pend = null; if (hit(failMsg(rq, z), .2, K.STUN)) { S.d = o.x + .15; send(); } } }
    // 장애물: 길 폭 전체를 가로막아서 옆으로 움직여도 똑같이 만나요 (판정은 거리만 봐요)
    if (!S.fly && S.stun <= 0 && !S.pend) for (const o of RC.obs) { if (!(pd < o.x && S.d >= o.x)) continue; const rq = TB.RUNREQ[o.type];
      if (okFor(rq)) clear(o, rq, z); else S.pend = { o, t: .1 }; break; }
    // 컵케이크: 그림자 안에 있으면 맞아요 (멈추거나 빨리 지나가서 피해요)
    if (!S.fly && S.stun <= 0) for (const m of RC.met) { if (Math.abs(S.d - m.x) > 1.3) continue; const a2 = TB.runMet(m, ct - dt), b2 = TB.runMet(m, ct); if (a2.tau > 0 && b2.since <= dt + .001 && b2.since >= 0 && a2.tau < .2) { hit('💥 컵케이크! 빨간 그림자가 생기면 멈추거나 빨리 지나가요', 2.2, 1.2); break; } }
    // ? 상자: 높이가 맞아야 주워요 (자석이면 높이 상관없이)
    for (let i = 0; i < RC.items.length; i++) { const it = RC.items[i]; if (S.taken.has(i) || !(pd < it.x && S.d >= it.x)) continue; if (S.eff !== 'magnet' && Math.abs(it.y - S.y) > .7) { S.taken.add(i); continue; } S.taken.add(i); // 줍는 범위 넓힘 (.35 → .7)
      // 먹으면 바로 효과! (따로 [사용]을 누르지 않아도 돼요)
      S.item = it.k; S.pick = 1; S.pickI = IT(it.k)[1]; TB.tone(1200, .08); use(null, 1); }
    // 공중·구르기 시간
    if (S.air > 0 && !S.fly) { S.air -= dt; if (S.air <= 0) { S.air = 0; S.land = 1; S.rec = K.REC; if (!S.cleared && S.combo && !S.pend) { S.combo = 0; say('헛점프! 콤보 초기화', '#ffd0a0', .9); } S.ah = 1; send(); } }
    if (S.roll > 0) { S.roll -= dt; if (S.roll <= 0) { S.roll = 0; if (!S.cleared && S.combo && !S.pend) { S.combo = 0; say('헛구르기! 콤보 초기화', '#ffd0a0', .9); } send(); } }
    if (S.rec > 0) S.rec = Math.max(0, S.rec - dt);
    if (S.land > 0) S.land = Math.max(0, S.land - dt * 3); if (S.pick > 0) S.pick = Math.max(0, S.pick - dt * 1.4);
    if (S.buf > 0) { S.buf -= dt; if (S.air <= 0 && S.rec <= 0 && S.roll <= 0 && S.stun <= 0 && !S.fly) startJump(); }
    // 화면
    if (msgT > 0) { msgT -= dt; if (msgT <= 0) { msgE.textContent = S.ex ? '😮‍💨 체력 회복 중…' : z.tip; msgE.style.color = S.ex ? '#ffd0a0' : '#fff'; } }
    if (now - uiLast > 110) { uiLast = now; // 글자·막대는 0.1초마다만 바꿔요 (폰 부담 줄이기)
    [bR, bJ, bO].forEach(b => b.style.filter = S.stun > 0 ? 'grayscale(.7) brightness(.8)' : '');
    bR.style.opacity = S.ex ? .55 : 1;
    const stE = c.$('#rst'); stE.style.width = S.st + '%'; stE.style.background = S.ex ? '#ff5a5f' : S.st < 30 ? '#ffb020' : '#2fd18b';
    c.$('#rbar').style.width = (S.d / FIN * 100) + '%'; c.$('#rz').textContent = z.ic + ' ' + z.n; c.$('#rcb').textContent = '⚡' + S.combo; c.$('#rv').textContent = Math.floor(S.d) + 'm';
    { const k2 = S.eff || (S.itT > 0 ? S.it : ''), I = IT(k2); c.$('#rslot').textContent = k2 ? I[1] : '?'; c.$('#rslot').style.borderStyle = k2 ? 'solid' : 'dashed'; c.$('#rslot').style.borderColor = k2 ? '#ffd23f' : ''; c.$('#rin').textContent = k2 ? `${I[2]} 효과! ${I[3]}` : '? 상자를 먹으면 바로 효과가 나와요'; }
    c.$('#ref').textContent = S.eff ? `${IT(S.eff)[1]} ${IT(S.eff)[2]} ${S.effT.toFixed(1)}초 남음` : ' ';
    c.score(Math.floor(S.d), Math.floor(S.d) + 'm');
    }
    if (now - lastSend > 900) { lastSend = now; send(); }
    if (pcv) { const air = S.air > 0 ? Math.sin(Math.PI * (1 - S.air / (S.ad || K.AIR))) * S.ah : 0, O = others(), myk = TB.MYPID || 'me', all = [...O.map(o => o.k), myk].sort(), meP = { k: myk, name: '나', color: '#ffd23f', d: S.d, air, roll: S.roll > 0, fly: !!S.fly, sw: z.water && !S.air, ex: S.ex, stun: S.stun > 0, combo: S.combo, run: S.run, it: S.itT > 0 ? S.it : '', itA: S.itT > 0 ? S.itT / 1.6 : null, me: 1, y: S.y, ef: S.eff };
      const PP = [...O, meP]; PP.forEach(p => p.slot = slotOf(p.k, all)); [...PP].sort((a, b) => (b.done ? 1e9 : b.d) - (a.done ? 1e9 : a.d)).forEach((p, i) => p.rank = i + 1); if (O.length) c.$('#rv').textContent = `${meP.rank}위 / ${PP.length}명`;
      try { TB.runDraw(pcv, RC, PP, ct, pcam); } catch (e) { console.error(e); } } // 그림이 잘못돼도 결승 판정은 계속
    if (S.d >= FIN) { done = 1; send(); TB.tone(1046, .15); TB.tone(1568, .3, (TB.ac ? TB.ac.currentTime : 0) + .15); c.done(1000 + Math.max(0, Math.round(((c.D || 100) - t) * 12)), `${t.toFixed(1)}초 완주! (최고 ${best}콤보)`); }
  }, 16);
  if (window.__T) window.__T.run = { S, RC, jump, jumpUp, roll, use, setRun };
  c.time(100, () => c.done(Math.floor(S.d), Math.floor(S.d) + 'm (미완주)'));
} },
{ id: 'star', n: '한마음 별잡기', cat: '협동', icon: 'team', team: 1, kind: 'team', est: 4, dur: 40, d: '팀원 모두 폰을 기울이면 **큰 화면의 우리 팀 공**이 움직여요. **기울기가 안 되면 폰 화면의 원 안을 손가락으로 끌어도 돼요**. **힘을 모아 별을 먹고 폭탄은 피하기**. 팀마다 경기장이 따로 있어요. **5초 넘게 가만히 있는 팀원이 있으면 그 팀은 별 -1!**', run(c) {
  let tx = 0, ty = 0, src = '';
  c.ar.innerHTML = '<div class="bt sm" id="gp" style="padding:8px 18px;border-radius:14px;background:#262233">우리 팀</div><div class="joy" id="j"><i id="dot"></i></div><div class="msg" style="font-size:17px;line-height:1.5">👆 <b>위의 원 안을 손가락으로 끌어서</b> 움직여요. <b>큰 화면을 보세요!</b></div><button class="ghost sm" id="tl" hidden>📱 기울기로 조종하기 (센서 허용)</button><div class="bt sm" id="ts">별 0개</div>';
  /* 12/11 권한: 기울기는 학생이 버튼을 눌러 고를 때만 센서 허용을 물어요(아이폰). 안드로이드 등 허용이 필요 없는 폰은 바로 기울기도 돼요 */
  if (TB.tilt === 'ask') { const tl = c.$('#tl'); tl.hidden = false; tl.onclick = () => TB.askMotion().then(r => { tl.textContent = r === 'granted' ? '✅ 기울기 켜짐 (손가락도 돼요)' : '기울기가 꺼져 있어요 · 손가락으로 조종해요'; tl.disabled = true; }); } else if (TB.tilt !== 'denied') c.$('.msg').innerHTML = '📱 폰을 앞뒤·좌우로 <b>살짝</b> 기울이거나<br>👆 <b>위의 원 안을 손가락으로 끌어도</b> 움직여요. <b>큰 화면을 보세요!</b>';
  const cl = v => Math.max(-1, Math.min(1, v));
  const o = e => { if (e.gamma == null || src === 'p') return; src = 't'; tx = cl(e.gamma / 18); ty = cl((e.beta - 25) / 18); }; // 민감도 높임 (예전 30° → 18°만 기울여도 끝까지)
  addEventListener('deviceorientation', o); c.onStop(() => removeEventListener('deviceorientation', o));
  const j = c.$('#j'); const jm = e => { const r = j.getBoundingClientRect(); src = 'p'; tx = cl((e.clientX - r.left - r.width / 2) / (r.width / 2)); ty = cl((e.clientY - r.top - r.height / 2) / (r.height / 2)); };
  j.onpointerdown = e => { try { j.setPointerCapture(e.pointerId); } catch (er) {} jm(e); }; j.onpointermove = e => { if (e.buttons || e.pointerType === 'touch') jm(e); }; j.onpointerup = j.onpointercancel = () => { tx = 0; ty = 0; src = ''; };
  c.every(() => { c.$('#dot').style.transform = `translate(${tx * 60}px,${ty * 60}px)`; }, 50);
  c.every(() => c.send({ t: 'tilt', x: +tx.toFixed(2), y: +ty.toFixed(2) }), 300);
  c.host = v => { if (v == null) return; if (typeof v === 'object') { if (v.name) { const g = c.$('#gp'); g.textContent = v.name; g.style.background = v.color || '#262233'; } if (v.n != null) c.$('#ts').textContent = '별 ' + v.n + '개'; } else c.$('#ts').textContent = '별 ' + v + '개'; };
  c.time(40, () => {});
} },
{ id: 'oe', n: '홀짝 계산기', cat: '두뇌', icon: 'brain', kind: 'brain', est: 3, dur: 30, d: '계산 결과가 **홀수인지 짝수인지** 빠르게 고르기. 틀리면 -1', run(c) {
  let s = 0, r = 0, st = 0, ok = 0, ng = 0, last = '';
  TB.shell(c, `계산 결과가 <b style="color:#ff5a5f">홀수</b>인지 <b style="color:#3d8bff">짝수</b>인지 골라요 · 틀리면 -1 · 5연속마다 +1`,
    `<style>/* 🧮 12/11 그림 고도화(홀짝 계산기): 계산기 몸체 + 초록 액정. 홀·짝 키는 점 무늬(홀 = 짝이 안 맞는 3개, 짝 = 2개씩 2줄)로도 구별해요 */
      .oe-calc{width:100%;max-width:420px;padding:14px 14px 10px;border-radius:22px;background:linear-gradient(160deg,#3b4052,#23262f);box-shadow:inset 0 2px 0 #ffffff22,0 10px 20px #0007;box-sizing:border-box}
      .oe-lcd{border-radius:12px;padding:8px 12px 6px;background:linear-gradient(#b9d4a4,#9dbb86);box-shadow:inset 0 3px 6px #0005,inset 0 0 0 2px #6e8a5a;color:#1f2b18;text-align:right}
      .oe-lcd #pv{font:800 12px 'Gothic A1';color:#3b5230;min-height:1.3em;text-align:left;margin:0}
      .oe-lcd #q{font:400 clamp(36px,11vw,60px)/1.15 'Black Han Sans';color:#1f2b18;text-shadow:2px 2px 0 #1f2b1822;letter-spacing:.02em}
      .oe-key{position:relative;min-height:118px!important;border-radius:16px!important;color:#fff;font:400 44px 'Black Han Sans'!important;box-shadow:0 7px 0 var(--sh),0 10px 14px #0006!important;transition:transform .06s,box-shadow .06s}
      .oe-key:active{transform:translateY(5px);box-shadow:0 2px 0 var(--sh),0 4px 8px #0006!important}
      .oe-dots{display:flex;gap:6px;justify-content:center;margin:2px 0 4px}.oe-dots i{width:10px;height:10px;border-radius:50%;background:#fff;box-shadow:0 1px 0 #0004}
    </style><div class="oe-calc"><div class="oe-lcd"><div class="gs-sub" id="pv">&nbsp;</div><div class="bt" id="q" style="position:relative">&nbsp;</div></div></div><span class="gs-badge" id="stb" style="position:static" hidden></span>
     <div class="opts" id="op" style="width:100%"><button class="oe-key" data-v="1" style="background:linear-gradient(#ff7378,#e8434a);--sh:#9e2027">홀<span class="oe-dots"><i></i><i></i><i></i></span><small style="display:block;font:800 13px 'Gothic A1'">1·3·5·7·9</small></button><button class="oe-key" data-v="0" style="background:linear-gradient(#5a9dff,#2c74e6);--sh:#173f8a">짝<span class="oe-dots" style="display:grid;grid-template-columns:repeat(2,10px);width:max-content;margin:2px auto 4px"><i></i><i></i><i></i><i></i></span><small style="display:block;font:800 13px 'Gothic A1'">0·2·4·6·8</small></button></div>
     <div class="gs-sub" id="m">점수 0</div>`);
  const q = () => { const mx = [10, 20, 50][c.lv - 1], a = 1 + c.ri(mx), b = 1 + c.ri(mx), m = c.ri(c.lv === 3 ? 3 : 2); let v, t; if (m === 0) { v = a + b; t = `${a} + ${b}`; } else if (m === 1) { v = a * b; t = `${a} × ${b}`; } else { const e = 1 + c.ri(9); v = a + b * e; t = `${a} + ${b} × ${e}`; } r = v % 2; last = `${t} = ${v}`; c.$('#q').textContent = t; c.$('#q').animate([{ transform: 'scale(.85)', opacity: .3 }, { transform: 'scale(1)', opacity: 1 }], 160); };
  c.$('#op').onpointerdown = e => { const b = e.target.closest('button'); if (!b || c.paused()) return;
    if (+b.dataset.v === r) { s++; st++; ok++; if (st % 5 === 0) { s++; c.fb(`🔥 ${st}연속! +1 보너스`, 'gold'); } else c.fb('정답!', 'good'); c.$('#pv').textContent = '✔ ' + last; }
    else { s = Math.max(0, s - 1); st = 0; ng++; c.fb(`땡! ${last} → ${r ? '홀수' : '짝수'}`, 'bad'); c.$('#pv').textContent = '✘ ' + last; b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); }
    const sb = c.$('#stb'); sb.hidden = st < 2; sb.textContent = `🔥 ${st}연속`; c.$('#m').textContent = `점수 ${s} · 정답 ${ok} · 오답 ${ng}`; c.score(s, s + '점'); q(); };
  q(); c.time(30, () => c.done(s, s + '점'));
} },
{ id: 'lr', n: '왼쪽 오른쪽', cat: '두뇌', icon: 'brain', kind: 'brain', est: 3, dur: 30, d: '**넌센스 퀴즈**와 **쉬운 상식** 문제! **정답이 있는 쪽(왼쪽·오른쪽)을 빠르게 누르기**. **"반대로!"가 뜨면 반대쪽**을 눌러요. 틀리면 -1점에 **0.5초 동안 못 눌러요** (막 누르기 금지!)', run(c) {
  let s = 0, cur = null, rev = 0, st = 0, t = 0, k = 0; const all = c.shuf(TB.LR);
  TB.shell(c, `정답이 있는 쪽을 눌러요${c.lv > 1 ? ' · <b style="color:#ffd23f">「반대로!」가 뜨면 반대쪽</b>' : ''} · 틀리면 -1, 0.5초 멈춤`,
    `<style>/* ⬅️➡️ 12/11 그림 고도화(왼쪽 오른쪽): 퀴즈쇼 무대. 문제는 조명 받는 큰 카드, 답 버튼은 화살표 모양 발판. '반대로!'면 발판의 화살표가 뒤집혀요 */
      #q{background:linear-gradient(#2e2748,#1c1830)!important;box-shadow:inset 0 0 0 2px #ffd23f55,0 0 0 6px #ffd23f14,0 10px 18px #0007;position:relative}
      #q::before{content:'';position:absolute;left:10%;right:10%;top:-10px;height:6px;border-radius:3px;background:repeating-linear-gradient(90deg,#ffd23f 0 8px,#fff7 8px 16px)}
      #op button{position:relative;border-radius:16px!important;box-shadow:0 7px 0 #0006,inset 0 2px 0 #ffffff44}
      #op button::after{content:'';position:absolute;top:8px;width:30px;height:22px;background:#ffffffcc;transition:transform .25s}
      #op button[data-v="0"]::after{left:10px;clip-path:polygon(0 50%,45% 0,45% 30%,100% 30%,100% 70%,45% 70%,45% 100%)}
      #op button[data-v="1"]::after{right:10px;clip-path:polygon(100% 50%,55% 0,55% 30%,0 30%,0 70%,55% 70%,55% 100%)}
      #op.rev button::after{transform:scaleX(-1)}
      #rv.rv{color:#ffd23f!important;text-shadow:0 0 14px #ffd23f88}
    </style><div id="rv" style="min-height:1.5em;font:400 clamp(26px,8vw,40px) 'Black Han Sans';color:#2fd18b;transition:transform .2s">${c.lv > 1 ? '원래대로' : '&nbsp;'}</div>
     <div class="qq" id="q" style="width:100%;font:800 clamp(22px,6vw,30px) 'Gothic A1';text-align:center;min-height:3.4em;display:grid;place-items:center;padding:12px;border-radius:18px;line-height:1.45"></div>
     <div class="opts" id="op" style="width:100%"><button data-v="0" style="background:linear-gradient(#ff7378,#e8434a);color:#fff;min-height:130px;font:400 clamp(20px,5.5vw,28px) 'Black Han Sans'"></button><button data-v="1" style="background:linear-gradient(#5a9dff,#2c74e6);color:#fff;min-height:130px;font:400 clamp(20px,5.5vw,28px) 'Black Han Sans'"></button></div>
     <div class="gs-sub" id="sc">점수 0</div>`);
  const q = () => { const it = all[k++ % all.length], sw = c.ri(2); cur = { a: sw }; c.$('#q').textContent = it[0]; const bs = c.ar.querySelectorAll('#op button'); bs[0].textContent = '← ' + (sw ? it[2] : it[1]); bs[1].textContent = (sw ? it[1] : it[2]) + ' →'; };
  let frz = 0; const ans = v => { if (c.paused() || frz || !cur) return; const ok = (v === cur.a) !== !!rev; if (ok) { s++; st++; if (st % 5 === 0) c.fb(`🔥 ${st}연속 정답!`, 'gold'); else c.fb(rev ? '반대로 정답!' : '정답!', 'good'); } else { s--; st = 0; c.fb(rev ? '땡! 지금은 반대쪽이에요 · 0.5초 멈춤' : '땡! -1 · 0.5초 멈춤', 'bad'); } c.score(s, s + '점'); c.$('#sc').textContent = `점수 ${s}` + (st > 1 ? ` · ${st}연속` : '');
    if (ok) { q(); return; } frz = 1; navigator.vibrate && navigator.vibrate(80); const op = c.$('#op'); op.style.opacity = '.35'; op.style.filter = 'grayscale(1)'; c.after(() => { frz = 0; op.style.opacity = ''; op.style.filter = ''; q(); }, 500); };
  c.$('#op').onpointerdown = e => { const b = e.target.closest('button'); if (b) ans(+b.dataset.v); };
  const kd = e => { if (e.key === 'ArrowLeft') ans(0); if (e.key === 'ArrowRight') ans(1); }; document.addEventListener('keydown', kd); c.onStop(() => document.removeEventListener('keydown', kd));
  if (c.lv > 1) c.every(() => { t++; if (t % (c.lv === 3 ? 6 : 9) === 0) { rev = !rev; const e = c.$('#rv'); e.textContent = rev ? '🔄 반대로!' : '원래대로'; e.style.color = rev ? '#ffd23f' : '#2fd18b'; c.$('#q').style.outline = rev ? '3px solid #ffd23f' : ''; c.$('#op').classList.toggle('rev', !!rev); e.classList.toggle('rv', !!rev); if (!TB.calm) e.animate([{ transform: 'scale(1.4)' }, { transform: 'scale(1)' }], 300); TB.tone(rev ? 520 : 780, .1); } }, 1000);
  q(); c.time(30, () => c.done(s, s + '점'));
} },
{ id: 'bal', n: '색깔 풍선', u: '점', cat: '순발력', icon: 'tap', kind: 'speed', est: 3, dur: 25, d: '풍선에 쓰인 **글자 뜻 말고 글자 색**을 보세요! 지시한 **색깔 글씨만 터뜨리기**. 틀리면 -1, **5연속 성공마다 +1**. **5초마다 속도 UP!** 풍선이 점점 빨라지고 많아져요', run(c) {
  const C = [['빨강', '#ff3b30'], ['파랑', '#2f7bff'], ['노랑', '#f5b800'], ['초록', '#18b86a'], ['보라', '#9b4dff']]; let s = 0, ok = 0, bad = 0, stk = 0, tg = c.ri(5), t = 0, seq = 0; const BL = [];
  c.ar.innerHTML = '<div id="tg" style="position:absolute;top:0;left:0;right:0;z-index:50;text-align:center;border-radius:16px;padding:10px 6px;font:400 clamp(28px,8vw,44px) \'Black Han Sans\';color:#fff;box-shadow:0 4px 0 #0006;pointer-events:none;text-shadow:0 2px 0 #0005;transition:background .2s"></div>'; c.ar.style.overflow = 'hidden'; c.ar.style.touchAction = 'none';
  // 지시를 한눈에: 띠 전체를 그 색으로 칠하고, 그 색 글씨 풍선 견본을 보여 주고, 게임판 테두리도 그 색으로
  const st = () => { const col = C[tg][1]; c.$('#tg').style.background = col; c.ar.style.boxShadow = `inset 0 0 0 6px ${col}`; c.ar.style.borderRadius = '18px';
    c.$('#tg').innerHTML = `<span style="display:inline-grid;place-items:center;width:1.9em;height:2.1em;vertical-align:middle;margin-right:.3em;border-radius:50% 50% 46% 46%;background:#fff;color:${col};font-size:.62em;box-shadow:0 3px 0 #0003">가</span>${C[tg][0]} 글씨만 터뜨려요!<div style="font:800 clamp(13px,3.4vw,16px) 'Gothic A1';opacity:.92;margin-top:2px">글자 뜻 말고 <u>글자 색</u>을 봐요</div>`; };
  st(); c.every(() => { let n; do { n = c.ri(5); } while (n === tg); tg = n; st(); c.$('#tg').animate([{ transform: 'scale(1.15)' }, { transform: 'scale(1)' }], 300); }, [8000, 6500, 5000][c.lv - 1]);
  /* 풍선은 스크립트로 올려요 (CSS 애니메이션은 '동작 줄이기' 설정이면 멈춰서 풍선이 안 올라왔어요).
     누르기는 판 전체에서 한 번만 받아, 손가락 아래 맨 위 풍선 하나만 터뜨려요 (겹친 풍선이 같이 터지지 않게) */
  const BW = 92, BH = 104;
  const spawn = () => { const AW = c.ar.clientWidth, AH = c.ar.clientHeight; const col = c.r() < .38 ? tg : c.ri(5); let word = c.ri(5); if (word === col && c.r() < .8) word = (word + 1 + c.ri(4)) % 5;
    const dur = Math.max(.85, ((4.4 - c.lv * .3) + c.r() * .9) * Math.pow(.86, Math.floor(t / 5))), nL = Math.max(1, Math.floor(AW / (BW + 6)));
    // 겹치지 않게: 아직 아래쪽(판의 아래 45%)에 있는 풍선이 쓰는 줄은 피하고 빈 줄에 띄워요
    const busy = new Set(BL.filter(q => !q.gone && q.y > AH * .72).map(q => q.l)), free = [...Array(nL).keys()].filter(l => !busy.has(l));
    if (!free.length) return; const ln = free[c.ri(free.length)], bx = nL > 1 ? Math.floor(ln * (AW - BW) / (nL - 1)) : Math.floor((AW - BW) / 2);
    const b = document.createElement('div'); b.className = 'bal'; b.setAttribute('aria-label', C[col][0] + ' 글씨 ' + C[word][0]);
    b.style.cssText += `animation:none;bottom:auto;top:0;left:0;display:grid;place-items:center;pointer-events:none;background:radial-gradient(circle at 35% 30%,#fff,#e9e6f2);width:${BW}px;height:${BH}px;font:400 30px 'Black Han Sans';color:${C[col][1]};box-shadow:0 4px 0 #0003;z-index:${2 + (seq % 40)}`;
    b.textContent = C[word][0]; c.ar.appendChild(b);
    const q = { b, l: ln, x: bx, y: AH + 6, v: (AH + BH + 20) / dur, col, z: ++seq, gone: 0 }; b.style.transform = `translate(${q.x}px,${q.y}px)`; BL.push(q); };
  const pop = (q, e) => { q.gone = 1; const good = q.col === tg; if (good) { s++; ok++; stk++; if (stk % 5 === 0) { s++; TB.tone(1200, .08); } } else { s--; bad++; stk = 0; TB.vib(60); }
    c.score(s, `${s}점`); { const f = document.createElement('div'); f.className = 'gs-float'; f.style.cssText += `left:${q.x + 30}px;top:${q.y}px;color:${good ? '#2fd18b' : '#ff5a5f'};z-index:60`; f.textContent = good ? (stk % 5 === 0 ? '🔥+2' : '+1') : '-1'; c.ar.appendChild(f); setTimeout(() => f.remove(), 720); }
    const el = q.b; el.animate([{ transform: `translate(${q.x}px,${q.y}px) scale(1)`, opacity: 1 }, { transform: `translate(${q.x}px,${q.y}px) scale(1.5)`, opacity: 0 }], 180).onfinish = () => el.remove(); };
  c.ar.onpointerdown = e => { if (c.paused() || c.over()) return; const r = c.ar.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    let hit = null; for (const q of BL) if (!q.gone && px >= q.x && px <= q.x + BW && py >= q.y && py <= q.y + BH && (!hit || q.z > hit.z)) hit = q; // 손가락 아래 맨 위 풍선 하나
    if (hit) { e.preventDefault(); pop(hit, e); } };
  let acc = 0, lvUp = 0, last = performance.now(); c.every(() => { const nw = performance.now(), dt = Math.min(.05, (nw - last) / 1000); last = nw; if (c.paused()) return; t += dt; acc += dt;
    for (const q of BL) if (!q.gone) { q.y -= q.v * dt; if (q.y < -BH - 10) { q.gone = 1; q.b.remove(); } else q.b.style.transform = `translate(${q.x}px,${q.y}px)`; }
    for (let i = BL.length - 1; i >= 0; i--) if (BL[i].gone && !BL[i].b.isConnected) BL.splice(i, 1);
    const stg = Math.floor(t / 5); if (stg > lvUp) { lvUp = stg; const u = document.createElement('div'); u.textContent = '⚡ 속도 UP! ×' + (stg + 1); u.style.cssText = "position:absolute;left:0;right:0;top:40%;z-index:70;text-align:center;font:400 clamp(34px,10vw,56px) 'Black Han Sans';color:#ffd23f;text-shadow:0 4px 0 #0008;pointer-events:none"; c.ar.appendChild(u); u.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'scale(1.1)', opacity: 1, offset: .3 }, { transform: 'scale(1)', opacity: 0 }], 900).onfinish = () => u.remove(); TB.tone(880, .12); }
    if (acc > Math.max(.09, [.34, .28, .24][c.lv - 1] * Math.pow(.86, stg))) { acc = 0; spawn(); if (stg >= 1 && c.r() < .3 + stg * .1) spawn(); } }, 16);
  c.onStop(() => { c.ar.style.boxShadow = ''; });
  if (window.__T) window.__T.bal = { BL, get tg() { return tg; } };
  c.time(25, () => c.done(s, `${s}점 (정답 ${ok}·오답 ${bad})`));
} },
{ id: 'gugu', n: '구구단 릴레이', cat: '두뇌', icon: 'brain', kind: 'all', est: 3, dur: 30, d: '구구단 문제가 **무작위 단 순서로** 나와요 (2단 다음 5단처럼). **맞히면 +1, 틀리면 -1**(잠깐 멈춤). 맞혀야 다음 문제로! (**8개 단을 모두** 이어달리기) 끝나면 **정답률 보너스**: 많이 맞히고 정확할수록 더 받아요', run(c) {
  // 단 순서를 무작위로 (2단 다음 5단처럼), 한 단 안의 곱하는 수도 섞어요
  const DANS = c.shuf([2, 3, 4, 5, 6, 7, 8, 9]); let s = 0, w = 0, di = 0, dan = DANS[0], bi = 0, BS = c.shuf([1, 2, 3, 4, 5, 6, 7, 8, 9]), b = BS[0], st = 0, lockT = 0; const doneD = new Set();
  // 정답률 보너스: 맞힌 수에 비례 (1~2문제만 맞힌 높은 정답률은 보너스 거의 없음)
  const bonus = () => { const a = s / Math.max(1, s + w), r = a >= .95 ? .3 : a >= .85 ? .2 : a >= .7 ? .1 : 0; return s >= 5 ? Math.round(s * r) : 0; };
  const fin = extra => { const a = Math.round(s / Math.max(1, s + w) * 100), bn = bonus(), tot = s - w + bn + (extra || 0); c.done(tot, `${s}맞힘 ${w}틀림 · 정답률 ${a}%${bn ? ` (보너스 +${bn})` : ''}${extra ? ' · 완주' : ''}`); }; const t0 = performance.now(), PAL = ['#ff5a5f', '#3d8bff', '#ffb020', '#2fd18b', '#b36bff', '#ff4fa3', '#25c7e8', '#ff7a1a'];
  TB.shell(c, `<b style="color:#2fd18b">맞히면 +1</b> · <b style="color:#ff5a5f">틀리면 -1</b>(잠깐 멈춤) · 정확할수록 보너스`,
    `<style>/* 🏃 12/11 그림 고도화(구구단 릴레이): 붉은 육상 트랙. 단마다 한 구간, 지금 달리는 단은 바통을 들고, 통과한 단은 초록 깃발. 문제판은 경기장 전광판 */
      #track{padding:8px 8px 10px;border-radius:14px;background:linear-gradient(#c8553d,#a8432f);box-shadow:inset 0 2px 0 #ffffff33,inset 0 -3px 0 #0004;gap:3px!important;box-sizing:border-box;max-width:440px;position:relative}
      #track::after{content:'';position:absolute;left:8px;right:8px;bottom:5px;height:2px;background:repeating-linear-gradient(90deg,#fff9 0 10px,transparent 10px 18px)}
      #track span{position:relative;border-radius:6px!important;box-shadow:inset 0 0 0 1.5px #ffffff55}
      #track span.cur::before{content:'';position:absolute;left:50%;top:-9px;width:20px;height:7px;margin-left:-10px;border-radius:4px;background:linear-gradient(90deg,#ffd23f 0 33%,#fff 33% 66%,#ffd23f 66%);box-shadow:0 1px 0 #0005;animation:ggb .5s ease-in-out infinite alternate}
      #track span.ok::before{content:'⚑';position:absolute;top:-12px;left:50%;transform:translateX(-50%);font-size:12px;color:#2fd18b;text-shadow:0 1px 0 #0006}
      @keyframes ggb{to{transform:translateY(-2px) rotate(-8deg)}}
      .gg-board{width:100%;max-width:440px;padding:6px 0 2px;border-radius:16px;background:linear-gradient(#1d2333,#10131d);box-shadow:inset 0 0 0 2px #ffffff14,0 8px 16px #0006;text-align:center}
      .gg-board #q{color:#ffe58a;text-shadow:0 0 14px #ffd23f66}
      @media (prefers-reduced-motion:reduce){#track span.cur::before{animation:none}}
    </style><div style="display:flex;gap:4px;width:100%;justify-content:center;margin-top:8px" id="track">${[2, 3, 4, 5, 6, 7, 8, 9].map(d => `<span data-d="${d}" style="flex:1;max-width:44px;text-align:center;padding:5px 0;border-radius:8px;font:400 15px 'Black Han Sans';background:#262233;color:#a59fba">${d}단</span>`).join('')}</div>
     <div class="gs-meter" aria-hidden="true"><i id="pg" style="width:0"></i></div>
     <div class="gg-board"><div class="bt" id="q" style="font-size:clamp(44px,13vw,72px)"></div></div><div class="opts" id="o" style="width:100%"></div>`);
  const trk = () => c.ar.querySelectorAll('#track span').forEach(e => { const d = +e.dataset.d, on = doneD.has(d) || d === dan; e.style.background = doneD.has(d) ? '#2fd18b' : d === dan ? '#ffd23f' : '#7a2e22'; e.style.color = on ? '#16141d' : '#ffd9cc'; e.classList.toggle('cur', d === dan && !doneD.has(d)); e.classList.toggle('ok', doneD.has(d)); });
  const q = () => { const r = dan * b, set = new Set([r]); while (set.size < 4) { const x = r + (c.ri(2) ? 1 : -1) * (1 + c.ri(c.lv === 3 ? 3 : 9)); if (x > 0) set.add(x); } trk(); c.$('#pg').style.width = (bi / 9 * 100) + '%'; c.$('#q').textContent = `${dan} × ${b}`; const pal = c.shuf(PAL); c.$('#o').innerHTML = c.shuf([...set]).map((v, i) => `<button data-v="${v}" style="min-height:92px;background:${pal[i]};color:#fff;font:400 38px 'Black Han Sans';box-shadow:0 5px 0 #0004;text-shadow:0 2px 0 #0003">${v}</button>`).join(''); c.$('#o').dataset.r = r; };
  c.$('#o').onpointerdown = e => { const x = e.target.closest('button'); if (!x || c.paused() || performance.now() < lockT) return;
    if (x.dataset.v === c.$('#o').dataset.r) { s++; st++; bi++; TB.tone(700 + dan * 40, .05);
      if (bi > 8) { doneD.add(dan); const prev = dan; di++; bi = 0; BS = c.shuf([1, 2, 3, 4, 5, 6, 7, 8, 9]); if (di < DANS.length) { dan = DANS[di]; c.fb(`🎉 ${prev}단 통과! 이제 ${dan}단`, 'gold'); } } else c.fb(st >= 5 && st % 5 === 0 ? `🔥 ${st}연속 정답!` : '정답!', st % 5 === 0 ? 'gold' : 'good');
      b = BS[bi];
      if (di >= DANS.length) { const t = (performance.now() - t0) / 1000; fin(Math.round(Math.max(0, 60 - t))); return; } c.score(s - w, `${s - w}점`); q(); }
    else { w++; st = 0; lockT = performance.now() + 700; x.classList.remove('shake'); void x.offsetWidth; x.classList.add('shake'); x.style.opacity = '.35'; c.$('#o').style.opacity = '.55'; c.after(() => { c.$('#o').style.opacity = ''; }, 700); TB.vib(80); TB.tone(180, .15); c.fb('땡! -1 · 0.7초 멈춤', 'bad'); c.score(s - w, `${s - w}점`); } };
  q(); c.time(30, () => fin(0));
} },
{ id: 'num', n: '숫자 사냥', cat: '순발력', icon: 'grid', kind: 'speed', est: 3, dur: 60, d: '**1부터 순서대로** 최대한 빠르게 누르기! 틀린 숫자를 누르면 **+1초 벌칙**', run(c) {
  let nx = 1, pen = 0; const t0 = performance.now(), N = [9, 16, 25][c.lv - 1], cols = Math.sqrt(N);
  /* 🔭 12/11 그림 고도화: 미래형 탐색 보드. 숫자판은 빛나는 패널, 지금 찾을 숫자는 조준경 카드로 크게, 그다음 숫자는 작게.
     찾은 패널은 '잠김'(초록 체크)으로 어두워져 남은 숫자가 잘 보여요. 판정·벌칙·점수는 그대로예요 */
  TB.shell(c, `<b style="color:#ffd23f">1부터 ${N}까지 순서대로</b> 빠르게! · 틀린 숫자는 +1초 벌칙`,
    `<style>
      .nh-top{display:flex;align-items:center;gap:12px;width:min(100%,60vh);justify-content:space-between;padding:8px 10px 0;box-sizing:border-box}
      .nh-lock{width:clamp(70px,19vw,96px)!important}
      .nh-lock{position:relative;width:clamp(78px,22vw,104px);aspect-ratio:1;display:grid;place-items:center;border-radius:50%;background:radial-gradient(circle,#123a52 0,#0a1a2a 70%);box-shadow:0 0 0 2px #3fd0ff66,0 0 18px #3fd0ff33 inset}
      .nh-lock::before,.nh-lock::after{content:'';position:absolute;inset:-7px;border-radius:50%;border:2px solid transparent;border-top-color:#3fd0ff;border-bottom-color:#3fd0ff;animation:nhspin 4s linear infinite}
      .nh-lock::after{inset:6px;border-top-color:transparent;border-bottom-color:transparent;border-left-color:#ffd23f99;border-right-color:#ffd23f99;animation-duration:6s;animation-direction:reverse}
      .nh-lock b{font:400 clamp(40px,12vw,58px)/1 'Black Han Sans';color:#eafcff;text-shadow:0 0 12px #3fd0ffaa}
      .nh-lock small{position:absolute;top:-2px;left:50%;transform:translate(-50%,-100%);font:800 11px 'Gothic A1';color:#8fdcff;letter-spacing:.1em;white-space:nowrap}
      .nh-side{display:flex;flex-direction:column;gap:4px;align-items:flex-end;font:800 12px 'Gothic A1';color:#8fb4c9}
      .nh-side .nx2{font:400 22px 'Black Han Sans';color:#5f8aa3}
      .nh-tm{font:400 26px 'Black Han Sans';color:#eafcff;font-variant-numeric:tabular-nums;transition:color .2s}
      .nh-tm.pen{color:#ff6a6a;animation:nhpen .5s}
      .nh-board{width:min(100%,60vh);aspect-ratio:1;padding:10px;border-radius:18px;background:linear-gradient(#0d1b2b,#08111d);box-shadow:inset 0 0 0 1.5px #3fd0ff44,0 10px 24px #0007;
        background-image:linear-gradient(#3fd0ff10 1px,transparent 1px),linear-gradient(90deg,#3fd0ff10 1px,transparent 1px);background-size:22px 22px}
      .nh-board .cells{width:100%;height:100%;gap:8px}
      .nh-board .cells button{position:relative;border-radius:10px;border:1.5px solid #3fd0ff55;color:#d8f6ff;text-shadow:0 0 8px #3fd0ff88;
        background:linear-gradient(160deg,#1a3550,#0f2236 60%,#0b1a2a);box-shadow:inset 0 1px 0 #ffffff22,inset 0 -3px 0 #00000055;transition:transform .12s,background .2s,opacity .2s}
      .nh-board .cells button::before{content:'';position:absolute;inset:4px;border-radius:6px;pointer-events:none;
        background:linear-gradient(#7fe3ff,#7fe3ff) top left/8px 2px no-repeat,linear-gradient(#7fe3ff,#7fe3ff) top left/2px 8px no-repeat,linear-gradient(#7fe3ff,#7fe3ff) bottom right/8px 2px no-repeat,linear-gradient(#7fe3ff,#7fe3ff) bottom right/2px 8px no-repeat;opacity:.55}
      .nh-board .cells button:active{transform:scale(.94)}
      .nh-board .cells button.got{background:#0a1712;border-color:#2fd18b55;color:#2fd18b66;text-shadow:none;box-shadow:inset 0 0 0 1px #2fd18b22}
      .nh-board .cells button.got::before{opacity:0}
      .nh-board .cells button.got::after{content:'✓';position:absolute;right:5px;top:3px;font:900 12px 'Gothic A1';color:#2fd18b}
      .nh-board .cells button.bad{animation:nhbad .35s;border-color:#ff6a6a;color:#ffb0b0}
      .nh-bar{width:min(100%,60vh);display:grid;grid-template-columns:repeat(${N},1fr);gap:2px;height:8px}
      .nh-bar i{border-radius:2px;background:#ffffff14}.nh-bar i.on{background:linear-gradient(#5fe0ff,#25a7d8);box-shadow:0 0 6px #3fd0ff88}
      @keyframes nhspin{to{transform:rotate(360deg)}} @keyframes nhpen{0%{transform:scale(1.25)}100%{transform:scale(1)}}
      @keyframes nhbad{0%,100%{transform:translateX(0)}25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}
      @media (prefers-reduced-motion:reduce){.nh-lock::before,.nh-lock::after{animation:none}}
    </style>
    <div class="nh-top"><div class="nh-lock"><small>TARGET</small><b id="nx">1</b></div><div class="nh-side"><span>그다음 <span class="nx2" id="nx2">2</span></span><span class="nh-tm" id="tm">0.0초</span></div></div>
    <div class="nh-board"><div class="cells" id="g" style="grid-template-columns:repeat(${cols},1fr)">${c.shuf([...Array(N)].map((_, i) => i + 1)).map(n => `<button data-n="${n}" style="font:400 clamp(22px,7vw,34px) 'Black Han Sans';min-height:0">${n}</button>`).join('')}</div></div>
    <div class="nh-bar" id="pg" aria-hidden="true">${'<i></i>'.repeat(N)}</div>`);
  c.every(() => { if (nx <= N) c.$('#tm').textContent = ((performance.now() - t0) / 1000 + pen).toFixed(1) + '초'; }, 100);
  const bars = [...c.ar.querySelectorAll('#pg i')];
  c.$('#g').onpointerdown = e => { const b = e.target.closest('button'); if (!b || c.paused() || b.dataset.got) return;
    if (+b.dataset.n === nx) { b.dataset.got = 1; b.classList.add('got'); if (!TB.calm) b.animate([{ boxShadow: '0 0 0 0 #2fd18bcc' }, { boxShadow: '0 0 0 12px #2fd18b00' }], 320); c.score(nx, nx + '/' + N); if (bars[nx - 1]) bars[nx - 1].classList.add('on');
      if (nx === Math.ceil(N / 2)) c.fb('절반 왔어요!', 'good'); if (nx++ === N) { const s = (performance.now() - t0) / 1000 + pen; c.fb(`🏁 완료! ${s.toFixed(2)}초`, 'gold'); c.done(60000 - s * 1000, s.toFixed(2) + '초' + (pen ? ` (벌칙 ${pen}초)` : '')); return; }
      c.$('#nx').textContent = nx; c.$('#nx2').textContent = nx < N ? nx + 1 : '끝'; if (!TB.calm) c.$('#nx').animate([{ transform: 'scale(1.35)', opacity: .4 }, { transform: 'scale(1)', opacity: 1 }], 220); }
    else { pen++; c.fb(`${nx}번을 찾아요 · 벌칙 +${pen}초`, 'bad'); b.classList.remove('bad'); void b.offsetWidth; b.classList.add('bad'); const tm = c.$('#tm'); tm.classList.remove('pen'); void tm.offsetWidth; tm.classList.add('pen'); } };
  c.time(60, () => c.done(0, '시간 초과'));
} },
{ id: 'flash', n: '반짝 기억', u: '단계', cat: '두뇌', icon: 'grid', kind: 'brain', est: 4, dur: 90, d: '가운데에 **모양이 하나씩 반짝**여요. **나온 순서 그대로** 아래 모양 버튼을 누르기! 단계마다 **하나씩 늘고 더 빨라져요**. 틀리면 끝!', run(c) {
  const SH = [['●', '#ff5a5f'], ['▲', '#ffb020'], ['■', '#2fd18b'], ['★', '#ffd23f'], ['♥', '#ff4fa3'], ['◆', '#3d8bff'], ['✚', '#b36bff'], ['☾', '#25c7e8']], n = [5, 6, 8][c.lv - 1];
  let seq = [], k = 0, lock = 1, stage = 0;
  TB.shell(c, `가운데 모양을 <b style="color:#ffd23f">순서대로 외웠다가</b> 아래 버튼을 똑같이 눌러요 · 틀리면 끝`,
    `<div class="gs-sub" id="m">&nbsp;</div><div id="sh" style="width:min(42vw,190px);aspect-ratio:1;border-radius:28px;background:#262233;display:grid;place-items:center;font-size:min(28vw,120px);line-height:1;box-shadow:inset 0 -8px 0 #0003;transition:box-shadow .2s"></div><div id="dots" style="display:flex;gap:6px;justify-content:center;min-height:14px;flex-wrap:wrap"></div><div class="opts" id="o" style="grid-template-columns:repeat(${n > 6 ? 4 : 3},1fr);width:100%">${SH.slice(0, n).map(([g, col], i) => `<button data-i="${i}" style="font-size:44px;color:${col};background:#1f1b2e;border:3px solid ${col}55;min-height:72px">${g}</button>`).join('')}</div>`);
  const shE = c.$('#sh'), bs = [...c.ar.querySelectorAll('#o button')];
  const dots = () => { c.$('#dots').innerHTML = seq.map((_, i) => `<i style="width:12px;height:12px;border-radius:50%;background:${i < k ? '#2fd18b' : '#ffffff33'}"></i>`).join(''); };
  const show = (i, ms) => { const [g, col] = SH[i]; shE.textContent = g; shE.style.color = col; if (!TB.calm) shE.animate([{ transform: 'scale(.6)', opacity: .2 }, { transform: 'scale(1.08)', opacity: 1, offset: .35 }, { transform: 'scale(1)', opacity: 1 }], ms * .6); TB.tone(400 + i * 70, .12); c.after(() => { if (shE.textContent === g) shE.textContent = ''; }, ms * .8); };
  const round = () => { stage++; let nx; do { nx = c.ri(n); } while (seq.length && nx === seq[seq.length - 1] && c.r() < .7); seq.push(nx); k = 0; lock = 1; dots(); bs.forEach(b => b.style.opacity = '.45'); shE.style.boxShadow = 'inset 0 -8px 0 #0003,0 0 0 4px #ffd23f';
    const gap = Math.max(320, 760 - stage * 45); c.$('#m').textContent = `${stage}단계 · ${seq.length}개`; c.fb('👀 잘 보세요!', '');
    seq.forEach((v, j) => c.after(() => show(v, gap), 400 + j * gap)); c.after(() => { lock = 0; shE.textContent = '?'; shE.style.color = '#ffffff55'; shE.style.boxShadow = 'inset 0 -8px 0 #0003,0 0 0 4px #2fd18b'; bs.forEach(b => b.style.opacity = '1'); c.fb('👉 나온 순서대로 누르세요!', 'good'); }, 400 + seq.length * gap); };
  const end = () => c.done(stage - 1, (stage - 1) + '단계 통과');
  c.$('#o').onpointerdown = e => { const b = e.target.closest('button'); if (!b || lock || c.paused()) return; const i = +b.dataset.i; b.animate([{ transform: 'scale(.9)' }, { transform: 'scale(1)' }], 160); show(i, 500);
    if (i === seq[k]) { k++; dots(); if (k === seq.length) { lock = 1; c.score(stage, stage + '단계'); c.fb(stage % 3 === 0 ? `🎉 ${stage}단계 통과! 기억력 대단해요` : `정답! ${stage}단계 통과`, stage % 3 === 0 ? 'gold' : 'good'); c.after(round, 800); } }
    else { lock = 1; c.fb('앗, 순서가 달라요! 정답: ' + seq.map(v => SH[v][0]).join(' '), 'bad'); b.classList.add('shake'); c.after(end, 1600); } };
  c.time(90, end); round();
} },
{ id: 'safe', n: '금고 열기', cat: '두뇌', icon: 'brain', kind: 'brain', est: 4, dur: 90, d: '**UP·DOWN 힌트**로 비밀번호를 **최소 시도**에 맞히기. 사람마다 번호가 달라요', run(c) {
  const mx = [99, 299, 999][c.lv - 1], sec = 1 + Math.floor(Math.random() * mx); let tr = 0, lo = 1, hi = mx; const t0 = performance.now();
  TB.shell(c, `1~${mx} 중 비밀번호를 찾아요 · <b style="color:#ffd23f">UP·DOWN 힌트</b>를 보고 범위를 반씩 줄이면 빨라요`,
    `<style>/* 🔐 12/11 그림 고도화(금고 열기): 금속 금고 문 + 숫자 다이얼. UP이면 다이얼이 오른쪽으로, DOWN이면 왼쪽으로 돌아가요. 열리면 문 안쪽이 보여요 */
      #lk{width:min(46vw,190px);aspect-ratio:200/170;filter:drop-shadow(0 8px 10px #0007)}#lk.open .sv-door{opacity:0;transition:opacity .4s}#lk.open .sv-open{opacity:1;transition:opacity .4s .1s}</style>
     <div id="lk" aria-hidden="true"><svg viewBox="0 0 200 170" width="100%" height="100%"><defs><radialGradient id="vd" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="#c9d1df"/><stop offset=".6" stop-color="#8a95a8"/><stop offset="1" stop-color="#4d5668"/></radialGradient><linearGradient id="vb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5c6577"/><stop offset="1" stop-color="#2d333f"/></linearGradient></defs>
<rect x="8" y="6" width="184" height="158" rx="16" fill="url(#vb)" stroke="#1d222b" stroke-width="3"/><rect x="20" y="18" width="160" height="134" rx="10" fill="#3a4150" stroke="#ffffff1a" stroke-width="2"/>
<g class="sv-door"><rect x="26" y="24" width="148" height="122" rx="9" fill="url(#vd)" stroke="#3a4150" stroke-width="2"/><circle cx="40" cy="38" r="3" fill="#5a6478"/><circle cx="160" cy="38" r="3" fill="#5a6478"/><circle cx="40" cy="132" r="3" fill="#5a6478"/><circle cx="160" cy="132" r="3" fill="#5a6478"/>
<circle cx="100" cy="85" r="40" fill="#2d333f" stroke="#e3e8f0" stroke-width="3"/><g id="svdial" style="transition:transform .5s cubic-bezier(.3,1.3,.6,1);transform-origin:100px 85px"><line x1="100" y1="49" x2="100" y2="59" stroke="#e3e8f0" stroke-width="2" transform="rotate(0 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(9 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(18 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(27 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(36 100 85)"/><line x1="100" y1="49" x2="100" y2="59" stroke="#e3e8f0" stroke-width="2" transform="rotate(45 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(54 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(63 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(72 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(81 100 85)"/><line x1="100" y1="49" x2="100" y2="59" stroke="#e3e8f0" stroke-width="2" transform="rotate(90 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(99 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(108 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(117 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(126 100 85)"/><line x1="100" y1="49" x2="100" y2="59" stroke="#e3e8f0" stroke-width="2" transform="rotate(135 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(144 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(153 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(162 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(171 100 85)"/><line x1="100" y1="49" x2="100" y2="59" stroke="#e3e8f0" stroke-width="2" transform="rotate(180 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(189 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(198 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(207 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(216 100 85)"/><line x1="100" y1="49" x2="100" y2="59" stroke="#e3e8f0" stroke-width="2" transform="rotate(225 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(234 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(243 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(252 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(261 100 85)"/><line x1="100" y1="49" x2="100" y2="59" stroke="#e3e8f0" stroke-width="2" transform="rotate(270 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(279 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(288 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(297 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(306 100 85)"/><line x1="100" y1="49" x2="100" y2="59" stroke="#e3e8f0" stroke-width="2" transform="rotate(315 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(324 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(333 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(342 100 85)"/><line x1="100" y1="49" x2="100" y2="55" stroke="#e3e8f0" stroke-width="1" transform="rotate(351 100 85)"/><circle cx="100" cy="85" r="24" fill="url(#vd)" stroke="#1d222b" stroke-width="2"/><rect x="97" y="62" width="6" height="16" rx="3" fill="#2d333f"/></g><path d="M100 41l-5-8h10z" fill="#ffd23f"/>
<rect x="150" y="70" width="14" height="30" rx="5" fill="#5a6478" stroke="#2d333f" stroke-width="2"/></g>
<g class="sv-open" opacity="0"><rect x="26" y="24" width="148" height="122" rx="9" fill="#1b1f27"/><rect x="40" y="96" width="120" height="40" rx="4" fill="#ffd23f"/><rect x="48" y="80" width="50" height="18" rx="3" fill="#f2b51f"/><rect x="104" y="84" width="44" height="14" rx="3" fill="#2fd18b"/><text x="100" y="62" text-anchor="middle" font-size="20" font-weight="900" fill="#ffd23f" font-family="sans-serif">OPEN!</text></g></svg></div><div class="bt" id="h" style="font-size:clamp(36px,11vw,54px)">?</div>
     <div style="width:100%;max-width:440px"><div style="display:flex;justify-content:space-between;font:800 14px 'Gothic A1';color:#a59fba"><span id="lo">1</span><span id="hi">${mx}</span></div><div style="position:relative;height:16px;background:#262233;border-radius:8px;overflow:hidden"><i id="rg" style="position:absolute;top:0;bottom:0;left:0;right:0;background:#2fd18b;border-radius:8px;transition:left .3s,right .3s"></i></div></div>
     <form id="f" class="row" style="justify-content:center;width:100%"><input class="ans" id="a" type="number" inputmode="numeric" min="1" max="${mx}" autocomplete="off" aria-label="비밀번호" placeholder="숫자" style="font-size:28px;max-width:180px"><button class="pri" style="min-height:60px">확인</button></form>
     <div class="gs-sub" id="m">시도 0번</div>`);
  const a = c.$('#a'); a.focus();
  c.$('#f').onsubmit = e => { e.preventDefault(); if (c.paused()) return; const v = +a.value; a.value = ''; a.focus(); if (!v || v < 1 || v > mx) { c.fb(`1~${mx} 사이로 입력해요`, 'bad'); return; } if (v < lo || v > hi) c.fb(`힌트 범위(${lo}~${hi}) 밖이에요`, 'bad');
    tr++; c.score(tr, tr + '번 시도'); c.$('#m').textContent = `시도 ${tr}번`;
    if (v === sec) { const s = (performance.now() - t0) / 1000; c.$('#h').textContent = sec; c.$('#lk').classList.add('open'); c.fb(`🎉 ${tr}번 만에 열었어요!`, 'gold'); c.done(1000 - (tr - 1) * 80 - s * 3, `${tr}번 만에 열림 (${s.toFixed(1)}초)`); }
    else { if (v < sec) lo = Math.max(lo, v + 1); else hi = Math.min(hi, v - 1); const h = c.$('#h'); h.textContent = v < sec ? `${v} ▲ UP` : `${v} ▼ DOWN`; h.style.color = v < sec ? '#ff5a5f' : '#3d8bff'; { const dl = c.$('#svdial'); dl._r = (dl._r || 0) + (v < sec ? 1 : -1) * (40 + (v % 7) * 12); dl.style.transform = `rotate(${dl._r}deg)`; } c.$('#lo').textContent = lo; c.$('#hi').textContent = hi; c.$('#rg').style.left = ((lo - 1) / mx * 100) + '%'; c.$('#rg').style.right = ((mx - hi) / mx * 100) + '%'; if (v >= lo - 1 && v <= hi + 1) c.fb(`범위 ${lo} ~ ${hi} · 가운데 ${Math.floor((lo + hi) / 2)}을 넣어 봐요`, ''); } };
  c.time(90, () => c.done(0, '시간 초과'));
} },
{ id: 'odd', n: '다른 색 찾기', cat: '관찰', icon: 'grid', kind: 'warm', est: 3, dur: 20, d: '혼자 **색이 살짝 다른 칸** 찾기. 찾으면 **+1**, 잘못 누르면 **-1**(잠깐 멈춤). 맞힐수록 칸이 늘고 차이가 작아져요', run(c) {
  let s = 0, wr = 0, t1 = performance.now(), lockT = 0; const pt = () => s - wr;
  TB.shell(c, `<b style="color:#ffd23f">혼자 색이 살짝 다른 칸</b>을 찾아요 · 찾으면 +1, <b style="color:#ff5a5f">잘못 누르면 -1</b>`,
    `<div class="gs-sub" id="m">1단계 · 2×2</div><div class="cells" id="g" style="width:min(100%,62vh);aspect-ratio:1"></div><div class="gs-meter" aria-hidden="true"><i id="lv" style="width:0"></i></div>`);
  const draw = () => { const n = Math.min(8, 2 + Math.floor(s / 2)), h = c.ri(360), l = 55, dl = Math.max([8, 7, 6][c.lv - 1], [26, 22, 16][c.lv - 1] - (s < 12 ? s * 1.1 : 13.2 + (s - 12) * .6)), o = c.ri(n * n), el = c.$('#g'); el.style.gridTemplateColumns = `repeat(${n},1fr)`; el.style.gap = n > 5 ? '4px' : '7px'; el.innerHTML = [...Array(n * n)].map((_, i) => `<button data-o="${i === o ? 1 : 0}" style="background:hsl(${h} 70% ${i === o ? l + dl : l}%);border:0;border-radius:${n > 5 ? 6 : 12}px;aspect-ratio:1;min-height:0" aria-label="칸"></button>`).join(''); c.$('#m').textContent = `${s + 1}번째 · ${n}×${n}`; c.$('#lv').style.width = Math.min(100, (26 - dl) / 23 * 100) + '%'; t1 = performance.now(); };
  c.$('#g').onpointerdown = e => { const b = e.target.closest('button'); if (!b || c.paused() || performance.now() < lockT) return;
    if (b.dataset.o === '1') { s++; const dt = (performance.now() - t1) / 1000; c.score(pt(), pt() + '점'); c.fb(dt < 1.2 ? `⚡ ${dt.toFixed(1)}초! 눈이 매서워요` : `찾았다! ${s}개`, dt < 1.2 ? 'gold' : 'good'); TB.tone(990, .06); draw(); }
    else { wr++; b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); c.fb('땡! 같은 색이에요 -1', 'bad'); lockT = performance.now() + 500; TB.vib(70); TB.tone(180, .12); c.score(pt(), pt() + '점'); } }; // 위치 알려 주기는 없어요
  draw(); c.time(20, () => c.done(pt(), `${s}개 찾음` + (wr ? ` · ${wr}번 틀림` : '')));
} },
{ id: 'cho', n: '초성 퀴즈', cat: '퀴즈', icon: 'quiz', kind: 'brain', est: 4, dur: 60, d: '**초성을 보고 단어 맞히기** (사자성어도 나와요). 몇 글자인지 바로 보이고, **4초 뒤 힌트**, **8초 뒤 두 번째 힌트**, **12초 뒤 첫 글자**, **18초 뒤 마지막 글자**가 열려요. 모르면 패스 (문제는 진행자가 바꿀 수 있어요)', run(c) {
  const base = Array.isArray(c.content) && c.content.length ? c.content : TB.WORDS; let s = 0, list = c.shuf(base), k = 0, ps = 0, no = 0, t0 = 0;
  TB.shell(c, `초성을 보고 <b style="color:#ffd23f">단어를 입력</b>해요 · <b style="color:#2fd18b">4초·8초 힌트</b> · 12초 첫 글자 · 18초 마지막 글자 · 모르면 패스`,
    `<style>/* 🔤 12/11 그림 고도화(초성 퀴즈): 글자 퍼즐 쇼 보드. 초성은 뒤집히는 나무 글자판, 열린 글자는 초록 판으로 뒤집혀요. 힌트는 쪽지 카드 */
      #q span{position:relative;background:linear-gradient(#f3e2c0,#d9bf8f)!important;border:0!important;color:#4a3420!important;box-shadow:0 5px 0 #8a6a3e,0 8px 10px #0006,inset 0 2px 0 #fff8;border-radius:10px!important}
      #q span.op{background:linear-gradient(#5fe3a1,#26b673)!important;color:#0c3a24!important;box-shadow:0 5px 0 #137a4a,0 8px 10px #0006;animation:chf .35s}
      #q span::after{content:'';position:absolute;left:6px;right:6px;top:50%;height:1px;background:#0000001a}
      @keyframes chf{from{transform:rotateX(90deg)}to{transform:none}}
      #hb{background:#fff7e0!important;color:#3b2c16;box-shadow:0 6px 12px #0006;transform:rotate(-.6deg);border-radius:6px!important}
      #hb b{color:#c2410c!important}#hb span{color:#7a6a50!important}
      @media (prefers-reduced-motion:reduce){#q span.op{animation:none}}
    </style><div style="display:flex;justify-content:space-between;width:100%;font:800 15px 'Gothic A1';color:#a59fba"><span id="no">1번 문제</span><span id="len"></span></div>
     <div id="q" style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap"></div>
     <div id="hb" style="width:100%;max-width:440px;background:#ffffff0d;border-radius:14px;padding:10px 12px;text-align:center;font:800 clamp(17px,4.6vw,21px) 'Gothic A1';line-height:1.5;min-height:3.2em;display:grid;place-items:center"></div>
     <div class="gs-meter" aria-hidden="true"><i id="hm" style="width:0;transition:width .2s linear"></i></div>
     <form id="f" class="row" style="justify-content:center;width:100%"><input class="ans" id="a" autocomplete="off" aria-label="정답" placeholder="정답 입력" style="font-size:24px;max-width:220px"><button class="pri" style="min-height:58px">정답</button><button type="button" class="ghost" id="ps" style="min-height:58px">패스</button></form>
     <div class="gs-sub" id="m">맞힌 단어 0개</div>`);
  const a = c.$('#a'); a.focus();
  const cur = () => list[k], word = () => cur().w, plain = () => word().replace(/\s/g, '');
  const tiles = (open1, openL) => { const w = word(), cs = [...TB.cho(w)], nL = cs.filter(ch => ch !== ' ').length; let wi = 0; c.$('#q').innerHTML = cs.map((ch, i) => { if (ch === ' ') return '<i style="width:12px"></i>'; const real = w[i], idx = wi++, show = (open1 && idx === 0) || (openL && nL >= 3 && idx === nL - 1) ? real : ch; return `<span class="${show !== ch ? 'op' : ''}" style="min-width:clamp(46px,13vw,64px);padding:6px 4px;font:400 clamp(32px,10vw,48px) 'Black Han Sans';text-align:center">${TB.esc(show)}</span>`; }).join(''); };
  const hintText = (two) => { const it = cur(); if (!it.h) return '💡 힌트가 없는 문제예요 · 곧 첫 글자가 나와요'; return '💡 힌트: <b style="color:#ffd23f">' + TB.esc(it.h) + '</b>' + (two && it.h2 ? '<br>💡 힌트 2: <b style="color:#ffd23f">' + TB.esc(it.h2) + '</b>' : ''); };
  let step = 0;
  const q = () => { if (k >= list.length) { list = c.shuf(base); k = 0; } no++; step = 0; t0 = performance.now(); tiles(false);
    c.$('#no').textContent = `${no}번 문제`; c.$('#len').textContent = `${plain().length}글자 단어${/\s/.test(word()) ? ' (띄어쓰기 있음)' : ''}`;
    c.$('#hb').innerHTML = '🤔 어떤 단어일까요? <span style="color:#a59fba">4초 뒤 힌트가 나와요</span>'; c.$('#hm').style.width = '0'; };
  // 시간에 따라 도움이 늘어나요: 4초 힌트 → 8초 두 번째 힌트 → 12초 첫 글자 → 18초 마지막 글자
  c.every(() => { if (c.over()) return; const e = (performance.now() - t0) / 1000; c.$('#hm').style.width = Math.min(100, e / 18 * 100) + '%';
    if (step < 1 && e >= 4) { step = 1; c.$('#hb').innerHTML = hintText(false); TB.tone(760, .06); }
    if (step < 2 && e >= 8) { step = 2; c.$('#hb').innerHTML = hintText(true); if (cur().h2) TB.tone(820, .06); }
    if (step < 3 && e >= 12) { step = 3; tiles(true); c.$('#hb').innerHTML = hintText(true) + '<br><span style="color:#2fd18b">첫 글자를 열어 줬어요!</span>'; }
    if (step < 4 && e >= 18) { step = 4; tiles(true, true); if (plain().length >= 3) c.$('#hb').innerHTML = hintText(true) + '<br><span style="color:#2fd18b">마지막 글자도 열어 줬어요!</span>'; } }, 200);
  c.$('#f').onsubmit = e => { e.preventDefault(); if (c.paused()) return; const v = a.value.replace(/\s/g, ''); if (!v) return;
    if (v === plain()) { s++; c.score(s, s + '개'); c.fb('정답! ' + word(), s % 5 === 0 ? 'gold' : 'good'); c.$('#m').textContent = `맞힌 단어 ${s}개 · 패스 ${ps}개`; TB.tone(990, .08); k++; q(); }
    else { c.fb(v.length !== plain().length ? `땡! ${plain().length}글자 단어예요` : '땡! 다시 생각해 봐요', 'bad'); a.classList.add('shake'); c.after(() => a.classList.remove('shake'), 300); }
    a.value = ''; a.focus(); };
  c.$('#ps').onclick = () => { ps++; c.fb('정답은 「' + word() + '」', ''); c.$('#m').textContent = `맞힌 단어 ${s}개 · 패스 ${ps}개`; k++; q(); a.focus(); };
  q(); c.time(60, () => c.done(s, s + '개'));
} },
{ id: 'quiz', n: '상식 퀴즈', cat: '퀴즈', icon: 'quiz', kind: 'tense', est: 5, dur: 60, d: '객관식·OX 상식 문제를 **최대한 많이 맞히기**. 틀리면 정답과 해설이 나와요', run(c) {
  const base = Array.isArray(c.content) && c.content.length ? c.content : TB.QUIZ, Q = c.shuf(base); let k = 0, s = 0, w = 0, lock = 0, st = 0;
  TB.shell(c, `문제를 읽고 <b style="color:#ffd23f">정답을 골라요</b> · 틀리면 정답과 해설을 보여 줘요`,
    `<style>/* 🎤 12/11 그림 고도화(상식 퀴즈): 차분한 퀴즈쇼 무대. 문제는 Q 배지가 달린 큰 카드, 보기는 번호 원판이 달린 발판, O·X는 동그라미·엑스 모양 */
      .qz-card{position:relative;width:100%;border-radius:20px;padding:26px 16px 18px!important;background:linear-gradient(#2b2a4a,#1b1a30)!important;box-shadow:inset 0 0 0 2px #7f8cff44,0 10px 18px #0007;text-align:center}
      .qz-card::before{content:'Q';position:absolute;top:-14px;left:50%;transform:translateX(-50%);width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font:400 18px 'Black Han Sans';color:#1b1a30;background:#ffd23f;box-shadow:0 3px 0 #0005}
      #o.one button{border-radius:999px!important;background:linear-gradient(#2c2a46,#201e34)!important;box-shadow:inset 0 0 0 1.5px #7f8cff44,0 4px 0 #0005;display:flex;align-items:center}
      #o.one button b{display:inline-grid;place-items:center;width:28px;height:28px;border-radius:50%;background:#ffd23f;color:#1b1a30!important;flex:none}
      #o.ox button{border-radius:22px!important;position:relative;box-shadow:0 6px 0 #0006,inset 0 2px 0 #ffffff44}
    </style><div style="display:flex;justify-content:space-between;width:100%;font:800 14px 'Gothic A1';color:#a59fba"><span id="no">1번 문제</span><span id="sc">✔ 0 · ✘ 0</span></div>
     <div class="qq qz-card" id="q" style="line-height:1.55"></div><div class="opts one" id="o" style="width:100%"></div><div class="gs-sub" id="x" style="min-height:2.6em;line-height:1.5">&nbsp;</div>`);
  const show = () => { const it = Q[k % Q.length], ox = it.w.length === 1 && /^[OX]$/.test(it.a); c.$('#no').textContent = `${k + 1}번 문제`; c.$('#q').textContent = it.q; const op = ox ? ['O', 'X'] : c.shuf([it.a, ...it.w]); c.$('#o').className = 'opts ' + (ox ? 'ox' : 'one'); c.$('#o').innerHTML = op.map((v, i) => `<button data-v="${TB.esc(v)}" style="min-height:${ox ? 110 : 60}px;${ox ? `font:400 48px 'Black Han Sans';color:#fff;background:${v === 'O' ? '#3d8bff' : '#ff5a5f'}` : 'text-align:left;padding:12px 16px'}">${ox ? (v === 'O' ? '<svg viewBox="0 0 60 60" width="56" height="56" aria-label="O"><circle cx="30" cy="30" r="20" fill="none" stroke="#fff" stroke-width="9"/></svg>' : '<svg viewBox="0 0 60 60" width="56" height="56" aria-label="X"><path d="M14 14L46 46M46 14L14 46" stroke="#fff" stroke-width="9" stroke-linecap="round"/></svg>') : `<b style="color:#ffd23f;margin-right:8px">${i + 1}</b>` + TB.esc(v)}</button>`).join(''); c.$('#x').textContent = ' '; };
  c.$('#o').onpointerdown = e => { const b = e.target.closest('button'); if (!b || lock || c.paused()) return; lock = 1; const it = Q[k % Q.length], ok = b.dataset.v === it.a;
    if (ok) { s++; st++; c.fb(st >= 3 ? `🔥 ${st}문제 연속 정답!` : '정답!', st >= 3 ? 'gold' : 'good'); TB.tone(990, .08); } else { w++; st = 0; c.fb('아쉬워요!', 'bad'); c.ar.querySelectorAll('#o button').forEach(x => { if (x.dataset.v === it.a) { x.style.background = '#2fd18b'; x.style.color = '#fff'; } }); }
    c.score(s, s + '문제'); c.$('#sc').textContent = `✔ ${s} · ✘ ${w}`; b.style.background = ok ? '#2fd18b' : '#ff4b3e'; b.style.color = '#fff';
    if (!ok) c.$('#x').textContent = '정답: ' + it.a + (it.x ? ' — ' + it.x : ''); else if (it.x) c.$('#x').textContent = it.x;
    c.after(() => { k++; lock = 0; show(); }, ok ? (it.x ? 1000 : 400) : 1700); };
  show(); c.time(60, () => c.done(s, `${s}문제 (정답률 ${Math.round(s / Math.max(1, s + w) * 100)}%)`));
} },
{ id: 'vs', n: '밸런스 게임', u: '점', cat: '눈치', icon: 'brain', kind: 'all', est: 3, dur: 116, fixDur: 116, noAuto: 1, d: '둘 중 하나를 골라요! 한 문제마다 **🗣️ 설득 11초**(교실에서 친구들을 내 편으로!) → **🤫 비밀 선택 5초**(폰에서 A·B, 한 번 고르면 못 바꿔요) → **📊 결과 3초**. **더 많은 사람이 고른 쪽에 서면 +1점** (동점이면 모두 +1). 단, 중간에 2문제는 **🔄 소수파 승리**: **적게 고른 쪽이 +1점**(문제 시작부터 미리 알려 줘요). 투표가 끝나기 전에는 비율을 숨겨요. 6문제', run(c) {
  // 고른 것은 서버에 저장하고, 다수파 점수도 서버가 계산해요. 폰은 고르기·결과 보여 주기만 해요 (점수를 보내지 않아요)
  if (!c.t0) { c.ar.innerHTML = '<div class="ar"><div style="font-size:64px">⚖️</div><h2>밸런스 게임은 연습 없이 바로 해요</h2><p class="msg">모두가 함께 골라야 하는 게임이라 본 게임에서 만나요!</p></div>'; c.time(3, () => c.done(0, '연습 없음')); return; }
  const V = TB.VOTE.vs, Q = TB.balQs(c.seedRaw, c.content), picks = {}; let my = 0, shown = {}, lastKey = '';
  c.ar.innerHTML = `<style>
    .vs-wrap{position:absolute;inset:4px 10px 8px;display:flex;flex-direction:column;gap:10px}
    .vs-top{flex:none;display:flex;justify-content:space-between;align-items:center;font:800 14px 'Gothic A1';color:#a59fba}
    .vs-ph{flex:none;display:flex;align-items:center;gap:12px;padding:10px 14px;border-radius:18px;background:linear-gradient(110deg,#2a2742,#191729);border:1px solid #ffffff1c}
    .vs-ring{flex:none;width:54px;height:54px;border-radius:50%;display:grid;place-items:center;font:400 22px 'Black Han Sans';background:conic-gradient(var(--pc) calc(var(--p)*1%),#ffffff14 0)}
    .vs-ring b{width:44px;height:44px;border-radius:50%;background:#191729;display:grid;place-items:center}
    .vs-ph h3{margin:0;font:400 21px/1.2 'Black Han Sans';word-break:keep-all}.vs-ph p{margin:2px 0 0;font:800 13px/1.35 'Gothic A1';color:#c8c3d8;word-break:keep-all}
    .vs-o{flex:1 1 0;min-height:0;width:100%;border-radius:22px;color:#fff;font:400 clamp(20px,6vw,28px)/1.3 'Black Han Sans';padding:10px 14px;position:relative;overflow:hidden;word-break:keep-all;border:3px solid transparent;transition:transform .15s,opacity .3s,filter .3s;display:flex;flex-direction:column;align-items:center;justify-content:center}
    .vs-o small{display:block;font:800 13px 'Gothic A1';opacity:.85;margin-bottom:4px}.vs-o .bar{position:absolute;left:0;right:0;bottom:0;background:#ffffff33;transition:height .9s cubic-bezier(.2,.8,.2,1)}
    .vs-o.lock{filter:saturate(.35) brightness(.7)}.vs-o.live{animation:vsp 1s infinite}.vs-o.mine{border-color:#ffd23f;box-shadow:0 0 0 3px #ffd23f55}
    @keyframes vsp{0%,100%{transform:scale(1)}50%{transform:scale(1.015)}}
    .vs-vs{flex:none;text-align:center;font:400 24px 'Black Han Sans';color:#ffd23f;margin:-4px 0}
    .vs-fb{flex:none;min-height:1.4em;text-align:center;font:400 18px 'Black Han Sans'}
  </style><div class="vs-wrap"><div class="vs-top"><span id="bno">⚖️ 1 / ${V.R}</span><span id="bsc">내 점수 0</span></div>
    <div class="vs-ph"><div class="vs-ring" id="bring" style="--p:100;--pc:#ffd23f"><b id="bsec">-</b></div><div><h3 id="bh">준비</h3><p id="bp"></p></div></div>
    <button id="bA" class="vs-o" style="background:linear-gradient(160deg,#4a95ff,#2b5fd6)"></button><div class="vs-vs">VS</div><button id="bB" class="vs-o" style="background:linear-gradient(160deg,#ff8a3d,#e0570f)"></button>
    <div class="vs-fb" id="bfb"></div></div>`;
  const bA = c.$('#bA'), bB = c.$('#bB'), fb = (t, col) => { const e = c.$('#bfb'); e.textContent = t; e.style.color = col || '#fff'; };
  const MIN = TB.balMin(c.seedRaw), isMin = r => MIN.includes(r);
  const paint = (r, ph) => { const q = Q[r] || ['', ''], T = ph === 'show' && TB.BALT && TB.BALT.sid === c.sid && Array.isArray(TB.BALT.t) && TB.BALT.t[r], W = T ? TB.balWin(T, isMin(r)) : null;
    [[bA, 0], [bB, 1]].forEach(([b, k]) => { const mine = picks[r] === k, tot = T ? Math.max(1, T[0] + T[1]) : 1, win = T && (W === -1 || W === k);
      b.className = 'vs-o' + (ph === 'talk' ? ' lock' : '') + (ph === 'vote' && picks[r] == null ? ' live' : '') + (mine ? ' mine' : ''); b.style.opacity = T && !win ? '.45' : picks[r] != null && !mine && ph === 'vote' ? '.5' : '1';
      b.innerHTML = `<small>${k ? 'B' : 'A'}${mine ? ' · 🔒 내 선택' : ''}${T && win ? (isMin(r) ? ' · 🔄 소수 승' : ' · 👑 다수') : ''}</small>${TB.esc(q[k])}${T ? `<div style="font:800 16px 'Gothic A1';margin-top:6px;position:relative">${T[k]}명 · ${Math.round(T[k] / tot * 100)}%</div><div class="bar" style="height:${Math.round(T[k] / tot * 100)}%"></div>` : ''}`; }); };
  const choose = k => { if (c.paused()) return; const P = TB.votePh('vs', (c.now() - c.t0) / 1000); if (P.ph === 'talk') { fb('🗣️ 지금은 설득 시간! 곧 고를 수 있어요', '#ffd23f'); return; } if (P.ph !== 'vote') return; const r = P.r; if (picks[r] != null) { fb('🔒 이미 골랐어요 · 바꿀 수 없어요', '#a59fba'); return; }
    picks[r] = k; paint(r, 'vote'); TB.tone(k ? 660 : 880, .08); TB.vib && TB.vib(25); fb(`🔒 ${k ? 'B' : 'A'}를 골랐어요! 결과를 기다려요`, '#2fd18b');
    Promise.resolve(c.vsPick && c.vsPick(k)).then(x => { if (x && x.ok === false && x.why !== 'locked') { delete picks[r]; paint(r, 'vote'); fb(x.why === 'talk' ? '아직 설득 시간이에요' : '조금 늦었어요 😢', '#ff8a8e'); } }).catch(() => { delete picks[r]; paint(r, 'vote'); fb('전송이 안 됐어요. 다시 눌러 주세요', '#ff8a8e'); }); };
  bA.onclick = () => choose(0); bB.onclick = () => choose(1);
  c.every(() => { const t = (c.now() - c.t0) / 1000, P = TB.votePh('vs', t); if (P.ph === 'pre') return; const r = P.r, key = r + P.ph;
    c.$('#bno').textContent = `⚖️ ${r + 1} / ${V.R}`; const tot = P.ph === 'talk' ? V.T : P.ph === 'vote' ? V.V : V.L - V.T - V.V;
    c.$('#bsec').textContent = P.ph === 'end' ? '끝' : Math.ceil(P.left); const ring = c.$('#bring'); ring.style.setProperty('--p', P.ph === 'end' ? 0 : Math.max(0, P.left / tot * 100)); ring.style.setProperty('--pc', P.ph === 'talk' ? '#ffd23f' : P.ph === 'vote' ? '#2fd18b' : '#b36bff');
    if (key !== lastKey) { lastKey = key; paint(r, P.ph);
      if (P.ph === 'talk') { c.$('#bh').textContent = isMin(r) ? '🔄 소수파 승리 문제!' : '🗣️ 설득 타임!'; c.$('#bp').textContent = isMin(r) ? '이번 문제는 적게 고른 쪽이 +1점! · 아직 고를 수 없어요' : '교실에서 내 편을 만들어요 · 아직 고를 수 없어요'; fb(isMin(r) ? '🔄 이번엔 적게 고른 쪽이 이겨요!' : '', '#e07aff'); TB.tone(isMin(r) ? 330 : 520, .12); if (isMin(r)) TB.vib && TB.vib([40, 60, 40]); }
      else if (P.ph === 'vote') { c.$('#bh').textContent = '🤫 비밀 선택!'; c.$('#bp').textContent = isMin(r) ? '🔄 적게 고를 것 같은 쪽 · 한 번 고르면 못 바꿔요' : '다수가 고를 것 같은 쪽 · 한 번 고르면 못 바꿔요'; fb('지금 골라요!', '#2fd18b'); TB.tone(880, .1); TB.vib && TB.vib(40); }
      else if (P.ph === 'show') { c.$('#bh').textContent = '📊 결과 공개'; c.$('#bp').textContent = isMin(r) ? '🔄 적게 고른 쪽이 +1점' : '더 많이 고른 쪽이 +1점'; }
      else { c.$('#bh').textContent = '🏁 끝!'; c.$('#bp').textContent = '선생님이 점수를 확정해요'; } }
    if (P.ph === 'show') { const T = TB.BALT && TB.BALT.sid === c.sid && Array.isArray(TB.BALT.t) && TB.BALT.t[r]; if (T && !shown[r]) { shown[r] = 1; paint(r, 'show'); const k = picks[r], mn = isMin(r), W = TB.balWin(T, mn);
        if (k == null) fb('이번 문제는 안 골랐어요', '#a59fba'); else if (W === -1 || W === k) { my++; fb(W === -1 ? '반반 동점! 모두 +1점' : mn ? '🔄 소수파 승리! +1점 🎉' : '다수파! +1점 🎉', '#ffd23f'); TB.tone(990, .12); TB.tone(1320, .12, .1); } else fb(W === -2 ? '모두 같은 쪽! 소수파가 없어서 아무도 못 이겼어요' : mn ? '다수파라서 이번엔 졌어요…' : '소수파… 그래도 멋진 선택!', '#ff8a8e');
        c.$('#bsc').textContent = `내 점수 ${my}`; c.score(my, my + '점'); } else if (!T) fb('집계 중…', '#a59fba'); } }, 150);
  c.score(0, '0점'); c.time(c.D || 116, () => {});
} },
/* 🤝 의리게임: 교실 설득 → 비밀 투표(의리/배신) → 전체 비율만 공개. 개인 선택·이름은 어디에도 보이지 않아요 (서버가 점수 계산) */
{ id: 'loyal', n: '의리게임', u: '점', cat: '눈치', icon: 'team', kind: 'all', est: 2, dur: 53, fixDur: 53, noAuto: 1, credit: '아이디어 제공: 이정우', d: '우리 반의 의리를 시험해요! 3라운드, 라운드마다 **새 주제**(판마다 달라요), 매번 **🗣️ 설득 9초**(교실에서 "이번엔 의리하자!") → **🤫 비밀 투표 5초**(🤝 의리 / 🎭 배신, 한 번 고르면 못 바꿔요) → **📊 공개 3초**. **전원 의리면 모두 +3** · 배신이 **25% 미만**이면 의리 +1, 배신 +2 · 배신이 **25% 이상**이면 의리 0, 배신 +1. 누가 뭘 골랐는지는 아무도 몰라요. **비밀 역할**: 라운드마다 10명당 1명씩 🐍 **밀정**(배신이 25% 이상 나오면 +4)과 🔍 **정보원**(투표 중 배신 수가 자기 폰에만 실시간으로 보여요)이 몰래 정해져요', run(c) {
  if (!c.t0) { c.ar.innerHTML = '<div class="ar"><div style="font-size:64px">🤝</div><h2>의리게임은 연습 없이 바로 해요</h2><p class="msg">우리 반 모두가 함께 투표하는 게임이에요!</p></div>'; c.time(3, () => c.done(0, '연습 없음')); return; }
  const V = TB.VOTE.loyal, picks = {}, shown = {}; let my = 0, lastKey = '', ROLE = null, roleAt = -1e9, peekAt = 0, peekBusy = 0; // ROLE = {라운드: 'mole'|'info'} (서버가 나에게만)
  const getRole = () => { if (ROLE || !c.myRole || performance.now() - roleAt < 1500) return; roleAt = performance.now(); Promise.resolve(c.myRole()).then(x => { if (x && x.ready) ROLE = x.roles || {}; }).catch(() => {}); };
  const roleOf = r => ROLE ? ROLE[String(r)] || null : null;
  const TALK = TB.loyalTopics(c.seedRaw);
  c.ar.innerHTML = `<style>
    .ly{position:absolute;inset:4px 10px 8px;display:flex;flex-direction:column;gap:10px}
    .ly-top{flex:none;display:flex;justify-content:space-between;font:800 14px 'Gothic A1';color:#a59fba}
    .ly-ph{flex:none;text-align:center;padding:12px;border-radius:18px;background:radial-gradient(ellipse at 50% 0,#3a2f5a,#1a1729);border:1px solid #ffffff1c}
    .ly-ph h3{margin:0;font:400 24px 'Black Han Sans'}.ly-ph p{margin:4px 0 0;font:800 14px/1.4 'Gothic A1';color:#d6d0ea;word-break:keep-all}
    .ly-t{font:400 46px/1 'Black Han Sans';color:#ffd23f;margin-top:4px}
    .ly-c{flex:1 1 0;min-height:0;display:grid;grid-template-columns:1fr 1fr;gap:10px}
    .ly-b{border-radius:22px;border:3px solid transparent;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:10px;transition:transform .15s,opacity .3s,filter .3s;position:relative;overflow:hidden}
    .ly-b i{font-size:54px;font-style:normal;filter:drop-shadow(0 4px 6px #0006)}.ly-b b{font:400 30px 'Black Han Sans'}.ly-b span{font:800 12px/1.35 'Gothic A1';opacity:.9;text-align:center;word-break:keep-all}
    .ly-b.off{filter:saturate(.3) brightness(.6)}.ly-b.live{animation:vsp 1s infinite}.ly-b.mine{border-color:#ffd23f;box-shadow:0 0 0 4px #ffd23f55}.ly-b.dim{opacity:.4}
    .ly-r{flex:none;font:800 13px/1.5 'Gothic A1';color:#c8c3d8;background:#ffffff0a;border-radius:14px;padding:8px 10px;text-align:center;word-break:keep-all}
    .ly-fb{flex:none;min-height:1.4em;text-align:center;font:400 19px 'Black Han Sans'}
    .ly-role{flex:none;padding:8px 12px;border-radius:14px;color:#fff;font:800 13.5px/1.45 'Gothic A1';text-align:center;word-break:keep-all;border:2px dashed}.ly-role.mole{background:linear-gradient(135deg,#1f5a2a,#0f2a14);border-color:#6fe08a}.ly-role.info{background:linear-gradient(135deg,#1f3f6e,#0f1d36);border-color:#7fc4ff}
    .ly-role b.lyv{display:block;font:400 24px 'Black Han Sans';color:#ffd23f}
    @keyframes vsp{0%,100%{transform:scale(1)}50%{transform:scale(1.02)}}
  </style><div class="ly"><div class="ly-top"><span id="lno">🤝 라운드 1 / ${V.R}</span><span id="lsc">내 점수 0</span></div>
    <div class="ly-ph"><h3 id="lh">준비</h3><p id="lp"></p><div class="ly-t" id="lt">-</div></div>
    <div class="ly-c"><button class="ly-b" id="l0" style="background:linear-gradient(165deg,#1fbfa6,#0e7f73)"><i>🤝</i><b>의리</b><span>모두 의리면<br>모두 +3</span></button><button class="ly-b" id="l1" style="background:linear-gradient(165deg,#e0466a,#8f1f43)"><i>🎭</i><b>배신</b><span>배신이 적으면 +2<br>많으면 +1</span></button></div>
    <div class="ly-r">전원 의리 → 모두 <b style="color:#2fd18b">+3</b> · 배신 25% 미만 → 의리 +1 / 배신 <b style="color:#ff8a8e">+2</b> · 배신 25% 이상 → 의리 0 / 배신 +1</div>
    <div class="ly-role" id="lrole" hidden></div>
    <div class="ly-fb" id="lfb"></div></div>`;
  const B0 = c.$('#l0'), B1 = c.$('#l1'), fb = (t, col) => { const e = c.$('#lfb'); e.textContent = t; e.style.color = col || '#fff'; };
  const paint = (r, ph) => [[B0, 0], [B1, 1]].forEach(([b, k]) => { const mine = picks[r] === k; b.className = 'ly-b' + (ph === 'talk' || ph === 'end' ? ' off' : '') + (ph === 'vote' && picks[r] == null ? ' live' : '') + (mine ? ' mine' : '') + (picks[r] != null && !mine ? ' dim' : ''); });
  const choose = k => { if (c.paused()) return; const P = TB.votePh('loyal', (c.now() - c.t0) / 1000); if (P.ph === 'talk') { fb('🗣️ 지금은 설득 시간! 곧 투표해요', '#ffd23f'); return; } if (P.ph !== 'vote') return; const r = P.r; if (picks[r] != null) { fb('🔒 이미 투표했어요 · 바꿀 수 없어요', '#a59fba'); return; }
    picks[r] = k; paint(r, 'vote'); TB.tone(k ? 330 : 660, .1); TB.vib && TB.vib(30); fb(`🔒 ${k ? '🎭 배신' : '🤝 의리'}에 비밀 투표했어요`, '#2fd18b');
    Promise.resolve(c.vsPick && c.vsPick(k)).then(x => { if (x && x.ok === false && x.why !== 'locked') { delete picks[r]; paint(r, 'vote'); fb('투표가 마감됐어요 😢', '#ff8a8e'); } }).catch(() => { delete picks[r]; paint(r, 'vote'); fb('전송이 안 됐어요. 다시 눌러 주세요', '#ff8a8e'); }); };
  B0.onclick = () => choose(0); B1.onclick = () => choose(1);
  const roleBox = (r, ph) => { const el = c.$('#lrole'), ro = roleOf(r); if (!ro || ph === 'end' || ph === 'pre') { el.hidden = true; return; } el.hidden = false; el.className = 'ly-role ' + ro;
    if (ro === 'mole' && el._k !== r + 'm') { el._k = r + 'm'; el.innerHTML = '🐍 <b>이번 라운드 당신은 밀정!</b><br>배신이 <b>25% 이상</b> 나오면 <b style="color:#ffd23f">+4점</b> · 설득 시간에 몰래 배신을 부추겨요 🤫'; }
    if (ro === 'info' && ph !== 'vote' && el._k !== r + 'i') { el._k = r + 'i'; el.innerHTML = '🔍 <b>이번 라운드 당신은 정보원!</b><br>투표가 시작되면 지금까지 <b>배신 몇 명</b>인지 나에게만 실시간으로 보여요'; } };
  // 🔍 정보원: 투표 중 0.8초마다 서버에 '지금까지 배신 수'를 물어봐요 (정보원만 답을 받아요)
  const peek = r => { if (!c.peek || peekBusy || performance.now() - peekAt < 800) return; peekBusy = 1; peekAt = performance.now();
    Promise.resolve(c.peek()).then(x => { if (x && x.ok && x.r === r) { const el = c.$('#lrole'); el._k = ''; el.innerHTML = `🔍 정보원 실시간 · 지금까지 <b class="lyv">배신 ${x.b}명 / 투표 ${x.n}명</b>`; } }).catch(() => {}).finally(() => { peekBusy = 0; }); };
  c.every(() => { getRole(); const P = TB.votePh('loyal', (c.now() - c.t0) / 1000); if (P.ph === 'pre') return; const r = P.r, key = r + P.ph; roleBox(r, P.ph); if (P.ph === 'vote' && roleOf(r) === 'info') peek(r);
    c.$('#lno').textContent = `🤝 라운드 ${r + 1} / ${V.R}`; c.$('#lt').textContent = P.ph === 'end' ? '🏁' : Math.ceil(P.left);
    if (key !== lastKey) { lastKey = key; paint(r, P.ph);
      if (P.ph === 'talk') { c.$('#lh').textContent = '🗣️ 교실 설득 타임'; c.$('#lp').textContent = TALK[r] + ' (말로만, 친구 이름은 부르지 않기!)'; fb(''); TB.tone(440, .1); }
      else if (P.ph === 'vote') { c.$('#lh').textContent = '🤫 비밀 투표!'; c.$('#lp').textContent = '누가 뭘 골랐는지는 아무도 몰라요'; fb('지금 골라요!', '#2fd18b'); TB.tone(880, .1); TB.vib && TB.vib(40); }
      else if (P.ph === 'show') { c.$('#lh').textContent = '📊 결과 공개'; c.$('#lp').textContent = '전체 비율만 보여 줘요'; }
      else { c.$('#lh').textContent = '🏁 끝!'; c.$('#lp').textContent = '선생님이 점수를 확정해요'; } }
    if (P.ph === 'show') { const T = TB.BALT && TB.BALT.sid === c.sid && Array.isArray(TB.BALT.v) && TB.BALT.v[r]; if (T && !shown[r]) { shown[r] = 1; const n = T.n || 0, b = (T.c || [])[1] || 0, k = picks[r];
        const mole = roleOf(r) === 'mole' && n > 0 && b / n >= .25, pts = (k == null ? 0 : b === 0 ? 3 : b / n < .25 ? (k ? 2 : 1) : (k ? 1 : 0)) + (mole ? 4 : 0); my += pts; c.$('#lsc').textContent = `내 점수 ${my}`; c.score(my, my + '점');
        const pc = n ? Math.round(b / n * 100) : 0; fb(n === 0 ? '아무도 투표하지 않았어요' : b === 0 ? `🎉 전원 의리! ${k == null ? '' : '+3점'}` : `배신 ${pc}% · ${k == null && !mole ? '이번엔 투표 안 함' : `나 +${pts}점`}${mole ? ' 🐍 밀정 성공!' : ''}`, b === 0 ? '#2fd18b' : '#ffd23f'); TB.tone(b === 0 ? 1046 : 520, .2); }
      else if (!T) fb('집계 중…', '#a59fba'); } }, 150);
  c.score(0, '0점'); c.time(c.D || 65, () => {});
} },
/* 🎯 눈치 합계 21: 모둠원이 1~5 중 하나를 비밀로 골라 '모둠 합'을 목표에 맞혀요 (서버가 점수 계산, 개인 숫자는 공개 안 함) */
{ id: 'sum21', n: '눈치 합계 21', u: '점', cat: '협동', icon: 'brain', kind: 'all', est: 2, dur: 50, fixDur: 50, noAuto: 1, d: '모둠 협동 눈치 게임! 3라운드, 매번 **🗣️ 모둠 의논 7초** → **🤫 비밀 선택 5초**(1~5 중 하나) → **📊 공개**. 우리 모둠 숫자의 **합이 목표와 딱 맞으면 +5**, **±2 이내면 +2**. 목표는 21부터 라운드마다 바뀌고, **모둠 인원에 맞게** 조정돼요(6명 기준 21). 안 고르면 0으로 계산, 넘쳐도 감점 없어요. **🕵️ 훼방꾼:** 라운드마다 3명 이상인 모둠에서 1명이 몰래 훼방꾼이 돼요(본인 폰에만 표시). 모둠이 **실패하면(차이 3 이상) 훼방꾼만 +4**! 누가 훼방꾼이었는지는 공개하지 않아요', run(c) {
  if (!c.t0) { c.ar.innerHTML = '<div class="ar"><div style="font-size:64px">🎯</div><h2>눈치 합계 21은 연습 없이 바로 해요</h2><p class="msg">모둠이 함께 숫자를 맞추는 게임이에요!</p></div>'; c.time(3, () => c.done(0, '연습 없음')); return; }
  const V = TB.VOTE.sum21, picks = {}, shown = {}; let lastKey = '', tot = 0, TROLL = null, roleAt = -1e9; // TROLL: 내가 훼방꾼인 라운드 목록 (서버가 나에게만 알려 줘요)
  const getRole = () => { if (TROLL || !c.myRole || performance.now() - roleAt < 1500) return; roleAt = performance.now(); Promise.resolve(c.myRole()).then(x => { if (x && x.ready) TROLL = (x.troll || []).map(Number); }).catch(() => {}); };
  const isTroll = r => !!(TROLL && TROLL.includes(r));
  c.ar.innerHTML = `<style>
    .sm{position:absolute;inset:4px 10px 8px;display:flex;flex-direction:column;gap:10px;color:#f4f1ff}
    .sm-top{flex:none;display:flex;justify-content:space-between;font:800 14px 'Gothic A1';color:#9fb4d8}
    .sm-goal{flex:none;text-align:center;padding:12px 10px;border-radius:22px;background:radial-gradient(ellipse at 50% 0,#16325e 0,#0c1430 70%);border:1px solid #3a5a9a66;box-shadow:inset 0 0 30px #25c7e81a}
    .sm-goal small{display:block;font:800 13px 'Gothic A1';color:#7fd8e6;letter-spacing:1px}.sm-goal b{display:block;font:400 72px/1 'Black Han Sans';color:#ffd23f;text-shadow:0 4px 18px #ffd23f55}
    .sm-goal span{display:block;font:800 13px 'Gothic A1';color:#c9d3ee;margin-top:4px}
    .sm-ph{flex:none;display:flex;justify-content:space-between;align-items:center;padding:8px 14px;border-radius:14px;background:#ffffff0b;font:400 20px 'Black Han Sans'}
    .sm-n{flex:1 1 0;min-height:0;display:grid;grid-template-columns:repeat(5,1fr);gap:8px;align-content:center}
    .sm-k{aspect-ratio:3/4;max-height:100%;border-radius:16px;border:2px solid #3a5a9a;background:linear-gradient(170deg,#1d2f57,#101a36);color:#fff;font:400 clamp(30px,10vw,46px) 'Black Han Sans';display:grid;place-items:center;transition:transform .15s,background .2s,opacity .3s}
    .sm-k.live{border-color:#25c7e8;box-shadow:0 0 14px #25c7e855}.sm-k.on{background:linear-gradient(170deg,#ffd23f,#e0a800);color:#2a2000;border-color:#fff;transform:translateY(-6px)}.sm-k.off{opacity:.35}
    .sm-fb{flex:none;min-height:2.6em;text-align:center;font:400 18px/1.3 'Black Han Sans';word-break:keep-all}
    .sm-troll{flex:none;padding:8px 12px;border-radius:14px;background:linear-gradient(135deg,#5a1f6e,#2a1240);border:2px dashed #e07aff;color:#fff;font:800 14px/1.45 'Gothic A1';text-align:center;animation:smtr 1.6s ease-in-out infinite}@keyframes smtr{50%{box-shadow:0 0 18px #e07aff88}}
  </style><div class="sm"><div class="sm-top"><span id="sno">🎯 라운드 1 / ${V.R}</span><span id="ssc">모둠 점수 0</span></div>
    <div class="sm-goal"><small>우리 모둠 목표 합계</small><b id="sg">21</b><span id="sgs">딱 맞으면 +5 · ±2 이내 +2</span></div>
    <div class="sm-ph"><span id="sh">준비</span><span id="st" style="color:#ffd23f">-</span></div>
    <div class="sm-n" id="sn">${[1, 2, 3, 4, 5].map(k => `<button class="sm-k" data-k="${k}">${k}</button>`).join('')}</div>
    <div class="sm-troll" id="str" hidden>🕵️ <b>이번 라운드 당신은 훼방꾼!</b><br>모둠이 <b>실패하면</b>(목표와 3 이상 차이) <b style="color:#ffd23f">+4점</b> · 들키지 마세요 🤫</div>
    <div class="sm-fb" id="sfb"></div></div>`;
  const fb = (t, col) => { const e = c.$('#sfb'); e.innerHTML = t; e.style.color = col || '#fff'; };
  const target = r => { const D = TB.BALT && TB.BALT.sid === c.sid ? TB.BALT : null, m = D && D.m ? +D.m[String(c.myTeam)] || 0 : 0; return m ? TB.sumTarget(TB.sumBase(c.seedRaw, r), m) : null; };
  const paint = (r, ph) => c.ar.querySelectorAll('.sm-k').forEach(b => { const k = +b.dataset.k; b.className = 'sm-k' + (ph === 'vote' ? ' live' : '') + (picks[r] === k ? ' on' : '') + ((ph !== 'vote' && picks[r] !== k) || (ph === 'vote' && picks[r] != null && picks[r] !== k) ? ' off' : ''); });
  c.ar.querySelectorAll('.sm-k').forEach(b => b.onclick = () => { if (c.paused()) return; const P = TB.votePh('sum21', (c.now() - c.t0) / 1000), k = +b.dataset.k; if (P.ph === 'talk') { fb('🗣️ 지금은 모둠 의논 시간! 누가 몇을 낼지 정해요', '#ffd23f'); return; } if (P.ph !== 'vote') return;
    const r = P.r, prev = picks[r]; picks[r] = k; paint(r, 'vote'); TB.tone(400 + k * 90, .08); TB.vib && TB.vib(20); fb(`🔒 <b style="color:#ffd23f">${k}</b>을(를) 냈어요 · 마감 전에는 다시 눌러 바꿀 수 있어요`, '#2fd18b');
    Promise.resolve(c.vsPick && c.vsPick(k)).then(x => { if (x && x.ok === false) { if (prev == null) delete picks[r]; else picks[r] = prev; paint(r, 'vote'); fb('마감됐어요 😢', '#ff8a8e'); } }).catch(() => fb('전송이 안 됐어요. 다시 눌러 주세요', '#ff8a8e')); });
  c.every(() => { getRole(); const P = TB.votePh('sum21', (c.now() - c.t0) / 1000); if (P.ph === 'pre') return; const r = P.r, key = r + P.ph, tg = target(r); c.$('#str').hidden = !(isTroll(r) && P.ph !== 'end');
    c.$('#sno').textContent = `🎯 라운드 ${r + 1} / ${V.R}`; c.$('#sg').textContent = tg == null ? '…' : tg; c.$('#st').textContent = P.ph === 'end' ? '' : Math.ceil(P.left) + '초';
    if (key !== lastKey) { lastKey = key; paint(r, P.ph);
      if (P.ph === 'talk') { c.$('#sh').textContent = '🗣️ 모둠 의논'; fb('모둠끼리 누가 몇을 낼지 정해요 (폰은 아직 잠겨 있어요)', '#cfe3ff'); TB.tone(440, .1); }
      else if (P.ph === 'vote') { c.$('#sh').textContent = '🤫 비밀 선택'; fb('1~5 중 하나를 눌러요!', '#2fd18b'); TB.tone(880, .1); TB.vib && TB.vib(40); }
      else if (P.ph === 'show') { c.$('#sh').textContent = '📊 결과 공개'; } else { c.$('#sh').textContent = '🏁 끝!'; fb('선생님이 점수를 확정해요', '#cfe3ff'); } }
    if (P.ph === 'show') { const D = TB.BALT && TB.BALT.sid === c.sid ? TB.BALT : null, T = D && Array.isArray(D.v) && D.v[r]; if (T && !shown[r] && tg != null) { shown[r] = 1; const sm = +(T.t || {})[String(c.myTeam)] || 0, d = Math.abs(sm - tg), base = d === 0 ? 5 : d <= 2 ? 2 : 0, tr = isTroll(r), pts = base + (tr && !base ? 4 : 0), mN = D && D.m ? +D.m[String(c.myTeam)] || 0 : 0; tot += pts;
        fb(`우리 모둠 합 <b style="color:#ffd23f">${sm}</b> / 목표 ${tg} · ${d === 0 ? '🎯 정확히 맞힘! +5' : d <= 2 ? `👍 가까워요 (차이 ${d}) +2` : `🔁 다시 도전 (차이 ${d})`}${!base && tr ? '<br>🕵️ 훼방 성공! <b style="color:#e07aff">+4</b>' : !base && mN >= 3 ? '<br>🕵️ 이번엔 훼방꾼이 이겼어요…' : ''}`, d === 0 ? '#2fd18b' : d <= 2 ? '#ffd23f' : '#ff8a8e'); TB.tone(d === 0 ? 1046 : d <= 2 ? 784 : 260, .2);
        c.$('#ssc').textContent = `모둠 점수 ${tot}`; c.score(tot, tot + '점'); } else if (!T) fb('집계 중…', '#a59fba'); } }, 150);
  c.score(0, '0점'); c.time(c.D || 74, () => {});
} },
{ id: 'croc', n: '악어 이빨', u: '점', cat: '운', icon: 'tap', kind: 'tense', est: 3, dur: 60, d: '악어 도전 **5회**! 이빨을 누를수록 이번 판 점수가 커져요. 함정을 누르면 이번 판 점수를 잃고, 💰 챙기면 안전하게 저금해요. 매 도전이 끝날 때마다 횟수가 올라가요. **모둠전이면 모둠마다 악어 한 마리**를 함께 써요: 모둠원이 **돌아가며 한 번씩만** 눌러요 (공동 책임!)', run(c) {
  const NT = [10, 12, 12][c.lv - 1], NTRAP = [1, 1, 2][c.lv - 1];
  const MAX_TURNS = 5;
  let bank = 0, pot = 0, step = 0, trap = new Set(), pressed = new Set(), busy = 0, crocs = 0;
  // 화면: 위쪽 정보 카드 3장(저금·이번 도전·5회 진행) → 악어(어두운 무대) → 챙기기 버튼
  TB.shell(c, `악어 도전 <b style="color:#ffd23f">5회</b> 안에 점수를 모아요 · 이빨을 누를수록 이번 판 점수가 커져요 · 함정이면 이번 판 점수를 잃어요 · <b style="color:#2fd18b">💰 챙기기</b>로 저금!`,
    `<style>
      .ck-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;width:min(94vw,440px);margin:0 auto}
      .ck-card{border-radius:14px;padding:8px 6px;text-align:center;background:linear-gradient(160deg,#2a2742,#1a182b);border:1px solid #ffffff1c;box-shadow:0 4px 0 #0005}
      .ck-card small{display:block;font:800 12px 'Gothic A1';color:#a59fba}
      .ck-card b{display:block;font:400 26px/1.1 'Black Han Sans';margin-top:2px}
      .ck-card i{display:block;font:800 11px 'Gothic A1';color:#ffd23f;font-style:normal;min-height:14px}
      .ck-dots{display:flex;justify-content:center;gap:5px;margin-top:6px}.ck-dots span{width:11px;height:11px;border-radius:50%;background:#ffffff22}
      .ck-dots span.on{background:#2fd18b}.ck-dots span.cur{background:#ffd23f;box-shadow:0 0 0 3px #ffd23f44}
      .ck-stage{position:relative;width:min(94vw,440px);aspect-ratio:10/9;max-height:50vh;margin:0 auto;border-radius:22px;overflow:hidden;background:radial-gradient(ellipse at 50% 35%,#24324a 0,#141a2b 60%,#0b0d17 100%);box-shadow:inset 0 0 40px #000a;touch-action:manipulation}
      .ck-stage.sh{animation:sh .35s}
      .ck-t{position:absolute;width:13.5%;height:17%;margin:-8.5% 0 0 -6.75%;border:0;padding:4% 1.5% 0;background:transparent;cursor:pointer;transition:transform .12s,filter .12s;-webkit-tap-highlight-color:transparent}
      .ck-t svg{width:100%;height:100%;display:block;filter:drop-shadow(0 2px 0 #0004)}
      .ck-t:active{transform:scale(.92)}
      .ck-t.ok{transform:translateY(22%) scale(.86);filter:saturate(.3) brightness(.8)}.ck-t.ok::after{content:'✓';position:absolute;left:0;right:0;top:-6%;text-align:center;font:900 15px 'Gothic A1';color:#2fd18b;text-shadow:0 1px 2px #000}
      .ck-t.bad svg{filter:drop-shadow(0 0 8px #ff3b4e) drop-shadow(0 0 3px #ff3b4e)}
      #ckup{position:absolute;left:0;right:0;top:0;height:52%;transform-origin:50% 8%;transition:transform .13s cubic-bezier(.7,0,1,.5);pointer-events:none}
      #ckup.bite{transform:translateY(34%) scaleY(1.12)}
    </style>
    <div class="ck-cards">
      <div class="ck-card"><small>💰 저금</small><b id="cb" style="color:#2fd18b">0</b><i>점</i></div>
      <div class="ck-card"><small>🔥 이번 도전</small><b id="cp" style="color:#ffd23f">0</b><i>다음 이빨 <span id="cn">+1</span></i></div>
      <div class="ck-card"><small>🐊 도전</small><b><span id="cc">0</span><span style="font-size:16px;color:#a59fba"> / ${MAX_TURNS}</span></b><div class="ck-dots" id="cdots">${[...Array(MAX_TURNS)].map(() => '<span></span>').join('')}</div></div>
    </div>
    <div id="cr" class="ck-stage"></div>
    <button id="cbk" style="width:min(94vw,440px);min-height:60px;border-radius:18px;background:linear-gradient(180deg,#45e09f,#21b072);color:#0e2a1d;font:400 24px 'Black Han Sans';box-shadow:0 5px 0 #157a4d">💰 챙기기 (+0점 저금)</button>`);
  const cr = c.$('#cr');
  // 악어 그림: 아래턱(이빨 버튼이 올라가는 자리)과 위턱(물 때 내려오는 머리)을 나눠 그려요
  const TOOTH = '<svg viewBox="0 0 24 30"><defs><linearGradient id="tg" x1="0" x2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#f4efe0"/><stop offset="1" stop-color="#d8cfb6"/></linearGradient></defs><path d="M3 29 C3 18 7 6 12 1 C17 6 21 18 21 29 Z" fill="url(#tg)" stroke="#b9ae90" stroke-width="1.4" stroke-linejoin="round"/><path d="M8 27 C8 19 10 12 12 7" stroke="#ffffff" stroke-width="2" fill="none" opacity=".8" stroke-linecap="round"/></svg>';
  const JAW = `<svg viewBox="0 0 400 360" style="position:absolute;inset:0;width:100%;height:100%"><defs>
      <radialGradient id="ckskin" cx="50%" cy="20%" r="80%"><stop offset="0" stop-color="#7fdc8a"/><stop offset=".55" stop-color="#3f9c55"/><stop offset="1" stop-color="#1f5c34"/></radialGradient>
      <radialGradient id="ckmouth" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="#e46678"/><stop offset=".7" stop-color="#a8314a"/><stop offset="1" stop-color="#6b1a2e"/></radialGradient></defs>
      <ellipse cx="200" cy="338" rx="170" ry="14" fill="#0006"/>
      <path d="M22 190 C22 300 90 340 200 340 C310 340 378 300 378 190 C330 205 270 212 200 212 C130 212 70 205 22 190 Z" fill="url(#ckskin)" stroke="#16452a" stroke-width="4"/>
      <path d="M58 200 C66 282 120 314 200 314 C280 314 334 282 342 200 C300 214 250 222 200 222 C150 222 100 214 58 200 Z" fill="url(#ckmouth)"/>
      <path d="M150 300 C160 262 240 262 250 300 C232 312 168 312 150 300 Z" fill="#e9798b" opacity=".85"/><path d="M200 270 L200 305" stroke="#b84458" stroke-width="3" stroke-linecap="round"/>
      ${[[70, 300], [110, 326], [290, 326], [330, 300], [200, 332]].map(([sx, sy]) => `<ellipse cx="${sx}" cy="${sy}" rx="9" ry="5" fill="#2e7a45" opacity=".7"/>`).join('')}
    </svg>`;
  const HEAD = `<svg viewBox="0 0 400 190" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%"><defs>
      <radialGradient id="ckhead" cx="50%" cy="10%" r="95%"><stop offset="0" stop-color="#8ee597"/><stop offset=".5" stop-color="#43a35a"/><stop offset="1" stop-color="#1d5a33"/></radialGradient></defs>
      <path d="M24 186 C14 120 46 52 120 40 C150 14 250 14 280 40 C354 52 386 120 376 186 C320 172 260 168 200 168 C140 168 80 172 24 186 Z" fill="url(#ckhead)" stroke="#16452a" stroke-width="4"/>
      ${[...Array(9)].map((_, i) => { const tx = 52 + i * 37; return `<path d="M${tx - 11} 176 L${tx} 196 L${tx + 11} 176 Z" fill="#f8f3e3" stroke="#b9ae90" stroke-width="1.5"/>`; }).join('')}
      <ellipse cx="170" cy="70" rx="7" ry="5" fill="#174a2b"/><ellipse cx="230" cy="70" rx="7" ry="5" fill="#174a2b"/>
      ${[[96, 112], [304, 112], [150, 130], [250, 130], [120, 150], [280, 150]].map(([sx, sy]) => `<ellipse cx="${sx}" cy="${sy}" rx="11" ry="6" fill="#2e7a45" opacity=".55"/>`).join('')}
      <g class="ckeye"><circle cx="120" cy="44" r="30" fill="#2d8a48" stroke="#16452a" stroke-width="4"/><circle cx="120" cy="40" r="22" fill="#fff"/><ellipse class="pup" cx="122" cy="42" rx="9" ry="13" fill="#1b1830"/><circle cx="116" cy="34" r="5" fill="#fff"/></g>
      <g class="ckeye"><circle cx="280" cy="44" r="30" fill="#2d8a48" stroke="#16452a" stroke-width="4"/><circle cx="280" cy="40" r="22" fill="#fff"/><ellipse class="pup" cx="278" cy="42" rx="9" ry="13" fill="#1b1830"/><circle cx="274" cy="34" r="5" fill="#fff"/></g>
    </svg>`;
  const dots = () => [...c.ar.querySelectorAll('#cdots span')].forEach((d, i) => { d.className = i < crocs - 1 ? 'on' : i === crocs - 1 ? 'cur' : ''; });
  const finish = () => { busy = 1; c.fb(`🏁 악어 도전 ${MAX_TURNS}회 완료! ${bank}점 저금했어요`, 'gold'); c.score(bank, `${bank}점`); c.after(() => c.done(bank, `${bank}점 · 도전 ${MAX_TURNS}회`), 900); };
  const next = () => { if (crocs >= MAX_TURNS) { finish(); return; } build(); };
  const build = () => { crocs++; pot = 0; step = 0; pressed = new Set(); trap = new Set(); while (trap.size < NTRAP) trap.add(Math.floor(Math.random() * NT)); busy = 0; // 함정 자리는 폰마다 따로 무작위 (친구끼리 알려 줄 수 없게)
    // 이빨은 아래턱 입 가장자리를 따라 U자로 (손가락 크기에 맞게 13.5% 폭)
    const teeth = [...Array(NT)].map((_, i) => { const a = Math.PI * (.06 + .88 * i / (NT - 1)), x = 50 - Math.cos(a) * 37, y = 60 + Math.sin(a) * 21; return `<button class="ck-t" data-t="${i}" aria-label="${i + 1}번 이빨" style="left:${x}%;top:${y}%">${TOOTH}</button>`; }).join('');
    cr.className = 'ck-stage'; cr.innerHTML = JAW + teeth + `<div id="ckup">${HEAD}</div>`;
    cr.querySelectorAll('[data-t]').forEach(b => b.onpointerdown = e => { e.preventDefault(); press(+b.dataset.t, b); });
    upd(); dots(); };
  const upd = () => { c.$('#cb').textContent = bank; c.$('#cp').textContent = pot; c.$('#cn').textContent = '+' + (step + 1); c.$('#cc').textContent = Math.min(crocs, MAX_TURNS); c.$('#cbk').textContent = `💰 챙기기 (+${pot}점 저금)`; c.$('#cbk').disabled = !pot || busy; c.$('#cbk').style.opacity = !pot || busy ? '.55' : '1'; c.score(bank, bank + '점'); };
  const bite = (msg) => { busy = 1; const up = c.$('#ckup'); if (up) up.classList.add('bite'); cr.classList.remove('sh'); void cr.offsetWidth; cr.classList.add('sh'); TB.vib && TB.vib([120, 50, 160]); TB.tone(140, .3);
    c.fb(msg, 'bad'); pot = 0; upd(); c.after(next, 1100); };
  const press = (i, b) => { if (busy || c.paused() || pressed.has(i)) return;
    if (trap.has(i)) { b.classList.add('bad'); bite(pot ? `앙! 물렸다! 이번 판 ${pot}점이 날아갔어요` : '앙! 첫 이빨부터 함정!'); return; }
    pressed.add(i); step++; pot += step; b.classList.add('ok'); b.style.pointerEvents = 'none'; TB.tone(500 + step * 60, .05); TB.vib && TB.vib(15);
    cr.querySelectorAll('.pup').forEach(e => { e.setAttribute('ry', String(Math.max(4, 13 - step))); }); // 누를수록 악어 눈이 가늘어져요 (긴장!)
    if (pressed.size >= NT - NTRAP) { busy = 1; bank += pot + 10; c.fb(`🎉 함정 빼고 전부! ${pot}점 + 보너스 10점 저금`, 'gold'); TB.tone(1200, .2); pot = 0; upd(); c.after(next, 900); return; }
    c.fb(step >= 6 ? `두근두근… 이번 판 ${pot}점! 챙길까?` : `+${step}점!`, step >= 6 ? 'gold' : 'good'); upd(); };
  c.$('#cbk').onclick = () => { if (busy || !pot) return; busy = 1; bank += pot; c.fb(`💰 ${pot}점 저금!`, 'gold'); TB.tone(1046, .12); pot = 0; upd(); c.after(next, 650); };
  /* 👥 모둠전: 모둠마다 악어 한 마리를 함께 써요 (공동 책임). 진행자 화면이 차례·함정·점수를 관리하고,
     모둠원이 돌아가며 이빨을 '한 번씩만' 눌러요. 내 차례가 아니면 지켜보며 응원! 차례에 10초 넘게 안 누르면 다음 친구로 넘어가요 */
  if (c.t0 && c.teamN > 1) {
    const turnEl = document.createElement('div'); turnEl.id = 'ctn'; turnEl.style.cssText = "width:min(94vw,440px);margin:0 auto;padding:8px 10px;border-radius:14px;text-align:center;font:400 20px/1.3 'Black Han Sans';background:#ffffff10;border:2px solid #ffffff22";
    cr.parentNode.insertBefore(turnEl, cr); cr.style.width = 'min(94vw, 440px, max(200px, calc((100dvh - 455px) * 10 / 9)))'; // 차례 안내가 들어간 만큼 악어를 '비율 그대로' 조금 작게 (높이만 줄이면 그림이 찌그러져요)
    const sh = c.ar.querySelector('.gs-goal'); if (sh) sh.innerHTML = '👥 <b style="color:#ffd23f">모둠 공동 책임!</b> 모둠원이 <b style="color:#ffd23f">돌아가며 한 번씩</b> 눌러요 · 💰 챙기기도 차례인 사람이';
    let built = -1, shownEv = -1, lastHi = 0, fin = 0;
    const hi = () => { c.send({ ck: { a: 'hi' } }); lastHi = performance.now(); };
    const mineT = st => st && st.turn === TB.MYPID;
    const render = st => {
      if (st.crocs !== built) { built = st.crocs; const NTt = st.NT;
        const teeth = [...Array(NTt)].map((_, i) => { const a = Math.PI * (.06 + .88 * i / (NTt - 1)), x = 50 - Math.cos(a) * 37, y = 60 + Math.sin(a) * 21; return `<button class="ck-t" data-t="${i}" aria-label="${i + 1}번 이빨" style="left:${x}%;top:${y}%">${TOOTH}</button>`; }).join('');
        cr.className = 'ck-stage'; cr.innerHTML = JAW + teeth + `<div id="ckup">${HEAD}</div>`;
        cr.querySelectorAll('[data-t]').forEach(b => b.onpointerdown = e => { e.preventDefault(); const S0 = TB.CKST, q = S0 && S0.sid === c.sid ? S0.T[String(c.myTeam)] : null; if (c.paused() || !mineT(q) || q.wait || q.pressed.includes(+b.dataset.t)) { if (q && !mineT(q)) c.fb(`지금은 ${q.turnN || '다른 친구'} 차례예요!`, ''); return; }
          TB.tone(520, .04); c.send({ ck: { a: 't', i: +b.dataset.t } }); q.turn = null; render(q); }); }
      const mine = mineT(st);
      cr.querySelectorAll('[data-t]').forEach(b => { const i = +b.dataset.t; b.classList.toggle('ok', st.pressed.includes(i)); b.classList.toggle('bad', st.bad === i); b.style.pointerEvents = mine && !st.wait && !st.pressed.includes(i) ? '' : 'none'; b.style.opacity = mine || st.pressed.includes(i) || st.bad === i ? '1' : '.75'; });
      cr.querySelectorAll('.pup').forEach(e => e.setAttribute('ry', String(Math.max(4, 13 - st.step))));
      c.$('#cb').textContent = st.bank; c.$('#cp').textContent = st.pot; c.$('#cn').textContent = '+' + (st.step + 1); c.$('#cc').textContent = Math.min(st.crocs, MAX_TURNS);
      [...c.ar.querySelectorAll('#cdots span')].forEach((d, i) => { d.className = i < st.crocs - 1 ? 'on' : i === st.crocs - 1 ? 'cur' : ''; });
      const bk = c.$('#cbk'); bk.textContent = `💰 챙기기 (+${st.pot}점 모둠 저금)`; bk.disabled = !mine || !st.pot || !!st.wait; bk.style.opacity = bk.disabled ? '.55' : '1';
      turnEl.style.borderColor = mine ? '#ffd23f' : '#ffffff22'; turnEl.style.background = mine ? '#ffd23f22' : '#ffffff10';
      turnEl.innerHTML = st.done ? '🏁 우리 모둠 도전 끝!' : mine ? '👉 <span style="color:#ffd23f">내 차례!</span> 이빨 하나를 누르거나 💰 챙기기' : `⏳ 지금 차례: <span style="color:#ffd23f">${TB.esc(st.turnN || '…')}</span><small style="display:block;font:800 13px 'Gothic A1';color:#a59fba">다음: ${TB.esc(st.nextN || '')} · 모둠원 ${st.ids.length}명이 돌아가며 눌러요</small>`;
      if (st.ev !== shownEv) { const first = shownEv < 0; shownEv = st.ev; if (!first) {
        if (st.last === 'bite') { const up = c.$('#ckup'); if (up) up.classList.add('bite'); cr.classList.remove('sh'); void cr.offsetWidth; cr.classList.add('sh'); TB.vib && TB.vib([120, 50, 160]); TB.tone(140, .3); c.fb(`앙! ${st.lastBy}이(가) 함정을 눌렀어요 · 이번 판 ${st.lastPot}점 날아감`, 'bad'); }
        else if (st.last === 'ok') { TB.tone(500 + st.step * 60, .05); c.fb(`${st.lastBy} +${st.step}점! 이번 판 ${st.pot}점`, st.step >= 6 ? 'gold' : 'good'); }
        else if (st.last === 'bank') { TB.tone(1046, .12); c.fb(`💰 ${st.lastBy}이(가) ${st.lastPot}점 저금!`, 'gold'); }
        else if (st.last === 'clear') { TB.tone(1200, .2); c.fb('🎉 함정 빼고 전부! 보너스 10점 저금', 'gold'); }
        else if (st.last === 'skip') c.fb('⏰ 시간이 지나서 다음 친구 차례로 넘어갔어요', '');
        if (mine) TB.vib && TB.vib(30); } }
      c.score(st.bank, st.bank + '점');
      if (st.done && !fin) { fin = 1; c.after(() => c.done(st.bank, `모둠 ${st.bank}점 · 도전 ${MAX_TURNS}회`), 900); } };
    c.$('#cbk').onclick = () => { const S0 = TB.CKST, q = S0 && S0.sid === c.sid ? S0.T[String(c.myTeam)] : null; if (mineT(q) && q.pot && !q.wait && !c.paused()) { c.send({ ck: { a: 'b' } }); q.turn = null; render(q); } };
    turnEl.textContent = '모둠 악어를 불러오는 중…'; hi();
    c.every(() => { const S0 = TB.CKST, q = S0 && S0.sid === c.sid ? S0.T[String(c.myTeam)] : null; if (!q || !q.ids.includes(TB.MYPID)) { if (performance.now() - lastHi > 1500) hi(); if (!q) return; } render(q); }, 150);
    c.time(c.D || 60, () => { const S0 = TB.CKST, q = S0 && S0.sid === c.sid ? S0.T[String(c.myTeam)] : null, v = q ? q.bank : 0; c.fb(`시간 종료 · 모둠 ${v}점`, 'gold'); c.done(v, `모둠 ${v}점`); });
    return; }
  build(); c.time(c.D || 60, () => { c.fb(`시간 종료 · ${Math.min(crocs, MAX_TURNS)}회 도전`, 'gold'); c.done(bank, `${bank}점 · ${Math.min(crocs, MAX_TURNS)}회 도전`); });
} },
{ id: 'bowl', n: '볼링', u: '점', cat: '조작', icon: 'star', kind: 'tense', est: 5, dur: 150, d: '**진짜 볼링 규칙** 그대로! **10프레임**, 프레임마다 **2번** 굴려요. 아래 **⬅ 왼쪽 · 🎯 가운데 · 오른쪽 ➡** 버튼으로 **조준**하고, 레인 아래쪽에서 **위로 짧게 쓱** 밀면 굴러가요. **빠르게 밀수록 세게**, 밀면서 **옆으로 그으면 그쪽으로 회전(훅)**이 걸려 휘어 들어가요(안 그어도 돼요). **스트라이크**는 다음 2구, **스페어**는 다음 1구 점수를 더 받고, 10프레임에서 스트라이크·스페어면 보너스 투구! 최고 300점 · 시간 안에 못 끝낸 프레임은 0점', run(c) {
  const sb = `<div id="bsb" style="flex:none;display:grid;grid-template-columns:repeat(10,1fr);gap:2px;width:100%;max-width:460px;margin:0 auto;font:800 11px 'Gothic A1';min-height:54px"></div><div class="msg" id="bm" style="flex:none;min-height:1.3em">조준하고 위로 짧게 쓱!</div>`;
  // 조준 버튼 3개(왼쪽·가운데·오른쪽): 방향은 버튼이 정하고, 스와이프는 세기와 회전만 정해요 (스와이프 실력에 덜 좌우되게)
  const aimRow = `<div id="baim" style="flex:none;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;width:100%;max-width:460px;margin:6px auto 0">${['⬅ 왼쪽', '🎯 가운데', '오른쪽 ➡'].map((t, i) => `<button data-a="${i}" style="min-height:46px;border-radius:14px;font:400 18px 'Black Han Sans';border:2px solid #ffffff22;background:#ffffff10;color:#fff">${t}</button>`).join('')}</div>`;
  c.ar.innerHTML = TB.goalHtml('bowl') + sb + '<canvas class="cv"></canvas>' + aimRow;
  const cv = c.ar.querySelector('canvas'); { // 조준 버튼까지 한 화면에: 화면 높이 − (게임판 위쪽 위치 + 다른 칸들 높이 + 칸 사이 간격)
    const kids = [...c.ar.children].filter(e => e !== cv), gap = parseFloat(getComputedStyle(c.ar).rowGap || getComputedStyle(c.ar).gap) || 0, others = kids.reduce((a, e) => a + e.getBoundingClientRect().height, 0) + gap * kids.length;
    c.ar.style.justifyContent = 'flex-start'; let ch = Math.max(200, Math.min(600, (innerHeight || 700) - Math.max(0, c.ar.getBoundingClientRect().top) - others - 12)); cv.style.height = ch + 'px';
    const over = c.ar.querySelector('#baim').getBoundingClientRect().bottom - (innerHeight || 700) + 36; if (over > 0) cv.style.height = Math.max(200, ch - over) + 'px'; } // 한 번 더 재서 넘치면 줄여요
  const W = cv.clientWidth, H = cv.clientHeight, dp = devicePixelRatio || 1; cv.width = W * dp; cv.height = H * dp; const x = cv.getContext('2d'); x.scale(dp, dp); cv.style.touchAction = 'none';
  const L = Math.min(W * .62, H * .42), cx = W / 2, lx0 = cx - L / 2, lx1 = cx + L / 2, foul = H * .9, S = L * .27, headY = H * .06 + S * .866 * 3 + L * .06, BR = L * .102, PR = L * .057, gut = L * .09; // 핀 간격은 원래대로(실제 볼링 비율에 가깝게)
  const home = []; for (let k = 0; k < 4; k++) for (let i = 0; i <= k; i++) home.push([cx + (i - k / 2) * S, headY - k * S * .866]);
  let pins = [], ball = null, rolls = [], frame = 0, inFrame = 0, phase = 'aim', drag = null, msgT = 0, settle = 0, standBefore = 10, aim = 1, wasGut = 0;
  const AIM_T = [cx - S * .58, cx, cx + S * .58], AIM_S = [cx - L * .14, cx, cx + L * .14]; // 조준별 목표(핀 쪽)와 출발 위치. 가운데 = 1번 핀 정면(정면으로 맞으면 핀이 갈라지기 쉬워요)
  const paintAim = () => [...c.ar.querySelectorAll('#baim button')].forEach(b => { const on = +b.dataset.a === aim; b.style.background = on ? '#3d8bff' : '#ffffff10'; b.style.borderColor = on ? '#9cc4ff' : '#ffffff22'; });
  c.ar.querySelectorAll('#baim button').forEach(b => b.onclick = () => { if (phase !== 'aim') return; aim = +b.dataset.a; paintAim(); TB.tone(600 + aim * 80, .04); });
  const msg = t => { c.$('#bm').textContent = t; };
  const rack = () => { pins = home.map(([px, py]) => ({ x: px, y: py, hx: px, hy: py, vx: 0, vy: 0, down: 0, gone: 0, tilt: 0 })); };
  const standing = () => pins.filter(p => !p.down).length;
  // ----- 점수 계산 (표준 볼링) -----
  const frames = () => { const F = []; let i = 0; for (let f = 0; f < 10; f++) { if (i >= rolls.length) { F.push({ r: [], s: null }); continue; }
      if (f < 9) { if (rolls[i] === 10) { F.push({ r: [10], s: rolls[i + 2] != null ? 10 + rolls[i + 1] + rolls[i + 2] : null }); i += 1; }
        else { const a = rolls[i], b = rolls[i + 1]; if (b == null) { F.push({ r: [a], s: null }); i += 1; continue; } F.push({ r: [a, b], s: a + b === 10 ? (rolls[i + 2] != null ? 10 + rolls[i + 2] : null) : a + b }); i += 2; } }
      else { const r = rolls.slice(i, i + 3), need = r[0] === 10 || (r[0] + (r[1] || 0) === 10 && r.length >= 2) ? 3 : 2; F.push({ r, s: r.length >= need ? r.reduce((a, b) => a + b, 0) : null, tenth: 1 }); i += r.length; } }
    let run = 0; return F.map(fr => { if (fr.s != null) { run += fr.s; return { ...fr, cum: run }; } return { ...fr, cum: null }; }); };
  const total = () => { const F = frames(); let t = 0; F.forEach(f => { if (f.cum != null) t = f.cum; }); return t; };
  // 시간이 끝나면: 이미 굴린 공 점수만 (보너스가 덜 채워진 스트라이크·스페어도 굴린 만큼만 더해요)
  const partial = () => { let s = 0, i = 0; for (let f = 0; f < 10 && i < rolls.length; f++) { if (f < 9) { if (rolls[i] === 10) { s += 10 + (rolls[i + 1] || 0) + (rolls[i + 2] || 0); i++; } else { const a = rolls[i], b = rolls[i + 1] || 0; s += a + b + (a + b === 10 ? (rolls[i + 2] || 0) : 0); i += 2; } } else { s += rolls.slice(i).reduce((a, b) => a + b, 0); i = rolls.length; } } return s; };
  const num = v => v ? String(v) : '-';
  const mark = (fr, k) => { const r = fr.r, v = r[k]; if (v == null) return '';
    if (!fr.tenth) { if (k === 0) return v === 10 ? 'X' : num(v); return r[0] + v === 10 ? '/' : num(v); }
    if (k === 0) return v === 10 ? 'X' : num(v);
    if (k === 1) return r[0] === 10 ? (v === 10 ? 'X' : num(v)) : (r[0] + v === 10 ? '/' : num(v));
    if (r[0] === 10 && r[1] === 10) return v === 10 ? 'X' : num(v); if (r[0] === 10) return r[1] + v === 10 ? '/' : num(v); return v === 10 ? 'X' : num(v); };
  const drawSB = () => { const F = frames(); c.$('#bsb').innerHTML = F.map((fr, i) => `<div style="background:${i === frame && phase !== 'end' ? '#3d8bff33' : '#ffffff0d'};border:1px solid ${i === frame && phase !== 'end' ? '#3d8bff' : '#ffffff22'};border-radius:6px;padding:2px 1px;text-align:center"><div style="color:#a59fba">${i + 1}</div><div style="display:flex;justify-content:center;gap:2px;min-height:14px;color:#ffd23f">${[0, 1, 2].slice(0, i === 9 ? 3 : 2).map(k => `<span>${mark(fr, k)}</span>`).join('')}</div><div style="color:#fff;min-height:14px">${fr.cum != null ? fr.cum : ''}</div></div>`).join(''); c.score(total(), total() + '점'); };
  // ----- 던지기 -----
  const toL = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, performance.now()]; };
  // 짧게 위로 한 번 밀면 굴러가요: 위로 민 빠르기 → 세기(너무 약하지 않게 바닥값), 좌우로 그은 만큼 → 회전(선택)
  cv.onpointerdown = e => { e.preventDefault(); if (phase !== 'aim' || c.paused()) return; const p = toL(e); if (p[1] < H * .45) return; drag = [p]; try { cv.setPointerCapture(e.pointerId); } catch (er) {} };
  cv.onpointermove = e => { if (drag) { drag.push(toL(e)); if (drag.length > 60) drag.shift(); } };
  cv.onpointerup = cv.onpointercancel = e => { if (!drag) return; const P = drag; drag = null; if (P.length < 2) return; const a = P[0], b = P[P.length - 1];
    const up = a[1] - b[1]; if (up < 22) { msg('아래에서 위로 짧게 쓱 밀어요!'); return; }
    const dt = Math.max(.03, (b[2] - a[2]) / 1000), pw = Math.max(0, Math.min(1, (up / dt - 250) / 1500)); // 0~1 세기
    const side = b[0] - a[0], hook = Math.abs(side) < 18 ? 0 : Math.max(-1, Math.min(1, side / (W * .22)));
    launch(pw, hook, Math.abs(side) < 18 ? side / Math.max(1, up) : 0); };
  // 세기·회전·비뚤어짐(회전 없이 옆으로 살짝 밀린 정도)으로 굴려요
  const launch = (pw, hook, wob) => {
    // 스트라이크 포켓(1번과 3번/2번 핀 사이)은 옆에서 회전을 걸어 휘어 들어가야 맞아요: 회전이 목표를 안쪽으로 당겨요. 비뚤게 밀면 오차가 커져요
    const x0 = AIM_S[aim], vy = -H * (.62 + .32 * pw), T = (foul - BR * 1.2 - headY) / -vy, drift = hook * L * .2, tgt = AIM_T[aim] + hook * S * .45 + (Math.random() - .5) * L * .08 + (wob || 0) * L * .3;
    // 회전이 있으면 반대쪽으로 출발해 목표로 휘어 들어가요: x(t) = x0 + vx·t + k·t³/6, 핀에 닿을 때 목표에 오도록
    const k = 6 * drift / (T * T * T), vx = (tgt - drift - x0) / T;
    ball = { x: x0, y: foul - BR * 1.2, vx, vy, k, t: 0, spin: hook, gut: 0, rot: 0 }; wasGut = 0; phase = 'roll'; standBefore = standing(); settle = 0; TB.tone(220 + pw * 120, .2);
    msg(hook ? `회전! 공이 ${hook < 0 ? '왼쪽' : '오른쪽'}으로 휘어 들어가요` : pw > .7 ? '강하게 데굴데굴!' : '데굴데굴…'); };
  if (window.__T) window.__T.bowl = { launch: (a, pw, hook, wob) => { if (phase !== 'aim') return 0; aim = a; launch(pw, hook, wob || 0); return 1; }, get phase() { return phase; }, get rolls() { return rolls; }, get frame() { return frame; }, get first() { return inFrame === 0 || standing() === 10; } };
  const collide = (A, B, ra, rb, ma, mb) => { const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy), m = ra + rb; if (d >= m || d === 0) return 0; const nx = dx / d, ny = dy / d, ov = m - d;
    A.x -= nx * ov * mb / (ma + mb); A.y -= ny * ov * mb / (ma + mb); B.x += nx * ov * ma / (ma + mb); B.y += ny * ov * ma / (ma + mb);
    const rv = (B.vx - A.vx) * nx + (B.vy - A.vy) * ny; if (rv > 0) return 1; const j = -(1.6) * rv / (1 / ma + 1 / mb); A.vx -= j * nx / ma; A.vy -= j * ny / ma; B.vx += j * nx / mb; B.vy += j * ny / mb;
    // 옆으로 튀는 힘(핀 액션)을 조금 더해요
    const tx = -ny, ty = nx, tj = (Math.random() - .5) * Math.abs(j) * .32; B.vx += tx * tj / mb; B.vy += ty * tj / mb; return 1; };
  const step = dt => { if (ball) { const b = ball;
      if (!b.gut) { b.t += dt; b.vx += (b.y > headY ? b.k * b.t : 0) * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vy * dt / BR + b.spin * dt * 4;
        if (b.x < lx0 + BR * .6 || b.x > lx1 - BR * .6) { b.gut = b.x < cx ? -1 : 1; wasGut = 1; b.vx = 0; TB.tone(120, .25); msg('앗, 거터!'); } }
      else { b.x = b.gut < 0 ? lx0 - gut / 2 : lx1 + gut / 2; b.y += b.vy * dt; }
      if (!b.gut) for (const p of pins) if (!p.gone && collide(b, p, BR, PR, 3.2, 1)) { if (!p.hit) { p.hit = 1; TB.tone(300 + Math.random() * 300, .05); } } }
    for (const p of pins) { if (p.gone) continue; p.x += p.vx * dt; p.y += p.vy * dt; const f = Math.exp(-2.2 * dt); p.vx *= f; p.vy *= f;
      if (!p.down && (Math.hypot(p.x - p.hx, p.y - p.hy) > PR * .62 || Math.hypot(p.vx, p.vy) > L * .37)) { p.down = 1; p.tilt = Math.atan2(p.vy, p.vx); } // 살짝 흔들린 핀은 서 있어요
      if (p.x < lx0 - gut || p.x > lx1 + gut || p.y < headY - S * 3.4) { p.down = 1; p.gone = 1; } }
    for (let i = 0; i < pins.length; i++) for (let k = i + 1; k < pins.length; k++) { const a = pins[i], b2 = pins[k]; if (a.gone || b2.gone) continue; if (collide(a, b2, PR, PR, 1, 1)) { a.down = a.down || (Math.hypot(a.vx, a.vy) > L * .21) ? 1 : a.down; b2.down = b2.down || (Math.hypot(b2.vx, b2.vy) > L * .21) ? 1 : b2.down; } } };
  const finishRoll = () => { const n = standBefore - standing(); rolls.push(n); const F = frames(); TB.vib && TB.vib(n === 10 ? [60, 40, 120] : 30);
    let t = n === 10 && standBefore === 10 ? '🎳 스트라이크!' : standing() === 0 ? '✨ 스페어!' : n === 0 ? (wasGut ? '거터… 0개' : '아깝다, 0개!') : `${n}개 쓰러뜨렸어요`;
    // 다음 투구 정하기
    if (frame < 9) { if (standing() === 0 || inFrame === 1) { frame++; inFrame = 0; rack(); } else { inFrame = 1; pins.forEach(p => { if (p.down) p.gone = 1; }); } }
    else { const r = F[9].r; const done = r.length === 3 || (r.length === 2 && r[0] + r[1] < 10 && r[0] !== 10); if (done) { phase = 'end'; ball = null; drawSB(); msg(t + ` · 끝! ${total()}점`); c.after(() => c.done(total(), `${total()}점`), 1500); return; }
      if (standing() === 0) rack(); else pins.forEach(p => { if (p.down) p.gone = 1; }); inFrame++; }
    phase = 'aim'; ball = null; drawSB(); msg(t + (frame < 10 ? ` · ${frame + 1}프레임 ${inFrame + 1}구` : '')); if (n === 10 && standBefore === 10) TB.tone(1046, .2); };
  // ----- 그리기 -----
  const draw = () => { x.fillStyle = '#14121f'; x.fillRect(0, 0, W, H);
    const lg = x.createLinearGradient(lx0, 0, lx1, 0); lg.addColorStop(0, '#c99a5c'); lg.addColorStop(.5, '#e8c48c'); lg.addColorStop(1, '#c99a5c'); x.fillStyle = lg; x.fillRect(lx0, 0, L, H);
    x.strokeStyle = '#00000014'; x.lineWidth = 1; for (let i = 1; i < 13; i++) { const xx = lx0 + i * L / 13; x.beginPath(); x.moveTo(xx, 0); x.lineTo(xx, H); x.stroke(); }
    x.fillStyle = '#3a3550'; x.fillRect(lx0 - gut, 0, gut, H); x.fillRect(lx1, 0, gut, H);
    x.fillStyle = '#7a4a2a'; for (let i = 0; i < 7; i++) { const ax = lx0 + L * (i + 1) / 8, ay = H * .66 + Math.abs(i - 3) * 8; x.beginPath(); x.moveTo(ax, ay - 8); x.lineTo(ax - 4, ay); x.lineTo(ax + 4, ay); x.fill(); }
    x.fillStyle = '#ff5a5f'; x.fillRect(lx0, foul, L, 3); x.fillStyle = '#0a0912'; x.fillRect(lx0 - gut, 0, L + gut * 2, headY - S * 3.2);
    for (const p of [...pins].sort((a, b) => a.y - b.y)) { if (p.gone) continue; if (p.down) { x.save(); x.translate(p.x, p.y); x.rotate(p.tilt); x.fillStyle = '#f4f1ea'; x.beginPath(); x.ellipse(0, 0, PR * 2, PR * .8, 0, 0, 7); x.fill(); x.fillStyle = '#ff5a5f'; x.fillRect(PR * .4, -PR * .8, PR * .3, PR * 1.6); x.restore(); }
      else { x.fillStyle = '#0003'; x.beginPath(); x.ellipse(p.x + 2, p.y + 3, PR, PR * .7, 0, 0, 7); x.fill(); const g = x.createRadialGradient(p.x - PR * .3, p.y - PR * .3, 1, p.x, p.y, PR); g.addColorStop(0, '#fff'); g.addColorStop(1, '#d9d4c8'); x.fillStyle = g; x.beginPath(); x.arc(p.x, p.y, PR, 0, 7); x.fill(); x.strokeStyle = '#ff5a5f'; x.lineWidth = Math.max(1.5, PR * .25); x.beginPath(); x.arc(p.x, p.y, PR * .62, 0, 7); x.stroke(); } }
    const bx = ball ? ball.x : AIM_S[aim], by = ball ? ball.y : foul - BR * 1.2;
    if (phase !== 'end' && (ball || phase === 'aim')) { const g = x.createRadialGradient(bx - BR * .35, by - BR * .35, 1, bx, by, BR); g.addColorStop(0, '#6ea8ff'); g.addColorStop(1, '#1d3d8f'); x.fillStyle = g; x.beginPath(); x.arc(bx, by, BR, 0, 7); x.fill();
      const rt = ball ? ball.rot : 0; x.fillStyle = '#0a1a40'; [[-.3, -.35], [.05, -.42], [-.1, -.1]].forEach(([u, v]) => { const ca = Math.cos(rt), sa = Math.sin(rt); x.beginPath(); x.arc(bx + (u * ca - v * sa) * BR, by + (u * sa + v * ca) * BR * .6, BR * .12, 0, 7); x.fill(); }); }
    if (drag && drag.length > 1) { x.strokeStyle = '#ffd23faa'; x.lineWidth = 3; x.beginPath(); drag.forEach((q, i) => i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); x.stroke(); }
    if (phase === 'aim') { x.strokeStyle = '#ffd23fcc'; x.lineWidth = 2; x.setLineDash([6, 6]); x.beginPath(); x.moveTo(AIM_S[aim], foul - BR * 1.2); x.lineTo(AIM_T[aim], headY + S * .4); x.stroke(); x.setLineDash([]); x.fillStyle = '#ffd23f'; x.beginPath(); x.arc(AIM_T[aim], headY + S * .4, 5, 0, 7); x.fill();
      x.fillStyle = '#ffffffcc'; x.font = `800 ${Math.max(13, W * .033)}px 'Gothic A1',sans-serif`; x.textAlign = 'center'; x.fillText(drag ? '옆으로 그으면 회전이 걸려요' : '👆 아래에서 위로 짧게 쓱! (옆으로 그으면 회전)', cx, H * .97); } };
  let last = performance.now();
  c.every(() => { const n = performance.now(), dt = Math.min(.033, (n - last) / 1000); last = n; if (c.paused()) return;
    if (phase === 'roll') { for (let k = 0; k < 4; k++) step(dt / 4);
      const moving = pins.some(p => !p.gone && Math.hypot(p.vx, p.vy) > L * .05); if (ball && ball.y < headY - S * 3.6) ball = null;
      if (!ball && !moving) { settle += dt; if (settle > .5) finishRoll(); } else settle = 0; }
    draw(); }, 16);
  rack(); drawSB(); paintAim();
  c.time(c.D || 150, () => { if (phase !== 'end') { phase = 'end'; const s = partial(); c.done(s, `${s}점 (${Math.min(10, frame + (inFrame ? 1 : 0))}프레임까지)`); } });
} },
{ id: 'throw', n: '멀리 날리기', u: 'm', cat: '조작', icon: 'run', kind: 'speed', est: 3, dur: 45, d: '새총 날리기! 새총에 걸린 **콩주머니를 뒤로 쭉 당겼다가 놓으면** 날아가요. **많이 당길수록 세게**, 당기는 **방향이 날아가는 각도**예요 (45° 근처가 가장 멀리!). 점선이 예상 경로를 보여 줘요. **🌬️ 바람**이 던질 때마다 바뀌고(오른쪽 위 화살표), 땅에 떨어지면 **통통 튀고 굴러가다 멈춘 곳**이 기록! 당길수록 폰이 부르르 떨려요. **3번** 던져서 **가장 먼 기록**으로 순위!', run(c) {
  c.ar.innerHTML = TB.goalHtml('throw') + '<div class="msg" id="tm" style="flex:none">1번째 · 콩주머니를 뒤로 당겼다가 놓아요!</div><canvas class="cv"></canvas><div class="row" id="tr" style="flex:none;justify-content:center;gap:10px;font:400 20px \'Black Han Sans\'"></div>';
  const cv = c.ar.querySelector('canvas'); { const top = cv.getBoundingClientRect().top + (scrollY || 0); cv.style.height = Math.max(260, Math.min(600, (innerHeight || 700) - top - 60)) + 'px'; }
  const W = cv.clientWidth, H = cv.clientHeight, dp = devicePixelRatio || 1; cv.width = W * dp; cv.height = H * dp; const x = cv.getContext('2d'); x.scale(dp, dp); cv.style.touchAction = 'none';
  // 세상 단위는 m: 새총 위치 (0, 4.2m 높이의 언덕 위), 땅 y=0. 화면은 1m = PPM 픽셀, 카메라가 콩주머니를 따라가요
  const G = 9.8, VMAX = 31, PPM0 = Math.max(7, Math.min(W / 26, H / 16)), GY = H * .84, AX = W * .36, SH = 4.2, AY0 = GY - SH * PPM0, RMAX = Math.min(W * .34, H * .32), /* 12/11: 더 뒤로 당길 수 있어요 (예전보다 약 1.5배) */ BR0 = Math.max(9, PPM0 * .5), BR = BR0;
  let phase = 'aim', pull = null, fing = null, fly = null, tries = [], best = 0, cam = 0, marks = [], z = 1, vibAt = 0, vibK = 0;
  /* 🌬️ 바람: 던질 때마다 방향·세기가 바뀌어요(판 시드라 모두 같은 순서 = 공평). 날아가는 동안 돌풍으로 살짝 출렁여요 */
  const WIND = [0, 1, 2].map(() => ({ a: +((c.r() * 2 - 1) * 1.0).toFixed(2), g: .25 + c.r() * .45, ph: c.r() * 6.28 })), wind = () => WIND[Math.min(2, tries.length)]; // z = 확대 비율 (높이 날면 화면을 멀리 보여 줘요)
  const AY = AY0;
  const msg = t => { c.$('#tm').textContent = t; }, showR = () => { c.$('#tr').innerHTML = [0, 1, 2].map(i => `<span style="padding:4px 10px;border-radius:10px;background:${tries[i] != null && tries[i] === best && best > 0 ? '#ffd23f33' : '#ffffff10'}">${i + 1}차 ${tries[i] == null ? '—' : tries[i] ? tries[i].toFixed(1) + 'm' : '반칙'}</span>`).join(''); c.score(best * 10, best.toFixed(1) + 'm'); };
  const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  // 당긴 정도: 새총 고무줄 중심에서 손가락까지 (최대 RMAX)
  const setPull = ([px, py]) => { let dx = px - AX, dy = py - AY; const d = Math.hypot(dx, dy); if (d > RMAX) { dx *= RMAX / d; dy *= RMAX / d; } pull = { dx, dy, k: Math.min(1, d / RMAX) };
    // 📳 당길수록 팽팽한 진동: 10% 단계마다, 그리고 0.15초마다 세기에 맞춰 짧게 (지원되는 폰)
    const n = performance.now(), st = Math.floor(pull.k * 10); if (TB.vib && pull.k > .15 && (st !== vibK || n - vibAt > 150)) { vibK = st; vibAt = n; TB.vib(Math.round(6 + pull.k * pull.k * 34)); } };
  const PPMz = () => PPM0 * z;
  const launchV = () => { const k = pull.k, d = Math.hypot(pull.dx, pull.dy) || 1, ux = -pull.dx / d, uy = pull.dy / d; return { vx: ux * VMAX * k, vy: uy * VMAX * k }; }; // 화면 아래 = 세상 위쪽 반대
  const release = () => { if (phase !== 'aim' || !pull) return; const p0 = pull; pull = null;
    if (Math.hypot(p0.dx, p0.dy) < 6) { msg('조금 더 뒤로 당겼다가 놓아요!'); return; } // 손가락이 거의 안 움직였으면 그냥 놓은 것
    pull = p0; const v = launchV(); pull = null;
    const back = v.vx <= 0; fly = { x: 0, y: SH, vx: v.vx, vy: v.vy, t: 0, trail: [], back, land: null, rot: 0, bn: 0, wd: wind() }; phase = 'fly'; TB.tone(back ? 200 : 520 + p0.k * 300, .12); TB.vib && TB.vib([40, 30, Math.round(40 + p0.k * 60)]); /* 퉁! */
    msg(back ? '앗, 뒤로 날아가요!' : p0.k > .85 ? '최대 힘! 쭉쭉!' : '날아간다~'); };
  cv.onpointerdown = e => { e.preventDefault(); if (phase !== 'aim' || c.paused()) return; fing = e.pointerId; try { cv.setPointerCapture(e.pointerId); } catch (er) {} setPull(pos(e)); };
  cv.onpointermove = e => { if (e.pointerId !== fing || phase !== 'aim') return; setPull(pos(e)); };
  cv.onpointerup = e => { if (e.pointerId !== fing) return; fing = null; release(); };
  cv.onpointercancel = cv.onlostpointercapture = e => { if (fing == null || (e.pointerId != null && e.pointerId !== fing)) return; fing = null; release(); }; // 손가락이 화면 밖으로 나가거나 취소돼도 놓은 것으로
  const sx = m => AX + (m - cam) * PPMz(), sy = m => GY - m * PPMz();
  const scene = () => { const sk = x.createLinearGradient(0, 0, 0, GY); sk.addColorStop(0, '#5fb5ff'); sk.addColorStop(1, '#cfeaff'); x.fillStyle = sk; x.fillRect(0, 0, W, GY);
    // 멀리 있는 언덕(천천히 움직여 깊이감)
    x.fillStyle = '#9fd38f'; x.beginPath(); x.moveTo(0, GY); for (let i = 0; i <= 12; i++) { const hx = i * W / 12, hh = 28 + 22 * Math.sin(i * 1.7 + cam * .02); x.lineTo(hx, GY - hh - 10); } x.lineTo(W, GY); x.fill();
    x.fillStyle = '#ffffffcc'; for (let i = 0; i < 4; i++) { const cxx = ((i * W * .37 - cam * PPMz() * .15) % (W * 1.4) + W * 1.4) % (W * 1.4) - W * .2, cy = H * (.12 + i % 2 * .1); x.beginPath(); x.ellipse(cxx, cy, 34, 12, 0, 0, 7); x.ellipse(cxx + 22, cy - 8, 22, 12, 0, 0, 7); x.fill(); }
    const gr = x.createLinearGradient(0, GY, 0, H); gr.addColorStop(0, '#4fae5c'); gr.addColorStop(1, '#2f7a3f'); x.fillStyle = gr; x.fillRect(0, GY, W, H - GY);
    // 거리 표시: 10m마다 깃발과 줄
    x.textAlign = 'center'; x.font = "800 12px 'Gothic A1'"; const m0 = Math.floor(cam / 10) * 10 - 10;
    for (let m = Math.max(10, m0); m < cam + W / PPMz() + 10; m += 10) { const X = sx(m); if (X < -20 || X > W + 20) continue; x.strokeStyle = '#ffffff88'; x.lineWidth = 2; x.beginPath(); x.moveTo(X, GY); x.lineTo(X, H); x.stroke(); x.fillStyle = '#fff'; x.fillText(m + 'm', X, H - 6); x.fillStyle = m % 50 ? '#ffd23f' : '#ff5a5f'; x.fillRect(X, GY - 22, 2, 22); x.beginPath(); x.moveTo(X + 2, GY - 22); x.lineTo(X + 14, GY - 17); x.lineTo(X + 2, GY - 12); x.fill(); }
    // 지난 기록 표시
    marks.forEach((m, i) => { if (!m) return; const X = sx(m); if (X < -10 || X > W + 10) return; x.fillStyle = m === best ? '#ffd23f' : '#ffffffaa'; x.beginPath(); x.arc(X, GY + 4, 4, 0, 7); x.fill(); x.fillText(`${i + 1}차`, X, GY + 18); }); };
  const sling = (front) => { const X = sx(0), Y = GY; // 나무 새총 (Y자)
    if (!front) { x.strokeStyle = '#6b3f1f'; x.lineWidth = Math.max(6, PPMz() * .35); x.lineCap = 'round'; x.beginPath(); x.moveTo(X, Y); x.lineTo(X, sy(SH) + PPMz() * .9); x.stroke(); x.beginPath(); x.moveTo(X, sy(SH) + PPMz() * .9); x.lineTo(X - PPMz() * .7, sy(SH) - PPMz() * .2); x.stroke(); }
    else { x.strokeStyle = '#8a5428'; x.lineWidth = Math.max(6, PPMz() * .35); x.lineCap = 'round'; x.beginPath(); x.moveTo(X, sy(SH) + PPMz() * .9); x.lineTo(X + PPMz() * .7, sy(SH) - PPMz() * .2); x.stroke(); } };
  // 🌬️ 바람 표시 (오른쪽 위): 화살표 방향·길이 = 바람 방향·세기, 깃발이 펄럭여요
  const windHud = () => { const w = fly ? fly.wd : wind(); if (!w || phase === 'end') return; const a = w.a, t = performance.now() / 1000, gx = W - 118, gy = 12;
    x.fillStyle = '#0007'; x.beginPath(); if (x.roundRect) x.roundRect(gx, gy, 106, 46, 12); else x.rect(gx, gy, 106, 46); x.fill();
    x.fillStyle = '#fff'; x.font = "800 12px 'Gothic A1'"; x.textAlign = 'left'; x.fillText(Math.abs(a) < .15 ? '🌬️ 바람 거의 없음' : `🌬️ ${a > 0 ? '뒷바람' : '맞바람'} ${Math.abs(a).toFixed(1)}`, gx + 8, gy + 17);
    const L = 12 + Math.abs(a) * 70, cx0 = gx + 53, cy0 = gy + 33, d = a >= 0 ? 1 : -1, wob = Math.sin(t * 6) * 2 * (1 + (fly ? w.g : 0)); x.strokeStyle = Math.abs(a) > .65 ? '#ff8a5a' : '#9fe0ff'; x.lineWidth = 4; x.lineCap = 'round';
    x.beginPath(); x.moveTo(cx0 - d * L / 2, cy0); x.quadraticCurveTo(cx0, cy0 + wob, cx0 + d * L / 2, cy0); x.stroke(); x.beginPath(); x.moveTo(cx0 + d * L / 2, cy0); x.lineTo(cx0 + d * (L / 2 - 8), cy0 - 6); x.moveTo(cx0 + d * L / 2, cy0); x.lineTo(cx0 + d * (L / 2 - 8), cy0 + 6); x.stroke(); };
  const bag = (X, Y, rot) => { const BR = Math.max(6, BR0 * Math.max(.6, z)); x.save(); x.translate(X, Y); x.rotate(rot || 0); const g = x.createRadialGradient(-BR * .3, -BR * .3, 1, 0, 0, BR); g.addColorStop(0, '#ffb15c'); g.addColorStop(1, '#e06a12'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, BR, 0, 7); x.fill(); x.strokeStyle = '#8a3d06'; x.lineWidth = 2; x.stroke(); x.strokeStyle = '#fff6'; x.setLineDash([3, 3]); x.beginPath(); x.arc(0, 0, BR * .62, 0, 7); x.stroke(); x.setLineDash([]); x.fillStyle = '#5a2a05'; x.beginPath(); x.arc(-BR * .3, -BR * .1, BR * .12, 0, 7); x.arc(BR * .3, -BR * .1, BR * .12, 0, 7); x.fill(); x.restore(); };
  let last = performance.now();
  c.every(() => { const n = performance.now(), dt = Math.min(.05, (n - last) / 1000); last = n; if (c.paused()) return;
    if (phase === 'fly') { const f = fly; for (let k = 0; k < 4; k++) { const h = dt * 1.8 / 4; /* 실제보다 1.8배 빠르게 날아가요 (기다림 줄이기) */
        if (!f.roll) { f.t2 = (f.t2 || 0) + h; const wa = f.back ? 0 : f.wd.a * (1 + f.wd.g * Math.sin(f.t2 * 2.3 + f.wd.ph)); /* 바람 + 돌풍 */ f.vx += wa * h; f.vy -= G * h; f.x += f.vx * h; f.y += f.vy * h; f.rot += f.vx * h * .4;
          if (f.y <= 0) { f.y = 0; if (f.back) { f.land = 1; f.vx = 0; f.vy = 0; } else if (-f.vy > 3.5 && f.bn < 3) { f.bn++; f.vy = -f.vy * .28; f.vx *= .45; TB.tone(240 - f.bn * 30, .06); TB.vib && TB.vib(20); } /* 통통 튀어요 */ else { f.roll = 1; f.vy = 0; } } }
        else if (!f.land) { const dec = 1.2 * G * h; f.vx = Math.max(0, f.vx - dec); f.x += f.vx * h; f.rot += f.vx * h * 1.6; if (f.vx <= .05) { f.land = 1; f.vx = 0; } } /* 굴러가다 멈춰요 */ }
      f.t += dt; if (!f.land && !f.roll) { f.trail.push([f.x, f.y]); if (f.trail.length > 400) f.trail.shift(); }
      const zt = Math.max(.3, Math.min(1, (GY - 40) / ((f.y + 4) * PPM0))); z += (zt - z) * Math.min(1, dt * 4); const tc = Math.max(0, f.x - (W * .5 - AX) / PPMz()); cam += (tc - cam) * Math.min(1, dt * 6);
      if (f.land && !f.done) { f.done = 1; const dist = f.back ? 0 : Math.round(f.x * 10) / 10; tries.push(dist); marks.push(dist); best = Math.max(best, dist); showR(); TB.vib && TB.vib(f.back ? 120 : 40); TB.tone(f.back ? 180 : 880, .15);
        msg(f.back ? '반칙! 앞으로 날려야 해요' : `${dist.toFixed(1)}m!${dist === best ? ' 지금 최고 기록!' : ''}`);
        c.after(() => { if (tries.length >= 3) { phase = 'end'; msg(`끝! 최고 기록 ${best.toFixed(1)}m`); c.done(Math.round(best * 10), `${best.toFixed(1)}m`); return; } phase = 'aim'; fly = null; marks = marks.slice(); msg(`${tries.length + 1}번째 · 뒤로 당겼다가 놓아요!`); }, 1500); } }
    else if (phase === 'aim') { cam += (0 - cam) * Math.min(1, dt * 5); z += (1 - z) * Math.min(1, dt * 4); }
    scene(); sling(false);
    if (phase === 'aim') { const P = pull ? [AX + pull.dx, AY + pull.dy] : [AX, AY];
      // 고무줄(뒤), 콩주머니, 고무줄(앞)
      x.strokeStyle = '#3a1d0a'; x.lineWidth = 4; x.beginPath(); x.moveTo(sx(0) - PPMz() * .7, sy(SH) - PPMz() * .2); x.lineTo(P[0], P[1]); x.stroke();
      if (pull && Math.hypot(pull.dx, pull.dy) >= 6) { const v = launchV(), ang = Math.atan2(v.vy, v.vx) * 180 / Math.PI;
        // 예상 경로(처음 60%만 점선으로: 끝은 직접 맞혀 봐요)
        const T = Math.max(.1, 2 * Math.max(0, v.vy) / G + .3); x.fillStyle = '#ffffffdd'; for (let k = 1; k <= 16; k++) { const t = T * .6 * k / 16, wx = v.vx * t, wy = SH + v.vy * t - G * t * t / 2; if (wy < 0) break; x.beginPath(); x.arc(sx(wx), sy(wy), Math.max(2, 4.5 - k * .15), 0, 7); x.fill(); }
        // 힘 막대와 각도
        x.fillStyle = '#0006'; x.fillRect(10, 10, W * .42, 14); x.fillStyle = pull.k > .85 ? '#ff5a5f' : pull.k > .5 ? '#ffd23f' : '#2fd18b'; x.fillRect(10, 10, W * .42 * pull.k, 14); x.fillStyle = '#fff'; x.font = "800 12px 'Gothic A1'"; x.textAlign = 'left'; x.fillText(`힘 ${Math.round(pull.k * 100)}% · 각도 ${Math.round(ang)}°${v.vx <= 0 ? ' (뒤쪽! 반칙)' : ''}`, 12, 40); }
      else { x.fillStyle = '#ffffffdd'; x.font = "800 13px 'Gothic A1'"; x.textAlign = 'center'; x.fillText('👈 콩주머니를 뒤(왼쪽 아래)로 당겨요', W * .6, AY - PPMz() * 1.6); }
      windHud(); bag(P[0], P[1], 0); sling(true); x.strokeStyle = '#3a1d0a'; x.lineWidth = 4; x.beginPath(); x.moveTo(P[0], P[1]); x.lineTo(sx(0) + PPMz() * .7, sy(SH) - PPMz() * .2); x.stroke(); }
    else if (fly) { sling(true); x.strokeStyle = '#ffffffaa'; x.lineWidth = 2; x.setLineDash([2, 5]); x.beginPath(); fly.trail.forEach(([a, b2], i) => i ? x.lineTo(sx(a), sy(b2)) : x.moveTo(sx(a), sy(b2))); x.stroke(); x.setLineDash([]);
      x.fillStyle = '#0004'; x.beginPath(); x.ellipse(sx(fly.x), GY + 3, BR, BR * .35, 0, 0, 7); x.fill(); bag(sx(fly.x), sy(fly.y) - (fly.land || fly.roll || fly.y < .3 ? BR * .6 : 0), fly.rot);
      x.fillStyle = '#fff'; x.font = "400 22px 'Black Han Sans'"; x.textAlign = 'left'; x.fillText(`${Math.max(0, fly.x).toFixed(1)}m${fly.roll && !fly.land ? ' 데굴데굴…' : ''}`, 12, 34); windHud(); }
    else { sling(true); } }, 16);
  showR(); c.time(c.D || 45, () => { if (phase !== 'end') { phase = 'end'; c.done(Math.round(best * 10), `${best.toFixed(1)}m`); } });
} },
{ id: 'gun', n: '딱총 서바이벌', u: '초', cat: '조작', icon: 'star', kind: 'tense', est: 4, dur: 60, noAuto: 1, d: '**큰 화면이 경기장!** 모두가 한꺼번에 들어가요. 폰 **왼쪽 조이스틱**으로 내 캐릭터를 움직이고, **오른쪽 🔫 버튼을 누르고 있으면** 보는 방향으로 딱총알이 나가요. **목숨 3개**, 맞으면 하나씩 줄고 0이면 **아웃(관전)**. 상자 뒤에 숨을 수 있어요. **끝까지 살아남은 사람이 1등**, 그다음은 오래 버틴 순(같으면 맞힌 수)', run(c) {
  // 위치·총알·명중은 진행자 컴퓨터가 계산해요. 폰은 조종기: 방향과 발사 버튼 상태가 바뀔 때만 보내요 (신호 아끼기)
  if (!c.t0) { c.ar.innerHTML = '<div class="ar"><div style="font-size:64px">🔫</div><h2>딱총 서바이벌은 연습 없이 바로 해요</h2><p class="msg">모두가 큰 화면 경기장에 함께 들어가는 게임이에요!</p></div>'; c.time(3, () => c.done(0, '연습 없음')); return; }
  // 화면: 위 = 미니 경기장(진행자가 0.5초마다 보내는 공개 상태 + 부드럽게 이어 그리기, 내 캐릭터 강조) / 아래 = 조이스틱(왼쪽 넓게) + 발사(오른쪽)
  c.ar.innerHTML = `<div style="position:absolute;inset:4px 10px 8px;display:flex;flex-direction:column;gap:8px;touch-action:none;user-select:none;-webkit-user-select:none">
    <div style="flex:none;display:flex;justify-content:space-between;align-items:center;gap:8px;font:800 13px 'Gothic A1';color:#c8c3d8"><span>🎯 <b style="color:#ffd23f" id="gme">나</b> · 금색 테두리 ▼나</span><span id="gst" style="font:400 24px 'Black Han Sans';letter-spacing:2px">❤️❤️❤️</span></div>
    <div style="flex:1 1 0;min-height:120px;position:relative;border-radius:16px;overflow:hidden;border:1px solid #ffffff22;pointer-events:none"><canvas id="gcv" style="position:absolute;inset:0;width:100%;height:100%;display:block"></canvas><div id="gwait" style="position:absolute;inset:0;display:grid;place-items:center;font:800 14px 'Gothic A1';color:#a59fba">경기장을 불러오는 중…</div></div>
    <div style="flex:none;height:min(42vh,300px);display:grid;grid-template-columns:minmax(0,1.35fr) minmax(104px,.65fr);gap:10px">
      <div id="gj" style="position:relative;overflow:hidden;border-radius:24px;background:radial-gradient(ellipse at 50% 48%,#344d6a 0,#20263b 55%,#171624 100%);border:1px solid #a6d8ff55;box-shadow:inset 0 0 32px #25c7e822,0 10px 28px #0005;touch-action:none"><div style="position:absolute;left:0;right:0;bottom:8px;text-align:center;font:800 12px 'Gothic A1';color:#ffffff66;pointer-events:none">이 칸 어디든 엄지를 대고 밀어요</div><div id="gjb" style="position:absolute;left:50%;top:50%;width:clamp(110px,32vw,150px);height:clamp(110px,32vw,150px);transform:translate(-50%,-50%);border-radius:50%;border:2px solid #d9efff88;background:radial-gradient(circle at 35% 25%,#ffffff30,#23364e99 70%);box-shadow:0 8px 18px #0006,inset 0 0 16px #bdeaff22;pointer-events:none"><div style="position:absolute;inset:22%;border-radius:50%;border:1px dashed #ffffff33"></div><div id="gjk" style="position:absolute;left:50%;top:50%;width:46%;height:46%;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle at 35% 28%,#f5fdff,#56d7f0 48%,#1687b1);box-shadow:0 6px 14px #0008"></div></div></div>
      <button id="gf" style="border:1px solid #ffb5b8;border-radius:24px;background:radial-gradient(circle at 50% 28%,#ff9094,#e83f53 65%,#a91f3a);color:#fff;font:400 clamp(24px,7vw,36px) 'Black Han Sans';touch-action:none;box-shadow:0 8px 0 #74182d,0 14px 24px #0007,inset 0 2px 0 #ffffff55;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px">🔫<span style="font:800 12px 'Gothic A1';line-height:1.35">누르고 있으면<br>계속 발사</span></button>
    </div></div>`;
  const gj = c.$('#gj'), gk = c.$('#gjk'), gb = c.$('#gjb'), gf = c.$('#gf'), gcv = c.$('#gcv'); let jx = 0, jy = 0, jid = null, fire = 0, sent = '', lastS = 0, bx = 0, by = 0, queued = 0;
  const put = (e) => { const r = gj.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  // 엄지를 댄 곳이 조이스틱 중심이 돼요(떠다니는 조이스틱). 가운데 12%는 무시(데드존), 그 밖은 완만한 곡선 → 살짝 밀면 천천히, 끝까지 밀면 최고 속도
  const jset = e => { const [ex, ey] = put(e); let dx = ex - bx, dy = ey - by; const R = Math.max(30, gb.clientWidth / 2 - gk.clientWidth / 4), L = Math.hypot(dx, dy); if (L > R) { dx = dx / L * R; dy = dy / L * R; }
    const Lc = Math.hypot(dx, dy), m = Math.min(1, L / R), cm = m < .12 ? 0 : Math.pow((m - .12) / .88, 1.25); jx = Lc ? dx / Lc * cm : 0; jy = Lc ? dy / Lc * cm : 0; gk.style.transform = `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px))`; push(); };
  gj.onpointerdown = e => { e.preventDefault(); if (jid !== null) return; jid = e.pointerId; [bx, by] = put(e); const hw = gb.clientWidth / 2; bx = Math.max(hw, Math.min(gj.clientWidth - hw, bx)); by = Math.max(hw, Math.min(gj.clientHeight - hw, by)); gb.style.left = bx + 'px'; gb.style.top = by + 'px'; try { gj.setPointerCapture(e.pointerId); } catch (er) {} jset(e); };
  gj.onpointermove = e => { if (e.pointerId === jid) jset(e); };
  gj.onpointerup = gj.onpointercancel = gj.onlostpointercapture = e => { if (e.pointerId !== jid) return; jid = null; jx = jy = 0; gk.style.transform = 'translate(-50%,-50%)'; push(); };
  gf.onpointerdown = e => { e.preventDefault(); try { gf.setPointerCapture(e.pointerId); } catch (er) {} fire = 1; gf.style.filter = 'brightness(1.3)'; push(true); TB.vib && TB.vib(15); }; // 손가락이 버튼 밖으로 살짝 밀려도 계속 쏴요
  gf.onpointerup = gf.onpointercancel = () => { if (!fire) return; fire = 0; gf.style.filter = ''; push(true); };
  gf.oncontextmenu = e => e.preventDefault();
   // 이동 방향·세기는 바뀔 때만, 0.2초에 한 번까지 보내요. 발사 버튼은 바로.
   const push = (force) => { const m = Math.hypot(jx, jy); let qx = 0, qy = 0; if (m > .01) { const a = Math.round(Math.atan2(jy, jx) / (Math.PI / 36)) * Math.PI / 36, mm = Math.min(1, Math.round(m * 10) / 10); qx = +(Math.cos(a) * mm).toFixed(2); qy = +(Math.sin(a) * mm).toFixed(2); } // 방향 5° · 세기 10단계
     const k = qx + ',' + qy + ',' + fire, n = performance.now(); if (!force && k === sent && n - lastS < 1500) return; if (!force && n - lastS < 300) { if (!queued) { queued = 1; c.after(() => { queued = 0; push(); }, 305 - (n - lastS)); } return; } /* 12/11: 30명이 동시에 보내도 실시간 서버 한도(초당 약 100개)를 넘지 않게: 바뀔 때만, 최소 0.3초 간격, 가만히 있으면 1.5초마다 */ sent = k; lastS = n; c.send({ x: qx, y: qy, f: fire }); };
  // 미니 경기장 그리기: 받은 스냅샷 이후 흐른 시간만큼 다른 친구는 마지막 속도로, 나는 지금 조이스틱으로 앞질러 그려요(반응이 바로 보이게)
  let prevS = null, curS = null; const Gc = TB.GUN;
  const arena = () => { const G = TB.GUNS; if (!G || G.sid !== c.sid || !Array.isArray(G.P)) return; if (G !== curS) { prevS = curS && curS.sid === G.sid ? curS : null; curS = G; curS._at = performance.now(); } c.$('#gwait').hidden = true;
    const age = Math.min(.5, (performance.now() - curS._at) / 1000), pm = {}; if (prevS) prevS.P.forEach(p => pm[p.k] = p); const dts = prevS ? Math.max(.1, (curS._at - prevS._at) / 1000) : 1;
    const P = curS.P.map(p => { if (p.l <= 0) return p; if (p.k === TB.MYPID) { const mv = Math.hypot(jx, jy) > .01; return Object.assign({}, p, { x: Math.max(20, Math.min(Gc.W - 20, p.x + jx * Gc.SP * age)), y: Math.max(20, Math.min(Gc.H - 20, p.y + jy * Gc.SP * age)), m: mv ? 1 : p.m }); }
      const o = pm[p.k]; if (!o) return p; const vx = (p.x - o.x) / dts, vy = (p.y - o.y) / dts; return Object.assign({}, p, { x: p.x + vx * age, y: p.y + vy * age }); });
    const C = curS.C || [], inC = (X, Y) => C.some(q => X > q.x && X < q.x + q.w && Y > q.y && Y < q.y + q.h);
    const B = (curS.B || []).map(b => [b[0] + Math.cos(b[2]) * Gc.BS * age, b[1] + Math.sin(b[2]) * Gc.BS * age, b[2]]).filter(b => b[0] > 0 && b[0] < Gc.W && b[1] > 0 && b[1] < Gc.H && !inC(b[0], b[1]));
    TB.gunDraw(gcv, { sid: c.sid, C, P, B }, TB.MYPID); };
  let gOn = 1; c.onStop(() => { gOn = 0; }); (function loop() { if (!gOn) return; try { arena(); } catch (e) {} requestAnimationFrame(loop); })();
   c.every(() => { if (performance.now() - lastS > 900) push(true); // 같은 방향으로 계속 밀고 있어도 1초마다 다시 알려서, 진행자 화면이 '손 뗐다'고 착각하지 않게
    const G = TB.GUNS, me = G && G.sid === c.sid && G.L ? G.L[TB.MYPID] : undefined, st = c.$('#gst');
    if (me === undefined) st.textContent = '❤️❤️❤️'; else if (me <= 0) { st.innerHTML = '💀 아웃! <span style="font:800 13px Gothic A1">관전 중</span>'; gf.disabled = true; gf.style.opacity = '.4'; } else st.textContent = '❤️'.repeat(me) + '🖤'.repeat(Math.max(0, 3 - me));
    if (G && G.sid === c.sid && G.alive != null) c.score(G.alive, `생존 ${G.alive}명`);
    if (G && G.sid === c.sid && Array.isArray(G.P)) { const m = G.P.find(q => q.k === TB.MYPID), e = c.$('#gme'); if (m && e && !e.dataset.ok) { e.dataset.ok = 1; e.innerHTML = `<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${m.c};vertical-align:middle"></span> ${TB.esc(m.n)}`; } } }, 250);
  c.time(c.D || 60, () => {});
} },
{ id: 'swap', n: '점수 바꾸기', u: '', cat: '운', icon: 'star', kind: 'all', est: 2, dur: 30, fixDur: 30, noAuto: 1, d: '**긴장의 30초!** 언제인지 아무도 모르는 순간 **"체인지!"**가 울리면 룰렛이 돌아가고 **행사 누적 점수가 바뀌어요**. 바꾸는 방법은 **10가지 중 무작위**: 1등↔꼴등, 무작위 두 명, 한 칸씩 밀기·올리기, **순위 통째로 뒤집기**, 모두 섞기, 1등↔중간, 상위 3등 섞기, 하위 3등 섞기, 위·아래 절반 바꾸기. 폰은 보면서 기도만 하면 돼요 🙏', run(c) {
  if (!c.t0) { c.ar.innerHTML = '<div class="ar"><div style="font-size:64px">🔀</div><h2>점수 바꾸기는 연습이 없어요</h2></div>'; c.time(3, () => c.done(0, '연습 없음')); return; }
  let pray = 0, shown = 0;
  c.ar.innerHTML = `<div class="ar" style="gap:14px"><div id="swi" style="font-size:80px">🔀</div><h2 id="swh" style="font-size:30px;text-align:center">언제 바뀔까…</h2><p class="msg" id="swm" style="font-size:18px;text-align:center">큰 화면을 보세요! 갑자기 "체인지!"가 울려요</p>
    <button id="swp" style="width:min(84vw,340px);min-height:84px;border-radius:22px;background:#b36bff;color:#fff;font:400 26px 'Black Han Sans'">🙏 제발! <span id="swn">0</span></button><p class="msg" style="font-size:14px;color:#a59fba">기도는 결과에 영향이 없어요 (기분만 좋아져요)</p></div>`;
  c.$('#swp').onclick = () => { pray++; c.$('#swn').textContent = pray; TB.tone(600 + (pray % 8) * 60, .04); };
  const KIND = { top_bottom: '1등 ↔ 꼴등 맞바꾸기!', pair: '무작위 두 명 맞바꾸기!', rotate: '모두 한 칸씩 밀기! (꼴등이 1등 점수)', rotate_up: '모두 한 칸씩 올리기! (1등이 꼴등 점수)', reverse: '순위 통째로 뒤집기!', shuffle: '모두 무작위로 섞기!', top_mid: '1등 ↔ 중간 등수 맞바꾸기!', top3: '상위 3등끼리 섞기!', bottom3: '하위 3등끼리 섞기!', halves: '위 절반 ↔ 아래 절반 맞바꾸기!' };
  // 순서: 기다림 → 3·2·1 카운트다운(큰 화면과 같은 순간) → 1.5초 룰렛 긴장 → 서버가 바꾼 결과가 오면 바로 공개
  const PL = TB.swapPlan(c.seedRaw, c.t0, c.D), sI = c.$('#swi'), sH = c.$('#swh'); let lastCd = 0, lastTick = 0;
  c.every(() => { if (shown) return; const now = c.now(), sw = TB.SWAP && TB.SWAP.sid === c.sid ? TB.SWAP.v : null;
    if (!sw && now < PL.C - 3000) { sI.style.transform = `rotate(${Math.sin(performance.now() / 200) * 12}deg) scale(${1 + Math.sin(performance.now() / 150) * .06})`; return; }
    if (!sw && now < PL.C) { const n = Math.ceil((PL.C - now) / 1000); if (n !== lastCd) { lastCd = n; sI.style.transform = ''; sI.textContent = n; sI.style.font = "400 110px 'Black Han Sans'"; sI.style.color = '#ffd23f'; sH.textContent = '체인지까지…'; TB.tone(n === 1 ? 880 : 660, .12); TB.vib && TB.vib(40); } return; }
    if (!sw || now < PL.R) { sI.style.font = ''; sI.style.color = ''; sI.textContent = ['🔀', '🎲', '🎰', '💫'][Math.floor(performance.now() / 110) % 4]; sI.style.transform = `scale(${1.1 + Math.sin(performance.now() / 60) * .08})`; sH.textContent = '🎰 룰렛이 돌아가요… 두근두근';
      const iv = Math.max(60, 220 - Math.max(0, now - PL.C) / 10); if (performance.now() - lastTick > iv) { lastTick = performance.now(); TB.tone(420 + Math.random() * 300, .03); } return; } // 점점 빨라지는 똑딱 소리
    shown = 1; sI.style.transform = ''; const key = sw.multi ? String(TB.MYTEAM) : String(TB.MYPID), it = (sw.items || []).find(q => String(q.k) === key);
    c.$('#swi').textContent = '💥'; c.$('#swh').textContent = 'CHANGE! ' + (KIND[sw.kind] || '');
    if (it && +it.a !== +it.b) { const up = +it.a > +it.b; c.$('#swm').innerHTML = `${sw.multi ? '우리 모둠' : '내'} 누적 점수 <b style="color:#ffd23f;font-size:24px">${+it.b} → ${+it.a}</b><br>${up ? '🎉 대박! 점수가 올랐어요!' : '😱 으악! 점수가 내려갔어요…'}`; TB.vib && TB.vib(up ? [60, 40, 160] : [200]); TB.tone(up ? 1200 : 160, .3); }
    else c.$('#swm').innerHTML = `${sw.multi ? '우리 모둠' : '내'} 점수는 <b>그대로</b>예요. 휴~`; c.score(0, '체인지!');
    c.$('#swp').insertAdjacentHTML('afterend', '<p class="msg" style="font-size:15px;color:#ffd23f">⏳ 선생님이 넘기면 결과 화면으로 가요</p>'); }, 120);
  c.time(c.D || 30, () => {});
} },
{ id: 'hue', n: '색깔 찾기', u: '초', cat: '눈치', icon: 'star', kind: 'speed', est: 3, dur: 60, credit: '아이디어 제공: 최진헌', d: '큰 화면과 폰에 **목표 색깔**이 떠요(모두 같은 색). 교실에서 그 색 **물건을 찾아** 폰 카메라 **가운데 네모**에 꽉 차게 비추고 **📸 촬영**! 색 판정은 기기 안에서 해요(AI 없음). 찍은 **작은 미리보기**는 큰 화면에 보여 주려고 게임 중에만 보내고, 서버에 저장하지 않아요(게임이 끝나면 화면에서도 사라져요). 맞으면 **정답까지 걸린 시간**이 기록되고, **빠를수록 높은 순위**. 틀리면 다시 찾아 찍으면 돼요. **물건만** 화면에 담아 주세요', run(c) {
  // 목표 색: 세션 시드로 정해서 모든 참가자·전광판이 같아요 (빨강·노랑·파랑·초록)
  const T = TB.hueTarget(c.seedRaw), t0 = c.t0 || Date.now(), now = () => c.t0 ? c.now() : Date.now(), D = c.D || 60;
  let stream = null, busy = 0, done = 0, tries = 0, liveT = 0; const fb = (t, k) => { if (c.fb) c.fb(t, k); }; // 이 게임은 공통 틀(shell)을 안 써서 알림이 없을 수 있어요
  c.ar.innerHTML = `<div style="position:absolute;inset:0;display:flex;flex-direction:column;gap:10px;padding-bottom:6px">
    <div style="flex:none;display:flex;align-items:center;gap:12px;padding:10px 14px;border-radius:18px;background:#ffffff0d;border:1px solid #ffffff1c">
      <div style="width:58px;height:58px;border-radius:16px;background:${T.css};box-shadow:0 0 0 4px #fff,0 0 0 7px #0006;flex:none"></div>
      <div style="min-width:0"><div style="font:800 13px 'Gothic A1';color:#a59fba">① 목표 색</div><div style="font:400 30px/1.1 'Black Han Sans';color:#fff">${T.name} 물건 찾기!</div></div></div>
    <div id="hv" style="position:relative;flex:1;min-height:200px;border-radius:22px;overflow:hidden;background:#0b0a14;border:2px solid #ffffff22">
      <video id="hvid" playsinline muted autoplay style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></video>
      <div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,transparent 0 30%,#0009 31%);pointer-events:none"></div>
      <div id="hg" style="position:absolute;left:50%;top:50%;width:46%;aspect-ratio:1;transform:translate(-50%,-50%);border:4px solid #fff;border-radius:18px;box-shadow:0 0 0 3px #000a,inset 0 0 0 3px #000a;pointer-events:none"></div>
      <div style="position:absolute;left:0;right:0;top:10px;text-align:center;font:800 14px 'Gothic A1';color:#fff;text-shadow:0 1px 4px #000">② 가운데 네모에 ${T.name} 물건을 꽉 차게 · 물건만 담아 주세요</div>
      <div style="position:absolute;left:12px;right:12px;bottom:12px"><div style="height:12px;border-radius:99px;background:#0008;overflow:hidden;border:1px solid #fff5"><i id="hm" style="display:block;height:100%;width:0;background:${T.css};transition:width .25s"></i></div><div id="hmt" style="margin-top:4px;text-align:center;font:800 13px 'Gothic A1';color:#fff;text-shadow:0 1px 3px #000">색을 찾는 중…</div></div>
      <div id="hcam" style="position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:20px;text-align:center;background:#14121fee"></div>
    </div>
    <button id="hshot" style="flex:none;min-height:72px;border-radius:22px;background:linear-gradient(180deg,#ffe066,#ffc21a);color:#2a2000;font:400 28px 'Black Han Sans';box-shadow:0 6px 0 #a87d00">③ 📸 촬영</button>
    <div id="hres" class="msg" style="flex:none;min-height:1.4em;text-align:center;font:800 16px 'Gothic A1'">④ 결과가 여기 나와요 · 작은 미리보기만 큰 화면에 잠깐 보여요</div></div>`;
  const vid = c.$('#hvid'), cam = c.$('#hcam'), cvs = document.createElement('canvas'), N = 64, th = document.createElement('canvas'); th.width = th.height = 96; let lastShot = 0; cvs.width = cvs.height = N; const g2 = cvs.getContext('2d', { willReadFrequently: true });
  const stopCam = () => { if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } };
  c.onStop(stopCam);
  const camMsg = (html) => { cam.style.display = 'flex'; cam.innerHTML = html; const b = cam.querySelector('button'); if (b) b.onclick = startCam; };
  async function startCam() { cam.style.display = 'none';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { camMsg(`<div style="font-size:48px">📷</div><b style="font:400 22px 'Black Han Sans'">이 기기·브라우저는 카메라를 쓸 수 없어요</b><span class="msg">크롬·사파리 최신 버전에서 열어 주세요. 게임은 계속 진행돼요.</span>`); return; }
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 640 } }, audio: false }); vid.srcObject = stream; await vid.play().catch(() => {}); }
    catch (e) { const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
      camMsg(`<div style="font-size:48px">${denied ? '🔒' : '📷'}</div><b style="font:400 22px 'Black Han Sans'">${denied ? '카메라 권한이 꺼져 있어요' : '카메라를 켜지 못했어요'}</b><span class="msg">${denied ? '주소창 왼쪽 자물쇠(또는 설정 › 사이트 권한)에서 카메라를 <b>허용</b>으로 바꾼 뒤 아래 버튼을 눌러요.' : '다른 앱이 카메라를 쓰고 있지 않은지 확인하고 다시 눌러 주세요.'}</span><button style="min-height:56px;padding:0 22px;border-radius:16px;background:#3d8bff;color:#fff;font:400 20px 'Black Han Sans'">🔄 카메라 다시 켜기</button>`); } }
  // 가운데 네모(화면 짧은 변의 46%)만 잘라 64×64로 줄여서, 목표 색 범위(HSV)에 드는 픽셀 비율을 계산해요. 기기 안에서만, 저장 없이
  const ratio = () => { if (!stream || !vid.videoWidth) return -1; const vw = vid.videoWidth, vh = vid.videoHeight, box = c.$('#hv').getBoundingClientRect(), sc = Math.max(box.width / vw, box.height / vh), side = Math.min(box.width, box.height) * .46 / sc;
    g2.drawImage(vid, (vw - side) / 2, (vh - side) / 2, side, side, 0, 0, N, N); const d = g2.getImageData(0, 0, N, N).data; let hit = 0;
    for (let i = 0; i < d.length; i += 4) if (TB.hueMatch(T, d[i], d[i + 1], d[i + 2])) hit++;
    g2.clearRect(0, 0, N, N); return hit / (N * N); };
  // 전광판에 보낼 작은 미리보기(가운데 네모만, 96×96 JPEG ≈ 4KB). 서버에 저장하지 않고 실시간 신호로만 보내요
  const thumb = () => { try { const vw = vid.videoWidth, vh = vid.videoHeight, box = c.$('#hv').getBoundingClientRect(), sc = Math.max(box.width / vw, box.height / vh), side = Math.min(box.width, box.height) * .46 / sc, t2 = th.getContext('2d'); t2.drawImage(vid, (vw - side) / 2, (vh - side) / 2, side, side, 0, 0, 96, 96); const u = th.toDataURL('image/jpeg', .6); t2.clearRect(0, 0, 96, 96); return u.length < 20000 ? u : null; } catch (e) { return null; } };
  const NEED = .42; // 가운데 네모의 42% 이상이 목표 색이어야 정답 (작은 조각·테두리만으로는 안 돼요)
  c.every(() => { if (done) return; const r = ratio(); if (r < 0) return; c.$('#hm').style.width = Math.min(100, r / NEED * 100) + '%'; c.$('#hmt').textContent = r >= NEED ? `좋아요! 지금 찍어요 (${Math.round(r * 100)}%)` : `${T.name}이 ${Math.round(r * 100)}% · ${Math.round(NEED * 100)}% 넘게 채워요`; c.$('#hg').style.borderColor = r >= NEED ? T.css : '#fff'; }, 300);
  c.$('#hshot').onclick = () => { if (busy || done || c.paused()) return; if (performance.now() - lastShot < 1500) { fb('잠깐만요, 1초 뒤에 다시 찍어요', ''); return; } const r = ratio(); if (r < 0) { fb('카메라가 켜지지 않았어요', 'bad'); return; } busy = 1; tries++; lastShot = performance.now(); TB.tone(880, .05);
    const el = Math.max(0, (now() - t0) / 1000), img = thumb(), ok = r >= NEED; if (c.t0 && img) c.send({ snap: { ok: ok ? 1 : 0, sec: Math.round(el * 10) / 10, r: Math.round(r * 100), img } });
    if (ok) { done = 1; stopCam(); const sec = Math.round(el * 10) / 10, sc = Math.max(1, Math.round((D - sec) * 10));
      c.$('#hv').innerHTML = `<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:${T.css}"><div style="font-size:72px">🎉</div><b style="font:400 34px 'Black Han Sans';color:#fff;text-shadow:0 2px 0 #0006">정답!</b><b style="font:400 26px 'Black Han Sans';color:#fff;text-shadow:0 2px 0 #0006">${sec.toFixed(1)}초</b></div>`;
      c.$('#hshot').style.display = 'none'; c.$('#hres').innerHTML = `✅ <b style="color:#2fd18b">${sec.toFixed(1)}초</b>만에 찾았어요! (${tries}번째 촬영) · 미리보기는 게임이 끝나면 사라져요`; TB.vib && TB.vib([40, 30, 90]); TB.tone(1200, .2);
      c.score(sc, sec.toFixed(1) + '초'); c.after(() => c.done(sc, `${sec.toFixed(1)}초`), 900); }
    else { c.$('#hres').innerHTML = `❌ ${T.name}이 ${Math.round(r * 100)}%뿐이에요 · 가까이 가서 네모를 꽉 채워 다시 찍어요`; fb('다시 찾아봐요!', 'bad'); TB.vib && TB.vib(120); TB.tone(220, .12); setTimeout(() => { busy = 0; }, 500); } };
  // 선생님이 사진을 보고 판정을 바꾸면 알려 줘요
  c.every(() => { const F = TB.HFIX; if (!F || F.sid !== c.sid || F.pid !== TB.MYPID || F.seen) return; F.seen = 1; c.$('#hres').innerHTML = F.ok ? '✅ 선생님이 사진을 보고 <b style="color:#2fd18b">정답</b>으로 바꿨어요!' : '🔁 선생님이 사진을 보고 <b style="color:#ff5a5f">다시 확인 필요</b>로 바꿨어요'; fb(F.ok ? '선생님 정답 처리!' : '선생님이 오답으로 바꿨어요', F.ok ? 'gold' : 'bad'); }, 400);
  startCam(); c.score(0, '찾는 중'); c.time(D, () => { stopCam(); if (!done) c.$('#hres').textContent = '시간 종료! 이번엔 못 찾았어요'; });
} },
{ id: 'luck', n: '운빨 핀볼', u: '점', cat: '운', icon: 'star', kind: 'all', est: 2, dur: 30, noAuto: 1, d: '**실력 말고 운!** 모두의 공이 핀볼판에 떨어져요. 어느 칸에 들어갈지는 **완전히 무작위**예요. 양 끝 칸은 **20점 초대박**, 그다음 칸은 **10점 대박**! 떨어진 칸의 점수가 **그대로 내 누적 점수에 더해져요**. 내 공이 떨어지는 동안 **판을 톡톡 치면 공이 통통 튀어요** (그래도 어느 칸에 갈지는 운!)', run(c) {
  // 점수는 서버가 정해요. 폰은 결과를 기다렸다가 내 공이 떨어지는 모습만 보여 줘요 (점수를 보내지 않아요)
  c.ar.innerHTML = `<div style="position:absolute;inset:0;display:flex;flex-direction:column;gap:8px"><div class="gs-goal">🎯 <b style="color:#ffd23f">내 공(노란 테두리)</b>이 떨어지는 동안 <b style="color:#ffd23f">판을 톡톡!</b> 공이 통통 튀어요 · 어느 칸에 갈지는 그래도 운!</div><canvas id="lcv" style="flex:1;width:100%;min-height:50vh;border-radius:16px;display:block;touch-action:manipulation"></canvas><div class="gs-fb" id="lres" style="font:400 26px 'Black Han Sans';min-height:1.4em">두근두근…</div></div>`;
  const cv = c.$('#lcv'); let plan = null, mine = null, said = 0, lastK = 0;
  cv.onpointerdown = e => { e.preventDefault(); if (!mine || !c.t0) return; const t = (c.now() - c.t0) / 1000; if (t < mine.t0 || t > mine.land - .3 || performance.now() - lastK < 220) return; lastK = performance.now(); TB.luckKick(TB.LUCK && TB.LUCK.sid, mine.pid, t); TB.tone(520 + Math.random() * 300, .05); try { navigator.vibrate && navigator.vibrate(15); } catch (er) {} c.send({ lk: Math.round(t * 1000) / 1000 }); };
  c.every(() => { const L = TB.LUCK; if (!plan && L && Array.isArray(L.rolls)) { plan = TB.luckPlan(L.rolls, c.D || 30); mine = plan.find(b => b.pid === TB.MYPID); }
    const t = c.t0 ? (c.now() - c.t0) / 1000 : 0; TB.luckDraw(cv, plan || [], t, TB.MYPID);
    if (mine && t >= mine.land && !said) { said = 1; const v = TB.LUCKV[mine.slot]; c.$('#lres').textContent = v >= 20 ? `🎉🎉 초대박! +${v}점!` : v >= 10 ? `🎉 대박! +${v}점!` : `+${v}점! 누적 점수에 더해져요`; c.score(v, v + '점'); TB.tone(v >= 10 ? 1318 : 880, .2); if (v >= 10) try { navigator.vibrate && navigator.vibrate([80, 60, 160]); } catch (e) {} }
    else if (plan && !mine && !said) { said = 1; c.$('#lres').textContent = '이번 판은 구경만 해요 (나중에 들어왔어요)'; } }, 33);
  c.time(c.D || 30, () => {});
} }
];
/* 🍔 햄버거 만들기: 주문 티켓의 레시피대로 재료를 '아래에서 위로' 순서대로 눌러 쌓아요. 재료 그림은 모두 직접 그린 SVG */
TB.BG = (() => {
  // 재료 층 그림 (가로 120 × 높이 h). top: 윗빵인지
  const L = {
    bun: { n: '빵', h: 22, c: '#e9a85a' }, patty: { n: '패티', h: 18, c: '#6b3a22' }, cheese: { n: '치즈', h: 9, c: '#ffcf3a' }, lettuce: { n: '양상추', h: 12, c: '#6fcf4e' },
    tomato: { n: '토마토', h: 11, c: '#e8402f' }, onion: { n: '양파', h: 9, c: '#d9b6e8' }, pickle: { n: '피클', h: 9, c: '#7aa83a' }, bacon: { n: '베이컨', h: 10, c: '#c9584a' },
    egg: { n: '계란', h: 13, c: '#fff6e0' }, sauce: { n: '소스', h: 7, c: '#e8622a' } };
  const svgL = (k, top, w = 120) => { const h = k === 'bun' ? (top ? 34 : 22) : L[k].h, H = h + 6;
    const body = {
      bun: top ? `<defs><linearGradient id="bt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6c47a"/><stop offset=".7" stop-color="#e0943f"/><stop offset="1" stop-color="#b86c25"/></linearGradient></defs><path d="M6 ${h + 2} C6 6 30 2 60 2 C90 2 114 6 114 ${h + 2} Z" fill="url(#bt)" stroke="#8a4f17" stroke-width="2"/>${[[30, 12], [48, 8], [66, 9], [84, 13], [40, 19], [74, 18], [58, 15]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="3.2" ry="1.8" fill="#fff6dc" stroke="#d9b98a" stroke-width=".6"/>`).join('')}<path d="M18 10 C30 5 44 4 54 5" stroke="#ffe0a8" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/>`
        : `<defs><linearGradient id="bb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3b866"/><stop offset="1" stop-color="#b8702c"/></linearGradient></defs><rect x="8" y="3" width="104" height="${h - 2}" rx="9" fill="url(#bb)" stroke="#8a4f17" stroke-width="2"/><rect x="12" y="3" width="96" height="5" rx="2.5" fill="#fbe2b4" opacity=".8"/>`,
      patty: `<rect x="6" y="3" width="108" height="${h - 2}" rx="8" fill="#6b3a22" stroke="#3d1e10" stroke-width="2"/>${[22, 42, 62, 82].map(x => `<path d="M${x} 7 l12 ${h - 9}" stroke="#3d1e10" stroke-width="2.5" opacity=".7"/>`).join('')}<rect x="10" y="4" width="98" height="3" rx="1.5" fill="#94593a" opacity=".8"/>`,
      cheese: `<path d="M4 3 H116 V8 L104 8 L98 ${h + 4} L92 8 L60 8 L54 ${h + 5} L48 8 L22 8 L18 ${h + 2} L14 8 L4 8 Z" fill="#ffcf3a" stroke="#d99a00" stroke-width="1.6" stroke-linejoin="round"/><rect x="8" y="3.5" width="100" height="2" fill="#fff0a8"/>`,
      lettuce: `<path d="M2 ${h - 2} Q10 ${h - 12} 18 ${h - 4} Q26 ${h - 13} 34 ${h - 4} Q42 ${h - 12} 50 ${h - 4} Q58 ${h - 13} 66 ${h - 4} Q74 ${h - 12} 82 ${h - 4} Q90 ${h - 13} 98 ${h - 4} Q106 ${h - 12} 118 ${h - 2} L118 ${h + 1} L2 ${h + 1}Z" fill="#6fcf4e" stroke="#3f8f2a" stroke-width="1.6"/><path d="M14 ${h - 3} q46 -5 92 0" stroke="#b8f08a" stroke-width="1.6" fill="none"/>`,
      tomato: `${[[8, 52], [60, 52]].map(([x, w2]) => `<rect x="${x}" y="3" width="${w2}" height="${h - 2}" rx="5" fill="#e8402f" stroke="#a5221a" stroke-width="1.6"/><rect x="${x + 4}" y="5" width="${w2 - 8}" height="${h - 6}" rx="3" fill="#ff7a5c"/>${[0.25, 0.5, 0.75].map(f => `<ellipse cx="${x + w2 * f}" cy="${3 + (h - 2) / 2}" rx="2.6" ry="1.6" fill="#ffe3a0"/>`).join('')}`).join('')}`,
      onion: `${[16, 42, 68, 94].map(x => `<ellipse cx="${x + 5}" cy="${3 + h / 2}" rx="15" ry="${h / 2}" fill="none" stroke="#b07cc6" stroke-width="3"/><ellipse cx="${x + 5}" cy="${3 + h / 2}" rx="8" ry="${h / 2 - 2.5}" fill="none" stroke="#e8d0f2" stroke-width="2"/>`).join('')}`,
      pickle: `${[14, 40, 66, 92].map(x => `<ellipse cx="${x + 6}" cy="${3 + h / 2}" rx="12" ry="${h / 2}" fill="#7aa83a" stroke="#4d6e1f" stroke-width="1.6"/><ellipse cx="${x + 6}" cy="${3 + h / 2}" rx="7" ry="${h / 2 - 2}" fill="#b6d66a"/>${[-3, 0, 3].map(d => `<circle cx="${x + 6 + d}" cy="${3 + h / 2}" r="1" fill="#e8f5b0"/>`).join('')}`).join('')}`,
      bacon: `<path d="M4 ${h} Q16 1 30 ${h - 3} T58 ${h - 2} T86 ${h - 3} T116 4 L116 ${h - 3} Q102 ${h + 3} 88 ${h + 1} T60 ${h + 2} T32 ${h + 1} T4 ${h + 4}Z" fill="#c9584a" stroke="#7a2a22" stroke-width="1.6"/><path d="M8 ${h - 1} Q20 4 32 ${h - 2} T60 ${h - 1} T88 ${h - 2} T112 7" stroke="#f3c2b0" stroke-width="2.4" fill="none"/>`,
      egg: `<path d="M8 ${h} C4 6 22 2 40 4 C56 0 76 2 92 4 C110 4 118 10 112 ${h} Z" fill="#fffaf0" stroke="#e5d6b4" stroke-width="1.6"/><ellipse cx="60" cy="${h / 2 + 3}" rx="15" ry="${h / 2 - 1}" fill="#ffb21a" stroke="#e08a00" stroke-width="1.4"/><ellipse cx="55" cy="${h / 2}" rx="5" ry="2.2" fill="#ffe08a"/>`,
      sauce: `<path d="M6 5 Q20 1 34 5 T62 5 T90 5 T114 4 L114 7 Q104 ${h + 3} 96 8 Q86 ${h + 4} 76 8 Q64 ${h + 2} 52 8 Q40 ${h + 4} 28 8 Q16 ${h + 3} 6 8 Z" fill="#e8622a" stroke="#a63a10" stroke-width="1.4"/><path d="M14 4 q20 -2 40 0" stroke="#ffb08a" stroke-width="1.6" fill="none"/>` }[k];
    return `<svg viewBox="0 0 120 ${H}" width="${w}" height="${w * H / 120}" aria-hidden="true" style="display:block;overflow:visible">${body}</svg>`; };
  const R = [ // 실제 버거 순서 (아래 → 위). 재료 구성·순서가 모두 달라요
    ['클래식 치즈버거', 'bun patty cheese lettuce tomato bun'], ['더블 패티 버거', 'bun patty cheese patty cheese bun'], ['에그 버거', 'bun lettuce egg patty sauce bun'],
    ['베이컨 버거', 'bun patty bacon cheese sauce bun'], ['피클 버거', 'bun patty pickle onion bun'], ['양파 듬뿍 버거', 'bun sauce onion patty onion bun'],
    ['스페셜 소스 버거', 'bun sauce patty cheese lettuce sauce bun'], ['채소 버거', 'bun lettuce tomato onion pickle bun'], ['미니 버거', 'bun patty sauce bun'],
    ['치즈 폭탄 버거', 'bun cheese patty cheese cheese bun'], ['아침 버거', 'bun egg bacon cheese bun'], ['타워 버거', 'bun patty cheese bacon patty cheese lettuce tomato bun'],
    ['정원 버거', 'bun lettuce tomato onion pickle lettuce bun'], ['빅 스페셜 버거', 'bun sauce patty cheese lettuce pickle patty onion bun'], ['간단 치즈버거', 'bun patty cheese bun'],
    ['베이컨 에그 디럭스', 'bun lettuce bacon egg cheese patty tomato bun'], ['피클 러버 버거', 'bun pickle patty pickle cheese pickle sauce bun']].map(([n, s]) => ({ n, s: s.split(' ') }));
  return { L, svgL, R, K: Object.keys(L) };
})();
TB.G.push({ id: 'burger', n: '햄버거 만들기', u: '점', cat: '조작', icon: 'burger', kind: 'speed', est: 3, credit: '아이디어 제공: 박다인', dur: 90, d: '햄버거 가게 오픈! **주문 티켓의 레시피**를 보고 재료 버튼을 **아래(빵)부터 위로** 순서대로 눌러 쌓아요. 틀린 재료를 누르면 **1초 멈춤** + 다음 재료 힌트. 주문 **5개**, 뒤로 갈수록 층이 높아져요. **정확하게 완성하면 100점**, 빠를수록 보너스(최대 40)', run(c) {
  const B = TB.BG, LENS = [[4, 5, 5, 6, 6], [5, 6, 6, 7, 8], [6, 7, 8, 9, 9]][c.lv - 1], used = new Set(), ORD = [];
  // 주문 5개: 시드로 정해서 모두 같은 주문 (난이도별 층 수에 맞는 레시피, 겹치지 않게)
  LENS.forEach(n => { let best = null; for (const k of c.shuf(B.R.map((_, i) => i))) { if (used.has(k)) continue; const d = Math.abs(B.R[k].s.length - n); if (!best || d < best.d) best = { k, d }; } used.add(best.k); ORD.push(B.R[best.k]); });
  c.ar.innerHTML = `<style>
    .bg-w{position:absolute;inset:2px 8px 6px;display:flex;flex-direction:column;gap:8px;user-select:none;-webkit-user-select:none}
    .bg-tk{flex:none;position:relative;background:#fffdf5;color:#3b2a1a;border-radius:6px 6px 0 0;padding:8px 12px 12px;box-shadow:0 6px 14px #0006;transform-origin:50% 0;animation:bgtk .45s cubic-bezier(.2,1.3,.4,1)}
    .bg-tk::after{content:'';position:absolute;left:0;right:0;bottom:-8px;height:8px;background:linear-gradient(-45deg,transparent 6px,#fffdf5 0) 0 0/12px 8px repeat-x,linear-gradient(45deg,transparent 6px,#fffdf5 0) 6px 0/12px 8px repeat-x}
    @keyframes bgtk{0%{transform:translateY(-60px) rotate(-4deg);opacity:0}100%{transform:none;opacity:1}}
    .bg-tk h4{margin:0;display:flex;justify-content:space-between;align-items:baseline;font:400 20px 'Black Han Sans';color:#c0392b}.bg-tk h4 small{font:800 12px 'Gothic A1';color:#8a7a66}
    .bg-steps{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}.bg-steps span{display:inline-flex;align-items:center;gap:3px;padding:2px 7px 2px 4px;border-radius:99px;background:#f3ead6;font:800 12px 'Gothic A1';color:#5a4630;border:1.5px solid transparent}
    .bg-steps span.ok{background:#d8f3c9;color:#2f6b1f;text-decoration:line-through;opacity:.7}.bg-steps span.nx{border-color:#e8622a;background:#ffe9da;color:#a63a10;animation:bgnx 1s infinite}
    @keyframes bgnx{50%{transform:scale(1.06)}}
    .bg-board{flex:1 1 0;min-height:120px;position:relative;border-radius:18px;background:radial-gradient(ellipse at 50% 120%,#b07a45 0,#8a5a2f 40%,#5a3a1f 100%);box-shadow:inset 0 0 30px #0006;overflow:hidden}
    .bg-board::before{content:'';position:absolute;left:12%;right:12%;bottom:8%;height:12px;border-radius:50%;background:#00000040;filter:blur(3px)}
    .bg-st{position:absolute;left:50%;bottom:10%;transform:translateX(-50%) scale(var(--sc,1));transform-origin:50% 100%;display:flex;flex-direction:column-reverse;align-items:center;transition:transform .3s}
    .bg-st .ly{margin-top:-3px;animation:bgdrop .32s cubic-bezier(.2,1.4,.4,1)}@keyframes bgdrop{0%{transform:translateY(-70px);opacity:0}70%{transform:translateY(4px)}100%{transform:none;opacity:1}}
    .bg-st .ly.melt svg path{animation:bgmelt 1.2s ease-out}@keyframes bgmelt{0%{transform:scaleY(.6)}100%{transform:none}}
    .bg-st.done{animation:bgdone .6s}@keyframes bgdone{30%{transform:translateX(-50%) scale(calc(var(--sc,1)*1.12)) rotate(-3deg)}}
    .bg-msg{position:absolute;left:0;right:0;top:8px;text-align:center;font:400 22px 'Black Han Sans';text-shadow:0 2px 6px #000a;pointer-events:none}
    .bg-shelf{flex:none;display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
    .bg-k{min-height:64px;border-radius:14px;border:2px solid #ffffff22;background:linear-gradient(170deg,#2f2a44,#1d1a2c);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:4px 2px;color:#fff;font:800 12px 'Gothic A1';transition:transform .1s,background .2s}
    .bg-k:active{transform:scale(.93)}.bg-k.bad{background:#7a1f2a;animation:bgsh .35s}.bg-k.hint{border-color:#ffd23f;box-shadow:0 0 0 3px #ffd23f55}
    @keyframes bgsh{25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}
    .bg-k svg{max-width:90%}
  </style><div class="bg-w"><div id="bgtk"></div><div class="bg-board" id="bgb"><div class="bg-st" id="bgs"></div><div class="bg-msg" id="bgm"></div></div><div class="bg-shelf" id="bgsh"></div></div>`;
  let oi = 0, pos = 0, score = 0, done = 0, miss = 0, lock = 0, t0 = performance.now(), fin = 0;
  const tk = c.$('#bgtk'), st = c.$('#bgs'), sh = c.$('#bgsh'), msg = (t, col) => { const e = c.$('#bgm'); e.textContent = t; e.style.color = col || '#fff'; };
  const steps = () => { const o = ORD[oi]; tk.innerHTML = `<div class="bg-tk"><h4><span>🧾 ${o.n}</span><small>주문 ${oi + 1}/5 · ${o.s.length}층</small></h4><div class="bg-steps">${o.s.map((k, i) => `<span class="${i < pos ? 'ok' : i === pos ? 'nx' : ''}">${i + 1}.${B.svgL(k, i === o.s.length - 1, 22)}${B.L[k].n}${k === 'bun' ? (i ? '(위)' : '(아래)') : ''}</span>`).join('')}</div></div>`; };
  const fit = () => { const b = c.$('#bgb'), h = st.scrollHeight || 1, w = st.scrollWidth || 1; st.style.setProperty('--sc', Math.min(1.6, (b.clientHeight * .8) / h, (b.clientWidth * .9) / w)); };
  const shelf = () => { const keys = c.shuf(B.K.slice()); sh.innerHTML = keys.map(k => `<button class="bg-k" data-k="${k}">${B.svgL(k, false, 44)}<span>${B.L[k].n}</span></button>`).join('');
    sh.querySelectorAll('.bg-k').forEach(b => b.onpointerdown = e => { e.preventDefault(); put(b.dataset.k, b); }); };
  const newOrder = () => { pos = 0; st.innerHTML = ''; st.classList.remove('done'); steps(); shelf(); fit(); t0 = performance.now(); miss = 0; msg(''); TB.tone(784, .08); TB.tone(1046, .1, .08); };
  const put = (k, b) => { if (lock || fin || c.paused()) return; const o = ORD[oi], need = o.s[pos];
    if (k !== need) { miss++; lock = 1; b.classList.add('bad'); TB.tone(160, .2); TB.vib && TB.vib(80); const hb = sh.querySelector(`[data-k="${need}"]`); if (hb) hb.classList.add('hint');
      msg(`앗! 다음은 ${B.L[need].n}${need === 'bun' ? (pos ? '(윗빵)' : '(아랫빵)') : ''}예요 · 1초 멈춤`, '#ff8a8e'); c.after(() => { lock = 0; b.classList.remove('bad'); if (hb) hb.classList.remove('hint'); }, 1000); return; }
    const top = k === 'bun' && pos === o.s.length - 1, ly = document.createElement('div'); ly.className = 'ly' + (k === 'cheese' ? ' melt' : ''); ly.innerHTML = B.svgL(k, top, 150); st.appendChild(ly); pos++; steps(); fit();
    TB.tone(420 + pos * 50, .05); TB.vib && TB.vib(15); msg('');
    if (pos >= o.s.length) { const sec = (performance.now() - t0) / 1000, base = Math.max(50, 100 - miss * 8), bonus = Math.max(0, Math.round(40 - sec * 2.2)); score += base + bonus; done++; c.score(score, `${done}개 완성 · ${score}점`);
      st.classList.add('done'); msg(`🍔 완성! +${base}${bonus ? ` · 빠름 +${bonus}` : ''}`, '#ffd23f'); TB.tone(1046, .12); TB.tone(1318, .15, .1); lock = 1;
      c.after(() => { lock = 0; oi++; if (oi >= ORD.length) { fin = 1; msg(`🎉 주문 5개 끝! ${score}점`, '#ffd23f'); c.after(() => c.done(score, `${done}개 완성 · ${score}점`), 900); return; } newOrder(); }, 900); } };
  newOrder(); c.score(0, '0점');
  c.time(c.D || 90, () => { if (fin) return; fin = 1; const part = pos * 8; c.done(score + part, `${done}개 완성 · ${score + part}점`); }); // 시간이 끝나면 쌓던 층도 조금 인정
} });

/* ♻️ 분리수거 스피드: 학교 재활용 스테이션. 물건 그림을 보고 아래 4개 통 중 하나를 눌러요(끌어다 놓아도 돼요). 그림은 모두 직접 그린 SVG */
TB.RC = (() => {
  const BIN = [ { k: 'paper', n: '종이', c: '#2f7de1', d: '#1c4f99', i: '📄' }, { k: 'plastic', n: '플라스틱', c: '#f2a516', d: '#a86d00', i: '🧴' }, { k: 'can', n: '캔', c: '#9aa6b5', d: '#5b6675', i: '🥫' }, { k: 'trash', n: '일반쓰레기', c: '#4a5a52', d: '#2a332e', i: '🗑️' } ];
  const s = (b, w = 120) => `<svg viewBox="0 0 120 120" width="${w}" height="${w}" aria-hidden="true">${b}</svg>`, sh = '<ellipse cx="60" cy="112" rx="38" ry="5" fill="#0003"/>';
  // 지역마다 다를 수 있는 품목(우유팩·비닐·스티로폼 등)은 빼고, 교실에서 헷갈리지 않는 물건만
  const IT = [
    ['paper', '신문지', sh + '<path d="M18 24h70l14 10v66H18z" fill="#f4f1e8" stroke="#8a8478" stroke-width="3"/><rect x="26" y="34" width="34" height="22" fill="#c9c3b5"/>' + [64, 70, 76, 82].map(y => `<rect x="26" y="${y}" width="66" height="3" fill="#a9a395"/>`).join('') + [36, 42, 48].map(y => `<rect x="64" y="${y}" width="28" height="3" fill="#a9a395"/>`).join('')],
    ['paper', '종이 상자', sh + '<path d="M16 44l44-16 44 16v52l-44 14-44-14z" fill="#c98f4f" stroke="#7a5228" stroke-width="3"/><path d="M16 44l44 16 44-16M60 60v50" stroke="#7a5228" stroke-width="3" fill="none"/><path d="M38 36l44 16" stroke="#e6b87a" stroke-width="8"/>'],
    ['paper', 'A4 종이', sh + '<path d="M30 14h46l16 16v80H30z" fill="#fff" stroke="#9aa3b0" stroke-width="3"/><path d="M76 14v16h16" fill="#e6ebf2" stroke="#9aa3b0" stroke-width="3"/>' + [44, 54, 64, 74, 84].map(y => `<rect x="40" y="${y}" width="42" height="3" rx="1.5" fill="#c9d1dd"/>`).join('')],
    ['paper', '종이 쇼핑백', sh + '<path d="M24 40h72l-6 66H30z" fill="#d9a066" stroke="#8a5a2a" stroke-width="3"/><path d="M42 40c0-22 36-22 36 0" fill="none" stroke="#8a5a2a" stroke-width="5"/><rect x="44" y="62" width="32" height="20" rx="4" fill="#f4d8b0"/>'],
    ['paper', '달력', sh + '<rect x="20" y="24" width="80" height="80" rx="6" fill="#fff" stroke="#8a8f99" stroke-width="3"/><rect x="20" y="24" width="80" height="20" rx="6" fill="#e8463a"/>' + [0, 1, 2, 3].map(r => [0, 1, 2, 3, 4].map(k => `<rect x="${28 + k * 14}" y="${52 + r * 12}" width="9" height="8" rx="1.5" fill="#d5d9e0"/>`).join('')).join('') + '<circle cx="40" cy="24" r="4" fill="#555"/><circle cx="80" cy="24" r="4" fill="#555"/>'],
    ['plastic', '생수 페트병', sh + '<rect x="48" y="8" width="24" height="12" rx="3" fill="#2f7de1"/><path d="M46 20h28c0 8 12 10 12 24v56c0 8-6 10-26 10s-26-2-26-10V44c0-14 12-16 12-24z" fill="#cfefff" stroke="#5aa6d6" stroke-width="3"/><rect x="34" y="56" width="52" height="22" fill="#58c0f0"/><path d="M42 30q-6 30 0 70" stroke="#fff" stroke-width="4" fill="none" opacity=".7"/>'],
    ['plastic', '플라스틱 컵', sh + '<path d="M28 28h64l-8 80H36z" fill="#e9f6ff" stroke="#7fb3d6" stroke-width="3"/><rect x="24" y="20" width="72" height="10" rx="4" fill="#bfe1f5" stroke="#7fb3d6" stroke-width="3"/><path d="M40 40l4 60" stroke="#fff" stroke-width="5" opacity=".8"/>'],
    ['plastic', '샴푸 통', sh + '<rect x="50" y="10" width="20" height="16" rx="3" fill="#7a4fc4"/><path d="M66 10h16v6H66z" fill="#7a4fc4"/><rect x="30" y="26" width="60" height="84" rx="18" fill="#c9a8ff" stroke="#7a4fc4" stroke-width="3"/><rect x="40" y="50" width="40" height="30" rx="6" fill="#fff" opacity=".85"/><path d="M48 60h24M48 68h16" stroke="#7a4fc4" stroke-width="3"/>'],
    ['plastic', '요구르트 병', sh + '<rect x="40" y="14" width="40" height="10" rx="3" fill="#e8463a"/><path d="M42 24h36c0 10 8 14 8 30v46c0 6-6 10-26 10s-26-4-26-10V54c0-16 8-20 8-30z" fill="#fff4f0" stroke="#e89a8a" stroke-width="3"/><path d="M34 60h52v20H34z" fill="#ff8aa0"/>'],
    ['plastic', '반찬통', sh + '<rect x="16" y="50" width="88" height="54" rx="10" fill="#e9f8ef" stroke="#6ab88a" stroke-width="3"/><rect x="12" y="38" width="96" height="16" rx="6" fill="#4fbf7a" stroke="#2f8a52" stroke-width="3"/><rect x="50" y="32" width="20" height="8" rx="3" fill="#2f8a52"/>'],
    ['can', '음료수 캔', sh + '<path d="M36 18h48l4 8v74l-4 8H36l-4-8V26z" fill="#e8463a" stroke="#8a1f18" stroke-width="3"/><ellipse cx="60" cy="18" rx="24" ry="5" fill="#d7dde5" stroke="#7a8592" stroke-width="2"/><path d="M40 28v72" stroke="#ff9a8a" stroke-width="5"/><path d="M48 54c10-8 20 8 28 0" stroke="#fff" stroke-width="5" fill="none"/>'],
    ['can', '참치 캔', sh + '<path d="M16 50h88v40c0 10-20 16-44 16s-44-6-44-16z" fill="#c9d1db" stroke="#6b7685" stroke-width="3"/><ellipse cx="60" cy="50" rx="44" ry="14" fill="#e6ebf2" stroke="#6b7685" stroke-width="3"/><ellipse cx="60" cy="50" rx="32" ry="9" fill="none" stroke="#9aa4b2" stroke-width="2"/><rect x="18" y="68" width="84" height="16" fill="#2f7de1"/><path d="M78 46l14-4" stroke="#6b7685" stroke-width="4"/>'],
    ['can', '통조림 캔', sh + '<rect x="30" y="20" width="60" height="88" rx="6" fill="#c9d1db" stroke="#6b7685" stroke-width="3"/>' + [26, 102].map(y => `<rect x="28" y="${y - 3}" width="64" height="6" rx="2" fill="#9aa4b2"/>`).join('') + '<rect x="30" y="44" width="60" height="40" fill="#f2a516"/><circle cx="60" cy="64" r="12" fill="#e8463a"/><circle cx="56" cy="60" r="4" fill="#ff9a8a"/>'],
    ['can', '커피 캔', sh + '<path d="M40 22h40l4 8v70l-4 8H40l-4-8V30z" fill="#5a3a22" stroke="#2a1a0e" stroke-width="3"/><ellipse cx="60" cy="22" rx="20" ry="4.5" fill="#d7dde5" stroke="#7a8592" stroke-width="2"/><rect x="36" y="52" width="48" height="26" fill="#e6c79a"/><path d="M50 62c6 6 14 6 20 0" stroke="#5a3a22" stroke-width="4" fill="none"/>'],
    ['trash', '사용한 휴지', sh + '<path d="M26 70c-10-20 8-40 26-30 6-14 30-14 34 4 16-4 22 22 6 30 6 18-18 26-30 16-14 10-40 0-36-20z" fill="#f4f4f2" stroke="#b8bcc4" stroke-width="3"/><path d="M44 58c8 6 16-2 24 4M56 78c6-4 14 2 18-2" stroke="#d0d3da" stroke-width="3" fill="none"/>'],
    ['trash', '씹던 껌', sh + '<rect x="20" y="50" width="56" height="30" rx="4" fill="#9ad8f0" stroke="#3a8ab0" stroke-width="3" transform="rotate(-10 48 65)"/><path d="M62 74c-4-14 16-22 26-12 12-4 18 14 6 20 0 12-16 14-22 6-10 2-14-8-10-14z" fill="#ff8ac0" stroke="#c9407e" stroke-width="3"/>'],
    ['trash', '사용한 마스크', sh + '<path d="M26 44c20-10 48-10 68 0v30c-10 22-58 22-68 0z" fill="#f2f6fb" stroke="#9aa8ba" stroke-width="3"/>' + [54, 62, 70].map(y => `<path d="M30 ${y}h60" stroke="#c9d3e0" stroke-width="3"/>`).join('') + '<path d="M26 48c-14 0-16 24 0 26M94 48c14 0 16 24 0 26" stroke="#9aa8ba" stroke-width="3" fill="none"/>'],
    ['trash', '다 쓴 볼펜', sh + '<g transform="rotate(-35 60 60)"><rect x="54" y="8" width="12" height="96" rx="5" fill="#fff" stroke="#6b7685" stroke-width="3"/><rect x="54" y="8" width="12" height="22" rx="4" fill="#2f7de1"/><path d="M54 104l6 12 6-12z" fill="#c9d1db" stroke="#6b7685" stroke-width="2"/><rect x="66" y="14" width="5" height="26" rx="2" fill="#2f7de1"/></g>'],
    ['paper', '잡지', sh + '<rect x="24" y="16" width="70" height="92" rx="3" fill="#ff7aa8" stroke="#a83a62" stroke-width="3"/><rect x="32" y="26" width="54" height="34" rx="2" fill="#ffd6e4"/><circle cx="59" cy="43" r="11" fill="#ffb020"/><rect x="32" y="68" width="54" height="5" fill="#fff"/><rect x="32" y="78" width="40" height="4" fill="#ffd6e4"/><rect x="32" y="88" width="46" height="4" fill="#ffd6e4"/><path d="M24 16v92" stroke="#7a2242" stroke-width="5"/>'],
    ['paper', '휴지 심', sh + '<rect x="34" y="22" width="52" height="84" rx="6" fill="#c9935a" stroke="#7a5228" stroke-width="3"/><ellipse cx="60" cy="22" rx="26" ry="8" fill="#e6b87a" stroke="#7a5228" stroke-width="3"/><ellipse cx="60" cy="22" rx="16" ry="4.5" fill="#5a3a1a"/><path d="M34 44l52 22M34 70l52 22" stroke="#a8743c" stroke-width="3"/>'],
    ['paper', '종이 달걀판', sh + '<path d="M12 56h96v34c0 6-4 10-10 10H22c-6 0-10-4-10-10z" fill="#c4b49a" stroke="#7a6a50" stroke-width="3"/>' + [24, 48, 72, 96].map(x => `<ellipse cx="${x}" cy="56" rx="11" ry="9" fill="#a89878" stroke="#7a6a50" stroke-width="2"/>`).join('') + [36, 60, 84].map(x => `<path d="M${x - 5} 56l5-12 5 12" fill="#d6c8b0" stroke="#7a6a50" stroke-width="2"/>`).join('')],
    ['paper', '헌 교과서', sh + '<path d="M18 30l42 8 42-8v70l-42 8-42-8z" fill="#fff" stroke="#8a8f99" stroke-width="3"/><path d="M60 38v70" stroke="#8a8f99" stroke-width="3"/>' + [52, 62, 72, 82].map(y => `<path d="M26 ${y - 6}l26 4M68 ${y - 2}l26-4" stroke="#c9ced8" stroke-width="3"/>`).join('') + '<path d="M18 30l42 8 42-8" fill="none" stroke="#2f7de1" stroke-width="5"/>'],
    ['plastic', '주방 세제 통', sh + '<path d="M50 6h14l4 14H46z" fill="#2fd18b" stroke="#1f8a52" stroke-width="3"/><path d="M38 20h38c8 0 12 8 12 18v62c0 6-4 10-10 10H40c-6 0-10-4-10-10V40c0-12 2-20 8-20z" fill="#bff5d8" stroke="#1f8a52" stroke-width="3"/><rect x="38" y="50" width="42" height="30" rx="5" fill="#fff"/><circle cx="52" cy="64" r="6" fill="#ffd23f"/><circle cx="64" cy="60" r="4" fill="#9ad8f0"/>'],
    ['plastic', '케첩 통', sh + '<rect x="48" y="96" width="24" height="12" rx="3" fill="#fff" stroke="#b0b6c0" stroke-width="2"/><path d="M40 16c0-6 40-6 40 0l4 74c0 6-8 8-24 8s-24-2-24-8z" fill="#e8463a" stroke="#8a1f18" stroke-width="3"/><rect x="42" y="40" width="36" height="26" rx="4" fill="#fff"/><path d="M52 52c4-8 12-8 16 0-4 8-12 8-16 0z" fill="#e8463a"/>'],
    ['plastic', '과일 투명 용기', sh + '<path d="M14 52h92l-8 50H22z" fill="#e9f6ffcc" stroke="#7fb3d6" stroke-width="3"/><path d="M10 44h100v10H10z" fill="#d6eefc" stroke="#7fb3d6" stroke-width="3"/>' + [[36, 72, '#e8463a'], [58, 78, '#e8463a'], [80, 72, '#e8463a']].map(([x, y, col]) => `<circle cx="${x}" cy="${y}" r="10" fill="${col}"/><path d="M${x} ${y - 10}l3-5" stroke="#2f8a52" stroke-width="3"/>`).join('')],
    ['plastic', '주스 페트병', sh + '<rect x="48" y="8" width="24" height="12" rx="3" fill="#ff7a1a"/><path d="M46 20h28c0 8 10 10 10 22v58c0 8-6 10-24 10s-24-2-24-10V42c0-12 10-14 10-22z" fill="#ffe2b8" stroke="#d6862a" stroke-width="3"/><rect x="36" y="54" width="48" height="26" fill="#ff9a3a"/><circle cx="60" cy="67" r="8" fill="#ffd23f"/>'],
    ['can', '분유 캔', sh + '<rect x="24" y="30" width="72" height="78" rx="8" fill="#dfe5ec" stroke="#6b7685" stroke-width="3"/><ellipse cx="60" cy="30" rx="36" ry="9" fill="#ffd77a" stroke="#a8860a" stroke-width="3"/><rect x="24" y="52" width="72" height="34" fill="#9ad8f0"/><path d="M48 70c4-10 20-10 24 0" stroke="#fff" stroke-width="5" fill="none"/>'],
    ['can', '과자 철제 통', sh + '<rect x="14" y="44" width="92" height="60" rx="10" fill="#e8463a" stroke="#8a1f18" stroke-width="3"/><rect x="10" y="36" width="100" height="16" rx="6" fill="#ffd23f" stroke="#a8860a" stroke-width="3"/>' + [32, 60, 88].map(x => `<circle cx="${x}" cy="76" r="9" fill="#ffd6c0" stroke="#fff" stroke-width="3"/>`).join('')],
    ['can', '옥수수 통조림', sh + '<rect x="32" y="22" width="56" height="86" rx="6" fill="#c9d1db" stroke="#6b7685" stroke-width="3"/>' + [28, 102].map(y => `<rect x="30" y="${y - 3}" width="60" height="6" rx="2" fill="#9aa4b2"/>`).join('') + '<rect x="32" y="42" width="56" height="44" fill="#2fa84f"/><ellipse cx="60" cy="64" rx="9" ry="16" fill="#ffd23f"/><path d="M60 50v28M54 56h12M54 64h12M54 72h12" stroke="#e0a800" stroke-width="2"/>'],
    ['can', '스포츠 음료 캔', sh + '<path d="M38 16h44l4 8v78l-4 8H38l-4-8V24z" fill="#3d8bff" stroke="#1c4f99" stroke-width="3"/><ellipse cx="60" cy="16" rx="22" ry="5" fill="#d7dde5" stroke="#7a8592" stroke-width="2"/><path d="M38 60l44-18v14L38 74z" fill="#fff"/><path d="M42 28v72" stroke="#8ab8ff" stroke-width="4"/>'],
    ['trash', '영수증', sh + '<path d="M36 10h48v92l-6-5-6 5-6-5-6 5-6-5-6 5-6-5-6 5z" fill="#fff" stroke="#9aa3b0" stroke-width="3"/>' + [22, 30, 38, 50, 58, 66].map((y, i) => `<rect x="42" y="${y}" width="${i % 3 === 2 ? 22 : 36}" height="3" fill="#b8bfca"/>`).join('') + '<rect x="42" y="78" width="36" height="5" fill="#6b7685"/>'],
    ['trash', '몽당연필', sh + '<g transform="rotate(-30 60 60)"><rect x="44" y="50" width="16" height="30" fill="#ffc23a" stroke="#b07a00" stroke-width="2.5"/><rect x="44" y="44" width="16" height="9" rx="2" fill="#ff8aa0" stroke="#b05a6a" stroke-width="2"/><path d="M44 80l8 18 8-18z" fill="#f2d2a0" stroke="#b07a00" stroke-width="2"/><path d="M49 92l3 6 3-6z" fill="#333"/></g>'],
    ['trash', '고무장갑', sh + '<path d="M38 108V64l-10-22c-2-6 6-8 8-2l6 14V26c0-6 8-6 8 0v28-34c0-6 8-6 8 0v34-30c0-6 8-6 8 0v32-22c0-6 8-6 8 0v46c0 10-6 18-8 26v4z" fill="#ffd23f" stroke="#b08a0a" stroke-width="3"/><rect x="36" y="96" width="38" height="12" rx="3" fill="#ffb020"/>'],
    ['trash', '사용한 반창고', sh + '<g transform="rotate(-20 60 60)"><rect x="14" y="46" width="92" height="28" rx="14" fill="#f2c9a0" stroke="#b08a6a" stroke-width="3"/><rect x="44" y="48" width="32" height="24" rx="4" fill="#fff3e6"/>' + [[22, 56], [30, 64], [86, 56], [94, 64]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.8" fill="#b08a6a"/>`).join('') + '</g>'],
    ['trash', '칫솔', sh + '<g transform="rotate(-30 60 60)"><rect x="56" y="30" width="10" height="84" rx="5" fill="#4fbf7a" stroke="#2f8a52" stroke-width="3"/><rect x="52" y="6" width="18" height="30" rx="5" fill="#fff" stroke="#9aa4b2" stroke-width="3"/>' + [12, 18, 24, 30].map(y => `<rect x="47" y="${y}" width="6" height="3" fill="#5ac8ff"/>`).join('') + '</g>']
  ].map(([k, n, b]) => ({ k, n, svg: w => s(b, w) }));
  // 통 그림: 종이(넓은 투입구 상자) · 플라스틱(둥근 뚜껑) · 캔(금속 원통) · 일반(페달 휴지통)
  const binSvg = (b, open) => { const lid = open ? 'transform="rotate(-24 20 30)"' : ''; return `<svg viewBox="0 0 100 110" width="100%" height="100%" aria-hidden="true"><ellipse cx="50" cy="106" rx="40" ry="4" fill="#0004"/>${
    b.k === 'paper' ? `<rect x="12" y="30" width="76" height="74" rx="8" fill="${b.c}" stroke="${b.d}" stroke-width="3"/><g ${lid}><rect x="8" y="20" width="84" height="14" rx="5" fill="${b.d}"/><rect x="26" y="24" width="48" height="5" rx="2" fill="#0a1a33"/></g>` :
    b.k === 'plastic' ? `<path d="M16 34h68l-6 70H22z" fill="${b.c}" stroke="${b.d}" stroke-width="3"/><g ${lid}><path d="M10 34c0-18 80-18 80 0z" fill="${b.d}"/><circle cx="50" cy="20" r="6" fill="#ffd77a"/></g>` :
    b.k === 'can' ? `<rect x="16" y="30" width="68" height="74" rx="6" fill="${b.c}" stroke="${b.d}" stroke-width="3"/>${[48, 64, 80].map(y => `<rect x="16" y="${y}" width="68" height="3" fill="${b.d}" opacity=".6"/>`).join('')}<g ${lid}><ellipse cx="50" cy="30" rx="38" ry="9" fill="#cfd6df" stroke="${b.d}" stroke-width="3"/><ellipse cx="50" cy="30" rx="12" ry="4" fill="#2a333d"/></g>` :
    `<path d="M18 36h64l-5 68H23z" fill="${b.c}" stroke="${b.d}" stroke-width="3"/><rect x="30" y="98" width="16" height="6" rx="2" fill="#222"/><g ${lid}><rect x="12" y="26" width="76" height="12" rx="5" fill="${b.d}"/><rect x="42" y="20" width="16" height="7" rx="3" fill="${b.d}"/></g>`
  }<circle cx="50" cy="66" r="15" fill="#ffffffd9"/><text x="50" y="72" text-anchor="middle" font-size="17">${b.i}</text></svg>`; };
  return { BIN, IT, binSvg };
})();
TB.G.push({ id: 'recycle', n: '분리수거 스피드', u: '점', cat: '순발력', icon: 'recycle', kind: 'speed', est: 3, dur: 50, d: '학교 재활용 스테이션! 가운데 나온 물건을 보고 아래 **4개 통(종이 · 플라스틱 · 캔 · 일반쓰레기)** 중 맞는 통을 **눌러요**(끌어다 넣어도 돼요). 맞으면 **+10**, 연속으로 맞히면 **콤보 보너스**! 틀리면 **-2**에 맞는 통을 잠깐 알려 줘요. 갈수록 빨라져요', run(c) {
  const R = TB.RC, ORDER = []; for (let i = 0; i < 4; i++) ORDER.push(...c.shuf(R.IT.map((_, k) => k))); // 모두 같은 순서(시드)로 나와요
  c.ar.innerHTML = `<style>
    .rc-w{position:absolute;inset:0;display:flex;flex-direction:column;overflow:hidden;background:linear-gradient(180deg,#dfe8e4 0,#cfdcd6 58%,#a98a6a 58%,#8a6e52 100%);border-radius:18px;user-select:none;-webkit-user-select:none}
    .rc-w::before{content:'';position:absolute;left:8%;right:8%;top:10px;height:46px;border-radius:8px;background:#7aa05a;box-shadow:inset 0 0 0 5px #b58a5a}
    .rc-nm{position:absolute;left:10%;right:10%;top:20px;text-align:center;font:400 18px 'Black Han Sans';color:#fff;letter-spacing:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;z-index:1}
    .rc-hud{position:relative;z-index:1;flex:none;display:flex;justify-content:space-between;align-items:center;margin:64px 12px 0;font:400 18px 'Black Han Sans';color:#2a3a33}
    .rc-cb{padding:3px 10px;border-radius:99px;background:#2a3a33;color:#ffd23f;transition:transform .2s}.rc-cb.up{transform:scale(1.25)}
    .rc-zone{position:relative;flex:1 1 0;min-height:0;display:grid;place-items:center}
    .rc-card{position:relative;width:min(56vw,210px);aspect-ratio:1/1.12;border-radius:22px;background:#fff;box-shadow:0 14px 0 #0002,0 20px 30px #0003;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;touch-action:none;animation:rcin .3s cubic-bezier(.2,1.4,.4,1)}
    .rc-card b{font:400 22px 'Black Han Sans';color:#2a3a33}.rc-card .tm{position:absolute;left:14px;right:14px;bottom:10px;height:6px;border-radius:3px;background:#e3e8ee;overflow:hidden}.rc-card .tm i{display:block;height:100%;background:#2fd18b}
    @keyframes rcin{0%{transform:translateY(-40px) scale(.7);opacity:0}100%{transform:none;opacity:1}}
    .rc-card.go{transition:transform .38s cubic-bezier(.45,0,.75,.5),opacity .38s ease-in;opacity:0}.rc-card.no{animation:rcno .45s}@keyframes rcno{20%{transform:translateX(-14px) rotate(-6deg)}60%{transform:translateX(12px) rotate(5deg)}}
    .rc-fb{position:absolute;top:6px;left:0;right:0;text-align:center;font:400 22px 'Black Han Sans';pointer-events:none;text-shadow:0 2px 0 #fff}
    .rc-bins{position:relative;flex:none;display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:0 8px 10px}
    .rc-bin{border:0;background:none;padding:0;display:flex;flex-direction:column;align-items:center;gap:2px;transition:transform .15s}
    .rc-bin .bx{width:100%;aspect-ratio:100/110}.rc-bin span{font:400 15px 'Black Han Sans';color:#fff;background:var(--c);padding:2px 8px;border-radius:99px;white-space:nowrap}
    .rc-bin.hot{transform:translateY(-8px) scale(1.06)}.rc-bin.ok{animation:rcok .45s}.rc-bin.hint{filter:drop-shadow(0 0 10px #ffd23f)}@keyframes rcok{40%{transform:translateY(-12px) scale(1.12)}}
  </style><div class="rc-w"><div class="rc-nm">♻ ${c.nick ? TB.esc(c.nick) + '의 분리수거' : '우리 반 분리수거'}</div><div class="rc-hud"><span id="rcs">0점</span><span class="rc-cb" id="rcc">콤보 0</span><span id="rcn">0개</span></div><div class="rc-zone" id="rcz"><div class="rc-fb" id="rcf"></div></div>
    <div class="rc-bins" id="rcb">${R.BIN.map((b, i) => `<button class="rc-bin" data-i="${i}" style="--c:${b.c}" aria-label="${b.n}"><div class="bx">${R.binSvg(b)}</div><span>${b.n}</span></button>`).join('')}</div></div>`;
  let idx = 0, score = 0, combo = 0, best = 0, ok = 0, lock = 0, card = null, it = null, tLeft = 0, tMax = 0, fin = 0, drag = null, off = { x: 0, y: 0 };
  const zone = c.$('#rcz'), bins = [...c.ar.querySelectorAll('.rc-bin')], fb = (t, col) => { const e = c.$('#rcf'); e.textContent = t; e.style.color = col; };
  const hud = () => { c.$('#rcs').textContent = score + '점'; c.$('#rcc').textContent = `콤보 ${combo}`; c.$('#rcn').textContent = ok + '개'; c.score(score, `${ok}개 · 최고 콤보 ${best}`); };
  const next = () => { it = R.IT[ORDER[idx++ % ORDER.length]]; tMax = Math.max(1.8, 4.2 - idx * .06); tLeft = tMax; // 갈수록 빨라져요
    if (card) card.remove(); card = document.createElement('div'); card.className = 'rc-card'; card.innerHTML = `${it.svg(Math.min(150, zone.clientHeight * .55))}<b>${it.n}</b><div class="tm"><i></i></div>`; zone.appendChild(card); lock = 0;
    off = { x: 0, y: 0 };
    card.onpointerdown = e => { if (lock) return; e.preventDefault(); drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; card.style.transition = 'none'; try { card.setPointerCapture(e.pointerId); } catch (er) {} };
    card.onpointermove = e => { if (!drag || e.pointerId !== drag.id) return; off = { x: e.clientX - drag.x, y: e.clientY - drag.y };
      // 통 쪽으로 내려갈수록 카드가 점점 작아지고, 통 위에 오면 쏙 들어갈 크기로 작아져요
      const zr = zone.getBoundingClientRect(), br0 = bins[0].getBoundingClientRect(), near = Math.max(0, Math.min(1, (e.clientY - (zr.top + zr.height * .45)) / Math.max(40, br0.top - (zr.top + zr.height * .45))));
      let hotI = -1; bins.forEach((b, i) => { const r = b.getBoundingClientRect(), on = e.clientX > r.left && e.clientX < r.right && e.clientY > r.top - 40; b.classList.toggle('hot', on); if (on) hotI = i; });
      const sc = hotI >= 0 ? .26 : .85 - near * .45; card.style.transform = `translate(${off.x}px,${off.y}px) scale(${sc.toFixed(3)}) rotate(${(off.x / 30).toFixed(1)}deg)`; };
    card.onpointerup = card.onpointercancel = e => { if (!drag) return; drag = null; card.style.transition = ''; const hot = bins.findIndex(b => b.classList.contains('hot')); bins.forEach(b => b.classList.remove('hot')); if (hot >= 0) pick(hot); else { off = { x: 0, y: 0 }; card.style.transform = ''; } }; };
  const pick = i => { if (lock || fin || c.paused() || !card) return; lock = 1; const b = R.BIN[i], right = b.k === it.k, el = bins[i], cr = card.getBoundingClientRect(), br = el.getBoundingClientRect();
    if (right) { combo++; best = Math.max(best, combo); ok++; const bonus = combo >= 10 ? 6 : combo >= 6 ? 4 : combo >= 3 ? 2 : 0; score += 10 + bonus;
      el.querySelector('.bx').innerHTML = R.binSvg(b, 1); el.classList.add('ok'); card.classList.add('go'); /* 통 입구로 쏙: 점점 작아지며 빨려 들어가요 (끌어서 놓았을 때도 놓은 자리에서 이어서) */ const ocx = cr.left + cr.width / 2 - off.x, ocy = cr.top + cr.height / 2 - off.y; card.style.transform = `translate(${br.left + br.width / 2 - ocx}px,${br.top + br.height * .22 - ocy}px) scale(.08) rotate(${off.x > 0 ? 25 : -25}deg)`;
      fb(`✅ 정답! +10${bonus ? ` · 콤보 +${bonus}` : ''}`, '#1f8a52'); TB.tone(700 + Math.min(combo, 10) * 40, .07); TB.vib && TB.vib(15); const cb = c.$('#rcc'); cb.classList.add('up'); c.after(() => cb.classList.remove('up'), 200);
      c.after(() => { el.classList.remove('ok'); el.querySelector('.bx').innerHTML = R.binSvg(b); next(); }, 330); }
    else { combo = 0; score = Math.max(0, score - 2); const ri = R.BIN.findIndex(x => x.k === it.k); bins[ri].classList.add('hint'); off = { x: 0, y: 0 }; card.style.transform = ''; card.classList.add('no'); fb(`❌ ${it.n}은(는) ${R.BIN[ri].n}!`, '#c0392b'); TB.tone(170, .15); TB.vib && TB.vib(60);
      c.after(() => { bins[ri].classList.remove('hint'); next(); }, 700); }
    hud(); };
  bins.forEach((b, i) => b.onclick = () => pick(i));
  let last = performance.now();
  c.every(() => { const n = performance.now(), dt = (n - last) / 1000; last = n; if (fin || c.paused() || lock || !card) return; tLeft -= dt; const bar = card.querySelector('.tm i'); if (bar) { bar.style.width = Math.max(0, tLeft / tMax * 100) + '%'; bar.style.background = tLeft < tMax * .3 ? '#e8463a' : '#2fd18b'; }
    if (tLeft <= 0) { lock = 1; combo = 0; const ri = R.BIN.findIndex(x => x.k === it.k); fb(`⏰ ${it.n} → ${R.BIN[ri].n}`, '#a86d00'); bins[ri].classList.add('hint'); hud(); c.after(() => { bins[ri].classList.remove('hint'); next(); }, 500); } }, 50);
  next(); hud(); c.time(c.D || 50, () => { fin = 1; c.done(score, `${ok}개 · 최고 콤보 ${best}`); });
} });

/* 🎒 책가방 준비왕: 준비물 목록을 잠깐 보고(3~5초) 가려지면, 섞인 물건 중 필요한 것만 골라 가방에 넣어요. 같은 그림체로 직접 그린 SVG */
TB.BAGI = (() => {
  const s = (b, w) => `<svg viewBox="0 0 100 100" width="${w}" height="${w}" aria-hidden="true"><ellipse cx="50" cy="93" rx="30" ry="4" fill="#0002"/>${b}</svg>`;
  const IT = [
    ['textbook', '국어 교과서', '<rect x="22" y="14" width="56" height="74" rx="5" fill="#2f7de1" stroke="#1c4f99" stroke-width="3"/><rect x="28" y="14" width="6" height="74" fill="#1c4f99"/><rect x="40" y="30" width="30" height="16" rx="3" fill="#fff"/><text x="55" y="43" text-anchor="middle" font-size="12" font-weight="800" fill="#1c4f99">국어</text>'],
    ['mathbook', '수학 교과서', '<rect x="22" y="14" width="56" height="74" rx="5" fill="#e8463a" stroke="#9a1f16" stroke-width="3"/><rect x="28" y="14" width="6" height="74" fill="#9a1f16"/><rect x="40" y="30" width="30" height="16" rx="3" fill="#fff"/><text x="55" y="43" text-anchor="middle" font-size="12" font-weight="800" fill="#9a1f16">수학</text><text x="55" y="72" text-anchor="middle" font-size="16" font-weight="800" fill="#ffd6d0">+−×</text>'],
    ['note', '공책', '<rect x="24" y="12" width="54" height="76" rx="4" fill="#ffe07a" stroke="#b08a10" stroke-width="3"/>' + [22, 32, 42, 52, 62, 72].map(y => `<circle cx="24" cy="${y}" r="3" fill="#888"/>`).join('') + [30, 40, 50, 60, 70].map(y => `<rect x="34" y="${y}" width="36" height="2.5" fill="#d9b84a"/>`).join('')],
    ['pencase', '필통', '<rect x="10" y="36" width="80" height="34" rx="16" fill="#8a5ad6" stroke="#5a3496" stroke-width="3"/><path d="M14 52h72" stroke="#c9b0f2" stroke-width="3" stroke-dasharray="5 4"/><rect x="62" y="44" width="10" height="16" rx="3" fill="#ffd23f" stroke="#a8860a" stroke-width="2"/>'],
    ['pencil', '연필', '<g transform="rotate(-40 50 50)"><rect x="44" y="10" width="12" height="62" fill="#ffc23a" stroke="#b07a00" stroke-width="2.5"/><rect x="44" y="6" width="12" height="8" rx="2" fill="#ff8aa0" stroke="#b05a6a" stroke-width="2"/><path d="M44 72l6 16 6-16z" fill="#f2d2a0" stroke="#b07a00" stroke-width="2"/><path d="M48 82l2 6 2-6z" fill="#333"/></g>'],
    ['eraser', '지우개', '<g transform="rotate(-12 50 55)"><rect x="18" y="38" width="64" height="32" rx="6" fill="#fff" stroke="#9aa4b2" stroke-width="3"/><rect x="38" y="36" width="44" height="36" rx="4" fill="#3d8bff" stroke="#1c4f99" stroke-width="3"/><path d="M48 54h24" stroke="#fff" stroke-width="3"/></g>'],
    ['ruler', '자', '<g transform="rotate(-25 50 50)"><rect x="8" y="40" width="84" height="20" rx="3" fill="#bfe8ff" stroke="#4f9ac9" stroke-width="3" opacity=".95"/>' + Array.from({ length: 15 }, (_, i) => `<rect x="${13 + i * 5.3}" y="40" width="1.6" height="${i % 5 ? 6 : 11}" fill="#2f6f9a"/>`).join('') + '</g>'],
    ['bottle', '물병', '<rect x="40" y="8" width="20" height="10" rx="3" fill="#2fd18b" stroke="#1f8a52" stroke-width="2.5"/><rect x="32" y="18" width="36" height="72" rx="12" fill="#c9f2ff" stroke="#3aa0c9" stroke-width="3"/><rect x="32" y="48" width="36" height="42" rx="10" fill="#6fd0f5" opacity=".8"/><path d="M40 26v54" stroke="#fff" stroke-width="4" opacity=".7"/>'],
    ['shoes', '실내화', '<path d="M8 66c0-14 10-22 26-22h8c10 0 14 8 26 10l20 4c6 2 6 14-2 16H14c-4 0-6-4-6-8z" fill="#fff" stroke="#8a93a0" stroke-width="3"/><path d="M8 72h80" stroke="#3d8bff" stroke-width="6"/><path d="M34 46l4 14M44 46l2 14" stroke="#9aa4b2" stroke-width="3"/>'],
    ['gym', '체육복', '<path d="M30 16l-20 14 8 16 10-6v50h44V40l10 6 8-16-20-14c-4 8-12 10-20 10s-16-2-20-10z" fill="#2f4fb0" stroke="#1a2f70" stroke-width="3"/><path d="M40 16c2 8 18 8 20 0" fill="none" stroke="#fff" stroke-width="3"/><rect x="34" y="50" width="32" height="5" fill="#ffd23f"/>'],
    ['umbrella', '우산', '<path d="M10 50c0-24 80-24 80 0-6-6-14-6-20 0-6-6-14-6-20 0-6-6-14-6-20 0-6-6-14-6-20 0z" fill="#ff7a1a" stroke="#a84a06" stroke-width="3"/><path d="M50 50v30c0 8-12 8-12 0" fill="none" stroke="#5a4a3a" stroke-width="4" stroke-linecap="round"/><path d="M50 22v-8" stroke="#5a4a3a" stroke-width="3"/>'],
    ['recorder', '리코더', '<g transform="rotate(-35 50 50)"><rect x="44" y="6" width="12" height="80" rx="5" fill="#f2e6cf" stroke="#a8906a" stroke-width="2.5"/><path d="M44 86h12l-2 8h-8z" fill="#e0cfac" stroke="#a8906a" stroke-width="2"/><rect x="44" y="6" width="12" height="12" rx="4" fill="#8a6a42"/>' + [30, 40, 50, 60, 70].map(y => `<circle cx="50" cy="${y}" r="2.6" fill="#5a4630"/>`).join('') + '</g>'],
    ['crayon', '색연필', ['#e8463a', '#ffc23a', '#2fd18b', '#3d8bff'].map((col, i) => `<g transform="translate(${20 + i * 15} 0) rotate(-8 6 50)"><rect x="0" y="22" width="10" height="56" fill="${col}" stroke="#0004" stroke-width="1.5"/><path d="M0 22l5-12 5 12z" fill="#f2d2a0"/><path d="M3 15l2-5 2 5z" fill="${col}"/></g>`).join('')],
    ['scissors', '가위', '<circle cx="32" cy="70" r="12" fill="none" stroke="#e8463a" stroke-width="6"/><circle cx="60" cy="74" r="12" fill="none" stroke="#e8463a" stroke-width="6"/><path d="M38 60l40-46M54 64l-6-50" stroke="#9aa4b2" stroke-width="6" stroke-linecap="round"/><circle cx="46" cy="44" r="3" fill="#555"/>'],
    ['glue', '풀', '<rect x="34" y="30" width="32" height="58" rx="8" fill="#ffd23f" stroke="#a8860a" stroke-width="3"/><rect x="38" y="14" width="24" height="18" rx="5" fill="#e8463a" stroke="#9a1f16" stroke-width="3"/><rect x="38" y="50" width="24" height="16" rx="3" fill="#fff"/><text x="50" y="62" text-anchor="middle" font-size="10" font-weight="800" fill="#a8860a">풀</text>']
  ].map(([k, n, b]) => ({ k, n, svg: w => s(b, w) }));
  const BAG = open => `<svg viewBox="0 0 160 150" width="100%" height="100%" aria-hidden="true"><ellipse cx="80" cy="144" rx="60" ry="5" fill="#0003"/>
    <path d="M44 34c0-24 72-24 72 0" fill="none" stroke="#7a2f20" stroke-width="9"/><rect x="22" y="34" width="116" height="106" rx="22" fill="#e86a3a" stroke="#8a2f14" stroke-width="4"/>
    <rect x="40" y="88" width="80" height="40" rx="10" fill="#d4552a" stroke="#8a2f14" stroke-width="3"/><rect x="74" y="96" width="12" height="8" rx="2" fill="#ffd23f"/>
    ${open ? '<path d="M28 40q52-34 104 0v14H28z" fill="#5a1f10"/><path d="M22 40q58-50 116 0" fill="#f28a5a" stroke="#8a2f14" stroke-width="4" transform="rotate(-8 80 40) translate(0 -14)"/>' : '<path d="M22 56q58-30 116 0v-8q-58-30-116 0z" fill="#f28a5a" stroke="#8a2f14" stroke-width="4"/>'}</svg>`;
  return { IT, BAG };
})();
TB.G.push({ id: 'bag', n: '책가방 준비왕', u: '점', cat: '관찰', icon: 'bag', kind: 'brain', est: 3, dur: 80, d: '내일 준비물을 챙겨요! 책상 위 **준비물 목록을 3~5초 동안 외우면** 목록이 가려져요. 아래 물건 중 **필요한 것만 눌러 가방에** 넣고 **🎒 가방 닫기**! 잘못 넣었으면 가방 칸에서 다시 눌러 빼요. 맞힌 개수 × 20점 + 빠르면 보너스, 잘못 넣으면 -5. **4라운드**, 갈수록 목록이 길어져요', run(c) {
  const I = TB.BAGI, SIZES = [[3, 3, 4, 4], [3, 4, 5, 5], [4, 5, 5, 6]][c.lv - 1]; const MR = TB.mineRng(c.seedRaw, 'bag');
  c.ar.innerHTML = `<style>
    .bp{position:absolute;inset:2px 8px 6px;display:flex;flex-direction:column;gap:8px;user-select:none;-webkit-user-select:none}
    .bp-hud{flex:none;display:flex;justify-content:space-between;font:400 17px 'Black Han Sans';color:#ffe7c2}
    .bp-desk{flex:1 1 0;min-height:150px;position:relative;border-radius:18px;background:linear-gradient(180deg,#f7e7cf 0,#f1dcbc 44%,#c48a52 44%,#a8703f 100%);box-shadow:inset 0 -8px 0 #8a5a2f;overflow:hidden}
    .bp-list{position:absolute;left:4%;top:5%;width:52%;bottom:60%;min-height:0}
    .bp-card{position:absolute;inset:0;background:#fffef8;border-radius:10px;box-shadow:0 6px 12px #0003;padding:8px 10px;transform-origin:50% 0;transition:transform .45s cubic-bezier(.5,0,.3,1.2),opacity .4s}
    .bp-card{overflow:hidden;display:flex;flex-direction:column}.bp-card h5{flex:none;margin:0 0 4px;font:400 15px 'Black Han Sans';color:#c0392b}.bp-card ul{flex:1 1 0;min-height:0;margin:0;padding:0;list-style:none;display:grid;gap:2px 8px;align-content:start}.bp-card ul.two{grid-template-columns:1fr 1fr}
    .bp-card li{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bp-card li svg{flex:none}.bp-card li.x{color:#c0392b;text-decoration:line-through}.bp-card h5 small{font:800 10.5px 'Gothic A1';color:#7a6a5a;margin-left:4px}
    .bp-card li{display:flex;align-items:center;gap:6px;font:800 13px 'Gothic A1';color:#3b2a1a;animation:bpli .3s both}.bp-card li.ok{color:#1f8a52}.bp-card li.no{color:#c0392b}
    @keyframes bpli{0%{transform:translateX(-14px);opacity:0}100%{transform:none;opacity:1}}
    .bp-card.fold{transform:rotateX(88deg);opacity:.2}
    .bp-cover{position:absolute;inset:0;border-radius:10px;background:repeating-linear-gradient(45deg,#3d5a99,#3d5a99 10px,#34508a 10px,#34508a 20px);display:grid;place-items:center;color:#fff;font:400 18px 'Black Han Sans';text-align:center;opacity:0;transition:opacity .4s;pointer-events:none}
    .bp-cover.on{opacity:1}
    .bp-bag{position:absolute;right:4%;bottom:6%;width:40%;aspect-ratio:160/150;transition:transform .3s}
    .bp-bag.pop{animation:bppop .35s}@keyframes bppop{40%{transform:scale(1.08) rotate(-2deg)}}.bp-bag.done{animation:bpdone .7s}@keyframes bpdone{30%{transform:translateY(-12px) scale(1.06)}}
    .bp-in{position:absolute;left:3%;right:48%;bottom:6%;height:34%;display:flex;flex-wrap:wrap;gap:4px;align-content:flex-end}
    .bp-in button{width:40px;height:40px;border-radius:10px;border:2px solid #fff8;background:#fff9;padding:0;position:relative}.bp-in button::after{content:'✕';position:absolute;top:-6px;right:-6px;width:16px;height:16px;border-radius:50%;background:#c0392b;color:#fff;font:800 10px/16px 'Gothic A1'}
    .bp-msg{position:absolute;left:0;right:0;top:48%;text-align:center;font:400 22px 'Black Han Sans';color:#fff;text-shadow:0 2px 6px #0008;pointer-events:none}
    .bp-grid{flex:none;display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
    .bp-it{border-radius:14px;border:2px solid #ffffff22;background:linear-gradient(170deg,#2f2a44,#1d1a2c);display:flex;flex-direction:column;align-items:center;gap:1px;padding:4px 2px 5px;color:#fff;font:800 11.5px/1.2 'Gothic A1';word-break:keep-all;text-align:center;transition:transform .15s,opacity .2s}
    .bp-it:active{transform:scale(.92)}.bp-it.in{opacity:.35;border-style:dashed}.bp-it.wr{animation:bgsh .35s;border-color:#ff8a8e}@keyframes bgsh{25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}
    .bp-go{flex:none;min-height:52px;border-radius:16px;background:linear-gradient(180deg,#ffd23f,#e0a800);color:#2a2000;font:400 22px 'Black Han Sans';box-shadow:0 5px 0 #a87a00}
    .bp-fly{position:fixed;z-index:50;pointer-events:none;transition:transform .5s cubic-bezier(.3,-.4,.6,1),opacity .5s}
  </style><div class="bp"><div class="bp-hud"><span id="bpr">라운드 1/4</span><span id="bpt"></span><span id="bps">0점</span></div>
    <div class="bp-desk" id="bpd"><div class="bp-list"><div class="bp-card" id="bpc"></div><div class="bp-cover" id="bpv">🤫 기억해요!<br>목록을 가렸어요</div></div><div class="bp-bag" id="bpb">${I.BAG(1)}</div><div class="bp-in" id="bpi"></div><div class="bp-msg" id="bpm"></div></div>
    <div class="bp-grid" id="bpg"></div><button class="bp-go" id="bpgo">🎒 가방 닫기</button></div>`;
  let r = 0, score = 0, need = [], pool = [], inBag = [], phase = 'show', rt0 = 0, fin = 0;
  const msg = t => { c.$('#bpm').textContent = t; }, card = c.$('#bpc'), cover = c.$('#bpv'), grid = c.$('#bpg'), bagIn = c.$('#bpi'), bag = c.$('#bpb'), go = c.$('#bpgo');
  const hud = () => { c.$('#bpr').textContent = `라운드 ${Math.min(r + 1, 4)}/4`; c.$('#bps').textContent = score + '점'; c.score(score, score + '점'); };
  const drawBag = () => { bagIn.innerHTML = inBag.map(k => { const it = I.IT.find(x => x.k === k); return `<button data-k="${k}" aria-label="${it.n} 빼기">${it.svg(34)}</button>`; }).join('');
    bagIn.querySelectorAll('button').forEach(b => b.onclick = () => { if (phase !== 'pick') return; inBag = inBag.filter(k => k !== b.dataset.k); TB.tone(300, .06); drawBag(); paintGrid(); }); };
  // 목록이 흰 종이 밖으로 나가지 않게: 많으면 두 줄로, 그래도 넘치면 글자를 줄여요
  const fitCard = () => { const ul = card.querySelector('ul'); if (!ul) return; const n = ul.children.length; ul.classList.toggle('two', n > 4); let f = 13; ul.style.fontSize = ''; ul.querySelectorAll('li').forEach(li => li.style.fontSize = f + 'px');
    while (f > 8 && (ul.scrollHeight > ul.clientHeight + 1 || [...ul.children].some(li => li.scrollWidth > li.clientWidth + 1))) { f -= .5; ul.querySelectorAll('li').forEach(li => { li.style.fontSize = f + 'px'; const sv = li.querySelector('svg'); if (sv) { sv.setAttribute('width', Math.round(f * 1.6)); sv.setAttribute('height', Math.round(f * 1.6)); } }); } };
  const paintGrid = () => grid.querySelectorAll('.bp-it').forEach(b => b.classList.toggle('in', inBag.includes(b.dataset.k)));
  const round = () => { if (r >= 4) { fin = 1; msg(`🏁 모두 끝! ${score}점`); c.after(() => c.done(score, `${score}점`), 900); return; }
    const n = SIZES[r], all = TB.mineShuf(MR, I.IT.map(x => x.k)); need = all.slice(0, n); const size = n <= 4 ? 8 : 12; pool = TB.mineShuf(MR, [...need, ...all.slice(n, size)]); // 학생마다 다른 준비물 // 필요한 것 + 헷갈리는 다른 물건 (모두 8칸 또는 12칸)
    inBag = []; drawBag(); paintGrid(); // 지난 라운드에 담은 물건은 모두 비워요
    phase = 'show'; hud(); grid.innerHTML = ''; go.disabled = true; go.style.opacity = '.5'; cover.classList.remove('on'); card.classList.remove('fold'); bag.innerHTML = I.BAG(1);
    card.innerHTML = `<h5>📋 내일 준비물 ${n}개</h5><ul>${need.map((k, i) => { const it = I.IT.find(x => x.k === k); return `<li style="animation-delay:${i * .25}s">${it.svg(22)}${it.n}</li>`; }).join('')}</ul>`; fitCard();
    const showT = Math.min(5, 3 + n * .35); let left = showT; msg(''); TB.tone(660, .1);
    const tick = () => { if (phase !== 'show') return; c.$('#bpt').textContent = `👀 외우기 ${Math.ceil(left)}초`; left -= .25; if (left <= 0) { cover.classList.add('on'); card.classList.add('fold'); TB.tone(440, .12); startPick(); return; } c.after(tick, 250); }; tick(); };
  const startPick = () => { phase = 'pick'; rt0 = performance.now(); go.disabled = false; go.style.opacity = '1'; c.$('#bpt').textContent = '🎒 골라 담아요!'; msg('');
    grid.innerHTML = pool.map(k => { const it = I.IT.find(x => x.k === k); return `<button class="bp-it" data-k="${k}">${it.svg(46)}<span>${it.n}</span></button>`; }).join('');
    grid.querySelectorAll('.bp-it').forEach(b => b.onclick = () => { if (phase !== 'pick' || c.paused()) return; const k = b.dataset.k; if (inBag.includes(k)) { inBag = inBag.filter(x => x !== k); drawBag(); paintGrid(); return; }
      // 포물선으로 가방에 쏙
      const r0 = b.getBoundingClientRect(), r1 = bag.getBoundingClientRect(), f = document.createElement('div'); f.className = 'bp-fly'; f.style.left = r0.left + 'px'; f.style.top = r0.top + 'px'; f.innerHTML = I.IT.find(x => x.k === k).svg(46); document.body.appendChild(f);
      requestAnimationFrame(() => { f.style.transform = `translate(${r1.left + r1.width / 2 - r0.left - 23}px,${r1.top + r1.height * .3 - r0.top}px) scale(.5)`; f.style.opacity = '.3'; });
      setTimeout(() => f.remove(), 520); inBag.push(k); drawBag(); paintGrid(); bag.classList.remove('pop'); void bag.offsetWidth; bag.classList.add('pop'); TB.tone(560 + inBag.length * 40, .06); TB.vib && TB.vib(15); }); };
  go.onclick = () => { if (phase !== 'pick' || fin) return; phase = 'check'; go.disabled = true; go.style.opacity = '.5';
    const sec = (performance.now() - rt0) / 1000, hit = inBag.filter(k => need.includes(k)), wrong = inBag.filter(k => !need.includes(k)), miss = need.filter(k => !inBag.includes(k));
    const bonus = hit.length === need.length && !wrong.length ? Math.max(0, Math.round(15 - sec)) : 0, got = hit.length * 20 - wrong.length * 5 + bonus; score = Math.max(0, score + got); hud();
    cover.classList.remove('on'); card.classList.remove('fold');
    card.innerHTML = `<h5>✅ 확인!</h5><ul>${need.map((k, i) => { const it = I.IT.find(x => x.k === k), ok = inBag.includes(k); return `<li class="${ok ? 'ok' : 'no'}" style="animation-delay:${i * .2}s">${ok ? '✔' : '✘'} ${it.n}</li>`; }).join('')}${wrong.map(k => `<li class="x">↩ ${I.IT.find(x => x.k === k).n}</li>`).join('')}</ul>`; fitCard();
    grid.querySelectorAll('.bp-it').forEach(b => { if (wrong.includes(b.dataset.k)) b.classList.add('wr'); });
    const perfect = !miss.length && !wrong.length; if (perfect) { bag.innerHTML = I.BAG(0); bag.classList.add('done'); msg(`🏅 등교 준비 완료! +${got}`); TB.tone(784, .12); TB.tone(1046, .15, .1); } else { msg(`+${got}점 · 맞힘 ${hit.length}/${need.length}`); TB.tone(440, .12); }
    c.after(() => { bag.classList.remove('done'); r++; round(); }, 2200); };
  round(); c.time(c.D || 80, () => { if (fin) return; fin = 1; c.done(score, `${score}점`); });
} });

/* 🌸 무궁화 꽃이 피었습니다: 서버 시계로 모두에게 같은 신호. 초록불(술래가 외치는 동안)엔 꾹 눌러 전진, 빨간불엔 즉시 멈춤.
   빨간불이 켜진 뒤 0.3초(네트워크·반응 유예)가 지나도 누르고 있으면 레이저 → 펑! 탈락. 폰이 스스로 판정하고 전광판에 알려요 */
TB.MG = {
  LEN: 100, GRACE: .3, START: 3, // 결승까지 100m, 시작 3초 뒤부터 신호
  speed: lv => 100 / [13, 15, 17][(lv || 2) - 1], // 초록불에 꾹 누르고 있을 때 초속(m). 12/11: 약 1.5배 빠르게 (초록불 약 15초면 완주)
  // 신호 시간표: [시작, 끝, 초록?]. 초록 길이·빨강 길이가 매번 달라 예측하기 어려워요 (같은 시드 = 같은 시간표)
  sched: (seed, lv, dur) => { const R = TB.rng(((seed || 1) ^ 0x6d2b79f5) >>> 0), out = [], g = [[4.0, 7.2], [3.6, 6.8], [3.2, 6.2]][(lv || 2) - 1]; let t = TB.MG.START; // 12/11: 노래(약 4.6초)를 빠르게·느리게·끊어서 부를 수 있게 초록불 길이를 늘렸어요
    while (t < (dur || 75) + 5) { const gd = g[0] + R() * (g[1] - g[0]) * (R() < .3 ? .3 : 1); out.push([t, t + gd, 1]); t += gd; const rd = 1.6 + R() * 1.6; out.push([t, t + rd, 0]); t += rd; } return out; },
  at: (S, t) => { if (t < TB.MG.START) return { g: -1, left: TB.MG.START - t, i: -1 }; for (let i = 0; i < S.length; i++) if (t < S[i][1]) return { g: S[i][2], left: S[i][1] - t, i, s: S[i][0], e: S[i][1] }; return { g: 0, left: 0, i: S.length }; },
  CHANT: '무궁화꽃이피었습니다',
  /* 🎵 진짜 노래 음원(assets/mugung.mp3, 선생님이 준 녹음)을 글자 단위로 잘라 변칙적으로 불러요.
     EDGE = 글자 경계(초): 무|궁|화|꽃|이|피|었|습|니|다. 초록불마다 끊는 곳·빠르기·쉬는 시간이 달라요 (판 시드 + 신호 번호로 정해서 다시 열어도 같아요) */
  EDGE: [.04, .26, .635, 1.385, 2.05, 2.685, 3.0, 3.285, 3.6, 4.01, 4.66],
  // G초 안에 '다'가 끝나도록 덩어리 나누기·빠르기·쉼을 정해요. 돌려주는 값: [{a, b, r, at}] (a~b번째 글자를 r배 빠르기로 at초에 시작)
  plan(G, R) { const E = TB.MG.EDGE, cuts = [0]; // 12/11 오후: 끊는 곳을 더 자주, 쉬는 시간을 더 길게 (가끔 크게 뜸 들이기)
    [[1, .2], [3, .8], [5, .6], [7, .45], [8, .2], [9, .35]].forEach(([k, p]) => { if (R() < p) cuts.push(k); }); cuts.push(10);
    const ch = []; for (let i = 0; i < cuts.length - 1; i++) ch.push({ a: cuts[i], b: cuts[i + 1], r: .7 + R() * .9 }); // 덩어리마다 빠르기가 크게 달라요
    const len = c => E[c.b] - E[c.a], P = ch.slice(1).map(() => R() < .2 ? 1.1 + R() * .7 : .25 + R() * .75), target = Math.max(1, G - .15);
    let ps = P.reduce((x, y) => x + y, 0); const sing = () => ch.reduce((x, c) => x + len(c) / c.r, 0);
    if (target - ps < E[10] / 1.6) { const k = Math.max(0, (target - E[10] / 1.6) / Math.max(.01, ps)); P.forEach((v, i) => P[i] = v * k); ps = P.reduce((x, y) => x + y, 0); }
    const f = sing() / Math.max(.3, target - ps); ch.forEach(c => c.r = Math.max(.65, Math.min(2, c.r * f)));
    const tot = sing() + ps; let t = Math.max(0, target - tot); ch.forEach((c, i) => { c.at = t; t += len(c) / c.r + (P[i] || 0); }); return ch; },
  /* 음 높이는 그대로 두고 빠르기만 바꾸기 (WSOLA: 소리를 짧은 조각으로 나눠 겹쳐 붙이며, 이음매가 매끄러운 자리를 찾아요).
     12/11 오후: 재생 속도(playbackRate)로 빠르게 하면 목소리가 높아져서 이렇게 바꿨어요. 결과는 덩어리·빠르기별로 저장해 두고 다시 써요 */
  SCACHE: {},
  stretch(buf, a, b, r) { const key = a + '_' + b + '_' + Math.round(r * 20); if (TB.MG.SCACHE[key]) return TB.MG.SCACHE[key];
    const sr = buf.sampleRate, x = buf.getChannelData(0), s0 = Math.floor(a * sr), s1 = Math.min(x.length, Math.floor(b * sr)), N = Math.floor(.046 * sr) & ~1, Hs = N >> 2, Ha = Hs * r, tol = Math.floor(.009 * sr);
    const outLen = Math.max(1, Math.round((s1 - s0) / r)), y = new Float32Array(outLen + N), ws = new Float32Array(outLen + N), w = new Float32Array(N);
    for (let j = 0; j < N; j++) w[j] = .5 - .5 * Math.cos(2 * Math.PI * j / N);
    const X = i => (i >= s0 && i < s1 ? x[i] : 0); let prev = s0;
    for (let k = 0; k * Hs < outLen; k++) { let pos = s0 + Math.round(k * Ha);
      if (k > 0) { const nat = prev + Hs; let best = 0, bv = -Infinity; for (let d = -tol; d <= tol; d += 3) { let sc = 0; for (let j = 0; j < N; j += 8) sc += X(pos + d + j) * X(nat + j); if (sc > bv) { bv = sc; best = d; } } pos += best; }
      const o = k * Hs; for (let j = 0; j < N; j++) { y[o + j] += X(pos + j) * w[j]; ws[o + j] += w[j]; } prev = pos; }
    const out = TB.ac.createBuffer(1, outLen, sr), od = out.getChannelData(0); for (let i = 0; i < outLen; i++) od[i] = ws[i] > .05 ? y[i] / ws[i] : 0;
    return (TB.MG.SCACHE[key] = out); },
  // 음원으로 부르기 (buf = 디코딩한 음원). 돌려주는 값 = 글자 10개가 시작하는 시각(초, 지금부터)
  singClip(buf, G, R) { const ac = TB.ac; if (!ac || !buf || !TB.sound || G < 1.2) return null; if (ac.state === 'suspended') { try { ac.resume(); } catch (e) {} }
    const E = TB.MG.EDGE, ch = TB.MG.plan(G, R), parts = ch.map(c => Math.abs(c.r - 1) < .04 ? null : TB.MG.stretch(buf, E[c.a], E[c.b], c.r)), t0 = ac.currentTime + .05, starts = [];
    ch.forEach((c, i) => { const src = ac.createBufferSource(), g = ac.createGain(), d = (E[c.b] - E[c.a]) / c.r, w = t0 + c.at; src.buffer = parts[i] || buf;
      g.gain.setValueAtTime(0, w); g.gain.linearRampToValueAtTime(1, w + .012); g.gain.setValueAtTime(1, w + Math.max(.02, d - .02)); g.gain.linearRampToValueAtTime(0, w + d);
      src.connect(g); g.connect(ac.destination); if (parts[i]) src.start(w); else src.start(w, E[c.a], E[c.b] - E[c.a]);
      for (let k = c.a; k < c.b; k++) starts.push(c.at + (E[k] - E[c.a]) / c.r + .05); });
    return starts; },
  /* 🎵 술래 노래: 원래 동요 가락 그대로 (미 라 라 라 솔 | 라 라 미 미 솔, 8분음표 단위 1·1·2·2·2 | 1·1·1·1·4)
     기계 음성은 노래를 못 불러서, 브라우저 안에서 목소리 비슷한 소리(성대 떨림 + 모음 울림)로 가락을 불러요. 외부 서비스·녹음 파일 없음 */
  MEL: [[64, 1, 'u', 'm'], [69, 1, 'u', 'g'], [69, 2, 'a', 'h'], [69, 2, 'o', 'k'], [67, 2, 'i', ''], [69, 1, 'i', 'p'], [69, 1, 'eo', ''], [64, 1, 'eu', 's'], [64, 1, 'i', 'n'], [67, 4, 'a', 'd']],
  VOW: { a: [850, 1350, 2900], o: [500, 900, 2700], u: [380, 820, 2500], i: [320, 2350, 3100], eo: [620, 1050, 2650], eu: [380, 1500, 2600] },
  // left초 안에 '다'까지: '다'가 시작하는 순간이 초록불 끝(술래가 돌아보는 순간) 0.15초 전이 되게 빠르기를 맞춰요. 돌려주는 값 = 각 글자가 시작하는 시각(초, 지금부터)
  sing(left) { if (!TB.ac) { try { TB.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } const ac = TB.ac; if (!ac || !TB.sound || left < .7) return null; if (ac.state === 'suspended') { try { ac.resume(); } catch (e) {} }
    const M = TB.MG.MEL, u = Math.max(.07, Math.min(.42, (left - .15) / 12)), t0 = ac.currentTime + .03, out = ac.createGain(); out.gain.value = .9; out.connect(ac.destination); const starts = []; let t = t0;
    M.forEach(([m, d, v, cons], i) => { const dur = i === M.length - 1 ? Math.min(.55, u * 3) : d * u * .94, f = 440 * Math.pow(2, (m - 69) / 12) * 2; starts.push(t - t0);
      const src = ac.createOscillator(); src.type = 'sawtooth'; src.frequency.setValueAtTime(f * (i ? 1 : .97), t); src.frequency.linearRampToValueAtTime(f, t + .04); // 살짝 미끄러지듯 음에 닿아요
      const vib = ac.createOscillator(), vg = ac.createGain(); vib.frequency.value = 5.6; vg.gain.value = f * .012; vib.connect(vg); vg.connect(src.frequency);
      const env = ac.createGain(); env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(.22, t + Math.min(.03, dur * .2)); env.gain.setValueAtTime(.22, t + dur * .75); env.gain.linearRampToValueAtTime(0, t + dur);
      TB.MG.VOW[v].forEach((F, k) => { const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = F; bp.Q.value = [6, 9, 12][k]; const g = ac.createGain(); g.gain.value = [1, .55, .22][k]; src.connect(bp); bp.connect(g); g.connect(env); });
      env.connect(out); src.start(t); vib.start(t); src.stop(t + dur + .05); vib.stop(t + dur + .05);
      if (cons && 'kpsgdh'.includes(cons)) { const n = ac.createBufferSource(), b = ac.createBuffer(1, Math.floor(ac.sampleRate * .05), ac.sampleRate), dd = b.getChannelData(0); for (let j = 0; j < dd.length; j++) dd[j] = (Math.random() * 2 - 1) * (1 - j / dd.length); n.buffer = b;
        const hp = ac.createBiquadFilter(); hp.type = cons === 's' ? 'highpass' : 'bandpass'; hp.frequency.value = cons === 's' ? 4500 : 1800; const ng = ac.createGain(); ng.gain.value = cons === 's' ? .12 : .08; n.connect(hp); hp.connect(ng); ng.connect(out); n.start(t); }
      t += d * u; });
    return starts; },
  // 술래 인형 (직접 그린 SVG): 단발 검은 머리, 노란 윗옷 + 주황 원피스. front = 돌아봐서 얼굴이 보여요
  doll: front => `<svg viewBox="0 0 60 90" width="100%" height="100%" aria-hidden="true"><ellipse cx="30" cy="86" rx="16" ry="3" fill="#0004"/><rect x="21" y="70" width="6" height="14" rx="2" fill="#f2c9a0"/><rect x="33" y="70" width="6" height="14" rx="2" fill="#f2c9a0"/><path d="M14 44h32l6 30H8z" fill="#f28a1a" stroke="#a85a06" stroke-width="2"/><rect x="16" y="34" width="28" height="14" rx="5" fill="#ffd23f" stroke="#b08a0a" stroke-width="2"/><circle cx="30" cy="22" r="14" fill="${front ? '#f6d6b4' : '#1b1b22'}" stroke="#1b1b22" stroke-width="2"/>${front ? '<path d="M16 20c0-14 28-14 28 0v-6c-4-8-24-8-28 0z" fill="#1b1b22"/><path d="M15 18c-2 8 0 14 2 16M45 18c2 8 0 14-2 16" stroke="#1b1b22" stroke-width="4"/><circle cx="25" cy="23" r="2" fill="#1b1b22"/><circle cx="35" cy="23" r="2" fill="#1b1b22"/><path d="M27 29h6" stroke="#b0484a" stroke-width="1.6"/><circle cx="22" cy="27" r="2" fill="#ff9aa0" opacity=".6"/><circle cx="38" cy="27" r="2" fill="#ff9aa0" opacity=".6"/>' : '<path d="M16 24c0 8 4 10 6 12h16c2-2 6-4 6-12" fill="#1b1b22"/>'}</svg>`
};
TB.G.push({ id: 'mugung', n: '무궁화 꽃이 피었습니다', u: '점', cat: '순발력', icon: 'flower', kind: 'tense', est: 3, dur: 180, fixDur: 180, noTime: 1, /* 12/11: 시간 표시 없음 · 모두 완주하거나 탈락하면 끝 (3분은 안전장치) */ d: '단체 생존 레이스! 술래 인형이 **"무궁화 꽃이 피었습니다"**를 외치는 **🟢 초록불**에는 **전진 버튼을 꾹** 눌러 달리고, **🔴 빨간불**이 되면 **즉시 손을 떼요**. 빨간불에 움직이면 **레이저에 맞아 펑! 탈락**. 신호는 매번 길이가 달라요. **빨리 완주할수록 높은 순위**(걸린 시간), 모둠 점수는 **모두의 이동 거리 + 완주 보너스**. **남은 시간 표시 없이** 진행하고, 모두 완주하거나 탈락하면 바로 끝나요(최대 3분)', run(c) {
  const M = TB.MG, S = M.sched(c.seedRaw, c.lv, c.D), V = M.speed(c.lv), T0 = c.t0 || (c.now() + 3000);
  c.ar.innerHTML = `<style>
    .mg{position:absolute;inset:0;display:flex;flex-direction:column;overflow:hidden;border-radius:18px;background:linear-gradient(180deg,#9cc3d6 0,#bcd6df 34%,#d8b98a 34%,#b98c58 100%);color:#1b1b22;user-select:none;-webkit-user-select:none;touch-action:none}
    .mg.red{background:linear-gradient(180deg,#5b6a78 0,#6d7a86 34%,#8a6a50 34%,#6a4c34 100%)}
    .mg-top{position:relative;flex:none;display:flex;justify-content:space-between;align-items:center;padding:10px 12px 0;font:400 17px 'Black Han Sans';color:#1d2a36}
    .mg.red .mg-top{color:#fff}
    .mg-sig{position:relative;flex:none;margin:8px 12px 0;padding:10px;border-radius:18px;display:flex;align-items:center;gap:12px;background:#0f6b5c;color:#fff;box-shadow:0 6px 0 #0004;transition:background .12s}
    .mg-sig i{font-size:40px;font-style:normal;width:56px;height:56px;border-radius:50%;display:grid;place-items:center;background:#ffffff26}
    .mg-sig b{display:block;font:400 30px/1 'Black Han Sans'}.mg-sig small{display:block;font:800 13px 'Gothic A1';opacity:.9;margin-top:3px}
    .mg.red .mg-sig{background:#e2483a;animation:mgred .4s}.mg.pre .mg-sig{background:#3a4250}
    @keyframes mgred{0%{transform:scale(1.08)}100%{transform:none}}
    .mg-ch{flex:none;margin:6px 12px 0;text-align:center;font:400 22px 'Black Han Sans';letter-spacing:2px;min-height:28px;color:#7a1f2a}
    .mg-ch span{opacity:.18;transition:opacity .1s}.mg-ch span.on{opacity:1}
    .mg-trk{position:relative;flex:1 1 0;min-height:90px;margin:6px 16px}
    .mg-lane{position:absolute;left:50%;top:6px;bottom:6px;width:46px;transform:translateX(-50%);border-radius:24px;background:repeating-linear-gradient(0deg,#c99a64 0 18px,#bf8f58 18px 36px);box-shadow:inset 0 0 0 3px #8a6038}
    .mg-fin{position:absolute;left:50%;top:6px;width:90px;height:10px;transform:translateX(-50%);background:repeating-linear-gradient(90deg,#fff 0 10px,#222 10px 20px);border-radius:3px}
    .mg-doll{position:absolute;left:50%;top:-2px;width:34px;height:50px;transform:translate(-50%,-78%);filter:drop-shadow(0 3px 2px #0005)}
    .mg-me{position:absolute;left:50%;width:44px;height:44px;transform:translate(-50%,50%);transition:bottom .12s linear}
    .mg-m{position:absolute;right:-6px;top:6px;bottom:6px;width:6px;border-radius:3px;background:#0002}.mg-m i{position:absolute;left:0;right:0;bottom:0;background:#0f6b5c;border-radius:3px}
    .mg-go{position:relative;flex:none;margin:8px 12px 12px;min-height:118px;border-radius:26px;border:0;color:#fff;font:400 32px 'Black Han Sans';background:radial-gradient(circle at 50% 30%,#3fe0b8,#0f8a6c 70%);box-shadow:0 10px 0 #075a45,0 16px 24px #0005;touch-action:none;transition:transform .06s}
    .mg-go small{display:block;font:800 14px 'Gothic A1';opacity:.9}.mg-go.hold{transform:translateY(8px);box-shadow:0 2px 0 #075a45}
    .mg.red .mg-go{background:radial-gradient(circle at 50% 30%,#ff8a7a,#c9302a 70%);box-shadow:0 10px 0 #7a1a14}
    .mg-go:disabled{filter:grayscale(1);opacity:.55}
    .mg-out{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;background:#1b1b22e6;color:#fff;z-index:5;padding:20px}
    .mg-out.on{display:flex;animation:mgin .4s}@keyframes mgin{0%{opacity:0;transform:scale(1.1)}100%{opacity:1;transform:none}}
    .mg-out b{font:400 34px 'Black Han Sans'}.mg-out p{margin:0;font:800 15px/1.5 'Gothic A1';color:#e7e2f5}
    .mg-pop{position:absolute;width:160px;height:160px;left:50%;top:40%;transform:translate(-50%,-50%);pointer-events:none}
    .mg-laser{position:absolute;left:50%;top:0;width:6px;background:linear-gradient(#ff2a2a00,#ff2a2a);box-shadow:0 0 12px #ff2a2a;transform-origin:50% 0;z-index:4}
  </style><div class="mg pre" id="mg"><div class="mg-top"><span id="mgt">🌸 술래를 보세요</span><span id="mgd">0m / 100m</span></div>
    <div class="mg-sig" id="mgs"><i id="mgi">⏳</i><div><b id="mgb">준비</b><small id="mgsm">곧 시작해요</small></div></div>
    <div class="mg-ch" id="mgc">${[...M.CHANT].map(ch => `<span>${ch}</span>`).join('')}</div>
    <div class="mg-trk" id="mgk"><div class="mg-lane"></div><div class="mg-fin"></div><div class="mg-doll" id="mgdl">${M.doll(0)}</div><div class="mg-me" id="mgme"></div><div class="mg-m"><i id="mgp"></i></div></div>
    <button class="mg-go" id="mgg"><span id="mggt">꾹 누르면 전진</span><small id="mggs">초록불에만! 빨간불엔 손 떼기</small></button>
    <div class="mg-out" id="mgo"></div></div>`;
  const root = c.$('#mg'), btn = c.$('#mgg'), me = c.$('#mgme'), out = c.$('#mgo');
  me.innerHTML = `<canvas width="88" height="88" style="width:44px;height:44px"></canvas>`; const mx = me.querySelector('canvas').getContext('2d');
  let hold = 0, d = 0, st = 'run', outT = 0, finT = 0, lastG = null, lastT = c.now(), ph = 0, sent = '';
  const down = e => { e.preventDefault(); if (st !== 'run') return; hold = 1; btn.classList.add('hold'); try { btn.setPointerCapture(e.pointerId); } catch (er) {} };
  const up = () => { hold = 0; btn.classList.remove('hold'); };
  btn.onpointerdown = down; btn.onpointerup = btn.onpointercancel = btn.onlostpointercapture = up; btn.oncontextmenu = e => e.preventDefault();
  const report = () => { const f = { m: hold && st === 'run' ? 1 : 0, o: outT ? +outT.toFixed(1) : 0, f: finT ? +finT.toFixed(2) : 0, d: +d.toFixed(1) }, k = JSON.stringify(f); c.live(+d.toFixed(1)); if (k !== sent) { sent = k; c.flag(f); } };
  const score = () => finT ? Math.round(200 + Math.max(0, 99 - finT)) : Math.round(d); // 완주자는 항상 미완주자보다 위, 빠를수록 높게. 나머지는 이동 거리
  const label = () => finT ? `완주 ${finT.toFixed(1)}초` : outT ? `탈락 (${outT.toFixed(1)}초 · ${Math.floor(d)}m)` : `${Math.floor(d)}m`;
  const boom = () => { // 레이저 → 펑! 카툰 폭발 (빛 파편·연기·별가루)
    const k = c.$('#mgk'), r = me.getBoundingClientRect(), kr = k.getBoundingClientRect(), L = document.createElement('div'); L.className = 'mg-laser'; const top = 0, len = r.top - kr.top + 22;
    L.style.height = '0px'; k.appendChild(L); requestAnimationFrame(() => { L.style.transition = 'height .25s linear'; L.style.height = len + 'px'; });
    TB.tone(1600, .08); TB.tone(1200, .08, .08);
    c.after(() => { L.remove(); const P = document.createElement('canvas'); P.className = 'mg-pop'; P.width = 320; P.height = 320; P.style.top = (r.top - kr.top + 22) + 'px'; k.appendChild(P); const x = P.getContext('2d'), t0 = performance.now();
      const parts = Array.from({ length: 26 }, (_, i) => ({ a: i / 26 * Math.PI * 2 + Math.random() * .3, v: 80 + Math.random() * 140, s: 6 + Math.random() * 10, c: ['#ffd23f', '#ff7a1a', '#fff', '#ff5a8a'][i % 4] }));
      const draw = () => { const u = (performance.now() - t0) / 700; x.clearRect(0, 0, 320, 320); if (u > 1) { P.remove(); return; }
        x.globalAlpha = 1 - u; x.fillStyle = '#fff6c8'; x.beginPath(); x.arc(160, 160, 30 + u * 70, 0, 7); x.fill(); x.fillStyle = '#9a9aa8'; for (let i = 0; i < 6; i++) { const a = i * 1.05; x.beginPath(); x.arc(160 + Math.cos(a) * u * 60, 160 + Math.sin(a) * u * 60, 22 * (1 - u * .5), 0, 7); x.fill(); }
        parts.forEach(p => { const px = 160 + Math.cos(p.a) * p.v * u, py = 160 + Math.sin(p.a) * p.v * u; x.fillStyle = p.c; x.save(); x.translate(px, py); x.rotate(u * 6 + p.a); x.beginPath(); for (let j = 0; j < 5; j++) { const aa = j * 1.2566 - 1.57; x.lineTo(Math.cos(aa) * p.s, Math.sin(aa) * p.s); x.lineTo(Math.cos(aa + .628) * p.s * .45, Math.sin(aa + .628) * p.s * .45); } x.fill(); x.restore(); });
        x.globalAlpha = 1; x.fillStyle = '#fff'; x.strokeStyle = '#1b1b22'; x.lineWidth = 6; x.font = "400 58px 'Black Han Sans'"; x.textAlign = 'center'; x.strokeText('펑!', 160, 180 - u * 30); x.fillText('펑!', 160, 180 - u * 30); requestAnimationFrame(draw); }; draw(); TB.tone(120, .35, 0, .35); TB.vib && TB.vib([60, 30, 220]); }, 250); };
  const endCard = (title, body) => { out.innerHTML = `<b>${title}</b><p>${body}</p>`; out.classList.add('on'); };
  c.every(() => { const now = c.now(), t = (now - T0) / 1000, A = M.at(S, t), dt = Math.min(.1, Math.max(0, (now - lastT) / 1000)); lastT = now; if (c.paused()) return;
    // 신호 표시 (초록 = 청록 + 달려요, 빨강 = 주홍 + 멈춰요: 색을 못 구별해도 글자·아이콘으로)
    root.classList.toggle('pre', A.g === -1); root.classList.toggle('red', A.g === 0);
    if (A.g !== lastG) { lastG = A.g; c.$('#mgdl').innerHTML = M.doll(A.g === 0); if (A.g === 1) { c.$('#mgi').textContent = '🏃'; c.$('#mgb').textContent = '🟢 달려요!'; c.$('#mgsm').textContent = '버튼을 꾹 눌러 전진'; TB.tone(660, .08); }
      else if (A.g === 0) { c.$('#mgi').textContent = '✋'; c.$('#mgb').textContent = '🔴 멈춰요!'; c.$('#mgsm').textContent = '손을 떼요! 움직이면 탈락'; TB.tone(110, .35, 0, .35); TB.vib && TB.vib([90, 40, 90]); c.$('#mgc').querySelectorAll('span').forEach(e => e.classList.add('on')); }
      else { c.$('#mgi').textContent = '⏳'; c.$('#mgb').textContent = '준비'; c.$('#mgsm').textContent = `${Math.ceil(A.left)}초 뒤 시작`; } }
    if (A.g === 1) { const u = Math.min(1, (t - A.s) / (A.e - A.s)), n = Math.floor(u * M.CHANT.length); c.$('#mgc').querySelectorAll('span').forEach((e, i) => e.classList.toggle('on', i < n)); } // 술래의 외침이 초록불 길이에 맞춰 빨라지거나 느려져요
    if (A.g === -1) c.$('#mgsm').textContent = `${Math.ceil(A.left)}초 뒤 시작`;
    if (st === 'run' && hold && t >= M.START) {
      if (A.g === 1 || (A.g === 0 && t - A.s < M.GRACE)) { d = Math.min(M.LEN, d + V * dt); ph += dt * 10; if (d >= M.LEN && !finT) { finT = t - M.START; st = 'fin'; hold = 0; btn.disabled = true; TB.tone(1046, .15); TB.tone(1318, .2, .12); c.score(score(), label()); report(); endCard('🏁 완주!', `걸린 시간 <b style="color:#ffd23f">${finT.toFixed(1)}초</b><br>전광판에서 순위를 확인해요`); c.after(() => c.done(score(), label()), 600); } }
      else if (A.g === 0) { st = 'out'; outT = t - M.START; hold = 0; btn.disabled = true; boom(); c.score(score(), label()); report(); c.after(() => { endCard('💥 탈락!', `빨간불에 움직였어요 (빨간불 ${(t - A.s).toFixed(1)}초 뒤)<br>버틴 시간 ${outT.toFixed(1)}초 · 거리 ${Math.floor(d)}m<br>끝까지 전광판에서 응원해요!`); c.done(score(), label()); }, 900); } }
    // 내 캐릭터 (우리반 달리기와 같은 둥근 캐릭터)
    me.style.bottom = (d / M.LEN * 100) + '%'; mx.setTransform(1, 0, 0, 1, 0, 0); mx.clearRect(0, 0, 88, 88); mx.translate(44, 70); mx.scale(2, 2); TB.chibiBack(mx, 15, { color: '#ffd23f', me: true, stun: st === 'out' }, ph, { still: !(hold && st === 'run') }); mx.setTransform(1, 0, 0, 1, 0, 0);
    c.$('#mgp').style.height = (d / M.LEN * 100) + '%'; c.$('#mgd').textContent = `${Math.floor(d)}m / ${M.LEN}m`; c.$('#mgt').textContent = st === 'run' ? '🌸 술래를 보세요' : st === 'fin' ? '🏁 완주' : '💥 탈락';
    c.$('#mggt').textContent = st === 'run' ? (hold ? (A.g === 0 ? '손 떼요!!' : '달리는 중…') : '꾹 누르면 전진') : st === 'fin' ? '완주!' : '탈락';
    if (st === 'run') c.score(score(), label()); report(); }, 50);
  c.time(c.D || 180, () => { if (st === 'run') { st = 'end'; hold = 0; c.done(score(), label()); } });
} });

/* 🕶️ 마피아: 동물 캐릭터 + 닉네임으로 지목·투표해요. 역할·밤 행동은 서버(stg_mafia_*)만 알고 각자 자기 것만 봐요.
   시간표(초, 서버 stg_mafia_ph와 같아야 해요): 역할 확인 20 → [밤 25 · 아침 10 · 낮 토론 40 · 투표 15 · 결과 10] × 최대 4일 */
TB.MF = {
  ROLE: 20, CYC: 100, DAYS: 4, P: [['night', 25], ['morning', 10], ['day', 40], ['vote', 15], ['exec', 10]],
  ph(t) { const M = TB.MF; if (t < 0) return { ph: 'pre', d: 0, left: -t }; if (t < M.ROLE) return { ph: 'role', d: 0, left: M.ROLE - t };
    const d = Math.floor((t - M.ROLE) / M.CYC); if (d >= M.DAYS) return { ph: 'end', d: M.DAYS - 1, left: 0 }; let off = (t - M.ROLE) - d * M.CYC;
    for (const [p, L] of M.P) { if (off < L) return { ph: p, d, left: L - off }; off -= L; } return { ph: 'exec', d, left: 0 }; },
  MASK: ['🦊 여우', '🐻 곰', '🐼 판다', '🐨 코알라', '🐯 호랑이', '🦁 사자', '🐮 젖소', '🐷 돼지', '🐸 개구리', '🐵 원숭이', '🐔 닭', '🐧 펭귄', '🦆 오리', '🦅 독수리', '🦉 부엉이', '🦇 박쥐', '🐺 늑대', '🐗 멧돼지', '🐴 말', '🦄 유니콘',
    '🐝 꿀벌', '🐢 거북', '🦖 공룡', '🐙 문어', '🦀 게', '🐬 돌고래', '🐳 고래', '🦈 상어', '🐊 악어', '🦓 얼룩말', '🦒 기린', '🐘 코끼리', '🦛 하마', '🦘 캥거루', '🐑 양', '🦙 알파카', '🐿️ 다람쥐', '🦔 고슴도치', '🦦 수달', '🐰 토끼'],
  // 12/11 오후: 동물은 '캐릭터 그림'으로만 쓰고, 이름은 학생 닉네임으로 불러요 (N = {가면 번호: 닉네임}, 판이 시작될 때 서버가 공개)
  /* 🎯 미션 카드 36종: 판이 시작될 때 서버가 한 명에 하나씩(이번 판에 안 나온 것 먼저) 나눠 주고, 끝나면 서버 기록으로 성공을 판단해요(+1).
     역할 미션(R_)은 그 역할에게만, 동물 미션은 그 동물 캐릭터가 2명 이상 있을 때만 나와요 */
  MIS: { V_OUT1: '내가 투표한 사람이 처형되게 하기', V_OUT2: '내가 투표한 사람이 두 번 처형되게 하기', V_ALL: '살아있는 동안 투표에 한 번도 빠지지 않기 (기권 X)',
    V_DIFF: '투표할 때마다 다른 사람 고르기 (2번 이상)', V_SAME: '같은 사람에게 두 번 투표하기', V_ABST: '투표에서 한 번 기권하기', V_CHG: '투표한 뒤 마음을 바꿔 다른 사람으로 바꾸기',
    V_FIRST: '그날 투표를 가장 먼저 하기', V_LATE: '투표 시간 마지막 5초 안에 최종 선택하기', V_QUICK: '투표가 열리고 5초 안에 투표하기', V_ALONE: '아무도 안 고른 사람에게 나 혼자 투표하기',
    V_MINOR: '처형되지 않은 사람에게 투표하기 (소수 의견)', V_NEIGH: '전광판에서 내 바로 앞이나 뒤 칸 사람에게 투표하기',
    V_BIRD: '새 캐릭터(🐔🐧🦆🦅🦉)에게 한 번 투표하기', V_SEA: '물에 사는 동물 캐릭터(🐸🐧🦆🐢🐙🦀🐬🐳🦈🐊🦦)에게 한 번 투표하기', V_BIG: '덩치 큰 동물 캐릭터(🐻🐯🦁🐮🐴🦖🐳🦒🐘🦛)에게 한 번 투표하기',
    V_SMALL: '작은 동물 캐릭터(🐸🐔🦇🐝🦀🐿️🦔🐰)에게 한 번 투표하기', V_FARM: '농장 동물 캐릭터(🐮🐷🐔🦆🐴🐑🦙)에게 한 번 투표하기',
    S_ALL: '끝까지 살아남기', S_D2: '2일째 아침까지 살아있기', S_NOVOTE: '투표로 처형되지 않기', S_CLEAN: '끝날 때까지 나에게 표가 한 표도 오지 않기',
    C_CATCH: '내가 투표한 마피아 팀이 처형되게 하기', C_CLEAN: '시민 팀에게는 한 번도 투표하지 않기 (1번 이상 투표)', C_VOTEM: '마피아 팀에게 한 번 이상 투표하기',
    M_CIT: '내가 투표한 시민 팀이 처형되게 하기', M_SAFE: '마피아 팀이 투표로 한 명도 처형되지 않게 하기',
    R_NIGHT: '살아있는 동안 밤마다 빠짐없이 능력 쓰기', R_POLICE: '조사로 마피아 팀을 한 번 찾아내기', R_DOC: '공격받은 사람을 한 번 살려 내기', R_MAFIA: '동료 마피아와 같은 사람을 밤에 고르기',
    R_REP: '특종으로 마피아 팀의 정체 밝히기', R_SOLDIER: '마피아의 공격을 한 번 막아 내기', R_POL: '내 2표로 처형을 결정하기 (내 표가 없었다면 동점이거나 다른 결과)', R_SPY: '조사로 마피아를 찾아 접선하기' },
  N: {}, setN: mf => { if (mf && mf.names) TB.MF.N = mf.names; },
  em: m => (TB.MF.MASK[m] || '🎭').split(' ')[0], nm: m => { const v = TB.MF.N[m] != null ? TB.MF.N[m] : TB.MF.N[String(m)]; return v != null ? TB.esc(v) : (TB.MF.MASK[m] || ' 참가자' + (m + 1)).split(' ').slice(1).join(' '); },
  mk: m => TB.MF.em(m) + ' ' + TB.MF.nm(m),
  // 역할 카드: 이름, 팀, 색, 설명, 밤 행동 안내, 직접 그린 문장(紋章) 그림
  R: {
    mafia: { n: '마피아', t: 'm', c: ['#7a1020', '#2a0710'], d: '밤마다 한 명을 제거해요. 마피아끼리는 서로를 알아요. 마피아끼리 고른 사람이 동률이면 제거에 실패해요.', act: '🔪 오늘 밤 제거할 사람을 골라요 (동료와 같은 사람을 골라야 해요!)', i: '<path d="M18 40h64l-6 10H24z" fill="#1b0b10"/><path d="M30 40c2-14 10-20 20-20s18 6 20 20z" fill="#1b0b10"/><rect x="28" y="36" width="44" height="5" fill="#c8102e"/><path d="M30 66h30l4-6h10v8H64l-2 10h-8l2-6H30z" fill="#e8e0d8"/>' },
    spy: { n: '스파이', t: 'm', c: ['#5a1040', '#1f0618'], d: '마피아 팀이에요. 밤마다 한 명이 마피아 팀인지 확인하고, 마피아를 찾으면 접선해서 서로 알게 돼요.', act: '🕵️ 마피아 팀인지 확인할 사람을 골라요 (마피아면 접선!)', i: '<path d="M20 44c10-10 50-10 60 0-4 14-14 18-22 12-4-3-12-3-16 0-8 6-18 2-22-12z" fill="#f2e6f0"/><ellipse cx="38" cy="46" rx="7" ry="4" fill="#1f0618"/><ellipse cx="62" cy="46" rx="7" ry="4" fill="#1f0618"/><path d="M50 70l-6 16h12z" fill="#f2e6f0"/>' },
    police: { n: '경찰', t: 'c', c: ['#1c3f9e', '#0a1640'], d: '밤마다 한 명이 마피아 팀인지 아닌지 알아내요 (직업까지는 몰라요).', act: '🔍 마피아 팀인지 확인할 사람을 골라요', i: '<path d="M50 14l30 10v20c0 22-14 34-30 40-16-6-30-18-30-40V24z" fill="#e8eefc"/><path d="M50 30l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" fill="#1c3f9e"/>' },
    doctor: { n: '의사', t: 'c', c: ['#0f6b8a', '#062838'], d: '밤마다 한 명을 지켜요. 마피아가 노린 사람과 같으면 그 사람은 살아요. 나 자신도 지킬 수 있지만 이틀 연속은 안 돼요.', act: '💉 오늘 밤 지킬 사람을 골라요 (나 자신은 이틀 연속 안 돼요)', i: '<rect x="40" y="18" width="20" height="64" rx="4" fill="#f4fbff"/><rect x="18" y="40" width="64" height="20" rx="4" fill="#f4fbff"/>' },
    soldier: { n: '군인', t: 'c', c: ['#3f5a24', '#18230e'], d: '마피아의 공격을 한 번 막아요(막았다는 사실만 알려지고 역할은 비밀). 밤에 할 일은 없어요.', act: '', i: '<path d="M18 52c0-20 14-32 32-32s32 12 32 32z" fill="#cfe3b0"/><rect x="14" y="50" width="72" height="8" rx="4" fill="#cfe3b0"/><path d="M50 62l14 6v8c0 8-6 12-14 16-8-4-14-8-14-16v-8z" fill="#9cc070"/>' },
    reporter: { n: '기자', t: 'c', c: ['#8a5a0a', '#2f1f04'], d: '게임에서 딱 한 번, 밤에 고른 사람의 직업을 다음 날 아침 모두에게 공개해요.', act: '📰 아침에 직업을 공개할 사람을 골라요 (한 번만!)', i: '<rect x="16" y="22" width="60" height="56" rx="4" fill="#fff6e0"/><rect x="76" y="34" width="10" height="44" rx="3" fill="#e6d6b0"/><rect x="24" y="30" width="44" height="10" fill="#8a5a0a"/><rect x="24" y="46" width="20" height="20" fill="#d8c8a0"/><rect x="48" y="46" width="20" height="3" fill="#8a5a0a"/><rect x="48" y="54" width="20" height="3" fill="#8a5a0a"/><rect x="48" y="62" width="14" height="3" fill="#8a5a0a"/>' },
    politician: { n: '정치인', t: 'c', c: ['#5a3aa0', '#1d1240'], d: '낮 투표에서 내 한 표가 두 표로 쳐져요.', act: '', i: '<rect x="22" y="44" width="56" height="38" rx="4" fill="#eee6ff"/><rect x="36" y="40" width="28" height="6" fill="#1d1240"/><path d="M40 20h20v26H40z" fill="#fff"/><path d="M44 30l4 4 8-9" stroke="#5a3aa0" stroke-width="4" fill="none"/>' },
    citizen: { n: '시민', t: 'c', c: ['#2f6b4f', '#102a1e'], d: '특별한 능력은 없지만, 낮 토론과 투표로 마피아를 찾아내요.', act: '', i: '<circle cx="50" cy="34" r="14" fill="#e6f6ee"/><path d="M24 84c0-18 12-28 26-28s26 10 26 28z" fill="#e6f6ee"/>' }
  },
  card(role, big) { const R = TB.MF.R[role] || TB.MF.R.citizen; return `<div style="display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:18px;background:linear-gradient(150deg,${R.c[0]},${R.c[1]});border:2px solid ${R.t === 'm' ? '#ff5a6a88' : '#7fc4ff66'};box-shadow:0 8px 20px #0006">
    <svg viewBox="0 0 100 100" width="${big ? 74 : 52}" height="${big ? 74 : 52}" aria-hidden="true" style="flex:none;filter:drop-shadow(0 3px 6px #0008)"><circle cx="50" cy="50" r="48" fill="#ffffff12"/>${R.i}</svg>
    <div style="min-width:0"><div style="font:400 ${big ? 30 : 22}px 'Black Han Sans';color:#fff">${R.n} <small style="font:800 12px 'Gothic A1';color:${R.t === 'm' ? '#ffb0b8' : '#b8dcff'}">${R.t === 'm' ? '마피아 팀' : '시민 팀'}</small></div><div style="font:800 12.5px/1.45 'Gothic A1';color:#ffffffd8;word-break:keep-all">${R.d}</div></div></div>`; },
  // 아침 소식(전광판·폰 공통): 밤 기록 한 개 → 줄 목록
  night(L) { const M = TB.MF, out = [];
    if (L.hide) { out.push(['🌙', '간밤에', L.tgt == null ? '아무도 탈락하지 않았어요' : `<b style="color:#ff6a7a">${M.mk(L.tgt)}</b>이(가) 탈락했어요 💀`]); if (L.rep) out.push(['📰', '기자', `특종! <b style="color:#ffd23f">${M.mk(L.rep.m)}</b>의 직업은 <b style="color:#ffd23f">${(M.R[L.rep.role] || {}).n || '?'}</b>!`]); return out; }
    if (L.tgt == null) out.push(['🔪', '마피아', '아무도 제거하지 못했어요 (선택이 없거나 동률)']);
    else out.push(['🔪', '마피아', `${M.mk(L.tgt)}을(를) 노렸어요 → ${L.res === 'dead' ? '<b style="color:#ff6a7a">제거됐어요 💀</b>' : L.res === 'saved' ? '<b style="color:#5fe0ff">의사가 살렸어요! 💉</b>' : '<b style="color:#bfe08a">공격을 막아 냈어요! 🛡️</b>'}`]);
    out.push(['💉', '의사', L.acts && L.acts.doctor ? (L.res === 'saved' ? '정확히 지켜 냈어요!' : '누군가를 지켰어요') : '아무도 지키지 않았어요']);
    out.push(['🔍', '경찰', L.acts && L.acts.police ? '한 명을 조사했어요 (결과는 경찰만 알아요)' : '조사하지 않았어요']);
    if (L.acts && 'spy' in L.acts) out.push(['🕵️', '스파이', L.acts.spy ? '누군가의 정체를 몰래 살폈어요' : '움직이지 않았어요']);
    if (L.rep) out.push(['📰', '기자', `특종! <b style="color:#ffd23f">${M.mk(L.rep.m)}</b>의 직업은 <b style="color:#ffd23f">${(M.R[L.rep.role] || {}).n || '?'}</b>!`]);
    return out; }
};
TB.G.push({ id: 'mafia', n: '마피아', u: '점', cat: '눈치', icon: 'mask', kind: 'all', est: 8, dur: 440, fixDur: 440, noAuto: 1, noTime: 1,
  d: '모두 **동물 캐릭터 + 닉네임**으로 참여하는 추리 게임. 폰에서 **내 역할을 몰래 확인**하고, **🌙 밤**에는 역할이 있는 사람만 능력을 써요(마피아: 제거 · 의사: 지키기 · 경찰: 마피아인지 확인 · 스파이: 직업 알아내기 · 기자: 한 번 특종). **☀️ 아침**에 밤 결과를 발표하고, **🗣️ 낮 토론** 뒤 **🗳️ 투표**로 한 명을 내보내요(정치인은 2표, 동점이면 아무도 안 나가요, 마감 전까지 바꿀 수 있어요). 마피아를 모두 찾으면 **시민 팀 승리**, 마피아 팀이 나머지와 같아지거나 4일이 지나도 마피아가 남으면 **마피아 팀 승리**. 점수: 이긴 팀 +5, 끝까지 살아남으면 +2, **🎯 나만의 미션 카드**(36종 중 하나)를 해내면 +1. 6명 이상일 때 할 수 있어요', run(c) {
  if (!c.t0) { c.ar.innerHTML = '<div class="ar"><div style="font-size:64px">🕶️</div><h2>마피아는 연습 없이 바로 해요</h2><p class="msg">반 전체가 함께하는 추리 게임이에요!</p></div>'; c.time(3, () => c.done(0, '연습 없음')); return; }
  const M = TB.MF;
  c.ar.innerHTML = `<style>
    .mf{position:absolute;inset:2px 8px 6px;display:flex;flex-direction:column;gap:8px;color:#f4f1ff}
    .mf-top{flex:none;display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:16px;background:#ffffff0c;border:1px solid #ffffff1a}
    .mf-me{font:400 30px 'Black Han Sans';line-height:1}.mf-me small{display:block;font:800 11px 'Gothic A1';color:#a59fba}
    .mf-ph{margin-left:auto;text-align:right;font:400 20px 'Black Han Sans'}.mf-ph small{display:block;font:800 12px 'Gothic A1';color:#ffd23f}
    .mf-role{flex:none;position:relative;border-radius:18px;user-select:none;-webkit-user-select:none;touch-action:none}
    .mf-cover{position:absolute;inset:0;border-radius:18px;background:repeating-linear-gradient(45deg,#26223a,#26223a 10px,#211d33 10px,#211d33 20px);display:grid;place-items:center;font:400 18px 'Black Han Sans';color:#d8d2ee;border:2px dashed #ffffff33;text-align:center}
    .mf-role.peek .mf-cover{opacity:0;pointer-events:none}
    .mf-main{flex:1 1 0;min-height:0;overflow:auto;border-radius:16px;background:#0c0b14aa;border:1px solid #ffffff14;padding:10px}
    .mf-main h4{margin:0 0 6px;font:400 19px 'Black Han Sans';color:#ffd23f}.mf-main p{margin:0 0 6px;font:800 13px/1.5 'Gothic A1';color:#d6d0ea;word-break:keep-all}
    .mf-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
    .mf-k{border-radius:12px;border:2px solid #ffffff22;background:#1f1b30;color:#fff;padding:5px 2px 4px;display:flex;flex-direction:column;align-items:center;gap:1px;font:800 11px 'Gothic A1'}
    .mf-k i{font-style:normal;font-size:26px;line-height:1.1}.mf-k.on{border-color:#ffd23f;background:#3a3010;box-shadow:0 0 0 3px #ffd23f44}.mf-k.me{opacity:.45}.mf-k.mate{border-color:#ff5a6a}.mf-k.dead{opacity:.28;filter:grayscale(1)}
    .mf-k em{font-style:normal;font-size:10px;color:#ff9aa6}.mf-k{min-width:0}.mfn{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .mf-line{display:flex;gap:8px;align-items:flex-start;padding:5px 0;border-bottom:1px dashed #ffffff14;font:800 13px/1.45 'Gothic A1';word-break:keep-all}.mf-line b.r{flex:none;color:#ffd23f}
    .mf-night{background:radial-gradient(ellipse at 70% 0,#1d2a5a,#05060f 70%)}
    .mf-fb{flex:none;min-height:1.3em;text-align:center;font:400 17px 'Black Han Sans'}
  </style><div class="mf" id="mf"><div class="mf-top"><div class="mf-me" id="mfme">🎭<small>캐릭터 배정 중…</small></div><div class="mf-ph" id="mfph">준비<small></small></div></div>
    <div class="mf-role" id="mfr"><div id="mfcard"></div><div class="mf-cover" id="mfcov">👆 꾹 누르고 있으면 내 역할과 🎯 미션이 보여요<br><small style="font:800 12px 'Gothic A1'">옆 사람이 못 보게 조심!</small></div></div>
    <div class="mf-main" id="mfm"></div><div class="mf-fb" id="mffb"></div></div>`;
  const role = c.$('#mfr'), main = c.$('#mfm'), fb = (t, col) => { const e = c.$('#mffb'); e.innerHTML = t; e.style.color = col || '#fff'; };
  const peekOn = e => { e.preventDefault(); role.classList.add('peek'); TB.vib && TB.vib(10); }, peekOff = () => role.classList.remove('peek');
  role.onpointerdown = peekOn; role.onpointerup = role.onpointercancel = role.onpointerleave = peekOff;
  let ME = null, meAt = -1e9, meBusy = 0, key = '', pick = {}, sending = 0, lastLog = -1;
  const pub = () => { const X = TB.MFS && TB.MFS.sid === c.sid ? TB.MFS.mf : (c.content && c.content.mf) || null; M.setN(X); return X; };
  const loadMe = force => { if (!c.mafiaMe || meBusy || (!force && performance.now() - meAt < 2500)) return; meBusy = 1; meAt = performance.now();
    Promise.resolve(c.mafiaMe()).then(x => { if (x && x.ready) { const was = ME && JSON.stringify([ME.alive, ME.notes, ME.mates, ME.mafiaPick, ME.contact, ME.mis, ME.misok]); ME = x; if (x.pick) pick = Object.assign({}, x.pick, pick); if (was !== JSON.stringify([x.alive, x.notes, x.mates, x.mafiaPick, x.contact, x.mis, x.misok])) key = ''; } }).catch(() => {}).finally(() => { meBusy = 0; }); };
  const grid = (list, sel, cls) => `<div class="mf-grid">${list.map(m => `<button class="mf-k ${cls(m)}" data-m="${m.m}"><i>${M.em(m.m)}</i><span class="mfn">${M.nm(m.m)}</span>${m.a ? '' : '<em>💀</em>'}</button>`).join('')}</div>`;
  const send = (kind, d, target) => { if (sending) return; sending = 1; const k = kind + d, prev = pick[k]; pick[k] = target; key = '';
    Promise.resolve(c.mafiaAct && c.mafiaAct(target)).then(x => { if (x && x.ok === false) { pick[k] = prev; key = ''; fb({ phase: '지금은 고를 수 없어요', dead: '탈락해서 고를 수 없어요', self: '나는 고를 수 없어요', mate: '같은 마피아는 고를 수 없어요', used: '특종은 한 번만 쓸 수 있어요', target: '이미 탈락한 사람이에요', role: '밤에 할 일이 없는 역할이에요', twice: '나 자신은 이틀 연속 지킬 수 없어요' }[x.why] || '전송이 안 됐어요', '#ff8a8e'); } else { TB.tone(660, .08); TB.vib && TB.vib(20); fb('✅ 선택했어요 · 마감 전에는 바꿀 수 있어요', '#2fd18b'); if (kind === 'night') loadMe(true); } })
      .catch(() => { pick[k] = prev; key = ''; fb('전송이 안 됐어요. 다시 눌러 주세요', '#ff8a8e'); }).finally(() => { sending = 0; }); };
  const draw = (P, mf) => { const masks = (mf && mf.masks) || [], alive = masks.filter(m => m.a), myM = ME ? ME.mask : -9, R = ME ? M.R[ME.role] : null, mateSet = new Set(((ME && ME.mates) || []).map(x => x.m));
    c.$('#mfme').innerHTML = ME && ME.in ? `${M.em(myM)} ${M.nm(myM)}<small>${ME.alive ? '내 캐릭터' : '💀 탈락 · 관전 중'}</small>` : ME && !ME.in ? '👀<small>이번 판은 관전이에요</small>' : '🎭<small>가면 배정 중…</small>';
    c.$('#mfcard').innerHTML = ME && ME.in ? M.card(ME.role, 1) + (ME.mis && M.MIS[ME.mis] ? `<div style="margin-top:6px;font:800 12.5px/1.4 'Gothic A1';color:#ffe08a;padding:0 6px">🎯 미션(+1): ${M.MIS[ME.mis]}</div>` : '') + (ME.mates && ME.mates.length ? `<div style="margin-top:6px;font:800 12.5px 'Gothic A1';color:#ffb0b8;padding:0 6px">🤝 우리 팀: ${ME.mates.map(x => `${M.mk(x.m)}(${M.R[x.role].n}${x.a ? '' : '·💀'})`).join(', ')}</div>` : '') + (ME.notes && ME.notes.length ? `<div style="margin-top:4px;font:800 12.5px/1.5 'Gothic A1';color:#b8dcff;padding:0 6px">📒 ${ME.notes.map(nt => `${nt.d + 1}일째 밤 ${M.mk(nt.m)} → ${nt.info === 'mafia' ? '<b style="color:#ff8a8e">마피아 팀!</b>' : '마피아 팀 아님'}`).join(' · ')}</div>` : '') : '';
    c.$('#mf').classList.toggle('mf-night', P.ph === 'night');
    if (mf && mf.win) { const W = mf.win, mine = ME && ME.in ? ((W === 'mafia') === (R && R.t === 'm')) : null; c.$('#mfph').innerHTML = '🏁 끝<small></small>';
      main.innerHTML = W === 'none' ? '<h4>인원이 부족해요</h4><p>마피아는 6명 이상일 때 할 수 있어요.</p>' : `<h4>${W === 'mafia' ? '🕶️ 마피아 팀 승리!' : '🎉 시민 팀 승리!'}</h4><p>${mine == null ? '' : mine ? '우리 팀이 이겼어요! +5' : '아쉽게 졌어요…'}${ME && ME.in && ME.alive ? ' · 살아남아서 +2' : ''}</p>${ME && ME.in && ME.mis && M.MIS[ME.mis] ? `<p style="color:#ffe08a">🎯 ${M.MIS[ME.mis]} → ${ME.misok == null ? '확인 중…' : ME.misok ? '<b>미션 성공! +1</b>' : '미션 실패'}</p>` : ''}
        <div class="mf-grid">${(mf.reveal || []).map(r => `<div class="mf-k ${r.a ? '' : 'dead'}" style="${M.R[r.role].t === 'm' ? 'border-color:#ff5a6a' : ''}"><i>${M.em(r.m)}</i><span class="mfn">${M.nm(r.m)}</span><em style="color:${M.R[r.role].t === 'm' ? '#ff9aa6' : '#9fd8ff'}">${M.R[r.role].n}</em></div>`).join('')}</div>`; return; }
    const T = { pre: '준비', role: '🎭 역할 확인', night: '🌙 밤', morning: '☀️ 아침', day: '🗣️ 낮 토론', vote: '🗳️ 투표', exec: '⚖️ 처형 발표', end: '🏁 끝' }[P.ph];
    c.$('#mfph').innerHTML = `${T}<small>${P.ph === 'end' || P.ph === 'pre' ? '' : `${P.d + 1}일째 · ${Math.ceil(P.left)}초`}</small>`;
    const dead = ME && ME.in && !ME.alive;
    if (P.ph === 'role' || P.ph === 'pre') { main.innerHTML = `<h4>🎭 내 역할을 확인해요</h4><p>위 카드를 <b>꾹 누르고 있으면</b> 역할이 보여요. 손을 떼면 다시 가려져요.</p><p>캐릭터와 닉네임으로 불러요. 역할은 절대 보여 주지 않기!</p><p>전체 ${masks.length}명 · 마피아 ${(mf && mf.nm) || '?'}명</p>`; return; }
    if (P.ph === 'night') { const k = 'night' + P.d;
      if (dead || !R || !R.act || (ME.role === 'reporter' && ME.used && !pick[k])) { main.innerHTML = `<h4>😴 밤이에요</h4><p>${dead ? '탈락했어요. 조용히 지켜봐요 🤫' : '눈을 감고 기다려요. 역할이 있는 사람만 폰을 봐요.'}</p>`; return; }
      const list = alive.filter(m => ME.role === 'doctor' || m.m !== myM), mp = (ME.mafiaPick || []).filter(x => x.d === P.d);
      main.innerHTML = `<h4>${R.act}</h4>${ME.role === 'mafia' && mp.length ? `<p>🤝 동료 선택: ${mp.filter(x => x.by !== myM).map(x => `${M.em(x.by)}→${M.mk(x.m)}`).join(', ') || '아직 없음'}</p>` : ''}${grid(list, pick[k], m => (pick[k] === m.m ? 'on' : '') + (mateSet.has(m.m) && ME.role === 'mafia' ? ' mate' : ''))}`;
      main.querySelectorAll('.mf-k').forEach(b => b.onclick = () => { if (ME.role === 'mafia' && mateSet.has(+b.dataset.m)) { fb('같은 마피아는 고를 수 없어요', '#ff8a8e'); return; } send('night', P.d, +b.dataset.m); }); return; }
    if (P.ph === 'morning' || P.ph === 'day') { const L = (mf.log || []).filter(x => x.k === 'night' && x.d === P.d).pop();
      main.innerHTML = `<h4>${P.ph === 'morning' ? `☀️ ${P.d + 1}일째 아침 소식` : '🗣️ 낮 토론: 누가 마피아일까?'}</h4>${L ? M.night(L).map(([e, r, t]) => `<div class="mf-line"><b class="r">${e} ${r}</b><span>${t}</span></div>`).join('') : '<p>밤 결과를 모으는 중…</p>'}
        <p style="margin-top:8px">${mf.ca == null ? `🧑‍🤝‍🧑 살아있는 사람 <b style="color:#5fe0ff">${mf.alive}명</b>` : `🧑‍🤝‍🧑 살아있는 시민 팀 <b style="color:#5fe0ff">${mf.ca}명</b> · 마피아 팀 <b style="color:#ff8a8e">${mf.ma}명</b>`}</p>${P.ph === 'day' ? `<p>${dead ? '탈락한 사람은 토론에 끼지 않아요 🤫' : '가면 이름으로 의심 가는 사람을 말해요(발언은 선택). 친구를 놀리거나 몰아붙이지 않기!'}</p>` + grid(masks, null, m => (m.a ? '' : 'dead') + (m.m === myM ? ' me' : '')) : ''}`; return; }
    if (P.ph === 'vote') { const k = 'vote' + P.d; if (!ME || !ME.in) { main.innerHTML = '<h4>🗳️ 투표 중</h4><p>' + (ME ? '이번 판은 관전이에요' : '내 정보를 불러오는 중…') + '</p>'; return; } if (dead) { main.innerHTML = '<h4>🗳️ 투표 중</h4><p>탈락해서 투표할 수 없어요. 결과를 기다려요.</p>'; return; }
      main.innerHTML = `<h4>🗳️ 내보낼 사람을 골라요${ME.role === 'politician' ? ' (내 표는 2표!)' : ''}</h4><p>가장 많이 뽑힌 한 명이 나가요. 동점이면 아무도 안 나가요.</p>${grid(alive.filter(m => m.m !== myM), pick[k], m => pick[k] === m.m ? 'on' : '')}<button class="mf-k ${pick[k] === -1 ? 'on' : ''}" data-m="-1" style="width:100%;margin-top:6px;flex-direction:row;justify-content:center;font-size:14px">🙅 기권</button>`;
      main.querySelectorAll('.mf-k').forEach(b => b.onclick = () => send('vote', P.d, +b.dataset.m)); return; }
    if (P.ph === 'exec' || P.ph === 'end') { const L = (mf.log || []).filter(x => x.k === 'vote' && x.d === P.d).pop();
      main.innerHTML = `<h4>⚖️ 투표 결과</h4>${L ? (L.out != null ? `<p style="font-size:16px">${M.mk(L.out)} 이(가) 나갔어요 → <b style="color:${L.team === 'm' ? '#ff8a8e' : '#9fd8ff'}">${L.team == null ? '(어느 팀이었는지는 비공개)' : L.team === 'm' ? '마피아 팀이었어요! 🎯' : '시민 팀이었어요… 😢'}</b></p>` : '<p style="font-size:16px">동점이거나 표가 없어서 아무도 나가지 않았어요</p>') + `<p>${(L.tally || []).slice(0, 6).map(v => `${v.m === -1 ? '🙅 기권' : M.mk(v.m)} ${v.w}표`).join(' · ')}</p>` : '<p>집계 중…</p>'}<p>${mf.ca == null ? `🧑‍🤝‍🧑 살아있는 사람 <b style="color:#5fe0ff">${mf.alive}명</b>` : `🧑‍🤝‍🧑 살아있는 시민 팀 <b style="color:#5fe0ff">${mf.ca}명</b> · 마피아 팀 <b style="color:#ff8a8e">${mf.ma}명</b>`}</p>`; return; } };
  c.every(() => { loadMe(false); const P = M.ph((c.now() - c.t0) / 1000), mf = pub(), lg = mf && mf.log ? mf.log.length : 0, k = [P.ph, P.d, ME ? 1 : 0, lg, mf && mf.win, JSON.stringify(pick), mf && mf.ca, mf && mf.ma].join('|');
    if (P.ph === 'night' || P.ph === 'morning') loadMe(false);
    if (k !== key) { const ph0 = key.split('|')[0]; key = k; draw(P, mf); if (ph0 && ph0 !== P.ph) { TB.tone(P.ph === 'night' ? 220 : 660, .15); TB.vib && TB.vib(30); if (P.ph === 'morning') loadMe(true); } }
    else { const x = c.$('#mfph small'); if (x && !(mf && mf.win) && P.ph !== 'end' && P.ph !== 'pre') x.textContent = `${P.d + 1}일째 · ${Math.ceil(P.left)}초`; } }, 250);
  c.score(0, '마피아'); c.time(c.D || 440, () => {});
} });
/* ⚡ 회로 구조대 (12/11, 함성 대결 대신): 정전된 오락실의 전기를 되살리는 경로 연결 퍼즐.
   타일을 누를 때마다 시계 방향 90도 회전 → 왼쪽 배터리에서 오른쪽 전구까지 전선이 이어지면 성공.
   퍼즐은 판 시드로 만들어 모두 같은 판을 풀어요. 정답 경로를 먼저 만들고 타일을 돌려 섞기 때문에 항상 풀 수 있어요.
   점수: 완성한 판마다 100점(대부분) + 빠르기 보너스 최대 20 + 회전 효율 보너스 최대 10. 연습판은 점수 없음. 마이크·카메라·센서 안 씀 */
TB.CIRC = {
  rot: m => ((m << 1) | (m >> 3)) & 15, // 열린 방향 비트: 위1 오른쪽2 아래4 왼쪽8 → 시계 방향 90도
  D: [[-1, 0, 1, 4], [0, 1, 2, 8], [1, 0, 4, 1], [0, -1, 8, 2]], // [dr, dc, 내 방향, 상대 방향]
  // 판 만들기: n×n, 목표 전구 수 lamps. 돌려주는 값 { n, er, ex:[행], sol:[열린방향], cur:[현재], path:Set }
  make(seed, n, lamps) {
    for (let at = 0; at < 60; at++) { const R = TB.rng((seed * 7919 + at * 104729 + n * 31 + lamps) >>> 0), ri = k => Math.floor(R() * k);
      const sh = a => { for (let i = a.length - 1; i > 0; i--) { const j = ri(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }; // 기기마다 같은 판이 나오게 (sort 무작위 안 씀)
      const sol = Array(n * n).fill(0), on = new Set(), er = ri(n), ex = [];
      const walk = (sr, sc, avoid, goalCol) => { // 깊이 우선으로 마지막 열까지 가는 길 (무작위 순서, 지나온 칸·피할 칸 제외)
        const seen = new Set(avoid), st = [[sr, sc]], par = {}; seen.add(sr * n + sc);
        const dfs = (r, c2, depth) => { if (c2 === goalCol && depth > 0) return [[r, c2]]; const ds = sh([0, 1, 2, 3]); if (R() < .6) { ds.splice(ds.indexOf(1), 1); ds.unshift(1); }
          for (const d of ds) { const [dr, dc] = TB.CIRC.D[d], nr = r + dr, nc = c2 + dc; if (nr < 0 || nc < 0 || nr >= n || nc >= n || seen.has(nr * n + nc)) continue; seen.add(nr * n + nc); const p = dfs(nr, nc, depth + 1); if (p) return [[r, c2], ...p]; } return null; };
        return dfs(sr, sc, 0); };
      const link = (a, b) => { for (const [dr, dc, m, o] of TB.CIRC.D) if (a[0] + dr === b[0] && a[1] + dc === b[1]) { sol[a[0] * n + a[1]] |= m; sol[b[0] * n + b[1]] |= o; } };
      const p1 = n === 1 ? [[er, 0]] : walk(er, 0, [], n - 1); if (!p1) continue;
      p1.forEach(q => on.add(q[0] * n + q[1])); for (let i = 1; i < p1.length; i++) link(p1[i - 1], p1[i]);
      sol[er * n] |= 8; const e1 = p1[p1.length - 1][0]; sol[e1 * n + n - 1] |= 2; ex.push(e1);
      if (lamps > 1) { let ok = 0; // 두 번째 전구: 첫 길의 한 칸에서 갈라져 다른 행의 오른쪽 끝으로
        for (const b of sh(p1.slice(0, -1))) { for (const [dr, dc] of TB.CIRC.D) { const s0 = [b[0] + dr, b[1] + dc]; if (s0[0] < 0 || s0[1] < 0 || s0[0] >= n || s0[1] >= n || on.has(s0[0] * n + s0[1])) continue;
            const p2 = s0[1] === n - 1 && !ex.includes(s0[0]) ? [s0] : walk(s0[0], s0[1], [...on], n - 1); if (!p2) continue; const e2 = p2[p2.length - 1][0]; if (ex.includes(e2) || p2[p2.length - 1][1] !== n - 1) continue;
            if ((sol[b[0] * n + b[1]] | 0) && [1, 2, 4, 8].filter(m => sol[b[0] * n + b[1]] & m).length >= 3) continue;
            link(b, s0); for (let i = 1; i < p2.length; i++) link(p2[i - 1], p2[i]); p2.forEach(q => on.add(q[0] * n + q[1])); sol[e2 * n + n - 1] |= 2; ex.push(e2); ok = 1; break; } if (ok) break; }
        if (!ok) continue; }
      for (let i = 0; i < n * n; i++) if (!on.has(i)) sol[i] = [5, 3, 3, 1, 7][ri(5)]; // 길이 아닌 칸: 곧은 선·꺾인 선·막힌 끝·T자 (헷갈리게 하는 타일)
      const cur = sol.map(m => { let v = m; for (let k = ri(4); k > 0; k--) v = TB.CIRC.rot(v); return v; });
      const B = { n, er, ex, sol, cur, on };
      if (TB.CIRC.lit(B).every(Boolean)) { const i = [...on][0]; B.cur[i] = TB.CIRC.rot(B.cur[i]); if (TB.CIRC.lit(B).every(Boolean)) continue; }
      B.opt = [...on].reduce((a, i) => { let v = B.cur[i], k = 0; while (v !== sol[i] && k < 4) { v = TB.CIRC.rot(v); k++; } return a + (k === 4 ? 0 : k); }, 0); // 정답 모양까지 최소 회전 수(길 칸만)
      return B; }
    return null; },
  // 전기가 흐르는 칸 (배터리 = 왼쪽, er 행) → Set
  flow(B) { const { n, cur, er } = B, got = new Set(); if (!(cur[er * n] & 8)) return got; const q = [er * n]; got.add(er * n);
    while (q.length) { const i = q.shift(), r = Math.floor(i / n), c2 = i % n; for (const [dr, dc, m, o] of TB.CIRC.D) { const nr = r + dr, nc = c2 + dc; if (nr < 0 || nc < 0 || nr >= n || nc >= n) continue; const j = nr * n + nc; if (got.has(j) || !(cur[i] & m) || !(cur[j] & o)) continue; got.add(j); q.push(j); } }
    return got; },
  lit(B) { const f = TB.CIRC.flow(B); return B.ex.map(r => f.has(r * B.n + B.n - 1) && !!(B.cur[r * B.n + B.n - 1] & 2)); }
};
TB.G.push({ id: 'circuit', n: '회로 구조대', u: '점', cat: '두뇌', icon: 'bolt', kind: 'brain', est: 3, dur: 70, d: '정전된 오락실의 전기를 되살려요! 회로판의 **타일을 누르면 90도씩 돌아가요**. 왼쪽 **🔋 배터리**에서 오른쪽 **💡 전구**까지 **전선이 끊김 없이 이어지면** 불이 켜지고 다음 판으로! 처음 한 판은 **연습판**(점수 없음). 판이 갈수록 커지고 **전구가 2개**인 판도 나와요. **완성한 판 수**가 점수의 대부분이고, 빨리·적게 돌리면 작은 보너스. 조용히 할 수 있어요 (마이크·카메라 안 씀)', run(c) {
  const lv = c.lv || 2, PLAN = [[3, 1], ...[[[3, 1], [3, 1], [4, 1], [4, 1], [4, 2], [4, 2]], [[3, 1], [4, 1], [4, 1], [4, 2], [4, 2], [4, 2]], [[4, 1], [4, 1], [4, 2], [4, 2], [4, 2], [4, 2]]][lv - 1]], seed = Math.abs(c.seedRaw || 1);
  let bi = 0, B = null, s = 0, solved = 0, rots = 0, rotsB = 0, lock = 1, bT0 = 0, mainT0 = 0, totT = 0; const PRACT = 15;
  TB.shell(c, `타일을 눌러 <b style="color:#ffd23f">90도 회전</b> · 🔋에서 💡까지 <b style="color:#ffd23f">전선을 이어요</b> · 첫 판은 연습`,
    `<style>
      .cz-top{display:flex;justify-content:space-between;align-items:center;width:min(100%,58vh);font:800 14px 'Gothic A1';color:#a59fba}
      .cz-top b{font:400 20px 'Black Han Sans';color:#ffd23f}
      .cz-wrap{position:relative;width:min(100%,58vh);display:grid;grid-template-columns:34px 1fr 40px;align-items:stretch;gap:4px}
      .cz-side{display:grid;align-content:stretch}.cz-side i{display:grid;place-items:center;font-style:normal}
      .cz-board{display:grid;gap:5px;padding:8px;border-radius:16px;background:linear-gradient(#1c2230,#11151e);box-shadow:inset 0 0 0 2px #ffffff12,0 10px 18px #0007;aspect-ratio:1;
        background-image:radial-gradient(#ffffff0d 1px,transparent 1.5px),linear-gradient(#1c2230,#11151e);background-size:12px 12px,auto}
      .cz-board button{padding:0;min-height:0;border-radius:10px;border:0;background:linear-gradient(160deg,#2c3447,#1d2331);box-shadow:inset 0 1px 0 #ffffff1a,0 3px 0 #0007;touch-action:manipulation}
      .cz-board button:active{transform:scale(.95)}
      .cz-board button.on{background:linear-gradient(160deg,#3a3a22,#252514)}
      .cz-board svg{width:100%;height:100%;display:block}
      .cz-done{position:absolute;inset:0;display:grid;place-items:center;font:400 clamp(26px,8vw,40px) 'Black Han Sans';color:#ffd23f;text-shadow:0 0 16px #ffd23f88,0 3px 0 #0008;background:#0b0e16aa;border-radius:16px;pointer-events:none;opacity:0;transition:opacity .2s}
      .cz-done.show{opacity:1}
      @keyframes czflow{to{stroke-dashoffset:-24}}
      @media (prefers-reduced-motion:reduce){.cz-board .pw{animation:none!important}}
    </style>
    <div class="cz-top"><span id="czn">연습판</span><b id="czs">0판 완성</b></div>
    <div class="cz-wrap"><div class="cz-side" id="czl"></div><div style="position:relative"><div class="cz-board" id="czb"></div><div class="cz-done" id="czd">⚡ 전기 복구!</div></div><div class="cz-side" id="czr"></div></div>`);
  const bd = c.$('#czb');
  const tileSvg = (m, pw) => { const col = pw ? '#ffd23f' : '#7d8699', seg = [[1, '50,50 50,0'], [2, '50,50 100,50'], [4, '50,50 50,100'], [8, '50,50 0,50']].filter(([b]) => m & b);
    const ends = [1, 2, 4, 8].filter(b => m & b).length === 1;
    return `<svg viewBox="0 0 100 100" aria-hidden="true">${seg.map(([, p]) => `<polyline points="${p}" stroke="#0008" stroke-width="20" stroke-linecap="round" fill="none"/>`).join('')}
      ${seg.map(([, p]) => `<polyline class="${pw ? 'pw' : ''}" points="${p}" stroke="${col}" stroke-width="12" stroke-linecap="round" fill="none" ${pw ? 'style="filter:drop-shadow(0 0 4px #ffd23f)"' : 'stroke-dasharray="10 7"'}/>`).join('')}
      ${pw ? seg.map(([, p]) => `<polyline class="pw" points="${p}" stroke="#fff8c9" stroke-width="4" stroke-dasharray="4 8" fill="none" style="animation:czflow .6s linear infinite"/>`).join('') : ''}
      <circle cx="50" cy="50" r="${ends ? 13 : 9}" fill="${pw ? '#ffd23f' : '#5b6376'}" stroke="#0008" stroke-width="3"/>${ends ? `<path d="M44 44l12 12M56 44l-12 12" stroke="${pw ? '#3a2a00' : '#1d2331'}" stroke-width="3"/>` : ''}</svg>`; };
  const draw = (spin) => { const f = TB.CIRC.flow(B), L = TB.CIRC.lit(B), n = B.n;
    bd.style.gridTemplateColumns = `repeat(${n},1fr)`; bd.style.gridTemplateRows = `repeat(${n},1fr)`;
    if (bd.children.length !== n * n) bd.innerHTML = Array(n * n).fill(0).map((_, i) => `<button data-i="${i}" aria-label="타일 ${Math.floor(i / n) + 1}행 ${i % n + 1}열"></button>`).join('');
    [...bd.children].forEach((b, i) => { b.innerHTML = tileSvg(B.cur[i], f.has(i)); b.classList.toggle('on', f.has(i)); if (spin === i && !TB.calm) b.firstChild.animate([{ transform: 'rotate(-90deg)' }, { transform: 'rotate(0)' }], 120); });
    const row = (k, html) => `<i style="grid-row:${k + 1}">${html}</i>`, rows = `grid-template-rows:repeat(${n},1fr);padding:8px 0`;
    c.$('#czl').style.cssText = rows; c.$('#czr').style.cssText = rows;
    c.$('#czl').innerHTML = row(B.er, `<svg viewBox="0 0 34 40" width="30" height="36" aria-label="배터리"><rect x="3" y="6" width="22" height="30" rx="4" fill="#2fd18b" stroke="#0a3" stroke-width="2"/><rect x="9" y="2" width="10" height="5" rx="1.5" fill="#bfc6d4"/><path d="M14 12l-4 10h5l-2 9 7-12h-5l3-7z" fill="#fff"/><path d="M25 21h9" stroke="${B.cur[B.er * n] & 8 ? '#ffd23f' : '#7d8699'}" stroke-width="5"/></svg>`);
    c.$('#czr').innerHTML = B.ex.map((r, k) => row(r, `<svg viewBox="0 0 40 46" width="36" height="42" aria-label="전구 ${L[k] ? '켜짐' : '꺼짐'}"><path d="M0 20h8" stroke="${L[k] ? '#ffd23f' : '#7d8699'}" stroke-width="5"/>${L[k] ? '<circle cx="24" cy="18" r="17" fill="#ffd23f33"/>' : ''}<path d="M24 4a12 12 0 0 1 7 21.5V30h-14v-4.5A12 12 0 0 1 24 4z" fill="${L[k] ? '#ffe27a' : '#3a4150'}" stroke="${L[k] ? '#c98a00' : '#59627a'}" stroke-width="2"/><rect x="17" y="31" width="14" height="6" rx="2" fill="#9aa3b5"/><text x="24" y="45" text-anchor="middle" font-size="7.5" font-weight="900" fill="${L[k] ? '#ffd23f' : '#8a93a8'}" font-family="sans-serif">${L[k] ? 'ON' : 'OFF'}</text></svg>`)).join('');
    return L.every(Boolean); };
  const next = () => { if (c.over()) return; if (bi >= PLAN.length) bi = PLAN.length - 1; const [n, lp] = PLAN[bi]; B = TB.CIRC.make(seed + bi * 1013, n, lp) || TB.CIRC.make(seed + bi * 1013 + 7, 3, 1); rotsB = 0; bT0 = performance.now(); lock = 0;
    bd.innerHTML = ''; draw(); c.$('#czn').textContent = bi === 0 ? '🧪 연습판 (점수 없음)' : `${bi}번째 회로 · ${n}×${n}${lp > 1 ? ' · 전구 2개' : ''}`;
    if (bi === 0) { c.fb('타일을 눌러 돌려 보세요! 노란 전선이 전구까지 가면 성공', ''); c.after(() => { if (bi === 0 && !lock && !c.over()) { lock = 1; c.fb('연습 끝! 이제 진짜 회로예요', 'gold'); bi = 1; mainT0 = performance.now(); c.after(next, 700); } }, PRACT * 1000); }
    else c.fb(lp > 1 ? '💡 전구 2개를 모두 켜야 해요 (T자 타일로 갈라져요)' : '🔋 → 💡 전선을 이어요', ''); };
  bd.onpointerdown = e => { const b = e.target.closest('button'); if (!b || lock || c.paused()) return; const i = +b.dataset.i; B.cur[i] = TB.CIRC.rot(B.cur[i]); rotsB++; if (bi > 0) rots++; TB.tone(520 + (B.cur[i] % 7) * 40, .03);
    if (draw(i)) { lock = 1; const dt = (performance.now() - bT0) / 1000; c.$('#czd').classList.add('show'); TB.tone(784, .1); TB.tone(1046, .14, .1); TB.vib && TB.vib(40);
      if (bi > 0) { solved++; totT += dt; const tb = Math.max(0, Math.round(20 - dt * 1.2)), eb = Math.round(10 * Math.min(1, B.opt / Math.max(B.opt, rotsB))); s += 100 + tb + eb; c.score(s, `${solved}판`); c.$('#czs').textContent = `${solved}판 완성`; c.fb(`⚡ 복구 완료! +${100 + tb + eb} (빠르기 +${tb} · 회전 +${eb})`, 'gold'); }
      else { mainT0 = performance.now(); c.fb('🎉 연습 성공! 이제 진짜 회로예요', 'gold'); }
      c.after(() => { c.$('#czd').classList.remove('show'); bi++; next(); }, 900); } };
  next(); c.time(c.D || 70, () => c.done(s, `${solved}판 완성` + (solved ? ` · 평균 ${(totT / solved).toFixed(1)}초 · 회전 ${rots}번` : '')));
} });
/* 🗃️ 그만 쓰는 게임 (12/11): 함성 대결은 교실 소음·마이크 권한 문제로 '회로 구조대'로 바꿨어요. 예전 기록의 이름 표시용으로만 남기고, 목록·자동 진행에는 안 나와요(마이크 코드 없음) */
TB.OLD = [{ id: 'cheer', n: '함성 대결 (이전 게임)', cat: '센서', icon: 'mic', kind: 'all', est: 3, dur: 10, old: 1, d: '이제 쓰지 않는 게임이에요. 대신 회로 구조대를 해 보세요.', run(c) { c.done(0, '이전 게임'); } }];
TB.byId = id => TB.G.find(g => g.id === id) || TB.OLD.find(g => g.id === id);
/* 우리반 달리기: 시드로 똑같은 코스를 만들고, 서버 시계로 위치를 계산해서 전광판과 폰이 똑같이 움직여요 */
TB.RUNK = { AIR: .62, AIR2: .55, ROLL: .6, REC: .1, STUN: 1.1, V0: 5, DV: .25, VMAX: 7.5, WALK: 1.7, WADE: 1.1, SWIM: 3.4, BOOST: 9, SLOW: 1.2, UP: 6, DOWN: 9, ST_RUN: 14, ST_SWIM: 17, ST_REG: 18, ST_WAKE: 30 };
TB.runSpeed = cb => Math.min(TB.RUNK.VMAX, TB.RUNK.V0 + TB.RUNK.DV * Math.min(cb, 10));
/* 장애물마다 필요한 동작: jump 점프, jump2 2단 점프, roll 구르기(물에서는 잠수) */
TB.RUNREQ = { desk: 'jump', books: 'jump', hurdle: 'jump', vault: 'jump2', rock: 'jump', bar: 'roll', tube: 'roll', wave: 'jump', cake: 'jump', donut: 'roll' };
/* 아이템: ? 상자를 먹으면 바로 효과가 나와요. 모두 좋은 효과만 있어요 */
TB.RUNITEM = [['boost', '🚀', '부스터', '2.5초 동안 엄청 빨라져요'], ['shield', '🛡', '보호막', '8초 안에 한 번 부딪혀도 괜찮아요'], ['magnet', '🧲', '자석', '8초 동안 높이가 달라도 ? 상자를 끌어와요'], ['dash', '💨', '대시', '앞으로 슝 날아가요 (장애물 무시)'], ['stam', '🧃', '음료수', '체력이 가득 차요']];
TB.RUNEFF = { boost: 2.5, shield: 8, magnet: 8 };
TB.RUNZ = [
  { a: 0, n: '교실', ic: '🏫', f1: '#e9c79b', f2: '#dcb585', sky: ['#f6e7cf', '#ead2ae'], ob: ['desk', 'books'], tip: '책상·책 더미는 ⬆ 점프! 조이스틱으로 ? 상자를 주워요' },
  { a: 56, n: '무지개 운동장', ic: '🌈', f1: '#7fd36b', f2: '#6cc35a', sky: ['#bfe8ff', '#8fd3ff'], ob: ['hurdle', 'vault', 'hurdle'], tip: '높은 뜀틀은 점프를 두 번! (2단 점프)' },
  { a: 112, n: '보라 길', ic: '💜', f1: '#8a63e0', f2: '#7a52d2', sky: ['#2b2257', '#4a3894'], ob: ['bar', 'rock', 'bar'], tip: '낮은 막대는 🔄 구르기로 통과!' },
  { a: 168, n: '수영장', ic: '🏊', f1: '#3fd0ea', f2: '#2fc0dc', sky: ['#d9f6ff', '#a9e8f7'], ob: ['tube', 'wave'], water: 1, tip: '꾹 눌러 헤엄! 튜브는 🤿 잠수, 파도는 점프!' },
  { a: 224, n: '디저트 급식실', ic: '🍰', f1: '#ffc6da', f2: '#ffb3cd', sky: ['#fff0f5', '#ffd9e6'], ob: ['cake', 'donut', 'cake'], meteor: 1, tip: '하늘에서 컵케이크가 떨어져요! 그림자를 피하세요' }
];
TB.runZone = d => { let z = TB.RUNZ[0]; for (const q of TB.RUNZ) if (d >= q.a) z = q; return z; };
/* 꼬불꼬불 길: d(m) 지점의 길 가운데 높이 (-1 위 ~ 1 아래). 시드가 같으면 모두 같은 길 */
TB.runC = (RC, d) => { const ph = RC.ph || 0, k = Math.min(1, Math.max(0, (d - 4) / 14)); return k * Math.max(-.6, Math.min(.6, .46 * Math.sin(d * 2 * Math.PI / 46 + ph) + .16 * Math.sin(d * 2 * Math.PI / 19 + ph * 2))); };
TB.runCourse = seed => {
  const R = TB.rng((seed >>> 0) ^ 0x51ed27), obs = [], items = [], met = [], FIN = 280;
  let x = 14; while (x < FIN - 8) { const z = TB.runZone(x), late = x / FIN; obs.push({ x: Math.round(x * 10) / 10, type: z.ob[Math.floor(R() * z.ob.length)] }); x += (late < .2 ? 12 : late < .6 ? 10 : 8.5) + R() * 5; }
  for (let y = 22; y < FIN - 10; y += 16 + R() * 8) { if (!obs.some(o => Math.abs(o.x - y) < 2.5)) items.push({ x: Math.round(y * 10) / 10 }); }
  for (let y = 228; y < FIN - 3; y += 6 + R() * 3) met.push({ x: Math.round(y * 10) / 10, o: R() * 3, p: 2.4 + R() * .9 });
  /* 장애물 열: 같은 지점에 위·가운데·아래 3개가 세로로 서 있어서 위아래로 움직여도 피할 수 없어요.
     열마다 필요한 동작(점프·2단 점프·구르기/잠수)은 하나이고, 모양은 같은 동작의 장애물끼리 섞어요 */
  const L = TB.rng((seed >>> 0) ^ 0x2a7e11);
  obs.forEach(o => { const z = TB.runZone(o.x), rq = TB.RUNREQ[o.type], same = [...new Set(z.ob)].filter(t => TB.RUNREQ[t] === rq); o.col = [0, 1, 2].map(() => same[Math.floor(L() * same.length)]); });
  const pick = () => { const r = L(); return r < .25 ? 'boost' : r < .45 ? 'shield' : r < .6 ? 'magnet' : r < .8 ? 'dash' : 'stam'; };
  const RC = { fin: FIN, obs, items, met, ph: L() * 6.28, hw: .34, seed };
  items.forEach(it => { it.y = [-.6, 0, .6][Math.floor(L() * 3)]; it.k = pick(); }); // 상자는 길 안에서 왼쪽·가운데·오른쪽 (조이스틱으로 살짝 맞춰요)
  return RC;
};
TB.runMet = (m, t) => { if (t < 2) return { tau: 9, hit: 0 }; const k = Math.ceil((t - m.o) / m.p), T = m.o + k * m.p; const since = t - (T - m.p); return { tau: T - t, since }; }; // tau: 떨어지기까지 남은 초, since: 직전 충돌 후 지난 초
/* 가속까지 계산한 위치 (폰이 보낸 상태 + 서버 시계) */
TB.runInt = (d, v, vt, a, dt) => { if (dt <= 0) return d; if (!a || v === vt) return d + v * dt; const tA = Math.abs(vt - v) / a, sg = vt > v ? 1 : -1; if (dt <= tA) return d + v * dt + .5 * sg * a * dt * dt; return d + v * tA + .5 * sg * a * tA * tA + vt * (dt - tA); };
TB.runPos = (f, now) => { if (!f) return { d: 0 }; const go = Math.max(f.at, f.su || 0), dt = (now - go) / 1000;
  const air = f.au && now < f.au ? Math.sin(Math.PI * (1 - (f.au - now) / (f.ad || 650))) * (f.ah || 1) : 0;
  const y = f.y || 0;
  return { run: !!f.r, sw: !!f.sw, ex: !!f.ex, d: now > go ? TB.runInt(f.d, f.v, f.vt == null ? f.v : f.vt, f.a || 0, dt) : f.d, air: Math.max(0, air), roll: f.ru && now < f.ru, fly: f.fu && now < f.fu, stun: f.su && now < f.su, cb: f.cb || 0, it: f.iu && now < f.iu ? f.it : '', y, ef: f.eu && now < f.eu ? f.ef : '', hold: f.ho || '' }; };
/* 우리반 달리기 캐릭터(둥근 몸·얼굴·다리) — 달리기와 딱총 서바이벌이 함께 써요. +x 쪽을 봐요.
   p: color, me/hi(흰 테두리), air, stun, sw / ph: 달리기 박자 / o.arm: 팔이 가리킬 각도(딱총), o.still: 멈춤 */
TB.chibi = (x, sz, p, ph, o) => { o = o || {}; const RR = (a, b, w, h, r) => { x.beginPath(); if (x.roundRect) x.roundRect(a, b, w, h, r); else x.rect(a, b, w, h); };
    x.strokeStyle = '#2a1f3d'; x.lineWidth = Math.max(2, sz * .16); x.lineCap = 'round';
    const lg = p.air ? .4 : o.still ? 0 : Math.sin(ph * 1.6); x.beginPath(); x.moveTo(-sz * .2, -sz * .15); x.lineTo(-sz * .2 + lg * sz * .3, sz * .05); x.moveTo(sz * .2, -sz * .15); x.lineTo(sz * .2 - lg * sz * .3, sz * .05); x.stroke();
    const g = x.createLinearGradient(-sz * .5, -sz * 1.4, sz * .5, 0); g.addColorStop(0, '#ffffff99'); g.addColorStop(.25, p.color); g.addColorStop(1, p.color);
    x.fillStyle = g; RR(-sz * .55, -sz * 1.45, sz * 1.1, sz * 1.32, sz * .55); x.fill(); x.strokeStyle = p.me || p.hi ? '#fff' : '#2a1f3d'; x.lineWidth = p.me || p.hi ? 3 : Math.max(1.2, sz * .08); x.stroke();
    x.fillStyle = '#fff'; x.beginPath(); x.ellipse(sz * .02, -sz * .95, sz * .17, sz * .2, 0, 0, 7); x.ellipse(sz * .34, -sz * .95, sz * .17, sz * .2, 0, 0, 7); x.fill();
    x.fillStyle = '#1a1530'; if (p.stun) { x.font = `${sz * .3}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('×', sz * .02, -sz * .95); x.fillText('×', sz * .34, -sz * .95); } else { x.beginPath(); x.arc(sz * .07, -sz * .93, sz * .09, 0, 7); x.arc(sz * .39, -sz * .93, sz * .09, 0, 7); x.fill(); }
    x.fillStyle = '#ff8fa3aa'; x.beginPath(); x.arc(-sz * .22, -sz * .68, sz * .1, 0, 7); x.fill();
    if (p.sw && !p.air) { x.fillStyle = '#3fd0eacc'; x.fillRect(-sz * .7, -sz * .45, sz * 1.4, sz * .5); }
  if (o.arm != null) { const a = o.arm, sx = sz * .28, sy = -sz * .42, ex = sx + Math.cos(a) * sz * .5, ey = sy + Math.sin(a) * sz * .5; // 팔(몸 앞쪽 아래에서)과 딱총
    x.strokeStyle = '#2a1f3d'; x.lineWidth = Math.max(2, sz * .15); x.beginPath(); x.moveTo(sx, sy); x.lineTo(ex, ey); x.stroke();
    x.save(); x.translate(ex, ey); x.rotate(a); x.fillStyle = '#e8edf5'; RR(-sz * .05, -sz * .1, sz * .5, sz * .2, sz * .06); x.fill(); x.strokeStyle = '#2a1f3d'; x.lineWidth = Math.max(1, sz * .05); x.stroke(); x.fillStyle = '#ffd23f'; x.fillRect(sz * .4, -sz * .06, sz * .1, sz * .12); x.restore();
    if (!o.still) { const sw = Math.sin(ph * 1.6) * .5; x.strokeStyle = '#2a1f3d'; x.lineWidth = Math.max(2, sz * .14); x.beginPath(); x.moveTo(-sz * .25, -sz * .6); x.lineTo(-sz * .25 + Math.sin(sw) * sz * .35, -sz * .6 + Math.cos(sw) * sz * .3); x.stroke(); } }
};
/* 🌸 무궁화용: 술래 쪽(화면 위)을 바라보며 달리는 뒷모습. 탈락하면 깜짝 놀라 앞으로 돌아봐요(× 눈) */
TB.chibiBack = (x, sz, p, ph, o) => { o = o || {}; const RR = (a, b, w, h, r) => { x.beginPath(); if (x.roundRect) x.roundRect(a, b, w, h, r); else x.rect(a, b, w, h); };
  const run = !o.still && !p.stun, s1 = run ? Math.sin(ph * 1.6) : 0, bob = run ? Math.abs(s1) * sz * .08 : 0;
  x.fillStyle = '#0004'; x.beginPath(); x.ellipse(0, sz * .06, sz * .55, sz * .14, 0, 0, 7); x.fill();
  x.save(); x.translate(0, -bob);
  // 다리: 번갈아 들어 올려요 (뒤에서 보면 발바닥이 보였다 사라졌다)
  x.strokeStyle = '#2a1f3d'; x.lineCap = 'round'; x.lineWidth = Math.max(2, sz * .17);
  const lA = run ? Math.max(0, s1) * sz * .22 : 0, lB = run ? Math.max(0, -s1) * sz * .22 : 0;
  x.beginPath(); x.moveTo(-sz * .2, -sz * .2); x.lineTo(-sz * .2, sz * .04 - lA); x.moveTo(sz * .2, -sz * .2); x.lineTo(sz * .2, sz * .04 - lB); x.stroke();
  x.fillStyle = '#f4f1ea'; x.beginPath(); x.ellipse(-sz * .2, sz * .05 - lA, sz * .13, sz * .07, 0, 0, 7); x.ellipse(sz * .2, sz * .05 - lB, sz * .13, sz * .07, 0, 0, 7); x.fill();
  // 팔: 몸 양옆에서 앞뒤로 흔들어요
  const aA = run ? s1 * sz * .25 : 0; x.lineWidth = Math.max(2, sz * .14);
  x.beginPath(); x.moveTo(-sz * .5, -sz * .7); x.lineTo(-sz * .72, -sz * .42 + aA); x.moveTo(sz * .5, -sz * .7); x.lineTo(sz * .72, -sz * .42 - aA); x.stroke();
  // 몸 (뒷모습: 얼굴 대신 등과 뒤통수)
  const g = x.createLinearGradient(0, -sz * 1.45, 0, 0); g.addColorStop(0, p.color); g.addColorStop(1, p.color);
  x.fillStyle = g; RR(-sz * .55, -sz * 1.45, sz * 1.1, sz * 1.32, sz * .55); x.fill(); x.strokeStyle = p.me || p.hi ? '#fff' : '#2a1f3d'; x.lineWidth = p.me || p.hi ? 3 : Math.max(1.2, sz * .08); x.stroke();
  if (p.stun) { // 탈락: 돌아본 얼굴
    x.fillStyle = '#fff'; x.beginPath(); x.ellipse(-sz * .17, -sz * .95, sz * .17, sz * .2, 0, 0, 7); x.ellipse(sz * .17, -sz * .95, sz * .17, sz * .2, 0, 0, 7); x.fill();
    x.fillStyle = '#1a1530'; x.font = `800 ${sz * .32}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('×', -sz * .17, -sz * .95); x.fillText('×', sz * .17, -sz * .95);
    x.beginPath(); x.ellipse(0, -sz * .58, sz * .1, sz * .08, 0, 0, 7); x.fill(); }
  else { // 뒤통수 머리카락 + 등 줄무늬(번호표 느낌)
    x.fillStyle = '#2a1f3d'; x.beginPath(); x.ellipse(0, -sz * 1.2, sz * .44, sz * .25, 0, Math.PI, 0); x.lineTo(sz * .44, -sz * 1.05); x.quadraticCurveTo(0, -sz * .92, -sz * .44, -sz * 1.05); x.closePath(); x.fill();
    x.fillStyle = '#ffffffd9'; RR(-sz * .26, -sz * .72, sz * .52, sz * .34, sz * .08); x.fill(); x.fillStyle = p.color; x.fillRect(-sz * .16, -sz * .6, sz * .32, sz * .1); }
  x.restore(); };
TB.runDraw = (cv, RC, P, t, cam) => {
  const dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return; if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = W * dpr; cv.height = H * dpr; } const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
  const FIN = RC.fin, act = P.length ? P : [{ d: 0 }], lead = Math.max(...act.map(p => p.d)), tail = Math.min(...act.map(p => p.d));
  let L0;
  if (cam.pack) { // 전광판: 주자가 가장 많이 모인 무리를 크게 (폭 cam.pack m)
    cam.span = cam.pack; const ds = act.map(p => p.d).sort((a, b) => a - b); let bi = 0, bc = 0; for (let i = 0, j = 0; i < ds.length; i++) { while (ds[i] - ds[j] > cam.pack - 8) j++; if (i - j + 1 >= bc) { bc = i - j + 1; bi = i; } }
    L0 = Math.max(-3, Math.min(FIN + 8 - cam.span, ds[bi] + 5 - cam.span));
    // 누가 결승선에 들어가면: 아직 달리는 사람 중 1등을 따라가요 (1등이 화면 오른쪽 70% 자리)
    const un = act.filter(p => !p.done); if (un.length && un.length < act.length) { const ld = Math.max(...un.map(p => p.d)); L0 = Math.max(-3, Math.min(FIN + 8 - cam.span, ld - cam.span * .7)); }
    cam.l = cam.l == null ? L0 : cam.l + (L0 - cam.l) * .06;
  } else if (cam.follow) { // 학생 폰: 내 캐릭터를 따라가요 (앞쪽이 더 보이게)
    const me = P.find(p => p.me) || act[0]; cam.span = cam.min || 14; L0 = Math.max(-3, Math.min(FIN + 8 - cam.span, me.d + cam.span * .62 - cam.span)); cam.l = cam.l == null ? L0 : cam.l + (L0 - cam.l) * .25;
  } else { const want = Math.max(cam.min || 26, Math.min(cam.max || 60, lead - tail + 16)); cam.span = cam.span ? cam.span + (want - cam.span) * .04 : want;
    L0 = Math.max(-4, Math.min(FIN + 10 - cam.span, lead + 9 - cam.span)); cam.l = cam.l == null ? L0 : cam.l + (L0 - cam.l) * .1; }
  const ppm = W / cam.span, X = m => (m - cam.l) * ppm, top = Math.round(H * .24), bot = H - 6, bh = bot - top, n = 1, lh = bh; // 모두 같은 길 하나
  const zAt = m => TB.runZone(m), RR = (a, b, w, h, r) => { x.beginPath(); if (x.roundRect) x.roundRect(a, b, w, h, r); else x.rect(a, b, w, h); };
  // 배경(하늘·벽) 구역별
  TB.RUNZ.forEach((z, i) => { const a = X(i ? z.a : -30), b = X(i + 1 < TB.RUNZ.length ? TB.RUNZ[i + 1].a : FIN + 40); if (b < 0 || a > W) return;
    const g = x.createLinearGradient(0, 0, 0, top); g.addColorStop(0, z.sky[0]); g.addColorStop(1, z.sky[1]); x.fillStyle = g; x.fillRect(a, 0, b - a + 1, top);
    x.save(); x.beginPath(); x.rect(a, 0, b - a, top); x.clip();
    for (let m = Math.ceil(Math.max(z.a, cam.l - 10) / 12) * 12 + 3; X(m) < Math.min(b, W) + 60; m += 12) { const px = X(m), s = top / 100;
      if (z.n === '교실') { x.fillStyle = '#2f5d46'; x.fillRect(px - 30 * s, top * .2, 60 * s, 34 * s); x.strokeStyle = '#a77b4f'; x.lineWidth = 4 * s; x.strokeRect(px - 30 * s, top * .2, 60 * s, 34 * s); x.fillStyle = '#ffffffcc'; x.font = `700 ${9 * s}px sans-serif`; x.textAlign = 'center'; x.fillText('달려라!', px, top * .2 + 20 * s); x.fillStyle = '#9fd3ff'; x.fillRect(px + 40 * s, top * .22, 22 * s, 28 * s); x.strokeStyle = '#fff'; x.lineWidth = 2; x.strokeRect(px + 40 * s, top * .22, 22 * s, 28 * s); }
      else if (z.n === '무지개 운동장') { ['#ff5a5f', '#ffb020', '#ffd23f', '#2fd18b', '#3d8bff', '#9b5cff'].forEach((cc, k) => { x.strokeStyle = cc; x.lineWidth = 5 * s; x.beginPath(); x.arc(px, top + 6, (60 - k * 6) * s, Math.PI, 0); x.stroke(); }); x.fillStyle = '#3c9d4a'; x.beginPath(); x.arc(px + 48 * s, top - 22 * s, 16 * s, 0, 7); x.fill(); x.fillStyle = '#7a5230'; x.fillRect(px + 46 * s, top - 10 * s, 5 * s, 12 * s); }
      else if (z.n === '보라 길') { x.fillStyle = '#ffffff'; for (let k = 0; k < 5; k++) x.fillRect(px + ((k * 37) % 70) * s - 30 * s, ((k * 23) % 40) * s + 6, 2, 2); x.fillStyle = '#1b1540'; x.fillRect(px - 2 * s, top * .3, 4 * s, top * .7); const gl = x.createRadialGradient(px, top * .3, 1, px, top * .3, 26 * s); gl.addColorStop(0, '#ffe9a8'); gl.addColorStop(1, '#ffe9a800'); x.fillStyle = gl; x.beginPath(); x.arc(px, top * .3, 26 * s, 0, 7); x.fill(); }
      else if (z.n === '수영장') { x.strokeStyle = '#ffffff'; x.lineWidth = 3 * s; x.beginPath(); x.moveTo(px - 8 * s, top); x.lineTo(px - 8 * s, top * .35); x.moveTo(px + 8 * s, top); x.lineTo(px + 8 * s, top * .35); for (let k = 0; k < 4; k++) { x.moveTo(px - 8 * s, top * .45 + k * 12 * s); x.lineTo(px + 8 * s, top * .45 + k * 12 * s); } x.stroke(); x.fillStyle = '#ff5a5f'; x.beginPath(); x.arc(px + 40 * s, top * .5, 12 * s, 0, 7); x.fill(); x.fillStyle = z.sky[0]; x.beginPath(); x.arc(px + 40 * s, top * .5, 6 * s, 0, 7); x.fill(); }
      else { x.fillStyle = '#c98a5a'; RR(px - 14 * s, top * .45, 28 * s, 22 * s, 4 * s); x.fill(); x.fillStyle = '#fff'; RR(px - 16 * s, top * .4, 32 * s, 8 * s, 4 * s); x.fill(); x.fillStyle = '#ff4b6e'; x.beginPath(); x.arc(px, top * .38, 4 * s, 0, 7); x.fill(); x.strokeStyle = '#ff9ec0'; x.lineWidth = 7 * s; x.beginPath(); x.arc(px + 44 * s, top * .55, 10 * s, 0, 7); x.stroke(); }
    }
    x.restore();
    x.fillStyle = '#00000022'; x.fillRect(a, top - 4, b - a, 4); });
  // 트랙: 잔디(느린 곳) 위에 꼬불꼬불 길
  const LY = (k, y) => top + bh * (.5 + (y || 0) * .46), CY = m => LY(0, TB.runC(RC, m)), HW = (RC.hw || .34) * bh * .46;
  TB.RUNZ.forEach((z, i) => { const a = Math.max(0, X(i ? z.a : -30)), b = Math.min(W, X(i + 1 < TB.RUNZ.length ? TB.RUNZ[i + 1].a : FIN + 40)); if (b <= a) return;
    x.fillStyle = z.water ? '#2a9fc0' : z.n === '보라 길' ? '#3b2a6e' : z.n === '디저트 급식실' ? '#e9a3bd' : z.n === '교실' ? '#b8946a' : '#4f9a45'; x.fillRect(a, top, b - a + 1, bh);
    x.fillStyle = '#ffffff10'; for (let q = Math.floor((cam.l + a / ppm) / 3) * 3; X(q) < b; q += 3) x.fillRect(X(q), top, 2, bh);
    const pts = []; for (let px = a; px <= b + 6; px += 6) { const m = cam.l + px / ppm; pts.push([px, CY(m)]); }
    x.beginPath(); pts.forEach(([px, cy], q) => q ? x.lineTo(px, cy - HW) : x.moveTo(px, cy - HW)); for (let q = pts.length - 1; q >= 0; q--) x.lineTo(pts[q][0], pts[q][1] + HW); x.closePath(); x.fillStyle = z.f1; x.fill();
    x.lineWidth = Math.max(2, bh * .012); x.strokeStyle = '#ffffffcc'; x.beginPath(); pts.forEach(([px, cy], q) => q ? x.lineTo(px, cy - HW) : x.moveTo(px, cy - HW)); x.stroke(); x.beginPath(); pts.forEach(([px, cy], q) => q ? x.lineTo(px, cy + HW) : x.moveTo(px, cy + HW)); x.stroke();
    x.setLineDash([10, 10]); x.strokeStyle = '#ffffff55'; x.lineWidth = 2; x.beginPath(); pts.forEach(([px, cy], q) => q ? x.lineTo(px, cy) : x.moveTo(px, cy)); x.stroke(); x.setLineDash([]);
    if (z.water) { x.strokeStyle = '#ffffff66'; x.lineWidth = 1.5; for (let w = -1; w <= 1; w += 2) { x.beginPath(); pts.forEach(([px, cy], q) => { const y2 = cy + w * HW * .45 + Math.sin(px * .06 + t * 3 + w) * 2.5; q ? x.lineTo(px, y2) : x.moveTo(px, y2); }); x.stroke(); } } });
  for (let m = Math.ceil(cam.l / 10) * 10; X(m) < W; m += 10) { if (m <= 0 || m >= FIN) continue; x.fillStyle = '#ffffff55'; x.fillRect(X(m) - 1, top, 2, bh); x.fillStyle = '#00000066'; x.font = `800 ${Math.max(10, Math.min(14, H * .022))}px "Gothic A1",sans-serif`; x.textAlign = 'center'; x.fillText(m + 'm', X(m), top - 8); }
  if (X(0) > -10 && X(0) < W) { x.fillStyle = '#fff'; x.fillRect(X(0) - 3, top, 6, bh); }
  // 결승 아치
  if (X(FIN) < W + 40) { const fx = X(FIN), cs = Math.max(6, Math.min(16, lh / 2)); for (let k = 0; k * cs < bh; k++) for (let j = 0; j < 2; j++) { x.fillStyle = (k + j) % 2 ? '#111' : '#fff'; x.fillRect(fx + j * cs, top + k * cs, cs, Math.min(cs, bot - top - k * cs)); }
    x.fillStyle = '#ff5a5f'; x.fillRect(fx - 6, top * .15, 8, top * .85); x.fillRect(fx + cs * 2 - 2, top * .15, 8, top * .85); RR(fx - 40, top * .1, cs * 2 + 80, top * .32, 8); x.fill(); x.fillStyle = '#fff'; x.font = `400 ${Math.max(12, top * .2)}px "Black Han Sans",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🏁 결승', fx + cs, top * .26); }
  // 장애물 (레인마다)
  /* 위아래 움직임 범위는 좁게: y는 -1(위) ~ 1(아래) */
  const os = Math.max(7, Math.min(bh * .1, ppm * 1.1, 40));
  const chip = (cx, txt, bg) => { x.font = `800 ${Math.max(11, Math.min(15, H * .025))}px "Gothic A1",sans-serif`; const w2 = x.measureText(txt).width + 12, h2 = Math.max(18, H * .035); x.fillStyle = bg; RR(cx - w2 / 2, top - h2 - 6, w2, h2, h2 / 2); x.fill(); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, cx, top - h2 / 2 - 6); };
  for (const o of RC.obs) { const ox = X(o.x); if (ox < -50 || ox > W + 50) continue;
    TB.runBar(x, o.type, ox, CY(o.x), HW, Math.max(12, Math.min(ppm * .9, 40)), top, bh, t);
    const rq = TB.RUNREQ[o.type]; chip(ox, rq === 'jump2' ? '⬆⬆ 2단' : rq === 'roll' ? (o.type === 'tube' ? '🤿 잠수' : '🔄 구르기') : '⬆ 점프', rq === 'jump2' ? '#ff7a1a' : rq === 'roll' ? '#9b5cff' : '#3d8bff'); }
  for (const it of RC.items || []) { const ix = X(it.x); if (ix < -30 || ix > W + 30) continue; const bs = Math.max(10, Math.min(bh * .1, ppm * .9, 32));
    for (let k = 0; k < 1; k++) { const cy = CY(it.x) + (it.y || 0) * .6 * HW - bs * .3 + Math.sin(t * 3 + k) * bs * .12; x.fillStyle = '#ffd23f'; RR(ix - bs / 2, cy - bs / 2, bs, bs, bs * .22); x.fill(); x.strokeStyle = '#c48a00'; x.lineWidth = 2; x.stroke(); x.fillStyle = '#7a4b00'; x.font = `400 ${bs * .72}px "Black Han Sans",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', ix, cy + 1); } }
  for (const m of RC.met || []) { const mx = X(m.x); if (mx < -60 || mx > W + 60) continue; const st = TB.runMet(m, t), rw = ppm * 1.3;
    if (st.tau < 1.3) { const k = 1 - st.tau / 1.3; for (let q = 0; q < 1; q++) { const y0 = top, y1 = bot; x.fillStyle = `rgba(255,40,60,${.15 + k * .35})`; RR(mx - rw, y0, rw * 2, y1 - y0, 8); x.fill(); x.strokeStyle = '#ff2d55'; x.lineWidth = 2; x.setLineDash([6, 5]); x.strokeRect(mx - rw, y0, rw * 2, y1 - y0); x.setLineDash([]); }
      const my = -40 + (LY(0, 0) + 40) * k * k, ms = Math.max(14, Math.min(46, ppm * 1.4)); x.font = `${ms}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🧁', mx, my); x.fillStyle = '#ff9f1a99'; for (let q = 1; q < 4; q++) { x.beginPath(); x.arc(mx, my - q * ms * .5, ms * (.3 - q * .06), 0, 7); x.fill(); } }
    else if (st.since < .35) { const k = st.since / .35; x.fillStyle = `rgba(255,200,80,${.6 * (1 - k)})`; x.beginPath(); x.arc(mx, LY(0, 0), rw * (1 + k * 1.5), 0, 7); x.fill(); x.font = `${Math.max(16, ppm * 1.6)}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('💥', mx, LY(0, 0)); } }
  // 선수
  const now = t, sz = Math.max(12, Math.min(bh * (cam.follow ? .2 : .17), ppm * .95, 62)), fs = Math.max(11, Math.min(18, sz * .42)), tags = [];
  const BY = p => CY(p.d) + Math.max(-.95, Math.min(.95, (p.slot || 0) * .5 + (p.y || 0) * .6)) * HW + sz * .45; // 길 위 자리: 사람마다 정해진 줄(slot) + 조이스틱 살짝
  [...P].sort((a, b) => (a.me ? 1 : 0) - (b.me ? 1 : 0) || BY(a) - BY(b)).forEach((p, i) => { /* 내 캐릭터는 맨 앞에 */ const px = X(p.d), base = BY(p); if (px < -60 || px > W + 60) return;
    const ph = p.d * 2.6, up = (p.air || 0) * sz * 2.3 * (p.fly ? 1.4 : 1), bob = p.air || p.roll ? 0 : Math.abs(Math.sin(ph * 1.6)) * sz * .12;
    if (p.roll) { x.save(); x.translate(px, base - sz * .5); x.rotate(p.d * 3); x.fillStyle = p.color; x.beginPath(); x.arc(0, 0, sz * .55, 0, 7); x.fill(); x.strokeStyle = '#2a1f3d'; x.lineWidth = 2; x.stroke(); x.fillStyle = '#fff'; x.beginPath(); x.arc(sz * .2, -sz * .1, sz * .12, 0, 7); x.fill(); x.restore(); }
    if ((p.air || 0) > 1.05 && !p.fly) { x.strokeStyle = '#ffffffcc'; x.lineWidth = 2; x.beginPath(); x.ellipse(px, base - up + sz * .3, sz * .6, sz * .16, 0, 0, 7); x.stroke(); } // 2단 점프 고리
    if (p.sw && !p.air && !p.roll) { x.strokeStyle = '#ffffffaa'; x.lineWidth = 2; x.beginPath(); x.ellipse(px, base - sz * .35, sz * .85, sz * .22, 0, 0, 7); x.stroke(); }
    x.fillStyle = '#0000003a'; x.beginPath(); x.ellipse(px, base + sz * .15, sz * (.75 - (p.air || 0) * .3), sz * .2, 0, 0, 7); x.fill();
    if (p.run && !p.stun && !p.air) { x.fillStyle = '#ffffff66'; for (let k = 1; k <= 3; k++) { x.beginPath(); x.arc(px - sz * (.5 + k * .35), base - sz * .05 - (k % 2) * sz * .12, sz * (.16 - k * .03), 0, 7); x.fill(); } }
    if (p.combo >= 3 && !p.stun) { for (let k = 1; k <= 4; k++) { x.fillStyle = `rgba(255,210,63,${.5 - k * .1})`; x.beginPath(); x.arc(px - k * sz * .55, base - sz * .6 - up, sz * (.32 - k * .05), 0, 7); x.fill(); } }
    if (p.roll) { /* 이미 공 모양으로 그렸어요 */ } else {
    x.save(); x.translate(px, base - up - bob + (p.sw && !p.air ? sz * .45 : 0)); if (p.stun) x.rotate(-1.35); else if (p.air && p.air > 1.05) x.rotate((p.d * 4) % 6.283);
    TB.chibi(x, sz, p, ph);
    x.restore(); }
    if (p.ef === 'shield') { x.strokeStyle = '#7fe7ffcc'; x.fillStyle = '#7fe7ff22'; x.lineWidth = Math.max(2, sz * .1); x.beginPath(); x.arc(px, base - sz * .7 - up, sz * 1.05, 0, 7); x.fill(); x.stroke(); }
    if (p.ef === 'boost') { for (let q = 0; q < 3; q++) { x.fillStyle = ['#ffd23f', '#ff7a1a', '#ff4b3e'][q]; x.beginPath(); x.moveTo(px - sz * .5, base - sz * (.9 - q * .25) - up); x.lineTo(px - sz * (1.4 + Math.sin(now * 30 + q) * .25), base - sz * (.78 - q * .25) - up); x.lineTo(px - sz * .5, base - sz * (.66 - q * .25) - up); x.fill(); } }
    if (p.ef === 'magnet') { x.font = `${Math.max(11, sz * .6)}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🧲', px + sz * .9, base - sz * 1.5 - up); }
    if (p.ex && !p.stun) { x.font = `${Math.max(11, sz * .6)}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('😮‍💨', px - sz * .9, base - sz * 1.2 - up); }
    if (p.it && p.itA != null && !TB.calm) { const a = Math.max(0, Math.min(1, p.itA)), rr = sz * (1 + (1 - a) * 2.4); x.strokeStyle = `rgba(255,210,63,${a})`; x.lineWidth = Math.max(2, sz * .18 * a); x.beginPath(); x.arc(px, base - sz * .7 - up, rr, 0, 7); x.stroke(); for (let q = 0; q < 8; q++) { const an = q * .785 + (1 - a) * 2; x.fillStyle = `rgba(255,255,255,${a})`; x.beginPath(); x.arc(px + Math.cos(an) * rr, base - sz * .7 - up + Math.sin(an) * rr, Math.max(2, sz * .1), 0, 7); x.fill(); } } // 아이템 먹은 순간 반짝 고리
    if (p.it) { const ic = (TB.RUNITEM.find(q => q[0] === p.it) || [])[1]; if (ic) { x.font = `${Math.max(14, sz * (p.itA != null ? 1.2 : .9))}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ic, px + sz * .2, base - sz * 2.1 - up); } }
    if (p.stun) { x.font = `${Math.max(12, sz * .7)}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('💫', px, base - sz * 1.3); }
    // 이름표
    const nm = [...(p.name || '')].slice(0, 5).join(''), lb = p.me ? '나' : (p.rank ? (p.rank <= 3 ? ['🥇', '🥈', '🥉'][p.rank - 1] : p.rank + '위') + ' ' : '') + nm; x.font = `800 ${fs}px "Gothic A1",sans-serif`; const tw = x.measureText(lb).width + 10, th = fs * 1.3;
    let ty = base - up - bob - sz * 1.55 - fs * .75; const tx = px - tw / 2; for (let k = 0; k < 4 && tags.some(([a, b, w]) => Math.abs(a - px) < (w + tw) / 2 && Math.abs(b - ty) < th); k++) ty -= th + 2; tags.push([px, ty, tw]); // 이름표끼리 안 겹치게 위로
    x.fillStyle = p.me || p.hi ? '#ffd23f' : '#1a1530cc'; RR(tx, ty - fs * .65, tw, fs * 1.3, fs * .5); x.fill(); x.fillStyle = p.me || p.hi ? '#1a1530' : '#fff'; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(lb, tx + 5, ty);
    if (p.combo >= 2 && !p.stun) { x.fillStyle = '#ffd23f'; x.font = `400 ${Math.max(11, fs * .9)}px "Black Han Sans",sans-serif`; x.textAlign = 'left'; x.fillText('⚡' + p.combo, px + sz * .7, base - sz * 1.1 - up); }
  });
  if (P.length > 1 && !cam.follow) { // 전체 코스 미니맵 (굽이치는 코스 모양 그대로): 모두의 위치와 지금 크게 보이는 구간
    const PA = TB.runPath(RC), mw = Math.min(W * .26, 360), mh = mw / PA.AW, mx0 = W - mw - 10, my0 = 8, M = (a, b) => [mx0 + a * mw / PA.AW * .94 + mw * .03, my0 + b * mh * .94 + mh * .03];
    x.fillStyle = '#16141dd8'; RR(mx0 - 4, my0 - 4, mw + 8, mh + 8, 12); x.fill(); x.lineCap = 'round'; x.lineJoin = 'round';
    const path = (a, b) => { x.beginPath(); for (let m = a; m <= b + .01; m += 1.5) { const q = PA.at(Math.min(m, b)), [sx, sy] = M(q.x, q.y); m === a ? x.moveTo(sx, sy) : x.lineTo(sx, sy); } };
    TB.RUNZ.forEach((z2, i2) => { x.strokeStyle = z2.f1; x.lineWidth = Math.max(4, mh * .07); path(z2.a, i2 + 1 < TB.RUNZ.length ? TB.RUNZ[i2 + 1].a : FIN); x.stroke(); });
    x.strokeStyle = '#ffffffcc'; x.lineWidth = Math.max(8, mh * .13); x.globalAlpha = .45; path(Math.max(0, cam.l), Math.min(FIN, cam.l + cam.span)); x.stroke(); x.globalAlpha = 1;
    P.forEach(p => { const q = PA.at(Math.min(FIN, p.d)), [sx, sy] = M(q.x, q.y); x.fillStyle = p.color; x.beginPath(); x.arc(sx, sy, 4, 0, 7); x.fill(); x.strokeStyle = '#16141d'; x.lineWidth = 1.2; x.stroke(); });
    const fq = PA.at(FIN), [fx2, fy2] = M(fq.x, fq.y); x.font = '12px sans-serif'; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText('🏁', fx2 + 4, fy2); }
  const offL = P.filter(p => X(p.d) < -20).sort((a, b) => b.d - a.d); if (offL.length) { // 화면 밖(뒤쪽) 친구들 이름표
    const fs2 = Math.max(11, Math.min(15, H * .026)), rows = Math.min(offL.length, Math.floor(bh / (fs2 * 1.7)) - 1); x.font = `800 ${fs2}px "Gothic A1",sans-serif`; x.textAlign = 'left'; x.textBaseline = 'middle';
    offL.slice(0, rows).forEach((p, k) => { const yy = top + 10 + k * fs2 * 1.7 + fs2, lb = `◀ ${p.name} ${Math.floor(p.d)}m`, w2 = x.measureText(lb).width + 14; x.fillStyle = '#1a1530dd'; RR(6, yy - fs2 * .75, w2, fs2 * 1.5, fs2 * .7); x.fill(); x.fillStyle = p.color; x.beginPath(); x.arc(14, yy, 3, 0, 7); x.fill(); x.fillStyle = '#fff'; x.fillText(lb, 20, yy); });
    if (offL.length > rows) { x.fillStyle = '#fff'; x.fillText(`… 외 ${offL.length - rows}명`, 10, top + 10 + rows * fs2 * 1.7 + fs2); } }
  const behind = 0; if (behind) { x.fillStyle = '#1a1530dd'; RR(8, top + 8, 120, 30, 15); x.fill(); x.fillStyle = '#fff'; x.font = '800 15px "Gothic A1",sans-serif'; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(`◀ 뒤에 ${behind}명`, 20, top + 23); }
  const z = zAt(Math.max(0, cam.pack ? cam.l + cam.span / 2 : lead)); x.fillStyle = '#1a1530cc'; x.font = `400 ${Math.max(14, Math.min(26, H * .045))}px "Black Han Sans",sans-serif`; const zt = z.ic + ' ' + z.n, zw = x.measureText(zt).width + 26, zx = P.length > 1 && !cam.follow ? 10 + zw / 2 : W / 2; RR(zx - zw / 2, 8, zw, Math.max(24, H * .06), 14); x.fill(); x.fillStyle = '#ffd23f'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(zt, zx, 8 + Math.max(24, H * .06) / 2);
  if (cam.follow && P.find(p => p.me)) { const me = P.find(p => p.me), nx = RC.obs.find(o => o.x > me.d + .2 && o.x - me.d < 9); if (nx) { const rq = TB.RUNREQ[nx.type], txt = rq === 'jump2' ? '⬆⬆ 2단 점프 준비!' : rq === 'roll' ? (nx.type === 'tube' ? '🤿 잠수 준비!' : '🔄 구르기 준비!') : '⬆ 점프 준비!'; x.font = '800 15px "Gothic A1",sans-serif'; const w3 = x.measureText(txt).width + 22, y3 = 14 + Math.max(24, H * .06); x.fillStyle = rq === 'jump2' ? '#ff7a1ae6' : rq === 'roll' ? '#9b5cffe6' : '#3d8bffe6'; RR(W / 2 - w3 / 2, y3, w3, 28, 14); x.fill(); x.fillStyle = '#fff'; x.fillText(txt, W / 2, y3 + 15); } } // 다음 장애물 예고
  if (t < 0) { x.fillStyle = '#000a'; x.fillRect(0, 0, W, H); x.fillStyle = '#ffd23f'; x.font = `400 ${Math.min(W, H) * .35}px "Black Han Sans",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(Math.ceil(-t), W / 2, H / 2); }
};
/* ===== 🎱 운빨 핀볼 (중간 게임) =====
   점수는 서버(stg_luck_roll)가 무작위로 정하고, 화면은 그 결과대로 공이 굴러가는 모습을 보여 줘요.
   공은 핀 8줄을 지나며 오른쪽으로 꺾인 횟수 = 떨어지는 칸 번호 (0~8). 양 끝 칸이 10점! */
TB.LUCKV = [20, 10, 5, 2, 1, 2, 5, 10, 20]; // 떨어진 칸 점수가 그대로 누적 점수에 더해져요. 양 끝 20점 초대박 (확률은 서버가 정해요: 6·9·12·14·18·14·12·9·6%)
/* 톡톡 튀기기: 학생이 판을 치면 자기 공이 잠깐 통통 튀어 올라요. 모양만 바뀌고 떨어질 칸(결과)은 그대로예요 */
TB.LUCKK = { sid: null, k: {} };
TB.luckKick = (sid, pid, t) => { if (TB.LUCKK.sid !== sid) TB.LUCKK = { sid, k: {} }; const a = TB.LUCKK.k[pid] = TB.LUCKK.k[pid] || []; if (a.length < 60 && isFinite(t)) a.push(+t); };
TB.luckPlan = (rolls, dur) => { const n = Math.max(1, rolls.length), gap = Math.min(.6, Math.max(.1, (dur - 10) / n));
  return rolls.map((r, i) => { let h = 0; for (const ch of String(r.pid)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; const R = TB.rng(h || 1), moves = [...Array(8)].map((_, k) => k < r.slot ? 1 : 0).sort(() => R() - .5), FALL = 2.7 + R() * 1.5;
    return { ...r, t0: 2.4 + i * gap, land: 2.4 + i * gap + FALL, moves, wob: R() * 2 - 1, hop: [...Array(9)].map(() => .45 + R() * .5), spin: R() < .5 ? -1 : 1 }; }); };
/* 핀볼 그림: 시간(t)만 보고 그려서 폰·전광판이 똑같이 보여요. 공은 핀에 통통 튀고, 맞은 핀은 번쩍, 10점 칸에 들어가면 폭죽 */
TB.luckDraw = (cv, plan, t, me) => {
  const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return; if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = W * dpr; cv.height = H * dpr; } const x = cv.getContext('2d');
  const RR = (a, b, w, h, r) => { x.beginPath(); if (x.roundRect) x.roundRect(a, b, w, h, r); else x.rect(a, b, w, h); };
  const top = H * .12, rows = 8, bot = H * .78, rh = (bot - top) / (rows + 1), cx = W / 2, dx = Math.min(W * .095, rh * 1.5), br = Math.max(5, Math.min(dx * .28, 16));
  const G = (r, k) => cx + (k - r / 2) * dx, pegX = (r, k) => G(r, k) - dx / 2, pegY = r => top + (r + 1) * rh, sw = dx, sy = bot + rh * .2, sh = H - sy - 8, slotX = k => cx + (k - 4) * dx;
  const prog = u => u * .55 + u * u * .45; // 갈수록 빨라져요 (중력 느낌)
  const rowT = (b, q) => { const tgt = q / (rows + 1); let lo = 0, hi = 1; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (prog(m) < tgt) lo = m; else hi = m; } return b.t0 + hi * (b.land - b.t0); };
  // 최근 대박 (화면 흔들림·번쩍)
  let boom = 0; plan.forEach(b => { const d = t - b.land; if (d >= 0 && d < .6 && TB.LUCKV[b.slot] >= 10) boom = Math.max(boom, 1 - d / .6); });
  x.setTransform(dpr, 0, 0, dpr, 0, 0); if (boom && !TB.calm) x.translate(Math.sin(t * 90) * 7 * boom, Math.cos(t * 70) * 5 * boom);
  // 배경: 천천히 도는 빛줄기
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#24185a'); g.addColorStop(1, '#0b0920'); x.fillStyle = g; x.fillRect(-20, -20, W + 40, H + 40);
  x.save(); x.translate(cx, top * .2); x.rotate(t * .15); for (let k = 0; k < 12; k++) { x.rotate(Math.PI / 6); x.fillStyle = k % 2 ? '#ffffff07' : '#ffd23f08'; x.beginPath(); x.moveTo(0, 0); x.lineTo(-W * .09, H * 1.3); x.lineTo(W * .09, H * 1.3); x.fill(); } x.restore();
  if (boom) { x.fillStyle = `rgba(255,210,63,${.22 * boom})`; x.fillRect(-20, -20, W + 40, H + 40); }
  // 핀 (공이 맞으면 번쩍)
  const lit = {}; plan.forEach(b => { if (t < b.t0 || t > b.land + .4) return; let k = 0; for (let q = 0; q < rows; q++) { const th = rowT(b, q + 1); if (th > t) break; k += b.moves[q]; const d = t - th; if (d < .35) { const key = q + ',' + (k + (b.moves[q] ? 0 : 1)); lit[key] = Math.max(lit[key] || 0, 1 - d / .35); } } });
  for (let r = 0; r < rows; r++) for (let k = 0; k <= r + 1; k++) { const px = pegX(r, k), py = pegY(r), L = lit[r + ',' + k] || 0;
    if (L) { x.fillStyle = `rgba(255,210,63,${.45 * L})`; x.beginPath(); x.arc(px, py, br * (1.1 + L * 1.4), 0, 7); x.fill(); }
    x.fillStyle = L ? '#fff3b0' : '#ffffff22'; x.beginPath(); x.arc(px, py, br * .75 * (1 + L * .3), 0, 7); x.fill(); x.fillStyle = L ? '#ffd23f' : '#cfc9e6'; x.beginPath(); x.arc(px, py, br * .45, 0, 7); x.fill(); }
  // 칸
  const cnt = Array(9).fill(0), hitT = Array(9).fill(-9); plan.forEach(b => { if (t >= b.land) { cnt[b.slot]++; hitT[b.slot] = Math.max(hitT[b.slot], b.land); } });
  for (let k = 0; k < 9; k++) { const v = TB.LUCKV[k], hot = v >= 10, sx = slotX(k) - sw / 2 + 2, pul = Math.max(0, 1 - (t - hitT[k]) / .5);
    x.fillStyle = hot ? `hsla(${(t * 120 + k * 40) % 360},90%,60%,${.25 + .15 * Math.sin(t * 6)})` : v >= 6 ? '#ff7a1a2e' : '#ffffff10'; RR(sx, sy - pul * 6, sw - 4, sh + pul * 6, 8); x.fill();
    if (pul) { x.strokeStyle = `rgba(255,255,255,${pul})`; x.lineWidth = 3; RR(sx, sy - pul * 6, sw - 4, sh + pul * 6, 8); x.stroke(); }
    const fz = Math.max(12, Math.min(28, sw * .38)) * (1 + pul * .35); x.fillStyle = hot ? '#ffd23f' : v >= 6 ? '#ff9a4b' : '#cfc9e6'; x.font = `400 ${fz}px "Black Han Sans",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'top'; x.fillText(v, slotX(k), sy + 6);
    x.font = `800 ${Math.max(10, Math.min(15, sw * .2))}px "Gothic A1",sans-serif`; x.fillStyle = '#ffffff99'; x.fillText('점', slotX(k), sy + 6 + fz);
    if (cnt[k]) { x.fillStyle = '#fff'; x.font = `800 ${Math.max(10, Math.min(15, sw * .22))}px "Gothic A1",sans-serif`; x.textBaseline = 'bottom'; x.fillText(cnt[k] + '명', slotX(k), sy + sh - 6); } }
  // 공 위치: 핀마다 통통 튀며 좌우로
  const kick = (b, tt) => { const ks = TB.LUCKK.k[b.pid]; if (!ks) return null; let ox = 0, oy = 0, on = 0; for (let i = 0; i < ks.length; i++) { const d = tt - ks[i]; if (d < 0 || d > .7) continue; const e = d / .7, a = Math.sin(Math.PI * e) * (1 - e * .4), dir = (i * 7 + 3) % 5 - 2; ox += dir * .25 * a * dx; oy -= a * rh * .9; on = Math.max(on, 1 - e); } return on ? { ox, oy, on } : null; };
  const pos = (b, tt) => { const p0 = pos0(b, tt); if (!p0 || p0.done) return p0; const k = kick(b, tt); if (k) { p0.x += k.ox; p0.y += k.oy; p0.kick = k.on; } return p0; };
  const pos0 = (b, tt) => { const u = (tt - b.t0) / (b.land - b.t0); if (u < 0) return null;
    if (u >= 1) { const d = tt - b.land, bo = Math.abs(Math.sin(d * 11)) * Math.exp(-d * 5) * rh * .5; return { x: slotX(b.slot), y: sy + sh * .55 - bo, done: 1 }; }
    const seg = prog(u) * (rows + 1), r = Math.floor(seg), f = seg - r; let k = 0; for (let q = 0; q < Math.min(r, rows); q++) k += b.moves[q];
    const x0 = r === 0 ? cx + b.wob * dx * .3 : G(r - 1, k), y0 = r === 0 ? top * .6 : pegY(r - 1) - br * 1.6;
    const k2 = r < rows ? k + b.moves[r] : k, x1 = r < rows ? G(r, k2) : slotX(k), y1 = r < rows ? pegY(r) - br * 1.6 : sy + sh * .4;
    const ef = f < .5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2; // 부드럽게 출발·도착
    return { x: x0 + (x1 - x0) * ef, y: y0 + (y1 - y0) * f - Math.sin(Math.PI * f) * rh * (b.hop[Math.min(r, 8)] || .5), rot: (tt - b.t0) * 9 * b.spin }; };
  // 폭죽 (10점 칸)
  plan.forEach(b => { const d = t - b.land; if (d < 0 || d > 1.4 || TB.LUCKV[b.slot] < 10 || TB.calm) return; const ox = slotX(b.slot), oy = sy; let h = 7; for (const ch of String(b.pid)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; const R = TB.rng(h);
    for (let i = 0; i < 26; i++) { const an = -Math.PI / 2 + (R() - .5) * 2.4, sp = 160 + R() * 260, px = ox + Math.cos(an) * sp * d, py = oy + Math.sin(an) * sp * d + 300 * d * d; x.globalAlpha = Math.max(0, 1 - d / 1.4); x.fillStyle = TB.COLS[i % 12]; x.fillRect(px, py, 6, 10); } x.globalAlpha = 1; });
  plan.forEach(b => { const p = pos(b, t); if (!p || (p.done && t - b.land > 2.5 && b.pid !== me)) return; const mine = b.pid === me, rr = mine ? br * 1.5 : br, col = b.c || TB.hcol(b.n);
    if (!p.done && !TB.calm) for (let k = 1; k <= 4; k++) { const q = pos(b, t - k * .035); if (!q) break; x.globalAlpha = .28 - k * .06; x.fillStyle = col; x.beginPath(); x.arc(q.x, q.y, rr * (1 - k * .12), 0, 7); x.fill(); } x.globalAlpha = 1;
    if (mine) { x.fillStyle = `rgba(255,210,63,${.25 + .15 * Math.sin(t * 10)})`; x.beginPath(); x.arc(p.x, p.y, rr * 2.1, 0, 7); x.fill(); }
    if (p.kick) { x.strokeStyle = `rgba(255,255,255,${p.kick})`; x.lineWidth = 3; x.beginPath(); x.arc(p.x, p.y, rr * (1.4 + (1 - p.kick) * 2.2), 0, 7); x.stroke(); }
    x.save(); x.translate(p.x, p.y); x.rotate(p.rot || 0); x.fillStyle = col; x.beginPath(); x.arc(0, 0, rr, 0, 7); x.fill(); x.fillStyle = '#ffffff88'; x.beginPath(); x.arc(-rr * .35, -rr * .35, rr * .32, 0, 7); x.fill(); x.strokeStyle = mine ? '#ffd23f' : '#fff'; x.lineWidth = mine ? 4 : 2; x.beginPath(); x.arc(0, 0, rr, 0, 7); x.stroke(); x.restore();
    if (mine || (!p.done && plan.length <= 40)) { x.font = `800 ${mine ? 15 : 11}px "Gothic A1",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'bottom'; x.fillStyle = mine ? '#ffd23f' : '#ffffffcc'; x.fillText(mine ? '나' : [...b.n].slice(0, 4).join(''), p.x, p.y - rr - 2); }
    if (p.done && t - b.land < 1 && TB.LUCKV[b.slot] >= 6) { const a = 1 - (t - b.land); x.globalAlpha = a; x.fillStyle = '#ffd23f'; x.font = `400 ${(TB.LUCKV[b.slot] >= 10 ? 40 : 26) * (1 + (1 - a) * .3)}px "Black Han Sans",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(`+${TB.LUCKV[b.slot]}!`, p.x, p.y - 44 - (1 - a) * 34); x.globalAlpha = 1; } });
  // 소리: 전광판(me 없음)은 떨어질 때 똑, 대박은 팡파레 (폰은 내 공만 따로 울려요)
  if (!me && TB.sound) { const S = cv._snd = cv._snd || { seen: new Set(), last: 0 }; if (t < S.last - 1) S.seen.clear(); S.last = t;
    plan.forEach(b => { if (t >= b.land && t - b.land < .5 && !S.seen.has(b.pid)) { S.seen.add(b.pid); const v = TB.LUCKV[b.slot]; if (v >= 10) { const a0 = TB.ac ? TB.ac.currentTime : 0; [784, 988, 1175, 1568].forEach((f, i) => TB.tone(f, .22, a0 + i * .08, .16)); } else TB.tone(500 + v * 20, .06, 0, .08); } }); }
  // 위쪽 안내 + 시작 카운트다운
  const left = plan.filter(b => t < b.land).length, jack = plan.filter(b => t >= b.land && TB.LUCKV[b.slot] >= 10).length, first = plan.length ? Math.min(...plan.map(b => b.t0)) : 0;
  x.fillStyle = '#fff'; x.font = `400 ${Math.max(16, Math.min(28, W * .03))}px "Black Han Sans",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(plan.length ? (left ? `🎱 남은 공 ${left}개${jack ? `  ·  🎉 대박 ${jack}명` : ''}` : `🎉 모두 떨어졌어요!${jack ? ` 대박 ${jack}명` : ''}`) : '🎱 공을 준비하는 중…', cx, top * .35);
  if (plan.length && t < first && t > first - 2.4) { const n = Math.ceil(first - t), f = (first - t) % 1; x.globalAlpha = Math.min(1, f * 2); x.fillStyle = '#ffd23f'; x.font = `400 ${Math.min(W, H) * (.22 + (1 - f) * .06)}px "Black Han Sans",sans-serif`; x.fillText(n > 2 ? '준비!' : n, cx, H * .45); x.globalAlpha = 1; }
  x.setTransform(1, 0, 0, 1, 0, 0);
};
/* ===== 우리반 달리기 코스 모양 (전광판 지도와 학생 화면이 같이 써요) =====
   시드로 정해지는 굽이치는 길: 3줄을 오가는 큰 U자 커브 + 줄마다 S자 굽이. 줄 사이가 넓어서 길이 겹치지 않아요.
   지도 좌표는 가로 0~1.78, 세로 0~1 (16:9). d(m)는 길을 따라 고르게 놓여요 */
TB.runPath = RC => {
  if (RC._path) return RC._path;
  const R = TB.rng(((RC.seed || 1) >>> 0) ^ 0x51ed27), AW = 1.78, rows = [.2, .5, .8], xl = .2, xr = AW - .2, rad = .15, raw = [];
  const wig = rows.map(() => ({ a: .035 + R() * .03, f: 1.6 + R() * 1.4, p: R() * 6.28 }));
  rows.forEach((ry, i) => { const ltr = i % 2 === 0, W = wig[i];
    for (let k = 0; k <= 120; k++) { const u = k / 120, xx = ltr ? xl + (xr - xl) * u : xr - (xr - xl) * u, env = Math.sin(Math.PI * u); raw.push([xx, ry + W.a * env * Math.sin(u * W.f * 2 * Math.PI + W.p)]); }
    if (i < rows.length - 1) { const cx = ltr ? xr : xl, cy = ry + rad; for (let k = 1; k < 40; k++) { const a = -Math.PI / 2 + Math.PI * k / 40; raw.push([cx + (ltr ? 1 : -1) * Math.cos(a) * rad, cy + Math.sin(a) * rad]); } } });
  const cum = [0]; for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const LEN = cum[cum.length - 1], FIN = RC.fin, UA = [Math.atan2(raw[1][1] - raw[0][1], raw[1][0] - raw[0][0])];
  for (let i = 1; i < raw.length - 1; i++) { let a = Math.atan2(raw[i + 1][1] - raw[i][1], raw[i + 1][0] - raw[i][0]); while (a - UA[i - 1] > Math.PI) a -= 2 * Math.PI; while (a - UA[i - 1] < -Math.PI) a += 2 * Math.PI; UA.push(a); } // 방향을 끊김 없이 이어 붙여요
  const at = d => { const s = Math.max(0, Math.min(1, d / FIN)) * LEN; let lo = 0, hi = cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; } const f = (s - cum[lo]) / Math.max(1e-9, cum[hi] - cum[lo]), a = raw[lo], b = raw[hi]; return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, ang: Math.atan2(b[1] - a[1], b[0] - a[0]), ua: UA[Math.min(lo, UA.length - 1)] }; };
  return (RC._path = { raw, cum, LEN, at, AW });
};
/* 길 폭 전체를 가로지르는 긴 장애물 막대 (점프·2단 점프·구르기/잠수) */
TB.runBar = (x, ty, ox, cy, hw, w, top, bh, t) => {
  const rq = TB.RUNREQ[ty], RR = (a, b, ww, h, r) => { x.beginPath(); if (x.roundRect) x.roundRect(a, b, ww, h, r); else x.rect(a, b, ww, h); };
  const C = { desk: ['#c98a4e', '#8a5a33'], books: ['#3d8bff', '#ff5a5f'], hurdle: ['#ff4b3e', '#ffffff'], vault: ['#ff9a4b', '#c46a20'], bar: ['#ffd23f', '#16141d'], rock: ['#8d8a99', '#5d5a6b'], tube: ['#ff5a5f', '#ffffff'], wave: ['#e9fbff', '#1e7fb8'], cake: ['#fff0f5', '#ff6fa8'], donut: ['#e8a05a', '#ff6fa8'] }[ty] || ['#888', '#555'];
  const y0 = cy - hw - 4, h = hw * 2 + 8, ww = rq === 'jump2' ? w * 1.5 : w;
  x.fillStyle = '#0000002a'; RR(ox - ww / 2 + 4, y0 + 6, ww, h, ww * .3); x.fill();
  if (rq === 'roll') { // 머리 위 문: 기둥 두 개 + 반투명 막대
    x.fillStyle = '#ddd'; x.fillRect(ox - 3, y0 - 6, 6, 12); x.fillRect(ox - 3, y0 + h - 6, 6, 12);
    x.save(); x.globalAlpha = .85; x.fillStyle = C[0]; RR(ox - ww / 2, y0, ww, h, ww * .45); x.fill(); x.clip(); x.strokeStyle = C[1]; x.lineWidth = ww * .35; for (let k = -2; k < h / ww + 2; k++) { x.beginPath(); x.moveTo(ox - ww, y0 + k * ww * 1.2); x.lineTo(ox + ww, y0 + k * ww * 1.2 + ww); x.stroke(); } x.restore();
  } else {
    const g = x.createLinearGradient(ox - ww / 2, 0, ox + ww / 2, 0); g.addColorStop(0, C[1]); g.addColorStop(.35, C[0]); g.addColorStop(1, C[1]); x.fillStyle = g; RR(ox - ww / 2, y0, ww, h, ww * .3); x.fill();
    x.fillStyle = C[1] + 'aa'; for (let k = 1; k < h / (ww * 1.1); k++) x.fillRect(ox - ww / 2 + 2, y0 + k * ww * 1.1, ww - 4, Math.max(2, ww * .12));
    if (rq === 'jump2') { x.strokeStyle = '#fff'; x.lineWidth = 2; RR(ox - ww / 2, y0, ww, h, ww * .3); x.stroke(); }
  }
  const ic = rq === 'jump2' ? '⬆⬆' : rq === 'roll' ? (ty === 'tube' ? '🤿' : '🔄') : '⬆', fs = Math.max(11, Math.min(ww * .8, 24));
  x.font = `900 ${fs}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; for (let k = 0; k < 3; k++) { const yy = y0 + h * (.2 + k * .3); x.fillStyle = '#16141dcc'; x.beginPath(); x.arc(ox, yy, fs * .75, 0, 7); x.fill(); x.fillStyle = '#fff'; x.fillText(ic, ox, yy + 1); }
};
TB.runOb = (x, ty, cx, cy, s, t) => {
  const RR = (a, b, w, h, r) => { x.beginPath(); if (x.roundRect) x.roundRect(a, b, w, h, r); else x.rect(a, b, w, h); };
  x.save(); x.translate(cx, cy); x.lineJoin = 'round';
  if (ty === 'desk') { x.fillStyle = '#8a5a33'; x.fillRect(-s * .45, -s * .55, s * .1, s * .55); x.fillRect(s * .35, -s * .55, s * .1, s * .55); x.fillStyle = '#c98a4e'; RR(-s * .55, -s * .7, s * 1.1, s * .2, 3); x.fill(); x.strokeStyle = '#6b4224'; x.lineWidth = 1.5; x.stroke(); }
  else if (ty === 'books') { ['#ff5a5f', '#3d8bff', '#2fd18b', '#ffb020'].forEach((cc, k) => { x.fillStyle = cc; RR(-s * .45 + (k % 2) * s * .06, -s * .18 * (k + 1), s * .9, s * .17, 2); x.fill(); x.fillStyle = '#ffffffaa'; x.fillRect(-s * .3 + (k % 2) * s * .06, -s * .18 * (k + 1) + s * .06, s * .6, 1.5); }); }
  else if (ty === 'hurdle') { x.fillStyle = '#eee'; x.fillRect(-s * .5, -s * .7, s * .08, s * .7); x.fillRect(s * .42, -s * .7, s * .08, s * .7); for (let k = 0; k < 4; k++) { x.fillStyle = k % 2 ? '#fff' : '#ff4b3e'; x.fillRect(-s * .5 + k * s * .25, -s * .72, s * .25, s * .16); } }
  else if (ty === 'vault') { const g = x.createLinearGradient(0, -s * 1.3, 0, 0); g.addColorStop(0, '#ffb36b'); g.addColorStop(1, '#c46a20'); x.fillStyle = g; RR(-s * .45, -s * 1.3, s * .9, s * 1.3, 4); x.fill(); x.strokeStyle = '#7a3e0c'; x.lineWidth = 2; x.stroke(); x.fillStyle = '#fff'; RR(-s * .45, -s * 1.38, s * .9, s * .2, 4); x.fill(); for (let k = 1; k < 4; k++) { x.strokeStyle = '#7a3e0c88'; x.beginPath(); x.moveTo(-s * .45, -s * .32 * k); x.lineTo(s * .45, -s * .32 * k); x.stroke(); } }
  else if (ty === 'bar' || ty === 'donut') { x.fillStyle = '#ddd'; x.fillRect(-s * .5, -s * 1.25, s * .09, s * 1.25); x.fillRect(s * .41, -s * 1.25, s * .09, s * 1.25); if (ty === 'bar') { for (let k = 0; k < 4; k++) { x.fillStyle = k % 2 ? '#111' : '#ffd23f'; x.fillRect(-s * .5 + k * s * .25, -s * 1.25, s * .25, s * .2); } } else { x.strokeStyle = '#e8a05a'; x.lineWidth = s * .16; x.beginPath(); x.moveTo(-s * .5, -s * 1.15); x.lineTo(s * .5, -s * 1.15); x.stroke(); x.strokeStyle = '#ff6fa8'; x.lineWidth = s * .08; x.beginPath(); x.moveTo(-s * .45, -s * 1.18); x.lineTo(s * .45, -s * 1.18); x.stroke(); } }
  else if (ty === 'wave') { x.fillStyle = '#e9fbff'; x.beginPath(); x.moveTo(-s * .55, 0); x.quadraticCurveTo(-s * .2, -s * .9 - Math.sin(t * 4) * s * .1, s * .25, -s * .55); x.quadraticCurveTo(s * .05, -s * .45, s * .5, 0); x.closePath(); x.fill(); x.strokeStyle = '#1e7fb8'; x.lineWidth = 2; x.stroke(); }
  else if (ty === 'cone') { x.fillStyle = '#ff7a1a'; x.beginPath(); x.moveTo(0, -s * .8); x.lineTo(-s * .32, 0); x.lineTo(s * .32, 0); x.closePath(); x.fill(); x.fillStyle = '#fff'; x.fillRect(-s * .17, -s * .45, s * .34, s * .12); x.fillStyle = '#c4520c'; RR(-s * .42, -s * .08, s * .84, s * .1, 2); x.fill(); }
  else if (ty === 'rock') { const g = x.createLinearGradient(0, -s * .8, 0, 0); g.addColorStop(0, '#ffb3ff'); g.addColorStop(1, '#a24bd6'); x.fillStyle = g; x.beginPath(); x.moveTo(-s * .4, 0); x.lineTo(-s * .28, -s * .5); x.lineTo(-s * .05, -s * .82); x.lineTo(s * .2, -s * .55); x.lineTo(s * .4, 0); x.closePath(); x.fill(); x.strokeStyle = '#ffffffaa'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(-s * .05, -s * .82); x.lineTo(-s * .02, -s * .1); x.stroke(); }
  else if (ty === 'tube') { x.fillStyle = '#ff5a5f'; x.beginPath(); x.ellipse(0, -s * .22, s * .48, s * .26, 0, 0, 7); x.fill(); x.fillStyle = '#fff'; for (let k = 0; k < 4; k++) { x.beginPath(); x.ellipse(Math.cos(k * 1.57) * s * .36, -s * .22 + Math.sin(k * 1.57) * s * .19, s * .09, s * .07, 0, 0, 7); x.fill(); } x.fillStyle = '#2fc0dc'; x.beginPath(); x.ellipse(0, -s * .22, s * .2, s * .1, 0, 0, 7); x.fill(); }
  else if (ty === 'puddle') { x.fillStyle = '#1e7fb8'; x.beginPath(); x.ellipse(0, -s * .06, s * .6, s * .16, 0, 0, 7); x.fill(); x.fillStyle = '#bff4ff'; x.beginPath(); x.ellipse(-s * .15 + Math.sin(t * 3) * s * .05, -s * .1, s * .18, s * .04, 0, 0, 7); x.fill(); x.fillStyle = '#fff'; x.font = `${s * .5}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('💦', s * .25, -s * .4); }
  else if (ty === 'cake') { x.fillStyle = '#fff3e0'; RR(-s * .4, -s * .55, s * .8, s * .55, 4); x.fill(); x.fillStyle = '#ff8ab4'; RR(-s * .42, -s * .62, s * .84, s * .18, 6); x.fill(); x.fillStyle = '#c98a5a'; x.fillRect(-s * .4, -s * .25, s * .8, s * .07); x.fillStyle = '#ff2d55'; x.beginPath(); x.arc(0, -s * .72, s * .1, 0, 7); x.fill(); }
  else { x.strokeStyle = '#e8a05a'; x.lineWidth = s * .2; x.beginPath(); x.arc(0, -s * .35, s * .26, 0, 7); x.stroke(); x.strokeStyle = '#ff6fa8'; x.lineWidth = s * .12; x.beginPath(); x.arc(0, -s * .35, s * .26, Math.PI * 1.05, Math.PI * 1.95); x.stroke(); }
  x.restore();
};

/* 달리기 대회: 시드+시작 시각으로 계산해서 전광판과 모든 폰이 똑같이 움직여요 */
TB.race = (cv, st, o) => {
  const names = (st.names || []).slice(0, 80), N = names.length, R = TB.rng(st.seed || 1), DT = 1 / 60, col = i => TB.COLS[i % 12], x = cv.getContext('2d');
  const P = names.map((n, i) => ({ i, d: 0, v: .055 + R() * .01, tv: .06, ev: 0, et: '', kind: '', leg: R() * 6, fin: 0 }));
  const order = []; let T = 0, lead = -1, done = false, raf = 0, stopped = false;
  const step = () => {
    T += DT;
    for (const p of P) {
      if (p.fin) continue;
      if (R() < DT / .6) p.tv = .045 + R() * .035 + (T > 10 ? R() * .02 : 0);
      if (!p.ev && R() < DT * .05) { const k = R(); p.ev = k < .45 ? 1.1 : 1.2; p.et = k < .45 ? '꽈당!' : '부스터!'; p.kind = k < .45 ? 'trip' : 'boost'; }
      if (p.ev) { p.ev -= DT; if (p.ev <= 0) { p.ev = 0; p.et = ''; p.kind = ''; } }
      const sp = p.kind === 'trip' ? .004 : p.kind === 'boost' ? p.v * 2 : p.v; p.v += (p.tv - p.v) * DT * 1.5; p.d += sp * DT; p.leg += sp * 140 * DT;
      if (p.d >= 1) { p.fin = 1; p.d = 1; order.push(p.i); o.add && o.add(p.i); }
    }
    if (order.length === N && !done) { done = true; o.fin && o.fin(order.map(i => names[i])); }
  };
  const fit = () => { const d = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; if (cv.width !== Math.round(W * d)) { cv.width = W * d; cv.height = H * d; } x.setTransform(d, 0, 0, d, 0, 0); return [W, H]; };
  const draw = (cd) => {
    const [W, H] = fit(); x.fillStyle = '#163d22'; x.fillRect(0, 0, W, H);
    const top = 14, lh = Math.max(8, (H - top - 10) / N), L = Math.min(170, W * .24), Rr = W - 22;
    for (let i = 0; i < N; i++) { x.fillStyle = names[i] === o.me ? '#d98a2b' : (i % 2 ? '#b5523b' : '#c25e45'); x.fillRect(L - 10, top + i * lh, Rr - L + 20, lh); }
    x.strokeStyle = '#ffffff55'; for (let i = 0; i <= N; i++) { x.beginPath(); x.moveTo(L - 10, top + i * lh); x.lineTo(Rr + 10, top + i * lh); x.stroke(); }
    for (let k = 0; k < 10; k++) { x.fillStyle = k % 2 ? '#fff' : '#111'; x.fillRect(Rr, top + k * (N * lh / 10), 8, N * lh / 10); }
    x.fillStyle = '#fff'; x.fillRect(L, top, 3, N * lh);
    const fs = Math.max(10, Math.min(26, lh * .55));
    P.forEach((p, i) => {
      const y = top + i * lh + lh / 2, px = L + p.d * (Rr - L - 10), s = Math.max(4, Math.min(18, lh * .32)), me = names[i] === o.me;
      x.fillStyle = me ? '#ffd23f' : '#fff'; x.font = `400 ${fs}px "Black Han Sans",sans-serif`; x.textAlign = 'right'; x.textBaseline = 'middle'; x.fillText((me ? '▶ ' : '') + names[i], L - 14, y, L - 18);
      const bob = p.kind === 'trip' ? 0 : Math.sin(p.leg) * s * .25;
      x.save(); x.translate(px, y); if (p.kind === 'trip') x.rotate(1.3);
      x.strokeStyle = col(i); x.lineWidth = Math.max(2, s * .35); x.lineCap = 'round';
      x.beginPath(); x.moveTo(0, -s * .2 + bob); x.lineTo(0, s * .6 + bob); x.moveTo(0, s * .6 + bob); x.lineTo(Math.sin(p.leg) * s * .7, s * 1.3); x.moveTo(0, s * .6 + bob); x.lineTo(-Math.sin(p.leg) * s * .7, s * 1.3); x.moveTo(0, s * .1 + bob); x.lineTo(Math.cos(p.leg) * s * .7, s * .6 + bob); x.moveTo(0, s * .1 + bob); x.lineTo(-Math.cos(p.leg) * s * .7, s * .6 + bob); x.stroke();
      x.fillStyle = col(i); x.beginPath(); x.arc(0, -s * .6 + bob, s * .45, 0, 7); x.fill(); if (me) { x.strokeStyle = '#ffd23f'; x.lineWidth = 2; x.stroke(); } x.restore();
      if (p.kind === 'boost') { x.fillStyle = '#ffd23f88'; for (let k = 1; k < 4; k++) x.fillRect(px - k * s * 1.2, y - 2, s * .8, 4); }
      if (p.et) { x.fillStyle = p.kind === 'trip' ? '#ff5a5f' : '#ffd23f'; x.font = `800 ${Math.max(10, fs * .8)}px "Gothic A1",sans-serif`; x.textAlign = 'left'; x.fillText(p.et, px + s, y - s); }
      if (p.fin) { const r = order.indexOf(i) + 1; x.fillStyle = r <= 3 ? '#ffd23f' : '#fff'; x.font = `400 ${fs}px "Black Han Sans",sans-serif`; x.textAlign = 'right'; x.fillText(r + '등', Rr - 6, y); }
    });
    if (cd > 0) { x.fillStyle = '#000a'; x.fillRect(0, 0, W, H); x.fillStyle = '#ffd23f'; x.font = `400 ${Math.min(W, H) * .4}px "Black Han Sans",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(Math.ceil(cd), W / 2, H / 2); }
  };
  const loop = () => {
    if (stopped) return;
    const target = ((o.now ? o.now() : Date.now()) - (st.t0 || 0)) / 1000;
    let n = 0; while (T < target && !done && n < 20000) { step(); n++; }
    if (o.msg) { const run = P.filter(p => !p.fin).sort((a, b) => b.d - a.d); if (target < 0) o.msg('곧 출발합니다!'); else if (done) o.msg('🏁 결과 발표!'); else if (order.length) o.msg(`1등 ${names[order[0]]}! 남은 ${run.length}명`); else if (run[0] && run[0].i !== lead) { lead = run[0].i; o.msg(`선두: ${names[lead]}!`); } }
    draw(-target); raf = requestAnimationFrame(loop);
  };
  loop();
  return { stop() { stopped = true; cancelAnimationFrame(raf); }, order };
};
