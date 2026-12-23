/* 🧭 길잡이 (v42): 지금 할 일 패널 · 화면 속 목표 표시 · 장 카드 · 모험 일지 · 첫 연습. 글과 화면만 다루고, 게임 상태는 game.js가 넘겨줘요. */
export function makeQuest({ LS, isTouch, onOpen }) {
  const css = `
#goal{display:none!important}
#qp{position:fixed;left:10px;top:176px;width:272px;box-sizing:border-box;padding:9px 12px 10px 14px;border-radius:12px;background:linear-gradient(100deg,#070c18d9,#070c1899);border:1px solid #ffffff1f;border-left:3px solid var(--qc,#ffb45a);color:#fff;z-index:4;display:none;cursor:pointer;touch-action:manipulation;text-align:left;text-shadow:0 1px 2px #000;transition:opacity .3s}
#qp .c{font-size:11.5px;font-weight:700;color:var(--qc,#ffb45a);letter-spacing:.3px}
#qp .t{font-size:15.5px;font-weight:800;line-height:1.32;margin:2px 0 0;word-break:keep-all}
#qp .r{display:flex;align-items:center;gap:8px;margin-top:7px;font-size:12.5px;font-weight:700;color:#e9f1ff}
#qp .b{flex:1;height:6px;border-radius:3px;background:#ffffff26;overflow:hidden}#qp .b i{display:block;height:100%;width:0;border-radius:3px;background:var(--qc,#ffb45a);transition:width .25s}
#qp .g{margin-top:6px;font-size:12.5px;font-weight:700;color:#fff;display:flex;gap:6px;align-items:center}#qp .g svg{width:15px;height:15px;flex:none;transition:transform .12s}
#qp .h{margin-top:6px;font-size:12.5px;line-height:1.45;color:#cfdcf0;word-break:keep-all}
#qp .k{margin-top:8px;padding-top:7px;border-top:1px solid #ffffff1c;font-size:12.5px;line-height:1.5;color:#dff3ff}#qp .k b{color:#8ff0c8}#qp .k button{float:right;margin:-3px -4px 0 6px;padding:5px 9px;border:1px solid #ffffff33;border-radius:8px;background:#ffffff14;color:#fff;font-size:11.5px}
#qp.new{animation:qn 1.1s ease-out}@keyframes qn{0%{transform:translateX(-24px);opacity:0}35%{transform:none;opacity:1;box-shadow:0 0 0 2px var(--qc,#ffb45a)}100%{box-shadow:0 0 0 0 transparent}}
#qm{position:fixed;left:0;top:0;z-index:3;pointer-events:none;display:none;will-change:transform;text-align:center;font-size:12px;font-weight:800;color:#fff;text-shadow:0 1px 3px #000,0 0 6px #000}
#qm .d{width:16px;height:16px;margin:0 auto 5px;transform:rotate(45deg);border:2.5px solid #fff;background:var(--qc,#ffb45a);box-shadow:0 0 0 1px #0008,0 0 12px var(--qc,#ffb45a)}#qm.edge .d{border-radius:0 60% 60% 60%;transform:rotate(var(--a,45deg))}
#qc{position:fixed;inset:0;z-index:5;pointer-events:none;opacity:0;transition:opacity .5s;display:flex;align-items:flex-start;justify-content:center;text-align:center}#qc.on{opacity:1}
#qc div{position:relative;margin-top:13vh;padding:18px 70px 26px;max-width:min(680px,58vw);background:radial-gradient(closest-side,#000b,#0007 58%,transparent);transform:translateY(-10px);transition:transform .7s cubic-bezier(.2,.8,.2,1)}#qc.on div{transform:none}
#qc em{display:block;font-style:normal;font-size:14px;font-weight:700;color:var(--qc,#ffb45a);letter-spacing:2px}#qc strong{display:block;font-size:clamp(26px,4.6vw,44px);font-weight:900;line-height:1.2;margin:4px 0 8px}#qc p{margin:0;font-size:clamp(14px,1.9vw,18px);line-height:1.6;color:#e8edf7;word-break:keep-all;text-wrap:balance}@media (min-width:1001px){#say{max-width:50vw}}body.qcard #say{top:44%}@media (max-width:1000px){body.qcard #qp{opacity:0;animation:none!important;pointer-events:none}}@media (max-height:560px){#say{top:43%;font-size:14px;max-width:62vw}}@media (max-width:560px){#say{top:46%;font-size:14.5px}}
#qj{position:fixed;inset:0;z-index:9;display:none;align-items:center;justify-content:center;background:#000a;backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}#qj.on{display:flex}
#qj section{width:min(720px,94vw);max-height:90vh;overflow-y:auto;box-sizing:border-box;padding:20px 22px;border-radius:16px;background:#0a111ff7;border:1px solid #ffffff24;text-align:left;touch-action:pan-y;user-select:none}
#qj h2{margin:0;font-size:22px}#qj .l{margin:6px 0 14px;font-size:14.5px;line-height:1.65;color:#c9d6ea;word-break:keep-all}
#qj ol{list-style:none;margin:0;padding:0}#qj li{display:grid;grid-template-columns:30px 1fr;gap:4px 10px;padding:9px 0;border-top:1px solid #ffffff14;font-size:14px;line-height:1.55;color:#aebbd0;word-break:keep-all}#qj li b{font-size:15.5px;color:#fff;font-weight:800}#qj li i{font-style:normal;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;background:#ffffff14;font-size:13px;font-weight:800;color:#fff}#qj li.now{color:#fff}#qj li.now i{background:#ffb45a;color:#201000}#qj li.done i{background:#2f9e74}#qj li.lock{opacity:.5}
#qj h3{margin:16px 0 6px;font-size:16px}#qj dl{margin:0;display:grid;grid-template-columns:auto 1fr;gap:5px 14px;font-size:14px;line-height:1.5}#qj dt{font-weight:800;white-space:nowrap}#qj dd{margin:0;color:#c3d0e4;word-break:keep-all}
#qj .f{display:flex;gap:8px;margin-top:18px}#qj .f button{flex:1;padding:13px;border-radius:11px;border:1px solid #ffffff2b;background:#ffffff12;color:#fff;font-size:15px;font-weight:800}#qj .f button:last-child{background:#ffb45a;color:#1c0f00;border:0}
body.menu #qp,body.menu #qm{display:none!important}
@media (max-height:560px){#qp{left:152px;top:32px;width:236px;padding:6px 10px 7px 12px}#qp .t{font-size:13.5px}#qp .h,#qp .g,#qp .r,#qp .k{font-size:11.5px;margin-top:4px}#qp .h{display:none}#qc div{margin-top:9vh;padding:10px 30px 16px;max-width:52vw}}`;
  const el = (id, html) => { const d = document.createElement('div'); d.id = id; d.innerHTML = html; document.body.appendChild(d); return d; }, st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const qp = el('qp', '<div class="c"></div><div class="t"></div><div class="r"><div class="b"><i></i></div><span></span></div><div class="g"><svg viewBox="0 0 20 20"><path d="M10 1 L17 18 L10 14 L3 18 Z" fill="#fff"/></svg><span></span></div><div class="h"></div><div class="k"></div>'), qm = el('qm', '<div class="d"></div><span></span>'), qc = el('qc', '<div><em></em><strong></strong><p></p></div>'), qj = el('qj', '<section></section>');
  const $ = (r, s) => r.querySelector(s), E = { c: $(qp, '.c'), t: $(qp, '.t'), r: $(qp, '.r'), bar: $(qp, '.b i'), n: $(qp, '.r span'), g: $(qp, '.g'), ar: $(qp, '.g svg'), gt: $(qp, '.g span'), h: $(qp, '.h'), k: $(qp, '.k') }; const set = (e, v) => { if (e.textContent !== v) e.textContent = v; };

  /* ---------- 이야기 ---------- */
  const CH = [
    { k: 'legion', col: '#ffb45a', n: '1장', t: '아침의 정찰대', s: '금이 간 하늘에서 잿빛 교단의 마법사들이 내려왔다. 그들은 건물 뒤에 숨어 거신을 깨우는 의식을 준비한다.', d: '도시에 숨은 교단 정찰대를 모두 찾아 쓰러뜨려요.' },
    { k: 'boss', col: '#ff7a4a', n: '2장', t: { golem: '태양 거신', mech: '기계 거신' }, s: { golem: '의식이 끝났다. 산보다 큰 거신이 머리 대신 태양을 이고 도시를 내려다본다.', mech: '균열 너머에서 쇠가 갈리는 소리. 강철 거신이 팔 대포를 도시로 겨눈다.' }, d: '거신을 쓰러뜨려요. 등 뒤를 치면 피해가 1.5배예요.' },
    { k: 'fox', col: '#8fb8ff', n: '3장', t: '밤의 구미호', s: '거신이 쓰러지자 해가 꺼졌다. 어둠 속에서 꼬리 아홉 달린 여우가 자기 분신들 사이로 너를 따라온다.', d: '진짜 여우를 찾아 쓰러뜨려요. 분신은 맞으면 유리처럼 깨져요.' },
    { k: 'horde', col: '#b99aff', n: '4장', t: '산꼭대기의 문', s: '여우가 지키던 고대의 문이 산꼭대기에서 열렸다. 도시 전체의 교단 군사가 너를 쫓아온다.', d: '군사를 따돌리고 보랏빛 기둥이 솟은 마법문으로 들어가요.' },
    { k: 'space', col: '#9fc0ff', n: '외전', t: '하늘 너머', s: '하늘 끝을 넘자 발밑에 푸른 별이 떠 있다. 여기서 펼친 영역은 별 하나를 담을 만큼 커질 수 있다.', d: '지구를 향해 💀 영역전개를 끝까지 모으거나, 지구 쪽으로 날아가 돌아가요.' },
    { k: 'cave', col: '#6fe6d0', n: '5장', t: '땅속 유적', s: '문 너머는 천 년 전 가라앉은 유적. 군사는 끝없이 쏟아져 들어오고, 유적 끝의 낭떠러지 아래에서 무언가 운다.', d: '횃불과 보라 다이아를 따라 낭떠러지까지 도망쳐 뛰어내려요.' },
    { k: 'king', col: '#ff6a5a', n: '6장', t: '붉은 세계의 개미왕', s: '떨어진 곳은 붉은 하늘의 세계. 하늘에 금을 낸 것은 땅 밑에서 깨어난 거대한 개미왕이었다.', d: '개미왕을 쓰러뜨리고, 열린 문으로 돌아가면 다음 날 아침이 와요.' }];
  const pick = (v, kind) => (typeof v === 'string' ? v : v[kind] || v.golem);

  /* ---------- 첫 연습: 한 번에 하나씩, 해내면 바로 다음 ---------- */
  const TUT = isTouch ? [['move', '왼쪽 아래를 끌면 걸어요'], ['look', '오른쪽 빈 화면을 끌면 둘러봐요'], ['fly', '오른쪽 ▲를 누르고 있으면 날아올라요'], ['dash', '💨 대시로 바람을 가르며 날아요'], ['hit', '🔥 불꽃이나 졸트라크로 공격해요'], ['cut', '🎯 스킬에서 🗡️ 베기를 골라 화면에 선을 그어요']]
    : [['move', 'W A S D로 걸어요'], ['look', '화면을 누르고 마우스로 둘러봐요'], ['fly', 'Space를 누르고 있으면 날아올라요'], ['dash', 'Shift로 바람을 가르며 날아요'], ['hit', '마우스 왼쪽 버튼으로 공격해요'], ['cut', '🗡️ 베기 버튼을 누르고 화면에 선을 그어요']];
  let tut = +(LS.get('pots_tut42') || 0), tT = 0, cheer = 0;
  const tutTick = (raw, a) => { if (tut >= TUT.length) return ''; if (cheer > 0) { cheer -= raw; if (cheer <= 0) { tut++; LS.set('pots_tut42', String(tut)); } return tut + 1 >= TUT.length ? '<b>✔ 연습 끝!</b> 이제 목표를 따라가 봐요' : '<b>✔ 좋아요!</b>'; } if (a[TUT[tut][0]]) { tT += raw; if (tT > (tut < 2 ? .5 : 0)) { cheer = 1.1; tT = 0; } } return `<button data-skip="1">건너뛰기</button><b>연습 ${tut + 1}/${TUT.length}</b> ${TUT[tut][1]}`; };

  let key = '', cardT = 0, open = false, S = null, acc = 0, kHtml = '';
  const card = (c, kind, world) => { qc.style.setProperty('--qc', c.col); $(qc, 'em').textContent = `${world}번째 날 · ${c.n}`; $(qc, 'strong').textContent = pick(c.t, kind); $(qc, 'p').textContent = pick(c.s, kind); qc.classList.add('on'); document.body.classList.add('qcard'); cardT = 4.8; };
  const journal = () => { const s = S || {}, CL = CH.filter((c) => c.k !== 'space' || s.key === 'space'), now = CL.findIndex((c) => c.k === s.key); $(qj, 'section').innerHTML = `<h2>모험 일지</h2><p class="l">천 년 전 봉인된 하늘에 금이 갔다. 봉인을 풀려는 잿빛 교단이 도시로 내려오고, 마지막 마법사인 네가 남았다. 하루를 넘길 때마다 적은 더 강해진다. 지금은 <b>${s.world || 1}번째 날</b>.</p><ol>${CL.map((c, i) => `<li class="${i < now ? 'done' : i === now ? 'now' : 'lock'}"><i>${i < now ? '✔' : i + 1}</i><div><b>${pick(c.t, s.kind)}</b><br>${c.d}</div></li>`).join('')}</ol>
<h3>조작</h3><dl>${(isTouch ? [['걷기', '왼쪽 아래 끌기'], ['날기', '▲ 누르고 있기, ▼로 내려오기, ☁️ 고정으로 떠 있기'], ['대시', '💨 — 적의 큰 공격은 대시로 피해요'], ['막기', '🛡️ 결계']] : [['걷기', 'W A S D'], ['날기', 'Space 위 · Ctrl 아래'], ['대시', 'Shift'], ['시점', '화면 클릭 후 마우스']]).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>
<h3>싸우는 법</h3><dl><dt>졸트라크</dt><dd>짧게 누르면 빛줄기, 1초 넘게 모으면 대폭발</dd><dt>🗡️ 베기</dt><dd>화면에 그은 선대로 잘려요. 건물도, 적도, 날아오는 태양도</dd><dt>🔥 불꽃</dt><dd>크게 터지는 불덩이. 무리에 좋아요</dd><dt>🌀 블랙홀</dt><dd>빨아들인 뒤 터져요. 졸트라크로 쏘면 날아가요</dd><dt>베면서 보기</dt><dd>베기 버튼을 꾹 누르면 계속 베고, 그대로 손가락을 움직이면 시선이 돌아가요</dd><dt>💀 영역전개</dt><dd>꾹 누를수록 붉은 원이 넓어지고, 그 안을 해골이 전부 삼켜요</dd><dt>🙏 손 모드 영역전개</dt><dd>카메라에 두 손바닥을 보이고, 기도하듯 모았다가 떼면 가장 큰 영역이 펼쳐져요</dd><dt>하늘 끝</dt><dd>끝까지 올라가면 우주로 나가요. 지구 쪽으로 날아가면 돌아와요</dd><dt>높은 곳에서</dt><dd>떨어지면서 쓰면 더 세고 깊게 파여요</dd></dl><div class="f"><button data-tut="1">연습 다시 하기</button><button data-close="1">계속하기</button></div>`; };
  const show = (v) => { open = v; if (v) journal(); qj.classList.toggle('on', v); onOpen && onOpen(v); };
  qp.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); if (e.target.dataset.skip) { tut = TUT.length; LS.set('pots_tut42', String(tut)); return; } show(true); });
  qj.addEventListener('click', (e) => { e.stopPropagation(); if (e.target.dataset.tut) { tut = 0; cheer = 0; LS.set('pots_tut42', '0'); show(false); } else if (e.target.dataset.close || e.target === qj) show(false); }); for (const ev of ['pointerdown', 'touchstart', 'touchmove', 'mousedown', 'wheel']) qj.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });

  /* st: { on, key, kind, world, title, n, m, unit, hint, target:{x,y,z,label}, dist, ang(내 시선 기준), acts }  · proj(p) → 화면 좌표 */
  function tick(raw, st, proj) {
    S = st; if (cardT > 0) { cardT -= raw; if (cardT <= .1) { qc.classList.remove('on'); document.body.classList.remove('qcard'); cardT = 0; } }
    if (!st.on) { qp.style.display = 'none'; qm.style.display = 'none'; if (!st.keep) key = ''; return; }
    const c = CH.find((q) => q.k === st.key) || CH[0], id = st.key + st.world; if (id !== key) { key = id; card(c, st.kind, st.world); qp.classList.remove('new'); void qp.offsetWidth; qp.classList.add('new'); qp.style.setProperty('--qc', c.col); qm.style.setProperty('--qc', c.col); }
    acc += raw; if (acc > .12) { const a = acc; acc = 0; qp.style.display = 'block'; set(E.c, `${c.n} · ${pick(c.t, st.kind)}`); set(E.t, st.title); const hasN = st.m > 0; E.r.style.display = hasN ? 'flex' : 'none'; if (hasN) { E.bar.style.width = Math.max(0, Math.min(100, st.n / st.m * 100)) + '%'; set(E.n, st.unit === '%' ? `${Math.round(st.n / st.m * 100)}%` : `${st.n} / ${st.m}`); }
      const T = st.target; E.g.style.display = T ? 'flex' : 'none'; if (T) { E.ar.style.transform = `rotate(${st.ang}rad)`; set(E.gt, `${T.label} ${Math.round(st.dist)}m`); } set(E.h, st.hint || ''); const h = st.tut === false ? '' : tutTick(a, st.acts); if (h !== kHtml) { kHtml = h; E.k.innerHTML = h; E.k.style.display = h ? 'block' : 'none'; } }
    /* 화면 속 목표 표시: 보이면 그 자리에, 안 보이면 화면 가장자리에서 방향으로 */
    const T = st.target; if (!T || st.dist < (T.near || 5) || cardT > 4) { qm.style.display = 'none'; return; } const q = proj(T), W = innerWidth, H = innerHeight, mx = W < 700 ? 44 : 96, my = 84, pad = document.body.classList.contains('touch'); let x = q.x, y = q.y, edge = q.back || x < mx || x > W - mx || y < my || y > H - my; if (edge) { let dx = x - W / 2, dy = y - H / 2; if (q.back) { dx = -dx; dy = Math.abs(dy) + H; } const k = Math.min((W / 2 - mx) / Math.max(1, Math.abs(dx)), (H / 2 - my) / Math.max(1, Math.abs(dy))); x = W / 2 + dx * k; y = H / 2 + dy * k; qm.style.setProperty('--a', Math.atan2(dy, dx) + Math.PI * .75 + 'rad'); }
    if (edge && W >= 700 && x < 330 && y < 330 && H > 560) y = 340; if (edge && H <= 560 && x < 400 && y < 175) x = 410; if (edge && pad && x > W - 210 && y > H - 290) y = Math.max(112, H - 290); qm.classList.toggle('edge', !!edge); qm.style.display = 'block'; qm.style.transform = `translate(${x | 0}px,${y | 0}px) translate(-50%,-50%)`; set($(qm, 'span'), `${T.label} ${Math.round(st.dist)}m`);
  }
  return { tick, show, get open() { return open; }, get cardOn() { return cardT > 0; }, resetKey: () => { key = ''; } };
}
