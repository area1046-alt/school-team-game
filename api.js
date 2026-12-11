/* 공통: Supabase 연결, 서버 시계 맞추기, 실시간 채널 */
const SB = supabase.createClient(TB_URL, TB_KEY, { auth: { persistSession: true, storageKey: 'stg-auth' } });
const API = {
  off: 0,
  LS: { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }, del(k) { try { localStorage.removeItem(k); } catch (e) {} } },
  now() { return Date.now() + API.off; },
  async rpc(fn, args) { const { data, error } = await SB.rpc(fn, args || {}); if (error) throw error; return data; },
  async state(code) {
    const t0 = Date.now(); const st = await API.rpc('stg_public_state', { p_code: code }); const t1 = Date.now();
    if (st && st.now) API.off = st.now - (t0 + t1) / 2; return st;
  },
  /* 실시간 채널 (서버가 권한 확인)
     stgh-코드 = 선생님만 보내는 진행 신호 (모두 받음)
     stgp-코드 = 학생이 보내는 진행 상황 (진행자·전광판만 받음 — 학생 폰은 구독하지 않고 보내기만 해요)
     stgm-코드-키 = 전광판 전용 (학생 화면 갤러리·별잡기 고속 데이터). 진행 교사가 발급한 단기 만료 전광판 키를 아는 화면만 받아요
     메시지가 모든 학생 폰에 퍼지면 무료 요금제의 초당 메시지 한도를 넘어 신호가 버려져서, 필요한 화면만 받게 나눴어요 */
  HOST_EV: { ping: 1, spy: 1, star: 1, runs: 1, luck: 1, vs: 1, gun: 1, hfix: 1, ckst: 1, swap: 1, mf: 1 },
  TV_EV: { mirror: 1, star: 1, gun: 1, ckst: 1, swap: 1 },
  channel(code, handlers, onStatus, opts) {
    opts = opts || {};
    const mk = t => SB.channel(t + code, { config: { private: true, broadcast: { self: false } } });
    const H = mk('stgh-'), P = mk('stgp-'), st = {};
    // 전광판 채널은 '행사코드-전광판키' 이름이라, 진행 교사가 발급한 유효한 키가 있어야 서버가 구독을 허락해요
    const M = typeof opts.tv === 'string' && /^[0-9a-f-]{36}$/i.test(opts.tv) ? SB.channel('stgm-' + code + '-' + opts.tv, { config: { private: true, broadcast: { self: false } } }) : null;
    const where = ev => (M && API.TV_EV[ev]) ? M : API.HOST_EV[ev] ? H : P, used = new Set([H]);
    for (const ev in handlers) { const c = where(ev); used.add(c); c.on('broadcast', { event: ev }, ({ payload }) => { try { handlers[ev](payload || {}); } catch (e) { console.error(e); } }); }
    if (M) used.add(M);
    const subs = [...used], rep = () => { if (!onStatus) return; const v = subs.map(c => st[c.topic] || ''); onStatus(v.every(x => x === 'SUBSCRIBED') ? 'SUBSCRIBED' : (v.find(x => x && x !== 'SUBSCRIBED') || '')); };
    (async () => { try { const { data } = await SB.auth.getSession(); await SB.realtime.setAuth(data && data.session ? data.session.access_token : TB_KEY); } catch (e) {}
      subs.forEach(c => c.subscribe(s => { st[c.topic] = s; rep(); })); })();
    const put = (c, ev, p) => { try { c.send({ type: 'broadcast', event: ev, payload: p }); } catch (e) {} }; // 구독 안 한 채널은 라이브러리가 HTTP로 보내요
    return { send(ev, p) { put(API.HOST_EV[ev] ? H : P, ev, p); }, sendTV(ev, p) { if (M) put(M, ev, p); }, close() { try { subs.forEach(c => SB.removeChannel(c)); if (!subs.includes(P)) SB.removeChannel(P); } catch (e) {} } };
  },

  /* 참가자 명단(서버 기준): 전광판·진행자 화면은 이 명단에 있는 학생 이름만 보여줘요 */
  RO: {}, roAt: 0,
  async roster(code, force) { if (!force && Date.now() - API.roAt < 3000) return API.RO; API.roAt = Date.now();
    try { const r = await API.rpc('stg_roster', { p_code: code }); const o = {}; (r || []).forEach(x => o[x.id] = x); API.RO = o; } catch (e) {} return API.RO; },
  err(e) {
    const m = String((e && (e.message || e.error_description)) || e || '');
    const map = { still_playing: '아직 게임이 진행 중이에요. 끝난 뒤에 확정해 주세요', team_locked: '모둠은 선생님만 바꿀 수 있어요', event_ended: '이 행사는 끝났어요. 선생님께 새 참가 코드를 물어보세요', no_event: '참가 코드를 찾을 수 없어요', bad_nick: '별명은 1~12자로 입력해 주세요', bad_word: '바른 말로 된 별명을 써 주세요', bad_team: '모둠을 다시 골라 주세요', nick_taken: '이미 쓰고 있는 별명이에요. 다른 별명을 써 주세요', full: '참가 인원이 가득 찼어요', busy: '지금 들어오는 사람이 많아요. 잠시 뒤 다시 눌러 주세요', not_owner: '이 행사의 관리자만 할 수 있어요', not_approved: '관리자 승인 후 사용할 수 있어요', not_admin: '관리자만 할 수 있어요', self: '내 계정은 바꿀 수 없어요', login_required: '로그인이 필요해요', empty_pool: '추첨할 명단이 비어 있어요', bad_delta: '점수는 -1000~1000 사이로 입력해 주세요', bad_status: '지금 상태에서는 할 수 없어요', 'Invalid login credentials': '이메일 또는 비밀번호가 맞지 않아요', 'Email not confirmed': '이메일 인증을 먼저 완료해 주세요 (받은편지함 확인)', 'Failed to fetch': '인터넷 연결을 확인해 주세요' };
    for (const k in map) if (m.includes(k)) return map[k];
    return m || '알 수 없는 오류';
  },
  toast(t) { let e = document.querySelector('.toast'); if (!e) { e = document.createElement('div'); e.className = 'toast'; e.setAttribute('role', 'status'); document.body.appendChild(e); } e.textContent = t; e.hidden = false; clearTimeout(e._t); e._t = setTimeout(() => e.hidden = true, 2600); }
};
const NICK_A = ['용감한', '빛나는', '재빠른', '든든한', '반짝이는', '씩씩한', '날쌘', '유쾌한', '똑똑한', '포근한', '단단한', '명랑한', '신나는', '침착한', '상냥한'];
const NICK_B = ['호랑이', '돌고래', '부엉이', '다람쥐', '펭귄', '수달', '판다', '고슴도치', '여우', '사슴', '거북이', '참새', '코알라', '햄스터', '고래'];
const autoNick = () => NICK_A[Math.floor(Math.random() * NICK_A.length)] + NICK_B[Math.floor(Math.random() * NICK_B.length)] + Math.floor(Math.random() * 90 + 10);
const joinURL = code => new URL('join.html?c=' + code, location.href).href;
const displayURL = (code, key) => new URL('display.html?c=' + code + (key ? '&k=' + key : ''), location.href).href;
