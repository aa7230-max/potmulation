/* 🎩 뮤즈 미니멀 라인 2.5D 캐릭터 — 텍스처·모델 0, 가벼운 도형만으로 그려요.
   흰 둥근 머리 · 갈색 페도라 · 검은 모노클 · 갈색 코트 · 졸라맨 팔 · 지팡이를 기본 모습으로 남기고,
   숨쉬기(가슴 부풀기)·들썩임(몸통 bob)·모자/모노클 줄/망토의 늦은 따라오기를 자체 애니메이션으로 넣어요.
   홈 설정 farm-char-style='line'이면 이 모습, 'sward'면 기존 후드 아트 캐릭터예요.
   가벼운 만큼 vfx.js가 입자 밀도를 올려 이펙트를 더 화려하게 써요(패드 상한 유지). */
export function charStyle() {
  try { const q = new URLSearchParams(location.search).get('char'); if (q === 'line' || q === 'sward') return q; return localStorage.getItem('farm-char-style') === 'sward' ? 'sward' : 'line'; } catch (e) { return 'line'; }   // 기본은 라인 모드
}
export function setCharStyle(v) {
  try { localStorage.setItem('farm-char-style', v === 'line' ? 'line' : 'sward'); } catch (e) { }
}
export function createLineHero(THREE, color = 0x2b6cff, cls = 'mage', s = 1) {
  const g = new THREE.Group(); g.name = 'line-hero';
  const inner = new THREE.Group(); inner.name = 'muse-gentleman'; g.add(inner);   // 숨쉬기·들썩임은 inner만, 발밑 고리는 고정
  const mat = (c, o) => new THREE.MeshBasicMaterial({ color: c, ...(o || {}) });
  const ink = mat(0x17110d), col = mat(color), skin = mat(0xffffff), cream = mat(0xffffff);   // 첨부 뮤즈: 흰 얼굴·흰 손, 검은 윤곽
  const brown = mat(0x6b4423), darkBrown = mat(0x472a14), tan = mat(0x9a6a3f), gold = mat(0xd9a441);
  const add = (mesh, part, parent = inner) => { if (part) mesh.userData.part = part; parent.add(mesh); return mesh; };
  const seg = (x1, y1, x2, y2, r = 0.05, m = ink, z = 0, part) => {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    const q = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), m);
    q.position.set((x1 + x2) / 2, (y1 + y2) / 2, z);
    q.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
    return add(q, part);
  };
  const disc = (x, y, r, m, z = 0, part, sy = 1) => {
    const q = new THREE.Mesh(new THREE.CircleGeometry(r, 24), m);
    q.position.set(x, y, z); q.scale.y = sy; return add(q, part);
  };
  const shape = (pts, m, z = 0, part) => {
    const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]);
    const q = new THREE.Mesh(new THREE.ShapeGeometry(sh), m.side === THREE.DoubleSide ? m : m.clone()); q.material.side = THREE.DoubleSide; q.position.z = z; return add(q, part);   // 뒤에서 봐도 코트·망토가 보여요
  };
  /* 🦵 카툰 관절: 어깨·팔꿈치·손목 / 엉덩이·무릎·발목 그룹으로 나눠 늘어나고 줄어들며 움직여요.
     모습(모자·모노클·지팡이·갈색 코트)은 그대로, 애니메이션만 손그림 카툰처럼. */
  const limbSeg = (parent, x2, y2, r, m = ink, z = 0.02) => {
    const len = Math.hypot(x2, y2) || 0.01;
    const q = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.85, len, 6), m);
    q.position.set(x2 / 2, y2 / 2, z); q.rotation.z = Math.atan2(y2, x2) - Math.PI / 2;
    parent.add(q); return q;
  };
  const joint = (parent, x, y, z = 0.02) => { const j = new THREE.Group(); j.position.set(x, y, z); parent.add(j); return j; };
  let acc = {}; try { acc = JSON.parse(localStorage.getItem('farm-line-acc') || '{}') || {}; } catch (e) { }
  const auraCol = { fire: 0xff7a2a, ice: 0x7fd8ff, void: 0x9a5cff }[acc.aura];
  const sway = [];   // 늦게 따라오는 장식: [mesh, 기본 rotation.z, 진폭, 위상]
  if (auraCol) {   // ✨ 오라: 이중 링 + 가시 (메시 10개 이하, 가볍게)
    const am = mat(auraCol, { transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    for (const [r, y, rx] of [[0.72, 0.95, 0.35], [0.58, 1.05, -0.3]]) {
      const ringA = new THREE.Mesh(new THREE.TorusGeometry(r, 0.03, 6, 36), am);
      ringA.position.y = y; ringA.rotation.x = Math.PI / 2 + rx; add(ringA, 'top'); sway.push([ringA, 0, 0.05, r * 7]);
    }
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; seg(Math.cos(a) * 0.55, 0.95 + Math.sin(a) * 0.55, Math.cos(a) * 0.78, 0.95 + Math.sin(a) * 0.78, 0.028, am, -0.05); }
  }
  let cape = null;
  if (acc.cape !== 'off') {   // 🧣 망토: 어깨(1.24)를 피벗으로 — 발밑 원점 회전이면 달릴 때 옷이 몸에서 떨어져 보여요(v66)
    cape = new THREE.Group(); cape.position.set(0, 1.24, -0.16); cape.userData.part = 'cape'; inner.add(cape);
    const capeMesh = shape([[-0.34, 0], [0.34, 0], [0.46, -0.9], [0.18, -0.8], [0, -0.94], [-0.2, -0.8], [-0.46, -0.9]],
      mat(0x3d2412, { transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false }), 0, 'cape');
    inner.remove(capeMesh); cape.add(capeMesh);
    const trim1 = seg(-0.44, -0.88, 0, -0.94, 0.025, gold, 0.01); inner.remove(trim1); cape.add(trim1);
    const trim2 = seg(0, -0.94, 0.44, -0.88, 0.025, gold, 0.01); inner.remove(trim2); cape.add(trim2);
  }
  // 다리: 엉덩이→무릎→발목 관절 + 검은 구두 (걸음마다 탄성으로 늘었다 줄어요)
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = joint(inner, sx * 0.13, 0.5, -0.01);
    limbSeg(hip, sx * 0.05, -0.2, 0.045, ink, 0);
    const knee = joint(hip, sx * 0.05, -0.2, 0);
    limbSeg(knee, sx * 0.04, -0.19, 0.04, ink, 0);
    const ankle = joint(knee, sx * 0.04, -0.19, 0.01);
    const shoe = new THREE.Mesh(new THREE.CircleGeometry(0.13, 20), ink);
    shoe.position.set(sx * 0.03, -0.03, 0.01); shoe.scale.y = 0.4; ankle.add(shoe);
    const toe = joint(ankle, sx * 0.03, -0.045, 0.05);   // 발가락: 차고 나갈 때 마지막으로 굽어요
    const toeMesh = new THREE.Mesh(new THREE.CircleGeometry(0.07, 14), ink);
    toeMesh.position.set(0, -0.01, 0.05); toeMesh.scale.y = 0.45; toe.add(toeMesh);
    legs.push({ hip, knee, ankle, toe, sx });
  }
  // 갈색 코트: 첨부 그림처럼 단순한 사다리꼴 + 검은 나비넥타이. 뒤 그림자 층으로 2.5D 깊이
  shape([[-0.24, 1.24], [0.3, 1.24], [0.38, 0.42], [-0.34, 0.42]], mat(0x2c1a0e,{transparent:true,opacity:.35,side:THREE.DoubleSide}), -0.045);
  const coat = new THREE.Group(); coat.position.set(0, 1.26, 0); inner.add(coat);   // v66 코트 피벗=어깨
  const coatMesh = shape([[-0.27, 0], [0.27, 0], [0.34, -0.82], [0.1, -0.76], [0, -0.83], [-0.1, -0.76], [-0.34, -0.82]], brown, 0);
  inner.remove(coatMesh); coat.add(coatMesh);
  seg(-0.27, 1.26, -0.34, 0.44, 0.025, ink, 0.018); seg(0.27, 1.26, 0.34, 0.44, 0.025, ink, 0.018);
  shape([[-0.13, 1.2], [-0.02, 1.15], [-0.13, 1.09]], ink, 0.025); shape([[0.13, 1.2], [0.02, 1.15], [0.13, 1.09]], ink, 0.025); disc(0, 1.145, 0.032, ink, 0.03);
  // 팔: 어깨→팔꿈치→손목 관절, 흰 손(손가락 선 3개). 왼손엔 지팡이가 붙어 함께 흔들려요
  const arms = [];
  for (const sx of [-1, 1]) {
    const sh = joint(inner, sx * 0.26, 1.14, 0.02);
    limbSeg(sh, sx * 0.16, -0.17, 0.038);
    const el = joint(sh, sx * 0.16, -0.17, 0);
    limbSeg(el, sx * 0.14, -0.16, 0.034);
    const wr = joint(el, sx * 0.14, -0.16, 0.01);
    const handOut = new THREE.Mesh(new THREE.CircleGeometry(0.085, 20), ink); wr.add(handOut);
    const handIn = new THREE.Mesh(new THREE.CircleGeometry(0.07, 20), skin); handIn.position.z = 0.012; wr.add(handIn);
    const fingers = [];
    for (let i = -1; i <= 1; i++) { const fg = limbSeg(wr, i * 0.05, -0.09, 0.012, ink, 0.02); fg.position.x += i * 0.02; fingers.push(fg); }
    arms.push({ sh, el, wr, sx, fingers });
  }
  // 🦯 지팡이: 왼손 손목에 붙어 바닥까지, 금 손잡이 굽은 머리 (항상 남아요, 팔 따라 늦게 흔들림)
  const cane = new THREE.Group(); cane.position.set(-0.02, 0, 0.015); arms[0].wr.add(cane);
  limbSeg(cane, -0.1, -0.74, 0.028, ink, 0);
  const caneTop = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.024, 6, 14, Math.PI * 1.15), ink);
  caneTop.position.set(-0.05, 0.03, 0.01); caneTop.rotation.z = 2.5; cane.add(caneTop);
  sway.push([cane, 0, 0.05, 1.2]);
  
  // 머리: 흰 둥근 얼굴 + 검은 윤곽 + 점 눈 하나 (첨부 뮤즈). 뒤 그림자로 2.5D
  disc(0.035, 1.475, 0.3, mat(0x2c1a0e,{transparent:true,opacity:.28,side:THREE.DoubleSide}), -0.035, 'head');
  disc(0, 1.5, 0.3, mat(0xffffff, { side: THREE.DoubleSide }), 0.01, 'head');
  const rim = new THREE.Mesh(new THREE.RingGeometry(0.285, 0.312, 32), ink);
  rim.position.set(0, 1.5, 0.02); add(rim, 'head');
  const eyeDot = disc(0.16, 1.52, 0.032, ink, 0.035, 'head');   // 점 눈 (시선·깜빡임·표정)
  const brow = seg(-0.24, 1.62, -0.08, 1.65, 0.02, ink, 0.035, 'head');   // 모노클 쪽 눈썹
  // 🧐 모노클: 오른쪽 눈 금테 + 유리 + 코트 단추까지 이어지는 줄 (살랑살랑)
  const mono = new THREE.Group(); mono.position.set(-0.16, 1.52, 0.045); mono.userData.part = 'head'; inner.add(mono);
  const monoGlass = new THREE.Mesh(new THREE.CircleGeometry(0.1, 24), mat(0xbfe6ff, { transparent: true, opacity: 0.28, depthWrite: false }));
  mono.add(monoGlass);
  mono.add(new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.022, 6, 28), ink));
  seg(-0.16, 1.41, -0.16, 1.33, 0.014, ink, 0.04, 'head');
  shape([[-0.2, 1.34], [-0.12, 1.34], [-0.16, 1.25]], ink, 0.04, 'head');   // 모노클 아래 작은 삼각 장식
  sway.push([mono, 0, 0.045, 2.4]);
  // 🎩 모자: 기본은 갈색 신사 모자(챙+높은 크라운+띠), 커스터마이징은 그 위에 선택
  const hat = acc.hat || 'class';
  if (hat === 'crown') { seg(-0.24, 1.74, -0.24, 1.94, 0.045, gold, 0.03, 'hat'); seg(-0.24, 1.94, -0.08, 1.8, 0.045, gold, 0.03, 'hat'); seg(-0.08, 1.8, 0.02, 2.0, 0.045, gold, 0.03, 'hat'); seg(0.02, 2.0, 0.14, 1.8, 0.045, gold, 0.03, 'hat'); seg(0.14, 1.8, 0.26, 1.94, 0.045, gold, 0.03, 'hat'); seg(0.26, 1.94, 0.26, 1.74, 0.045, gold, 0.03, 'hat'); seg(-0.26, 1.74, 0.28, 1.74, 0.05, gold, 0.03, 'hat'); }
  else if (hat === 'horn') { for (const sx of [-1, 1]) { seg(sx * 0.18, 1.7, sx * 0.42, 2.02, 0.055, ink, 0.02, 'hat'); seg(sx * 0.3, 1.88, sx * 0.5, 1.86, 0.04, ink, 0.02, 'hat'); } }
  else if (hat === 'halo') { const halo = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 6, 28), mat(0xffd34d)); halo.position.set(0, 1.98, 0.02); halo.rotation.x = Math.PI / 2.4; add(halo, 'hat'); sway.push([halo, 0, 0.05, 0.6]); }
  else if (hat === 'class') {
    const hatG = new THREE.Group(); hatG.position.set(0.01, 1.74, 0.03); hatG.rotation.z = -0.045; hatG.userData.part = 'hat'; inner.add(hatG);
    const brimShadow = new THREE.Mesh(new THREE.CircleGeometry(0.5, 32), mat(0x2c1a0e,{transparent:true,opacity:.3,side:THREE.DoubleSide})); brimShadow.scale.y = 0.24; brimShadow.position.set(0.025,-0.025,-0.01); hatG.add(brimShadow);
    const brim = new THREE.Mesh(new THREE.CircleGeometry(0.5, 32), mat(0x6b4423, { side: THREE.DoubleSide })); brim.scale.y = 0.24; hatG.add(brim);
    const brimRim = new THREE.Mesh(new THREE.RingGeometry(0.475, 0.5, 32), ink); brimRim.scale.y = 0.24; brimRim.position.z = 0.006; hatG.add(brimRim);
    const crownShape = new THREE.Shape();
    crownShape.moveTo(-0.27, 0); crownShape.lineTo(-0.23, 0.3); crownShape.quadraticCurveTo(-0.1, 0.4, 0, 0.31); crownShape.quadraticCurveTo(0.1, 0.4, 0.23, 0.3); crownShape.lineTo(0.27, 0); crownShape.closePath();
    const crown = new THREE.Mesh(new THREE.ShapeGeometry(crownShape), mat(0x7a4c26, { side: THREE.DoubleSide })); crown.position.z = 0.01; hatG.add(crown);
    const band = new THREE.Mesh(new THREE.PlaneGeometry(0.53, 0.085), mat(0x472a14, { side: THREE.DoubleSide })); band.position.set(0, 0.045, 0.02); hatG.add(band);
    sway.push([hatG, -0.045, 0.035, 0.9]);   // 모자는 숨보다 한 박자 늦게 들썩
  }
  // 🗡️ 무기: 지팡이는 기본, 직업 무기는 오른손에 (마법사는 떠다니는 보석)
  const weapon = acc.weapon || 'class';
  const wkind = weapon === 'class' ? (cls === 'archer' ? 'bow' : cls === 'warrior' ? 'blade' : 'gem') : weapon;
  if (wkind === 'bow') {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 6, 18, Math.PI * 1.2), darkBrown);
    bow.position.set(0.62, 0.98, 0.05); bow.rotation.z = -0.5; add(bow, 'weapon'); sway.push([bow, -0.5, 0.04, 1.8]);
    seg(0.48, 1.27, 0.48, 0.69, 0.018, cream, 0.06, 'weapon');
  } else if (wkind === 'blade' || wkind === 'staff') {
    if (wkind === 'blade') {
      seg(0.59, 0.96, 0.98, 1.58, 0.055, mat(0xd8dde6), 0.04, 'weapon'); seg(0.59, 0.96, 0.98, 1.58, 0.024, cream, 0.05, 'weapon');
      seg(0.5, 1.06, 0.7, 0.9, 0.04, gold, 0.05, 'weapon');
    } else {
      seg(0.62, 0.35, 0.62, 1.55, 0.038, darkBrown, 0.03, 'weapon');
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), col);
      gem.position.set(0.62, 1.66, 0.04); add(gem, 'top'); sway.push([gem, 0, 0.12, 0]);
    }
  } else {
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), col);
    gem.position.set(0.72, 1.18, 0.06); add(gem, 'top'); sway.push([gem, 0, 0.18, 0]);
    const gemRing = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.018, 6, 24), gold);
    gemRing.position.copy(gem.position); gemRing.rotation.x = 1.1; add(gemRing, 'top'); sway.push([gemRing, 0, 0.1, 1.4]);
  }
  // 발밑 색 고리 + 그림자 (기존 캐릭터와 같은 식별 표시, 들썩여도 바닥에 고정)
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.68, 32),
    mat(color, { transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; g.add(ring);
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.55, 24),
    mat(0x10141c, { transparent: true, opacity: 0.4, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; g.add(blob);
  g.userData.ground = [[ring, 0.04], [blob, 0.03]];
  /* 🌬️ 숨쉬기·들썩임: 렌더될 때만 계산(추가 루프 없음, 할당 없음).
     몸통은 2초 주기로 부풀고 살짝 들썩, 모자·모노클·망토·보석은 위상을 늦춰 따라와요.
     rigParts가 부위를 피벗으로 감싸도 inner 기준 움직임은 그대로예요. */
  const ph = Math.random() * 6.28;
  /* 🎬 카툰 신체 이동: 실제 이동 속도·가속·수직 속도를 읽어
     anticipation(출발 전 웅크림) → stretch(대쉬·점프 늘어남) → squash(착지 눌림),
     팔·다리는 follow-through 스프링으로 늦게 따라오고 늦게 멈춰요. AI 뻣뻣함 없이 손그림 느낌. */
  const anim = { t: 0, px: null, py: 0, pz: 0, vx: 0, vy: 0, vz: 0, sp: 0, phase: 0, squash: 0, land: 0, crouch: 0,
    armSwing: [0, 0], armVel: [0, 0], legSwing: [0, 0], legVel: [0, 0], lean: 0, leanVel: 0,
    yaw: null, yawVel: 0, bank: 0, bankVel: 0, skid: 0, airT: 0, wind: 0, windVel: 0, capeFlap: 0, capeVel: 0, hatFlap: 0, hatVel: 0 };
  /* 🎭 모션 신호: 모드(배틀·모험·거인)가 userData.motion에 적어주면 여기서 연기해요.
     castKey/castAt(시전 자세), chargeLv(차징 자세), emotion/emotionAt(surprise|focus|victory),
     hurtAt(움찔), getupAt(굴러 일어나기 홉). 자세한 분류는 motion.md 참고. */
  g.userData.motion = { castKey: null, castAt: 0, chargeLv: 0, emotion: null, emotionAt: 0, hurtAt: 0, getupAt: 0 };
  const _wp = new THREE.Vector3();
  const spring = (cur, vel, target, stiff, damp, dt) => {
    vel += ((target - cur) * stiff - vel * damp) * dt;
    return [cur + vel * dt, vel];
  };
  const breatheTick = () => {
    const now = performance.now() * 0.001;
    const dt = Math.min(0.05, Math.max(0.001, now - (anim.t || now))); anim.t = now;
    const t = now + ph;
    g.getWorldPosition(_wp);
    if (anim.px === null) { anim.px = _wp.x; anim.py = _wp.y; anim.pz = _wp.z; }
    const vs = g.userData.speedScale || 1;   // 게임마다 이동 속도 단위가 달라서 맞춰요
    const ivx = (_wp.x - anim.px) / dt / vs, ivy = (_wp.y - anim.py) / dt / vs, ivz = (_wp.z - anim.pz) / dt / vs;
    anim.px = _wp.x; anim.py = _wp.y; anim.pz = _wp.z;
    const tele = Math.hypot(ivx, ivz) > 60;   // 순간이동·리스폰은 무시
    if (!tele) {
      anim.vx += (ivx - anim.vx) * (1 - Math.exp(-dt * 9));   // v76 부드러운 속도 추종
      anim.vz += (ivz - anim.vz) * (1 - Math.exp(-dt * 9));
      const prevVy = anim.vy;
      anim.vy += (ivy - anim.vy) * (1 - Math.exp(-dt * 10));
      if (prevVy < -2.2 && anim.vy > -0.6) anim.land = 1;        // 착지 순간
      if (anim.vy > 2.4 && prevVy <= 2.4) anim.crouch = 1;       // 점프 직후 늘어남 준비
    }
    const sp = anim.sp = Math.hypot(anim.vx, anim.vz);
    const moveK = Math.min(1, sp / 5);                            // 걷기 강도
    const dashK = Math.min(1, Math.max(0, (sp - 8) / 10));        // 대쉬 강도
    const runK = Math.min(1, Math.max(0, (sp - 4.5) / 5));        // 달리기 강도
    // 🧭 방향 전환 뱅킹: 몸이 회전 방향 안쪽으로 기울고 늦게 돌아와요 (무게중심 이동)
    const yawNow = g.rotation.y;
    if (anim.yaw === null) anim.yaw = yawNow;
    let dyaw = yawNow - anim.yaw; while (dyaw > Math.PI) dyaw -= Math.PI * 2; while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    anim.yaw = yawNow;
    anim.yawVel += ((dyaw / dt) - anim.yawVel) * (1 - Math.exp(-dt * 7));   // v76 회전 관성 부드럽게
    [anim.bank, anim.bankVel] = spring(anim.bank, anim.bankVel, Math.max(-0.4, Math.min(0.4, -anim.yawVel * 0.16)) * (0.3 + moveK), 42, 7.5, dt);
    // 🛑 급정지 스키드: 달리다 멈추면 몸이 뒤로 젖혀지고 팔이 풍차처럼
    const decel = (anim.prevSp || 0) - sp; anim.prevSp = sp;
    if (decel > 6 && sp < 2.5) anim.skid = 1;
    anim.skid = Math.max(0, anim.skid - dt * 2.2);
    // 🕊️ 공중 시간: 비행(수평 유지)과 낙하(허우적)를 구분
    anim.airT = (g.userData.alt ?? _wp.y) > 0.55 ? anim.airT + dt : 0;   // 땅 높이가 0이 아닌 게임은 alt(지면 위 높이)를 알려줘요
    const flyK = anim.airT > 0.35 && Math.abs(anim.vy) < 2.2 ? Math.min(1, anim.airT) : 0;
    const fallK = anim.vy < -4.5 ? Math.min(1, (-anim.vy - 4.5) / 6) : 0;
    // 🌬️ 바람: 가만히 있어도 모자·망토가 펄럭이는 기본 세팅 (느린 돌풍 + 속도 바람)
    const gust = Math.sin(t * 0.9) * 0.5 + Math.sin(t * 2.7 + 1.3) * 0.3 + Math.sin(t * 6.1) * 0.2;
    [anim.wind, anim.windVel] = spring(anim.wind, anim.windVel, gust * 0.5 + dashK * 1.6 + runK * 0.7 + flyK * 0.8, 26, 4.5, dt);
    [anim.capeFlap, anim.capeVel] = spring(anim.capeFlap, anim.capeVel, anim.wind, 34, 3.2, dt);   // 옷자락 스프링 체인(늦게 따라옴)
    [anim.hatFlap, anim.hatVel] = spring(anim.hatFlap, anim.hatVel, anim.wind * 0.7, 48, 4.2, dt);
    const M = g.userData.motion || {};
    const castAge = M.castAt ? now - M.castAt : 99;
    const castK = castAge < 0.6 ? castAge / 0.6 : 1;              // 시전 진행도
    const anti = castK < 0.3 ? Math.sin(castK / 0.3 * Math.PI * 0.5) : Math.max(0, 1 - (castK - 0.3) / 0.18);   // anticipation
    const act = castK >= 0.3 && castK < 0.68 ? Math.sin((castK - 0.3) / 0.38 * Math.PI) : 0;                     // action
    const fam = { fire: 'throw', frost: 'throw', meteor: 'throw', blackhole: 'throw', bigslash: 'iai',
      voidgrip: 'summon', kon: 'summon', sinkhole: 'summon', domain: 'summon',
      aptdrop: 'slam', terra: 'slam', tidal: 'slam', firewave: 'slam', runebeam: 'slam', barrier: 'ward',
      zolt: 'throw', zoltc: 'throw', cleave: 'ready', thunder: 'summon', wind: 'summon', earth: 'slam', sun: 'summon' }[M.castKey] || null;   // 이 게임 스킬들도 자세를 갖게
    /* 🗡️ 칼질: 짧게 감았다가(0.08초) 번개처럼 휘두르고(0.12초) 끝자세를 잠깐 버텨요. combo 0 내려베기 · 1 되돌려 가로베기 · 2 돌며 올려베기 */
    let iw = 0, is = 0; const ic = M.combo || 0; if (fam === 'iai' && castAge < 0.72) { const a = castAge, e3 = (x) => 1 - Math.pow(1 - x, 3); is = a < 0.07 ? -a / 0.07 : a < 0.2 ? -1 + 2.16 * e3((a - 0.07) / 0.13) : 1 + 0.16 * Math.exp(-(a - 0.2) * 14); iw = a < 0.05 ? a / 0.05 : a < 0.42 ? 1 : Math.max(0, 1 - (a - 0.42) / 0.3); iw = iw * iw * (3 - 2 * iw); }
    anim.rdy = (anim.rdy || 0) + ((M.ready ? 1 : 0) - (anim.rdy || 0)) * Math.min(1, dt * 12); const rd = anim.rdy * (1 - iw), sTw = iw * is * (ic === 1 ? -0.95 : 0.95) - rd * 0.75, spin = ic === 2 && iw ? Math.max(0, Math.min(1, (castAge - 0.06) / 0.3)) : 0;
    const chLv = Math.max(0, Math.min(1, M.chargeLv || 0));
    const emoAge = M.emotionAt ? now - M.emotionAt : 99;
    const emoK = emoAge < 1.1 ? Math.sin(Math.min(1, emoAge / 1.1) * Math.PI) : 0;
    const hurtAge = M.hurtAt ? now - M.hurtAt : 99;
    const hurtK = hurtAge < 0.4 ? Math.sin(hurtAge / 0.4 * Math.PI) : 0;
    const getupAge = M.getupAt ? now - M.getupAt : 99;
    const getupK = getupAge < 0.55 ? Math.sin(getupAge / 0.55 * Math.PI) : 0;
    anim.phase += dt * (2 + sp * 1.55) * (sp > 0.35 ? 1 : 0) * (g.userData.cadence || 1);   // 게임마다 발 구르는 박자 조절
    anim.land = Math.max(0, anim.land - dt * 3.4);
    anim.crouch = Math.max(0, anim.crouch - dt * 2.6);
    const landSq = Math.sin(anim.land * Math.PI);                // 착지 눌림 곡선
    const airStretch = Math.max(-0.10, Math.min(0.16, anim.vy * 0.022));
    // 숨쉬기·들썩임 (유지) + 카툰 squash-and-stretch
    const br = Math.sin(t * Math.PI);
    const bob = Math.sin(t * Math.PI * 2) * 0.5 + br * 0.5;
    const walkBob = Math.abs(Math.sin(anim.phase)) * 0.055 * moveK;
    const sealLev = g.userData.sealLev || 0;   // 🖐️ 수인 준비 중 살짝 떠올라요
    const weightShift = Math.sin(t * 0.55) * 0.02 * (1 - moveK);   // 가만히 설 때 체중이 좌우로 옮겨가요
    inner.position.y = 0.028 + bob * 0.028 * (1 - moveK * 0.6) + walkBob - landSq * 0.05 + sealLev * (0.16 + Math.sin(t * 3.2) * 0.02)
      - anti * 0.045 + act * (fam === 'summon' ? 0.1 : 0.03) - chLv * 0.05 + getupK * 0.14
      + (M.emotion === 'victory' ? emoK * Math.abs(Math.sin(emoAge * 9)) * 0.09 : 0);
    inner.position.x = weightShift + Math.sin(anim.phase) * 0.02 * moveK;
    const sy = 1 + br * 0.02 + airStretch + dashK * 0.07 - landSq * 0.17 + Math.sin(anim.phase * 2) * 0.028 * moveK;
    const sx = 1 - br * 0.012 - airStretch * 0.65 - dashK * 0.045 + landSq * 0.15;
    inner.scale.set(sx, sy, 1);
    // 기울기: 이동 방향으로 몸이 길어지듯 기울고, 멈추면 스프링으로 늦게 돌아와요
    const RS = g.userData.runStyle || 1, gndK = (g.userData.alt ?? 0) < 0.6 ? 1 : 0;   // 땅에 있을 때만 달리기 자세
    const leanTarget = dashK * 0.22 + moveK * 0.07 + runK * 0.16 * (RS - 1) * gndK;
    [anim.lean, anim.leanVel] = spring(anim.lean, anim.leanVel, leanTarget, 55, 9, dt);
    inner.rotation.x = anim.lean - anim.skid * 0.3 + flyK * 0.32 - fallK * 0.18
      + (fam === 'slam' ? -anti * 0.22 + act * 0.34 : fam === 'throw' ? -anti * 0.16 + act * 0.2 : fam === 'summon' ? -act * 0.14 : 0)
      - chLv * 0.12 - hurtK * 0.22 + iw * (0.16 + is * 0.16) + rd * 0.14;
    inner.rotation.z = Math.sin(t * 1.7) * 0.018 + Math.sin(anim.phase) * 0.045 * moveK + anim.bank + weightShift * 1.4
      + iw * is * (ic === 1 ? -0.14 : ic === 2 ? -0.3 : 0.32) + hurtK * 0.18 + getupK * 0.25;
    inner.rotation.y = (fam === 'throw' ? -anti * 0.4 + act * 0.5 : 0) + anim.bank * 0.4 + sTw + spin * spin * (3 - 2 * spin) * Math.PI * 2;
    inner.position.y -= iw * 0.13 + rd * 0.11; inner.position.z = iw * (0.10 + is * 0.16) - rd * 0.08;
    coat.scale.x = 1 + br * 0.045 + landSq * 0.08 + Math.abs(anim.capeFlap) * 0.03;
    coat.rotation.z = Math.max(-0.14, Math.min(0.14, anim.capeFlap * 0.05 + Math.sin(t * 3.1 - 0.9) * 0.012));   // 코트 자락 펄럭임(어깨 고정, 상한)
    coat.rotation.x = Math.max(-0.1, Math.min(0.42, anim.capeFlap * 0.12 + dashK * 0.22 + moveK * 0.06));
    if (cape) { cape.rotation.x = Math.max(-0.12, Math.min(0.72, Math.sin(t * 2.1 - 0.7) * 0.06 + anim.capeFlap * 0.3 + dashK * 0.42 + moveK * 0.14));
      cape.rotation.z = Math.max(-0.2, Math.min(0.2, anim.capeFlap * 0.1 + Math.sin(t * 4.3 - 1.6) * 0.03 * (0.4 + Math.abs(anim.wind)))); }
    for (const [o, base, amp, lag] of sway) o.rotation.z = base + Math.sin(t * 2.3 - lag) * amp * (1 + Math.abs(anim.wind) * 0.9) - anim.leanVel * 0.04 + anim.hatFlap * amp * 1.6;
    // 👁️ 시선·깜빡임·표정: 눈이 천천히 돌아다니고, 놀람/집중/승리로 바뀌어요
    const blink = (t % 3.7) < 0.11 ? 0.12 : 1;
    const gazeX = Math.sin(t * 0.43) * 0.035 + Math.sin(t * 1.31) * 0.012;
    eyeDot.position.x = 0.16 + gazeX + (fam ? 0.02 : 0);
    eyeDot.position.y = 1.52 + Math.sin(t * 0.71) * 0.018 + (M.emotion === 'surprise' ? emoK * 0.03 : 0);
    const eyeS = (M.emotion === 'surprise' ? 1 + emoK * 0.9 : M.emotion === 'focus' || chLv > 0.6 ? 0.75 : 1) * (1 + hurtK * 0.5);
    eyeDot.scale.set(eyeS, eyeS * blink, 1);
    brow.rotation.z = (M.emotion === 'focus' || chLv > 0.3 ? -0.42 : M.emotion === 'surprise' ? 0.3 * emoK : 0) + Math.sin(t * 1.9) * 0.03;
    brow.position.y = 1.635 + (M.emotion === 'surprise' ? emoK * 0.035 : 0);
    // 팔: 다리와 반대로 스윙, 팔꿈치·손목은 한 박자 늦게, 스윙 끝에서 팔이 살짝 늘어나요
    for (let i = 0; i < 2; i++) {
      const A = arms[i], dir = i === 0 ? 1 : -1;
      const idleSway = Math.sin(t * 1.9 + i * 2.4) * 0.07;
      const target = Math.sin(anim.phase + (i ? Math.PI : 0)) * (0.25 + moveK * 0.75) * moveK * (1 + (RS - 1) * runK * gndK)   // 달릴 때 팔을 크게 펌프
        + idleSway * (1 - moveK) - dashK * 0.55 * dir + airStretch * 2.2 * dir;
      [anim.armSwing[i], anim.armVel[i]] = spring(anim.armSwing[i], anim.armVel[i], target, 68, 8.5, dt);
      const sw = anim.armSwing[i];
      A.sh.rotation.x = sw;
      A.sh.rotation.z = A.sx * (0.10 + Math.abs(sw) * 0.10 + dashK * 0.18);
      A.el.rotation.x = -0.18 - Math.max(0, -sw) * 0.55 - moveK * 0.22 - runK * gndK * 0.95 * (RS > 1 ? 1 : 0) + Math.sin(t * 2.2 + i * 3) * 0.05;   // 달릴 땐 팔꿈치를 접어 펌프
      A.el.scale.y = 1 + Math.abs(anim.armVel[i]) * 0.045;         // 팔 늘어남
      A.wr.rotation.x = Math.sin(t * 2.6 + i * 2.1) * 0.14 - anim.armVel[i] * 0.16;   // 손목 늦은 흔들림
      A.wr.rotation.z = A.sx * Math.sin(t * 1.8 + i) * 0.08;
      // 🎭 시전 자세(스킬 계열별) + 차징 자세 + 감정 — 기본 스윙 위에 얹어요
      if (fam === 'throw' && i === 1) { A.sh.rotation.x += anti * 1.15 - act * 1.9; A.el.rotation.x += anti * 0.7 - act * 0.5; }
      if (iw > 0) { const k = 1 - iw; if (i === 1) { const X = ic === 0 ? -1.25 + is * 1.45 : ic === 1 ? -1.5 : -1.2 - is * 1.55, Z = ic === 0 ? 0.55 - is * 1.0 : ic === 1 ? -0.95 + is * 1.15 : 0.35 + is * 0.15; A.sh.rotation.x = A.sh.rotation.x * k + X * iw; A.sh.rotation.z = A.sh.rotation.z * k + A.sx * Z * iw; A.el.rotation.x = A.el.rotation.x * k + (is < 0.6 ? -0.75 - is * 0.5 : -0.12) * iw; A.wr.rotation.x = A.wr.rotation.x * k + (0.5 - is * 0.7) * iw; } else { A.sh.rotation.x = A.sh.rotation.x * k + (0.7 - is * 0.5) * iw; A.sh.rotation.z = A.sh.rotation.z * k + A.sx * (0.85 + is * 0.3) * iw; A.el.rotation.x = A.el.rotation.x * k - 0.7 * iw; } }
      if (rd > 0.01) { if (i === 1) { A.sh.rotation.x += rd * 0.9; A.sh.rotation.z += A.sx * rd * 0.35; A.el.rotation.x -= rd * 0.9; } else { A.sh.rotation.x -= rd * 0.8; A.el.rotation.x -= rd * 0.9; } }
      if (fam === 'summon') { A.sh.rotation.x += -anti * 0.5 - act * 1.55; A.sh.rotation.z += A.sx * (0.25 + act * 0.45); A.el.rotation.x += -act * 0.4; }
      else if (fam === 'slam') { A.sh.rotation.x += -anti * 1.7 + act * 1.5; A.el.rotation.x += anti * 0.5; }
      else if (fam === 'ward') { A.sh.rotation.x += -act * 0.95; A.sh.rotation.z += -A.sx * act * 0.55; A.el.rotation.x += -act * 0.8; }
      if (chLv > 0) {   // 차징: 팔을 뒤로 당겨 부들부들, 손가락이 주문처럼 꿈틀
        A.sh.rotation.x += chLv * 0.75 + Math.sin(t * (14 + chLv * 22) + i * 2) * 0.035 * chLv;
        A.el.rotation.x += chLv * 0.55;
      }
      if (M.emotion === 'victory' && emoK > 0) { A.sh.rotation.x += -emoK * 2.4; A.sh.rotation.z += A.sx * emoK * 0.4; }
      if (hurtK > 0) { A.sh.rotation.x += -hurtK * 0.9; A.el.rotation.x += -hurtK * 0.7; }   // 움찔하며 가드
      A.sh.rotation.x += flyK * (-0.9 + Math.sin(t * 3.4 + i * Math.PI) * 0.22)   // 비행: 팔 벌려 균형
        + fallK * (-2.2 + Math.sin(t * 13 + i * Math.PI) * 0.55)                 // 낙하: 허우적
        + anim.skid * Math.sin(t * 16 + i * Math.PI) * 0.8;                       // 스키드 풍차
      A.sh.rotation.z += flyK * A.sx * 0.55;
      // 🖐️ 손가락 주문 동작: 시전·차징·수인 때 손가락이 차례로 꿈틀거려요
      const wig = Math.max(act, chLv, sealLev);
      A.fingers.forEach((fg, fi) => {
        fg.rotation.z = Math.sin(t * (6 + wig * 16) + fi * 1.9 + i * 2.4) * (0.08 + wig * 0.5);
        fg.scale.y = 1 + wig * 0.35 * (0.5 + 0.5 * Math.sin(t * 9 + fi * 2.2));
      });
      // 🖐️ 오른팔이 실제 오른손을 부드럽게 따라가요(수인 준비 땐 더 크게)
      const hf = g.userData.handFollow;
      if (i === 1 && hf && hf.on) {
        const kk = hf.prepared ? 1 : 0.55;
        A.sh.rotation.x += (-0.55 - hf.y * 0.75) * kk;
        A.sh.rotation.z += hf.x * 0.55 * kk;
        A.el.rotation.x += (-0.35 - Math.max(0, hf.y) * 0.4) * kk;
        A.wr.rotation.z += hf.x * 0.3 * kk;
      }
    }
    // 🦵 달리기 사이클 분화: 허벅지(hip)→무릎(knee)→정강이→발목(ankle)→발가락(toe)이 위상을 어긋나게 이어져요.
    // 접지(contact) 눌림 → 차기(push-off) 발가락까지 → 공중(swing) 무릎 접어 넘기기 → 착지 준비.
    for (let i = 0; i < 2; i++) {
      const L = legs[i];
      const ph = anim.phase + (i ? 0 : Math.PI);
      const legK = moveK * gndK;   // 공중에서는 달리지 않고 다리를 늘어뜨려요
      const target = Math.sin(ph) * legK;
      [anim.legSwing[i], anim.legVel[i]] = spring(anim.legSwing[i], anim.legVel[i], target, 85, 10, dt);
      const sw = anim.legSwing[i];
      const amp = (0.55 + runK * 0.75) * (1 + (RS - 1) * runK);         // 달릴수록 보폭 크게
      L.hip.rotation.x = sw * amp - dashK * 0.3 + flyK * 0.35 + fallK * Math.sin(t * 11 + i * Math.PI) * 0.5 + (i ? -0.85 : 0.7) * (iw * (0.55 + 0.45 * Math.abs(is)) + rd * 0.6);   // 런지
      // 무릎: 다리가 뒤로 차인 뒤 접혀 앞으로 넘어올 때 가장 많이 굽어요
      const kneeBend = Math.max(0, Math.sin(ph - 2.1)) ** 1.4;
      L.knee.rotation.x = kneeBend * (0.35 + legK * 0.7 + runK * 0.85 * gndK) * (1 + (RS - 1) * 0.8 * runK) + landSq * 0.55 + flyK * 0.3 + (1 - gndK) * 0.35 + (iw + rd * 0.8) * (i ? 0.75 : 0.25);
      L.hip.scale.y = 1 + Math.abs(sw) * 0.13 * legK - landSq * 0.12;   // 허벅지 늘어남/눌림
      L.knee.scale.y = 1 + kneeBend * 0.1 * runK;                       // 정강이 탄성
      // 발목: 접지 때 뒤꿈치→발바닥 롤, 차기 때 발끝으로 밀어요
      const roll = Math.sin(ph + 0.7);
      L.ankle.rotation.x = -sw * 0.45 + roll * (0.16 + runK * 0.34) * legK - landSq * 0.3 + flyK * 0.55;
      // 발가락: 차고 나가는 마지막 순간에만 굽었다 펴져요
      const toeOff = Math.max(0, Math.sin(ph + 1.5)) ** 3;
      L.toe.rotation.x = -toeOff * (0.3 + runK * 0.65) * legK + flyK * 0.3;
    }
    if (g.userData.ik) g.userData.ik(g.userData.rig, dt);   // 🦶 애니메이션 뒤에 IK 보정 (발 딛기·조준 손)
  };
  g.userData.rig = { inner, legs, arms };
  ring.onBeforeRender = breatheTick; coatMesh.onBeforeRender = breatheTick;   // 그룹이 아닌 메시에 붙여야 렌더 때 불려요(시간 기반이라 중복 호출돼도 같아요)
  g.scale.setScalar(s);
  return g;
}
