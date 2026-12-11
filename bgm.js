/* 우리반 오락실 — 게임별 배경음악 (전광판 전용)
   모든 곡은 이 파일의 악보 설정으로 브라우저에서 바로 만들어요 (Web Audio, 외부 음원·저작권 음원 없음).
   곡을 바꾸려면 아래 TRACKS의 설정만 고치면 돼요. 게임 ID → 곡 연결은 TRACKS의 키 이름이에요.

   설정 항목
   bpm      빠르기
   root     으뜸음 (MIDI 번호, 60 = 가운데 도)
   sc       음계 이름 (SC 참고)
   prog     마디별 화음 (음계의 몇 번째 음 위에 쌓는지, 0부터). 4~8마디
   rh       멜로디 리듬 16칸: x 새 음, - 늘임, . 쉼
   bass     베이스 16칸: 0 근음, 1 3음, 2 5음, 8 한 옥타브 위 근음, . 쉼
   dr       드럼 16칸 세 줄 [킥, 스네어/손뼉, 하이햇]: x 침, o 약하게, . 쉼
   lead     멜로디 음색: sq 네모파, tri 세모파, saw 톱니(부드럽게 거름), bell 종, pluck 뜯는 소리, none 멜로디 없음
   pad      화음 깔기 음색 (없으면 생략): pad 부드러운 화음, arp 분산화음, organ 오르간
   oct      멜로디 옥타브 이동 (-1, 0, 1)
   sw       스윙 (0~0.25)
   vol      곡 음량 배율
   perc     드럼 음색: std 기본, tom 북, click 시계 똑딱, clap 손뼉, soft 부드럽게
   pan      멜로디를 좌우로 번갈아 보내기 (1이면 켬)
*/
(function () {
  const SC = {
    maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10], dor: [0, 2, 3, 5, 7, 9, 10], mix: [0, 2, 4, 5, 7, 9, 10],
    hmin: [0, 2, 3, 5, 7, 8, 11], lyd: [0, 2, 4, 6, 7, 9, 11], phr: [0, 1, 3, 5, 7, 8, 10], pent: [0, 2, 4, 7, 9], mpent: [0, 3, 5, 7, 10], whole: [0, 2, 4, 6, 8, 10]
  };
  const TRACKS = {
    // 순발력·연타: 빠르고 밝게
    tap:    { bpm: 168, root: 60, sc: 'maj', prog: [0, 3, 4, 0], rh: 'x.x.x.xxx.x.x-x.', bass: '0.0.8.0.0.0.8.2.', dr: ['x...x...x...x...', '....x.......x...', 'x.x.x.x.x.x.x.x.'], lead: 'sq', pad: 'arp', oct: 1 },
    shake:  { bpm: 150, root: 62, sc: 'mix', prog: [0, 6, 3, 0], rh: 'x--x--x-x--x--x.', bass: '0..0..2.0..0..1.', dr: ['x..x..x.x..x....', '....x.......x..x', 'o.xo.xo.xo.xo.x.'], lead: 'pluck', sw: .18 },
    rub:    { bpm: 118, root: 57, sc: 'dor', prog: [0, 3, 0, 4, 0, 3, 6, 4], rh: '..x.x..x..x.x...', bass: '0..0.2..0.80..2.', dr: ['x.....x...x.....', '....x.......x.o.', 'xxoxxxoxxxoxxxox'], lead: 'saw', sw: .1 },
    mole:   { bpm: 140, root: 64, sc: 'pent', prog: [0, 3, 4, 2], rh: 'x.xx..x.x.xx..x.', bass: '0...2...0...2...', dr: ['x.......x.......', '....x..o....x...', '..x...x...x...x.'], lead: 'bell', perc: 'tom' },
    rps:    { bpm: 132, root: 65, sc: 'lyd', prog: [0, 1, 0, 4], rh: 'x-.xx-.x.x-.xx..', bass: '0.2.1.2.0.2.1.8.', dr: ['x..x....x..x....', '....x.......x...', 'x...x...x...x...'], lead: 'tri', perc: 'clap' },
    // 음악·박자 게임: 게임 소리와 겹치지 않게 아주 조용한 화음만
    piano:  { bpm: 72, root: 48, sc: 'maj', prog: [0, 5, 3, 4], rh: '................', bass: '0...............', dr: ['................', '................', '................'], lead: 'none', pad: 'pad', vol: .55 },
    beat:   { bpm: 60, root: 45, sc: 'dor', prog: [0, 0, 3, 3], rh: '................', bass: '0...............', dr: ['................', '................', '................'], lead: 'none', pad: 'pad', vol: .4 },
    // 감각·시간
    ten:    { bpm: 100, root: 69, sc: 'whole', prog: [0, 1, 0, 2], rh: 'x.......x...x...', bass: '0.......0.......', dr: ['x...............', '................', 'x...x...x...x...'], lead: 'bell', perc: 'click', vol: .8 },
    react:  { bpm: 124, root: 57, sc: 'hmin', prog: [0, 0, 5, 4], rh: 'x...x.x.....x...', bass: '00000000000000.0', dr: ['x...x...x...x...', '................', '..x...x...x...x.'], lead: 'sq', oct: 0 },
    // 조작
    lemon:  { bpm: 172, root: 62, sc: 'phr', prog: [0, 1, 0, 6], rh: 'xx.xx.x.xx.xx.x.', bass: '0.0..0.0.0..1.2.', dr: ['x..x..x.x..x..x.', '..x..x..x.x..x..', 'xxxxxxxxxxxxxxxx'], lead: 'pluck', perc: 'tom' },
    tower:  { bpm: 120, root: 60, sc: 'maj', prog: [0, 1, 2, 3, 4, 5, 3, 4], rh: 'x-x-x-x-x-x-x---', bass: '0.......2.......', dr: ['x.......x.......', '....x.......x...', 'x.x.x.x.x.x.x.x.'], lead: 'tri', pad: 'arp' },
    lines:  { bpm: 136, root: 62, sc: 'dor', prog: [0, 6, 5, 6], rh: 'x.x-xx..x.x-x...', bass: '0.8.0.8.0.8.0.8.', dr: ['x...x...x...x...', '..o.x.....o.x...', '.x.x.x.x.x.x.x.x'], lead: 'sq', oct: 0 },
    meteor: { bpm: 128, root: 58, sc: 'whole', prog: [0, 3, 1, 4], rh: 'x--.x--.x-x-x--.', bass: '0..0..0.2..2..2.', dr: ['x.....x...x.....', '....x.......x...', 'ooxoooxoooxoooxo'], lead: 'saw', pad: 'arp' },
    // 레이스: 추진력 있게
    kart:   { bpm: 160, root: 64, sc: 'mix', prog: [0, 6, 3, 4, 0, 6, 5, 4], rh: 'x.xx.x.xx.x.xxx.', bass: '0808080808080808', dr: ['x...x...x...x...', '....x.......x...', 'xoxoxoxoxoxoxoxo'], lead: 'saw', oct: 0 },
    run:    { bpm: 156, root: 67, sc: 'maj', prog: [0, 4, 5, 3, 0, 4, 3, 4], rh: 'x..x..x.x..x..x.', bass: '0.00.00.0.00.02.', dr: ['x..x..x.x..x..x.', '....x.......x...', 'x.x.x.x.x.x.x.x.'], lead: 'sq', pad: 'arp', oct: 0 },
    // 팀·함성
    star:   { bpm: 140, root: 65, sc: 'lyd', prog: [0, 1, 4, 3], rh: 'x---x.x.x---x...', bass: '0...0.2.0...1...', dr: ['x.......x.x.....', '....x.......x...', 'x.xxx.xxx.xxx.xx'], lead: 'bell', pad: 'pad' },
    circuit: { bpm: 96, root: 57, sc: 'dor', prog: [0, 3, 5, 3], rh: 'x...x...x...x.x.', bass: '0...0...0...0...', dr: ['x.......x.......', '....x.......x...', '..x...x...x...x.'], lead: 'organ', perc: 'clap' },
    cheer:  { bpm: 104, root: 55, sc: 'mix', prog: [0, 0, 6, 3], rh: '....x.x.....x.x.', bass: '0.......0.......', dr: ['x.x.....x.x.....', '....x.......x...', '................'], lead: 'organ', perc: 'clap' },
    // 두뇌·퀴즈: 경쾌하고 또렷하게
    oe:     { bpm: 128, root: 64, sc: 'maj', prog: [0, 2, 3, 4], rh: 'x.x.xx.xx.x.x...', bass: '0..2..0.1..2..0.', dr: ['x.......x...x...', '....x.......x...', 'x...x...x...x...'], lead: 'pluck' },
    lr:     { bpm: 138, root: 60, sc: 'mix', prog: [0, 3, 6, 0], rh: 'x...x...x.x.x...', bass: '0.2.0.2.0.2.0.2.', dr: ['x.....x.x.......', '....x.......x...', 'x.x.x.x.x.x.x.x.'], lead: 'tri', pan: 1 },
    bal:    { bpm: 146, root: 67, sc: 'pent', prog: [0, 2, 3, 1], rh: 'x.x.x...x.x.x-x.', bass: '0...0...2...2...', dr: ['x.......x.......', '....x..x....x...', '.xx..xx..xx..xx.'], lead: 'bell', perc: 'soft' },
    gugu:   { bpm: 150, root: 62, sc: 'maj', prog: [0, 4, 0, 4, 3, 0, 4, 0], rh: 'x.x.x.x.x-x-x---', bass: '0...2...0...2...', dr: ['x...x...x...x...', '..x...x...x...x.', '................'], lead: 'sq', oct: 0 },
    num:    { bpm: 142, root: 57, sc: 'min', prog: [0, 6, 5, 4], rh: 'x.x.x.x.....x.x.', bass: '0.0.0.0.2.2.2.2.', dr: ['x.x.....x.x.....', '....x.......x...', 'xx.xxx.xxx.xxx.x'], lead: 'pluck', oct: 0 },
    flash:  { bpm: 92, root: 64, sc: 'lyd', prog: [0, 1, 5, 1], rh: 'x---..x-x---..x.', bass: '0.......1.......', dr: ['x...............', '........o.......', '..o...o...o...o.'], lead: 'bell', pad: 'pad', perc: 'soft' },
    safe:   { bpm: 112, root: 50, sc: 'min', prog: [0, 3, 0, 4], rh: '.x..x..x.x..x...', bass: '0.1.2.1.0.1.2.8.', dr: ['x.......x.......', '....o.......o...', 'x.xxx.xxx.xxx.xx'], lead: 'tri', sw: .22, perc: 'soft' },
    odd:    { bpm: 120, root: 62, sc: 'dor', prog: [0, 1, 2, 1], rh: 'x.x...x.x.x...x.', bass: '0.....2.0.....1.', dr: ['x.....x.........', '....x.......x...', 'x...x.x.x...x.x.'], lead: 'pluck', pad: 'pad' },
    cho:    { bpm: 132, root: 63, sc: 'pent', prog: [0, 4, 1, 3], rh: 'xx..x.x.xx..x...', bass: '0..0..2.0..0..2.', dr: ['x..x....x..x....', '....x.......x...', 'x.x.x.x.x.x.x.x.'], lead: 'tri', oct: 1 },
    quiz:   { bpm: 136, root: 65, sc: 'maj', prog: [0, 5, 1, 4], rh: 'x.xxx.x.x.xxx...', bass: '0.2.8.2.0.2.8.2.', dr: ['x...x...x...x...', '....x..x....x...', '.x.x.x.x.x.x.x.x'], lead: 'sq', pad: 'organ' },
    // 폭탄 해체: 절제된 긴장감 (멜로디 거의 없이 똑딱과 낮은 맥박)
    bomb:   { bpm: 96, root: 45, sc: 'phr', prog: [0, 1, 0, 1, 0, 1, 6, 5], rh: 'x...............', bass: '0..0..0.0..0..0.', dr: ['x.......x.......', '................', 'x.x.x.x.x.x.x.x.'], lead: 'saw', perc: 'click', oct: 0, vol: .85 },
    // 게임 밖 화면
    fun:    { bpm: 144, root: 60, sc: 'mix', prog: [0, 3, 4, 3], rh: 'x.x-x.x-xx.x-x..', bass: '0.8.0.8.2.8.2.8.', dr: ['x...x...x...x...', '....x.....x.x...', 'xxx.xxx.xxx.xxx.'], lead: 'sq' },
    party:  { bpm: 126, root: 62, sc: 'maj', prog: [0, 3, 1, 4, 0, 3, 4, 0], rh: 'x-x-x---x.x.x---', bass: '0.0.2.2.0.0.1.2.', dr: ['x...x.....x.x...', '....x.......x...', 'x.xxx.xxx.xxx.xx'], lead: 'bell', pad: 'organ' }
  };
  const f = m => 440 * Math.pow(2, (m - 69) / 12);
  let ac = null, master = null, bus = null, rvIn = null, timer = null, cur = null, on = false;
  /* 곡 하나 연주기: 도입 4마디 → 본 악절 → 변주 → (반복할 때마다 조금씩 바뀜) */
  /* 긴장 모드 (게임 진행 중): 밝은 음계를 어두운 음계로 바꾸고, 낮은 맥박 베이스와 잘게 쪼갠 하이햇을 더해요.
     남은 시간이 10초 아래면 (urgent) 빨라지고 경고음처럼 높은 음이 깔려요 */
  const DARK = { maj: 'min', lyd: 'dor', mix: 'phr', pent: 'mpent', dor: 'hmin', min: 'hmin', whole: 'whole', hmin: 'hmin', phr: 'phr', mpent: 'mpent' };
  let urgent = false;
  const makeTrack = (id, sd, tense) => {
    const T0 = TRACKS[id] || TRACKS.fun, T = tense ? { ...T0, sc: DARK[T0.sc] || T0.sc, bpm: Math.max(T0.bpm, 96) } : T0, sc = SC[T.sc], prog = T.prog, L = prog.length, vol = T.vol || 1; let spb = 60 / T.bpm / 4;
    let s = 0; for (const ch of id) s = (s * 31 + ch.charCodeAt(0)) >>> 0; s ^= (sd || 1) * 2654435761 >>> 0;
    const rnd = n => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s % n; };
    const deg = (d, oct = 0) => { const n = sc.length, k = ((d % n) + n) % n, o = Math.floor(d / n); return T.root + sc[k] + 12 * (o + oct); };
    const chord = b => { const d = prog[b % L]; return [deg(d), deg(d + (sc.length > 5 ? 2 : 1)), deg(d + (sc.length > 5 ? 4 : 2))]; };
    const g = ac.createGain(); g.gain.value = 0.0001; g.connect(bus); if (rvIn) g.connect(rvIn);
    const pan = ac.createStereoPanner ? ac.createStereoPanner() : null; if (pan) pan.connect(g);
    // 멜로디 만들기: 화음 안의 음과 이웃 음을 오가며 (곡마다 시드가 달라 모양이 달라요)
    const phrase = (vary) => { const out = []; let p = prog[0] + sc.length; for (let b = 0; b < L; b++) { const row = []; for (let i = 0; i < 16; i++) { const c = T.rh[(i + (vary ? (b % 2) * 2 : 0)) % 16]; if (c === 'x') { const target = prog[b] + sc.length + (sc.length > 5 ? [0, 2, 4] : [0, 1, 2])[rnd(3)]; p += Math.max(-2, Math.min(2, Math.round((target - p) / 2) + rnd(3) - 1)); if (vary && rnd(4) === 0) p += 2; row.push({ n: p, len: 1 + [...T.rh.slice(i + 1)].findIndex(q => q !== '-') }); } else row.push(null); } out.push(row); } return out; };
    let A = phrase(0), B = phrase(1), bar = 0, st = 0, nt = ac.currentTime + .08, cyc = 0;
    const ns = (() => { const b = ac.createBuffer(1, ac.sampleRate * .4, ac.sampleRate), a = b.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; return b; })();
    const out = pan || g;
    const osc = (type, fr, t, d, v, dest = g, cut) => { const o = ac.createOscillator(), e = ac.createGain(); o.type = type; o.frequency.value = fr; e.gain.setValueAtTime(.0001, t); e.gain.exponentialRampToValueAtTime(v, t + .008); e.gain.exponentialRampToValueAtTime(.0001, t + d); let n = o; if (cut) { const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = cut; o.connect(fl); n = fl; } n.connect(e).connect(dest); o.start(t); o.stop(t + d + .05); };
    const kick = (t, v, f0 = 150) => { const o = ac.createOscillator(), e = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(45, t + .12); e.gain.setValueAtTime(v, t); e.gain.exponentialRampToValueAtTime(.0001, t + .28); o.connect(e).connect(g); o.start(t); o.stop(t + .3); };
    const noise = (t, d, v, hp, bp) => { const s2 = ac.createBufferSource(), e = ac.createGain(), fl = ac.createBiquadFilter(); fl.type = bp ? 'bandpass' : 'highpass'; fl.frequency.value = hp; s2.buffer = ns; e.gain.setValueAtTime(v, t); e.gain.exponentialRampToValueAtTime(.0001, t + d); s2.connect(fl).connect(e).connect(g); s2.start(t); s2.stop(t + d + .02); };
    const lead = (m, t, d) => { const fr = f(m + 12 * (T.oct || 0)), v = .07 * vol;
      if (T.lead === 'sq') { osc('sawtooth', fr * 1.003, t, d, v * .5, out, 2200); osc('sawtooth', fr * .997, t, d, v * .5, out, 2200); } else if (T.lead === 'tri') osc('triangle', fr, t, d, v * 1.6, out);
      else if (T.lead === 'saw') { osc('sawtooth', fr * 1.004, t, d, v * .55, out, 1500); osc('sawtooth', fr * .996, t, d, v * .55, out, 1500); } else if (T.lead === 'bell') { osc('sine', fr, t, d * 1.6 + .3, v * 1.3, out); osc('sine', fr * 2.76, t, .25, v * .35, out); }
      else if (T.lead === 'pluck') osc('triangle', fr, t, Math.min(d, .22), v * 1.8, out); else if (T.lead === 'organ') { osc('sine', fr, t, d, v, out); osc('sine', fr * 2, t, d, v * .5, out); osc('sine', fr * 3, t, d, v * .25, out); } };
    const tick = () => {
      while (nt < ac.currentTime + .2) {
        const intro = cyc === 0 && bar < 4, sec = intro ? 'i' : ((Math.floor((bar - (cyc === 0 ? 4 : 0)) / L) % 2) ? 'B' : 'A'), b = bar % L, ch = chord(b), t = nt + (st % 2 ? (T.sw || 0) * spb * 2 : 0);
        // 드럼
        const dk = T.dr[0][st], ds = T.dr[1][st], dh = T.dr[2][st], pc = T.perc || 'std';
        if (dk !== '.' && (!intro || st % 8 === 0)) { if (pc === 'tom') osc('sine', 90 + (st % 3) * 30, t, .18, (dk === 'x' ? .55 : .3) * vol); else if (pc === 'click') osc('sine', 60, t, .15, .45 * vol); else kick(t, (dk === 'x' ? .7 : .4) * vol * (pc === 'soft' ? .7 : 1)); }
        if (ds !== '.' && !intro) { if (pc === 'clap') { noise(t, .09, .22 * vol, 1500, 1); noise(t + .012, .08, .16 * vol, 1500, 1); } else if (pc === 'soft') noise(t, .08, .1 * vol, 2400); else noise(t, .12, (ds === 'x' ? .2 : .1) * vol, 1400); }
        if (dh !== '.') { if (pc === 'click') osc('square', 2400, t, .02, .03 * vol); else noise(t, .035, (dh === 'x' ? .06 : .03) * vol * (sec === 'B' ? 1.3 : 1), 7500); }
        // 베이스
        const bc = T.bass[st]; if (bc && bc !== '.') { const m = bc === '8' ? ch[0] - 12 : ch[+bc] - 24; osc('sawtooth', f(m), t, spb * 1.8, .09 * vol, g, 520); osc('sine', f(m), t, spb * 1.8, .14 * vol); }
        // 화음
        if (T.pad === 'pad' && st === 0) ch.forEach((m, i) => osc('sine', f(m - 12 + (i ? 0 : 12)), t, spb * 15, .045 * vol));
        if (T.pad === 'organ' && st % 8 === 0 && !intro) ch.forEach(m => osc('triangle', f(m - 12), t, spb * 7, .03 * vol));
        if (T.pad === 'arp' && st % 2 === 0) osc('triangle', f(ch[(st / 2 + (sec === 'B' ? 1 : 0)) % 3] + (st >= 8 ? 12 : 0)), t, spb * 1.4, .035 * vol, g, 2600);
        // 멜로디 (도입에서는 쉼)
        if (!intro && T.lead !== 'none') { const P = sec === 'B' ? B : A, nn = P[b] && P[b][st]; if (nn) { if (pan && T.pan) pan.pan.setValueAtTime(nn.n % 2 ? -.6 : .6, t); lead(deg(nn.n), t, spb * Math.max(1, nn.len) * .95); } }
        if (tense && !intro) { // 긴장 층: 근음 낮은 맥박 + 16분 하이햇 (+ 급할 때 경고음)
          if (st % 2 === 0) osc('sawtooth', f(ch[0] - 36), t, spb * 1.2, (urgent ? .09 : .06) * vol, g, 420);
          if (T.lead !== 'none' || urgent) noise(t, .025, (st % 4 === 2 ? .05 : .025) * vol, 9000);
          if (urgent && st % 4 === 0) osc('square', f(ch[0] + 24 + (st % 8 ? 1 : 0)), t, spb * .9, .025 * vol, g, 2400);
        }
        spb = 60 / (T.bpm * (tense && urgent ? 1.12 : 1)) / 4;
        nt += spb; st++; if (st >= 16) { st = 0; bar++; if (cyc === 0 && bar === 4) bar = 0, cyc = 1; else if (bar % (L * 2) === 0) { cyc++; const k = rnd(L); A[k] = phrase(1)[k]; } } // 반복할 때마다 한 마디씩 바뀌어요
      }
    };
    return { id, g, start() { g.gain.cancelScheduledValues(ac.currentTime); g.gain.setValueAtTime(.0001, ac.currentTime); g.gain.exponentialRampToValueAtTime(1, ac.currentTime + .8); tick(); this.iv = setInterval(tick, 50); },
      stop(fade = .6) { clearInterval(this.iv); const t = ac.currentTime; try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(Math.max(.0001, g.gain.value), t); g.gain.exponentialRampToValueAtTime(.0001, t + fade); } catch (e) {} setTimeout(() => { try { g.disconnect(); } catch (e) {} }, fade * 1000 + 400); } };
  };
  const api = {
    TRACKS, get on() { return on; }, get playing() { return cur ? cur.id : null; },
    get blocked() { return !!(ac && ac.state !== 'running'); },
    enable() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); if (!master) { master = ac.createGain(); master.gain.value = .55; const comp = ac.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3; master.connect(comp).connect(ac.destination);
        bus = ac.createGain(); bus.gain.value = 1; bus.connect(master);
        // 공간감: 짧은 잔향(직접 만든 감쇠 잡음)을 살짝 섞어 소리가 덜 '삑삑'거리게
        const rv = ac.createConvolver(), len = ac.sampleRate * 1.6, ir = ac.createBuffer(2, len, ac.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); } rv.buffer = ir; rvIn = ac.createGain(); rvIn.gain.value = .22; rvIn.connect(rv).connect(master); } on = true; } catch (e) { on = false; } },
    disable() { on = false; this.stop(.3); },
    /* id: 게임 ID 또는 fun·party. 같은 곡이면 이어서 연주, 다른 곡이면 짧게 겹쳐 바뀌어요 */
    play(id, sd, tense) { if (!on || !ac) return; if (!TRACKS[id]) id = 'fun'; const k = id + ':' + (sd || 0) + ':' + (tense ? 1 : 0); if (cur && cur.key === k) return; if (cur) cur.stop(.7); cur = makeTrack(id, sd, tense); cur.key = k; cur.start(); },
    setUrgent(v) { urgent = !!v; },
    stop(fade) { if (cur) { cur.stop(fade == null ? .6 : fade); cur = null; } },
    jingle() { if (!on || !ac) return; const t = ac.currentTime + .05, o = (type, m, tt, d, v) => { const x = ac.createOscillator(), e = ac.createGain(); x.type = type; x.frequency.value = f(m); e.gain.setValueAtTime(v, tt); e.gain.exponentialRampToValueAtTime(.0001, tt + d); x.connect(e).connect(bus); x.start(tt); x.stop(tt + d + .03); }; [72, 76, 79, 84].forEach((m, i) => o('square', m, t + i * .12, .25, .08)); o('square', 88, t + .5, .6, .08); },
    setVolume(v) { if (master) master.gain.value = v; }
  };
  window.BGM2 = api;
})();
