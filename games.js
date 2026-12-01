/* SCHOOL TEAM GAME — 게임 28종 + 공통 엔진 (진행자·전광판·참가자 화면 공용) */
const TB = {};
TB.rng = s => { let a = s >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
TB.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
TB.COLS = ['#ff5a5f', '#3d8bff', '#ffb020', '#2fd18b', '#b36bff', '#ff4fa3', '#25c7e8', '#c08a52', '#a6e22e', '#ff7a1a', '#6c7bff', '#ffd23f'];
TB.md = s => TB.esc(s).replace(/\*\*(.+?)\*\*/g, '<mark>$1</mark>').replace(/([.!?])(<\/mark>)?\s+/g, '$1$2<br>');
TB.plain = s => String(s || '').replace(/\*\*/g, '');
TB.ac = null; TB.sound = true;
try { TB.sound = localStorage.getItem('stg_sound') !== '0'; } catch (e) {}
TB.tilt = !(window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) ? 'na' : 'ask'; // 'na' 권한 필요 없음(안드로이드 등), 'ask' 아직, 'granted', 'denied'
TB.unlock = () => {
  const ps = [];
  try { if (window.DeviceMotionEvent && DeviceMotionEvent.requestPermission) ps.push(DeviceMotionEvent.requestPermission()); } catch (e) {}
  try { if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) ps.push(DeviceOrientationEvent.requestPermission().then(r => { TB.tilt = r; return r; })); } catch (e) {}
  try { TB.ac = TB.ac || new (window.AudioContext || window.webkitAudioContext)(); ps.push(TB.ac.resume()); } catch (e) {}
  return Promise.allSettled(ps);
};
TB.tone = (f, d = .15, when = 0, vol = .22) => {
  if (!TB.ac) { try { TB.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } const ac = TB.ac; if (!ac || !TB.sound) return; if (ac.state === 'suspended') { try { ac.resume(); } catch (e) {} }
  try { const o = ac.createOscillator(), g = ac.createGain(), t = when || ac.currentTime; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + .02); } catch (e) {}
};
/* 피아노 소리: 기음 + 배음, 부드럽게 사라짐 */
TB.piano = (f, d = .5, when = 0) => {
  if (!TB.ac) { try { TB.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } const ac = TB.ac; if (!ac || !TB.sound) return; if (ac.state === 'suspended') { try { ac.resume(); } catch (e) {} }
  try { const t = when || ac.currentTime, g = ac.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.38, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + d); g.connect(ac.destination);
    [[1, 'triangle', 1], [2, 'sine', .35], [3, 'sine', .12]].forEach(([m, ty, v]) => { const o = ac.createOscillator(), og = ac.createGain(); o.type = ty; o.frequency.value = f * m; og.gain.value = v; o.connect(og).connect(g); o.start(t); o.stop(t + d + .05); }); } catch (e) {}
};
TB.sfx = k => { if (k === 'go') { TB.tone(660, .12); TB.tone(990, .25, (TB.ac ? TB.ac.currentTime : 0) + .12); } else if (k === 'end') { TB.tone(520, .2); TB.tone(390, .35, (TB.ac ? TB.ac.currentTime : 0) + .18); } else if (k === 'tick') TB.tone(440, .06, 0, .12); };

/* 게임 실행기 */
/* 게임마다 필요한 것: 권한(센서·마이크), 대체 조작, 전광판 필요 여부 — 진행자·학생 화면이 같이 써요 */
TB.NEED = { shake: { p: '📳 흔들기', alt: '버튼 연타로 대신' }, kart: { p: '📱 기울기', alt: '손가락으로 대신', tv: 1 }, star: { p: '📱 기울기', alt: '원 안을 끌어서 대신', tv: 1 }, cheer: { p: '🎤 마이크', alt: '응원 버튼으로 대신' }, run: { tv: 1 } };
TB.calm = (() => { try { return localStorage.getItem('stg_calm') === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
/* 게임 공통 틀: 목표 한 줄 + 게임 칸 + 피드백 한 줄. 다시 만든 게임은 모두 이 틀을 써요 */
TB.shell = (c, goal, inner) => {
  c.ar.innerHTML = `<div class="gs"><div class="gs-goal" role="note">🎯 ${goal}</div><div class="gs-main">${inner}</div><div class="gs-fb" id="gsfb" aria-live="polite">&nbsp;</div></div>`;
  let ft = 0; c.fb = (t, tone) => { const e = c.$('#gsfb'); if (!e) return; e.textContent = t; e.className = 'gs-fb ' + (tone || '') + ' pop'; clearTimeout(ft); ft = setTimeout(() => { e.classList.remove('pop'); }, 360); };
  c.float = (host, x, y, t, col) => { if (!host) return; const f = document.createElement('div'); f.className = 'gs-float'; f.textContent = t; f.style.left = x + 'px'; f.style.top = y + 'px'; f.style.color = col || '#ffd23f'; host.appendChild(f); setTimeout(() => f.remove(), 720); };
  return c.ar.querySelector('.gs-main');
};
/* 캔버스 게임의 목표 한 줄 (공통 틀과 같은 모양) */
TB.GOAL = { lemon: '과일을 손가락으로 <b style="color:#ffd23f">쓱 그어서</b> 베요 · 💣 폭탄은 -3 · 연속으로 베면 콤보 보너스', tower: '움직이는 블록이 <b style="color:#ffd23f">아래 블록 위에 올 때</b> 탭! · 딱 맞추면 다시 커져요', lines: '◀ ▶ 옮기고 ⟳ 돌려서 <b style="color:#ffd23f">가로줄을 꽉 채우면</b> 지워져요 · 꼭대기에 닿으면 끝', bomb: '<b style="color:#ffd23f">지시에 맞는 전선</b>을 눌러 끊어요 · 빠르고 연속으로 맞히면 보너스, 틀리면 -1', meteor: '손가락을 대고 우주선을 움직여 <b style="color:#ffd23f">날아오는 것을 피해요</b> · 목숨 3개, 부딪히면 잠깐 무적', beat: '음표가 <b style="color:#ffd23f">노란 선에 닿는 순간</b> 그쪽 화면을 탭 · 정확할수록 퍼펙트!', kart: '' };
TB.goalHtml = id => TB.GOAL[id] ? `<div class="gs-goal" role="note" style="flex:none">🎯 ${TB.GOAL[id]}</div>` : '';
TB.run = (g, ar, hT, hS, o) => {
  let IV = [], TO = [], stops = [], fin = 0;
  const r = TB.rng(o.seed || 1), paused = () => !!(o.paused && o.paused());
  const stopAll = () => { IV.forEach(clearInterval); TO.forEach(clearTimeout); stops.forEach(f => { try { f(); } catch (e) {} }); IV = []; TO = []; stops = []; document.onkeydown = null; };
  const c = {
    ar, r, lv: o.lv || 2, D: o.dur || 0, seedRaw: o.seed || 1, t0: o.t0 || 0, now: o.now || (() => Date.now()), flag: f => o.flag && o.flag(f), content: o.content || null, ri: n => Math.floor(r() * n),
    shuf(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
    $: s => ar.querySelector(s),
    every: (f, ms) => { const i = setInterval(() => { if (!paused()) f(); }, ms); IV.push(i); return i; },
    after: (f, ms) => { const i = setTimeout(f, ms); TO.push(i); return i; },
    onStop: f => stops.push(f), over: () => fin, paused,
    score(v, txt) { hS.textContent = txt != null ? txt : Math.round(v) + '점'; o.live && o.live(Math.round(v)); },
    time(secs, end) {
      let left = (o.dur || secs) * 1000; if (o.maxMs != null) left = Math.min(left, o.maxMs);
      let last = performance.now(), warned = 0;
      const t = () => { const n = performance.now(); if (!paused()) left -= n - last; last = n; const x = Math.max(0, left / 1000); hT.textContent = x.toFixed(1) + '초'; hT.classList.toggle('hot', x <= 5); if (x <= 3 && Math.ceil(x) !== warned && x > 0) { warned = Math.ceil(x); TB.sfx('tick'); } if (x <= 0 && !fin) end(); };
      t(); const i = setInterval(t, 100); IV.push(i);
    },
    done(s, l) { if (fin) return; fin = 1; stopAll(); TB.sfx('end'); o.done(Math.round(s), String(l)); },
    send: p => o.send && o.send(p),
    host: null,
    canvas(extra) {
      ar.innerHTML = TB.goalHtml(g.id) + '<canvas class="cv"></canvas>' + (extra || '');
      const cv = ar.querySelector('canvas'), W = cv.clientWidth, H = cv.clientHeight, d = devicePixelRatio || 1;
      cv.width = W * d; cv.height = H * d; const x = cv.getContext('2d'); x.scale(d, d); return { cv, x, W, H };
    }
  };
  hT.textContent = ''; hS.textContent = '';
  try { g.run(c); TB.sfx('go'); } catch (e) { console.error(e); c.done(0, '오류'); }
  return { stop() { fin = 1; stopAll(); }, host: v => { if (c.host) c.host(v); } };
};

/* 기본 문제 (진행자가 행사마다 바꿀 수 있음) */
TB.WORDS = [{w: '떡볶이', h: '분식'}, {w: '아이스크림', h: '여름 간식'}, {w: '김치찌개', h: '국물 요리'}, {w: '치킨', h: '배달 1위'}, {w: '삼겹살', h: '고기'}, {w: '비빔밥', h: '섞어 먹는 밥'}, {w: '탕후루', h: '과일 간식'}, {w: '마라탕', h: '얼얼한 맛'}, {w: '붕어빵', h: '겨울 간식'}, {w: '편의점', h: '24시간'}, {w: '놀이공원', h: '롤러코스터'}, {w: '수학여행', h: '학교 행사'}, {w: '운동회', h: '청팀 백팀'}, {w: '급식실', h: '점심시간'}, {w: '도서관', h: '책'}, {w: '체육대회', h: '학교 행사'}, {w: '졸업식', h: '꽃다발'}, {w: '방학식', h: '신나는 날'}, {w: '기린', h: '목이 긴 동물'}, {w: '코끼리', h: '코가 긴 동물'}, {w: '고양이', h: '야옹'}, {w: '강아지', h: '멍멍'}, {w: '펭귄', h: '남극'}, {w: '햄스터', h: '작은 반려동물'}, {w: '스마트폰', h: '손 안의 컴퓨터'}, {w: '노트북', h: '들고 다니는 컴퓨터'}, {w: '유튜브', h: '동영상'}, {w: '이어폰', h: '귀'}, {w: '축구', h: '월드컵'}, {w: '농구', h: '덩크슛'}, {w: '야구', h: '홈런'}, {w: '배드민턴', h: '셔틀콕'}, {w: '태권도', h: '우리나라 무술'}, {w: '피아노', h: '건반'}, {w: '기타', h: '줄 여섯 개'}, {w: '무지개', h: '일곱 색깔'}, {w: '눈사람', h: '겨울'}, {w: '크리스마스', h: '산타'}, {w: '생일파티', h: '케이크'}, {w: '롤러코스터', h: '놀이기구'}, {w: '떡국', h: '설날'}, {w: '송편', h: '추석'}, {w: '한강', h: '서울'}, {w: '제주도', h: '섬'}, {w: '독도', h: '우리 땅'}, {w: '세종대왕', h: '한글'}, {w: '이순신', h: '거북선'}, {w: '짜장면', h: '중국집'}, {w: '라면', h: '꼬불꼬불'}, {w: '김밥', h: '소풍'}];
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

/* 28종. cat=유형, kind=자동 편성용 성격(warm 몸풀기, speed 순발력, brain 두뇌, team 협동, all 전체참여, tense 긴장감), est=예상 분(설명 포함), lv=난이도 사용 여부 */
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
{ id: 'shake', n: '흔들흔들', cat: '센서', icon: 'wave', kind: 'warm', est: 3, dur: 10, d: '폰을 꽉 쥐고 **힘껏 흔든 횟수** 대결! (센서가 없으면 버튼 연타)', run(c) {
  let n = 0, arm = 1, got = 0, w = 0; const th = [18, 21, 24][c.lv - 1], dur = c.D || 10;
  const m = TB.shell(c, `폰을 <b style="color:#ffd23f">꽉 쥐고 위아래로</b> 힘껏 흔들어요 · 한 번 흔들 때마다 1회`,
    `<div class="gs-big" id="v">0</div>
     <div id="ch" style="width:min(50vw,210px);aspect-ratio:1;transform-origin:50% 90%"><svg viewBox="0 0 120 120" width="100%" height="100%" aria-hidden="true"><ellipse cx="60" cy="112" rx="34" ry="6" fill="#0005"/><path id="bd" d="M60 14c30 0 46 24 46 52s-18 42-46 42-46-14-46-42 16-52 46-52z" fill="#2fd18b"/><circle cx="44" cy="56" r="9" fill="#fff"/><circle cx="76" cy="56" r="9" fill="#fff"/><circle id="e1" cx="45" cy="57" r="4.5" fill="#16141d"/><circle id="e2" cx="77" cy="57" r="4.5" fill="#16141d"/><path id="mo" d="M48 78q12 10 24 0" stroke="#16141d" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="34" cy="72" r="5" fill="#ff7aa8aa"/><circle cx="86" cy="72" r="5" fill="#ff7aa8aa"/></svg></div>
     <div class="gs-meter" aria-hidden="true"><i id="pw"></i></div><div class="gs-sub" id="m">흔드는 힘</div>
     <button id="alt" class="pri" hidden style="min-height:84px;width:min(80vw,320px);font:400 26px 'Black Han Sans'">👊 여기를 연타!</button>`);
  const ch = c.$('#ch'), BC = ['#2fd18b', '#25c7e8', '#3d8bff', '#b36bff', '#ff4fa3', '#ff7a1a', '#ffd23f'];
  const up = () => { c.score(n, n + '회'); c.$('#v').textContent = n; w = Math.min(28, w + 9); c.$('#bd').setAttribute('fill', BC[Math.floor(n / 10) % BC.length]); c.$('#mo').setAttribute('d', n % 2 ? 'M46 76q14 16 28 0' : 'M48 78q12 10 24 0'); if (n % 10 === 0) c.fb(`${n}회! 색이 바뀌었어요`, 'gold'); };
  let ph = 0; c.every(() => { ph += .9; w *= .9; c.$('#pw').style.width = Math.min(100, w / 28 * 100) + '%'; if (TB.calm) return; ch.style.transform = `rotate(${Math.sin(ph) * w}deg) translateY(${-Math.abs(Math.sin(ph)) * w * .6}px)`; const o = Math.sin(ph * 1.7) * w * .12; c.$('#e1').setAttribute('cx', 45 + o); c.$('#e2').setAttribute('cx', 77 + o); }, 30);
  const h = e => { if (c.paused()) return; const a = e.accelerationIncludingGravity; if (!a || a.x == null) return; got = 1; const mg = Math.hypot(a.x, a.y, a.z); if (arm && mg > th) { arm = 0; n++; up(); } else if (mg < 13) arm = 1; };
  addEventListener('devicemotion', h); c.onStop(() => removeEventListener('devicemotion', h));
  c.after(() => { if (!got && !c.over()) { const b = c.$('#alt'); b.hidden = false; c.fb('흔들기 센서가 꺼져 있어요 → 버튼을 연타!', ''); b.onpointerdown = e => { e.preventDefault(); if (!c.paused()) { n++; up(); } }; } }, 1500);
  c.time(dur, () => c.done(n, n + '회'));
} },
{ id: 'rub', n: '문질문질', cat: '순발력', icon: 'wave', kind: 'warm', est: 3, dur: 10, d: '손가락으로 화면을 **좌우로 빠르게 문지르면** 선 위의 공이 따라 움직여요. **양 끝을 찍고 돌아오면 1왕복!**', run(c) {
  let n = 0, half = 0, lastEnd = -1, tx = null, kx = 0, flash = [0, 0], trail = [], lastTrip = 0, streak = 0; const dur = c.D || 10;
  TB.shell(c, `공을 <b style="color:#ffd23f">왼쪽 끝 ↔ 오른쪽 끝</b>까지 쭉쭉 문질러요 · 양 끝을 찍고 돌아오면 1왕복`,
    `<div class="gs-big" id="v">0</div><div class="gs-sub" style="margin-top:-6px">왕복</div><canvas id="rcv" class="cv" style="width:100%;height:30vh;min-height:170px;touch-action:none;display:block"></canvas>`);
  const cv = c.$('#rcv'), d0 = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; cv.width = W * d0; cv.height = H * d0; const x = cv.getContext('2d'); x.scale(d0, d0);
  const stopT = e => { if (e.cancelable) e.preventDefault(); }; c.ar.addEventListener('touchstart', stopT, { passive: false }); c.ar.addEventListener('touchmove', stopT, { passive: false }); c.onStop(() => { c.ar.removeEventListener('touchstart', stopT); c.ar.removeEventListener('touchmove', stopT); });
  const L = W * [.14, .12, .1][c.lv - 1], R = W - L, Y = H * .5, ez = W * .05; kx = W / 2;
  const fx = e => { const r = cv.getBoundingClientRect(); return Math.max(L, Math.min(R, e.clientX - r.left)); };
  cv.onpointerdown = e => { tx = fx(e); try { cv.setPointerCapture(e.pointerId); } catch (er) {} };
  cv.onpointermove = e => { if (tx === null || c.paused()) return; tx = fx(e); };
  cv.onpointerup = cv.onpointercancel = () => { tx = null; };
  c.every(() => {
    if (tx !== null && !c.paused()) kx += (tx - kx) * .6;
    const end = kx <= L + ez ? 0 : kx >= R - ez ? 1 : -1;
    if (end >= 0 && end !== lastEnd) { if (lastEnd >= 0) { half++; if (half % 2 === 0) { n++; const t = performance.now(); streak = t - lastTrip < 700 ? streak + 1 : 1; lastTrip = t; c.score(n, n + '왕복'); c.$('#v').textContent = n; if (streak && streak % 5 === 0) c.fb(`🔥 ${streak}연속 쾌속 왕복!`, 'gold'); } } lastEnd = end; flash[end] = 10; }
    trail.push(kx); if (trail.length > 10) trail.shift();
    x.clearRect(0, 0, W, H); x.lineCap = 'round'; x.strokeStyle = '#3a3550'; x.lineWidth = 18; x.beginPath(); x.moveTo(L, Y); x.lineTo(R, Y); x.stroke();
    [L, R].forEach((ex, i) => { flash[i] = Math.max(0, flash[i] - 1); x.fillStyle = flash[i] ? '#2fd18b' : (i === lastEnd ? '#ffd23f' : '#5a5470'); x.beginPath(); x.arc(ex, Y, 24 + flash[i], 0, 7); x.fill(); x.fillStyle = '#16141d'; x.font = '800 13px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(i ? '끝' : '끝', ex, Y); });
    if (!TB.calm) trail.forEach((t2, i) => { x.fillStyle = `rgba(255,79,163,${i / trail.length * .35})`; x.beginPath(); x.arc(t2, Y, 26, 0, 7); x.fill(); });
    x.fillStyle = '#ff4fa3'; x.beginPath(); x.arc(kx, Y, 30, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 4; x.stroke();
    x.fillStyle = '#fff'; x.beginPath(); x.arc(kx - 8, Y - 6, 5, 0, 7); x.arc(kx + 8, Y - 6, 5, 0, 7); x.fill();
    x.fillStyle = '#a59fba'; x.font = '800 15px "Gothic A1",sans-serif'; x.textAlign = 'center'; x.fillText(tx === null ? '👆 손가락을 대고 좌우로 쓱쓱!' : '양 끝까지 쭉쭉!', W / 2, H * .88);
  }, 16);
  c.time(dur, () => c.done(n, n + '왕복'));
} },
{ id: 'mole', n: '두더지', cat: '순발력', icon: 'tap', kind: 'speed', est: 3, dur: 20, d: '튀어나오는 **두더지를 빠르게 잡기!** 갈색 두더지 +1, **금빛 두더지 +2**, **폭탄 두더지는 누르면 -2**. 갈수록 **빨라지고 여러 마리**가 나와요. 빈 구멍은 눌러도 괜찮아요', run(c) {
  let n = 0, k = 0, combo = 0; const base = [560, 460, 380][c.lv - 1], dur = c.D || 20, t0 = performance.now();
  TB.shell(c, `<b>갈색 +1</b> · <b style="color:#ffd23f">금빛 +2</b> · <b style="color:#ff5a5f">폭탄은 누르지 마세요 -2</b>`,
    `<div class="gs-sub" id="m">속도 1단계</div><div class="cells c3" id="hb" style="width:100%;position:relative">${'<button class="hole" aria-label="구멍"><i class="mole"></i></button>'.repeat(9)}</div>`);
  const hb = c.$('#hb'), hs = [...c.ar.querySelectorAll('.hole')];
  const pt = (h, t, col) => { const r = h.getBoundingClientRect(), b = hb.getBoundingClientRect(); c.float(hb, r.left - b.left + r.width / 2 - 14, r.top - b.top + 4, t, col); };
  hs.forEach(h => h.onpointerdown = e => {
    e.preventDefault(); if (c.paused()) return;
    if (!h.classList.contains('up')) { h.classList.add('shake'); setTimeout(() => h.classList.remove('shake'), 220); return; }   // 빈 구멍: 감점 없음
    const kind = h.dataset.k; h.classList.remove('up'); h.classList.add('hit'); setTimeout(() => h.classList.remove('hit'), 150);
    if (kind === 'b') { n -= 2; combo = 0; pt(h, '-2', '#ff5a5f'); c.fb('💣 폭탄! -2', 'bad'); navigator.vibrate && navigator.vibrate(120); TB.tone(150, .25); }
    else { const v = kind === 'g' ? 2 : 1; n += v; combo++; pt(h, '+' + v, kind === 'g' ? '#ffd23f' : '#2fd18b'); TB.tone(kind === 'g' ? 1200 : 880, .06);
      if (combo % 5 === 0) { n += 1; c.fb(`🔥 ${combo}연속! 보너스 +1`, 'gold'); } else if (kind === 'g') c.fb('✨ 금빛 두더지 +2', 'gold'); }
    c.score(n, n + '점');
  });
  const pop = ms => { const free = hs.filter(h => !h.classList.contains('up')); if (!free.length) return; const h = free[c.ri(free.length)], late = performance.now() - t0 > 5000, r = c.r();
    h.dataset.k = late && r < .14 ? 'b' : r > .86 ? 'g' : 'n'; h.classList.add('up'); c.after(() => { if (h.classList.contains('up') && h.dataset.k !== 'b') combo = 0; h.classList.remove('up'); }, ms * 1.15 + 160); };
  const tick = () => { if (c.over()) return; if (c.paused()) { c.after(tick, 150); return; } k++; const cnt = k <= 12 ? 1 : k <= 26 ? 2 : 3, ms = Math.max(cnt > 1 ? 340 : 240, base * Math.pow(.96, k)); for (let i = 0; i < cnt; i++) pop(ms); c.$('#m').textContent = `속도 ${1 + Math.floor(k / 8)}단계 · 한 번에 ${cnt}마리`; c.after(tick, ms); };
  c.after(tick, 300); c.time(dur, () => c.done(n, n + '점'));
} },
{ id: 'rps', n: '가위바위보', cat: '두뇌', icon: 'brain', kind: 'speed', est: 3, dur: 25, d: '화면 속 손과 **지시(이겨라·져라·비겨라)**를 보고 **제한 시간 안에** 내기! 틀리거나 **늦으면 -1점**, 점수가 **마이너스**도 돼요. 점점 빨라져요', run(c) {
  const Hn = ['가위', '바위', '보']; let s = 0, cpu = 0, ord = 0, st = 0, k = 0, lock = 1, dl = 0, lim = 0; const dur = c.D || 25;
  TB.shell(c, `위의 손을 보고 <b style="color:#ffd23f">지시대로</b> 내요 · 맞히면 +1, 틀리거나 늦으면 -1 · 5연속마다 +2`,
    `<div class="bt sm" id="o" style="font-size:clamp(34px,10vw,56px)"></div><div style="position:relative;width:100%;display:grid;place-items:center"><div id="h" style="width:min(40vw,160px);aspect-ratio:1"></div><span class="gs-badge" id="stb" hidden></span></div>
     <div class="gs-meter" aria-hidden="true"><i id="bar" style="width:100%;transition:none;background:#ffd23f"></i></div>
     <div class="opts three" id="op" style="width:100%">${Hn.map((h, i) => `<button data-i="${i}" aria-label="${h}" style="min-height:100px;padding:6px;background:#262233;display:grid;place-items:center;gap:2px"><span style="width:58px;height:58px">${TB.hand(i)}</span><small style="font:400 18px 'Black Han Sans';color:#fff">${h}</small></button>`).join('')}</div>`);
  const q = () => { k++; cpu = c.ri(3); ord = c.ri(3); c.$('#h').innerHTML = TB.hand(cpu); const o = c.$('#o'); o.textContent = ['이겨라!', '져라!', '비겨라!'][ord]; o.style.color = ['#ff5a5f', '#3d8bff', '#ffb020'][ord]; lim = Math.max([700, 600, 520][c.lv - 1], [2600, 2200, 1900][c.lv - 1] * Math.pow(.95, k)); dl = lim; lock = 0; };
  const stb = () => { const b = c.$('#stb'); b.hidden = st < 2; b.textContent = `🔥 ${st}연속`; };
  const judge = i => { lock = 1; if (i < 0) { s--; st = 0; c.fb('⏰ 늦었어요! -1', 'bad'); } else { const res = (i - cpu + 3) % 3; if ([1, 2, 0][ord] === res) { s++; st++; if (st % 5 === 0) { s += 2; c.fb(`🔥 ${st}연속! +2 보너스`, 'gold'); } else c.fb('정답! +1', 'good'); } else { s--; st = 0; c.fb('땡! -1', 'bad'); navigator.vibrate && navigator.vibrate(80); } } stb(); c.score(s, s + '점'); c.after(q, 380); };
  c.$('#op').onpointerdown = e => { const b = e.target.closest('button'); if (!b || lock || c.paused()) return; judge(+b.dataset.i); };
  let last = performance.now();
  c.every(() => { const nw = performance.now(), dt = nw - last; last = nw; if (lock || c.paused()) return; dl -= dt; const b = c.$('#bar'); b.style.width = Math.max(0, dl / lim * 100) + '%'; b.style.background = dl < lim * .3 ? '#ff5a5f' : '#ffd23f'; if (dl <= 0) judge(-1); }, 30);
  q(); c.time(dur, () => c.done(s, s + '점'));
} },
{ id: 'piano', n: '피아노', u: '음', cat: '두뇌', icon: 'music', kind: 'brain', est: 4, dur: 90, d: '건반이 울린 **순서를 기억해 그대로 누르기**. 건반을 누르면 **피아노 소리**가 나요 (무음 모드는 꺼 주세요). 단계마다 **더 빠르게** 연주돼요. 틀리면 끝!', run(c) {
  const nk = [5, 6, 7][c.lv - 1], F = [262, 294, 330, 349, 392, 440, 494], K = ['#ff5a5f', '#ff7a1a', '#ffb020', '#2fd18b', '#25c7e8', '#3d8bff', '#b36bff'], NM = ['도', '레', '미', '파', '솔', '라', '시']; let seq = [c.ri(nk)], k = 0, lock = 1;
  TB.shell(c, `<b style="color:#ffd23f">먼저 잘 듣고</b> → 불이 들어온 순서대로 똑같이 눌러요 · 틀리면 끝`,
    `<div class="gs-big" id="v">0</div><div class="gs-sub" id="m" style="margin-top:-6px">음 성공</div>
     <div id="dots" style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;min-height:16px"></div>
     <div class="keys" style="width:100%;grid-template-columns:repeat(${nk},1fr)">${F.slice(0, nk).map((f, i) => `<button data-i="${i}" style="--k:${K[i]};display:flex;align-items:flex-end;justify-content:center;padding-bottom:10px;font:800 15px 'Gothic A1';color:#16141d99" aria-label="${NM[i]}">${NM[i]}</button>`).join('')}</div>`);
  const bs = [...c.ar.querySelectorAll('.keys button')];
  const dots = (on, col) => { c.$('#dots').innerHTML = seq.map((v, j) => `<i style="width:14px;height:14px;border-radius:50%;background:${j < on ? (col || K[v]) : '#3a3550'}"></i>`).join(''); };
  const lit = (i, ms) => { bs[i].classList.add('lit'); TB.piano(F[i], Math.max(.35, Math.min(.7, ms / 600))); c.after(() => bs[i].classList.remove('lit'), ms); };
  const end = () => c.done(Math.max(0, seq.length - 1), Math.max(0, seq.length - 1) + '음 성공');
  const round = () => { seq.push(c.ri(nk)); k = 0; lock = 1; const gap = Math.max(170, 470 - seq.length * 28); c.fb(`👂 ${seq.length}음을 잘 들어요`, ''); dots(0);
    seq.forEach((v, j) => c.after(() => { lit(v, gap * .7); dots(j + 1); }, 500 + j * gap)); c.after(() => { lock = 0; dots(0); c.fb('👉 이제 따라 치세요!', 'good'); }, 500 + seq.length * gap); };
  bs.forEach((b, i) => b.onpointerdown = () => { TB.unlock(); if (c.paused()) return; if (lock) { TB.piano(F[i], .3); return; } lit(i, 160);
    if (i === seq[k]) { k++; dots(k, '#2fd18b'); if (k === seq.length) { lock = 1; const v = seq.length; c.score(v, v + '음'); c.$('#v').textContent = v; c.fb(v % 5 === 0 ? `🎉 ${v}음 돌파!` : '정답! 한 음 더 늘어나요', v % 5 === 0 ? 'gold' : 'good'); c.after(round, 650); } }
    else { lock = 1; bs[seq[k]].classList.add('lit'); c.fb(`앗! 정답은 ${NM[seq[k]]}였어요`, 'bad'); c.after(end, 900); } });
  c.time(90, end); round();
} },
{ id: 'ten', n: '7초를 멈춰라', cat: '감각', icon: 'clock', kind: 'warm', est: 3, dur: 40, d: '시작을 누르고 **정확히 7초에 멈춰!** 기회는 **3번**, 가장 정확한 기록이 점수. 시계는 금방 사라져요', run(c) {
  let t0 = 0, st = 0, iv = null; const tries = [], hide = [3, 2, 1.2][c.lv - 1];
  TB.shell(c, `시작 → 속으로 세다가 <b style="color:#ffd23f">딱 7.00초</b>에 멈춰요 · 기회 3번, 제일 가까운 기록이 점수`,
    `<div class="gs-sub" id="k" style="color:#ffd23f">기회 3번 중 1번째</div>
     <div style="position:relative;width:min(62vw,240px);aspect-ratio:1"><svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true"><circle cx="50" cy="50" r="44" fill="#1f1b2c" stroke="#3a3550" stroke-width="6"/><circle id="ring" cx="50" cy="50" r="44" fill="none" stroke="#ffd23f" stroke-width="6" stroke-linecap="round" stroke-dasharray="276.5" stroke-dashoffset="276.5" transform="rotate(-90 50 50)"/><line x1="50" y1="2" x2="50" y2="12" stroke="#2fd18b" stroke-width="3" transform="rotate(${7 / 10 * 360} 50 50)"/></svg>
       <div class="gs-big" id="t" style="position:absolute;inset:0;display:grid;place-items:center;font-size:clamp(40px,13vw,64px)">0.00</div></div>
     <button class="pri" id="b" style="min-height:96px;width:min(84vw,340px);font:400 34px 'Black Han Sans'">시작</button>
     <div id="h" style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap"></div>`);
  const best = () => tries.reduce((a, b) => Math.abs(b - 7) < Math.abs(a - 7) ? b : a, tries[0]);
  const fin = () => { if (!tries.length) { c.done(0, '기록 없음'); return; } const b = best(), d = Math.abs(b - 7); c.done(Math.max(0, 10000 - d * 1000), `최고 ${b.toFixed(2)}초 (오차 ${d.toFixed(2)})`); };
  const ring = s => c.$('#ring').setAttribute('stroke-dashoffset', 276.5 * (1 - Math.min(1, s / 10)));
  const chip = () => { const bi = tries.indexOf(best()); c.$('#h').innerHTML = tries.map((v, i) => `<span class="gs-badge" style="position:static;${i === bi ? 'background:#ffd23f;color:#16141d' : ''}">${i + 1}회 ${v.toFixed(2)}초</span>`).join(''); };
  c.$('#b').onpointerdown = () => {
    if (c.paused()) return;
    if (st === 0) { st = 1; t0 = performance.now(); c.$('#b').textContent = '멈춰!'; c.fb(`${hide}초 뒤에 시계가 사라져요`, ''); iv = c.every(() => { if (st !== 1) return; const s = (performance.now() - t0) / 1000; const sh = s < hide; c.$('#t').textContent = sh ? s.toFixed(2) : '?.??'; ring(sh ? s : 0); }, 30); }
    else if (st === 1) {
      st = 2; clearInterval(iv); const s = (performance.now() - t0) / 1000, d = Math.abs(s - 7); tries.push(s); c.$('#t').textContent = s.toFixed(2); ring(s); chip();
      c.fb(d < .1 ? `🎯 완벽해요! 오차 ${d.toFixed(2)}초` : d < .5 ? `아깝다! ${s < 7 ? '조금 빨랐어요' : '조금 늦었어요'} (오차 ${d.toFixed(2)})` : s < 7 ? `너무 빨라요 (오차 ${d.toFixed(2)})` : `너무 늦었어요 (오차 ${d.toFixed(2)})`, d < .1 ? 'gold' : d < .5 ? 'good' : 'bad');
      const bd = Math.abs(best() - 7); c.score(Math.max(0, 10000 - bd * 1000), `오차 ${bd.toFixed(2)}`);
      if (tries.length >= 3) { c.$('#b').textContent = '끝!'; c.after(fin, 1200); return; }
      c.$('#b').textContent = '잠깐…'; c.after(() => { st = 0; c.$('#b').textContent = '시작'; c.$('#k').textContent = `기회 3번 중 ${tries.length + 1}번째`; c.$('#t').textContent = '0.00'; ring(0); }, 1400);
    }
  };
  c.time(40, fin);
} },
{ id: 'beat', n: '박자왕', u: '점', cat: '리듬', icon: 'music', kind: 'all', est: 3, dur: 20, d: '**두 손으로 하는 리듬게임!** 왼쪽·오른쪽 줄의 음표가 **노란 선에 닿는 순간** 그쪽 화면을 탭. **빠른 박자로 시작해서 점점 더 빨라져요**', run(c) {
  const bpm = [[124, 132], [140, 150], [158, 170]][c.lv - 1][c.ri(2)], b = 60 / bpm, N = [];
  for (let t = 1.2; t < 18.6;) { const lane = c.ri(2); N.push({ t, l: lane, h: 0, m: 0 }); if (t > 6 && c.r() < .12 * c.lv) N.push({ t, l: 1 - lane, h: 0, m: 0 }); const f = Math.max(.5, 1 - t * .028); t += b * (c.r() < .35 ? .5 : 1) * f * (c.lv === 1 ? 1.1 : 1); }
  const { cv, x, W, H } = c.canvas('<div class="row" style="justify-content:center"><span class="msg" id="j">&nbsp;</span></div>'); cv.style.touchAction = 'none';
  let lat = 0; try { lat = (TB.ac && (TB.ac.outputLatency || TB.ac.baseLatency)) || 0; lat += (+localStorage.getItem('stg_lat') || 0) / 1000; } catch (e) {}
  const hy = H - 80, sp = H * 1.05, t0 = performance.now() + 300, LC = ['#ff4fa3', '#25c7e8']; let s = 0, combo = 0, pausedAt = 0, shift = 0, fl = [0, 0], jt = null;
  if (TB.ac && TB.sound) { const a0 = TB.ac.currentTime + .3; N.forEach(n => TB.tone(n.l ? 1046 : 784, .06, a0 + n.t, .14)); }
  const now = () => (performance.now() - t0 - shift) / 1000 - lat;
  c.every(() => {
    const T = now(); x.fillStyle = '#120f1c'; x.fillRect(0, 0, W, H);
    for (let l = 0; l < 2; l++) { x.fillStyle = l ? '#16202c' : '#21162a'; x.fillRect(l * W / 2 + 4, 0, W / 2 - 8, H); if (fl[l] > 0) { x.fillStyle = LC[l] + '44'; x.fillRect(l * W / 2 + 4, 0, W / 2 - 8, H); fl[l]--; } }
    x.fillStyle = '#ffd23f'; x.fillRect(0, hy - 3, W, 6);
    for (const n of N) { if (!n.h && !n.m && T - n.t > .2) { n.m = 1; combo = 0; } if (n.h) continue; const y = hy - (n.t - T) * sp; if (y < -30 || y > H + 30) continue; const cx = n.l ? W * .75 : W * .25; x.fillStyle = n.m ? '#555' : LC[n.l]; x.beginPath(); if (x.roundRect) x.roundRect(cx - W * .17, y - 14, W * .34, 28, 10); else x.rect(cx - W * .17, y - 14, W * .34, 28); x.fill(); }
    x.fillStyle = '#fff'; x.font = '700 18px sans-serif'; x.textAlign = 'left'; x.fillText(combo > 1 ? combo + ' 콤보' : '', 12, 28);
    if (jt && performance.now() - jt.t < 450) { const a = 1 - (performance.now() - jt.t) / 450; x.globalAlpha = a; x.fillStyle = jt.ok ? (jt.p ? '#ffd23f' : '#2fd18b') : '#ff5a5f'; x.font = `400 ${30 + (1 - a) * 10}px "Black Han Sans",sans-serif`; x.textAlign = 'center'; x.fillText(jt.ok ? (jt.p ? '퍼펙트!' : '굿!') : '미스', jt.l ? W * .75 : W * .25, hy - 40 - (1 - a) * 20); x.globalAlpha = 1; }
    if (T < 1) { x.fillStyle = '#ffffffdd'; x.font = '800 16px "Gothic A1",sans-serif'; x.textAlign = 'center'; x.fillText('음표가 노란 선에 닿을 때 그쪽을 탭!', W / 2, hy - 90); }
    x.textAlign = 'center'; x.fillStyle = '#ffffffaa'; x.font = '400 22px "Black Han Sans",sans-serif'; x.fillText('왼손', W * .25, H - 28); x.fillText('오른손', W * .75, H - 28);
  }, 16);
  const pz = setInterval(() => { if (c.paused()) { if (!pausedAt) pausedAt = performance.now(); } else if (pausedAt) { shift += performance.now() - pausedAt; pausedAt = 0; } }, 50); c.onStop(() => clearInterval(pz));
  const hit = l => {
    if (c.paused()) return; const T = now(); let best = null, bd = 9; fl[l] = 6;
    for (const n of N) { if (n.h || n.m || n.l !== l) continue; const d = Math.abs(n.t - T); if (d < bd) { bd = d; best = n; } }
    const j = c.$('#j'); jt = { t: performance.now(), l, ok: !!(best && bd < .17), p: best && bd < .06 }; if (best && bd < .17) { best.h = 1; combo++; const p = (bd < .06 ? 3 : 1) + (combo >= 8 ? 2 : combo >= 4 ? 1 : 0); s += p; c.score(s); j.textContent = (bd < .06 ? '퍼펙트!' : '굿') + (combo >= 4 ? ' 콤보 ' + combo : ''); } else { combo = 0; j.textContent = '미스'; }
  };
  cv.onpointerdown = e => { const r = cv.getBoundingClientRect(); hit(e.clientX - r.left < W / 2 ? 0 : 1); };
  document.onkeydown = e => { const k = e.key.toLowerCase(); if (k === 'f' || k === 'd' || k === 'arrowleft') hit(0); if (k === 'j' || k === 'k' || k === 'arrowright') hit(1); };
  c.time(19, () => c.done(s, s + '점'));
} },
{ id: 'lemon', n: '과일 베기', u: '점', cat: '조작', icon: 'star', kind: 'speed', est: 3, dur: 25, d: '튀어오르는 과일을 **손가락으로 쓱 그어서 베기!** **연속으로 베면 콤보**, 3콤보부터 **보너스 점수**! **폭탄을 베면 -3점**. 점점 많이 올라와요', run(c) {
  const { cv, x, W, H } = c.canvas('<div class="msg" id="m">과일을 쓱 그어 보세요</div>'); cv.style.touchAction = 'none';
  const FR = [['#ff4b3e', '#ffd0c8'], ['#ffcc00', '#fff6c2'], ['#2fd18b', '#dcffe9'], ['#b36bff', '#eedfff'], ['#ff7a1a', '#ffe2c8']], G = H * 1.25;
  let F = [], P = [], trail = [], s = 0, t = 0, acc = 0, last = performance.now(), down = 0, lp = null, ok = 0, boom = 0, flash = 0, combo = 0, lastCut = 0, best = 0, pops = [];
  const spawn = () => { const x0 = W * (.15 + .7 * c.r()), apex = H * (.12 + .3 * c.r()), vy = -Math.sqrt(2 * G * (H + 30 - apex)), bomb = c.r() < Math.min(.28, .08 + t * .008); F.push({ x: x0, y: H + 30, vx: (W / 2 - x0) * (.2 + c.r() * .5), vy, r: Math.min(W, H) * (.055 + c.r() * .02), k: bomb ? -1 : c.ri(FR.length), rot: 0 }); };
  const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const seg = (a, b, p) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)); return Math.hypot(a[0] + u * dx - p[0], a[1] + u * dy - p[1]); };
  cv.onpointerdown = e => { down = 1; lp = pos(e); trail = [[...lp, performance.now()]]; try { cv.setPointerCapture(e.pointerId); } catch (er) {} };
  cv.onpointermove = e => {
    if (!down || c.paused()) return; const p = pos(e); trail.push([...p, performance.now()]);
    for (const f of F) { if (f.cut || seg(lp, p, [f.x, f.y]) > f.r) continue; f.cut = 1; if (f.k < 0) { s -= 3; boom++; flash = 12; combo = 0; c.$('#m').textContent = '펑! -3점 (콤보 끊김)'; } else { const nw2 = performance.now(); combo = nw2 - lastCut < 700 ? combo + 1 : 1; lastCut = nw2; best = Math.max(best, combo); const bonus = combo >= 3 ? Math.min(3, combo - 2) : 0; s += 1 + bonus; ok++; if (ok % 10 === 0) pops.push({ x: W / 2, y: H * .45, t: `🎉 ${ok}개 돌파!`, life: 1.1 }); if (combo >= 2) { c.$('#m').textContent = `${combo}콤보!` + (bonus ? ` 보너스 +${bonus}` : ''); pops.push({ x: f.x, y: f.y, t: `${combo}콤보${bonus ? ' +' + (1 + bonus) : ''}`, life: .9 }); TB.tone(600 + combo * 70, .07, 0, .14); } const ang = Math.atan2(p[1] - lp[1], p[0] - lp[0]) + Math.PI / 2; for (const sg of [-1, 1]) P.push({ x: f.x, y: f.y, vx: f.vx + Math.cos(ang) * sg * 120, vy: f.vy * .3 + Math.sin(ang) * sg * 120 - 80, r: f.r, k: f.k, a: ang + (sg > 0 ? Math.PI : 0), life: 1.2 }); } c.score(s, s + '점'); }
    lp = p;
  };
  cv.onpointerup = cv.onpointercancel = () => { down = 0; };
  c.every(() => {
    const nw = performance.now(), dt = Math.min(.05, (nw - last) / 1000); last = nw; if (c.paused()) return; t += dt; acc += dt;
    if (acc > Math.max(.32, 1.05 - t * .03)) { acc = 0; spawn(); if (t > 8 && c.r() < .4) spawn(); if (t > 16 && c.r() < .4) spawn(); }
    x.fillStyle = flash > 0 ? '#5a1a1a' : '#3b2516'; flash = Math.max(0, flash - 1); x.fillRect(0, 0, W, H);
    x.strokeStyle = '#ffffff10'; x.lineWidth = 2; for (let i = 1; i < 6; i++) { x.beginPath(); x.moveTo(0, H * i / 6); x.lineTo(W, H * i / 6 + 20); x.stroke(); }
    for (const f of F) { f.vy += G * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += dt * 2; if (f.cut) continue;
      if (f.k < 0) { x.fillStyle = '#111'; x.beginPath(); x.arc(f.x, f.y, f.r, 0, 7); x.fill(); x.strokeStyle = '#ff4b3e'; x.lineWidth = 4; x.stroke(); x.fillStyle = '#ff4b3e'; x.font = `900 ${f.r}px sans-serif`; x.textAlign = 'center'; x.fillText('!', f.x, f.y + f.r * .35); }
      else { x.fillStyle = FR[f.k][0]; x.beginPath(); x.arc(f.x, f.y, f.r, 0, 7); x.fill(); x.fillStyle = '#ffffff55'; x.beginPath(); x.arc(f.x - f.r * .35, f.y - f.r * .35, f.r * .3, 0, 7); x.fill(); x.fillStyle = '#2e7d32'; x.fillRect(f.x - 3, f.y - f.r - 8, 6, 10); } }
    F = F.filter(f => !f.cut && f.y < H + 80 || (f.cut && false));
    for (const p of P) { p.vy += G * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = FR[p.k][0]; x.beginPath(); x.arc(0, 0, p.r, 0, Math.PI); x.fill(); x.fillStyle = FR[p.k][1]; x.beginPath(); x.ellipse(0, 1, p.r * .85, p.r * .25, 0, 0, Math.PI * 2); x.fill(); x.restore(); }
    P = P.filter(p => p.life > 0);
    if (combo >= 2) { x.fillStyle = '#16141dcc'; x.beginPath(); if (x.roundRect) x.roundRect(W - 118, 10, 108, 40, 20); else x.rect(W - 118, 10, 108, 40); x.fill(); x.fillStyle = '#ffd23f'; x.font = '400 24px "Black Han Sans",sans-serif'; x.textAlign = 'center'; x.fillText(`🔥 ${combo}콤보`, W - 64, 39); }
    x.fillStyle = '#ffffffcc'; x.font = '800 15px "Gothic A1",sans-serif'; x.textAlign = 'left'; x.fillText(`🍉 ${ok}개 · 최고 ${best}콤보`, 12, 26);
    pops = pops.filter(p => (p.life -= dt) > 0); pops.forEach(p => { p.y -= 60 * dt; x.globalAlpha = Math.min(1, p.life * 2); x.fillStyle = '#ffd23f'; x.font = '400 28px "Black Han Sans",sans-serif'; x.textAlign = 'center'; x.fillText(p.t, p.x, p.y); x.globalAlpha = 1; });
    if (combo && performance.now() - lastCut > 700) combo = 0;
    trail = trail.filter(p => nw - p[2] < 180); if (trail.length > 1) { x.strokeStyle = '#ffffffdd'; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); trail.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.stroke(); }
  }, 16);
  c.time(25, () => c.done(s, `${s}점 (과일 ${ok}·최고 ${best}콤보)`));
} },
{ id: 'react', n: '순간포착', cat: '순발력', icon: 'clock', kind: 'speed', est: 3, dur: 25, d: '색이 계속 바뀌어요. **초록색일 때만 탭!** 다른 색에서 누르면 **-1점**. 점점 빨라져요', run(c) {
  const C = [['초록', '#2fd18b'], ['노랑', '#ffcc00'], ['빨강', '#ff4b3e'], ['파랑', '#3d8bff']]; let s = 0, cur = 1, got = 0, k = 0, hit = 0, miss = 0, st = 0, shown = 0;
  TB.shell(c, `판이 <b style="color:#2fd18b">초록색</b>일 때만 한 번 탭! · 다른 색에서 누르면 -1 · 5연속마다 +1`,
    `<div class="pad" id="p" style="width:100%;flex:1;min-height:44vh;border-radius:24px;display:grid;place-items:center;border:6px solid #fff2;position:relative;touch-action:manipulation"><div id="pl" style="font:400 clamp(40px,12vw,72px) 'Black Han Sans';color:#fff;text-shadow:0 3px 0 #0004;pointer-events:none"></div><span class="gs-badge" id="stb" hidden></span></div>
     <div class="gs-sub" id="m">점수 0</div>`);
  const p = c.$('#p'), pl = c.$('#pl');
  const stb = () => { const b = c.$('#stb'); b.hidden = st < 2; b.textContent = `🔥 ${st}연속`; };
  const step = () => { if (c.over()) return; if (c.paused()) { c.after(step, 150); return; }
    if (cur === 0 && !got && shown) { st = 0; stb(); c.fb('초록을 놓쳤어요', ''); }
    k++; let nx = c.r() < .36 ? 0 : 1 + c.ri(3); if (nx === cur) nx = (nx + 1 + c.ri(3)) % 4; cur = nx; got = 0; shown = 1; p.style.background = C[cur][1]; pl.textContent = cur === 0 ? '지금!' : C[cur][0]; p.style.borderColor = cur === 0 ? '#fff' : '#fff2';
    c.after(step, Math.max(340, [1350, 1200, 1050][c.lv - 1] * Math.pow(.965, k))); };
  p.onpointerdown = e => { e.preventDefault(); if (c.paused()) return; const r = p.getBoundingClientRect();
    if (cur === 0 && !got) { got = 1; s++; hit++; st++; let t = '+1'; if (st % 5 === 0) { s++; t = '+2'; c.fb(`🔥 ${st}연속! 보너스 +1`, 'gold'); } else c.fb('좋아요!', 'good'); c.float(p, e.clientX - r.left - 14, e.clientY - r.top - 20, t, '#fff'); TB.tone(880, .06); }
    else { s--; miss++; st = 0; c.float(p, e.clientX - r.left - 14, e.clientY - r.top - 20, '-1', '#16141d'); c.fb(cur === 0 ? '한 번만 눌러요!' : C[cur][0] + '은 안 돼요! -1', 'bad'); p.classList.remove('shake'); void p.offsetWidth; p.classList.add('shake'); navigator.vibrate && navigator.vibrate(60); }
    stb(); c.score(s, s + '점'); c.$('#m').textContent = `점수 ${s} · 성공 ${hit} · 실수 ${miss}`; };
  step(); c.time(25, () => c.done(s, `${s}점 (성공 ${hit}·실수 ${miss})`));
} },
{ id: 'tower', n: '탑 쌓기', cat: '조작', icon: 'grid', kind: 'tense', est: 4, dur: 60, u: '층', d: '움직이는 블록을 **타이밍 맞춰 탭!** 아래 블록 밖으로 **삐져나온 부분은 잘려 나가서** 블록이 점점 작아져요. **완전히 빗나가면 와르르!** 딱 맞추면 조금 다시 커지고, **퍼펙트 3연속부터는 더 많이** 커져요. **높이 쌓은 층수**가 기록!', run(c) {
  const { cv, x, W, H } = c.canvas('<div class="msg" id="m">화면을 탭하면 블록이 떨어져요</div>'); const bh = Math.max(20, Math.min(30, H / 18)), bw0 = W * [.5, .44, .38][c.lv - 1];
  let pst = 0, st = [{ x: (W - bw0) / 2, w: bw0 }], mv = { x: 0, d: 1, w: bw0 }, sp = [2.4, 3, 3.6][c.lv - 1], over = 0, s = 0, perf = 0, chips = [], fall = null, camY = 0, flash = 0;
  const draw = () => {
    x.fillStyle = '#1d1930'; x.fillRect(0, 0, W, H); const want = Math.max(0, (st.length + 4) * bh - H * .7); camY += (want - camY) * .12;
    x.fillStyle = '#3a3550'; x.fillRect(0, H - 6 + camY, W, 6);
    st.forEach((b, i) => { const y = H - (i + 1) * bh + camY; if (y > H + bh) return; x.fillStyle = TB.COLS[i % 12]; x.fillRect(b.x, y, b.w, bh - 2); x.fillStyle = '#ffffff2a'; x.fillRect(b.x, y, b.w, 4); });
    chips = chips.filter(p => p.y < H + 60); chips.forEach(p => { p.v += .5; p.y += p.v; p.a += p.r; x.save(); x.translate(p.x + p.w / 2, p.y + bh / 2); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.w / 2, -bh / 2, p.w, bh - 2); x.restore(); });
    if (fall) { fall.v += .6; fall.y += fall.v; fall.a += fall.r; x.save(); x.translate(fall.x + fall.w / 2, fall.y + bh / 2); x.rotate(fall.a); x.fillStyle = fall.c; x.fillRect(-fall.w / 2, -bh / 2, fall.w, bh - 2); x.restore(); }
    for (let f = 5; f < st.length + 6; f += 5) { const yy = H - f * bh + camY; if (yy < 0 || yy > H) continue; x.strokeStyle = '#ffffff22'; x.setLineDash([6, 6]); x.beginPath(); x.moveTo(0, yy); x.lineTo(W, yy); x.stroke(); x.setLineDash([]); x.fillStyle = '#ffffff66'; x.font = '800 12px "Gothic A1",sans-serif'; x.textAlign = 'right'; x.fillText(f + '층', W - 8, yy - 4); }
    if (!over && !TB.calm) { const tp = st[st.length - 1], yb = H - st.length * bh + camY; x.fillStyle = '#ffffff10'; x.fillRect(tp.x, yb - bh * 2.4, tp.w, bh * 2.4); x.strokeStyle = '#ffd23f55'; x.setLineDash([4, 4]); x.strokeRect(tp.x, yb - bh * 2.4, tp.w, bh * 2.4); x.setLineDash([]); }
    if (pst >= 2 && !over) { x.fillStyle = '#ffd23f'; x.font = '400 20px "Black Han Sans",sans-serif'; x.textAlign = 'right'; x.fillText(`✨ 퍼펙트 ${pst}연속`, W - 12, 30); }
    if (!over) { const y = H - (st.length + 1) * bh + camY - bh * 1.2; x.fillStyle = TB.COLS[st.length % 12]; x.fillRect(mv.x, y, mv.w, bh - 2); }
    if (flash > 0) { x.fillStyle = `rgba(255,210,63,${flash / 20})`; x.fillRect(0, 0, W, H); flash--; }
    x.fillStyle = '#fff'; x.font = '400 22px "Black Han Sans",sans-serif'; x.textAlign = 'left'; x.fillText((st.length - 1) + '층', 12, 30);
  };
  const fin = lab => { over = 2; c.done(s, lab); };
  c.every(() => { if (fall && fall.y > H + 40) { fall = null; fin((st.length - 1) + '층 (와르르)' + (perf ? ` · 퍼펙트 ${perf}` : '')); } if (over === 2) return;
    if (!over && !c.paused()) { mv.x += mv.d * sp; if (mv.x < 0) { mv.x = 0; mv.d = 1; } if (mv.x + mv.w > W) { mv.x = W - mv.w; mv.d = -1; } } draw(); }, 16);
  cv.onpointerdown = () => {
    if (over || c.paused()) return; const t = st[st.length - 1], col = TB.COLS[st.length % 12];
    const l = Math.max(mv.x, t.x), r = Math.min(mv.x + mv.w, t.x + t.w), ov = r - l;
    if (ov <= 2) { over = 1; fall = { x: mv.x, y: H - (st.length + 1) * bh + camY - bh * 1.2, w: mv.w, v: 0, a: 0, r: (mv.x < t.x ? -1 : 1) * .06, c: col }; c.$('#m').textContent = '와르르! 완전히 빗나갔어요'; TB.tone(160, .3); return; }
    let nx = l, nw = ov;
    if (Math.abs(mv.x - t.x) < Math.max(6, t.w * .05)) { nx = t.x; pst++; nw = Math.min(bw0, t.w + (pst >= 3 ? 12 : 6)); perf++; flash = 8; c.$('#m').textContent = pst >= 3 ? `✨ 퍼펙트 ${pst}연속! 블록이 많이 커졌어요` : '퍼펙트! 블록이 조금 커졌어요'; TB.tone(990 + pst * 60, .1); }
    else { const cutX = mv.x < t.x ? mv.x : r, cutW = mv.w - ov; chips.push({ x: cutX, y: H - (st.length + 1) * bh + camY, w: cutW, v: 0, a: 0, r: (mv.x < t.x ? -1 : 1) * .05, c: col }); pst = 0; c.$('#m').textContent = nw / bw0 < .3 ? `조심! 블록이 많이 작아졌어요 (${Math.round(nw / bw0 * 100)}%)` : `잘려 나감! 남은 폭 ${Math.round(nw / bw0 * 100)}%`; TB.tone(520, .06); }
    st.push({ x: nx, w: nw }); s = st.length - 1; c.score(s, s + '층'); if (s % 10 === 0) { flash = 14; c.$('#m').textContent = `🎉 ${s}층 돌파!`; }
    sp = Math.min(9, sp + .2 + (st.length > 15 ? .1 : 0)); const fromL = c.ri(2); mv = { x: fromL ? 0 : W - nw, d: fromL ? 1 : -1, w: nw };
  };
  c.time(60, () => { if (!fall && over !== 2) fin((st.length - 1) + '층' + (perf ? ` · 퍼펙트 ${perf}` : '')); }); draw();
} },
{ id: 'lines', n: '줄 지우기', u: '점', cat: '두뇌', icon: 'grid', kind: 'brain', est: 4, dur: 90, d: '떨어지는 블록을 **◀ ▶로 옮기고 ⟳로 돌려서** 가로줄을 꽉 채우면 지워져요. **판을 톡 누르면 바로 떨어져요**. **12초마다 속도가 올라가요**. 꼭대기까지 쌓이면 끝!', run(c) {
  const CW = 10, CH = 20, B = Array(CW * CH).fill(0), SH = [[[0, 1], [1, 1], [2, 1], [3, 1]], [[0, 0], [1, 0], [0, 1], [1, 1]], [[1, 0], [0, 1], [1, 1], [2, 1]], [[0, 0], [0, 1], [1, 1], [2, 1]], [[2, 0], [0, 1], [1, 1], [2, 1]], [[1, 0], [2, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [1, 1], [2, 1]]], COL = ['#25c7e8', '#ffd23f', '#b36bff', '#3d8bff', '#ff7a1a', '#2fd18b', '#ff5a5f'];
  let clr = null, bag = [], cur = null, s = 0, lines = 0, t = 0, fallAcc = 0, last = performance.now(), dead = 0;
  c.ar.innerHTML = TB.goalHtml('lines') + '<div class="msg" id="m">지운 줄 0개 · 속도 1단계</div><canvas id="tc" style="flex:none;background:#0d0b16;border-radius:10px;display:block;cursor:pointer"></canvas><div class="msg" style="font-size:13px;margin:-6px auto 0">판을 톡 누르면 바로 떨어져요</div><div class="row" style="gap:10px;justify-content:center"><button data-k="L" style="min-width:76px;min-height:64px;font-size:30px">◀</button><button data-k="U" style="min-width:96px;min-height:64px;font-size:30px;background:#b36bff;color:#fff">⟳ 돌리기</button><button data-k="R" style="min-width:76px;min-height:64px;font-size:30px">▶</button></div>';
  const cv = c.$('#tc'), dpr = devicePixelRatio || 1; const cw = Math.floor(Math.min(innerWidth * .62, innerHeight * .27, 250) / 10) * 10, chh = cw * 2; cv.style.width = cw + 'px'; cv.style.height = chh + 'px'; cv.width = cw * dpr; cv.height = chh * dpr; const x = cv.getContext('2d'); x.scale(dpr, dpr); const cs = cw / CW;
  const next = () => { if (!bag.length) bag = c.shuf([0, 1, 2, 3, 4, 5, 6]); const k = bag.pop(); cur = { k, p: SH[k].map(q => [...q]), x: 3, y: 0 }; if (!ok(cur.p, cur.x, cur.y)) { dead = 1; c.done(s, `${s}점 (${lines}줄)`); } };
  const ok = (p, ox, oy) => p.every(([a, b]) => { const X = ox + a, Y = oy + b; return X >= 0 && X < CW && Y < CH && (Y < 0 || !B[Y * CW + X]); });
  const rot = () => { if (cur.k === 1) return; const r = cur.p.map(([a, b]) => [2 - b, a]); for (const dx of [0, -1, 1, -2, 2]) if (ok(r, cur.x + dx, cur.y)) { cur.p = r; cur.x += dx; return; } };
  const lock = () => { cur.p.forEach(([a, b]) => { const Y = cur.y + b; if (Y >= 0) B[Y * CW + cur.x + a] = cur.k + 1; }); let n = 0; for (let y = CH - 1; y >= 0; y--) { if (B.slice(y * CW, y * CW + CW).every(v => v)) { B.splice(y * CW, CW); B.unshift(...Array(CW).fill(0)); n++; y++; } } if (n) { clr = { n, t: performance.now() }; TB.tone(700 + n * 150, .12); navigator.vibrate && navigator.vibrate(40); lines += n; s += [0, 100, 300, 500, 800][n]; c.$('#m').textContent = `지운 줄 ${lines}개` + (n > 1 ? ` · ${n}줄 콤보!` : '') + ` · 속도 ${typeof lvl === 'number' ? lvl : 1}단계`; } s += 2; c.score(s, s + '점'); next(); };
  const down = () => { if (ok(cur.p, cur.x, cur.y + 1)) { cur.y++; return 1; } lock(); return 0; };
  const act = k => { if (dead || c.paused() || !cur) return; if (k === 'L' && ok(cur.p, cur.x - 1, cur.y)) cur.x--; if (k === 'R' && ok(cur.p, cur.x + 1, cur.y)) cur.x++; if (k === 'U') rot(); if (k === 'D') { if (down()) s += 1; } if (k === 'X') { while (down()) s += 1; } draw(); };
  let rep = null; const stopRep = () => { clearTimeout(rep); clearInterval(rep); rep = null; };
  c.ar.querySelectorAll('[data-k]').forEach(b => { b.onpointerdown = e => { e.preventDefault(); act(b.dataset.k); stopRep(); if (b.dataset.k !== 'U') rep = setTimeout(() => { rep = setInterval(() => act(b.dataset.k), 70); }, 260); }; b.onpointerup = b.onpointerleave = b.onpointercancel = stopRep; }); c.onStop(stopRep);
  document.onkeydown = e => { const m = { ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'U', ArrowDown: 'D', ' ': 'X' }[e.key]; if (m) { e.preventDefault(); act(m); } };
  cv.style.touchAction = 'none'; cv.onpointerdown = e => { e.preventDefault(); act('X'); };
  const cell = (X, Y, col) => { x.fillStyle = col; x.fillRect(X * cs + 1, Y * cs + 1, cs - 2, cs - 2); x.fillStyle = '#ffffff33'; x.fillRect(X * cs + 1, Y * cs + 1, cs - 2, 3); };
  const draw = () => { x.fillStyle = '#0d0b16'; x.fillRect(0, 0, cw, chh); x.strokeStyle = '#ffffff0d'; for (let i = 1; i < CW; i++) { x.beginPath(); x.moveTo(i * cs, 0); x.lineTo(i * cs, chh); x.stroke(); }
    B.forEach((v, i) => { if (v) cell(i % CW, Math.floor(i / CW), COL[v - 1]); });
    if (cur) { let gy = cur.y; while (ok(cur.p, cur.x, gy + 1)) gy++; cur.p.forEach(([a, b]) => { x.strokeStyle = COL[cur.k] + '88'; x.strokeRect((cur.x + a) * cs + 2, (gy + b) * cs + 2, cs - 4, cs - 4); }); cur.p.forEach(([a, b]) => { if (cur.y + b >= 0) cell(cur.x + a, cur.y + b, COL[cur.k]); }); }
    if (clr) { const a = 1 - (performance.now() - clr.t) / 800; if (a <= 0) clr = null; else { x.globalAlpha = a; x.fillStyle = '#ffd23f'; x.font = `400 ${cw * .14}px "Black Han Sans",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(clr.n > 1 ? `${clr.n}줄 콤보! +${[0, 100, 300, 500, 800][clr.n]}` : '한 줄! +100', cw / 2, chh * .4 - (1 - a) * 30); x.globalAlpha = 1; } } };
  next(); draw();
  let lvl = 1; c.every(() => { const nw = performance.now(), dt = nw - last; last = nw; if (dead || c.paused()) return; t += dt / 1000; fallAcc += dt;
    const L2 = 1 + Math.floor(t / 12) + Math.floor(lines / 4); if (L2 > lvl) { lvl = L2; const m = c.$('#m'); m.textContent = `⚡ 속도 ${lvl}단계! · 지운 줄 ${lines}개`; m.style.color = '#ffd23f'; setTimeout(() => m.style.color = '', 900); TB.tone(880, .1); }
    const iv = Math.max(70, [700, 580, 470][c.lv - 1] * Math.pow(.84, lvl - 1)); if (fallAcc >= iv) { fallAcc = 0; down(); draw(); } }, 30);
  c.time(90, () => c.done(s, `${s}점 (${lines}줄)`));
} },
{ id: 'bomb', n: '폭탄 해체', u: '점', cat: '두뇌', icon: 'bomb', kind: 'brain', est: 3, dur: 45, d: '폭탄에 연결된 전선 중 **지시에 맞는 선을 눌러** 끊어요. 처음엔 "빨간 선", "2번 선"처럼 쉬운 문제, 뒤로 갈수록 **"빨간 선과 X자로 겹친 선"**처럼 선을 끝까지 따라가 봐야 하는 문제가 나와요. 선이나 왼쪽 번호를 누르면 돼요. **빨리·연속으로 맞히면 보너스**, 틀리거나 시간이 다 되면 -1', run(c) {
  const C = [['빨간', '#ff4b3e'], ['파란', '#3d8bff'], ['노란', '#ffcc00'], ['초록', '#2fd18b'], ['보라', '#b36bff'], ['흰', '#f2f2f2']];
  const TOT = c.D || 45; let s = 0, k = 0, lock = 1, ans = 0, lim = 0, dl = 0, last = performance.now(), streak = 0, W = [];
  c.ar.innerHTML = TB.goalHtml('bomb') + `<div class="bt sm" id="q" style="min-height:2.5em;display:grid;place-items:center;background:#262233;border-radius:14px;padding:6px 12px;width:min(94vw,520px);font-size:clamp(20px,5.6vw,30px);line-height:1.25"></div><div style="width:min(94vw,520px);height:12px;background:#2b2638;border-radius:6px;overflow:hidden"><i id="bar" style="display:block;height:100%;width:100%;background:#ffd23f"></i></div><svg id="sv" viewBox="0 0 360 300" style="width:min(96vw,560px);touch-action:manipulation;user-select:none"></svg><div class="msg" id="m">&nbsp;</div>`;
  const sv = c.$('#sv'), say = (t, col) => { const m = c.$('#m'); m.textContent = t; m.style.color = col || ''; };
  const cross = (a, b) => (a.i - b.i) * (a.j - b.j) < 0, nX = w => W.filter(v => v !== w && cross(v, w)).length;
  const nm = w => `<b style="color:${C[w.col][1]}">${C[w.col][0]}</b>`;
  const gen = () => {
    k++; const n = Math.min(5, 3 + Math.floor((k - 1) / (c.lv === 3 ? 3 : 4)));
    let q = null, tries = 0;
    while (!q && tries++ < 60) {
      const cols = c.shuf([...Array(C.length).keys()]).slice(0, n), ends = c.shuf([...Array(n).keys()]);
      W = cols.map((col, i) => ({ col, i, j: ends[i] }));
      const pool = k <= 2 ? [0, 1] : k <= 4 ? [0, 1, 2] : [1, 2, 2, 3, 4, 5];
      const ty = pool[c.ri(pool.length)];
      if (ty === 0) { const w = W[c.ri(n)]; ans = w.i; q = `${nm(w)} 선을 끊어요!`; }
      else if (ty === 1) { ans = c.ri(n); q = `<b style="color:#ffd23f">${ans + 1}번</b>에서 시작하는 선을 끊어요!`; }
      else if (ty === 2) { const w = W[c.ri(n)], L = W.filter(v => cross(v, w)); if (L.length === 1) { ans = L[0].i; q = `${nm(w)} 선과 <b style="color:#ffd23f">X자로 겹친</b> 선!`; } }
      else if (ty === 3) { const L = W.filter(w => nX(w) === 0); if (L.length === 1) { ans = L[0].i; q = `다른 선과 <b style="color:#ffd23f">하나도 안 겹친</b> 선!`; } }
      else if (ty === 4) { const mx = Math.max(...W.map(nX)), L = W.filter(w => nX(w) === mx); if (L.length === 1 && mx > 1) { ans = L[0].i; q = `다른 선과 <b style="color:#ffd23f">가장 많이 겹친</b> 선!`; } }
      else { const o = c.shuf(W); if (n === 3) { ans = o[2].i; q = `${nm(o[0])} 선도 ${nm(o[1])} 선도 아닌 선!`; } else { const w = W[c.ri(n)], tgt = W.find(v => v.j === w.j - 1); if (tgt) { ans = tgt.i; q = `${nm(w)} 선이 꽂힌 곳 <b style="color:#ffd23f">바로 위 칸</b>에 꽂힌 선!`; } } }
    }
    if (!q) { const w = W[c.ri(n)]; ans = w.i; q = `${nm(w)} 선을 끊어요!`; }
    const ly = i => 40 + i * (220 / Math.max(1, n - 1)), ry = j => 60 + j * (180 / Math.max(1, n - 1));
    c.$('#q').innerHTML = `<span>${q}</span>`;
    sv.innerHTML = `<rect x="0" y="0" width="360" height="300" rx="16" fill="#191527"/><rect x="262" y="30" width="88" height="240" rx="26" fill="#2a2633" stroke="#55506a" stroke-width="3"/><text x="306" y="24" text-anchor="middle" font-size="22">💣</text>`
      + `<rect x="276" y="133" width="60" height="34" rx="6" fill="#000"/><text id="clk" x="306" y="158" text-anchor="middle" font-family="monospace" font-size="22" font-weight="700" fill="#ff4b3e">00</text>`
      + W.map(w => `<line x1="52" y1="${ly(w.i)}" x2="262" y2="${ry(w.j)}" stroke="#0009" stroke-width="16" stroke-linecap="round"/><line class="wr" data-i="${w.i}" x1="52" y1="${ly(w.i)}" x2="262" y2="${ry(w.j)}" stroke="${C[w.col][1]}" stroke-width="11" stroke-linecap="round"/>`).join('')
      + W.map(w => `<line class="hit" data-i="${w.i}" x1="52" y1="${ly(w.i)}" x2="262" y2="${ry(w.j)}" stroke="transparent" stroke-width="30" style="pointer-events:stroke;cursor:pointer"/>`).join('')
      + W.map(w => `<g class="hit" data-i="${w.i}" style="cursor:pointer"><rect x="8" y="${ly(w.i) - 17}" width="44" height="34" rx="9" fill="#3a3550" stroke="#6b6488" stroke-width="2"/><text x="30" y="${ly(w.i) + 7}" text-anchor="middle" font-size="19" font-weight="800" fill="#fff">${w.i + 1}</text></g>`).join('')
      + W.map(w => `<circle cx="262" cy="${ry(w.j)}" r="8" fill="#55506a"/>`).join('');
    lim = Math.max([3400, 2900, 2400][c.lv - 1], [8500, 7500, 6500][c.lv - 1] * Math.pow(.94, k - 1)); dl = lim; lock = 0;
  };
  const tick = () => { const ck = sv.querySelector('#clk'); if (ck) ck.textContent = String(Math.ceil(Math.max(0, dl / 1000))).padStart(2, '0'); };
  const bad = t => { s--; streak = 0; say(t, '#ff5a5f'); sv.animate([{ transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'none' }], 240); navigator.vibrate && navigator.vibrate(120); TB.tone(150, .3); c.score(s, s + '점'); };
  sv.onpointerdown = e => { const h = e.target.closest('.hit'); if (!h || lock || c.paused()) return; lock = 1; const i = +h.dataset.i, wr = sv.querySelector(`.wr[data-i="${i}"]`); if (wr) { wr.setAttribute('stroke-dasharray', '16 12'); wr.style.opacity = '.45'; }
    if (i === ans) { streak++; const bonus = streak >= 5 ? 2 : streak >= 3 ? 1 : 0, quick = dl > lim * .6 ? 1 : 0; s += 1 + bonus + quick; say(`해체 성공! +${1 + bonus + quick}${quick ? ' ⚡빠름' : ''}${streak >= 3 ? ` · ${streak}연속 🔥` : ''}`, '#2fd18b'); c.score(s, s + '점'); TB.tone(880, .1); }
    else { bad('펑! 다른 선이에요 -1'); const ok = sv.querySelector(`.wr[data-i="${ans}"]`); if (ok) ok.animate([{ opacity: 1 }, { opacity: .2 }, { opacity: 1 }], { duration: 300, iterations: 2 }); }
    c.after(gen, i === ans ? 450 : 900); };
  c.every(() => { const nw = performance.now(), dt = nw - last; last = nw; if (c.paused() || lock) return; dl -= dt; tick(); const b = c.$('#bar'); b.style.width = Math.max(0, dl / lim * 100) + '%'; b.style.background = dl < lim * .3 ? '#ff5a5f' : '#ffd23f'; if (dl <= 0) { lock = 1; bad('시간 초과! -1'); c.after(gen, 700); } }, 40);
  gen(); c.time(TOT, () => c.done(s, s + '점'));
} },
{ id: 'meteor', n: '장애물 피하기', cat: '조작', icon: 'star', kind: 'tense', est: 3, dur: 40, d: '손가락으로 우주선을 **앞뒤좌우 자유롭게** 움직여 피하기! **위·대각선·옆**에서 날아오고 **폭발해서 사방으로 퍼지기도** 해요. **목숨은 3개**, 부딪히면 잠깐 무적이에요. **오래 버틴 시간**이 기록! 점점 많고 빨라져요', run(c) {
  const { cv, x, W, H } = c.canvas(); cv.style.touchAction = 'none'; let life = 3, inv = 0, ms = 10, px = W / 2, py = H * .75, M = [], Mines = [], t = 0, last = performance.now(), acc = 0, accM = 0, tilt = null, tx = px, ty = py, pops = []; const k = [.85, 1, 1.2][c.lv - 1];
  const mv = e => { const r = cv.getBoundingClientRect(); tx = Math.max(14, Math.min(W - 14, e.clientX - r.left)); ty = Math.max(14, Math.min(H - 14, e.clientY - r.top - 50)); tilt = null; }; cv.onpointerdown = mv; cv.onpointermove = mv;
  const ori = e => { if (e.gamma != null && e.beta != null) tilt = [e.gamma, e.beta]; }; addEventListener('deviceorientation', ori); c.onStop(() => removeEventListener('deviceorientation', ori));
  const sp = () => (140 + t * 7) * k;
  const add = () => { const ty2 = c.r(), v = sp() * (.8 + c.r() * .5), r = 8 + c.r() * 12;
    if (ty2 < .45 || t < 4) M.push({ x: c.r() * W, y: -20, vx: 0, vy: v, r });
    else if (ty2 < .72) { const L = c.r() < .5; M.push({ x: L ? -20 : W + 20, y: c.r() * H * .3, vx: (L ? 1 : -1) * v * .6, vy: v * .8, r }); }
    else if (ty2 < .9) { const L = c.r() < .5; M.push({ x: L ? -20 : W + 20, y: H * (.2 + c.r() * .7), vx: (L ? 1 : -1) * v, vy: 0, r }); }
    else M.push({ x: c.r() * W, y: H + 20, vx: 0, vy: -v * .8, r }); };
  c.every(() => {
    const now = performance.now(), dt = Math.min(.05, (now - last) / 1000); last = now; if (c.paused()) return; t += dt; acc += dt; accM += dt;
    if (tilt) { tx = Math.max(14, Math.min(W - 14, tx + Math.max(-1, Math.min(1, tilt[0] / 22)) * 9)); ty = Math.max(14, Math.min(H - 14, ty + Math.max(-1, Math.min(1, (tilt[1] - 35) / 22)) * 9)); }
    px += (tx - px) * .35; py += (ty - py) * .35;
    if (acc > Math.max(.09, .55 / k - t * .012)) { acc = 0; add(); if (t > 15) add(); }
    if (t > 5 && accM > Math.max(1.4, 3.2 - t * .05)) { accM = 0; Mines.push({ x: 40 + c.r() * (W - 80), y: 40 + c.r() * (H * .6), life: 1 }); }
    x.fillStyle = '#0b0a1a'; x.fillRect(0, 0, W, H); x.fillStyle = '#ffffff22'; for (let i = 0; i < 30; i++) x.fillRect((i * 97) % W, (i * 53 + t * 40) % H, 2, 2);
    for (const m of Mines) { m.life -= dt; const bl = Math.floor(m.life * 10) % 2; x.strokeStyle = '#ff4b3e'; x.lineWidth = 3; x.beginPath(); x.arc(m.x, m.y, 18 + (1 - m.life) * 14, 0, 7); x.stroke(); x.fillStyle = bl ? '#ff4b3e' : '#ffcc00'; x.beginPath(); x.arc(m.x, m.y, 10, 0, 7); x.fill();
      if (m.life <= 0) { const n = 8 + Math.floor(t / 6); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; M.push({ x: m.x, y: m.y, vx: Math.cos(a) * sp() * .9, vy: Math.sin(a) * sp() * .9, r: 7, b: 1 }); } } }
    Mines = Mines.filter(m => m.life > 0);
    inv = Math.max(0, inv - dt); if (inv > 0) { x.strokeStyle = '#25c7e888'; x.lineWidth = 3; x.beginPath(); x.arc(px, py, 26, 0, 7); x.stroke(); }
    if (t >= ms) { pops.push({ t: `🚀 ${ms}초 버텼어요!`, l: 1.2 }); ms += 10; TB.tone(990, .1); }
    x.globalAlpha = inv > 0 && Math.floor(inv * 10) % 2 ? .35 : 1; x.fillStyle = '#25c7e8'; x.beginPath(); x.moveTo(px, py - 18); x.lineTo(px - 14, py + 12); x.lineTo(px + 14, py + 12); x.closePath(); x.fill(); x.fillStyle = '#ffcc00'; x.fillRect(px - 4, py + 12, 8, 5 + Math.random() * 6); x.globalAlpha = 1;
    x.font = '20px sans-serif'; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillText('❤️'.repeat(life) + '🖤'.repeat(3 - life), 10, 28);
    pops = pops.filter(p => (p.l -= dt) > 0); pops.forEach(p => { x.globalAlpha = Math.min(1, p.l * 2); x.fillStyle = '#ffd23f'; x.font = '400 30px "Black Han Sans",sans-serif'; x.textAlign = 'center'; x.fillText(p.t, W / 2, H * .35); x.globalAlpha = 1; });
    for (const m of M) { m.x += m.vx * dt; m.y += m.vy * dt; x.fillStyle = m.b ? '#ff7a1a' : '#c46b3a'; x.beginPath(); x.arc(m.x, m.y, m.r, 0, 7); x.fill(); if (!inv && !m.hit && Math.hypot(m.x - px, m.y - py) < m.r + 10) { m.hit = 1; life--; navigator.vibrate && navigator.vibrate(120); TB.tone(160, .25); if (life <= 0) { c.done(t * 10, `${t.toFixed(1)}초 생존`); return; } inv = 1.5; pops.push({ t: `쾅! 남은 목숨 ${life}`, l: 1 }); } }
    M = M.filter(m => !m.hit);
    M = M.filter(m => m.x > -60 && m.x < W + 60 && m.y > -60 && m.y < H + 60); c.score(t * 10, t.toFixed(1) + '초');
  }, 16);
  c.time(40, () => c.done(t * 10, `${t.toFixed(1)}초 완주!`));
} },
{ id: 'kart', n: '카트 레이스', u: 'm', cat: '센서', icon: 'car', kind: 'tense', est: 4, dur: 45, d: '폰을 **좌우로 기울이면 핸들**, **앞으로 기울이면 가속**, **뒤로 젖히면 감속**! (손가락: 좌우로 끌어 조종, 위로 올리면 가속, 아래로 내리면 감속) **빠를수록 핸들이 무거워서** 급커브 앞(⚠ 표시)에선 **속도를 줄여야** 해요. 길 밖으로 나가면 **꽈당! 잠깐 멈춤**. 초록 화살표는 **부스터**, 검은 웅덩이는 **기름**(미끄러짐). 1200m 결승선까지 **빨리 들어온 순서**가 순위!', run(c) {
  const { cv, x, W, H } = c.canvas(); cv.style.touchAction = 'none';
  const ph = c.r() * 9, rw = W * [.52, .46, .38][c.lv - 1], cy = H - 110, FIN = 12000, VMAX = [12, 13, 14][c.lv - 1], CRUISE = 4.5;
  let d = 0, sp = 3, cx = W / 2, tilt = null, beta = null, beta0 = null, touch = null, t = 0, last = performance.now(), done = 0, thr = 0, bump = 0, crash = 0, boost = 0, slip = 0, slipDir = 0, crashes = 0, note = '', noteT = 0;
  const SC = W / 400, GRIP = [7.2, 6.6, 6][c.lv - 1];
  const road = y => W / 2 + Math.sin(y * .004 + ph) * W * .22 + Math.sin(y * .011 + ph * 2) * W * .08;
  const cones = [], pads = [], oils = []; for (let y = 400; y < FIN; y += [260, 200, 150][c.lv - 1] + c.r() * 220) { const k = c.r(); (k < .62 ? cones : k < .82 ? pads : oils).push({ y, o: (c.r() - .5) * rw * .7, hit: 0 }); }
  const slope = y => (road(y + 20) - road(y - 20)) / 40;
  const sharp = y => { let m = 0; for (let k = 0; k < 6; k++) m = Math.max(m, Math.abs(slope(y + k * 60))); return m; };
  const ori = e => { if (e.gamma != null) tilt = e.gamma; if (e.beta != null) { beta = e.beta; if (beta0 == null) beta0 = beta; } };
  addEventListener('deviceorientation', ori); c.onStop(() => removeEventListener('deviceorientation', ori));
  const tp = e => { const r = cv.getBoundingClientRect(); touch = { x: e.clientX - r.left, y: e.clientY - r.top }; };
  cv.onpointerdown = e => { if (TB.tilt === 'ask') TB.unlock(); tp(e); try { cv.setPointerCapture(e.pointerId); } catch (er) {} };
  cv.onpointermove = e => { if (e.buttons || e.pointerType === 'touch') tp(e); }; cv.onpointerup = cv.onpointercancel = () => { touch = null; };
  const keys = {}; const kd = e => { keys[e.key] = 1; }, ku = e => { keys[e.key] = 0; }; addEventListener('keydown', kd); addEventListener('keyup', ku); c.onStop(() => { removeEventListener('keydown', kd); removeEventListener('keyup', ku); });
  const cl = v => Math.max(-1, Math.min(1, v));
  c.every(() => {
    const now = performance.now(), dt = Math.min(.05, (now - last) / 1000); last = now; if (c.paused() || done) return; t += dt;
    // 조종: 좌우(핸들) + 앞뒤(가속·감속)
    let steer = 0; thr = 0;
    if (touch) { steer = cl((touch.x - cx) / 60); thr = cl((cy - 40 - touch.y) / (H * .3)); }
    else if (keys.ArrowLeft || keys.ArrowRight || keys.ArrowUp || keys.ArrowDown) { steer = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0); thr = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0); }
    else { if (tilt != null) steer = cl(tilt / 25); if (beta != null && beta0 != null) thr = cl((beta0 - beta) / 18); }
    if (Math.abs(thr) < .12) thr = 0;
    if (crash > 0) { crash -= dt; sp = 0; thr = 0; steer = 0; if (crash <= 0) { cx = road(d); sp = 2; } }
    if (slip > 0) { slip -= dt; steer = slipDir * .9; }
    const steerRate = Math.max(1.0, 7.5 - sp * .52) * SC; // 빠를수록 핸들이 무거워요
    cx = Math.max(10, Math.min(W - 10, cx + steer * steerRate));
    const dev = Math.abs(cx - road(d)), off = dev > rw / 2 - 14;
    if (crash <= 0 && dev > rw / 2 + 8 * SC) { crash = 1.8; crashes++; sp = 0; bump = .5; note = '꽈당! 길 밖으로 나갔어요'; noteT = 1.4; TB.tone(120, .25); navigator.vibrate && navigator.vibrate(150); }
    let target = thr >= 0 ? CRUISE + thr * (VMAX - CRUISE) : Math.max(1, CRUISE * (1 + thr * .8)); if (boost > 0) { boost -= dt; target = VMAX * 1.35; } if (crash > 0) target = 0;
    const rate = target > sp ? .09 + thr * .05 : thr < 0 ? .35 : .12;
    if (crash <= 0) sp += Math.max(-rate, Math.min(rate * (boost > 0 ? 2.5 : 1), target - sp)); if (off && crash <= 0) sp = Math.max(1.5, sp - .5);
    for (const k of cones) if (!k.hit && Math.abs(k.y - d) < 14 && Math.abs(road(k.y) + k.o - cx) < 20 * SC) { k.hit = 1; sp = 1.5; bump = .4; note = '콘에 쿵!'; noteT = .9; }
    for (const k of pads) if (!k.hit && Math.abs(k.y - d) < 16 && Math.abs(road(k.y) + k.o - cx) < 24 * SC) { k.hit = 1; boost = 1.1; note = '🚀 부스터!'; noteT = 1; TB.tone(990, .12); }
    for (const k of oils) if (!k.hit && Math.abs(k.y - d) < 16 && Math.abs(road(k.y) + k.o - cx) < 24 * SC) { k.hit = 1; slip = .8; slipDir = c.r() < .5 ? -1 : 1; sp *= .8; note = '기름에 미끄덩!'; noteT = 1; }
    if (bump > 0) bump -= dt;
    d += sp * dt * 60;
    x.fillStyle = off ? '#1d4a29' : '#245c33'; x.fillRect(0, 0, W, H);
    for (let sy = 0; sy < H; sy += 6) { const wy = d + (cy - sy), rx = road(wy); x.fillStyle = Math.abs(wy - FIN) < 30 ? ((Math.floor(sy / 6) % 2) ? '#fff' : '#111') : '#4b4858'; x.fillRect(rx - rw / 2, sy, rw, 7); x.fillStyle = Math.floor(wy / 60) % 2 ? '#ff5a5f' : '#fff'; x.fillRect(rx - rw / 2 - 5, sy, 5, 7); x.fillRect(rx + rw / 2, sy, 5, 7); if (Math.floor(wy / 40) % 2 && Math.abs(wy - FIN) >= 30) { x.fillStyle = '#fff'; x.fillRect(rx - 2, sy, 4, 7); } }
    for (const k of cones) { const sy = cy - (k.y - d); if (sy < -20 || sy > H + 20) continue; const kx = road(k.y) + k.o; x.fillStyle = k.hit ? '#888' : '#ff7a1a'; x.beginPath(); x.moveTo(kx, sy - 12); x.lineTo(kx - 9, sy + 8); x.lineTo(kx + 9, sy + 8); x.fill(); }
    for (const k of pads) { const sy = cy - (k.y - d); if (sy < -30 || sy > H + 30) continue; const kx = road(k.y) + k.o; x.fillStyle = k.hit ? '#2fd18b55' : '#2fd18b'; x.fillRect(kx - 18 * SC, sy - 14, 36 * SC, 28); x.fillStyle = '#0b3'; x.font = '900 18px sans-serif'; x.textAlign = 'center'; x.fillText('⇧', kx, sy + 7); }
    for (const k of oils) { const sy = cy - (k.y - d); if (sy < -30 || sy > H + 30) continue; const kx = road(k.y) + k.o; x.fillStyle = k.hit ? '#11111166' : '#111'; x.beginPath(); x.ellipse(kx, sy, 22 * SC, 12, 0, 0, Math.PI * 2); x.fill(); x.fillStyle = '#5b4bff55'; x.beginPath(); x.ellipse(kx - 5, sy - 3, 8 * SC, 4, 0, 0, Math.PI * 2); x.fill(); }
    { const sh = sharp(d + 140), lim = (Math.max(1.0, 7.5 - VMAX * .7 * .52) * SC) / Math.max(1, VMAX * .7); if (sh > lim && crash <= 0) { const dir = slope(d + 260) > 0 ? '▶' : '◀'; x.fillStyle = Math.floor(t * 6) % 2 ? '#ff5a5f' : '#ffd23f'; x.fillRect(W / 2 - 92, 50, 184, 40); x.fillStyle = '#111'; x.font = '900 20px sans-serif'; x.textAlign = 'center'; x.fillText('⚠ 급커브 ' + dir + ' 감속!', W / 2, 78); } }
    const jx = bump > 0 && !TB.calm ? Math.sin(t * 60) * 4 : 0;
    if (sp > VMAX * .75) { x.fillStyle = '#ffffff55'; for (let k = 0; k < 4; k++) x.fillRect(cx - 14 + k * 9 + jx, cy + 22, 3, 8 + Math.random() * 14); }
    x.fillStyle = '#ff5a5f'; x.fillRect(cx - 12 + jx, cy - 20, 24, 40); x.fillStyle = '#111'; x.fillRect(cx - 9 + jx, cy - 12, 18, 10);
    // 계기판
    x.fillStyle = '#000a'; x.fillRect(10, 10, 150, 30); x.fillStyle = '#ffd23f'; x.fillRect(12, 12, 146 * Math.min(1, d / FIN), 26); x.fillStyle = '#fff'; x.font = '700 15px sans-serif'; x.textAlign = 'left'; x.fillText(Math.floor(d / 10) + ' / 1200m', 18, 31);
    const kmh = Math.round(sp * 15); x.fillStyle = '#000a'; x.fillRect(W - 112, 10, 102, 48); x.fillStyle = sp > VMAX * .8 ? '#ff5a5f' : '#fff'; x.font = '400 28px "Black Han Sans",sans-serif'; x.textAlign = 'right'; x.fillText(kmh, W - 46, 44); x.font = '700 12px sans-serif'; x.fillText('km/h', W - 14, 44);
    // 가속 페달 표시
    const gx = W - 26, gy = 70, gh = 120; x.fillStyle = '#000a'; x.fillRect(gx - 8, gy, 16, gh); x.fillStyle = thr >= 0 ? '#2fd18b' : '#ff5a5f'; const hh = Math.abs(thr) * gh / 2; x.fillRect(gx - 6, thr >= 0 ? gy + gh / 2 - hh : gy + gh / 2, 12, hh); x.fillStyle = '#fff'; x.fillRect(gx - 8, gy + gh / 2 - 1, 16, 2);
    x.font = '800 12px sans-serif'; x.textAlign = 'center'; x.fillStyle = '#2fd18b'; x.fillText('가속', gx - 2, gy - 6); x.fillStyle = '#ff5a5f'; x.fillText('감속', gx - 2, gy + gh + 14);
    if (tilt == null && t > 1.2 && !touch) { x.fillStyle = '#000c'; x.fillRect(W / 2 - 160, H * .55, 320, 58); x.fillStyle = '#ffd23f'; x.font = '800 15px sans-serif'; x.textAlign = 'center'; x.fillText(TB.tilt === 'denied' ? '기울기가 꺼져 있어요 → 손가락으로 조종!' : TB.tilt === 'ask' ? '📱 화면을 한 번 톡! → 기울기 켜기' : '기울기가 안 잡혀요 → 손가락으로 조종!', W / 2, H * .55 + 24); x.fillStyle = '#fff'; x.font = '700 12px sans-serif'; x.fillText(TB.tilt === 'denied' ? '(설정 → Safari → 동작 및 방향 접근 켜고 새로고침)' : '손가락으로 좌우·위아래로 끌어도 돼요', W / 2, H * .55 + 44); }
    if (noteT > 0) { noteT -= dt; x.fillStyle = '#000b'; x.fillRect(W / 2 - 120, 98, 240, 40); x.fillStyle = '#fff'; x.font = '800 18px sans-serif'; x.textAlign = 'center'; x.fillText(note, W / 2, 125); }
    if (crash > 0) { x.fillStyle = '#ff5a5f'; x.font = '900 30px "Black Han Sans",sans-serif'; x.textAlign = 'center'; x.fillText('💥 꽈당!', W / 2, H * .45); }
    if (t < 4) { x.fillStyle = '#000b'; x.fillRect(W / 2 - 150, H * .32, 300, 64); x.fillStyle = '#fff'; x.font = '800 15px sans-serif'; x.fillText('↑ 앞으로 기울이기·위로 끌기 = 가속', W / 2, H * .32 + 26); x.fillText('↓ 뒤로 젖히기·아래로 끌기 = 감속', W / 2, H * .32 + 50); }
    c.score(Math.min(1199, d / 10), Math.floor(d / 10) + 'm');
    if (d >= FIN) { done = 1; c.done(1200 + Math.max(0, Math.round(1400 - t * 30)), `${t.toFixed(1)}초 완주!${crashes ? ` (꽈당 ${crashes}번)` : ''}`); }
  }, 16);
  c.time(45, () => c.done(d / 10, Math.floor(d / 10) + 'm (미완주)'));
} },
{ id: 'run', n: '우리반 달리기', u: 'm', cat: '센서', icon: 'run', kind: 'tense', est: 5, dur: 100, d: '기본은 **걷기**, **🏃 달리기를 꾹** 누르면 달려요 (오래 달리면 **지쳐요**). **내 폰 화면**에 내 앞길이, **큰 화면**에 모두의 경주가 나와요. **⬆ 점프**(공중에서 한 번 더 = **2단 점프**), **🔄 구르기**(물에서는 **잠수**)로 통과해요. **? 상자**를 먹으면 부스터·거북이·대포·회오리 중 하나! 마지막 급식실에선 **하늘에서 컵케이크가 떨어져요**', run(c) {
  const RC = TB.runCourse(c.seedRaw || 1), FIN = RC.fin, live = !!c.t0, p0 = performance.now(), K = TB.RUNK;
  const clock = () => live ? (c.now() - c.t0) / 1000 : (performance.now() - p0) / 1000, srv = () => live ? c.now() : 0;
  const S = { d: 0, v: 0, vt: K.WALK, combo: 0, st: 100, ex: false, run: false, air: 0, ad: 0, ah: 1, dbl: false, roll: 0, rec: 0, stun: 0, fly: null, eff: null, effT: 0, it: '', itT: 0, cleared: 0, taken: new Set() };
  const R = TB.rng(((c.seedRaw || 1) ^ Math.floor(Math.random() * 1e9)) >>> 0);
  let last = performance.now(), t = 0, done = 0, best = 0, lastSend = 0, sent0 = 0, lastZone = '';
  c.ar.style.minHeight = '82vh';
  const btn = (id, bg, sh, big, small, extra) => `<button id="${id}" style="border:0;border-radius:24px;background:${bg};color:#fff;box-shadow:0 9px 0 ${sh},inset 0 -8px 0 #0002;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;touch-action:none;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;${extra || ''}"><span class="bi" style="font:400 clamp(34px,10vw,56px) 'Black Han Sans';line-height:1;pointer-events:none">${big}</span><span class="bs" style="font:800 14px 'Gothic A1';opacity:.95;pointer-events:none">${small}</span></button>`;
  c.ar.innerHTML = `<div style="position:absolute;inset:0;display:flex;flex-direction:column;gap:8px;touch-action:none;user-select:none;-webkit-user-select:none">
    <canvas id="rpv" style="width:100%;height:clamp(130px,24vh,210px);border-radius:14px;display:block"></canvas>
    <div style="display:flex;align-items:center;gap:8px"><div style="flex:1;height:10px;border-radius:5px;background:#ffffff22;overflow:hidden"><div id="rbar" style="height:100%;width:0;background:linear-gradient(90deg,#2fd18b,#ffd23f)"></div></div><b id="rz" style="font:400 15px 'Black Han Sans';min-width:110px;text-align:right">🏫 교실</b></div>
    <div style="display:flex;align-items:center;gap:8px;font:800 13px 'Gothic A1'"><span style="width:44px">체력</span><div style="flex:1;height:14px;border-radius:7px;background:#ffffff22;overflow:hidden"><div id="rst" style="height:100%;width:100%;background:#2fd18b;transition:width .1s"></div></div><span id="rcb" style="width:70px;text-align:right;color:#ffd23f">⚡0</span><span id="rv" style="width:64px;text-align:right">0km/h</span></div>
    <div id="rmsg" style="text-align:center;font:800 17px 'Gothic A1';min-height:24px;line-height:1.3">🏃 달리기 버튼을 꾹!</div>
    <div style="flex:1;display:grid;grid-template-columns:1.1fr 1fr;grid-template-rows:1fr 1fr;gap:10px;min-height:46vh">
      ${btn('rrun', 'radial-gradient(circle at 50% 30%,#ffb36b,#ff7a1a 65%)', '#b04f08', '🏃', '달리기 (꾹)', 'grid-row:1/3')}
      ${btn('rjmp', 'radial-gradient(circle at 50% 30%,#8fd8ff,#3d8bff 65%)', '#1f4597', '⬆', '점프 (두 번 = 2단)')}
      ${btn('rrol', 'radial-gradient(circle at 50% 30%,#d4b0ff,#9b5cff 65%)', '#5b2fa8', '🔄', '구르기')}
    </div></div>`;
  const msgE = c.$('#rmsg'), bR = c.$('#rrun'), bJ = c.$('#rjmp'), bO = c.$('#rrol');
  let msgT = 0; const say = (m, col, d) => { msgE.textContent = m; msgE.style.color = col || '#fff'; msgT = d || 1.2; };
  const zone = () => TB.runZone(S.d), water = () => !!zone().water;
  const target = () => { if (S.stun > 0) return 0; if (S.fly) return S.fly.v; let b = water() ? (S.run && !S.ex ? K.SWIM : K.WADE) : (S.run && !S.ex ? TB.runSpeed(S.combo) : K.WALK); if (S.eff === 'boost') b = water() ? K.SWIM + 2.2 : K.BOOST; if (S.eff === 'slow') b = Math.min(b, K.SLOW); return b; };
  const send = () => { const n = srv(); S.vt = target(); c.flag && c.flag({ d: +S.d.toFixed(2), v: +S.v.toFixed(2), vt: +S.vt.toFixed(2), a: S.fly ? 0 : (S.vt > S.v ? K.UP : K.DOWN), at: Math.round(n), su: S.stun > 0 ? Math.round(n + S.stun * 1000) : 0, au: S.air > 0 ? Math.round(n + S.air * 1000) : 0, ad: Math.round(S.ad * 1000), ah: S.ah, ru: S.roll > 0 ? Math.round(n + S.roll * 1000) : 0, fu: S.fly ? Math.round(n + S.fly.left * 1000) : 0, cb: S.combo, r: S.run ? 1 : 0, sw: water() ? 1 : 0, ex: S.ex ? 1 : 0, it: S.it, iu: S.itT > 0 ? Math.round(n + S.itT * 1000) : 0 }); };
  const press = (b, on, sh) => { b.style.transform = on ? 'translateY(6px) scale(.98)' : ''; b.style.boxShadow = on ? `0 3px 0 ${sh},inset 0 -8px 0 #0002` : `0 9px 0 ${sh},inset 0 -8px 0 #0002`; };
  const setRun = on => { if (S.run === on) return; S.run = on; press(bR, on, '#b04f08'); if (!done && clock() >= 0) send(); };
  const runIds = new Set();
  bR.onpointerdown = e => { e.preventDefault(); if (c.paused() || done) return; runIds.add(e.pointerId); try { bR.setPointerCapture(e.pointerId); } catch (er) {} setRun(true); };
  const runUp = e => { runIds.delete(e.pointerId); if (!runIds.size) setRun(false); };
  bR.onpointerup = runUp; bR.onpointercancel = runUp; bR.onlostpointercapture = runUp;
  [bR, bJ, bO].forEach(b => b.oncontextmenu = e => e.preventDefault());
  const flash = (b, sh) => { press(b, true, sh); setTimeout(() => press(b, false, sh), 110); };
  const jump = e => { if (e) e.preventDefault(); if (c.paused() || done || S.stun > 0 || S.fly || S.roll > 0 || clock() < 0) return; flash(bJ, '#1f4597');
    if (S.air <= 0 && S.rec <= 0) { S.air = S.ad = K.AIR; S.ah = 1; S.dbl = false; S.cleared = 0; TB.tone(620, .07, 0, .12); navigator.vibrate && navigator.vibrate(10); send(); }
    else if (S.air > 0 && !S.dbl) { S.dbl = true; S.air = S.ad = K.AIR2 + S.air * .5; S.ah = 2; TB.tone(880, .07, 0, .12); navigator.vibrate && navigator.vibrate(15); say('2단 점프!', '#9dd8ff', .7); send(); } };
  const roll = e => { if (e) e.preventDefault(); if (c.paused() || done || S.stun > 0 || S.fly || S.air > 0 || S.roll > 0 || clock() < 0) return; flash(bO, '#5b2fa8'); S.roll = K.ROLL; S.cleared = 0; TB.tone(330, .08, 0, .12); navigator.vibrate && navigator.vibrate(10); send(); };
  bJ.onpointerdown = jump; bO.onpointerdown = roll;
  const kd = e => { if (e.repeat) return; if (e.key === ' ' || e.key === 'ArrowUp') jump(e); if (e.key === 'ArrowDown') roll(e); if (e.key === 'ArrowRight' || e.key === 'Shift') setRun(true); };
  const ku = e => { if (e.key === 'ArrowRight' || e.key === 'Shift') setRun(false); };
  addEventListener('keydown', kd); addEventListener('keyup', ku); c.onStop(() => { removeEventListener('keydown', kd); removeEventListener('keyup', ku); });
  const hit = (m, back, st) => { S.stun = st; S.combo = 0; S.v = 0; S.air = 0; S.roll = 0; S.d = Math.max(0, S.d - back); say(m, '#ffb3b3'); navigator.vibrate && navigator.vibrate([70, 40, 70]); TB.tone(170, .25); send(); };
  const item = () => { const r = R(), k = r < .26 ? 'boost' : r < .44 ? 'slow' : r < .64 ? 'fwd' : r < .78 ? 'back' : 'stam'; const I = TB.RUNITEM.find(q => q[0] === k); S.it = k; S.itT = 1.6; say(I[1] + ' ' + I[2], '#ffd23f', 1.6); TB.tone(k === 'slow' || k === 'back' ? 300 : 1046, .12);
    if (k === 'boost') { S.eff = 'boost'; S.effT = 2.6; } else if (k === 'slow') { S.eff = 'slow'; S.effT = 2.2; } else if (k === 'stam') { S.st = 100; S.ex = false; }
    else { const dist = k === 'fwd' ? 9 : -6, dur = k === 'fwd' ? .9 : .8, to = Math.max(0, Math.min(FIN, S.d + dist)); S.fly = { v: (to - S.d) / dur, left: dur, to }; S.v = S.fly.v; S.air = S.ad = dur; S.ah = 1.4; S.roll = 0; }
    send(); };
  const pcv = c.$('#rpv'), pcam = {};
  c.every(() => {
    const now = performance.now(), dt = Math.min(.05, (now - last) / 1000); last = now; if (c.paused() || done) return;
    const ct = clock(), z = zone();
    if (ct < 0) { if (pcv) TB.runDraw(pcv, RC, [{ k: 'me', name: '나', color: '#ffd23f', d: 0, me: 1 }], ct, pcam); return; }
    t += dt; if (!sent0) { sent0 = 1; send(); }
    if (z.n !== lastZone) { lastZone = z.n; say(z.ic + ' ' + z.tip, '#ffd23f', 2.6); bR.querySelector('.bi').textContent = z.water ? '🏊' : '🏃'; bR.querySelector('.bs').textContent = z.water ? '헤엄 (꾹)' : '달리기 (꾹)'; bO.querySelector('.bi').textContent = z.water ? '🤿' : '🔄'; bO.querySelector('.bs').textContent = z.water ? '잠수' : '구르기'; send(); }
    // 상태 시간
    if (S.effT > 0) { S.effT -= dt; if (S.effT <= 0) { S.eff = null; send(); } }
    if (S.itT > 0) S.itT -= dt;
    if (S.stun > 0) { S.stun -= dt; if (S.stun <= 0) { S.stun = 0; send(); } }
    // 체력
    const moving = S.run && !S.ex && S.stun <= 0 && !S.fly && S.eff !== 'boost';
    if (moving) { S.st -= (z.water ? K.ST_SWIM : K.ST_RUN) * dt; if (S.st <= 0) { S.st = 0; S.ex = true; say('😮‍💨 지쳤어요! 걸으면서 체력 회복', '#ffd0a0', 1.6); send(); } }
    else { S.st = Math.min(100, S.st + K.ST_REG * dt); if (S.ex && S.st >= K.ST_WAKE) { S.ex = false; say('💪 다시 달릴 수 있어요!', '#9dffcf'); send(); } }
    // 속도 (부드럽게)
    const tv = target(); if (Math.abs(tv - S.vt) > .01) { S.vt = tv; send(); }
    if (S.fly) S.v = S.fly.v; else if (S.v < tv) S.v = Math.min(tv, S.v + K.UP * dt); else S.v = Math.max(tv, S.v - K.DOWN * dt);
    const pd = S.d; if (S.stun <= 0) S.d = Math.max(0, Math.min(FIN, S.d + S.v * dt));
    if (S.fly) { S.fly.left -= dt; if (S.fly.left <= 0) { S.d = S.fly.to; S.fly = null; S.air = 0; S.v = Math.min(S.v, target()); send(); } }
    // 장애물
    if (!S.fly && S.stun <= 0) for (const o of RC.obs) { if (!(pd < o.x && S.d >= o.x)) continue; const rq = TB.RUNREQ[o.type];
      const ok = rq === 'roll' ? S.roll > 0 : rq === 'jump2' ? S.air > 0 && S.ah === 2 : S.air > 0;
      if (ok) { S.cleared = 1; S.combo++; best = Math.max(best, S.combo); say(rq === 'jump2' ? `2단 점프 성공! ${S.combo}콤보` : rq === 'roll' ? (z.water ? `잠수 성공! ${S.combo}콤보` : `구르기 성공! ${S.combo}콤보`) : `나이스! ${S.combo}콤보`, '#9dffcf', .9); TB.tone(780 + S.combo * 20, .08, 0, .14); send(); }
      else { hit(rq === 'jump2' ? '꽈당! 높은 뜀틀은 점프 두 번!' : rq === 'roll' ? (z.water ? '꽈당! 튜브는 잠수 버튼!' : '쿵! 낮은 막대는 구르기!') : (S.roll > 0 ? '꽈당! 이건 점프로 넘어요!' : '꽈당! 장애물 앞에서 점프!'), .2, K.STUN); S.d = o.x + .15; send(); break; } }
    // 하늘에서 떨어지는 컵케이크
    if (!S.fly && S.stun <= 0) for (const m of RC.met) { if (Math.abs(S.d - m.x) > 1.3) continue; const a2 = TB.runMet(m, ct - dt), b2 = TB.runMet(m, ct); if (a2.tau > 0 && b2.since <= dt + .001 && b2.since >= 0 && a2.tau < .2) { hit('💥 컵케이크에 맞았어요! 그림자를 피해요', 2.2, 1.2); break; } }
    // ? 상자
    for (let i = 0; i < RC.items.length; i++) { const it = RC.items[i]; if (!S.taken.has(i) && pd < it.x && S.d >= it.x && !S.fly) { S.taken.add(i); item(); } }
    // 공중·구르기 시간
    if (S.air > 0 && !S.fly) { S.air -= dt; if (S.air <= 0) { S.air = 0; S.rec = K.REC; if (!S.cleared && S.combo) { S.combo = 0; say('헛점프! 콤보 초기화', '#ffd0a0', .9); } S.ah = 1; send(); } }
    if (S.roll > 0) { S.roll -= dt; if (S.roll <= 0) { S.roll = 0; if (!S.cleared && S.combo) { S.combo = 0; say('헛구르기! 콤보 초기화', '#ffd0a0', .9); } send(); } }
    if (S.rec > 0) S.rec = Math.max(0, S.rec - dt);
    // 화면
    if (msgT > 0) { msgT -= dt; if (msgT <= 0) { msgE.textContent = S.ex ? '😮‍💨 체력 회복 중…' : z.tip; msgE.style.color = S.ex ? '#ffd0a0' : '#fff'; } }
    [bR, bJ, bO].forEach(b => b.style.filter = S.stun > 0 ? 'grayscale(.7) brightness(.8)' : '');
    bR.style.opacity = S.ex ? .55 : 1;
    const stE = c.$('#rst'); stE.style.width = S.st + '%'; stE.style.background = S.ex ? '#ff5a5f' : S.st < 30 ? '#ffb020' : '#2fd18b';
    c.$('#rbar').style.width = (S.d / FIN * 100) + '%'; c.$('#rz').textContent = z.ic + ' ' + z.n; c.$('#rcb').textContent = '⚡' + S.combo; c.$('#rv').textContent = Math.round(Math.abs(S.v) * 3.6) + 'km/h';
    c.score(Math.floor(S.d), Math.floor(S.d) + 'm');
    if (now - lastSend > 900) { lastSend = now; send(); }
    if (pcv) { const air = S.air > 0 ? Math.sin(Math.PI * (1 - S.air / (S.ad || K.AIR))) * S.ah : 0; TB.runDraw(pcv, RC, [{ k: 'me', name: '나', color: '#ffd23f', d: S.d, air, roll: S.roll > 0, fly: !!S.fly, sw: z.water && !S.air, ex: S.ex, stun: S.stun > 0, combo: S.combo, run: S.run, it: S.itT > 0 ? S.it : '', me: 1 }], ct, pcam); }
    if (S.d >= FIN) { done = 1; send(); c.done(1000 + Math.max(0, Math.round(((c.D || 100) - t) * 12)), `${t.toFixed(1)}초 완주! (최고 ${best}콤보)`); }
  }, 16);
  c.time(100, () => c.done(Math.floor(S.d), Math.floor(S.d) + 'm (미완주)'));
} },
{ id: 'star', n: '한마음 별잡기', cat: '협동', icon: 'team', team: 1, kind: 'team', est: 4, dur: 40, d: '팀원 모두 폰을 기울이면 **큰 화면의 우리 팀 공**이 움직여요. **힘을 모아 별을 먹고 폭탄은 피하기**. 팀마다 경기장이 따로 있어요. **5초 넘게 가만히 있는 팀원이 있으면 그 팀은 별 -1!**', run(c) {
  let tx = 0, ty = 0, src = '';
  c.ar.innerHTML = '<div class="bt sm" id="gp" style="padding:8px 18px;border-radius:14px;background:#262233">우리 팀</div><div class="joy" id="j"><i id="dot"></i></div><div class="msg">폰을 앞뒤·좌우로 기울이세요. 센서가 없으면 원 안을 손가락으로 끌어요. <b>큰 화면을 보세요!</b></div><div class="bt sm" id="ts">별 0개</div>';
  const cl = v => Math.max(-1, Math.min(1, v));
  const o = e => { if (e.gamma == null || src === 'p') return; src = 't'; tx = cl(e.gamma / 30); ty = cl((e.beta - 25) / 30); };
  addEventListener('deviceorientation', o); c.onStop(() => removeEventListener('deviceorientation', o));
  const j = c.$('#j'); const jm = e => { const r = j.getBoundingClientRect(); src = 'p'; tx = cl((e.clientX - r.left - r.width / 2) / (r.width / 2)); ty = cl((e.clientY - r.top - r.height / 2) / (r.height / 2)); };
  j.onpointerdown = e => { try { j.setPointerCapture(e.pointerId); } catch (er) {} jm(e); }; j.onpointermove = e => { if (e.buttons || e.pointerType === 'touch') jm(e); }; j.onpointerup = j.onpointercancel = () => { tx = 0; ty = 0; src = ''; };
  c.every(() => { c.$('#dot').style.transform = `translate(${tx * 60}px,${ty * 60}px)`; }, 50);
  c.every(() => c.send({ t: 'tilt', x: +tx.toFixed(2), y: +ty.toFixed(2) }), 300);
  c.host = v => { if (v == null) return; if (typeof v === 'object') { if (v.name) { const g = c.$('#gp'); g.textContent = v.name; g.style.background = v.color || '#262233'; } if (v.n != null) c.$('#ts').textContent = '별 ' + v.n + '개'; } else c.$('#ts').textContent = '별 ' + v + '개'; };
  c.time(40, () => {});
} },
{ id: 'cheer', n: '함성 대결', cat: '센서', icon: 'mic', kind: 'all', est: 3, dur: 10, d: '폰 마이크에 대고 **크게 함성!** 소리 크기만 재고 **녹음·저장은 안 해요** (마이크가 안 되면 응원 버튼)', run(c) {
  let s = 0, peak = 0;
  TB.shell(c, `폰을 입에서 <b style="color:#ffd23f">한 뼘 떨어뜨리고</b> 크게 함성! · 소리 크기만 재요 (녹음 안 함)`,
    `<div class="gs-big" id="v">0</div><div class="gs-sub" style="margin-top:-6px">점</div>
     <div style="display:flex;align-items:flex-end;gap:5px;height:min(30vh,200px);width:100%;max-width:420px" id="eq">${'<i style="flex:1;height:4%;border-radius:6px 6px 2px 2px;background:#2fd18b;transition:height .06s"></i>'.repeat(12)}</div>
     <div class="gs-meter" aria-hidden="true"><i id="mv"></i></div><div class="gs-sub" id="m">마이크 허용을 눌러 주세요</div>`);
  const bars = [...c.ar.querySelectorAll('#eq i')];
  const lvl = vol => { bars.forEach((b, i) => { const h = Math.max(4, Math.min(100, vol * (0.6 + .8 * Math.abs(Math.sin(i * 1.7 + performance.now() / 120))))); b.style.height = h + '%'; b.style.background = h > 75 ? '#ff5a5f' : h > 45 ? '#ffd23f' : '#2fd18b'; }); c.$('#mv').style.width = vol + '%'; if (vol > peak + 5 && vol > 60) { peak = vol; c.fb(vol > 90 ? '📢 엄청난 함성!' : '🔥 더 크게!', 'gold'); } };
  const tapMode = () => { if (c.over()) return; c.$('#m').textContent = '마이크를 쓸 수 없어요'; c.fb('응원 버튼을 연타하세요!', ''); c.$('#eq').insertAdjacentHTML('afterend', '<button class="pri" id="fbt" style="min-height:110px;width:min(80vw,320px);font:400 34px \'Black Han Sans\'">📣 응원!</button>'); let v2 = 0; c.every(() => { v2 *= .85; lvl(v2); }, 50); c.$('#fbt').onpointerdown = e => { e.preventDefault(); if (!c.paused()) { s += 3; v2 = Math.min(100, v2 + 22); c.score(s); c.$('#v').textContent = s; } }; };
  const gm = navigator.mediaDevices && navigator.mediaDevices.getUserMedia ? navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }) : Promise.reject();
  gm.then(st => {
    if (c.over()) { st.getTracks().forEach(t => t.stop()); return; }
    c.onStop(() => st.getTracks().forEach(t => t.stop()));
    const ac = TB.ac || new (window.AudioContext || window.webkitAudioContext)(); TB.ac = ac; ac.resume();
    const an = ac.createAnalyser(); an.fftSize = 512; ac.createMediaStreamSource(st).connect(an); const buf = new Float32Array(512);
    c.$('#m').textContent = '🎤 듣고 있어요 · 소리 질러!';
    c.every(() => { an.getFloatTimeDomainData(buf); let q = 0; for (const v of buf) q += v * v; const vol = Math.min(100, Math.sqrt(q / 512) * 300); lvl(vol); if (vol > 8 && !c.paused()) { s += Math.round(vol / 10); c.score(s); c.$('#v').textContent = s; } }, 50);
  }).catch(tapMode);
  c.time(10, () => c.done(s, s + '점'));
} },
{ id: 'oe', n: '홀짝 계산기', cat: '두뇌', icon: 'brain', kind: 'brain', est: 3, dur: 30, d: '계산 결과가 **홀수인지 짝수인지** 빠르게 고르기. 틀리면 -1', run(c) {
  let s = 0, r = 0, st = 0, ok = 0, ng = 0, last = '';
  TB.shell(c, `계산 결과가 <b style="color:#ff5a5f">홀수</b>인지 <b style="color:#3d8bff">짝수</b>인지 골라요 · 틀리면 -1 · 5연속마다 +1`,
    `<div class="gs-sub" id="pv" style="min-height:1.4em">&nbsp;</div><div class="bt" id="q" style="font-size:clamp(40px,12vw,68px);position:relative">&nbsp;</div><span class="gs-badge" id="stb" style="position:static" hidden></span>
     <div class="opts" id="op" style="width:100%"><button data-v="1" style="min-height:120px;background:#ff5a5f;color:#fff;font:400 44px 'Black Han Sans'">홀<small style="display:block;font:800 14px 'Gothic A1'">1·3·5·7·9</small></button><button data-v="0" style="min-height:120px;background:#3d8bff;color:#fff;font:400 44px 'Black Han Sans'">짝<small style="display:block;font:800 14px 'Gothic A1'">0·2·4·6·8</small></button></div>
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
    `<div id="rv" style="min-height:1.5em;font:400 clamp(26px,8vw,40px) 'Black Han Sans';color:#2fd18b;transition:transform .2s">${c.lv > 1 ? '원래대로' : '&nbsp;'}</div>
     <div class="qq" id="q" style="width:100%;font:800 clamp(22px,6vw,30px) 'Gothic A1';text-align:center;min-height:3.4em;display:grid;place-items:center;padding:12px;background:#ffffff0d;border-radius:18px;line-height:1.45"></div>
     <div class="opts" id="op" style="width:100%"><button data-v="0" style="background:#ff5a5f;color:#fff;min-height:130px;font:400 clamp(20px,5.5vw,28px) 'Black Han Sans'"></button><button data-v="1" style="background:#3d8bff;color:#fff;min-height:130px;font:400 clamp(20px,5.5vw,28px) 'Black Han Sans'"></button></div>
     <div class="gs-sub" id="sc">점수 0</div>`);
  const q = () => { const it = all[k++ % all.length], sw = c.ri(2); cur = { a: sw }; c.$('#q').textContent = it[0]; const bs = c.ar.querySelectorAll('#op button'); bs[0].textContent = '← ' + (sw ? it[2] : it[1]); bs[1].textContent = (sw ? it[1] : it[2]) + ' →'; };
  let frz = 0; const ans = v => { if (c.paused() || frz || !cur) return; const ok = (v === cur.a) !== !!rev; if (ok) { s++; st++; if (st % 5 === 0) c.fb(`🔥 ${st}연속 정답!`, 'gold'); else c.fb(rev ? '반대로 정답!' : '정답!', 'good'); } else { s--; st = 0; c.fb(rev ? '땡! 지금은 반대쪽이에요 · 0.5초 멈춤' : '땡! -1 · 0.5초 멈춤', 'bad'); } c.score(s, s + '점'); c.$('#sc').textContent = `점수 ${s}` + (st > 1 ? ` · ${st}연속` : '');
    if (ok) { q(); return; } frz = 1; navigator.vibrate && navigator.vibrate(80); const op = c.$('#op'); op.style.opacity = '.35'; op.style.filter = 'grayscale(1)'; c.after(() => { frz = 0; op.style.opacity = ''; op.style.filter = ''; q(); }, 500); };
  c.$('#op').onpointerdown = e => { const b = e.target.closest('button'); if (b) ans(+b.dataset.v); };
  const kd = e => { if (e.key === 'ArrowLeft') ans(0); if (e.key === 'ArrowRight') ans(1); }; document.addEventListener('keydown', kd); c.onStop(() => document.removeEventListener('keydown', kd));
  if (c.lv > 1) c.every(() => { t++; if (t % (c.lv === 3 ? 6 : 9) === 0) { rev = !rev; const e = c.$('#rv'); e.textContent = rev ? '🔄 반대로!' : '원래대로'; e.style.color = rev ? '#ffd23f' : '#2fd18b'; c.$('#q').style.outline = rev ? '3px solid #ffd23f' : ''; if (!TB.calm) e.animate([{ transform: 'scale(1.4)' }, { transform: 'scale(1)' }], 300); TB.tone(rev ? 520 : 780, .1); } }, 1000);
  q(); c.time(30, () => c.done(s, s + '점'));
} },
{ id: 'bal', n: '색깔 풍선', u: '점', cat: '순발력', icon: 'tap', kind: 'speed', est: 3, dur: 25, d: '풍선에 쓰인 **글자 뜻 말고 글자 색**을 보세요! 지시한 **색깔 글씨만 터뜨리기**. 틀리면 -1, **5연속 성공마다 +1**. **5초마다 속도 UP!** 풍선이 점점 빨라지고 많아져요', run(c) {
  const C = [['빨강', '#ff3b30'], ['파랑', '#2f7bff'], ['노랑', '#f5b800'], ['초록', '#18b86a'], ['보라', '#9b4dff']]; let s = 0, ok = 0, bad = 0, stk = 0, tg = c.ri(5), t = 0; const BL = [];
  c.ar.innerHTML = '<div id="tg" style="position:absolute;top:0;left:0;right:0;z-index:5;text-align:center;background:#16141dee;border-radius:16px;padding:8px 6px;font:400 clamp(26px,7.5vw,40px) \'Black Han Sans\';color:#fff;box-shadow:0 4px 0 #0006"></div>'; c.ar.style.overflow = 'hidden';
  const st = () => { c.$('#tg').innerHTML = `글자 색이 <span style="background:${C[tg][1]};color:#fff;padding:0 10px;border-radius:10px">${C[tg][0]}</span>인 것만!`; };
  st(); c.every(() => { let n; do { n = c.ri(5); } while (n === tg); tg = n; st(); c.$('#tg').animate([{ transform: 'scale(1.15)' }, { transform: 'scale(1)' }], 300); }, [8000, 6500, 5000][c.lv - 1]);
  const spawn = () => { const col = c.r() < .38 ? tg : c.ri(5); let word = c.ri(5); if (word === col && c.r() < .8) word = (word + 1 + c.ri(4)) % 5; const b = document.createElement('button'); b.className = 'bal'; b.style.cssText += `background:radial-gradient(circle at 35% 30%,#fff,#e9e6f2);width:92px;height:104px;font:400 30px 'Black Han Sans';color:${C[col][1]};box-shadow:0 4px 0 #0003;z-index:${1 + c.ri(3)}`; b.textContent = C[word][0]; const dur = Math.max(.85, ((4.4 - c.lv * .3) + c.r() * .9) * Math.pow(.86, Math.floor(t / 5))), LW = 98, nL = Math.max(1, Math.floor(c.ar.clientWidth / LW)), nowT = performance.now();
    // 겹치지 않게: 아직 아래쪽에 있는 풍선이 쓰는 줄은 피하고, 비어 있는 줄에 띄워요
    const busy = new Set(BL.filter(q => q.b.isConnected && (nowT - q.at) / 1000 < q.d * .45).map(q => q.l)), free = [...Array(nL).keys()].filter(l => !busy.has(l));
    if (!free.length) return; const ln = free[c.ri(free.length)]; BL.push({ b, l: ln, at: nowT, d: dur }); if (BL.length > 40) BL.splice(0, BL.length - 40);
    b.style.left = Math.floor(ln * (c.ar.clientWidth - 92) / Math.max(1, nL - 1 || 1)) + 'px'; b.style.animationDuration = dur + 's'; b.setAttribute('aria-label', C[col][0] + ' 글씨 ' + C[word][0]);
    b.onpointerdown = () => { if (c.paused()) return; const good = col === tg; if (good) { s++; ok++; stk++; if (stk % 5 === 0) { s++; TB.tone(1200, .08); } } else { s--; bad++; stk = 0; navigator.vibrate && navigator.vibrate(60); } c.score(s, `${s}점`); { const r = b.getBoundingClientRect(), a = c.ar.getBoundingClientRect(), f = document.createElement('div'); f.className = 'gs-float'; f.style.cssText += `left:${r.left - a.left + 30}px;top:${r.top - a.top}px;color:${good ? '#2fd18b' : '#ff5a5f'};z-index:8`; f.textContent = good ? (stk % 5 === 0 ? '🔥+2' : '+1') : '-1'; c.ar.appendChild(f); setTimeout(() => f.remove(), 720); } b.style.pointerEvents = 'none'; b.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.6)', opacity: 0 }], 180).onfinish = () => b.remove(); }; b.onanimationend = () => b.remove(); c.ar.appendChild(b); };
  let acc = 0, lvUp = 0, last = performance.now(); c.every(() => { const nw = performance.now(), dt = (nw - last) / 1000; last = nw; if (c.paused()) return; t += dt; acc += dt; const stg = Math.floor(t / 5); if (stg > lvUp) { lvUp = stg; const u = document.createElement('div'); u.textContent = '⚡ 속도 UP! ×' + (stg + 1); u.style.cssText = "position:absolute;left:0;right:0;top:40%;z-index:9;text-align:center;font:400 clamp(34px,10vw,56px) 'Black Han Sans';color:#ffd23f;text-shadow:0 4px 0 #0008;pointer-events:none"; c.ar.appendChild(u); u.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'scale(1.1)', opacity: 1, offset: .3 }, { transform: 'scale(1)', opacity: 0 }], 900).onfinish = () => u.remove(); TB.tone(880, .12); }
    if (acc > Math.max(.13, [.55, .45, .38][c.lv - 1] * Math.pow(.85, stg))) { acc = 0; spawn(); if (stg >= 2 && c.r() < .3 + stg * .08) spawn(); } }, 40);
  c.time(25, () => c.done(s, `${s}점 (정답 ${ok}·오답 ${bad})`));
} },
{ id: 'gugu', n: '구구단 릴레이', cat: '두뇌', icon: 'brain', kind: 'all', est: 3, dur: 30, d: '구구단 문제가 순서대로 나와요. **맞히면 다음 문제로!** (**2단부터 9단까지** 이어달리기)', run(c) {
  let s = 0, w = 0, dan = 2, b = 1, st = 0; const t0 = performance.now(), PAL = ['#ff5a5f', '#3d8bff', '#ffb020', '#2fd18b', '#b36bff', '#ff4fa3', '#25c7e8', '#ff7a1a'];
  TB.shell(c, `2단부터 9단까지 <b style="color:#ffd23f">이어달리기</b> · 맞혀야 다음 문제로 넘어가요`,
    `<div style="display:flex;gap:4px;width:100%;justify-content:center" id="track">${[2, 3, 4, 5, 6, 7, 8, 9].map(d => `<span data-d="${d}" style="flex:1;max-width:44px;text-align:center;padding:5px 0;border-radius:8px;font:400 15px 'Black Han Sans';background:#262233;color:#a59fba">${d}</span>`).join('')}</div>
     <div class="gs-meter" aria-hidden="true"><i id="pg" style="width:0"></i></div>
     <div class="bt" id="q" style="font-size:clamp(44px,13vw,72px)"></div><div class="opts" id="o" style="width:100%"></div>`);
  const trk = () => c.ar.querySelectorAll('#track span').forEach(e => { const d = +e.dataset.d; e.style.background = d < dan ? '#2fd18b' : d === dan ? '#ffd23f' : '#262233'; e.style.color = d <= dan ? '#16141d' : '#a59fba'; });
  const q = () => { const r = dan * b, set = new Set([r]); while (set.size < 4) { const x = r + (c.ri(2) ? 1 : -1) * (1 + c.ri(c.lv === 3 ? 3 : 9)); if (x > 0) set.add(x); } trk(); c.$('#pg').style.width = ((b - 1) / 9 * 100) + '%'; c.$('#q').textContent = `${dan} × ${b}`; const pal = c.shuf(PAL); c.$('#o').innerHTML = c.shuf([...set]).map((v, i) => `<button data-v="${v}" style="min-height:92px;background:${pal[i]};color:#fff;font:400 38px 'Black Han Sans';box-shadow:0 5px 0 #0004;text-shadow:0 2px 0 #0003">${v}</button>`).join(''); c.$('#o').dataset.r = r; };
  c.$('#o').onpointerdown = e => { const x = e.target.closest('button'); if (!x || c.paused()) return;
    if (x.dataset.v === c.$('#o').dataset.r) { s++; st++; b++; TB.tone(700 + dan * 40, .05); if (b > 9) { b = 1; dan++; if (dan <= 9) c.fb(`🎉 ${dan - 1}단 통과! 이제 ${dan}단`, 'gold'); } else c.fb(st >= 5 && st % 5 === 0 ? `🔥 ${st}연속 정답!` : '정답!', st % 5 === 0 ? 'gold' : 'good');
      if (dan > 9) { const t = (performance.now() - t0) / 1000; c.done(s + Math.max(0, 60 - t), `전 구간 완주 ${t.toFixed(1)}초`); return; } c.score(s, s + '문제'); q(); }
    else { w++; st = 0; x.classList.remove('shake'); void x.offsetWidth; x.classList.add('shake'); x.style.opacity = '.35'; c.fb('다시 골라 보세요', 'bad'); } };
  q(); c.time(30, () => c.done(s, `${s}문제 (정답률 ${Math.round(s / Math.max(1, s + w) * 100)}%)`));
} },
{ id: 'num', n: '숫자 사냥', cat: '순발력', icon: 'grid', kind: 'speed', est: 3, dur: 60, d: '**1부터 순서대로** 최대한 빠르게 누르기! 틀린 숫자를 누르면 **+1초 벌칙**', run(c) {
  let nx = 1, pen = 0; const t0 = performance.now(), N = [9, 16, 25][c.lv - 1], cols = Math.sqrt(N);
  TB.shell(c, `<b style="color:#ffd23f">1부터 ${N}까지 순서대로</b> 빠르게! · 틀린 숫자는 +1초 벌칙`,
    `<div style="display:flex;align-items:center;gap:14px"><div class="gs-sub">다음</div><div class="gs-big" id="nx" style="font-size:clamp(44px,12vw,64px)">1</div><div class="gs-sub" id="tm">0.0초</div></div>
     <div class="cells" id="g" style="width:min(100%,60vh);aspect-ratio:1;grid-template-columns:repeat(${cols},1fr)">${c.shuf([...Array(N)].map((_, i) => i + 1)).map(n => `<button data-n="${n}" style="transition:background .15s,transform .15s;font:400 clamp(22px,7vw,34px) 'Black Han Sans';min-height:0">${n}</button>`).join('')}</div>
     <div class="gs-meter" aria-hidden="true"><i id="pg" style="width:0"></i></div>`);
  c.every(() => { if (nx <= N) c.$('#tm').textContent = ((performance.now() - t0) / 1000 + pen).toFixed(1) + '초'; }, 100);
  c.$('#g').onpointerdown = e => { const b = e.target.closest('button'); if (!b || c.paused() || b.dataset.got) return;
    if (+b.dataset.n === nx) { b.dataset.got = 1; const col = TB.COLS[nx % 12]; b.style.background = col; b.style.borderColor = col; b.style.color = '#fff'; if (!TB.calm) b.animate([{ transform: 'scale(1.25) rotate(-6deg)', boxShadow: `0 0 0 10px ${col}55` }, { transform: 'scale(1)', boxShadow: '0 0 0 0 transparent' }], 300); c.score(nx, nx + '/' + N); c.$('#pg').style.width = (nx / N * 100) + '%';
      if (nx === Math.ceil(N / 2)) c.fb('절반 왔어요!', 'good'); if (nx++ === N) { const s = (performance.now() - t0) / 1000 + pen; c.fb(`🏁 완료! ${s.toFixed(2)}초`, 'gold'); c.done(60000 - s * 1000, s.toFixed(2) + '초' + (pen ? ` (벌칙 ${pen}초)` : '')); return; } c.$('#nx').textContent = nx; }
    else { pen++; c.fb(`${nx}번을 찾아요 · 벌칙 +${pen}초`, 'bad'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); } };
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
    `<div style="font-size:clamp(46px,14vw,70px)" id="lk" aria-hidden="true">🔒</div><div class="bt" id="h" style="font-size:clamp(40px,12vw,60px)">?</div>
     <div style="width:100%;max-width:440px"><div style="display:flex;justify-content:space-between;font:800 14px 'Gothic A1';color:#a59fba"><span id="lo">1</span><span id="hi">${mx}</span></div><div style="position:relative;height:16px;background:#262233;border-radius:8px;overflow:hidden"><i id="rg" style="position:absolute;top:0;bottom:0;left:0;right:0;background:#2fd18b;border-radius:8px;transition:left .3s,right .3s"></i></div></div>
     <form id="f" class="row" style="justify-content:center;width:100%"><input class="ans" id="a" type="number" inputmode="numeric" min="1" max="${mx}" autocomplete="off" aria-label="비밀번호" placeholder="숫자" style="font-size:28px;max-width:180px"><button class="pri" style="min-height:60px">확인</button></form>
     <div class="gs-sub" id="m">시도 0번</div>`);
  const a = c.$('#a'); a.focus();
  c.$('#f').onsubmit = e => { e.preventDefault(); if (c.paused()) return; const v = +a.value; a.value = ''; a.focus(); if (!v || v < 1 || v > mx) { c.fb(`1~${mx} 사이로 입력해요`, 'bad'); return; } if (v < lo || v > hi) c.fb(`힌트 범위(${lo}~${hi}) 밖이에요`, 'bad');
    tr++; c.score(tr, tr + '번 시도'); c.$('#m').textContent = `시도 ${tr}번`;
    if (v === sec) { const s = (performance.now() - t0) / 1000; c.$('#h').textContent = sec; c.$('#lk').textContent = '🔓'; c.fb(`🎉 ${tr}번 만에 열었어요!`, 'gold'); c.done(1000 - (tr - 1) * 80 - s * 3, `${tr}번 만에 열림 (${s.toFixed(1)}초)`); }
    else { if (v < sec) lo = Math.max(lo, v + 1); else hi = Math.min(hi, v - 1); const h = c.$('#h'); h.textContent = v < sec ? `${v} ▲ UP` : `${v} ▼ DOWN`; h.style.color = v < sec ? '#ff5a5f' : '#3d8bff'; c.$('#lo').textContent = lo; c.$('#hi').textContent = hi; c.$('#rg').style.left = ((lo - 1) / mx * 100) + '%'; c.$('#rg').style.right = ((mx - hi) / mx * 100) + '%'; if (v >= lo - 1 && v <= hi + 1) c.fb(`범위 ${lo} ~ ${hi} · 가운데 ${Math.floor((lo + hi) / 2)}을 넣어 봐요`, ''); } };
  c.time(90, () => c.done(0, '시간 초과'));
} },
{ id: 'odd', n: '다른 색 찾기', cat: '관찰', icon: 'grid', kind: 'warm', est: 3, dur: 20, d: '혼자 **색이 살짝 다른 칸** 찾기. 맞힐수록 칸이 늘고 차이가 작아져요', run(c) {
  let s = 0, wr = 0, t1 = performance.now();
  TB.shell(c, `칸들 중에 <b style="color:#ffd23f">혼자 색이 살짝 다른 칸</b>을 찾아 눌러요 · 맞힐수록 어려워져요`,
    `<div class="gs-sub" id="m">1단계 · 2×2</div><div class="cells" id="g" style="width:min(100%,62vh);aspect-ratio:1"></div><div class="gs-meter" aria-hidden="true"><i id="lv" style="width:0"></i></div>`);
  const draw = () => { const n = Math.min(8, 2 + Math.floor(s / 2)), h = c.ri(360), l = 55, dl = Math.max(3, [26, 22, 16][c.lv - 1] - s * 1.2), o = c.ri(n * n), el = c.$('#g'); el.style.gridTemplateColumns = `repeat(${n},1fr)`; el.style.gap = n > 5 ? '4px' : '7px'; el.innerHTML = [...Array(n * n)].map((_, i) => `<button data-o="${i === o ? 1 : 0}" style="background:hsl(${h} 70% ${i === o ? l + dl : l}%);border:0;border-radius:${n > 5 ? 6 : 12}px;aspect-ratio:1;min-height:0" aria-label="칸"></button>`).join(''); c.$('#m').textContent = `${s + 1}번째 · ${n}×${n}`; c.$('#lv').style.width = Math.min(100, (26 - dl) / 23 * 100) + '%'; t1 = performance.now(); };
  c.$('#g').onpointerdown = e => { const b = e.target.closest('button'); if (!b || c.paused()) return;
    if (b.dataset.o === '1') { s++; const dt = (performance.now() - t1) / 1000; c.score(s, s + '개'); c.fb(dt < 1.2 ? `⚡ ${dt.toFixed(1)}초! 눈이 매서워요` : `찾았다! ${s}개`, dt < 1.2 ? 'gold' : 'good'); TB.tone(990, .06); draw(); }
    else { wr++; b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); c.fb('그 칸은 같은 색이에요', 'bad'); if (wr % 3 === 0) { const a = c.$('#g [data-o="1"]'); a && a.animate([{ outline: '4px solid #fff' }, { outline: '0 solid #fff' }], 500); } } };
  draw(); c.time(20, () => c.done(s, s + '개'));
} },
{ id: 'cho', n: '초성 퀴즈', cat: '퀴즈', icon: 'quiz', kind: 'brain', est: 4, dur: 60, d: '**초성을 보고 단어 맞히기**. 모르면 패스 (문제는 진행자가 바꿀 수 있어요)', run(c) {
  const base = Array.isArray(c.content) && c.content.length ? c.content : TB.WORDS; let s = 0, list = c.shuf(base), k = 0, ps = 0;
  TB.shell(c, `초성을 보고 <b style="color:#ffd23f">단어를 입력</b>해요 · 모르면 패스해도 감점 없어요`,
    `<div id="q" style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap"></div><div class="gs-sub" id="hn">&nbsp;</div>
     <form id="f" class="row" style="justify-content:center;width:100%"><input class="ans" id="a" autocomplete="off" aria-label="정답" placeholder="정답 입력" style="font-size:24px;max-width:220px"><button class="pri" style="min-height:58px">정답</button><button type="button" class="ghost" id="ps" style="min-height:58px">패스</button></form>
     <div class="gs-sub" id="m">맞힌 단어 0개</div>`);
  const a = c.$('#a'); a.focus();
  const q = () => { if (k >= list.length) { list = c.shuf(base); k = 0; } c.$('#q').innerHTML = [...TB.cho(list[k].w)].map(ch => ch === ' ' ? '<i style="width:10px"></i>' : `<span style="min-width:clamp(46px,13vw,64px);padding:6px 4px;border-radius:14px;background:#262233;border:2px solid #3a3550;font:400 clamp(32px,10vw,48px) 'Black Han Sans';color:#ffd23f;text-align:center">${TB.esc(ch)}</span>`).join(''); c.$('#hn').textContent = list[k].h ? '💡 힌트: ' + list[k].h : (c.lv === 1 ? '💡 글자 수: ' + list[k].w.length : ' '); };
  c.$('#f').onsubmit = e => { e.preventDefault(); if (c.paused()) return; if (!a.value.trim()) return; if (a.value.replace(/\s/g, '') === list[k].w.replace(/\s/g, '')) { s++; c.score(s, s + '개'); c.fb('정답! ' + list[k].w, s % 5 === 0 ? 'gold' : 'good'); c.$('#m').textContent = `맞힌 단어 ${s}개 · 패스 ${ps}개`; TB.tone(990, .08); k++; q(); } else { c.fb('땡! 다시 생각해 봐요', 'bad'); a.classList.add('shake'); c.after(() => a.classList.remove('shake'), 300); } a.value = ''; a.focus(); };
  c.$('#ps').onclick = () => { ps++; c.fb('정답은 「' + list[k].w + '」', ''); c.$('#m').textContent = `맞힌 단어 ${s}개 · 패스 ${ps}개`; k++; q(); a.focus(); };
  q(); c.time(60, () => c.done(s, s + '개'));
} },
{ id: 'quiz', n: '상식 퀴즈', cat: '퀴즈', icon: 'quiz', kind: 'tense', est: 5, dur: 60, d: '객관식·OX 상식 문제를 **최대한 많이 맞히기**. 틀리면 정답과 해설이 나와요', run(c) {
  const base = Array.isArray(c.content) && c.content.length ? c.content : TB.QUIZ, Q = c.shuf(base); let k = 0, s = 0, w = 0, lock = 0, st = 0;
  TB.shell(c, `문제를 읽고 <b style="color:#ffd23f">정답을 골라요</b> · 틀리면 정답과 해설을 보여 줘요`,
    `<div style="display:flex;justify-content:space-between;width:100%;font:800 14px 'Gothic A1';color:#a59fba"><span id="no">1번 문제</span><span id="sc">✔ 0 · ✘ 0</span></div>
     <div class="qq" id="q" style="width:100%;background:#ffffff0d;border-radius:18px;padding:18px 14px;line-height:1.55"></div><div class="opts one" id="o" style="width:100%"></div><div class="gs-sub" id="x" style="min-height:2.6em;line-height:1.5">&nbsp;</div>`);
  const show = () => { const it = Q[k % Q.length], ox = it.w.length === 1 && /^[OX]$/.test(it.a); c.$('#no').textContent = `${k + 1}번 문제`; c.$('#q').textContent = it.q; const op = ox ? ['O', 'X'] : c.shuf([it.a, ...it.w]); c.$('#o').className = 'opts ' + (ox ? 'ox' : 'one'); c.$('#o').innerHTML = op.map((v, i) => `<button data-v="${TB.esc(v)}" style="min-height:${ox ? 110 : 60}px;${ox ? `font:400 48px 'Black Han Sans';color:#fff;background:${v === 'O' ? '#3d8bff' : '#ff5a5f'}` : 'text-align:left;padding:12px 16px'}">${ox ? v : `<b style="color:#ffd23f;margin-right:8px">${i + 1}</b>` + TB.esc(v)}</button>`).join(''); c.$('#x').textContent = ' '; };
  c.$('#o').onpointerdown = e => { const b = e.target.closest('button'); if (!b || lock || c.paused()) return; lock = 1; const it = Q[k % Q.length], ok = b.dataset.v === it.a;
    if (ok) { s++; st++; c.fb(st >= 3 ? `🔥 ${st}문제 연속 정답!` : '정답!', st >= 3 ? 'gold' : 'good'); TB.tone(990, .08); } else { w++; st = 0; c.fb('아쉬워요!', 'bad'); c.ar.querySelectorAll('#o button').forEach(x => { if (x.dataset.v === it.a) { x.style.background = '#2fd18b'; x.style.color = '#fff'; } }); }
    c.score(s, s + '문제'); c.$('#sc').textContent = `✔ ${s} · ✘ ${w}`; b.style.background = ok ? '#2fd18b' : '#ff4b3e'; b.style.color = '#fff';
    if (!ok) c.$('#x').textContent = '정답: ' + it.a + (it.x ? ' — ' + it.x : ''); else if (it.x) c.$('#x').textContent = it.x;
    c.after(() => { k++; lock = 0; show(); }, ok ? (it.x ? 1000 : 400) : 1700); };
  show(); c.time(60, () => c.done(s, `${s}문제 (정답률 ${Math.round(s / Math.max(1, s + w) * 100)}%)`));
} }
];
TB.byId = id => TB.G.find(g => g.id === id);
/* 우리반 달리기: 시드로 똑같은 코스를 만들고, 서버 시계로 위치를 계산해서 전광판과 폰이 똑같이 움직여요 */
TB.RUNK = { AIR: .62, AIR2: .55, ROLL: .6, REC: .1, STUN: 1.1, V0: 5, DV: .25, VMAX: 7.5, WALK: 1.7, WADE: 1.1, SWIM: 3.4, BOOST: 9, SLOW: 1.2, UP: 6, DOWN: 9, ST_RUN: 14, ST_SWIM: 17, ST_REG: 18, ST_WAKE: 30 };
TB.runSpeed = cb => Math.min(TB.RUNK.VMAX, TB.RUNK.V0 + TB.RUNK.DV * Math.min(cb, 10));
/* 장애물마다 필요한 동작: jump 점프, jump2 2단 점프, roll 구르기(물에서는 잠수) */
TB.RUNREQ = { desk: 'jump', books: 'jump', hurdle: 'jump', vault: 'jump2', rock: 'jump', bar: 'roll', tube: 'roll', wave: 'jump', cake: 'jump', donut: 'roll' };
TB.RUNITEM = [['boost', '🚀', '부스터! 엄청 빨라져요'], ['slow', '🐢', '거북이… 잠깐 느려져요'], ['fwd', '💨', '대포 발사! 앞으로 슝'], ['back', '🌀', '회오리! 뒤로 날아가요'], ['stam', '🧃', '음료수! 체력 가득']];
TB.RUNZ = [
  { a: 0, n: '교실', ic: '🏫', f1: '#e9c79b', f2: '#dcb585', sky: ['#f6e7cf', '#ead2ae'], ob: ['desk', 'books'], tip: '책상·책 더미는 ⬆ 점프!' },
  { a: 56, n: '무지개 운동장', ic: '🌈', f1: '#7fd36b', f2: '#6cc35a', sky: ['#bfe8ff', '#8fd3ff'], ob: ['hurdle', 'vault', 'hurdle'], tip: '높은 뜀틀은 점프를 두 번! (2단 점프)' },
  { a: 112, n: '보라 길', ic: '💜', f1: '#8a63e0', f2: '#7a52d2', sky: ['#2b2257', '#4a3894'], ob: ['bar', 'rock', 'bar'], tip: '낮은 막대는 🔄 구르기로 통과!' },
  { a: 168, n: '수영장', ic: '🏊', f1: '#3fd0ea', f2: '#2fc0dc', sky: ['#d9f6ff', '#a9e8f7'], ob: ['tube', 'wave'], water: 1, tip: '꾹 눌러 헤엄! 튜브는 🤿 잠수, 파도는 점프!' },
  { a: 224, n: '디저트 급식실', ic: '🍰', f1: '#ffc6da', f2: '#ffb3cd', sky: ['#fff0f5', '#ffd9e6'], ob: ['cake', 'donut', 'cake'], meteor: 1, tip: '하늘에서 컵케이크가 떨어져요! 그림자를 피하세요' }
];
TB.runZone = d => { let z = TB.RUNZ[0]; for (const q of TB.RUNZ) if (d >= q.a) z = q; return z; };
TB.runCourse = seed => {
  const R = TB.rng((seed >>> 0) ^ 0x51ed27), obs = [], items = [], met = [], FIN = 280;
  let x = 14; while (x < FIN - 8) { const z = TB.runZone(x), late = x / FIN; obs.push({ x: Math.round(x * 10) / 10, type: z.ob[Math.floor(R() * z.ob.length)] }); x += (late < .2 ? 12 : late < .6 ? 10 : 8.5) + R() * 5; }
  for (let y = 22; y < FIN - 10; y += 16 + R() * 8) { if (!obs.some(o => Math.abs(o.x - y) < 2.5)) items.push({ x: Math.round(y * 10) / 10 }); }
  for (let y = 228; y < FIN - 3; y += 6 + R() * 3) met.push({ x: Math.round(y * 10) / 10, o: R() * 3, p: 2.4 + R() * .9 });
  return { fin: FIN, obs, items, met };
};
TB.runMet = (m, t) => { if (t < 2) return { tau: 9, hit: 0 }; const k = Math.ceil((t - m.o) / m.p), T = m.o + k * m.p; const since = t - (T - m.p); return { tau: T - t, since }; }; // tau: 떨어지기까지 남은 초, since: 직전 충돌 후 지난 초
/* 가속까지 계산한 위치 (폰이 보낸 상태 + 서버 시계) */
TB.runInt = (d, v, vt, a, dt) => { if (dt <= 0) return d; if (!a || v === vt) return d + v * dt; const tA = Math.abs(vt - v) / a, sg = vt > v ? 1 : -1; if (dt <= tA) return d + v * dt + .5 * sg * a * dt * dt; return d + v * tA + .5 * sg * a * tA * tA + vt * (dt - tA); };
TB.runPos = (f, now) => { if (!f) return { d: 0 }; const go = Math.max(f.at, f.su || 0), dt = (now - go) / 1000;
  const air = f.au && now < f.au ? Math.sin(Math.PI * (1 - (f.au - now) / (f.ad || 650))) * (f.ah || 1) : 0;
  return { run: !!f.r, sw: !!f.sw, ex: !!f.ex, d: now > go ? TB.runInt(f.d, f.v, f.vt == null ? f.v : f.vt, f.a || 0, dt) : f.d, air: Math.max(0, air), roll: f.ru && now < f.ru, fly: f.fu && now < f.fu, stun: f.su && now < f.su, cb: f.cb || 0, it: f.iu && now < f.iu ? f.it : '' }; };
TB.runDraw = (cv, RC, P, t, cam) => {
  const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return; if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = W * dpr; cv.height = H * dpr; } const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
  const FIN = RC.fin, act = P.length ? P : [{ d: 0 }], lead = Math.max(...act.map(p => p.d)), tail = Math.min(...act.map(p => p.d));
  const want = Math.max(cam.min || 26, Math.min(cam.max || 60, lead - tail + 16)); cam.span = cam.span ? cam.span + (want - cam.span) * .04 : want;
  const L0 = Math.max(-4, Math.min(FIN + 10 - cam.span, lead + 9 - cam.span)); cam.l = cam.l == null ? L0 : cam.l + (L0 - cam.l) * .1;
  const ppm = W / cam.span, X = m => (m - cam.l) * ppm, top = Math.round(H * .24), bot = H - 6, bh = bot - top, n = Math.max(1, P.length), lh = bh / n;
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
  // 트랙
  TB.RUNZ.forEach((z, i) => { const a = Math.max(0, X(i ? z.a : -30)), b = Math.min(W, X(i + 1 < TB.RUNZ.length ? TB.RUNZ[i + 1].a : FIN + 40)); if (b <= a) return;
    for (let k = 0; k < n; k++) { x.fillStyle = k % 2 ? z.f2 : z.f1; x.fillRect(a, top + k * lh, b - a + 1, lh + 1); }
    if (z.water) { x.strokeStyle = '#ffffff66'; x.lineWidth = 1.5; for (let k = 0; k < n; k++) { const yy = top + k * lh + lh * .3; x.beginPath(); for (let px = a; px < b; px += 10) { const y2 = yy + Math.sin(px * .06 + t * 3 + k) * 2.5; px === a ? x.moveTo(px, y2) : x.lineTo(px, y2); } x.stroke(); } } });
  if (n > 1) { x.strokeStyle = '#ffffff88'; x.lineWidth = 1.5; x.setLineDash([10, 8]); for (let k = 1; k < n; k++) { x.beginPath(); x.moveTo(0, top + k * lh); x.lineTo(W, top + k * lh); x.stroke(); } x.setLineDash([]); }
  for (let m = Math.ceil(cam.l / 10) * 10; X(m) < W; m += 10) { if (m <= 0 || m >= FIN) continue; x.fillStyle = '#ffffff55'; x.fillRect(X(m) - 1, top, 2, bh); x.fillStyle = '#00000066'; x.font = `800 ${Math.max(10, Math.min(14, H * .022))}px "Gothic A1",sans-serif`; x.textAlign = 'center'; x.fillText(m + 'm', X(m), top - 8); }
  if (X(0) > -10 && X(0) < W) { x.fillStyle = '#fff'; x.fillRect(X(0) - 3, top, 6, bh); }
  // 결승 아치
  if (X(FIN) < W + 40) { const fx = X(FIN), cs = Math.max(6, Math.min(16, lh / 2)); for (let k = 0; k * cs < bh; k++) for (let j = 0; j < 2; j++) { x.fillStyle = (k + j) % 2 ? '#111' : '#fff'; x.fillRect(fx + j * cs, top + k * cs, cs, Math.min(cs, bot - top - k * cs)); }
    x.fillStyle = '#ff5a5f'; x.fillRect(fx - 6, top * .15, 8, top * .85); x.fillRect(fx + cs * 2 - 2, top * .15, 8, top * .85); RR(fx - 40, top * .1, cs * 2 + 80, top * .32, 8); x.fill(); x.fillStyle = '#fff'; x.font = `400 ${Math.max(12, top * .2)}px "Black Han Sans",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🏁 결승', fx + cs, top * .26); }
  // 장애물 (레인마다)
  const os = Math.max(8, Math.min(lh * .62, ppm * 1.3, 46));
  const chip = (cx, txt, bg) => { x.font = `800 ${Math.max(11, Math.min(15, H * .025))}px "Gothic A1",sans-serif`; const w2 = x.measureText(txt).width + 12, h2 = Math.max(18, H * .035); x.fillStyle = bg; RR(cx - w2 / 2, top - h2 - 6, w2, h2, h2 / 2); x.fill(); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, cx, top - h2 / 2 - 6); };
  for (const o of RC.obs) { const ox = X(o.x); if (ox < -50 || ox > W + 50) continue;
    for (let k = 0; k < n; k++) { const cy = top + k * lh + lh * .62; TB.runOb(x, o.type, ox, cy, os, t); }
    const rq = TB.RUNREQ[o.type]; chip(ox, rq === 'jump2' ? '⬆⬆ 2단' : rq === 'roll' ? (o.type === 'tube' ? '🤿 잠수' : '🔄 구르기') : '⬆ 점프', rq === 'jump2' ? '#ff7a1a' : rq === 'roll' ? '#9b5cff' : '#3d8bff'); }
  for (const it of RC.items || []) { const ix = X(it.x); if (ix < -30 || ix > W + 30) continue; const bs = Math.max(8, Math.min(lh * .5, ppm * .9, 30));
    for (let k = 0; k < n; k++) { const cy = top + k * lh + lh * .45 + Math.sin(t * 3 + k) * bs * .12; x.fillStyle = '#ffd23f'; RR(ix - bs / 2, cy - bs / 2, bs, bs, bs * .22); x.fill(); x.strokeStyle = '#c48a00'; x.lineWidth = 2; x.stroke(); x.fillStyle = '#7a4b00'; x.font = `400 ${bs * .72}px "Black Han Sans",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', ix, cy + 1); } }
  for (const m of RC.met || []) { const mx = X(m.x); if (mx < -60 || mx > W + 60) continue; const st = TB.runMet(m, t), rw = ppm * 1.3;
    if (st.tau < 1.3) { const k = 1 - st.tau / 1.3; x.fillStyle = `rgba(255,40,60,${.15 + k * .35})`; RR(mx - rw, top, rw * 2, bh, 10); x.fill(); x.strokeStyle = '#ff2d55'; x.lineWidth = 2; x.setLineDash([6, 5]); x.strokeRect(mx - rw, top, rw * 2, bh); x.setLineDash([]);
      const my = -40 + (top + bh * .5 + 40) * k * k, ms = Math.max(14, Math.min(46, ppm * 1.4)); x.font = `${ms}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🧁', mx, my); x.fillStyle = '#ff9f1a99'; for (let q = 1; q < 4; q++) { x.beginPath(); x.arc(mx, my - q * ms * .5, ms * (.3 - q * .06), 0, 7); x.fill(); } }
    else if (st.since < .35) { const k = st.since / .35; x.fillStyle = `rgba(255,200,80,${.6 * (1 - k)})`; x.beginPath(); x.arc(mx, top + bh / 2, rw * (1 + k * 1.5), 0, 7); x.fill(); x.font = `${Math.max(16, ppm * 1.6)}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('💥', mx, top + bh / 2); } }
  // 선수
  const now = t, sz = Math.max(10, Math.min(lh * .55, ppm * .75, 34)), fs = Math.max(10, Math.min(18, Math.max(sz * .75, lh * .32)));
  P.forEach((p, i) => { const px = X(p.d), base = top + i * lh + lh * .66; if (px < -60 || px > W + 60) return;
    const ph = p.d * 2.6, up = (p.air || 0) * Math.max(sz * 2.1, lh * .55) * (p.fly ? 1.6 : 1), bob = p.air || p.roll ? 0 : Math.abs(Math.sin(ph * 1.6)) * sz * .12;
    if (p.roll) { x.save(); x.translate(px, base - sz * .5); x.rotate(p.d * 3); x.fillStyle = p.color; x.beginPath(); x.arc(0, 0, sz * .55, 0, 7); x.fill(); x.strokeStyle = '#2a1f3d'; x.lineWidth = 2; x.stroke(); x.fillStyle = '#fff'; x.beginPath(); x.arc(sz * .2, -sz * .1, sz * .12, 0, 7); x.fill(); x.restore(); }
    if (p.sw && !p.air && !p.roll) { x.strokeStyle = '#ffffffaa'; x.lineWidth = 2; x.beginPath(); x.ellipse(px, base - sz * .35, sz * .85, sz * .22, 0, 0, 7); x.stroke(); }
    x.fillStyle = '#0000003a'; x.beginPath(); x.ellipse(px, base + sz * .15, sz * (.75 - (p.air || 0) * .3), sz * .2, 0, 0, 7); x.fill();
    if (p.run && !p.stun && !p.air) { x.fillStyle = '#ffffff66'; for (let k = 1; k <= 3; k++) { x.beginPath(); x.arc(px - sz * (.5 + k * .35), base - sz * .05 - (k % 2) * sz * .12, sz * (.16 - k * .03), 0, 7); x.fill(); } }
    if (p.combo >= 3 && !p.stun) { for (let k = 1; k <= 4; k++) { x.fillStyle = `rgba(255,210,63,${.5 - k * .1})`; x.beginPath(); x.arc(px - k * sz * .55, base - sz * .6 - up, sz * (.32 - k * .05), 0, 7); x.fill(); } }
    if (p.roll) { /* 이미 공 모양으로 그렸어요 */ } else {
    x.save(); x.translate(px, base - up - bob + (p.sw && !p.air ? sz * .45 : 0)); if (p.stun) x.rotate(-1.35); else if (p.air && p.air > 1.05) x.rotate((p.d * 4) % 6.283);
    x.strokeStyle = '#2a1f3d'; x.lineWidth = Math.max(2, sz * .16); x.lineCap = 'round';
    const lg = p.air ? .4 : Math.sin(ph * 1.6); x.beginPath(); x.moveTo(-sz * .2, -sz * .15); x.lineTo(-sz * .2 + lg * sz * .3, sz * .05); x.moveTo(sz * .2, -sz * .15); x.lineTo(sz * .2 - lg * sz * .3, sz * .05); x.stroke();
    const g = x.createLinearGradient(-sz * .5, -sz * 1.4, sz * .5, 0); g.addColorStop(0, '#ffffff99'); g.addColorStop(.25, p.color); g.addColorStop(1, p.color);
    x.fillStyle = g; RR(-sz * .55, -sz * 1.45, sz * 1.1, sz * 1.32, sz * .55); x.fill(); x.strokeStyle = p.me || p.hi ? '#fff' : '#2a1f3d'; x.lineWidth = p.me || p.hi ? 3 : Math.max(1.2, sz * .08); x.stroke();
    x.fillStyle = '#fff'; x.beginPath(); x.ellipse(sz * .02, -sz * .95, sz * .17, sz * .2, 0, 0, 7); x.ellipse(sz * .34, -sz * .95, sz * .17, sz * .2, 0, 0, 7); x.fill();
    x.fillStyle = '#1a1530'; if (p.stun) { x.font = `${sz * .3}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('×', sz * .02, -sz * .95); x.fillText('×', sz * .34, -sz * .95); } else { x.beginPath(); x.arc(sz * .07, -sz * .93, sz * .09, 0, 7); x.arc(sz * .39, -sz * .93, sz * .09, 0, 7); x.fill(); }
    x.fillStyle = '#ff8fa3aa'; x.beginPath(); x.arc(-sz * .22, -sz * .68, sz * .1, 0, 7); x.fill();
    if (p.sw && !p.air) { x.fillStyle = '#3fd0eacc'; x.fillRect(-sz * .7, -sz * .45, sz * 1.4, sz * .5); }
    x.restore(); }
    if (p.ex && !p.stun) { x.font = `${Math.max(11, sz * .6)}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('😮‍💨', px - sz * .9, base - sz * 1.2 - up); }
    if (p.it) { const ic = (TB.RUNITEM.find(q => q[0] === p.it) || [])[1]; if (ic) { x.font = `${Math.max(14, sz * .9)}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ic, px + sz * .2, base - sz * 2.1 - up); } }
    if (p.stun) { x.font = `${Math.max(12, sz * .7)}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('💫', px, base - sz * 1.3); }
    // 이름표
    const lb = (p.rank ? (p.rank <= 3 ? ['🥇', '🥈', '🥉'][p.rank - 1] : p.rank + '등') + ' ' : '') + p.name; x.font = `800 ${fs}px "Gothic A1",sans-serif`; const tw = x.measureText(lb).width + 10;
    const ty = lh < 34 ? base - sz * .65 : base - up - bob - sz * 1.45 - fs * .75, tx = lh < 34 ? px - sz * .8 - tw : px - tw / 2;
    x.fillStyle = p.me || p.hi ? '#ffd23f' : '#1a1530cc'; RR(tx, ty - fs * .65, tw, fs * 1.3, fs * .5); x.fill(); x.fillStyle = p.me || p.hi ? '#1a1530' : '#fff'; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(lb, tx + 5, ty);
    if (p.combo >= 2 && !p.stun) { x.fillStyle = '#ffd23f'; x.font = `400 ${Math.max(11, fs * .9)}px "Black Han Sans",sans-serif`; x.textAlign = 'left'; x.fillText('⚡' + p.combo, px + sz * .7, base - sz * 1.1 - up); }
  });
  if (P.length > 1) { // 전체 코스 미니맵: 모두의 위치
    const mx0 = 70, mx1 = W - 70, my = Math.max(26, top * .82), mw = mx1 - mx0, MX = m => mx0 + Math.max(0, Math.min(1, m / FIN)) * mw;
    x.fillStyle = '#1a1530aa'; RR(mx0 - 12, my - 13, mw + 24, 26, 13); x.fill();
    TB.RUNZ.forEach((z2, i2) => { const a2 = MX(z2.a), b2 = MX(i2 + 1 < TB.RUNZ.length ? TB.RUNZ[i2 + 1].a : FIN); x.fillStyle = z2.f1; x.fillRect(a2, my - 4, b2 - a2, 8); });
    x.strokeStyle = '#ffffffcc'; x.lineWidth = 2; x.strokeRect(MX(cam.l), my - 9, Math.max(6, MX(cam.l + cam.span) - MX(cam.l)), 18);
    P.forEach(p => { x.fillStyle = p.color; x.beginPath(); x.arc(MX(p.d), my, p.me || p.hi ? 7 : 5, 0, 7); x.fill(); x.strokeStyle = '#1a1530'; x.lineWidth = 1.5; x.stroke(); });
    x.fillStyle = '#fff'; x.font = '800 12px "Gothic A1",sans-serif'; x.textBaseline = 'middle'; x.textAlign = 'right'; x.fillText('출발', mx0 - 16, my); x.textAlign = 'left'; x.fillText('🏁', mx1 + 16, my); }
  const offL = P.filter(p => X(p.d) < -20).sort((a, b) => b.d - a.d); if (offL.length) { // 화면 밖(뒤쪽) 친구들 이름표
    const fs2 = Math.max(11, Math.min(15, H * .026)), rows = Math.min(offL.length, Math.floor(bh / (fs2 * 1.7)) - 1); x.font = `800 ${fs2}px "Gothic A1",sans-serif`; x.textAlign = 'left'; x.textBaseline = 'middle';
    offL.slice(0, rows).forEach((p, k) => { const yy = top + 10 + k * fs2 * 1.7 + fs2, lb = `◀ ${p.name} ${Math.floor(p.d)}m`, w2 = x.measureText(lb).width + 14; x.fillStyle = '#1a1530dd'; RR(6, yy - fs2 * .75, w2, fs2 * 1.5, fs2 * .7); x.fill(); x.fillStyle = p.color; x.beginPath(); x.arc(14, yy, 3, 0, 7); x.fill(); x.fillStyle = '#fff'; x.fillText(lb, 20, yy); });
    if (offL.length > rows) { x.fillStyle = '#fff'; x.fillText(`… 외 ${offL.length - rows}명`, 10, top + 10 + rows * fs2 * 1.7 + fs2); } }
  const behind = 0; if (behind) { x.fillStyle = '#1a1530dd'; RR(8, top + 8, 120, 30, 15); x.fill(); x.fillStyle = '#fff'; x.font = '800 15px "Gothic A1",sans-serif'; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(`◀ 뒤에 ${behind}명`, 20, top + 23); }
  const z = zAt(Math.max(0, lead)); x.fillStyle = '#1a1530cc'; x.font = `400 ${Math.max(14, Math.min(26, H * .045))}px "Black Han Sans",sans-serif`; const zt = z.ic + ' ' + z.n, zw = x.measureText(zt).width + 26; RR(W / 2 - zw / 2, 8, zw, Math.max(24, H * .06), 14); x.fill(); x.fillStyle = '#ffd23f'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(zt, W / 2, 8 + Math.max(24, H * .06) / 2);
  if (t < 0) { x.fillStyle = '#000a'; x.fillRect(0, 0, W, H); x.fillStyle = '#ffd23f'; x.font = `400 ${Math.min(W, H) * .35}px "Black Han Sans",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(Math.ceil(-t), W / 2, H / 2); }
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
