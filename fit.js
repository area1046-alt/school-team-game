/* 글자 자동 맞춤 (세 화면 공통)
   1) 기본 줄바꿈은 CSS(style.css 맨 아래): 한국어는 어절 단위(keep-all), 띄어쓰기 없는 긴 URL·코드만 쪼개요.
   2) 그래도 글자가 칸·버튼·창 밖으로 삐져나가면, 그 요소의 글자 크기를 조금씩 줄여요.
      최소 크기(폰 12px, 큰 화면 14px, 원래 크기의 70%) 아래로는 줄이지 않아요 — 읽기 어려워지지 않게.
   3) 화면 크기가 바뀌거나 화면 내용이 바뀌면 원래 크기로 되돌린 뒤 다시 재요.
   게임 중 1초에 여러 번 바뀌는 점수·시간·게임판(data-nofit, canvas)은 건드리지 않아요. */
(() => {
  const SEL = 'button,h1,h2,h3,h4,.chip,.tag,.msg,.toast,th,td,label,.gs-goal,.gs-fb,.gs-sub,.gtitle,.grule,.pill,.badge,.sm2,summary,legend,a.sm,[data-fit]';
  const SKIP = '[data-nofit],canvas,svg,.gs-main .gs-big';
  const minPx = () => (Math.min(innerWidth, innerHeight) >= 700 ? 14 : 12);
  const over = el => el.scrollWidth > el.clientWidth + 1 || (el.clientHeight > 0 && getComputedStyle(el).overflowY !== 'visible' && el.scrollHeight > el.clientHeight + 1);
  // 부모 칸 밖으로 삐져나간 경우 (부모가 넘침을 숨기거나 잘라도 찾아요)
  const outOfBox = el => { const p = el.parentElement; if (!p) return false; const px = getComputedStyle(p).overflowX; if (px === 'auto' || px === 'scroll') return false; /* 옆으로 넘기는 목록은 그대로 */ const a = el.getBoundingClientRect(), b = p.getBoundingClientRect(); return b.width > 0 && (a.right > b.right + 2 || a.left < b.left - 2); };
  let busy = false;
  function fit(root) {
    if (busy) return; busy = true;
    try {
      const els = [...(root || document).querySelectorAll(SEL)].filter(el => el.offsetParent !== null && !el.closest(SKIP));
      // 원래 크기로 되돌리기
      els.forEach(el => { if (el.dataset.fs0) { el.style.fontSize = el.dataset.fsI || ''; } });
      const bad = els.filter(el => over(el) || outOfBox(el));
      bad.forEach(el => {
        const cs = getComputedStyle(el), f0 = parseFloat(cs.fontSize) || 16; if (!el.dataset.fs0) { el.dataset.fs0 = f0; el.dataset.fsI = el.style.fontSize || ''; }
        const lo = Math.max(minPx(), f0 * .7); let f = f0;
        for (let i = 0; i < 12 && (over(el) || outOfBox(el)) && f > lo; i++) { f = Math.max(lo, f * .94); el.style.fontSize = f.toFixed(1) + 'px'; }
      });
    } catch (e) {} finally { busy = false; }
  }
  let t1 = 0, last = 0;
  const soon = (ms) => { clearTimeout(t1); const wait = Math.max(ms, 700 - (Date.now() - last)); t1 = setTimeout(() => { last = Date.now(); fit(); }, wait); };
  addEventListener('resize', () => soon(150)); addEventListener('orientationchange', () => soon(300));
  document.addEventListener('fullscreenchange', () => soon(200));
  const mo = new MutationObserver(ms => { for (const m of ms) { const t = m.target.nodeType === 1 ? m.target : m.target.parentElement; if (t && !t.closest(SKIP + ',#hT,#hS,.gs-main,.gs-fb')) { soon(250); return; } } });
  const go = () => { mo.observe(document.body, { childList: true, subtree: true, characterData: true }); soon(0); if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => soon(0)); };
  if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
  window.FIT = { now: () => fit(), soon };
})();
