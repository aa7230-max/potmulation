/* 마법 샌드박스 v2 — 팟게임 졸라맨 마법사 + 6스킬 + 음성 + 손 그리기
   스킬 데이터는 팟게임 skills.js 형식(key·kr·em·kind·dmg·splash·bld·cd)을 그대로 따라요 → 나중에 battle/destruct.js로 옮기기 쉽게. */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { createLineHero } from './linechar.js';
import { makeReal } from './real.js';
import { makeCityKit, LAY } from './city.js';
import { makeAction } from './action.js';
import { makeRuins } from './ruins.js';
import { makeQuest } from './quest.js';
import { makeMusic } from './music.js';
import { makeNet } from './net.js';
import { makeDisaster } from './disaster.js';
import { makeReaperKit } from './reaper.js';
import { makeSpace } from './space.js';
import { matchVoiceSkill, parseVoiceSequence } from './voice.js';

const isTouch = matchMedia('(pointer:coarse)').matches;
if (isTouch) document.body.classList.add('touch');
const $ = (id) => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = THREE.MathUtils.clamp;

/* ---------- 스킬 표 (팟게임 형식) ---------- */
const SKILLS = [
  { key: 'fire',      kr: '불꽃',     em: '🔥', kind: 'projectile', dmg: 30, splash: 8,  bld: 1.3, cd: 0.9 },
  { key: 'blackhole', kr: '블랙홀',   em: '🌀', kind: 'blackhole',  dmg: 7,  splash: 16, bld: 1.4, cd: 7 },
  { key: 'kon',       kr: '여우소환',       em: '🦊', kind: 'konfox',     dmg: 18, splash: 5,  bld: 1.2, cd: 9 },
  { key: 'aptdrop',   kr: '아파트',   em: '🏢', kind: 'aptdrop',    dmg: 60, splash: 18, bld: 2,   cd: 6 },
  { key: 'sinkhole',  kr: '싱크홀',   em: '🕳️', kind: 'sinkhole',   dmg: 25, splash: 13, bld: 1.6, cd: 6 },
  { key: 'domain',    kr: '영역해제', em: '💀', kind: 'domainult',  dmg: 12, splash: 55, bld: 2,   cd: 10 },   // 쓰고 나면 10초 쿨타임, 동시에 두 번 못 써요
  { key: 'barrier',   kr: '결계',     em: '🛡️', kind: 'barrier',    dmg: 0,  splash: 0,  bld: 0,   cd: 8 },
  { key: 'cleave',    kr: '베기',     em: '🗡️', kind: 'cleave',     dmg: 30, splash: 6,  bld: 2,   cd: 1.2 },
  { key: 'sun',       kr: '태양',     em: '☀️', kind: 'sun',        dmg: 80, splash: 24, bld: 2,   cd: 12, hide: 1 },   // 불꽃 풀차지로 시전
  { key: 'thunder',   kr: '번개',     em: '⚡', kind: 'chain',      dmg: 20, splash: 8,  bld: 1,   cd: 4 },
  { key: 'wind',      kr: '중력',     em: '🪐', kind: 'gravity',    dmg: 30, splash: 14, bld: 1.4, cd: 5 },   // 주변을 뭉쳐서 던져요
  { key: 'earth',     kr: '대지',     em: '⛰️', kind: 'rise',       dmg: 25, splash: 8,  bld: 1.4, cd: 6 },
  { key: 'tsunami',   kr: '성벽 쓰나미', em: '🌊', kind: 'tsunami',    dmg: 45, splash: 30, bld: 2,   cd: 9 },
  { key: 'mirror',    kr: '거울복사', em: '🪞', kind: 'reflect',    dmg: 0,  splash: 0,  bld: 0,   cd: 7, lock: 'pots_mirror' },   // 2장 보상: 보스가 분신을 쫓아요
];
const SK = Object.fromEntries(SKILLS.map((s) => [s.key, s]));
const cd = { zolt: 0 }; SKILLS.forEach((s) => (cd[s.key] = 0));

/* 설정값 (기기에 저장) */
const CFG = (() => { const d = { q: 'auto', mute: false, vib: true, sens: 1, gm: 'base', real: 1, bgm: 1, vfly: 1 }; try { return Object.assign(d, JSON.parse(localStorage.getItem('potmul_cfg') || '{}')); } catch (e) { return d; } })();
const saveCfg = () => { try { localStorage.setItem('potmul_cfg', JSON.stringify(CFG)); } catch (e) {} };
/* ---------- 렌더러 · 품질 자동 조절 ---------- */
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' });
const PR_MAX = isTouch ? (Math.min(screen.width, screen.height) >= 700 ? 1.1 : 1.35) : 2;   // v48: 외부 링크(인앱 브라우저) 끊김 줄이려고 패드·폰 해상도 상한을 낮췄어요 (느리면 자동으로 더 낮춰요)
let pr = Math.min(devicePixelRatio, CFG.q === 'high' ? 2 : CFG.q === 'low' ? .85 : PR_MAX); let qStage = 0, shDiv = 2;   /* v52 자동 그래픽: 해상도부터 깎지 않아요(흐려짐 방지) — 후처리·그림자 빈도부터 줄이고 해상도는 1.0 아래로 안 내려요 */
renderer.setPixelRatio(pr);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xbcd3ea, 220, 1600);   // 🌆 멀리까지 보이는 대도시
const camera = new THREE.PerspectiveCamera(70, 1, 0.12, 2600); let fovBase = 70, camK = 1;   /* 작은 화면(폰 세로·가로)에서는 시야를 넓히고 카메라를 조금 멀리 둬요 */

function canvasTex(size, fn) { const c = document.createElement('canvas'); c.width = c.height = size; fn(c.getContext('2d'), size); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x6a6f78, 1.15); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.castShadow = true; const SM = isTouch ? 1024 : 2048; sun.shadow.mapSize.set(SM, SM);
Object.assign(sun.shadow.camera, { left: -78, right: 78, top: 78, bottom: -78, near: 10, far: 420 });
scene.add(sun, sun.target);
/* 🎬 실사풍: 켜면 real.js가 재질·모델·연기·빛을 바꿔요. 끄면 null → 예전 만화풍 그대로 */
const REAL = CFG.real ? makeReal({ THREE, scene, renderer, camera, isTouch }) : null;

/* ---------- 먼 산맥: 3겹 능선 + 대기 원근 (전경=맵 가장자리 산 · 중경 380m · 원경 540m · 최원경 720m) ----------
   원뿔 대신 노이즈로 만든 들쭉날쭉한 능선 띠. 멀수록 하늘색으로 흐려지고(대기 원근), 밑동은 지평선 안개에 녹아요. 새 파일 0 */
const VISTA = new THREE.Group(); scene.add(VISTA);
function buildVista(hazeCol) {
  while (VISTA.children.length) { const c = VISTA.children.pop(); c.geometry.dispose(); }
  const haze = new THREE.Color(hazeCol), sunDir = new THREE.Vector2(.6, -.8).normalize();
  const LAY = [ { R: 380, h0: 50, hA: 95, col: 0x5d6f86, hz: .3, snow: 2, f: 1.0, seed: 1.3 }, { R: 540, h0: 90, hA: 170, col: 0x7d90a8, hz: .6, snow: .62, f: .8, seed: 4.1 }, { R: 720, h0: 150, hA: 230, col: 0x9fb2c8, hz: .82, snow: .55, f: .6, seed: 7.7 } ];
  for (const L of LAY) { const N = isTouch ? 180 : 260, pos = [], col = [], idx = [], c = new THREE.Color(), top = new THREE.Color(L.col), snowC = new THREE.Color(0xf2f6fb);
    const prof = (a) => { let h = 0; for (let o = 0; o < 5; o++) { const fq = (3 + o * 4.3) * L.f, ph = L.seed * (o + 1); h += (1 - Math.abs(Math.sin(a * fq + ph))) ** 1.6 / (o + 1) * (o < 2 ? 1.2 : .7); } return L.h0 + h * L.hA * .55; };   // 뾰족한 봉우리 노이즈
    for (let i = 0; i <= N; i++) { const a = i / N * 6.283, x = Math.cos(a) * L.R, z = Math.sin(a) * L.R, h = prof(a), slope = (prof(a + .03) - prof(a - .03)) / (.06 * L.R);
      const lit = clamp(.92 + Math.tanh(slope * 2.5) * .12 * (Math.cos(a) * sunDir.x + Math.sin(a) * sunDir.y >= 0 ? 1 : -1), .8, 1.04);   // 해 쪽 비탈은 살짝 밝게 (줄무늬 안 생기게 부드럽게)
      for (const [y, k] of [[-40, 0], [h * .55, .55], [h, 1]]) { pos.push(x, y - 20, z);
        c.copy(top).multiplyScalar(k ? lit : 1); if (k === 1) c.lerp(snowC, clamp((h - (L.h0 + L.hA * L.snow * .55)) / (L.hA * .18), 0, .8));   // 높은 봉우리일수록 서서히 눈
        c.lerp(haze, L.hz + (1 - k) * (1 - L.hz) * .85); col.push(c.r, c.g, c.b); } }   // 대기 원근 + 밑동은 안개에 녹음
    for (let i = 0; i < N; i++) for (let r = 0; r < 2; r++) { const a = i * 3 + r, b = a + 3; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); ge.setIndex(idx);
    const m = new THREE.Mesh(ge, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })); m.renderOrder = -1 + L.R / 1000; VISTA.add(m); }
  VISTA.scale.set(2.5, 1.55, 2.5);   /* 산맥은 대도시 뒤 배경으로 멀리 */
  if (REAL) VISTA.children.forEach((m) => m.material.vertexColors && REAL.k(m.material, 'vista'));
}
buildVista(0xbcd3ea);
/* ---------- 오픈월드 땅 (높이맵: 도시·언덕·숲·호수·강·산맥) ---------- */
const SEA_FLOOR = -13, ISLES = [[0.35, 232, 32, 30], [1.3, 255, 26, 22], [2.25, 226, 36, 34], [3.3, 262, 28, 24], [4.3, 238, 34, 40], [5.35, 250, 24, 22]].map(([a, r, rad, h], i) => ({ x: Math.cos(a) * r, z: Math.sin(a) * r, r: rad, h, s: i * 1.7 }));
const SPACE = { on: false, dead: false, eat: false, aimEarth: () => false };
const KW = { on: false, gate: null, prevFp: null, akMat: null };
const CAVE = { on: false, T: 6.5, N: 19, hurtT: 0, grid: null, g: null, stash: null, hides: [], ants: [], nests: [], gate: null, start: null, light: null, spot: null, hole: null, done: false, noise: 0, hush: false, stepT: 0, antSndT: 0, antCryT: 4 };
const GN = isTouch ? 120 : 160, GSTEP = 300 / GN, WATER = -1.2; let ground, baseH, baseC;
function buildApron() {   // ⛰️ 섬 가장자리 경사: 맵 밖 150→210m를 진짜 지형으로 이어서 절벽 상자처럼 안 보이게
  const N = isTouch ? 70 : 96, S = 420, ge = new THREE.PlaneGeometry(S, S, N, N).rotateX(-Math.PI / 2), pa = ge.attributes.position.array, cols = [], c = new THREE.Color();
  for (let i = 0; i < pa.length; i += 3) { const x = pa[i], z = pa[i + 2], inside = Math.abs(x) < 149 && Math.abs(z) < 149, h = inside ? -30 : heightAt(x, z); pa[i + 1] = h;
    c.setHex(h < WATER - 2 ? 0x2f5a6a : h < WATER + .7 ? 0xc9b98f : h < 12 ? 0x7a7466 : h < 28 ? 0x8b857b : 0xe6ecf2); c.offsetHSL(0, 0, Math.sin(x * .5) * Math.cos(z * .45) * .03); cols.push(c.r, c.g, c.b); }
  ge.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); ge.computeVertexNormals(); const m = new THREE.Mesh(ge, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, flatShading: true })); if (REAL) REAL.k(m.material, 'ground'); m.receiveShadow = true; scene.add(m);
}
function buildIsles() {   // 🏝️ 바다 위 바위산 섬: 모래 → 바위 → 풀 → 눈 (절차 색, 새 파일 0)
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, flatShading: true }), c = new THREE.Color(); if (REAL) REAL.k(mat, 'ground');
  for (const I of ISLES) { const S = I.r * 3.4, N = isTouch ? 28 : 40, ge = new THREE.PlaneGeometry(S, S, N, N).rotateX(-Math.PI / 2), pa = ge.attributes.position.array, cols = [];
    for (let i = 0; i < pa.length; i += 3) { const x = pa[i] + I.x, z = pa[i + 2] + I.z, h = seaH(x, z); pa[i + 1] = h; const k = (h - WATER) / (I.h - WATER);
      c.setHex(h < WATER + .6 ? 0xc9b98f : k < .35 ? 0x6f7f5a : k < .8 ? 0x66774e : 0x7b766d); if (h < WATER - 2) c.setHex(0x2f5a6a); c.offsetHSL(0, 0, (Math.sin(x * .7) * Math.cos(z * .6)) * .03); cols.push(c.r, c.g, c.b); }
    ge.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); ge.computeVertexNormals(); const m = new THREE.Mesh(ge, mat); m.position.set(I.x, 0, I.z); m.receiveShadow = true; scene.add(m); }
}
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, z) { const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return (hash(ix, iz) * (1 - u) + hash(ix + 1, iz) * u) * (1 - v) + (hash(ix, iz + 1) * (1 - u) + hash(ix + 1, iz + 1) * u) * v; }
const fbm = (x, z) => vnoise(x, z) * .5 + vnoise(x * 2.1, z * 2.1) * .25 + vnoise(x * 4.3, z * 4.3) * .125 + vnoise(x * 8.7, z * 8.7) * .0625;
const STAGE = { on:true, world:1, caves:0, phase:'legion', letters:0, drone:null, t:0, purs:[], pursT:0, stealth:0, stealthCd:0, mapT:0, mapBig:0 };   // 🌅모든 모드 통합: 기본(아침 군단→스테이지 보스)→🌙밤 여우불→🕳동굴탐험(마법군단 추격→큰 던전 개미왕)→🌀마법문 클리어→다음 스테이지 아침
const stageBossKind = (w = STAGE.world) => w % 2 === 0 ? 'mech' : 'golem';   // 1스테이지 태양거신, 2스테이지 기계왕, 이후 번갈아
const stageBossName = (w = STAGE.world) => stageBossKind(w) === 'mech' ? '🤖 기계왕' : '☀️ 태양거신';
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const LAKE = { x: -78, z: 62, r: 30 };
const riverZ = (x) => 42 + 10 * sstep(-34, -78, x) + 2.5 * Math.sin(x * .06);   // 강은 도시 한복판 큰길 하나를 따라 흘러요
const mtnK = (x, z) => sstep(.42, .8, -z / (Math.hypot(x, z) || 1));   // 산은 북쪽(보스 쪽)에만, 나머지는 물가까지 도시
function worldH(x, z) {
  const r = Math.hypot(x, z), mk = mtnK(x, z);
  let h = (fbm(x * .025, z * .025) - .4) * 10 * sstep(45, 80, r) * (.08 + .92 * mk);   // 북쪽 언덕
  h += sstep(88, 140, r) * mk * (fbm(x * .03 + 7, z * .03 - 3) * 58 + 6);           // 가장자리 산맥
  const dl = Math.hypot(x - LAKE.x, z - LAKE.z), kl = sstep(LAKE.r * .6, LAKE.r * 1.3, dl); h = h * kl - 6.5 * (1 - kl);   // 호수
  if (x > LAKE.x) { const k = sstep(3.5, 10, Math.abs(z - riverZ(x))); h = h * k - 4 * (1 - k); }                      // 강
  return h;
}
/* 🏙️ 도시 구획: 28m 블록 · 큰길 x,z = ±14 ±42 ±70 ±98 · 블록 성격은 자리로 정해져서 누구에게나 같은 도시 */
const AVE = (v) => Math.abs(((v / 28) % 1 + 1) % 1 - .5) * 28;   // 가장 가까운 큰길 가운데까지 거리
const cityZone = (x, z) => Math.abs(x) < 131 && Math.abs(z) < 131 && mtnK(x, z) * sstep(66, 90, Math.hypot(x, z)) < .12 && Math.hypot(x - LAKE.x, z - LAKE.z) > LAKE.r * 1.28 && !(x > LAKE.x && Math.abs(z - riverZ(x)) < 10);
const blockKind = (cx, cz) => { if (!cx && !cz) return 'plaza'; const q = hash(cx * .37 + 3.1, cz * .53 - 1.7), d = Math.hypot(cx, cz), north = cz < -20 && Math.abs(cx) < 48; if (q < .11) return 'park'; if (!north && d < 100 && q > .62) return 'tower'; if (q > .42) return 'twin'; return 'quad'; };
const COLS = { sand: new THREE.Color(0xd9c89b), grass: new THREE.Color(0x7fb352), grass2: new THREE.Color(0x4c8638), rock: new THREE.Color(0x8b8a86), snow: new THREE.Color(0xf4f6fa), pave: new THREE.Color(0xc4c8ce) };
function worldCol(x, z, h, out) {
  const r = Math.hypot(x, z), n = fbm(x * .08, z * .08);
  if (h < WATER + .8) out.copy(COLS.sand);
  else if (cityZone(x, z) && h < 2.5) { if (blockKind(Math.round(x / 28) * 28, Math.round(z / 28) * 28) === 'park' && AVE(x) > 5 && AVE(z) > 5) out.copy(COLS.grass).lerp(COLS.grass2, n); else out.copy(COLS.pave).multiplyScalar(.92 + n * .15); }
  else if (h > 30) out.copy(COLS.snow);
  else if (h > 13) out.copy(COLS.rock).lerp(COLS.grass2, clamp((22 - h) / 18, 0, .6));
  else out.copy(COLS.grass).lerp(COLS.grass2, n);
  return out;
}
{
  const t = canvasTex(128, (g) => { g.fillStyle = '#ececec'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * .06})`; g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); } g.strokeStyle = 'rgba(0,0,0,.05)'; g.strokeRect(0, 0, 128, 128); });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(80, 80); t.anisotropy = 4;
  const gg = new THREE.PlaneGeometry(300, 300, GN, GN); gg.rotateX(-Math.PI / 2);
  const p = gg.attributes.position.array, n = p.length / 3, cols = new Float32Array(n * 3), c = new THREE.Color();
  for (let k = 0; k < n; k++) { const x = p[k * 3], z = p[k * 3 + 2], h = worldH(x, z); p[k * 3 + 1] = h; worldCol(x, z, h, c); cols[k * 3] = c.r; cols[k * 3 + 1] = c.g; cols[k * 3 + 2] = c.b; }
  gg.setAttribute('color', new THREE.BufferAttribute(cols, 3)); gg.computeVertexNormals();
  baseH = Float32Array.from(p); baseC = Float32Array.from(cols);
  ground = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ map: t, roughness: .95, vertexColors: true }));
  ground.receiveShadow = true; scene.add(ground);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200), new THREE.MeshStandardMaterial({ color: 0x2f86c6, roughness: .12, metalness: .25, transparent: true, opacity: .82 }));
  water.rotation.x = -Math.PI / 2; water.position.y = WATER; scene.add(water);
  const seabed = new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1d4f6e })); seabed.position.y = -14; scene.add(seabed); water.material.side = THREE.DoubleSide; if (REAL) { REAL.k(ground.material, 'ground'); REAL.k(water.material, 'water'); }   /* 물속에서 올려다봐도 수면이 보여요 */
  buildIsles(); buildApron();   /* 바다 밑이 비어 보이지 않게 */
  { const W = GN + 1, pa = gg.attributes.position.array, edge = [];   /* 맵 가장자리 절벽 벽: 산 뒤로 가도 땅 아래가 뚫려 보이지 않게 */
    for (let i = 0; i < W; i++) edge.push(i); for (let j = 1; j < W; j++) edge.push(j * W + W - 1); for (let i = W - 2; i >= 0; i--) edge.push((W - 1) * W + i); for (let j = W - 2; j >= 0; j--) edge.push(j * W);
    const pos = [], idx = []; edge.forEach((v, k) => { pos.push(pa[v * 3], pa[v * 3 + 1], pa[v * 3 + 2], pa[v * 3], -16, pa[v * 3 + 2]); if (k) { const a = (k - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setIndex(idx); sg.computeVertexNormals();
    scene.add(new THREE.Mesh(sg, REAL ? Object.assign(REAL.std('concrete', 0xb4aea2), { side: THREE.DoubleSide }) : new THREE.MeshBasicMaterial({ color: 0x8f8a7e, side: THREE.DoubleSide }))); }
}
/* ---------- 하늘: 실사풍 하늘(해·대기 그라데이션·구름) + 천천히 흐르는 구름층 ---------- */
const SUN_DIR = new THREE.Vector3(40, 80, 25).normalize();
{
  const W = isTouch ? 768 : 1024, H = W / 2, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), img = g.createImageData(W, H), d = img.data;
  const ZEN = [38, 98, 196], HOR = [206, 225, 242], LOW = [190, 206, 222];
  for (let y = 0; y < H; y++) {
    const el = (.5 - y / H) * Math.PI, ce = Math.cos(el), se = Math.sin(el), tz = Math.pow(clamp(el / 1.5708, 0, 1), .42);
    for (let x = 0; x < W; x++) {
      const ph = x / W * 6.2832, dx = -Math.cos(ph) * ce, dz = Math.sin(ph) * ce, i = (y * W + x) * 4;
      let r, gg, b;
      if (el >= 0) { r = HOR[0] + (ZEN[0] - HOR[0]) * tz; gg = HOR[1] + (ZEN[1] - HOR[1]) * tz; b = HOR[2] + (ZEN[2] - HOR[2]) * tz; }
      else { const k = Math.min(1, -el * 4); r = HOR[0] + (LOW[0] - HOR[0]) * k; gg = HOR[1] + (LOW[1] - HOR[1]) * k; b = HOR[2] + (LOW[2] - HOR[2]) * k; }
      const cs = Math.max(0, dx * SUN_DIR.x + se * SUN_DIR.y + dz * SUN_DIR.z);
      const glow = Math.pow(cs, 8) * 55 + Math.pow(cs, 180) * 160 + (cs > .9993 ? 400 : 0); r += glow; gg += glow * .92; b += glow * .7;
      if (el > .015) {   // 하늘에 펼쳐진 구름(평면 투영 + 노이즈)
        const k = 1 / (se + .07), cx = dx * k * .9, cz = dz * k * .9, n = fbm(cx * 1.3 + 11, cz * 1.3 - 5);
        const dens = sstep(.47, .7, n) * sstep(.015, .22, el);
        if (dens > 0) { const sh = sstep(.55, .85, n), lit = 1 + Math.pow(cs, 4) * .25, cr = (242 - sh * 70) * lit, cg = (245 - sh * 66) * lit, cb = (250 - sh * 55) * lit;
          r += (cr - r) * dens; gg += (cg - gg) * dens; b += (cb - b) * dens; }
      }
      d[i] = Math.min(255, r); d[i + 1] = Math.min(255, gg); d[i + 2] = Math.min(255, b); d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  { const sky = new THREE.Mesh(new THREE.SphereGeometry(560, 32, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, depthWrite: false })); sky.renderOrder = -2; window.__skyMesh = sky; sky.onBeforeRender = () => sky.position.copy(camera.position); scene.add(sky); }   /* 하늘은 늘 카메라 중심, 맨 먼저 그려서 먼 산맥이 가려지지 않게 */
  scene.fog.color.setRGB(HOR[0] / 255, HOR[1] / 255, HOR[2] / 255, THREE.SRGBColorSpace); buildVista(scene.fog.color.getHex());   /* 산맥 안개색을 실제 지평선 색에 맞춰요 */
}
const cloudLayer = (() => {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), img = g.createImageData(S, S), d = img.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const n = fbm(x / S * 6, y / S * 6), a = sstep(.5, .75, n), i = (y * S + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255 - sstep(.62, .9, n) * 60; d[i + 3] = a * 210; }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.repeat.set(3, 3); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1100, 1100), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false, opacity: .75 }));
  m.rotation.x = Math.PI / 2; m.position.y = 230; scene.add(m); window.__cloudMesh = m; return t;
})();

let normalsDirty = false, nRect = null;   /* v54: 스킬로 땅이 파일 때 전체(28k 삼각형) 법선을 다시 계산하지 않고 파인 부분만 고쳐요 */
function groundRange(attr, j0, j1, i0, i1) { if (!attr.addUpdateRange) return; const W = GN + 1; for (let j = j0; j <= j1; j++) attr.addUpdateRange((j * W + i0) * 3, (i1 - i0 + 1) * 3); }
function groundFull() { const g = ground.geometry; for (const k of ['position', 'color', 'normal']) g.attributes[k].clearUpdateRanges && g.attributes[k].clearUpdateRanges(); normalsDirty = 2; nRect = null; }
function fixNormals() { if (!normalsDirty) return; const g = ground.geometry, pa = g.attributes.position.array, na = g.attributes.normal.array, W = GN + 1;
  if (normalsDirty === 2 || !nRect) { g.computeVertexNormals(); g.attributes.normal.needsUpdate = true; }
  else { const [i0, i1, j0, j1] = nRect; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = (j * W + i) * 3, il = Math.max(i - 1, 0), ir = Math.min(i + 1, GN), ju = Math.max(j - 1, 0), jd = Math.min(j + 1, GN);
      const dx = (pa[(j * W + ir) * 3 + 1] - pa[(j * W + il) * 3 + 1]) / ((ir - il) * GSTEP), dz = (pa[(jd * W + i) * 3 + 1] - pa[(ju * W + i) * 3 + 1]) / ((jd - ju) * GSTEP), inv = 1 / Math.hypot(dx, 1, dz);
      na[k] = -dx * inv; na[k + 1] = inv; na[k + 2] = -dz * inv; }
    groundRange(g.attributes.normal, j0, j1, i0, i1); g.attributes.normal.needsUpdate = true; }
  normalsDirty = false; nRect = null; }
function heightAt(x, z) {
  if (CAVE.on) return caveH(x, z);
  const ox = Math.max(0, Math.abs(x) - 150), oz = Math.max(0, Math.abs(z) - 150);
  if (ox > 0 || oz > 0) { const k = Math.min(1, Math.max(ox, oz) / 24); return heightIn(clamp(x, -150, 150), clamp(z, -150, 150)) * (1 - k) + seaH(x, z) * k; }
  return heightIn(x, z);
}
/* 🌊 섬 밖 바다: 바닥은 -13 (잠수 가능), 바위산 섬 6개는 진짜 지형이라 보스 시야를 가려요 */
function seaH(x, z) { let h = SEA_FLOOR + Math.sin(x * .045) * Math.cos(z * .052) * 1.6;
  for (const I of ISLES) { const dx = x - I.x, dz = z - I.z, d2 = (dx * dx + dz * dz) / (I.r * I.r); if (d2 < 2.6) { const ridge = 1 + .18 * Math.sin(Math.atan2(dz, dx) * 5 + I.s) + .1 * Math.sin(x * .21 + I.s) * Math.cos(z * .19); h = Math.max(h, SEA_FLOOR + (I.h - SEA_FLOOR) * Math.exp(-d2 * 2.1) * ridge); } }
  return h; }
const OUTER_Y = SEA_FLOOR;
function heightIn(x, z) {
  const fi = clamp((x + 150) / GSTEP, 0, GN - 1e-4), fj = clamp((z + 150) / GSTEP, 0, GN - 1e-4);
  const i = fi | 0, j = fj | 0, u = fi - i, v = fj - j, p = ground.geometry.attributes.position.array, W = GN + 1;
  const h = (a, b) => p[(b * W + a) * 3 + 1];
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
}
const GROUND_COL = new THREE.Color(0x8a7a62), STONE_COL = new THREE.Color(0x4c5566), APT_COL = new THREE.Color(0xe6dcc8), TREE_COL = new THREE.Color(0x2f6b34), DARK_COL = new THREE.Color(0x15101c), RUIN_COL = new THREE.Color(0xbfb6a2);
/* 크레이터: 파고(depth) · 가장자리를 올리고 · 색을 그을려요(burn<1이면 더 까맣게). depth 0이면 그을림만 */
const glows = []; let glowT = 0;
function impactGlow(at, R, col = 0xffa860) {   // 💥 착탄: 하얀 코어 섬광 → 땅에 남는 따뜻한 잔광 (1.5초에 걸쳐 식어요)
  if (performance.now() - glowT < 80 || glows.length > 10) return; glowT = performance.now(); const gy = heightAt(at.x, at.z) + .25;
  const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); core.position.set(at.x, gy + R * .3, at.z); core.scale.setScalar(R * 2.2); scene.add(core);
  const ring = new THREE.Mesh(new THREE.CircleGeometry(R * 1.05, 28), new THREE.MeshBasicMaterial({ map: softTex, color: col, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(at.x, gy, at.z); scene.add(ring); if (REAL) { REAL.k(ring.material, 'ember'); ring.material.opacity = 1; REAL.light(core.position, col, 260 + R * 90, 30 + R * 5, .55); }
  glows.push({ core, ring, t: 0 }); }
function updateGlows(dt) { for (let i = glows.length - 1; i >= 0; i--) { const G = glows[i]; G.t += dt; G.core.material.opacity = Math.max(0, 1 - G.t * 7); G.core.scale.multiplyScalar(1 + dt * 3); G.ring.material.opacity = (REAL ? 1 : .8) * Math.max(0, 1 - G.t / (REAL ? 4.5 : 1.5)) * (1 + Math.sin(G.t * 18) * .06);
  if (G.t > (REAL ? 4.5 : 1.5)) { scene.remove(G.core, G.ring); G.ring.geometry.dispose(); G.core.material.dispose(); G.ring.material.dispose(); glows.splice(i, 1); } } }
function fallBoost() {   // ☄️ 높은 하늘에서 떨어지며 쓰면 중력 가속도만큼 더 깊게 파고 더 아프게 (2.5초 동안)
  const alt = hero.userData.alt ?? 0, vy = -P.vel.y; if (alt < 12 || vy < 8 || P.pos.y < WATER) return;
  const k = 1 + Math.min(1.5, vy / 40 + alt / 160); if (time - (P.fallT ?? -9) < .4 && k <= P.fallK) return; P.fallK = k; P.fallT = time; P.vel.y = Math.min(P.vel.y, -30);
  burst(_t1.copy(P.pos).add(_v.set(0, 1, 0)), 30, 14, 0xffd08a, .5); say(`☄️ 낙하 가속 ×${k.toFixed(1)} — 더 깊게, 더 세게!`, '#ffd08a'); }
const fallK = () => (time - (P.fallT ?? -9) < 2.5 ? P.fallK : 1);
const _cr = new THREE.Vector3();
function crater(at, radius, depth, debris = true, swirl = 0, burn = 1) { if (SPACE.on || locked()) return;
  if (!quiet && !applying && (depth || burn) && radius > .8) worldEv('k', n1(at.x), n1(at.z), n1(radius), n1(depth), debris ? 1 : 0, swirl ? 1 : 0, n2(burn));
  { const k = fallK(); if (k > 1 && debris) { radius *= 1 + (k - 1) * .45; depth *= k; } }
  if (depth) disCrater(at, radius, burn);
  if (TINY.on && debris) { radius *= .45; depth *= .4; caveHit(at, radius, depth > .6 ? 2 : 1); } else if (CAVE.on && debris) caveHit(at, Math.min(radius, 6), depth > .6 ? 2 : 1);   // 🕳 동굴 적도 공격으로 죽일 수 있어요
  if (debris) for (let i = rubble.length - 1; i >= 0; i--) if (Math.hypot(rubble[i].g.position.x - at.x, rubble[i].g.position.z - at.z) < radius * .7 + rubble[i].r * .5) rubbleKill(i);   // 잔해도 날아가요
  if (debris && depth > .5 && burn) impactGlow(at, Math.min(30, radius), burn > 1 ? 0xff7a30 : 0xffb070);
  const pos = ground.geometry.attributes.position, col = ground.geometry.attributes.color, p = pos.array, ca = col.array, W = GN + 1;
  const i0 = Math.max(0, Math.floor((at.x - radius * 1.4 + 150) / GSTEP)), i1 = Math.min(GN, Math.ceil((at.x + radius * 1.4 + 150) / GSTEP));
  const j0 = Math.max(0, Math.floor((at.z - radius * 1.4 + 150) / GSTEP)), j1 = Math.min(GN, Math.ceil((at.z + radius * 1.4 + 150) / GSTEP));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const k = j * W + i, x = p[k * 3], z = p[k * 3 + 2], d = Math.hypot(x - at.x, z - at.z) / radius;
    if (d < 1) { if (depth) p[k * 3 + 1] = Math.max(baseH[k * 3 + 1] < WATER ? -9 : Math.min(p[k * 3 + 1], WATER + .3), p[k * 3 + 1] - depth * (1 - d * d) * rnd(.85, 1.15));   /* 💧 원래 마른 땅은 아무리 큰 공격이라도 물 높이 아래로 꺼지지 않아요 (강·바다 바닥만 더 파여요) */
      let m = burn < 1 ? burn + (1 - burn) * d * d * rnd(.7, 1.2) : .62 + .38 * d; if (swirl) m *= .85 + .15 * Math.sin(Math.atan2(z - at.z, x - at.x) * 3 + d * 9);
      ca[k * 3] = Math.max(.04, ca[k * 3] * m); ca[k * 3 + 1] = Math.max(.035, ca[k * 3 + 1] * m * .97); ca[k * 3 + 2] = Math.max(.03, ca[k * 3 + 2] * m * .93); }
    else if (d < 1.4 && depth) { p[k * 3 + 1] += depth * .22 * (1 - (d - 1) / .4) * rnd(.6, 1.4); if (depth < 0 && baseH[k * 3 + 1] >= WATER) p[k * 3 + 1] = Math.max(p[k * 3 + 1], WATER + .3); }
  }
  groundRange(pos, j0, j1, i0, i1); groundRange(col, j0, j1, i0, i1); pos.needsUpdate = col.needsUpdate = true;
  { const r = [Math.max(i0 - 1, 0), Math.min(i1 + 1, GN), Math.max(j0 - 1, 0), Math.min(j1 + 1, GN)]; nRect = nRect ? [Math.min(nRect[0], r[0]), Math.max(nRect[1], r[1]), Math.min(nRect[2], r[2]), Math.max(nRect[3], r[3])] : r; if (normalsDirty !== 2) normalsDirty = 1; }
  if (depth && !CAVE.on && !TINY.on) { CITY.hitLamps(at, radius * .95); CITY.hitCars(_cr.set(at.x, heightAt(at.x, at.z), at.z), radius * 1.15, (p, c) => { for (let i = 0; i < 6; i++) addChunk(p, _v2.set(rnd(-9, 9), rnd(8, 20), rnd(-9, 9)), rnd(.4, 1.1), _cT.setHex(i % 2 ? c : 0x1a1c20)); burst(p, 34, 14, 0xffa040, .7); puff(p, 5, 0xff7a20, .6, true); puff(p, 6, 0x2a2826, 2.2); if (REAL) REAL.light(p, 0xff9a4a, 900, 45, .5); sfx.boom(.45); DIS.fireAt(p.x, p.y - .8, p.z, 1.7); DIS.evac(p.x, p.z, 2.4, 2, at, .5); }); }   // 🚗 휘말린 차·가로등
  if (depth) killTrees(at, radius * 1.1);
  if (debris && depth) {
    const n = Math.min(isTouch ? 36 : 50, Math.round(radius * radius * depth * .25) + 6);
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = Math.random() * radius, x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r;
      addChunk(_t1.set(x, heightAt(x, z) + .3, z), _t2.set(Math.cos(a) * rnd(4, 12), rnd(8, 22) * Math.min(1.6, depth / 2.5), Math.sin(a) * rnd(4, 12)), rnd(.3, Math.min(1.5, radius * .08)), GROUND_COL); }
    for (let i = 0; i < Math.min(8, radius * .6); i++) puff(_t1.set(at.x + rnd(-1, 1) * radius * .7, heightAt(at.x, at.z) + rnd(1, 3), at.z + rnd(-1, 1) * radius * .7), radius * .55 + 3, 0xa7a49c, 2.4);
  }
  if (depth) for (const c of chunks) if (Math.hypot(c.p.x - at.x, c.p.z - at.z) < radius * 1.4) c.rest = 0;
  if (debris && KW.on) armyHit(at, radius * 1.15, 2);
  if (debris && depth && P.pos.y - heightAt(P.pos.x, P.pos.z) > 35 && performance.now() - skyQuakeT > 260) skyQuake(at.clone(), radius, depth);
}
let skyQuakeT = 0;
function skyQuake(at, R, depth) {   // 🌋 하늘에서 내리꽂은 공격: 땅이 물결치듯 솟고, 바위가 둥글게 터져 오르고, 갈라진 틈이 빛나고, 가장자리가 차례로 무너져요
  skyQuakeT = performance.now(); const gy = heightAt(at.x, at.z), RR = Math.min(34, R * 1.6 + 4), alt = clamp((P.pos.y - gy) / 120, .3, 1);
  shake = Math.max(shake, .9 + alt); impact(2 + alt * 2); fovPunch = Math.max(fovPunch, 6 * alt); sfx.boom(1.2 + alt);
  shockRing(_t1.set(at.x, gy + .6, at.z), RR * 3.2, 0xe8d8b8); shockRing(_t1.set(at.x, gy + .4, at.z), RR * 1.8, 0xffa040);
  crackle(_t1.set(at.x, gy + .5, at.z), RR * 1.3, isTouch ? 5 : 8, 0xffa040);   /* 빛나는 균열 */
  const n = isTouch ? 18 : 28; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + rnd(-.15, .15), r = RR * rnd(.55, 1.05), x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r;   /* 바위 고리가 하늘로 */
    addChunk(_t1.set(x, heightAt(x, z) + .5, z), _t2.set(Math.cos(a) * rnd(8, 18), rnd(22, 42) * (.7 + alt * .5), Math.sin(a) * rnd(8, 18)), rnd(.8, 2.4), GROUND_COL); }
  for (let i = 0; i < (isTouch ? 6 : 10); i++) { const a = rnd(0, 6.283), r = RR * rnd(.9, 1.4); puff(_t1.set(at.x + Math.cos(a) * r, gy + rnd(2, 6), at.z + Math.sin(a) * r), RR * .5 + 5, 0xb8ae9c, 3); }   /* 흙먼지 벽 */
  let k = 0; const wave = () => { k++; const rr = RR * (.5 + k * .35); for (let i = 0; i < 3; i++) { const a = rnd(0, 6.283), x = at.x + Math.cos(a) * rr, z = at.z + Math.sin(a) * rr; if (Math.abs(x) < 148 && Math.abs(z) < 148) crater(_t1.set(x, 0, z), rnd(4, 7) + k, depth * .45, false); }
    for (const b of [...buildings]) { const d = Math.hypot(b.position.x - at.x, b.position.z - at.z); if (d < rr + 6 && d > rr - 10 && Math.random() < .5) shatter(b, b.position.clone(), 24); }
    shake = Math.max(shake, .5); if (k < 3) setTimeout(wave, 170); };   /* 가장자리가 차례로 무너지며 퍼져요 */
  if (Math.abs(at.x) < 148 && Math.abs(at.z) < 148) { crater(at, RR, depth * .55, false); setTimeout(wave, 140); }
}
const scorch = (at, R) => crater(at, R, 0, false, 0, .12);

/* ---------- 공용 텍스처 ---------- */
const softTex = canvasTex(64, (g, s) => { const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); r.addColorStop(0, '#fff'); r.addColorStop(.45, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s); });
const smokeTex = canvasTex(128, (g, s) => { for (let i = 0; i < 14; i++) { const x = s / 2 + rnd(-.2, .2) * s, y = s / 2 + rnd(-.2, .2) * s, r = s * rnd(.15, .35);
  const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, 'rgba(255,255,255,.55)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } });
const magicTex = canvasTex(512, (g, s) => {
  const c = s / 2; g.strokeStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 6;
  const ring = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(c, c, r, 0, 7); g.stroke(); };
  ring(s * .47, 4); ring(s * .42, 2); ring(s * .30, 3); ring(s * .12, 2);
  g.font = `${s * .045}px serif`; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const runes = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
  for (let i = 0; i < 32; i++) { const a = i / 32 * 6.283; g.save(); g.translate(c + Math.cos(a) * s * .445, c + Math.sin(a) * s * .445); g.rotate(a + 1.571); g.fillText(runes[i % runes.length], 0, 0); g.restore(); }
  g.lineWidth = 2; for (let k = 0; k < 2; k++) { g.beginPath(); for (let i = 0; i <= 3; i++) { const a = i / 3 * 6.283 + k * 1.047 - 1.571; i ? g.lineTo(c + Math.cos(a) * s * .3, c + Math.sin(a) * s * .3) : g.moveTo(c + Math.cos(a) * s * .3, c + Math.sin(a) * s * .3); } g.stroke(); }
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; g.beginPath(); g.moveTo(c + Math.cos(a) * s * .3, c + Math.sin(a) * s * .3); g.lineTo(c + Math.cos(a) * s * .42, c + Math.sin(a) * s * .42); g.stroke(); }
});
const spiralTex = canvasTex(256, (g, s) => { const c = s / 2; for (let i = 0; i < 900; i++) { const t = i / 900, a = t * 25, r = s * (.12 + t * .36);
  g.fillStyle = `hsla(${25 + t * 20},100%,${70 - t * 30}%,${(1 - t) * .5})`; g.beginPath(); g.arc(c + Math.cos(a) * r, c + Math.sin(a) * r, 3 + t * 5, 0, 7); g.fill(); } });
const eyeTex = canvasTex(128, (g, s) => { const c = s / 2; const rg = g.createRadialGradient(c, c, 0, c, c, c);
  rg.addColorStop(0, 'rgba(255,220,120,1)'); rg.addColorStop(.55, 'rgba(255,140,40,.9)'); rg.addColorStop(.7, 'rgba(255,90,20,.4)'); rg.addColorStop(1, 'rgba(255,60,0,0)');
  g.fillStyle = rg; g.fillRect(0, 0, s, s); g.strokeStyle = '#fff3c0'; g.lineWidth = 4; g.beginPath(); g.arc(c, c, s * .36, 0, 7); g.stroke();
  g.fillStyle = '#3a1200'; g.beginPath(); g.arc(c - s * .09, c - s * .03, s * .05, 0, 7); g.arc(c + s * .09, c - s * .03, s * .05, 0, 7); g.fill(); g.beginPath(); g.arc(c, c + s * .07, s * .08, 0, Math.PI); g.fill(); });
const hexTex = canvasTex(256, (g, s) => { g.strokeStyle = '#bdf3ff'; g.fillStyle = 'rgba(120,220,255,.18)'; g.lineWidth = 3;
  const hex = (x, y, r) => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.fill(); g.stroke(); };
  const r = s * .12; for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) { const x = s / 2 + q * r * 1.55, y = s / 2 + p * r * 1.75 + (q & 1) * r * .87; if (Math.hypot(x - s / 2, y - s / 2) < s * .4) hex(x, y, r * .92); } });
const aptTex = canvasTex(128, (g, s) => { g.fillStyle = '#e8dfcc'; g.fillRect(0, 0, s, s); for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
  g.fillStyle = Math.random() < .3 ? '#ffd98a' : '#5a7189'; g.fillRect(8 + x * 30, 6 + y * 15, 20, 9); } g.fillStyle = '#c9bfa9'; for (let y = 0; y < 8; y++) g.fillRect(0, 17 + y * 15, s, 2); });

/* ---------- 도시 · 언덕 위 유적 ---------- */
/* 건물 외벽 무늬 (캔버스로 그림, 파일 0개): 아파트 · 오피스 유리 · 벽돌 · 유적 돌 · 옥상 */
const FAC = (() => {
  const mk = (fn) => { const t = canvasTex(256, fn); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  const wins = (g, cols, rows, ww, wh, frame, lit, dark) => { const cw = 256 / cols, rh = 256 / rows;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const px = x * cw + (cw - ww) / 2, py = y * rh + (rh - wh) / 2;
      g.fillStyle = frame; g.fillRect(px - 3, py - 3, ww + 6, wh + 6); g.fillStyle = Math.random() < .22 ? lit : dark; g.fillRect(px, py, ww, wh);
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(px, py, ww * .35, wh); } };
  const noise = (g, a) => { for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * a})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); } };
  return {
    apt: mk((g) => { g.fillStyle = '#e8dfcd'; g.fillRect(0, 0, 256, 256); noise(g, .05); wins(g, 4, 4, 34, 30, '#cbbfa8', '#ffd98a', '#3e5873'); g.fillStyle = '#d2c5ad'; for (let y = 0; y < 4; y++) g.fillRect(0, y * 64 + 56, 256, 7); }),
    office: mk((g) => { const gr = g.createLinearGradient(0, 0, 256, 256); gr.addColorStop(0, '#8fb4d4'); gr.addColorStop(1, '#3e5d7a'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
      g.fillStyle = 'rgba(255,255,255,.12)'; for (let i = 0; i < 6; i++) g.fillRect(Math.random() * 256, 0, 20, 256); g.strokeStyle = '#26384a'; g.lineWidth = 5;
      for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 256); g.moveTo(0, i * 64); g.lineTo(256, i * 64); g.stroke(); } }),
    brick: mk((g) => { g.fillStyle = '#6e4334'; g.fillRect(0, 0, 256, 256);
      for (let y = 0; y < 32; y++) for (let x = -1; x < 9; x++) { g.fillStyle = `hsl(${10 + Math.random() * 12},${32 + Math.random() * 18}%,${30 + Math.random() * 14}%)`; g.fillRect(x * 32 + (y % 2) * 16 + 1, y * 8 + 1, 30, 6); }
      wins(g, 3, 3, 30, 44, '#e8e2d6', '#ffd98a', '#2f3e4e'); }),
    stone: mk((g) => { g.fillStyle = '#b9b09c'; g.fillRect(0, 0, 256, 256);
      for (let y = 0; y < 8; y++) { let x = -Math.random() * 40; while (x < 256) { const w = 40 + Math.random() * 50; g.fillStyle = `hsl(42,${10 + Math.random() * 10}%,${62 + Math.random() * 14}%)`; g.fillRect(x + 2, y * 32 + 2, w - 4, 28); x += w; } }
      g.strokeStyle = 'rgba(60,50,40,.5)'; g.lineWidth = 2; for (let i = 0; i < 6; i++) { g.beginPath(); let x = Math.random() * 256, y = Math.random() * 256; g.moveTo(x, y); for (let k = 0; k < 5; k++) g.lineTo(x += rnd(-20, 20), y += rnd(5, 25)); g.stroke(); }
      g.fillStyle = 'rgba(70,110,50,.35)'; for (let i = 0; i < 40; i++) g.fillRect(Math.random() * 256, 200 + Math.random() * 56, 6, 4); }),
    roof: mk((g) => { g.fillStyle = '#8b9096'; g.fillRect(0, 0, 256, 256); noise(g, .1); g.fillStyle = '#6d7277'; g.fillRect(30, 40, 50, 40); g.fillRect(160, 150, 60, 30); g.strokeStyle = '#5a5f64'; g.lineWidth = 6; g.strokeRect(3, 3, 250, 250); }),
  };
})();
const MATS = {}; for (const k of ['apt', 'office', 'brick', 'stone']) { const side = new THREE.MeshStandardMaterial({ map: FAC[k], roughness: k === 'office' ? .35 : .85, metalness: k === 'office' ? .3 : 0 }), roof = new THREE.MeshStandardMaterial({ map: k === 'stone' ? FAC.stone : FAC.roof, roughness: .9 }); MATS[k] = side; }   // 재질 1개 = 건물당 드로우콜 1개(모바일)
if (REAL) REAL.facades(MATS);
const MAT_COL = { apt: new THREE.Color(0xe2d8c4), office: new THREE.Color(0x5a7895), brick: new THREE.Color(0x8a5040), stone: new THREE.Color(0xbfb6a2) };
const TILE = { apt: 8, office: 12, brick: 7, stone: 6 };
function boxGeo(w, h, d, tile) {   // 크기에 맞춰 무늬가 늘어나지 않게 UV를 실제 길이로
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; if (f === 2 || f === 3) uv.setXY(i, .13, .13); else uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile); }
  return g;
}
const bGeo = new THREE.BoxGeometry(1, 1, 1);
const buildings = [];
const CITY = makeCityKit({ THREE, scene, camera, REAL, isTouch, MATS, TILE, heightAt, WATER, softTex, rnd, riverZ, cityZone });
/* 🎲 같은 씨앗이면 누구에게나 같은 결과 (도시·나무·동굴을 친구와 똑같이) */
function withSeed(seed, fn) { const R = Math.random; let a = seed >>> 0; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; try { return fn(); } finally { Math.random = R; } }
let WORLD_SEED = 20261223, bldId = 0;
const RUINS = makeRuins({ THREE, REAL, isTouch, softTex, rnd, merge: CITY.merge, mat4: CITY.mat4 });
const ACT = makeAction({ THREE, scene, camera, REAL, isTouch, softTex, rnd });
function makeCity() { withSeed(WORLD_SEED, makeCity_); CITY.sync(); }
function makeCity_() {
  for (const b of buildings) scene.remove(b); buildings.length = 0; bldId = 0;
  const place = (w, h, d, x, z, type) => { const m = new THREE.Mesh(boxGeo(w, h, d, TILE[type]), MATS[type]); const col = MAT_COL[type]; m.position.set(x, heightAt(x, z) + h / 2 - .3, z); m.castShadow = m.receiveShadow = true; m.userData = { w, h, d, col, type, id: ++bldId }; scene.add(m); buildings.push(m); CITY.add(m); };
  const free = (x, z, w, d) => { for (const [a, b] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) { const px = x + a * w / 2, pz = z + b * d / 2; if (!cityZone(px, pz) || worldH(px, pz) < WATER + .7 || Math.abs(worldH(px, pz)) > 2.6) return false; } return true; };
  for (let bx = -112; bx <= 112; bx += 28) for (let bz = -112; bz <= 112; bz += 28) {   // 블록마다: 초고층 1채 · 쌍둥이 2채 · 골목 낀 4채 · 공원
    let k = blockKind(bx, bz); const d = Math.hypot(bx, bz), dt = 1 - sstep(30, 125, d), north = bz < -20 && Math.abs(bx) < 48; if (k === 'park' || k === 'plaza') continue;
    if (k === 'tower') { const w = rnd(12.5, 16), dd = rnd(12.5, 16), h = rnd(52, 74) + dt * rnd(16, 46); if (free(bx, bz, 16, 16)) { place(w, h, dd, bx, bz, Math.random() < .72 ? 'office' : 'apt'); continue; } k = 'quad'; }
    if (k === 'twin') { const ax = Math.random() < .5; let ok = 0; for (const s of [-1, 1]) { const x = bx + (ax ? s * 4.4 : 0), z = bz + (ax ? 0 : s * 4.4), w = ax ? rnd(6.6, 7.6) : rnd(13, 16.4), dd = ax ? rnd(13, 16.4) : rnd(6.6, 7.6), h = north ? rnd(12, 26) : rnd(18, 34) + dt * rnd(4, 22); if (!free(x, z, w, dd)) continue; ok++; place(w, h, dd, x, z, Math.random() < .5 ? 'office' : 'apt'); } if (ok) continue; }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = bx + sx * 4.4, z = bz + sz * 4.4; if (Math.random() < .1 || !free(x, z, 7.6, 7.6)) continue; const tall = Math.random() < .35, h = tall ? rnd(16, north ? 22 : 34) : rnd(6, 14); place(rnd(6, 7.6), h, rnd(6, 7.6), x, z, tall ? (Math.random() < .55 ? 'office' : 'apt') : (Math.random() < .55 ? 'brick' : 'apt')); }
  }
  let n = 0, tries = 0;   // 북쪽 산자락의 옛 돌 유적
  while (n < 16 && tries++ < 3000) { const x = rnd(-140, 140), z = rnd(-140, 0), h0 = worldH(x, z); if (Math.hypot(x, z) < 70 || cityZone(x, z) || h0 < WATER + 1 || h0 > 25) continue;
    if (Math.random() < .6) place(rnd(1.5, 2.6), rnd(7, 16), rnd(1.5, 2.6), x, z, 'stone'); else place(rnd(8, 16), rnd(3, 6), rnd(1.5, 2.5), x, z, 'stone'); n++; }
}
/* 숲: 인스턴스 나무 한 묶음(드로우콜 1개). 크레이터가 닿으면 뽑혀 날아가요 */
const TREEN = isTouch ? 220 : 380;
const treeMesh = new THREE.InstancedMesh(new THREE.ConeGeometry(1.6, 5.5, 6).translate(0, 3.4, 0), new THREE.MeshStandardMaterial({ color: 0x2f6b34, roughness: .9 }), TREEN);
if (REAL) REAL.trees(treeMesh); treeMesh.castShadow = true; treeMesh.frustumCulled = false; scene.add(treeMesh);
const trees = [];
function plantTrees() { withSeed(WORLD_SEED + 7, plantTrees_); }
function plantTrees_() {
  trees.length = 0; let tries = 0;
  while (trees.length < TREEN && tries++ < 8000) { const x = rnd(-145, 145), z = rnd(-145, 145), h = worldH(x, z);
    if (h < WATER + 1 || h > 20) continue; if (cityZone(x, z)) { const pk = blockKind(Math.round(x / 28) * 28, Math.round(z / 28) * 28) === 'park' && AVE(x) > 6 && AVE(z) > 6; if (!pk) { const ax = AVE(x), az = AVE(z), side = (v) => v > 4.4 && v < 5.1; if (!(side(ax) && az > 7 || side(az) && ax > 7) || Math.hypot(x, z) < 12) continue; trees.push({ x, z, s: rnd(.42, .6), alive: 1 }); continue; } }   /* 공원·가로수 */
    trees.push({ x, z, s: rnd(.7, 1.4), alive: 1 }); }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
  trees.forEach((t, i) => { treeMesh.setMatrixAt(i, m.compose(v.set(t.x, heightAt(t.x, t.z) - .2, t.z), q, s.setScalar(t.s))); });
  treeMesh.count = trees.length; treeMesh.instanceMatrix.needsUpdate = true;
}
const _zero = new THREE.Matrix4().makeScale(0, 0, 0);
function killTrees(at, R) {
  let ch = 0;
  trees.forEach((t, i) => { if (t.alive && Math.hypot(t.x - at.x, t.z - at.z) < R) { t.alive = 0; ch = 1; treeMesh.setMatrixAt(i, _zero);
    addChunk(_t2.set(t.x, heightAt(t.x, t.z) + 2, t.z), _v2.set(rnd(-6, 6), rnd(6, 14), rnd(-6, 6)), 1.2 * t.s, TREE_COL); } });
  if (ch) treeMesh.instanceMatrix.needsUpdate = true;
}

/* ---------- 파편 (인스턴스 물리) ---------- */
const MAXC = isTouch ? 600 : 1300;
const chunkMesh = new THREE.InstancedMesh(bGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9 }), MAXC);
if (REAL) { chunkMesh.geometry = REAL.shard(.66); REAL.k(chunkMesh.material, 'debris'); } chunkMesh.castShadow = !isTouch;   /* v54: 폰에선 작은 파편 그림자를 끄고 그림자 패스를 가볍게 */ chunkMesh.frustumCulled = false; chunkMesh.setColorAt(0, STONE_COL); scene.add(chunkMesh);
const chunks = []; let chunkColDirty = true;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _s = new THREE.Vector3(), _t1 = new THREE.Vector3(), _t2 = new THREE.Vector3();
const _cT = new THREE.Color();
function crackStart(b, at, power) {
  const u = b.userData, c = b.position, pt = at.clone(); pt.x = clamp(pt.x, c.x - u.w / 2, c.x + u.w / 2); pt.z = clamp(pt.z, c.z - u.d / 2, c.z + u.d / 2); pt.y = clamp(pt.y, c.y - u.h / 2 + 1, c.y + u.h / 2 - .5);
  const away = _v.copy(c).sub(at).setY(0); if (away.lengthSq() < 1e-4) away.set(1, 0, 0); away.normalize();
  // ① 균열: 맞은 점에서 지그재그로 뻗는 선 (빛나는 테두리), 새 텍스처 없이 선만
  const pts = []; for (let k = 0; k < 7; k++) { let p0 = pt.clone(), ang = rnd(0, 6.283); for (let s2 = 0; s2 < 5; s2++) { ang += rnd(-.7, .7); const p1 = p0.clone().add(_v2.set(Math.cos(ang) * rnd(.8, 2.2), Math.sin(ang) * rnd(.8, 2.4), Math.cos(ang + 1) * rnd(.3, 1))); p1.x = clamp(p1.x, c.x - u.w / 2 - .05, c.x + u.w / 2 + .05); p1.z = clamp(p1.z, c.z - u.d / 2 - .05, c.z + u.d / 2 + .05); pts.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z); p0 = p1; } }
  const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const lines = new THREE.LineSegments(ge, new THREE.LineBasicMaterial({ color: power > 40 ? 0xffa050 : 0x2a2420, transparent: true, opacity: .95, fog: false })); scene.add(lines);
  // 피격 섬광: 건물 모양 그대로 하얗게 번쩍
  const fl = new THREE.Mesh(b.geometry, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending })); fl.position.copy(c); fl.scale.setScalar(1.015); scene.add(fl);
  // 맞은 쪽 부스러기 + 반대쪽으로 뚫고 나가는 파편
  const MD = MAT_DEBRIS[u.type], ex = c.clone().addScaledVector(away, Math.max(u.w, u.d) * .5).setY(pt.y);
  for (let k = 0; k < (isTouch ? 5 : 8); k++) { addChunk(pt, _v2.copy(away).multiplyScalar(-rnd(4, 9)).add(_v3.set(rnd(-3, 3), rnd(2, 6), rnd(-3, 3))), rnd(.25, .55), u.col, MD ? MD[0] : null);
    addChunk(ex, _v2.copy(away).multiplyScalar(rnd(10, 22) * (1 + power / 80)).add(_v3.set(rnd(-4, 4), rnd(1, 7), rnd(-4, 4))), rnd(.3, .7), MD ? _cT.setHex(MD[1][k % 3]) : u.col, MD ? MD[0] : null); }
  puff(pt, 4 + power * .04, 0x9a958c, 1.2); puff(ex, 5 + power * .05, 0x9a958c, 1.4); hitstop = Math.max(hitstop, .035); sfx.crumble();   /* 건물 맞을 땐 화면 반전 없이 짧은 멈칫만 */
  crackFX.push({ rm: 0, b, t: 0, lines, fl, at: at.clone(), away: away.clone(), y0: c.y, ry: b.rotation.z, rx: b.rotation.x, stage: 1 });
}
function updateCracks(dt) {   // ② 0.22초: 흔들리며 반대쪽으로 기울고 가라앉음 → ③ 0.5초: 무너짐
  for (let i = crackFX.length - 1; i >= 0; i--) { const C = crackFX[i], b = C.b; C.t += dt;
    C.fl.material.opacity = Math.max(0, .55 - C.t * 5); if (C.fl.material.opacity <= 0 && C.fl.parent) scene.remove(C.fl);
    if (!b.parent || !buildings.includes(b)) { scene.remove(C.lines, C.fl); C.lines.geometry.dispose(); crackFX.splice(i, 1); continue; }
    if (C.t > .22) { const k = Math.min(1, (C.t - .22) / .28); b.position.x += Math.sin(C.t * 70) * .05; b.position.y = C.y0 - k * .6; b.rotation.z = C.ry - C.away.x * k * .06; b.rotation.x = C.rx + C.away.z * k * .06;
      if (C.stage === 1) { C.stage = 2; puff(_t1.copy(b.position).setY(heightAt(b.position.x, b.position.z) + 1), 6 + b.userData.w * .4, 0x8a8d93, 1.6); shake = Math.max(shake, .3); } }
    if (C.rm && C.t > .5 && C.t < 1.6) continue;   /* 친구가 부순 건물은 친구 기기의 결과를 기다려요 */
    if (C.t > .5) { const pw = b.userData.crackPow; scene.remove(C.lines); C.lines.geometry.dispose(); crackFX.splice(i, 1); shatter(b, C.at, pw, true); }
  }
}
function addChunk(p, v, s, col = STONE_COL, sv = null) {
  if (chunks.length >= MAXC) chunks.shift(); chunkColDirty = true;
  chunks.push({ p: p.clone(), v: v.clone(), q: new THREE.Quaternion().setFromEuler(_e.set(rnd(0, 6), rnd(0, 6), 0)), w: new THREE.Vector3(rnd(-4, 4), rnd(-4, 4), rnd(-4, 4)), s, col: col && col.isColor ? col.clone() : col, sv, held: 0, rest: 0 });
}
const MAT_DEBRIS = { office: [new THREE.Vector3(1, .14, .75), [0x9cc4e2, 0xbfdcef, 0x6f98bd]], brick: [new THREE.Vector3(1, .5, .48), [0x9a4a36, 0xb35a40, 0x7b3a2b]], apt: [new THREE.Vector3(1, .78, .9), [0xd9d3c6, 0xbfb8aa, 0xe8e2d6]], stone: [new THREE.Vector3(1, .9, 1), [0x9a958c, 0x7f7a72, 0xb3ada3]] };
const crackFX = [], _tw2 = new THREE.Vector3();
const rubble = [];   // 🧱 무너진 건물 잔해: 판이 기대 쓰러져 밑에 숨을 틈이 생겨요
const fxGround = (x, z) => (SPACE.on ? -999 : CAVE.on ? caveH(x, z) : Math.max(heightAt(x, z), WATER));   // 연기·불티가 닿는 바닥 (물 위 포함)
const RK = (r, det) => (REAL ? REAL.rockGeo(r, det ?? (isTouch ? 1 : 2)) : new THREE.DodecahedronGeometry(r, 0));   // 바위 모양: 실사풍은 깎인 바위
function makeRubble(at, U) { if (rubble.length >= 14) rubbleKill(0);
  const g = new THREE.Group(), y = heightAt(at.x, at.z), r = Math.max(3.2, Math.min(U.w, U.d) * .42), H = clamp(U.h * .16, 3.2, 7), c = new THREE.Color(U.col ?? 0x8a8478).multiplyScalar(.7);
  if (REAL) c.lerp(new THREE.Color(0x8d877d), .62); const mat = REAL ? ((REAL.rub ||= {})[c.getHex()] ||= REAL.std('concrete', c.getHex())) : new THREE.MeshStandardMaterial({ color: c, roughness: .95, flatShading: true }), n = 4 + (Math.random() * 2 | 0);
  for (let k = 0; k < n; k++) { const a = k / n * 6.283 + rnd(-.2, .2), sl = new THREE.Mesh((REAL ? REAL.bevel(r * 1.1, .5, H * 1.25, .07) : new THREE.BoxGeometry(r * 1.1, .5, H * 1.25)), mat); const piv = new THREE.Group(); piv.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); piv.rotation.y = -a + Math.PI / 2; piv.add(sl); sl.position.set(0, H * .5, 0); sl.rotation.x = Math.PI / 2 - .75; piv.rotation.z = 0; g.add(piv); sl.rotation.z = rnd(-.15, .15); }
  for (let k = 0; k < 10; k++) { const m = new THREE.Mesh(REAL ? REAL.shard(rnd(.6, 1.6), k) : RK(rnd(.5, 1.4), 1), mat); const a = rnd(0, 6.283), rr = r * rnd(1, 1.5); m.position.set(Math.cos(a) * rr, rnd(0, .6), Math.sin(a) * rr); m.rotation.set(rnd(0, 3), rnd(0, 3), 0); g.add(m); }
  g.position.set(at.x, y, at.z); scene.add(g); rubble.push({ g, r, top: y + H, mat }); }
function rubbleKill(i) { const R = rubble[i]; scene.remove(R.g); R.g.traverse((o) => o.geometry && o.geometry.dispose()); if (!REAL) R.mat.dispose(); rubble.splice(i, 1); }
const underRubble = (p) => rubble.some((R) => Math.hypot(p.x - R.g.position.x, p.z - R.g.position.z) < R.r * .85 && p.y < R.top - 1);
function shatter(b, origin, power, now = false) { if (locked() || (b.userData.rock && b.userData.big)) return; quiet++; try { shatter_(b, origin, power, now); } finally { quiet--; } }
function shatter_(b, origin, power, now) {
  if (!now && b.userData.type !== 'lab' && b.parent && buildings.includes(b)) {   // 🧱 3단계: 맞음(균열·섬광·양쪽 파편) → 흔들림·기울어짐 → 무너짐. 맞은 뒤에만 무너져요
    if (b.userData.cracking) { b.userData.crackPow = Math.max(b.userData.crackPow, power); return; }
    b.userData.cracking = true; b.userData.crackPow = power; netS(b, origin, power, 0); crackStart(b, origin.clone(), power); return; }
  { const u = b.userData; if (u.h > 26 && !u.felled && u.type !== 'stone' && u.type !== 'lab' && buildings.includes(b)) {   // 🏙️ 고층은 한 번에 사라지지 않고, 맞은 층에서 꺾여 윗동이 넘어가요
      const bot = b.position.y - u.h / 2, y = clamp(origin.y, bot + u.h * .22, bot + u.h * .66), away = _v.copy(b.position).sub(origin).setY(0); if (away.lengthSq() < 1) away.set(rnd(-1, 1), 0, rnd(-1, 1)); b.rotation.set(0, 0, 0); cutBuilding(b, y, away.normalize().clone(), { fall: true, all: power >= 38 }); return; } }
  const i = buildings.indexOf(b); if (i < 0) return; netS(b, origin, power, 1); buildings.splice(i, 1); scene.remove(b); if (b.geometry !== bGeo && !b.userData.rock) b.geometry.dispose();
  const { w, h, d, col, type } = b.userData, n = Math.min(isTouch ? 40 : 62, Math.max(8, Math.round(w * h * d / 18))), cs = Math.min(3.1, Math.cbrt(w * h * d / n) * .9), MD = MAT_DEBRIS[type];
  for (let k = 0; k < n; k++) {
    const lp = _t1.set(rnd(-.5, .5) * w, rnd(-.5, .5) * h, rnd(-.5, .5) * d).add(b.position);
    const dir = _v.copy(lp).sub(origin), dist = Math.max(dir.length(), 1); dir.normalize();
    const cc = MD && Math.random() < .7 ? _cT.setHex(MD[1][k % 3]) : col;   /* 재질 색 섞기 */
    addChunk(lp, dir.multiplyScalar(power * rnd(.5, 1.5) / Math.sqrt(dist)).add(_v2.set(0, rnd(4, 10), 0)), cs * rnd(.6, 1.3) * (type === 'office' ? 1.3 : 1), cc, MD ? MD[0] : null);
  }
  if (type === 'office') for (let k = 0; k < 10; k++) spark(_t1.copy(b.position).add(_v.set(rnd(-.5, .5) * w, rnd(-.3, .4) * h, rnd(-.5, .5) * d)), _v2.set(rnd(-6, 6), rnd(2, 9), rnd(-6, 6)), 0xdff4ff, .5, 8);   /* 유리 반짝임 */
  disBuilding(b, origin); crater(_t1.copy(b.position).setY(0), Math.max(w, d) * .6, 1.2, false); if (type !== 'lab' && !SPACE.on) makeRubble(b.position, b.userData);
  _tw2.set(0, h / 2, 0).applyQuaternion(b.quaternion); for (let k = 0, K = Math.min(9, 4 + (h / 12 | 0)); k < K; k++) puff(_t1.copy(b.position).addScaledVector(_tw2, k / K * 2 - 1).add(_v.set(rnd(-.5, .5) * w, rnd(0, 2), rnd(-.5, .5) * d)), rnd(5, 9) * (h > 24 ? 1.5 : 1), 0x8a8d93, h > 24 ? 3 : undefined);   // 넘어진 몸통을 따라 먼지가 피어올라요
  sfx.crumble();
}
const netS = (b, o, p, now) => { if (b.userData.id && quiet === 1) { quiet = 0; worldEv('s', b.userData.id, n1(o.x), n1(o.y), n1(o.z), Math.round(p), now); quiet = 1; } };
let splashBudget = 0;
function splash(p, s = 1) { burst(p, 8 + s * 6, 7, 0xdff4ff, .7, 14); if (Math.random() < .5) puff(p, 2 + s * 1.5, 0xffffff, .8); }
function supportH(x, z, y) { let h = heightAt(x, z); for (const b of buildings) { const u = b.userData, top = b.position.y + u.h / 2; if (y !== undefined && y < top - 3.4) continue;   /* 발이 지붕 높이 근처일 때만 지붕을 딛어요 (벽 앞에서 순간이동 금지) */ if (Math.abs(x - b.position.x) < u.w / 2 + .3 && Math.abs(z - b.position.z) < u.d / 2 + .3) h = Math.max(h, top); } if (!CAVE.on) for (const s of CITY.solids) { const top = s.y + s.hy; if ((y === undefined ? s.deck : y >= top - (s.st || (s.deck ? 1.2 : .15))) && Math.abs(x - s.x) < s.hx + .3 && Math.abs(z - s.z) < s.hz + .3) h = Math.max(h, top); } return h; }
/* 🏢 꺾여 넘어가는 고층 윗동도 단단해요: 기울어진 상자 그대로 밀어내요 (예전엔 부딪힘이 없어 몸이 통과했어요) */
const SLABS = [], _sq = new THREE.Quaternion(), _sl = new THREE.Vector3(), _sn = new THREE.Vector3();
function collideSlabs() { for (let i = SLABS.length - 1; i >= 0; i--) { const s = SLABS[i]; if (!s.parent) { SLABS.splice(i, 1); continue; } const u = s.userData; _sl.copy(P.pos).sub(s.position); _sl.y += 1; if (_sl.lengthSq() > (u.w * u.w + u.h * u.h + u.d * u.d) / 4 + 60) continue; _sq.copy(s.quaternion).invert(); _sl.applyQuaternion(_sq);
    const hx = u.w / 2 + .85, hy = u.h / 2 + .95, hz = u.d / 2 + .85, ox = hx - Math.abs(_sl.x), oy = hy - Math.abs(_sl.y), oz = hz - Math.abs(_sl.z); if (ox <= 0 || oy <= 0 || oz <= 0) continue;
    if (oy < ox && oy < oz) _sn.set(0, Math.sign(_sl.y || 1), 0); else if (ox < oz) _sn.set(Math.sign(_sl.x || 1), 0, 0); else _sn.set(0, 0, Math.sign(_sl.z || 1)); const o = Math.min(ox, oy, oz); _sn.applyQuaternion(s.quaternion); P.pos.addScaledVector(_sn, o); const vn = P.vel.dot(_sn); if (vn < 0) P.vel.addScaledVector(_sn, -vn); } }
function collideBuildings(h = 0) { if (!CAVE.on && !TINY.on && !SPACE.on) collideSolids(h); if (SLABS.length) collideSlabs();   // 캐릭터는 건물 속으로 못 들어가요 (부딪히면 밀려나고, 아주 빠르면 부숴요)
  for (const b of buildings) { const u = b.userData, lp = _v.copy(P.pos).sub(b.position); lp.y += 1;
    const hx = u.w / 2 + .75, hy = u.h / 2 + 1, hz = u.d / 2 + .75;
    if (Math.abs(lp.x) < hx && Math.abs(lp.y) < hy && Math.abs(lp.z) < hz) {
      if ((P.dash > 0 || P.knock > 0) && P.vel.length() > 30 && u.h > 26 && !u.felled) {   // 🏙️ 고층은 뚫고 지나가지 않아요: 벽에 쾅 부딪혀 그 층에서 꺾이고, 몸은 벽 밖으로 튕겨요
        const ax = hx - Math.abs(lp.x) < hz - Math.abs(lp.z), sg = Math.sign(ax ? lp.x || 1 : lp.z || 1), hit = P.pos.clone(); if (ax) { P.pos.x += sg * (hx - Math.abs(lp.x) + .05); P.vel.x = sg * Math.abs(P.vel.x) * .28; P.vel.z *= .4; } else { P.pos.z += sg * (hz - Math.abs(lp.z) + .05); P.vel.z = sg * Math.abs(P.vel.z) * .28; P.vel.x *= .4; }
        P.dash = 0; P.knock = Math.min(P.knock, .25); shatter(b, hit, 30, true); impact(2); shake = .9; camKick = Math.max(camKick, .6); sfx.boom(.7); return false; }
      if ((P.dash > 0 || P.knock > 0) && P.vel.length() > 30) { shatter(b, P.pos.clone(), 30, true); impact(2); shake = .8; P.vel.multiplyScalar(.5); return true; }
      const ox = hx - Math.abs(lp.x), oy = hy - Math.abs(lp.y), oz = hz - Math.abs(lp.z);
      if ((lp.y > 0 && oy < 3.6) || (oy < ox && oy < oz)) { P.pos.y += Math.sign(lp.y || 1) * oy; if (lp.y > 0 ? P.vel.y < 0 : P.vel.y > 0) P.vel.y = 0; }
      else if (ox < oz) { P.pos.x += Math.sign(lp.x || 1) * ox; P.vel.x = 0; } else { P.pos.z += Math.sign(lp.z || 1) * oz; P.vel.z = 0; } } }
  return false;
}
function updateChunks(dt) {
  splashBudget = 5;
  for (let i = chunks.length - 1; i >= 0; i--) if (chunks[i].dead) { chunks.splice(i, 1); chunkColDirty = true; }
  let mDirty = false;
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i];
    if (!c.held && c.rest >= 1.5 && c.mDone && !chunkColDirty) continue;   /* v54: 멈춘 파편은 행렬·색을 다시 안 올려요 */
    if (!c.held && c.rest < 1.5) {
      const py = c.p.y;
      if (SPACE.on) { c.v.multiplyScalar(1 - dt * .25); if ((c.age = (c.age || 0) + dt) > 9) c.dead = 1; } else c.v.y -= 22 * dt; if (c.thrown > 0) { c.thrown -= dt; c.v.y += 17 * dt; thrownHit(c); } c.p.addScaledVector(c.v, dt); _q.setFromEuler(_e.set(c.w.x * dt, c.w.y * dt, c.w.z * dt)); c.q.multiply(_q);
      if (py > WATER && c.p.y <= WATER && c.v.y < -6) { c.v.multiplyScalar(.35); if (splashBudget-- > 0) splash(_t1.set(c.p.x, WATER + .1, c.p.z), c.s); }   // 물에 빠지면 물보라
      if (c.p.y < WATER) c.v.multiplyScalar(1 - dt * 2);
      const fl = heightAt(c.p.x, c.p.z) + c.s * .5;
      if (c.p.y < fl) { c.p.y = fl; c.v.y *= -.3; c.v.x *= .7; c.v.z *= .7; c.w.multiplyScalar(.6); if (c.v.lengthSq() < .5) c.rest += dt; }
    }
    _m.compose(c.p, c.q, c.sv ? _s.copy(c.sv).multiplyScalar(c.s) : _s.setScalar(c.s));   /* 재질별 모양 (유리=얇은 판, 벽돌=납작) */ chunkMesh.setMatrixAt(i, _m); mDirty = true; c.mDone = !c.held && c.rest >= 1.5 ? 1 : 0;
    if (chunkColDirty) chunkMesh.setColorAt(i, c.col);
  }
  chunkMesh.count = chunks.length; if (mDirty || chunkColDirty) chunkMesh.instanceMatrix.needsUpdate = true;
  if (chunkColDirty && chunkMesh.instanceColor) chunkMesh.instanceColor.needsUpdate = true; chunkColDirty = false;
}
function pushChunks(center, radius, power, up = 6) {
  for (const c of chunks) { const d = _v.copy(c.p).sub(center), L = d.length(); if (L < radius) { const k = 1 - L / radius; c.rest = 0; c.held = 0; c.mDone = 0; c.v.addScaledVector(d.normalize(), power * k); c.v.y += up * k; c.w.set(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)); } }
}
function blastArea(at, R, power, dmgBig) { orbHit(at, R, false);
  for (const b of [...buildings]) if (Math.hypot(b.position.x - at.x, b.position.z - at.z) < R + Math.max(b.userData.w, b.userData.d) / 2) shatter(b, at, power);
  for (const e of [...enemies]) if (e.s.position.distanceTo(at) < R * 1.3) hitEnemy(e, dmgBig, at);
  pushChunks(at, R * 1.3, power * .8, 12); clashBoltsNear(at, R * 1.2); killTrees(at, R * .9); bossBlast(at, R, power);
  if (!REMOTE && P.pos.distanceTo(at) < R * .9 && P.knock <= 0 && barrier <= 0) knockPlayer(_v.copy(P.pos).sub(at), .9);
}

/* ---------- 연기·불티 (풀 재사용, 할당 없음) ---------- */
const PUFFN = isTouch ? 44 : 140,   /* v54: 연기 스프라이트 드로우콜 축소 */ puffs = []; let puffHead = 0;
for (let i = 0; i < PUFFN; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0 })); m.visible = false; scene.add(m); puffs.push({ m, t: 0, life: 0, size: 1, vy: 1, rot: 0 }); }
function puff(pos, size, color = 0x9a9da3, life = 2.2, add = false) {
  if (REAL) return REAL.puff(pos, size, color, life, add);
  const p = puffs[puffHead]; puffHead = (puffHead + 1) % PUFFN;
  p.m.position.copy(pos); p.m.material.color.set(color); p.m.material.blending = add ? THREE.AdditiveBlending : THREE.NormalBlending; p.m.visible = true;
  p.t = 0; p.life = life * rnd(.7, 1.3); p.size = size; p.vy = rnd(1, 2.5); p.rot = rnd(-.5, .5);
}
const SPK = isTouch ? 500 : 900, spkGeo = new THREE.BufferGeometry(), spkPos = new Float32Array(SPK * 3), spkCol = new Float32Array(SPK * 3);
spkGeo.setAttribute('position', new THREE.BufferAttribute(spkPos, 3)); spkGeo.setAttribute('color', new THREE.BufferAttribute(spkCol, 3));
const sparks = new THREE.Points(spkGeo, new THREE.PointsMaterial({ size: .4, map: softTex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
sparks.frustumCulled = false; scene.add(sparks);
const spk = []; let spkHead = 0, spkLive = false; for (let i = 0; i < SPK; i++) spk.push({ p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), t: 1, life: 0, c: new THREE.Color(), g: 9 });
function spark(p, v, color, life = .6, g = 9) { if (REAL) return REAL.spark(p, v, color, life, g); spkLive = true; const s = spk[spkHead]; spkHead = (spkHead + 1) % SPK; s.p.copy(p); s.v.copy(v); s.t = 0; s.life = life; s.c.set(color); s.g = g; }
function burst(p, n, speed, color, life = .7, g = 9) { if (dtS > .03) n = Math.max(3, n >> 2); else if (dtS > .021) n = Math.max(3, n >> 1);   /* v54: 느릴수록 불티를 더 줄여 프레임 회복 */ for (let i = 0; i < n; i++) spark(p, _v2.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(speed * rnd(.3, 1.3)), color, life * rnd(.6, 1.4), g); }
function updateFX(dt) {
  if (REAL) { sparks.visible = false; return REAL.updateFX(dt); }
  for (const p of puffs) { if (!p.m.visible) continue; p.t += dt; const k = p.t / p.life;
    if (k >= 1) { p.m.visible = false; continue; } p.m.position.y += p.vy * dt; p.m.scale.setScalar(p.size * (.4 + k * 1.1)); p.m.material.opacity = .8 * (1 - k); p.m.material.rotation += p.rot * dt; }
  if (!spkLive) return; let any = false;   /* v54: 불티가 없으면 버퍼를 안 올려요 */
  for (let i = 0; i < SPK; i++) { const s = spk[i];
    if (s.t < s.life) { any = true; s.t += dt; s.v.y -= s.g * dt; s.p.addScaledVector(s.v, dt); const f = 1 - s.t / s.life;
      spkPos[i * 3] = s.p.x; spkPos[i * 3 + 1] = s.p.y; spkPos[i * 3 + 2] = s.p.z; spkCol[i * 3] = s.c.r * f; spkCol[i * 3 + 1] = s.c.g * f; spkCol[i * 3 + 2] = s.c.b * f; }
    else spkPos[i * 3 + 1] = -999; }
  spkGeo.attributes.position.needsUpdate = spkGeo.attributes.color.needsUpdate = true; spkLive = any;
}

/* ---------- 소리 (코드로 만든 소리, 파일 0개) ---------- */
let AC = null;
const sfx = (() => {
  const noiseBuf = () => { const b = AC.createBuffer(1, AC.sampleRate * 1.5, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
  let nb = null, last = {};
  const ok = (k, gap = .05) => { if (!AC) return false; const t = AC.currentTime; if (last[k] && t - last[k] < gap) return false; last[k] = t; return true; };
  const noise = (dur, f0, f1, vol, q = 1, type = 'lowpass') => { nb = nb || noiseBuf(); const s = AC.createBufferSource(); s.buffer = nb; const f = AC.createBiquadFilter(); f.type = type; f.Q.value = q;
    const g = AC.createGain(), t = AC.currentTime; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    s.connect(f).connect(g).connect(AC.destination); s.start(t); s.stop(t + dur); };
  const tone = (dur, f0, f1, vol, type = 'sine') => { if (CFG.mute) return; const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur); };
  return {
    init() { if (!AC) try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} AC && AC.resume && AC.resume(); },
    beam() { if (!ok('beam')) return; tone(.35, 1400, 300, .12, 'sawtooth'); noise(.3, 6000, 1500, .12, 1, 'bandpass'); },
    fire() { if (!ok('fire')) return; noise(.4, 900, 200, .25); tone(.2, 300, 120, .1, 'triangle'); },
    boom(big = 1) { if (!ok('boom', .08)) return; noise(.9 * big, 1800, 40, .6 * Math.min(1, big)); tone(.7 * big, 90, 30, .5 * Math.min(1, big)); },
    crumble() { if (!ok('crumble', .12)) return; noise(.6, 700, 80, .25); },
    hum() { if (!ok('hum', .3)) return; tone(1.4, 60, 30, .25, 'sawtooth'); tone(1.4, 120, 50, .12); },
    fox() { if (!ok('fox')) return; tone(.15, 900, 1400, .12, 'square'); tone(.2, 600, 300, .08, 'triangle'); },
    domain() { if (!AC) return; tone(2.5, 220, 55, .25, 'sawtooth'); tone(2.5, 330, 82, .15); noise(2, 200, 2000, .15, 6, 'bandpass'); },
    slash(k = 1) { if (!ok('slash', .07)) return; noise(.16, 7200, 1600, .20 * k, 1.4, 'bandpass'); tone(.32, 3400, 2300, .030 * k, 'triangle'); tone(.42, 5150, 4700, .016 * k); },   // 🗡️ 칼바람 + 쇳소리
    cut(k = 1) { if (!ok('cut', .06)) return; noise(.09, 9000, 3200, .30 * k, .8, 'highpass'); noise(.20, 520, 90, .42 * k); tone(.55, 2650, 2380, .045 * k); tone(.7, 4180, 4020, .022 * k); tone(.16, 150, 52, .30 * k); },   // ✂️ 베이는 순간: 날카로운 소리 + 묵직한 울림
    pass(k = 1) { if (!ok('pass', .3)) return; noise(.42, 260, 1500, .20 * k, 1.2, 'bandpass'); noise(.30, 1700, 260, .10 * k, .9, 'bandpass'); },   // 🌬️ 건물 옆을 스치는 바람
    whoosh() { if (!ok('whoosh', .25)) return; noise(.35, 400, 3000, .12, 2, 'bandpass'); },
    antStep(pan = 0, vol = .2) { if (!AC || CFG.mute) return; nb = nb || noiseBuf(); const src = AC.createBufferSource(); src.buffer = nb; src.playbackRate.value = .5 + Math.random() * .2;
      const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 240; const gn = AC.createGain(), t = AC.currentTime;
      gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(.001, t + .16);
      let out = gn; if (AC.createStereoPanner) { const pn = AC.createStereoPanner(); pn.pan.value = clamp(pan, -1, 1); gn.connect(pn); out = pn; }
      src.connect(f).connect(gn); out.connect(AC.destination); src.start(t, Math.random()); src.stop(t + .18); },   // 🐜 추격 개미 발소리: 가까울수록 크고, 좌우 방향이 들려요
    heart(v = .5) { if (!AC || CFG.mute) return; tone(.13, 66, 40, v * .5); setTimeout(() => tone(.16, 54, 34, v * .38), 150); },   // 💓 숨어 있을 때 심장 소리
    antCry(pan = 0, vol = .12) { if (!AC || CFG.mute) return; const o = AC.createOscillator(), gn = AC.createGain(), t = AC.currentTime; o.type = 'sawtooth';
      o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(85, t + .55); gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(.001, t + .6);
      let out = gn; if (AC.createStereoPanner) { const pn = AC.createStereoPanner(); pn.pan.value = clamp(pan, -1, 1); gn.connect(pn); out = pn; }
      o.connect(gn); out.connect(AC.destination); o.start(t); o.stop(t + .62); },   // 🐜 추격 개미 울음: 안 보여도 방향·거리가 들려요
  };
})();

/* ---------- 주인공: 팟게임 졸라맨 마법사 (linechar.js 그대로) ---------- */
const heroInk = new THREE.MeshBasicMaterial({ color: 0x0d0a08, side: THREE.BackSide }), inkParts = [];
function inkHero(g, k = 1.14) {   // 손그림 잉크 외곽선(뒷면 확대 기법)
  const list = []; g.traverse((o) => { if (o.isMesh && o.geometry && !/Circle|Shape|Ring|Plane/.test(o.geometry.type) && !o.material.transparent && o.material.side !== THREE.DoubleSide && o.material.visible !== false) list.push(o); });   // 반투명 오라·망토는 빼요(검정 덩어리 버그 수정)
  list.forEach((o) => { const m = new THREE.Mesh(o.geometry, heroInk); m.scale.setScalar(k); o.add(m); inkParts.push(m); });
}
const TOON_GRAD = (() => { const d = new Uint8Array([90, 90, 90, 255, 170, 170, 170, 255, 255, 255, 255, 255]); const t = new THREE.DataTexture(d, 3, 1); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const toonCache = new Map();
function toonify(obj) {   // 평면 색 재질 → 빛을 받는 툰 재질 (입체감) + 그림자 드리우기
  obj.traverse((o) => { if (!o.isMesh) return; const m = o.material; if (!m || !m.isMeshBasicMaterial || m.transparent || m.side === THREE.BackSide || m.color.getHex() === 0) return;
    let t = toonCache.get(m); if (!t) { t = new THREE.MeshToonMaterial({ color: m.color, gradientMap: TOON_GRAD, side: m.side }); toonCache.set(m, t); } o.material = t; o.castShadow = true; });
}
/* ⚡ 적 마법사 LOD: 한 명이 그리기 77번 → 멀면 잉크 외곽선·손가락·작은 장식을 숨겨 약 40번, 안개 밖이면 통째로 숨김(애니메이션도 멈춤) */
const FOES = new Set(), _fl = new THREE.Vector3(); let foeT = 0, foeNear = 24;
function foeLodAdd(g) { const fine = []; g.traverse((o) => { if (!o.isMesh) return; if (o.parent && o.parent.isMesh) { fine.push(o); return; } o.geometry.computeBoundingSphere(); if (o.geometry.boundingSphere.radius < .06) fine.push(o); });
  (g.userData.rig?.arms || []).forEach((a) => (a.fingers || []).forEach((f) => f.traverse((o) => o.isMesh && fine.push(o)))); g.userData.lod = { fine: [...new Set(fine)], lv: 0 }; FOES.add(g); }
const IMPS = new Set(); let IMP = null; const IMP_D = 40, IMPN = 160;   // 🧙 아주 먼 적은 한 번에 그리는 실루엣(인스턴스 2번)으로 — 군단이 맵을 가득 채워도 가볍게
function impInit() { const robe = mergeGeos([[new THREE.ConeGeometry(.42, 1.5, 7), M4(0, .75, 0)], [new THREE.SphereGeometry(.22, 7, 5), M4(0, 1.62, 0)]]), hat = mergeGeos([[new THREE.ConeGeometry(.3, .7, 7), M4(0, 2.05, 0, 1, 1, 1, 0, 0, .15)], [new THREE.CylinderGeometry(.42, .42, .05, 9), M4(0, 1.75, 0)]]);
  const IG = REAL ? REAL.impGeo() : [robe, hat], IM = () => (REAL ? REAL.std('cloth', 0xffffff) : new THREE.MeshLambertMaterial({ color: 0xffffff }));
  IMP = { a: new THREE.InstancedMesh(IG[0], IM(), IMPN), b: new THREE.InstancedMesh(IG[1], IM(), IMPN) };
  for (const m of [IMP.a, IMP.b]) { m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); } }
function updateImpostors() { if (!IMPS.size) { if (IMP) IMP.a.count = IMP.b.count = 0; return; } if (!IMP) impInit(); let n = 0; const c = new THREE.Color();
  for (const g of IMPS) { if (n >= IMPN) break; g.getWorldPosition(_fl); let top = g; while (top.parent && top.parent !== scene) top = top.parent; _cs.setScalar(1.15); _ce.set(0, top.rotation.y + g.rotation.y, 0); _cq.setFromEuler(_ce); _cm.compose(_fl, _cq, _cs);
    IMP.a.setMatrixAt(n, _cm); IMP.b.setMatrixAt(n, _cm); const pal = g.userData.pal || [0xb0182a, 0x5a1a8a]; IMP.a.setColorAt(n, c.setHex(pal[1])); IMP.b.setColorAt(n, c.setHex(pal[0])); n++; }
  IMP.a.count = IMP.b.count = n; IMP.a.instanceMatrix.needsUpdate = IMP.b.instanceMatrix.needsUpdate = true; if (IMP.a.instanceColor) IMP.a.instanceColor.needsUpdate = true; if (IMP.b.instanceColor) IMP.b.instanceColor.needsUpdate = true; }
function updateFoeLod(dt) { updateImpostors(); foeT -= dt; if (foeT > 0) return; foeT = .2; const far = Math.min(scene.fog.far + 8, 160);
  for (const g of FOES) { let top = g; while (top.parent && top.parent !== scene) top = top.parent; if (!top.parent) { FOES.delete(g); IMPS.delete(g); continue; }
    g.getWorldPosition(_fl); const d = _fl.distanceTo(camera.position), lv = d > far ? 3 : (d > IMP_D && !CAVE.on) ? 2 : d > foeNear ? 1 : 0, L = g.userData.lod; if (lv === L.lv) continue; L.lv = lv;
    g.visible = lv < 2; if (lv === 2) IMPS.add(g); else IMPS.delete(g); for (const o of L.fine) o.visible = lv === 0; } }
/* 🧙🧙🧙 마법군단: 여우를 깬 뒤 끝없이 몰려와 맵을 거의 가득 채워요 (상한까지) */
function updateHorde(dt) { if (STAGE.phase !== 'horde' || CAVE.on || KW.on || NET.guest) return; STAGE.hordeT = (STAGE.hordeT ?? 4) - dt; if (STAGE.hordeT > 0) return;
  const cap = NET.on ? 38 : isTouch ? 75 : 120; STAGE.hordeT = enemies.length < 40 ? .35 : .7; if (enemies.length >= cap) return;
  let x, z, k = 0; do { const a = rnd(0, 6.283), r = rnd(45, 120); x = clamp(P.pos.x + Math.cos(a) * r, -135, 135); z = clamp(P.pos.z + Math.sin(a) * r, -135, 135); } while (heightAt(x, z) < WATER + .3 && ++k < 8);
  spawnRivalAt(x, z); const e = enemies[enemies.length - 1]; e.horde = 1; e.aw = 1; e.st = 'attack'; e.last.copy(P.pos); e.cd = rnd(2, 5); e.chk = rnd(0, .6);
  if (!STAGE.hordeSaid && enemies.length > 45) { STAGE.hordeSaid = 1; say('🧙🧙🧙 마법군단이 끝없이 몰려온다 — 산쪽 동굴로!', '#ff9a9a'); } }
function tintFoe(g) {   // 🟥🟪 나와 같은 모양의 적: 모자·망토를 빨강/보라로 바꿔 한눈에 적인 걸 알아보게
  const pal = Math.random() < .5 ? [0xb0182a, 0x5a1a8a] : [0x6a24b0, 0x9a1020], seen = new Map(); g.userData.pal = pal;
  g.traverse((o) => { const pt = o.userData.part; if (pt !== 'hat' && pt !== 'cape') return;
    o.traverse((m) => { if (!m.isMesh || !m.material || !m.material.color) return; const h = m.material.color.getHex(); if (h === 0x17110d || h === 0x2c1a0e || h === 0xd9a441) return;
      const base = new THREE.Color(pt === 'hat' ? pal[0] : pal[1]), hsl = {}; m.material.color.getHSL(hsl); base.offsetHSL(0, 0, (hsl.l - .3) * .6);
      let mm = seen.get(m.material); if (!mm) { mm = m.material.clone(); mm.color.copy(base); seen.set(m.material, mm); } m.material = mm; }); }); }
const hero = createLineHero(THREE, 0x2b6cff, 'mage', 1.15); inkHero(hero); toonify(hero);
/* 🦶 발·손 IK — 애니메이션이 끝난 뒤 한 번 더 보정해요 (새 파일 0, 계산만)
   발: 발밑 높이 샘플링 → 골반을 낮춰 낮은 쪽 발이 닿게 → 두 마디 IK(엉덩이·무릎) → 발바닥을 경사에 맞춤. 공중에선 끄고 착지하면 켜요.
   손: 차징·시전 중 빈손(지팡이 없는 손)이 조준점을 가리켜요. */
const IK = { w: 0, aw: 0, on: true }, _ikA = new THREE.Vector3(), _ikT = new THREE.Vector3(), _ikF = new THREE.Vector3(), _ikQ = new THREE.Quaternion(), _ikR0 = new THREE.Vector3(.3, -.33, 0).normalize(), _ikS = new THREE.Vector3();
function heroIK(R, dt) {
  if (!R || !IK.on) return; const inner = R.inner, alt = hero.userData.alt ?? 0;
  const want = alt < .45 && Math.abs(P.vel.y) < 7 && P.down <= 0 && !(ACR && ACR.kind) ? 1 : 0;   // 땅에 서 있을 때만
  IK.w += (want - IK.w) * Math.min(1, dt * (want ? 7 : 14));
  const aimWant = (charge && charge.on) || (skc && skc.key) || (hero.userData.motion && performance.now() * .001 - (hero.userData.motion.castAt || -9) < .45) ? 1 : 0;
  IK.aw += (aimWant - IK.aw) * Math.min(1, dt * 10);
  if (IK.w < .01 && IK.aw < .01) return;
  hero.updateMatrixWorld(true); inner.getWorldScale(_ikS); const sc = _ikS.y || 1, rootY = P.pos.y;
  if (IK.w >= .01) {
    const L0 = R.legs.map((L) => { L.ankle.getWorldPosition(_ikA); return { L, x: _ikA.x, y: _ikA.y, z: _ikA.z, g: supportH(_ikA.x, _ikA.z, _ikA.y + .6) }; });
    const drop = clamp(Math.max(...L0.map((f) => rootY - f.g)), 0, .32 * sc) * IK.w;   // 낮은 쪽 발이 닿도록 골반을 내려요
    if (drop > 1e-4) { inner.position.y -= drop / (inner.parent.getWorldScale(_ikT).y || 1); hero.updateMatrixWorld(true); }
    inner.getWorldDirection(_ikF).setY(0); if (_ikF.lengthSq() < 1e-6) _ikF.set(0, 0, 1); _ikF.normalize();
    for (const f of L0) { const L = f.L, lift = Math.max(f.y - rootY, .06 * sc);
      _ikT.set(f.x, f.g + lift, f.z); inner.worldToLocal(_ikT);   // 목표 발목 위치 (inner 좌표)
      const H = L.hip.position, a = .206 * L.hip.scale.y, b = .194 * L.hip.scale.y * L.knee.scale.y, dy = _ikT.y - H.y, dz = _ikT.z - H.z;
      const d = clamp(Math.hypot(dy, dz), Math.abs(a - b) + 1e-3, a + b - 1e-3), phi = Math.atan2(-dz, -dy);
      const alpha = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)), beta = Math.PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
      const th = phi - alpha, tk = beta;   // 무릎은 앞으로 굽어요
      L.hip.rotation.x += (th - L.hip.rotation.x) * IK.w; L.knee.rotation.x += (tk - L.knee.rotation.x) * IK.w;
      const gF = supportH(f.x + _ikF.x * .35, f.z + _ikF.z * .35, f.g + .6), gB = supportH(f.x - _ikF.x * .35, f.z - _ikF.z * .35, f.g + .6), slope = Math.atan2(gF - gB, .7);
      const ank = clamp(-slope, -.6, .6) - (L.hip.rotation.x + L.knee.rotation.x);   // 발바닥이 경사와 나란히
      L.ankle.rotation.x += (ank - L.ankle.rotation.x) * IK.w * .9; }
  }
  if (IK.aw >= .01 && R.arms[1]) {   // 🎯 조준 손: 어깨가 조준점을 향하고 팔꿈치는 펴져요
    const A = R.arms[1]; hero.updateMatrixWorld(true); _ikT.copy(AIM.point); inner.worldToLocal(_ikT).sub(A.sh.position).normalize();
    _ikQ.setFromUnitVectors(_ikR0, _ikT); A.sh.quaternion.slerp(_ikQ, IK.aw * .85); A.el.rotation.x *= 1 - IK.aw * .8; A.el.rotation.z *= 1 - IK.aw * .8;
  }
}
hero.userData.ik = heroIK;
/* 🐾 3장 「작아진 마법사」 시험판 (?lab=tiny): 0.32배로 작아진 몸 + 낮은 카메라 + 밤 도시 (새 텍스처·모델 0, 불빛은 점·스프라이트로) */
const TINY = { on: false, k: .32, night: null };
const LIGHT_K = () => (SPACE.on ? [.30, .74] : KW.on ? [1.25, 1.35] : CAVE.on ? [.42, .14] : TINY.night ? [.68, .42] : [1, 1]);   // 모드별 빛 세기 배율
function setNight() { if (TINY.night) TINY.night.visible = true;
  hemi.color.set(0x4a5c96); hemi.groundColor.set(0x201826); hemi.intensity = .92; sun.color.set(0xaec2ff); sun.intensity = .95;   // 🌙 밤이지만 좀 더 밝게
  scene.fog.color.set(0x1a2447); scene.fog.near = 60; scene.fog.far = 950; if (window.__skyMesh) window.__skyMesh.material.color.set(REAL ? 0x1f2a4e : 0x2c3a6e);
  if (typeof VISTA !== 'undefined') VISTA.traverse((o) => { if (o.material && o.material.color) { if (o.userData.dayCol === undefined) o.userData.dayCol = o.material.color.getHex(); o.material.color.setHex(o.userData.dayCol).multiplyScalar(REAL ? .20 : .5); } });
  if (TINY.night) { ground.material.color.setScalar(.64); if (window.__cloudMesh) { if (window.__cloudMesh.userData.dayCol === undefined) window.__cloudMesh.userData.dayCol = window.__cloudMesh.material.color.getHex(); window.__cloudMesh.material.color.setHex(window.__cloudMesh.userData.dayCol).multiplyScalar(.42); } bloom.strength = .75; bloom.threshold = .55; return; }
  const N = TINY.night = new THREE.Group(); scene.add(N);
  const pos = [], col = [], c = new THREE.Color();   // 창문 불빛: 건물 벽마다 띄엄띄엄 켜진 창
  if (!REAL) for (const b of buildings) { const u = b.userData; if (u.type === 'lab') continue; const n = Math.min(70, Math.round(u.w * u.h * .1));
    for (let i = 0; i < n; i++) { if (Math.random() < .45) continue; const side = Math.random() * 4 | 0, y = rnd(1.5, u.h - 1), t = rnd(-.45, .45);
      const x = side < 2 ? t * u.w : (side === 2 ? .51 : -.51) * u.w, z = side < 2 ? (side ? .51 : -.51) * u.d : t * u.d; pos.push(b.position.x + x, b.position.y - u.h / 2 + y, b.position.z + z);
      c.setHex(Math.random() < .75 ? 0xffc879 : 0x9fd8ff).multiplyScalar(rnd(.7, 1.2)); col.push(c.r, c.g, c.b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  N.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.7, vertexColors: true, map: softTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true })));
  ground.material.color.setScalar(.64); if (window.__cloudMesh) { if (window.__cloudMesh.userData.dayCol === undefined) window.__cloudMesh.userData.dayCol = window.__cloudMesh.material.color.getHex(); window.__cloudMesh.material.color.setHex(window.__cloudMesh.userData.dayCol).multiplyScalar(.42); }
  bloom.strength = .75; bloom.threshold = .55; }
function setDay() { if (!TINY.night) return; TINY.night.visible = false; TINY.night = null;   // 🌅 아침으로 복귀
  hemi.color.set(0xcfe3ff); hemi.groundColor.set(0x6a6f78); hemi.intensity = 1.15; sun.color.set(0xffffff); sun.intensity = 2.2;
  scene.fog.color.set(0xcee1f2); scene.fog.near = 220; scene.fog.far = 1600; if (window.__skyMesh) window.__skyMesh.material.color.set(0xffffff);
  if (typeof VISTA !== 'undefined') VISTA.traverse((o) => { if (o.material && o.material.color && o.userData.dayCol !== undefined) o.material.color.setHex(o.userData.dayCol); });
  ground.material.color.setScalar(1); if (window.__cloudMesh && window.__cloudMesh.userData.dayCol !== undefined) window.__cloudMesh.material.color.setHex(window.__cloudMesh.userData.dayCol);
  bloom.strength = .4; bloom.threshold = .9; }
function setTiny(on) { if (TINY.on === on) return; TINY.on = on; hero.scale.multiplyScalar(on ? TINY.k : 1 / TINY.k); if (on) setNight(); }
/* 🐛 3장 추격전: 감시등에 비치면 경보 → 잉크 벌레 떼가 쫓아와요. 빛 문을 지나면 셔터가 쾅 닫혀 따돌리고, 🏮 등불로 녹이고, 약한 폭발 빔으로 한 줄 지워요 */
const SW = { on: false, n: 0, t: 0, pos: [], vel: [], alive: [], expo: [], mesh: null, door: null, lamp: { on: false, heat: 0, over: 0, cone: null }, eyes: [], alarm: 0, said: 0 };
const SWN = 36;
function swarmInit() { if (SW.mesh) return; const g = new THREE.SphereGeometry(.34, 7, 5); g.scale(1, .6, 1.3);
  SW.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0x140a1e }), SWN);
  { const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SWN * 3), 3)); SW.eyesP = new THREE.Points(eg, new THREE.PointsMaterial({ color: 0xff3a4a, size: .55, map: softTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); SW.eyesP.frustumCulled = false; scene.add(SW.eyesP); }   // 👀 빨간 눈 SW.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); SW.mesh.frustumCulled = false; SW.mesh.count = 0; scene.add(SW.mesh);
  for (let i = 0; i < SWN; i++) { SW.pos.push(new THREE.Vector3()); SW.vel.push(new THREE.Vector3()); SW.alive.push(false); SW.expo.push(0); }
  for (let i = 0; i < 5; i++) {   // 👁 감시등: 바닥을 훑는 둥근 빛. 여기 비치면 경보
    const a = rnd(0, 6.283), r = rnd(25, 70), c = new THREE.Vector3(P.pos.x + Math.cos(a) * r, 0, P.pos.z + Math.sin(a) * r);
    const m = new THREE.Mesh(new THREE.CircleGeometry(3.6, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: softTex, color: 0xff6a6a, transparent: true, opacity: .45, blending: THREE.AdditiveBlending, depthWrite: false }));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.3, 3.4, 26, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xff7a7a, transparent: true, opacity: .07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    scene.add(m, beam); SW.eyes.push({ c, m, beam, ph: rnd(0, 6), R: rnd(6, 14), sp: rnd(.25, .45) }); } }
function swarmAlarm(from) { if (SW.on) return; SW.on = true; SW.t = 0; SW.n = SWN; impact(1); shake = .5; sfx.domain(); say('👁 빨간 감시등에 비쳤다! 잉크 벌레 떼가 몰려와 붙으면 느려져요 — 빛 문으로 달려!', '#ff9a9a');
  const away = _v.copy(P.pos).sub(from).setY(0).normalize();
  for (let i = 0; i < SWN; i++) { SW.alive[i] = true; SW.expo[i] = 0; SW.pos[i].copy(from).add(_v2.set(rnd(-6, 6), 0, rnd(-6, 6))).addScaledVector(away, -rnd(0, 8)); SW.pos[i].y = heightAt(SW.pos[i].x, SW.pos[i].z) + .2; SW.vel[i].set(0, 0, 0); }
  // 🚪 빛 문: 벌레 반대쪽 30m 앞, 건물 없는 곳
  let dp = null; for (let k = 0; k < 24 && !dp; k++) { const a = Math.atan2(away.x, away.z) + rnd(-.9, .9), d = rnd(24, 34), x = clamp(P.pos.x + Math.sin(a) * d, -140, 140), z = clamp(P.pos.z + Math.cos(a) * d, -140, 140);
    if (!buildings.some((b) => Math.abs(b.position.x - x) < b.userData.w / 2 + 3 && Math.abs(b.position.z - z) < b.userData.d / 2 + 3) && heightAt(x, z) > WATER && !(CAVE.on && (caveSolid(x, z) || caveSolid(x + 2.5, z) || caveSolid(x - 2.5, z) || caveSolid(x, z + 2.5) || caveSolid(x, z - 2.5)))) dp = new THREE.Vector3(x, heightAt(x, z), z); }
  if (!dp) dp = P.pos.clone().addScaledVector(away, 28); const yaw = Math.atan2(dp.x - P.pos.x, dp.z - P.pos.z);
  const fr = new THREE.Group(), fm = new THREE.MeshStandardMaterial({ color: 0x3a3f4c, roughness: .5, metalness: .6 }), gm = new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (const sx of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(.35, 3.6, .35), fm); post.position.set(sx * 2.4, 1.8, 0); fr.add(post); }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.2, .4, .4), fm); lintel.position.y = 3.7; fr.add(lintel);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 3.4), gm); glow.position.y = 1.7; fr.add(glow);
  const sh = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.5, .15), new THREE.MeshStandardMaterial({ color: 0x8a909c, roughness: .4, metalness: .8 })); sh.position.y = 5.5; sh.visible = false; fr.add(sh);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, 60, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: .12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); pillar.position.y = 30; fr.add(pillar);
  fr.position.copy(dp); fr.rotation.y = yaw; scene.add(fr); SW.door = { g: fr, sh, glow, pillar, pos: dp, yaw, shut: 0, crossed: false, side: Math.sign(_v.copy(P.pos).sub(dp).dot(_v2.set(Math.sin(yaw), 0, Math.cos(yaw)))) || -1 }; }
function swarmKill(i, big) { if (!SW.alive[i]) return; SW.alive[i] = false; SW.n--; burst(SW.pos[i], big ? 10 : 6, 4, 0x2a2238, .5, 2); spark(SW.pos[i], _v2.set(0, 3, 0), 0xffe08a, .4, -1); }
function swarmLine(o, d, len, w) { if (!SW.on) return; for (let i = 0; i < SWN; i++) { if (!SW.alive[i]) continue; const rel = _v.copy(SW.pos[i]).sub(o), al = rel.dot(d); if (al < 0 || al > len) continue; if (rel.addScaledVector(d, -al).length() < w) swarmKill(i, true); } if (SW.n <= 0) swarmEnd('🐛 떼를 전부 지웠다!'); }
function swarmEnd(msg) { SW.on = false; for (let i = 0; i < SWN; i++) if (SW.alive[i]) { SW.alive[i] = false; burst(SW.pos[i], 4, 3, 0x2a2238, .4); } SW.n = 0; SW.mesh.count = 0; SW.eyesP.geometry.setDrawRange(0, 0); say(msg, '#ffe08a');
  const D = SW.door; if (D) { SW.door = null; setTimeout(() => { scene.remove(D.g); D.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }, 4000); } }
const _swM = new THREE.Matrix4(), _swQ = new THREE.Quaternion(), _swS = new THREE.Vector3(1, 1, 1), _swE = new THREE.Euler();
function updateSwarm(dt) {
  if (!TINY.on) return; swarmInit(); const t = time;
  for (const E of SW.eyes) { const a = t * E.sp + E.ph, x = E.c.x + Math.cos(a) * E.R, z = E.c.z + Math.sin(a * 1.3) * E.R, y = heightAt(x, z);
    E.m.position.set(x, y + .08, z); E.beam.position.set(x, y + 13, z); E.m.material.opacity = SW.on ? .2 : .45 + Math.sin(t * 6) * .08;
    if (!CAVE.on && !SW.on && !climb.cling && Math.hypot(P.pos.x - x, P.pos.z - z) < 3.4 && P.pos.y - y < 4 && !underRubble(P.pos) && P.pos.y > WATER - 1.5) swarmAlarm(_t1.set(x, y, z)); }
  if (!SW.on) { if ((TINY.on || STAGE.on || CAVE.on) && $('lamp').style.display !== 'flex') $('lamp').style.display = 'flex'; updateLamp(dt); return; }
  SW.t += dt; const hide = caveHidden() || underRubble(P.pos) || P.pos.y < WATER - 1.5 || (climb.cling && P.pos.y - heightAt(P.pos.x, P.pos.z) > 4.5), D = SW.door;
  let near = 0, n = 0;
  for (let i = 0; i < SWN; i++) { if (!SW.alive[i]) continue; const p = SW.pos[i], v = SW.vel[i];
    const tg = hide ? _t1.copy(P.pos).add(_v.set(Math.cos(i * 2.4 + t) * 4, 0, Math.sin(i * 2.4 + t) * 4)) : P.pos;   // 숨으면 근처만 맴돌아요
    const want = _t2.copy(tg).sub(p).setY(0); const dd = want.length(); want.normalize().multiplyScalar(6.3 + (i % 5) * .25);
    want.x += Math.sin(t * 7 + i) * 1.6; want.z += Math.cos(t * 6 + i * 1.7) * 1.6; v.lerp(want, Math.min(1, dt * 3));
    const nx = p.x + v.x * dt, nz = p.z + v.z * dt;
    if (D && D.shut > .5) { const side = Math.sign(_v.set(nx - D.pos.x, 0, nz - D.pos.z).dot(_v2.set(Math.sin(D.yaw), 0, Math.cos(D.yaw)))), lat = Math.abs(_v.set(nx - D.pos.x, 0, nz - D.pos.z).dot(_v2.set(Math.cos(D.yaw), 0, -Math.sin(D.yaw)))); if (side !== D.side && lat < 2.6) { swarmKill(i); continue; } }
    if (CAVE.on && caveSolid(nx, nz)) { v.multiplyScalar(-.3); continue; }
    p.x = nx; p.z = nz; p.y = heightAt(p.x, p.z) + .2 + Math.abs(Math.sin(t * 14 + i)) * .12;
    if (!hide && dd < .9 && P.pos.y - p.y < 1.5) near++;
    _swE.set(0, Math.atan2(v.x, v.z), 0); _swQ.setFromEuler(_swE); _swM.compose(p, _swQ, _swS); SW.mesh.setMatrixAt(n++, _swM); }
  SW.mesh.count = n; SW.mesh.instanceMatrix.needsUpdate = true;
  { const ea = SW.eyesP.geometry.attributes.position.array; let k = 0; for (let i = 0; i < SWN; i++) if (SW.alive[i]) { const p = SW.pos[i]; ea[k++] = p.x; ea[k++] = p.y + .22; ea[k++] = p.z; } SW.eyesP.geometry.setDrawRange(0, k / 3); SW.eyesP.geometry.attributes.position.needsUpdate = true; }
  if (near) { P.vel.multiplyScalar(1 - Math.min(.6, near * .08)); SW.bite = (SW.bite || 0) - dt; if (SW.bite < 0) { SW.bite = .45; hurtPlayer(Math.min(12, 2 + near), null, 0); } }
  if (D) { D.glow.material.opacity = .4 + Math.sin(t * 8) * .15;
    const side = Math.sign(_v.copy(P.pos).sub(D.pos).dot(_v2.set(Math.sin(D.yaw), 0, Math.cos(D.yaw)))), lat = Math.abs(_v.copy(P.pos).sub(D.pos).dot(_v2.set(Math.cos(D.yaw), 0, -Math.sin(D.yaw))));
    if (!D.crossed && side !== D.side && lat < 2.4) { D.crossed = true; D.sh.visible = true; D.side = side; sfx.boom(.8); shake = .7; impact(1); say('🚪 쾅! 셔터를 내렸다', '#ffe08a'); }
    if (D.crossed) { D.shut = Math.min(1, D.shut + dt * 4); D.sh.position.y = 5.5 - 3.75 * D.shut; D.glow.visible = D.shut < .9; D.pillar.material.opacity = .12 * (1 - D.shut); if (D.shut >= 1 && !D.done) { D.done = 1; setTimeout(() => SW.on && swarmEnd('🐾 따돌렸다! 다시 조용히 잠입'), 1200); } } }
  if (SW.t > 30) swarmEnd('🐛 떼가 지쳐 흩어졌다');
  updateLamp(dt); if (SW.on && SW.n <= 0) swarmEnd('🐛 떼를 전부 지웠다!'); }
function updateLamp(dt) { const L = SW.lamp, el = $('lamp'); L.over = Math.max(0, L.over - dt);
  const on = L.on && L.over <= 0; if (on) { L.heat += dt / 4; if (L.heat >= 1) { L.over = 3; L.heat = 1; say('🏮 등불 과열 — 잠깐 식혀요', '#ffb070'); } } else L.heat = Math.max(0, L.heat - dt / 3);
  if (!L.cone) { L.cone = new THREE.Mesh(new THREE.ConeGeometry(3.2, 8, 20, 1, true).translate(0, -4, 0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); scene.add(L.cone); }
  L.cone.visible = on && !CAVE.on; el.style.background = L.over > 0 ? '#4a1a1acc' : `linear-gradient(0deg,#ff9a3acc ${L.heat * 100}%,#1a2244cc ${L.heat * 100}%)`;
  if (!on) return; const f = _t3.copy(aimDir()).setY(0).normalize(), o = _t2.copy(P.pos).add(_v.set(0, .5, 0)); L.cone.position.copy(o); L.cone.lookAt(_t1.copy(o).add(f));
  if (!SW.on) return; for (let i = 0; i < SWN; i++) { if (!SW.alive[i]) continue; const rel = _v.copy(SW.pos[i]).sub(o).setY(0), d = rel.length(); if (d > 8 || rel.normalize().dot(f) < .8) { SW.expo[i] = Math.max(0, SW.expo[i] - dt); continue; }
    SW.expo[i] += dt; if (Math.random() < .3) spark(SW.pos[i], _v2.set(0, 2, 0), 0xffe08a, .3, -1); if (SW.expo[i] > .4) swarmKill(i); } }
/* 🕳 지하 세계 (작아진 마법사): 통로로 내려가면 깜깜한 동굴 미로. 등불만이 시야, 거대한 개미 군단·벌레 떼를 피하거나 싸우며 바위 틈에 숨어 마법문까지 (모두 절차 생성, 새 텍스처·모델 0) */
const CAVE_OX = 4000;   // 동굴은 지상에서 멀리 떨어진 곳에 만들어요 (지상 물체가 안 보이게)
const caveIdx = (x, z) => { const i = Math.floor((x - CAVE_OX) / CAVE.T + CAVE.N / 2), j = Math.floor(z / CAVE.T + CAVE.N / 2); return i < 0 || j < 0 || i >= CAVE.N || j >= CAVE.N ? -1 : i * CAVE.N + j; };
const caveSolid = (x, z) => { const k = caveIdx(x, z); return k < 0 || CAVE.grid[k] === 1; };
const caveC = (i, j) => new THREE.Vector3((i - CAVE.N / 2 + .5) * CAVE.T + CAVE_OX, 0, (j - CAVE.N / 2 + .5) * CAVE.T);
function caveH(x, z) { if (CAVE.pit) { const d = Math.hypot(x - CAVE.pit.x, z - CAVE.pit.z); if (d < CAVE.pit.r) return -70 * Math.min(1, (CAVE.pit.r - d) / 2.2) ; } return Math.sin(x * .35) * Math.cos(z * .3) * .18; }
function caveLOS(a, b) { const n = Math.ceil(a.distanceTo(b) / 1.2); for (let k = 1; k < n; k++) { const t = k / n; if (caveSolid(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false; } return true; }
function collideCave() { if (!CAVE.on) return false; const r = .45, p = P.pos; let hit = false;
  for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const cx = (Math.floor((p.x - CAVE_OX) / CAVE.T + CAVE.N / 2) + di), cz = (Math.floor(p.z / CAVE.T + CAVE.N / 2) + dj); if (cx >= 0 && cz >= 0 && cx < CAVE.N && cz < CAVE.N && CAVE.grid[cx * CAVE.N + cz] !== 1) continue;
    const x0 = (cx - CAVE.N / 2) * CAVE.T + CAVE_OX, z0 = (cz - CAVE.N / 2) * CAVE.T, qx = clamp(p.x, x0, x0 + CAVE.T), qz = clamp(p.z, z0, z0 + CAVE.T), dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz);
    if (d < r) { if (d < 1e-4) { p.x += r; } else { p.x = qx + dx / d * r; p.z = qz + dz / d * r; } hit = true; } }
  if (!CAVE.hid) for (const h of CAVE.hides) if (h.pl && Math.abs(h.p.x - p.x) < 3 && Math.abs(h.p.z - p.z) < 3) for (const q of h.pl) { const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz); if (d < 1.05 && d > 1e-3) { p.x = q.x + dx / d * 1.05; p.z = q.z + dz / d * 1.05; } }   // 틈 양옆 바위기둥
  if (CAVE.dress) for (const q of CAVE.dress.cols) { const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz), R = q.r + .4; if (d < R && d > 1e-3) { p.x = q.x + dx / d * R; p.z = q.z + dz / d * R; hit = true; } }   // 유적 기둥·화로
  return hit; }
function mergeGeos(list) { const pos = [], nor = []; for (const [geo, m] of list) { const g = geo.index ? geo.toNonIndexed() : geo; g.applyMatrix4(m); g.computeVertexNormals(); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return out; }
const _cm = new THREE.Matrix4(), _cq = new THREE.Quaternion(), _ce = new THREE.Euler(), _cs = new THREE.Vector3(), _cc = new THREE.Color();
const M4 = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
function antGeos(lo) {   // 🐜 개미 몸·다리 한 쌍 (동굴 개미, 개미왕의 군대가 같이 써요)
  if (REAL) return [REAL.antBody(lo), REAL.antLeg(lo)]; const sp = new THREE.SphereGeometry(1, 8, 6);
  return [mergeGeos([[sp, M4(0, .55, .75, .32, .28, .34)], [sp, M4(0, .6, .25, .22, .2, .32)], [sp, M4(0, .7, -.45, .42, .36, .55)], [new THREE.ConeGeometry(.05, .35, 4), M4(.12, .5, 1.08, 1, 1, 1, Math.PI / 2, 0, -.4)], [new THREE.ConeGeometry(.05, .35, 4), M4(-.12, .5, 1.08, 1, 1, 1, Math.PI / 2, 0, .4)],
    [new THREE.CylinderGeometry(.015, .02, .6, 3), M4(.12, .95, .9, 1, 1, 1, .9, 0, -.4)], [new THREE.CylinderGeometry(.015, .02, .6, 3), M4(-.12, .95, .9, 1, 1, 1, .9, 0, .4)]]),
    mergeGeos([[new THREE.CylinderGeometry(.03, .025, .7, 4), M4(.38, .45, 0, 1, 1, 1, 0, 0, -1.0)], [new THREE.CylinderGeometry(.03, .025, .7, 4), M4(-.38, .45, 0, 1, 1, 1, 0, 0, 1.0)]])];
}
function caveBuild() {
  const N = CAVE.N, G = new Uint8Array(N * N).fill(1), st = [[1, 1]]; G[1 * N + 1] = 0;
  while (st.length) { const [i, j] = st[st.length - 1], nb = [[2, 0], [-2, 0], [0, 2], [0, -2]].filter(([a, b]) => { const x = i + a, y = j + b; return x > 0 && y > 0 && x < N - 1 && y < N - 1 && G[x * N + y]; });
    if (!nb.length) { st.pop(); continue; } const [a, b] = nb[Math.random() * nb.length | 0]; G[(i + a / 2) * N + j + b / 2] = 0; G[(i + a) * N + j + b] = 0; st.push([i + a, j + b]); }
  for (let k = 0; k < 110; k++) { const i = 1 + (Math.random() * (N - 2) | 0), j = 1 + (Math.random() * (N - 2) | 0); G[i * N + j] = 0; }   // 고리길 (막다른 길만 있지 않게)
  const rooms = []; for (let k = 0; k < 8; k++) { const i = 3 + (Math.random() * (N - 6) | 0), j = 3 + (Math.random() * (N - 6) | 0); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) G[(i + a) * N + j + b] = 0; rooms.push([i, j]); }   // 넓은 방 (개미 둥지)
  CAVE.grid = G; const dist = new Int32Array(N * N).fill(-1), prevC = new Int32Array(N * N).fill(-1), q = [[1, 1]]; dist[N + 1] = 0; let far = [1, 1];
  while (q.length) { const [i, j] = q.shift(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, y = j + b, k = x * N + y; if (G[k] || dist[k] >= 0) continue; dist[k] = dist[i * N + j] + 1; prevC[k] = i * N + j; if (dist[k] > dist[far[0] * N + far[1]]) far = [x, y]; q.push([x, y]); } }
  // 👑 큰 던전: 가장 먼 곳 둘레 5×5칸(약 32m)을 통째로 열어 개미왕과 싸우는 한 곳으로 만들어요. 마법문도 이 던전 안에 있어요
  const ai = clamp(far[0], 3, N - 4), aj = clamp(far[1], 3, N - 4);
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) G[(ai + a) * N + aj + b] = 0;
  CAVE.arena = { i: ai, j: aj, c: caveC(ai, aj), r: CAVE.T * 2.5 }; CAVE.pit = { x: CAVE.arena.c.x, z: CAVE.arena.c.z, r: CAVE.T * 1.15 };   // 🕳 개미왕의 자리 = 낭떠러지
  CAVE.start = caveC(1, 1); const g = CAVE.g = new THREE.Group(); scene.add(g); const OXV = new THREE.Vector3(CAVE_OX, 0, 0);
  // 벽: 길과 맞닿은 바위만 그려요 (인스턴스 2개 = 그리기 2번)
  const edge = []; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (G[i * N + j] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const x = i + a, y = j + b; return x >= 0 && y >= 0 && x < N && y < N && !G[x * N + y]; })) edge.push([i, j]);
  const rockM = new THREE.MeshStandardMaterial({ color: 0x77634e, roughness: .95, flatShading: true }), blk = new THREE.InstancedMesh(new THREE.BoxGeometry(CAVE.T, 8.6, CAVE.T), rockM, edge.length), lump = new THREE.InstancedMesh(RK(1, isTouch ? 1 : 2), rockM, edge.length * 3);
  if (REAL) { rockM.color.set(0x8a7460); REAL.k(rockM, 'caveLump'); blk.geometry = new THREE.BoxGeometry(CAVE.T, 8.6, CAVE.T, isTouch ? 5 : 8, isTouch ? 6 : 9, isTouch ? 5 : 8); blk.material = REAL.std('cave', 0x8a7460); }
  CAVE.wallBlk = blk; CAVE.wallLump = lump; CAVE.wallIdx = new Map(edge.map(([i, j], n) => [i * N + j, n]));
  edge.forEach(([i, j], n) => { const c = caveC(i, j); blk.setMatrixAt(n, M4(c.x, 3.9, c.z)); for (let k = 0; k < 3; k++) lump.setMatrixAt(n * 3 + k, M4(c.x + rnd(-2.6, 2.6), rnd(.3, 5), c.z + rnd(-2.6, 2.6), rnd(1, 2.2), rnd(.8, 1.8), rnd(1, 2.2), rnd(0, 3), rnd(0, 3), 0)); });
  g.add(blk, lump);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(N * CAVE.T, N * CAVE.T, 60, 60).rotateX(-Math.PI / 2).translate(CAVE_OX, 0, 0), new THREE.MeshStandardMaterial({ color: 0x5d4c3a, roughness: 1, flatShading: true }));
  { const pa = floor.geometry.attributes.position.array; for (let i = 0; i < pa.length; i += 3) pa[i + 1] = caveH(pa[i], pa[i + 2]); floor.geometry.computeVertexNormals(); } if (REAL) { floor.material.color.set(0x6e5a46); REAL.k(floor.material, 'caveFloor'); } g.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(N * CAVE.T, N * CAVE.T).rotateX(Math.PI / 2).translate(CAVE_OX, 0, 0), new THREE.MeshStandardMaterial({ color: 0x33291f, roughness: 1 })); ceil.position.y = 8.2; g.add(ceil);
  if (REAL) { ceil.geometry = new THREE.PlaneGeometry(N * CAVE.T, N * CAVE.T, isTouch ? 60 : 110, isTouch ? 60 : 110).rotateX(Math.PI / 2).translate(CAVE_OX, 0, 0); ceil.material = REAL.std('caveCeil', 0x5a4a3c);
    const SM_ = []; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (!G[i * N + j]) for (let k = 0; k < (isTouch ? 2 : 4); k++) { const c = caveC(i, j), h = rnd(.5, 2.1); SM_.push(M4(c.x + rnd(-3, 3), 8.3 - h * .5, c.z + rnd(-3, 3), h * .22, h, h * .22, Math.PI + rnd(-.08, .08), rnd(0, 6), rnd(-.08, .08))); }   // 종유석
    const st_ = new THREE.InstancedMesh(REAL.displace(new THREE.ConeGeometry(1, 1, 9, 6), .28, 2.2), rockM, SM_.length); SM_.forEach((m, i) => st_.setMatrixAt(i, m)); g.add(st_); }
  // 💎 천장 보라 다이아: 은은하게 빛나고, 마법문으로 가는 최단 길 위에서는 크고 밝게 — 길 찾기 힌트 (인스턴스 1개)
  { const pathSet = new Set(); for (let k = far[0] * N + far[1]; k >= 0; k = prevC[k]) pathSet.add(k);   // 입구→마법문 한 줄 길
    const cells = []; for (let i = 1; i < N - 1; i++) for (let j = 1; j < N - 1; j++) if (!G[i * N + j]) cells.push([i, j]);
    const diaM = new THREE.MeshBasicMaterial({ color: 0x8a5cff, transparent: true, opacity: .8, fog: false });
    const dia = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.32, 0), diaM, cells.length); dia.frustumCulled = false;
    CAVE.pathCells = [];
    cells.forEach(([i, j], n) => { const c = caveC(i, j), onPath = pathSet.has(i * N + j), hsh = ((i * 37 + j * 17) % 10) / 10;
      if (onPath) CAVE.pathCells.push(c);
      const sc = onPath ? 1.25 + hsh * .5 : .45 + hsh * .45;
      dia.setMatrixAt(n, M4(c.x + (hsh - .5) * 2, 7.7 - sc * .25, c.z + ((hsh * 7) % 1 - .5) * 2, sc * .7, sc * 1.7, sc * .7, 0, hsh * 3, 0)); });
    dia.instanceMatrix.needsUpdate = true; g.add(dia); CAVE.dia = dia; CAVE.diaM = diaM; }
  // 빛나는 버섯·수정: 깜깜한 동굴의 길잡이
  const MU_ = [];
  for (let k = 0; k < 60; k++) { const i = 1 + (Math.random() * (N - 2) | 0), j = 1 + (Math.random() * (N - 2) | 0); if (G[i * N + j]) continue; const c = caveC(i, j).add(_v.set(rnd(-2, 2), 0, rnd(-2, 2)));
    if (REAL) { MU_.push([c.x, c.z, Math.random() < .6 ? 0x2affc0 : 0x7a6aff]); continue; }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: Math.random() < .6 ? 0x3affc8 : 0x8a7aff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.setScalar(rnd(1.1, 2)); s.position.set(c.x, .35, c.z); g.add(s); }
  if (REAL) { const cap = new THREE.LatheGeometry([[0, .34], [.10, .33], [.20, .27], [.27, .16], [.28, .09], [.24, .08], [.05, .13], [0, .13]].map(([x, y]) => new THREE.Vector2(x, y)), 16), stem = new THREE.CylinderGeometry(.035, .055, .26, 8).translate(0, .02, 0), n = MU_.length * 4, mk = (geo, em) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .45 }), n); m.material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += vColor * ${em};`); }; g.add(m); return m; };   // 🍄 빛나는 버섯 무리
    const A_ = mk(cap, '1.5'), B_ = mk(stem, '.35'), col = new THREE.Color(), P_ = [], C_ = []; let q = 0; for (const [x, z, h] of MU_) { col.setHex(h); for (let k = 0; k < 4; k++) { const s = rnd(.5, 1.5), m = M4(x + rnd(-.6, .6), .16 * s, z + rnd(-.6, .6), s, s * rnd(.9, 1.4), s, rnd(-.2, .2), rnd(0, 6), rnd(-.2, .2)); A_.setMatrixAt(q, m); B_.setMatrixAt(q, m); A_.setColorAt(q, col); B_.setColorAt(q, col); q++; } P_.push(x, .75, z); C_.push(col.r, col.g, col.b); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(P_, 3)); pg.setAttribute('color', new THREE.Float32BufferAttribute(C_, 3)); g.add(new THREE.Points(pg, new THREE.PointsMaterial({ size: 3.4, map: softTex, vertexColors: true, transparent: true, opacity: .26, depthWrite: false, blending: THREE.AdditiveBlending }))); }
  // 🪨 바위 틈 (숨는 곳): 막다른 길 끝
  for (let i = 1; i < N - 1; i++) for (let j = 1; j < N - 1; j++) { if (G[i * N + j]) continue; const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => !G[(i + a) * N + j + b]); if (open.length !== 1 || (i === 1 && j === 1)) continue;
    const c = caveC(i, j), arch = new THREE.Group(); for (const s of [-1, 1]) { const r = new THREE.Mesh(RK(1.1), rockM); r.position.set(s * 1.1, .9, 0); r.scale.set(.8, 1.4, .9); arch.add(r); }
    const top = new THREE.Mesh(RK(1.3), rockM); top.position.y = 2.2; top.scale.set(1.6, .6, 1); arch.add(top); arch.position.copy(c); arch.rotation.y = Math.atan2(open[0][0], open[0][1]); g.add(arch); CAVE.hides.push({ p: c, r: 1.3, n: new THREE.Vector3(open[0][0], 0, open[0][1]), at: c.clone() }); }
  { const crackM = new THREE.MeshBasicMaterial({ color: 0x050308 }), glowM = new THREE.MeshBasicMaterial({ color: 0x8a6aff, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false }), PL = []; let n = 0;   // 🧱 벽 사이 깨진 틈: 🙈 숨기 버튼으로 들어가 마법군사가 지나가길 기다려요
    const addCrack = (i, j, a, b) => { const c = caveC(i, j), nm = new THREE.Vector3(a, 0, b), face = c.clone().addScaledVector(nm, CAVE.T / 2); if (CAVE.pit && Math.hypot(face.x - CAVE.pit.x, face.z - CAVE.pit.z) < CAVE.pit.r + 4) return false; if (CAVE.hides.some((h) => h.p.distanceTo(face) < 5)) return false;
      const cr = new THREE.Group(), slit = new THREE.Mesh(REAL ? (CAVE.slitG ||= REAL.displace(new THREE.SphereGeometry(1, 22, 16).scale(.86, 1.95, .30), .16, 1.6)) : new THREE.BoxGeometry(1.5, 3.3, .5), crackM); slit.position.y = REAL ? 1.55 : 1.65; cr.add(slit); if (REAL) { const e = new THREE.Sprite(CAVE.slitM ||= new THREE.SpriteMaterial({ map: softTex, color: 0x7a5aff, transparent: true, opacity: .09, blending: THREE.AdditiveBlending, depthWrite: false })); e.scale.set(3, 4.6, 1); e.position.set(0, 1.7, .75); cr.add(e); } else for (const sx of [-.8, .8]) { const e = new THREE.Mesh(new THREE.BoxGeometry(.05, 3.1, .56), glowM); e.position.set(sx, 1.6, .06); cr.add(e); }
      cr.position.copy(face).addScaledVector(nm, REAL ? .42 : .2); cr.rotation.y = Math.atan2(a, b); g.add(cr); const tx = -b, tz = a, pl = [-1, 1].map((q) => ({ x: face.x + a * .75 + tx * q * 1.45, z: face.z + b * .75 + tz * q * 1.45 })); pl.forEach((q) => PL.push(M4(q.x, 1.5, q.z, .78, 2.35, .95, 0, rnd(0, 6), rnd(-.08, .08))));
      CAVE.hides.push({ p: face.clone().addScaledVector(nm, .95), at: face.clone().addScaledVector(nm, .62), n: nm, r: 1.3, crack: 1, pl }); n++; return true; };
    { const rt = cavePath(CAVE.start, CAVE.pit); for (let k = 2; k < rt.length - 1; k++) { if (k % 3 !== 2) continue; const i = Math.round((rt[k].x - CAVE_OX) / CAVE.T + N / 2 - .5), j = Math.round(rt[k].z / CAVE.T + N / 2 - .5), ds = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => { const x = i + a, y = j + b; return x >= 0 && y >= 0 && x < N && y < N && G[x * N + y]; }); for (const [a, b] of ds) if (addCrack(i + a, j + b, -a, -b)) break; } }   // 낭떠러지로 가는 길 3칸마다 하나
    for (let t = 0; t < 700 && n < 44; t++) { const i = 1 + (Math.random() * (N - 2) | 0), j = 1 + (Math.random() * (N - 2) | 0); if (!G[i * N + j]) continue; const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => !G[(i + a) * N + j + b]); if (!dirs.length) continue; const [a, b] = dirs[Math.random() * dirs.length | 0]; addCrack(i, j, a, b); }
    const pm = new THREE.InstancedMesh(RK(1, isTouch ? 1 : 2), rockM, PL.length); PL.forEach((m, i) => pm.setMatrixAt(i, m)); g.add(pm); }
  if (CAVE.pit) { const pg = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xff3a1a, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false })); pg.scale.setScalar(CAVE.pit.r * 3); pg.position.set(CAVE.pit.x, -30, CAVE.pit.z); g.add(pg);
    for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283, r = new THREE.Mesh(RK(rnd(.6, 1.3)), rockM); r.position.set(CAVE.pit.x + Math.cos(a) * (CAVE.pit.r + .6), rnd(0, .4), CAVE.pit.z + Math.sin(a) * (CAVE.pit.r + .6)); g.add(r); } }
  // 🌀 마법문
  { const c = new THREE.Vector3(CAVE.arena.c.x + Math.sign(far[0] - CAVE.arena.i || 1) * CAVE.arena.r * .68, 0, CAVE.arena.c.z + Math.sign(far[1] - CAVE.arena.j || 1) * CAVE.arena.r * .68), gg = new THREE.Group();   // 마법문은 던전 안쪽 가장자리에 const ring = new THREE.Mesh(new THREE.TorusGeometry(1.8, .18, 8, 40), new THREE.MeshBasicMaterial({ color: 0xb08aff })); ring.position.y = 2.2; gg.add(ring);
    const sw = new THREE.Mesh(new THREE.CircleGeometry(1.7, 32), new THREE.MeshBasicMaterial({ map: MAGIC_TEX[1] || magicTex, color: 0x9a7aff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); sw.position.y = 2.2; gg.add(sw);
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0x8a6aff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); gl.scale.setScalar(9); gl.position.y = 2.2; gg.add(gl);
    gg.position.copy(c); gg.rotation.y = rnd(0, 6); g.add(gg); CAVE.gate = { g: gg, sw, p: c }; }
  if (CAVE.pit) { const rt = cavePath(CAVE.start, CAVE.pit); CAVE.dress = RUINS.dressCave({ g, N, G, T: CAVE.T, OX: CAVE_OX, caveC, path: rt.length > 2 ? rt : [CAVE.start.clone(), new THREE.Vector3(CAVE.pit.x, 0, CAVE.pit.z)], rooms, pit: CAVE.pit, pitR: CAVE.pit.r, mush: MU_ }); }   // 🏛️ 유적 아치·수정·달빛·용암 낭떠러지
  // 👑 던전 표시: 바닥 큰 링 + 모서리 기둥 4개 + 보라 빛 (새 텍스처·모델 0)
  { const ac = CAVE.arena.c, rc = document.createElement('canvas'); rc.width = rc.height = 512; { const x = rc.getContext('2d'); x.translate(256, 256); x.strokeStyle = x.fillStyle = '#fff'; x.lineCap = 'round'; x.lineWidth = 1.6; for (const q of [250, 214]) { x.beginPath(); x.arc(0, 0, q, 0, 6.3); x.stroke(); }
      for (let i = 0; i < 40; i++) { x.save(); x.rotate(i / 40 * 6.2832); x.translate(0, -232); x.lineWidth = 2.4; x.globalAlpha = .55 + (i * 7 % 5) * .1; x.beginPath(); if (i % 5 === 0) { x.moveTo(0, -11); x.lineTo(8, 0); x.lineTo(0, 11); x.lineTo(-8, 0); x.closePath(); } else { let a = 0, b = 0; for (let k = 0; k < 4; k++) { const u = ((i * 13 + k * 29) % 13) - 6, v = ((i * 17 + k * 11) % 17) - 8; k ? x.lineTo(u, v) : x.moveTo(u, v); a = u; b = v; } } x.stroke(); x.restore(); } }
    const rt = new THREE.CanvasTexture(rc); rt.anisotropy = 4; const ring = new THREE.Mesh(new THREE.RingGeometry(CAVE.arena.r * .80, CAVE.arena.r, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: rt, color: 0xff8a3a, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false }));   // 바닥에 새긴 룬 고리
    ring.position.set(ac.x, .12, ac.z); g.add(ring); CAVE.arena.ring = ring;
    for (const [sx, sz] of [[-1,-1],[1,-1],[-1,1],[1,1]]) { const pil = new THREE.Mesh(new THREE.CylinderGeometry(.7, .95, 8.2, 7), rockM); pil.position.set(ac.x + sx * CAVE.arena.r * .92, 4.1, ac.z + sz * CAVE.arena.r * .92); g.add(pil);
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xff9a40, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); gl.scale.setScalar(4.5); gl.position.set(pil.position.x, 6.8, pil.position.z); g.add(gl); } }
  // 🐜 거대 개미: 몸(머리·가슴·배·큰턱·더듬이)을 한 덩어리로, 다리는 따로 인스턴스 (그리기 2번)
  const shell = new THREE.MeshStandardMaterial({ color: 0x5a1e12, roughness: .35, metalness: .25, flatShading: true }); if (REAL) REAL.k(shell, 'chitin');
  const [body, leg] = antGeos(false);
  const NA = 26; CAVE.antB = new THREE.InstancedMesh(body, shell, NA); CAVE.antL = new THREE.InstancedMesh(leg, shell, NA * 3); CAVE.antB.frustumCulled = CAVE.antL.frustumCulled = false; for (let i = 0; i < NA; i++) CAVE.antB.setColorAt(i, _cc.setRGB(1, 1, 1)); g.add(CAVE.antB, CAVE.antL);   // 🔥 몸 색은 불탈 때 주황으로 달아올라요
  const eyeG = new THREE.BufferGeometry(); eyeG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NA * 3), 3)); CAVE.antE = new THREE.Points(eyeG, new THREE.PointsMaterial({ color: 0xffb040, size: .35, map: softTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); CAVE.antE.frustumCulled = false; g.add(CAVE.antE);
  let n = 0; for (const [ri, rj] of rooms) { if (Math.hypot(ri - 1, rj - 1) < 5) continue; const home = caveC(ri, rj); for (let k = 0; k < 6 && n < NA; k++, n++) CAVE.ants.push({ p: home.clone().add(_v.set(rnd(-3, 3), 0, rnd(-3, 3))), v: new THREE.Vector3(), home, yaw: rnd(0, 6), st: 'patrol', hp: 3, t: rnd(0, 5), wt: 0, last: new THREE.Vector3(), lost: 0, bite: 0, scared: 0, ph: rnd(0, 6) }); }
  // 👑 개미보스: 방마다 중간중간 큰 개미 (크기 2.3배, 체력 많음)
  CAVE.ants.forEach((a, i) => { if (i % 8 === 3) { a.boss = 1; a.hp = 16; } a.slow = 0; a.burn = 0; a.burnT = 0; a.smokeT = 0; });
  { const st = CAVE.ants[0]; if (st) { st.stalker = 1; st.king = 1; st.boss = 1; st.hp = 48; st.home.copy(CAVE.arena.c); st.p.copy(CAVE.arena.c); st.path = []; st.pi = 0; st.repath = 0; CAVE.stalker = st; } for (const a of CAVE.ants) if (!a.king) { a.boss = 0; a.hp = 0; } }   // 👑 동굴 안에는 개미왕 한 마리만 — 큰 던전에서 기다려요. 나머지는 전부 제거
  // 🥚 벌레 알 둥지: 밟으면 잉크 벌레 떼가 깨어나요
  for (let k = 0; k < 3; k++) { let c = null; for (let t = 0; t < 40 && !c; t++) { const i = 1 + (Math.random() * (N - 2) | 0), j = 1 + (Math.random() * (N - 2) | 0); if (!G[i * N + j] && Math.hypot(i - 1, j - 1) > 6) c = caveC(i, j); } if (!c) continue;
    const nest = new THREE.Group(); for (let e = 0; e < 7; e++) { const m = new THREE.Mesh(new THREE.SphereGeometry(.22, 6, 5), new THREE.MeshStandardMaterial({ color: 0x2a1f3a, roughness: .3, emissive: 0x200a30 })); m.position.set(rnd(-.7, .7), .2, rnd(-.7, .7)); m.scale.y = 1.3; nest.add(m); }
    nest.position.copy(c); g.add(nest); CAVE.nests.push({ p: c, g: nest, used: false }); }
}
function caveEnter() { if (CAVE.on) return; if (NET.guest && !applying) { NET.ask('cave'); return; } if (UW.on) { UW.on = false; scene.fog.color.copy(UW.c); scene.fog.near = UW.n; scene.fog.far = UW.f; } CAVE.on = true; if (!CAVE.g) withSeed(WORLD_SEED + 99, caveBuild); CAVE.g.visible = true; CAVE.done = false; CAVE.hush = false; CAVE.antSndT = 0; CAVE.antCryT = 4;
  CAVE.stash = buildings.splice(0); CAVE.stash.forEach((b) => (b.visible = false)); clearEnemies(); clearPursuers(); STAGE.pursT = 2.5; STAGE.on = true; STAGE.phase = 'cave'; CAVE.arenaSaid = 0;
  CAVE.hidden = [ground, window.__skyMesh, window.__cloudMesh, VISTA, TINY.night, typeof water !== 'undefined' ? water : null, ...rubble.map((r) => r.g)].filter(Boolean); CAVE.hidden.forEach((o) => (o.visible = false));
  SW.eyes.forEach((E) => { E.m.visible = E.beam.visible = false; }); if (SW.on) swarmEnd('');
  CAVE.prev = { hc: hemi.intensity, si: sun.intensity, fc: scene.fog.color.getHex(), fn: scene.fog.near, ff: scene.fog.far, bg: scene.background };
  sun.castShadow = false; hemi.intensity = .55; sun.intensity = .25; scene.fog.color.set(0x241c33); scene.fog.near = 10; scene.fog.far = 72; scene.background = new THREE.Color(0x241c33);
  if (!CAVE.light) { CAVE.light = new THREE.PointLight(0xffc98a, 14, 13, 1.4); CAVE.spot = new THREE.SpotLight(0xffd9a0, 0, 24, .5, .6, 1.2); scene.add(CAVE.light, CAVE.spot, CAVE.spot.target); }
  STAGE.letters = 0; STAGE.t = 0; STAGE.chSaid = 0; STAGE.pk = 0; STAGE.wave = 0; STAGE.frontT = -99; CAVE.cp = null; CAVE.caught = false; STAGE.pursT = 4.5; CAVE.hid = null; caveReset(); if (CAVE.stalker) CAVE.stalker.hp = 0; if (CAVE.gate) { CAVE.gate.g.visible = false; CAVE.gate = null; } KW.prevFp = fp; viewMode(true); P.pos.copy(CAVE.start).setY(.3); { const c = CAVE.pit && cavePath(P.pos, CAVE.pit)[1]; if (c) { P.yaw = Math.atan2(P.pos.x - c.x, P.pos.z - c.z); P.pitch = 0; } }   /* 갈 길을 보고 시작 */ P.vel.set(0, 0, 0); impact(1); say('🕳 추격전 — 마법군단이 끝없이 쫓아온다! 보라 다이아를 따라 🕳낭떠러지까지 달려라. 따돌린 뒤 벽 틈에서 🙈숨기', '#cfb8ff'); }
function caveExit(win) { if (!CAVE.on) return; CAVE.on = false; if (KW.prevFp !== null) { viewMode(KW.prevFp); KW.prevFp = null; } CAVE.hush = false; CAVE.hid = null; if ($('hideb')) $('hideb').style.display = 'none'; clearPursuers(); endStealth(); CAVE.g.visible = false; CAVE.stash.forEach((b) => { b.visible = true; buildings.push(b); }); CAVE.hidden.forEach((o) => (o.visible = true)); SW.eyes.forEach((E) => { E.m.visible = E.beam.visible = true; });
  sun.castShadow = true; const p = CAVE.prev; hemi.intensity = p.hc; sun.intensity = p.si; scene.fog.color.setHex(p.fc); scene.fog.near = p.fn; scene.fog.far = p.ff; scene.background = p.bg; CAVE.light.intensity = 0; CAVE.spot.intensity = 0;
  if (SW.on) swarmEnd(''); if (CAVE.hole) P.pos.copy(CAVE.hole.p).add(_v.set(3, .5, 3)); P.vel.set(0, 0, 0);
  if (win) { impact(2); try { LS.set('pots_cave', '1'); } catch (_) {} stageCaveClear(); } }
const caveHidden = () => CAVE.on && !!CAVE.hid && !CAVE.hid.seen;   // 🙈 숨기 버튼으로 틈에 들어가 있을 때만 (들킨 채 들어가면 소용없어요)
function caveHit(at, R, dmg) { if (!CAVE.on) return; for (const a of CAVE.ants) { if (a.hp <= 0) continue; if (Math.hypot(a.p.x - at.x, a.p.z - at.z) < R + (a.king ? 2.4 : a.boss ? 1.6 : .7)) antHurt(a, dmg); }
  for (let i = STAGE.purs.length - 1; i >= 0; i--) { const q = STAGE.purs[i]; if (Math.hypot(q.p.x - at.x, q.p.z - at.z) < R + .7) pursHurt(i, dmg); } }
function caveLine(o, d, len, w) { if (!CAVE.on) return; for (const a of CAVE.ants) { if (a.hp <= 0) continue; const rel = _v.copy(a.p).add(_v2.set(0, .6, 0)).sub(o), al = rel.dot(d); if (al < 0 || al > len) continue; if (rel.addScaledVector(d, -al).length() < w + (a.king ? 1.8 : a.boss ? 1.2 : .5)) antHurt(a, 1.5); }
  for (let i = STAGE.purs.length - 1; i >= 0; i--) { const q = STAGE.purs[i], rel = _v.copy(q.p).add(_v2.set(0, 1, 0)).sub(o), al = rel.dot(d); if (al < 0 || al > len) continue; if (rel.addScaledVector(d, -al).length() < w + .6) pursHurt(i, 1.5); } }
function caveWallBreak(o, d, maxLen, big) { if (!CAVE.on || !CAVE.grid) return 0;   // ⚡ 폭발 빔으로 동굴 벽 부수기 (가장자리 벽은 못 부숨)
  for (let t = 1; t < maxLen; t += .4) { const x = o.x + d.x * t, z = o.z + d.z * t, k = caveIdx(x, z); if (k < 0) return 0; if (CAVE.grid[k] !== 1) continue;
    const i = k / CAVE.N | 0, j = k % CAVE.N; if (i < 1 || j < 1 || i >= CAVE.N - 1 || j >= CAVE.N - 1) return t;
    const cells = big ? [[0,0],[1,0],[-1,0],[0,1],[0,-1]] : [[0,0]]; let broke = 0;
    for (const [a, b] of cells) { const ii = i + a, jj = j + b; if (ii < 1 || jj < 1 || ii >= CAVE.N - 1 || jj >= CAVE.N - 1 || CAVE.grid[ii * CAVE.N + jj] !== 1) continue;
      CAVE.grid[ii * CAVE.N + jj] = 0; broke++; const n = CAVE.wallIdx && CAVE.wallIdx.get(ii * CAVE.N + jj);
      if (n !== undefined) { CAVE.wallBlk.setMatrixAt(n, M4(0, -60, 0, .001, .001, .001)); for (let q = 0; q < 3; q++) CAVE.wallLump.setMatrixAt(n * 3 + q, M4(0, -60, 0, .001, .001, .001)); } }
    if (broke) { CAVE.wallBlk.instanceMatrix.needsUpdate = true; CAVE.wallLump.instanceMatrix.needsUpdate = true;
      const c = caveC(i, j); burst(_t1.copy(c).setY(2.4), big ? 90 : 55, big ? 13 : 9, 0x77634e, .7, 5); burst(_t1.copy(c).setY(2.4), 30, 7, 0x8fe6ff, .45);
      sfx.crumble(); shake = Math.max(shake, big ? .55 : .35); impact(big ? 2 : 1); caveNoise(16);
      if (time - (CAVE.brokeSaid || 0) > 6) { CAVE.brokeSaid = time; say('⚡ 벽을 부쉈다! 새 길이 열렸어요', '#bfe8ff'); } }
    return t; }
  return 0; }
function antHurt(a, d) { const wasBurn = (a.burn || 0) > 0; a.hp -= d; a.slow = Math.max(a.slow || 0, a.stalker ? 2.6 : 1.8); a.burn = Math.max(a.burn || 0, a.boss || a.stalker ? 3.4 : 2.6); a.st = 'chase'; a.last.copy(P.pos); a.lost = 0;   // 🔥 공격하면 개미 몸에 불이 붙어요 (다시 맞으면 불이 이어져요)
  if (a.stalker && a.hp > 0 && time - (CAVE.slowSaid || 0) > 8) { CAVE.slowSaid = time; say('🐜 공격이 개미왕을 늦췄다 — 지금 몰아쳐라!', '#ffb080'); }
  else if (!wasBurn && a.hp > 0 && !CAVE.burnSaid) { CAVE.burnSaid = 1; say('🔥 개미가 불탄다! 계속 공격하면 쓰러져요', '#ffb070'); }
  const asc = a.king ? 3.1 : a.boss ? 2.3 : 1; burst(_t1.copy(a.p).add(_v.set(0, .7 * asc, 0)), a.boss ? 26 : 14, 4.5, 0xff8a1e, .5, -1.5); burst(_t1.copy(a.p).add(_v.set(0, .85 * asc, 0)), a.boss ? 14 : 8, 3, 0xffd23c, .45, -2.5);
  if (!wasBurn) { puff(_t1.copy(a.p).add(_v.set(0, 1 * asc, 0)), 1.7 * asc, 0xb34a08, .4, true); sfx.fire(); }
  if (a.hp <= 0) { burst(_t1.copy(a.p).add(_v.set(0, .6 * asc, 0)), a.boss ? 90 : 34, a.boss ? 11 : 7, 0xff6a12, .7, 2); burst(_t1.copy(a.p).add(_v.set(0, .9 * asc, 0)), a.boss ? 40 : 18, 5, 0xffd23c, .6, -2); for (let k = 0; k < (a.boss ? 4 : 2); k++) puff(_t1.copy(a.p).add(_v.set(rnd(-.6, .6) * asc, (1 + k * .45) * asc, rnd(-.6, .6) * asc)), (1.5 + k * .5) * asc, k ? 0x2e2622 : 0xb34a08, 1.1 + k * .3, !k);
    a.burn = 0; sfx.crumble(); if (a.boss) { impact(2); shake = Math.max(shake, .5); say(a.king ? '👑 개미왕을 쓰러뜨렸다 — 🌀 마법문이 개방됐다! 미니맵 따라 탈출해라' : '👑 개미보스를 쓰러뜨렸다!', '#ffb070'); } } }
function pursHurt(i, d) { const q = STAGE.purs[i]; if (!q) return; q.hp -= d; q.last.copy(P.pos); q.lost = 0; q.st = 'hunt'; q.wait = 0; q.repath = 0; burst(_t1.copy(q.p).add(_v.set(0, 1.2, 0)), 14, 5, 0xff6a7a, .4);
  if (q.hp <= 0) { burst(_t1.copy(q.p).add(_v.set(0, 1, 0)), 42, 8, 0xb0182a, .6, 3); sfx.crumble(); scene.remove(q.g); STAGE.purs.splice(i, 1); STAGE.pursT = Math.min(STAGE.pursT, 1.2); STAGE.pk = (STAGE.pk || 0) + 1; say(STAGE.pk % 3 === 1 ? '🧙 쓰러뜨려도 끝이 없다 — 도망쳐라! 낭떠러지까지!' : '🧙 또 온다…!', '#ffb0b8'); } }
function caveNoise(r) { if (!CAVE.on) return; if (r > 5) for (const q of STAGE.purs) if (q.st !== 'chase' && q.p.distanceTo(P.pos) < r) { q.st = 'hunt'; q.last.copy(P.pos); q.repath = 0; q.wait = 0; }   // 뛰면 발소리를 듣고 와요
  for (const a of CAVE.ants) if (a.hp > 0 && a.st !== 'chase' && a.p.distanceTo(P.pos) < r) { a.st = 'search'; a.last.copy(P.pos); a.lost = 0; } }

/* 🌍 스테이지 흐름: 보스전 → 동굴(편지 3장) → 마법문 → 다음 세계에 떨어짐 → 보스전 → 동굴 → 스테이지 클리어
   흡수 원리만: Dark Meadow(빛나는 길잡이 점·둘러보기·안내 목소리), Courier of the Dead(편지 단서·오래 있을수록 거칠어짐·피하기), Stray(드론 동료), voxelcraft MIT(빛 전파 느낌) */
/* 👑 개미왕의 세계: 동굴 던전 한가운데 낭떠러지 → 떨어지면 붉은 하늘의 넓은 다른 세계(기본 맵), 10배 거대 개미왕과 싸우고 마법문으로 클리어 (절차 생성, 새 텍스처·모델 0) */
function viewMode(v) { if (fp !== v) toggleFP(); }   // 1인칭/3인칭은 👁 버튼으로 언제든 바꿀 수 있어요
function kingWorldEnter() { if (KW.on) return; if (NET.guest && !applying) { NET.ask('king'); return; } UW.on = false; caveExit(false); KW.on = true; armyClear(); ARMY.kills = 0; STAGE.phase = 'king'; viewMode(false); if (!TINY.night) setNight();   /* 클리어·초기화 때 setDay가 색을 전부 되돌려요 */
  hemi.color.set(0xffb89a); hemi.groundColor.set(0x6a2a1c); sun.color.set(0xffa070); scene.fog.color.set(0x8a3a2a); scene.fog.near = 110; scene.fog.far = 800;   /* 개미왕이 멀리서도 또렷하게 보이도록 밝고 옅은 붉은 안개 */
  if (window.__skyMesh) window.__skyMesh.material.color.set(0xe0604a); ground.material.color.setRGB(.95, .72, .64); if (window.__cloudMesh) window.__cloudMesh.material.color.set(0x9a3a2c);
  VISTA.traverse((o) => { if (o.material && o.material.color) o.material.color.set(0xb0563f); });   // 먼 산도 붉게 (setDay가 되돌림)
  P.pos.set(0, heightAt(0, 30) + 70, 30); P.vel.set(0, -12, 0); impact(2); shake = 1;
  say('👑 낭떠러지 아래 — 붉은 하늘의 다른 세계! 거대한 개미왕이 깨어난다', '#ffb080');
  setTimeout(() => { if (KW.on && !boss) summonBoss(Date.now(), 'antking'); }, 2200); }
function gateSpot(at) {   // 돌아가는 문은 코앞이나 건물 속이 아니라 보이는 앞쪽 빈터에
  const ok = (x, z) => Math.hypot(x - P.pos.x, z - P.pos.z) > 17 && !buildings.some((b) => Math.abs(b.position.x - x) < b.userData.w / 2 + 6 && Math.abs(b.position.z - z) < b.userData.d / 2 + 6) && heightAt(x, z) > WATER + .5;
  if (ok(at.x, at.z)) return at; for (const R of [24, 34, 46, 60]) for (let i = 0; i < 12; i++) { const a = P.yaw + Math.PI + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .52, x = P.pos.x + Math.sin(a) * R, z = P.pos.z + Math.cos(a) * R; if (ok(x, z)) return new THREE.Vector3(x, 0, z); } return at; }
function kingWorldGate(at) { const GT = RUINS.makeGate({ R: 6.2, c1: 0x7a1408, c2: 0xffb060, c3: 0xc8a8ff, beam: 90, tall: true }), gg = GT.g; gg.position.set(at.x, heightAt(at.x, at.z), at.z); gg.rotation.y = Math.atan2(P.pos.x - at.x, P.pos.z - at.z); scene.add(gg); KW.gate = { g: gg, sw: GT.sw, tick: GT.tick, p: gg.position.clone() };
  say('🌀 개미왕을 쓰러뜨렸다! 마법문이 열렸다 — 빛기둥으로 가면 클리어', '#e0c8ff'); }
function updateKingWorld(dt) {
  if (CAVE.on && CAVE.pit) { const d = Math.hypot(P.pos.x - CAVE.pit.x, P.pos.z - CAVE.pit.z); if (d < CAVE.pit.r + 6 && !CAVE.pitSaid) { CAVE.pitSaid = 1; shake = Math.max(shake, .4); say('🕳 낭떠러지다… 저 아래에서 개미왕이 운다 — 뛰어내려라!', '#ffb080'); } if (P.pos.y < -16) { CAVE.pitSaid = 0; kingWorldEnter(); } return; }
  if (!KW.on || !KW.gate) return; KW.gate.tick(dt);
  if (Math.hypot(P.pos.x - KW.gate.p.x, P.pos.z - KW.gate.p.z) < 4.5) { if (NET.guest) NET.ask('clear'); else kingGateUse(); } }
function kingGateUse() { { const G = KW.gate; if (!G) return; KW.gate = null; KW.on = false; burst(_t1.copy(G.p).add(_v.set(0, 5, 0)), 160, 20, 0xc8a8ff, 1);
    setTimeout(() => { scene.remove(G.g); G.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }, 600); try { LS.set('pots_cave', '1'); } catch (_) {} stageCaveClear(); } }
const AKF = 1.15;   // 동굴 개미왕의 약 10배 (몸길이 ≈ 35m)
/* 🐜 개미왕의 군대: 땅을 뚫고 올라와 떼로 달려들고, 낮게 날면 뛰어올라 물어요. 개미왕이 살아 있는 한 계속 나와요 */
const ARMY = { list: [], b: null, l: null, e: null, bite: 0, kills: 0, mute: false, seed: 0 }, ARMYN = isTouch ? 80 : 130;
function armyInit() { const [b, l] = antGeos(true), m = REAL ? REAL.std('chitin', 0x5a1a0c) : new THREE.MeshStandardMaterial({ color: 0x7a2412, roughness: .4, metalness: .15, flatShading: true });
  ARMY.b = new THREE.InstancedMesh(b, m, ARMYN); ARMY.l = new THREE.InstancedMesh(l, m, ARMYN * 3); const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ARMYN * 3), 3)); ARMY.e = new THREE.Points(eg, new THREE.PointsMaterial({ color: 0xffa030, size: .5, map: softTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  for (const o of [ARMY.b, ARMY.l]) { o.frustumCulled = false; o.count = 0; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.castShadow = !isTouch; scene.add(o); } ARMY.e.frustumCulled = false; scene.add(ARMY.e); }
function armyClear() { ARMY.list.length = 0; if (ARMY.b) { ARMY.b.count = ARMY.l.count = 0; ARMY.e.geometry.setDrawRange(0, 0); } }
function armyWave(n, c) { if (!ARMY.b) armyInit(); let made = 0; for (let k = 0; k < n * 5 && made < n && ARMY.list.length < ARMYN; k++) { const nearMe = Math.random() < .45, o = nearMe ? P.pos : c, a = rnd(0, 6.283), r = nearMe ? rnd(17, 34) : rnd(16, 38), x = clamp(o.x + Math.cos(a) * r, -285, 285), z = clamp(o.z + Math.sin(a) * r, -285, 285), y = heightAt(x, z); if (y < WATER + .3) continue; made++;
    ARMY.list.push({ p: new THREE.Vector3(x, y - 2.6, z), v: new THREE.Vector3(), s: rnd(1.25, 2.1), sp: rnd(9.5, 15), yaw: rnd(0, 6), t: -rnd(0, .9), a: rnd(0, 6.283), r: rnd(.4, 3.6), jc: rnd(.6, 2.6), air: 0, hp: 2, ph: rnd(0, 6), pit: 0, die: 0 });
    if (k % 3 === 0) { puff(_t1.set(x, y + .6, z), rnd(2.5, 4.5), 0x7a4a34, 1.3); for (let i = 0; i < 3; i++) addChunk(_t1, _t2.set(rnd(-3, 3), rnd(5, 11), rnd(-3, 3)), rnd(.2, .5), GROUND_COL); } } return made; }
function armyKill(a, dir) { if (a.die) return; a.die = .001; a.air = 1; a.v.copy(dir || _v.set(rnd(-1, 1), 0, rnd(-1, 1))).setY(0).normalize().multiplyScalar(rnd(5, 13)).setY(rnd(6, 13)); a.w = rnd(-12, 12); ARMY.kills++; if (Math.random() < .5) burst(_t2.copy(a.p).add(_v2.set(0, .7, 0)), 7, 7, 0xc87a20, .5); }
function armyHit(at, R, dmg) { if (ARMY.mute || !ARMY.list.length) return; for (const a of ARMY.list) { if (a.die || a.t < 0) continue; const dx = a.p.x - at.x, dz = a.p.z - at.z; if (dx * dx + dz * dz < (R + a.s * .7) ** 2 && Math.abs(a.p.y - Math.max(at.y, heightAt(at.x, at.z))) < R + 7) { a.hp -= dmg; if (a.hp <= 0) armyKill(a, _t3.set(dx, 0, dz)); } } }
function armyLine(o, d, len, w) { for (const a of ARMY.list) { if (a.die || a.t < 0) continue; const rel = _t3.copy(a.p).setY(a.p.y + .6 * a.s).sub(o), al = rel.dot(d); if (al > 0 && al < len && rel.addScaledVector(d, -al).length() < w + a.s * .6) armyKill(a, _t3.copy(d)); } }
function updateArmy(dt) { const L = ARMY.list; if (!ARMY.b) return; if (!L.length) { ARMY.b.count = ARMY.l.count = 0; ARMY.e.geometry.setDrawRange(0, 0); return; } ARMY.bite -= dt; const rg = boss && boss.rage ? 1.25 : 1, dead = !boss || boss.phase === 'die', ea = ARMY.e.geometry.attributes.position.array; let n = 0, m = 0, e = 0;
  for (let i = L.length - 1; i >= 0; i--) { const a = L[i]; a.t += dt; if (a.t < 0) continue; if (dead && !a.die && Math.random() < dt * 1.6) armyKill(a); const gy = Math.max(heightAt(a.p.x, a.p.z), WATER);
    if (a.die) { a.die += dt; a.v.y -= 26 * dt; a.p.addScaledVector(a.v, dt); if (a.p.y < gy + .3) { a.p.y = gy + .3; a.v.multiplyScalar(.3); a.w *= .6; } if (a.die > 2.2) { L.splice(i, 1); continue; } }
    else if (a.t < .7) { a.p.y = gy - 2.6 * (1 - sstep(0, .7, a.t)); a.pit = -.7 * (1 - a.t / .7); }   // 땅에서 솟아남
    else if (a.air) { a.v.y -= 26 * dt; a.p.addScaledVector(a.v, dt); a.pit = clamp(-a.v.y * .06, -.8, .8); if (a.p.y < gy) { a.p.y = gy; a.air = 0; a.pit = 0; } }
    else { const tx = P.pos.x + Math.cos(a.a + time * .35) * a.r, tz = P.pos.z + Math.sin(a.a + time * .35) * a.r, dx = tx - a.p.x, dz = tz - a.p.z, d = Math.hypot(dx, dz), sp = a.sp * rg * clamp(d / 2.5, .25, 1), kk = Math.min(1, dt * 5), wob = Math.sin(time * 3 + a.ph) * .5; a.v.x += (dx / (d + .01) * sp - dz / (d + .01) * wob * 3 - a.v.x) * kk; a.v.z += (dz / (d + .01) * sp + dx / (d + .01) * wob * 3 - a.v.z) * kk;
      const o = L[(i + 1 + (n % 5)) % L.length]; if (o !== a) { const ox = a.p.x - o.p.x, oz = a.p.z - o.p.z, q = ox * ox + oz * oz; if (q < 4.5 && q > 1e-3) { a.v.x += ox / q * dt * 30; a.v.z += oz / q * dt * 30; } }
      a.p.x = clamp(a.p.x + a.v.x * dt, -288, 288); a.p.z = clamp(a.p.z + a.v.z * dt, -288, 288); const ny = Math.max(heightAt(a.p.x, a.p.z), WATER); a.pit += (clamp(-(ny - gy) / (Math.hypot(a.v.x, a.v.z) * dt + .02), -.9, .9) - a.pit) * kk; a.p.y = ny; let dy = Math.atan2(a.v.x, a.v.z) - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); a.yaw += clamp(dy, -9 * dt, 9 * dt);
      a.jc -= dt; const hx = P.pos.x - a.p.x, hz = P.pos.z - a.p.z, h = Math.hypot(hx, hz), up = P.pos.y - a.p.y; if (a.jc < 0 && h < 15 && h > 2.5 && up < 19) { a.jc = rnd(1.4, 3.6); a.air = 1; const T = clamp(h / 15, .35, .85) + Math.max(0, up) * .02; a.v.set(hx / T, up / T + 13 * T, hz / T); }   // 뛰어올라 덮치기 — 낮게 날아도 위험
      else if (a.jc < 0) a.jc = .3; }
    if (!a.die && a.t > .7 && ARMY.bite <= 0 && a.p.distanceTo(_t1.copy(P.pos).setY(P.pos.y + (a.air ? 1 : 0))) < 1.5 + a.s * .35) { ARMY.bite = .5; hurtPlayer(4, _v.copy(P.pos).sub(a.p).setY(.2).normalize(), .1); if (time - (ARMY.said || 0) > 7) { ARMY.said = time; say('🐜 개미 떼가 물어뜯는다! 범위 마법으로 쓸어버리거나 높이 날아라', '#ffb070'); } }
    if (n >= ARMYN) continue; const k = a.die > 1.4 ? Math.max(.01, 1 - (a.die - 1.4) / .8) : 1, rl = a.die ? Math.min(Math.PI, a.die * 5) : 0; _ce.set(a.pit, a.yaw, rl, 'YXZ'); _cq.setFromEuler(_ce); _ce.order = 'XYZ'; _cs.setScalar(a.s * k); const v = Math.hypot(a.v.x, a.v.z); ARMY.b.setMatrixAt(n++, _cm.compose(a.p, _cq, _cs));
    for (let j = 0; j < 3; j++) { const sw = a.die ? Math.sin(a.die * 30 + j) * .5 : Math.sin(a.t * (6 + v * 1.7) + j * 2.1 + a.ph) * .5 * Math.min(1, v / 5 + .12), oz = (.42 - j * .30) * a.s * k; _ce.set(a.pit, a.yaw + sw * (j % 2 ? 1 : -1) + (1 - j) * -.0, rl, 'YXZ'); _cq.setFromEuler(_ce); _ce.order = 'XYZ'; ARMY.l.setMatrixAt(m++, _cm.compose(_t1.set(a.p.x + Math.sin(a.yaw) * oz, a.p.y - Math.sin(a.pit) * oz, a.p.z + Math.cos(a.yaw) * oz), _cq, _cs)); }
    if (!a.die) { ea[e++] = a.p.x + Math.sin(a.yaw) * 1.05 * a.s; ea[e++] = a.p.y + .66 * a.s - Math.sin(a.pit) * a.s; ea[e++] = a.p.z + Math.cos(a.yaw) * 1.05 * a.s; } }
  ARMY.b.count = n; ARMY.l.count = m; ARMY.b.instanceMatrix.needsUpdate = ARMY.l.instanceMatrix.needsUpdate = true; ARMY.e.geometry.setDrawRange(0, e / 3); ARMY.e.geometry.attributes.position.needsUpdate = true; }
function makeAntKing() { const g = new THREE.Group(), K = bossKit(g), { A, sph, cap, hb } = K;
  const shell = KW.akMat || (KW.akMat = new THREE.MeshStandardMaterial({ color: 0xc23a1c, emissive: 0x5a1206, emissiveIntensity: .55, roughness: .5, metalness: 0, flatShading: true })), dark = new THREE.MeshStandardMaterial({ color: 0x5a1c12, emissive: 0x240804, emissiveIntensity: .5, roughness: .6, flatShading: true }), gold = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: .3, metalness: .8, flatShading: true });
  if (REAL) { REAL.k(shell, 'kingShell'); shell.color.set(0x5a1a10); REAL.k(dark, 'chitin'); dark.color.set(0x3a120a); }
  const body = new THREE.Group(); body.position.y = .62; g.add(body);
  A(sph(.27, 1, .92, 1.15), shell, 0, .03, .22, body); A(sph(.24, 1, .95, 1.1), shell, 0, .02, -.08, body); A(sph(.11, .9, 1.1, 1), dark, 0, 0, -.36, body, 0);   // 가슴 두 마디 · 잘록한 허리
  for (let k = 0; k < 4; k++) for (const s of [-1, 1]) { const q = A(new THREE.ConeGeometry(.035, .24, REAL ? 9 : 4), dark, s * .10, .27 - k * .015, .30 - k * .15, body, 0); q.rotation.set(-.55, 0, -s * .42); }   // 등 가시
  const gas = new THREE.Group(); gas.position.set(0, .02, -.40); body.add(gas); const seg = [];   // 배: 마디마디 따로 움직여요
  { let par = gas; for (let k = 0; k < 4; k++) { const q = new THREE.Group(); q.position.set(0, k ? .02 : .06, k ? -.23 : -.16); par.add(q); const r = [.34, .42, .37, .24][k]; A(sph(r, 1, .86, .82), shell, 0, .06, -.06, q); A(sph(r * 1.015, 1, .86, .2), dark, 0, .06, .10, q, 0); seg.push(q); par = q; } A(new THREE.ConeGeometry(.07, .3, REAL ? 12 : 5).rotateX(-Math.PI / 2), dark, 0, .04, -.34, par, 0); }
  const head = new THREE.Group(); head.position.set(0, .1, .5); body.add(head); A(sph(.29, 1.12, .84, .95), shell, 0, 0, .05, head); A(sph(.20, 1.15, .6, .7), dark, 0, -.10, .24, head, 0);
  const mand = [], ants = []; for (const s of [-1, 1]) { const mg = new THREE.Group(); mg.position.set(s * .15, -.12, .30); head.add(mg); mand.push({ g: mg, s });   // 큰턱: 벌렸다 다물어요
      if (REAL) { A(REAL.link([0, 0, 0], [s * .13, -.02, .20], .06, .045, 14)[0], dark, 0, 0, 0, mg, 0); A(REAL.link([s * .13, -.02, .20], [-s * .05, -.05, .44], .045, .005, 14)[0], dark, 0, 0, 0, mg, 0); for (const q of [.25, .5, .75]) { const t = A(new THREE.ConeGeometry(.022, .09, 7), dark, s * (.15 - .17 * q) - s * .04, -.035, .22 + .30 * q, mg, 0); t.rotation.z = s * 1.4; } } else { const m = A(new THREE.ConeGeometry(.07, .45, 5).rotateX(Math.PI / 2), dark, 0, .02, .1, mg); m.rotation.y = -s * .5; }
      const a1 = new THREE.Group(); a1.position.set(s * .1, .16, .22); head.add(a1); const q1 = A(new THREE.CylinderGeometry(.013, .02, .36, REAL ? 9 : 4).translate(0, .18, 0), dark, 0, 0, 0, a1, 0); const a2 = new THREE.Group(); a2.position.y = .36; a1.add(a2); A(new THREE.CylinderGeometry(.007, .013, .5, REAL ? 9 : 4).translate(0, .25, 0), dark, 0, 0, 0, a2, 0); a1.rotation.set(.45, 0, -s * .55); a2.rotation.x = 1.0; ants.push({ a1, a2, s });   // 꺾인 더듬이
      if (REAL) A(sph(.075, .7, 1, 1.15), new THREE.MeshStandardMaterial({ color: 0x080404, roughness: .08, metalness: .3, emissive: 0xff6a14, emissiveIntensity: 2.6 }), s * .27, .05, .12, head, 0);
      const ey = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xffb040, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); if (REAL) ey.material.opacity = .45; ey.scale.setScalar(REAL ? .26 : .14); ey.position.set(s * .27, .07, .2); head.add(ey); }
  for (let k = 0; k < 5; k++) { const sp = A(new THREE.ConeGeometry(.04, .24, REAL ? 10 : 4), gold, Math.cos(k / 4 * Math.PI) * .18, .28, .02 - Math.sin(k / 4 * Math.PI) * .05, head); sp.rotation.z = (k - 2) * -.25; }   // 왕관 가시
  const legs = []; for (const [z, k] of [[.18, 0], [0, 1], [-.18, 2]]) for (const s of [-1, 1]) { const hip = new THREE.Group(); hip.position.set(s * .22, 0, z); body.add(hip); A(cap(.035, .42), shell, s * .2, .12, 0, hip).rotation.z = -s * 1.05;
      const knee = new THREE.Group(); knee.position.set(s * .4, .22, 0); hip.add(knee); A(cap(.03, .55), dark, s * .12, -.3, 0, knee).rotation.z = -s * .35; A(new THREE.ConeGeometry(.03, .16, REAL ? 8 : 4), dark, s * .24, -.62, .02, knee, 0).rotation.x = Math.PI; legs.push({ hip, knee, s, k }); }
  const hits = [hb(.42 * AKF, 0, 0, 0, head, 2.2), hb(.45 * AKF, 0, .02, .02, body, 1), hb(.6 * AKF, 0, .05, -.34, gas, 1.2)];
  g.userData = { hits, head, body, legs, gas, seg, mand, ants, rings: [] }; return g; }
function summonAntKing(id) { const g = makeAntKing(); let sp = null; for (let k = 0; k < 20 && !sp; k++) { const a = rnd(0, 6.283), x = clamp(P.pos.x + Math.cos(a) * 70, -130, 130), z = clamp(P.pos.z + Math.sin(a) * 70, -130, 130); if (heightAt(x, z) > WATER + 1) sp = new THREE.Vector3(x, heightAt(x, z), z); }
  sp = sp || new THREE.Vector3(0, heightAt(0, -60), -60); g.position.copy(sp).y -= 30; g.scale.setScalar(BOSS_S * AKF); scene.add(g);
  BOSS_MAX = 900 + 300 * (STAGE.world - 1) + 300 * Math.min(2, others.length);
  const tear = makeTear(_t1.copy(sp).add(_v.set(0, 40, 0)), 20, 20, P.pos, 0xff7040); tear.scale.x = .01;
  boss = { id, g, tear, t: 0, phase: 'enter', dmg: 0, atkT: 3, atk: null, flash: 0, shards: [], kind: 'antking', trackSpd: 22, ak: { yaw: Math.atan2(P.pos.x - sp.x, P.pos.z - sp.z), atkT: 3, act: null, from: sp.clone(), spd: 0, mark: null } };
  crater(sp, 22, 5); impact(2); shake = 1.6; sfx.boom(1.6); say('👑 거대 개미왕이 땅을 뚫고 나왔다! 약점: 머리 · 배', '#ffb080');
  $('bossbar').style.display = 'block'; bossHud(); pres({ boss: { id, dmg: 0 } }); }
function akMark(p, r, col = 0xff4a3a) { const m = new THREE.Mesh(new THREE.RingGeometry(r * .85, r, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .6, depthWrite: false, fog: false })); m.position.copy(p).y += .4; scene.add(m); return m; }
function akUnmark(B) { const a = B.ak; if (a.mark) { scene.remove(a.mark); a.mark.geometry.dispose(); a.mark.material.dispose(); a.mark = null; } }
function akSmash(p, R, dmg) { ARMY.mute = true; try { akSmash_(p, R, dmg); } finally { ARMY.mute = false; } }   // 개미왕 공격에 자기 군대가 죽지 않게 — 딱 이 순간만
function akSmash_(p, R, dmg) { for (const b of buildings.slice()) if (Math.hypot(b.position.x - p.x, b.position.z - p.z) < R + b.userData.w / 2) shatter(b, p.clone(), 30, true); }
function updateAntKing(B, dt) { const g = B.g, U = g.userData, A = B.ak, gp = g.position; B.flash = Math.max(0, B.flash - dt); B.tear.scale.x = Math.max(.01, B.tear.scale.x - dt);
  const walk = (spd) => { const ph = B.t * (2 + spd * .25); U.legs.forEach((l) => { const o = ph + (l.k % 2 ? Math.PI : 0) + (l.s > 0 ? Math.PI : 0); l.hip.rotation.y = Math.sin(o) * .35 * Math.min(1, spd / 4); l.hip.rotation.z = Math.max(0, Math.cos(o)) * .25 * l.s * Math.min(1, spd / 4); }); U.body.position.y = .62 + Math.abs(Math.sin(ph)) * .015; };
  if (B.phase === 'enter') { const k = sstep(0, 2.2, B.t); gp.y = A.from.y - 30 * (1 - k); walk(3); if (Math.random() < .8) puff(_t1.copy(A.from).add(_v.set(rnd(-15, 15), 1, rnd(-15, 15))), 6, 0x7a5040, 1.5);
    if (B.t > 2.2) { B.phase = 'fight'; boss.t0 = time; shockRing(_t1.copy(A.from).add(_v.set(0, 1, 0)), 70, 0xff7040); } return; }
  if (B.phase === 'die') { gp.y -= dt * 4; U.body.rotation.z += dt * .5; if (Math.random() < .9) burst(_t1.copy(gp).add(_v.set(rnd(-15, 15), rnd(5, 25), rnd(-15, 15))), 20, 14, 0xff7040, .8); if (B.t > 3.2) { const at = gp.clone(); removeBoss(true); if (!NET.guest) kingWorldGate(gateSpot(at.lerp(P.pos, .5))); } return; }
  bossSense(B, dt); const rage = B.rage ? 1.35 : 1; A.callT = (A.callT ?? 1.2) - dt;
  if (NET.guest) { if (NET.acts.length && !A.act) guestAct(B); } else if (!A.act && A.callT < 0 && ARMY.list.length < ARMYN * .75) { bossDo('call'); A.callT = B.rage ? 7 : 10; }
  if (A.act) { const X = A.act; X.t += dt;
    if (X.type === 'call') { U.body.rotation.x = -.42 * Math.sin(Math.min(1, X.t / 1.9) * Math.PI); shake = Math.max(shake, .3); for (let k = 0; k < 3; k++) if (X.t > .5 + k * .35 && (X.n || 0) <= k) { X.n = k + 1; armyWave(Math.round((isTouch ? 16 : 22) * (B.rage ? 1.4 : 1)), gp); shockRing(_t1.copy(gp).add(_v.set(0, 1, 0)), 46, 0xff7040); sfx.crumble(); } if (X.t > 1.9) { U.body.rotation.x = 0; A.act = null; } return; }
    if (X.type === 'stomp') { U.body.rotation.x = -Math.sin(Math.min(1, X.t / .9) * Math.PI / 2) * .35; if (X.t > .9 && !X.done) { X.done = 1; U.body.rotation.x = 0; akUnmark(B); ARMY.mute = true; crater(X.p, 11, 3.2); ARMY.mute = false; shockRing(_t1.copy(X.p).add(_v.set(0, .5, 0)), 34, 0xff7040); shake = Math.max(shake, 1.2); sfx.boom(1.4); akSmash(X.p, 11);
        if (Math.hypot(P.pos.x - X.p.x, P.pos.z - X.p.z) < 12 && P.pos.y - X.p.y < 10) hurtPlayer(22, _v.set(P.pos.x - X.p.x, .4, P.pos.z - X.p.z), .6); else if (Math.hypot(P.pos.x - X.p.x, P.pos.z - X.p.z) < 30) say('💨 피했다!', '#ffe0c0'); }
      if (X.t > 1.4) A.act = null; }
    else if (X.type === 'charge') { if (X.t < .6) { U.body.rotation.x = .12; } else { const sp = 42 * rage; gp.x = clamp(gp.x + Math.sin(A.yaw) * sp * dt, -290, 290); gp.z = clamp(gp.z + Math.cos(A.yaw) * sp * dt, -290, 290); gp.y = heightAt(gp.x, gp.z); walk(sp); akSmash(gp, 9);
        if (Math.random() < .6) puff(_t1.copy(gp).add(_v.set(rnd(-8, 8), 1, rnd(-8, 8))), 5, 0x7a5040, 1); if (!X.hit && Math.hypot(P.pos.x - gp.x, P.pos.z - gp.z) < 13 && P.pos.y - gp.y < 14) { X.hit = 1; hurtPlayer(20, _v.set(Math.sin(A.yaw), .5, Math.cos(A.yaw)), .7); } }
      if (X.t > 1.9) { A.act = null; U.body.rotation.x = 0; } }
    else if (X.type === 'spit') { U.head.rotation.x = -.3; if (X.t > .5 && !X.done) { X.done = 1; U.head.rotation.x = 0; const hp = U.head.getWorldPosition(new THREE.Vector3());
        for (let i = 0; i < (B.rage ? 7 : 5); i++) { const tgt = BT.clone().addScaledVector(BTv, .8).add(_v.set(rnd(-9, 9), 0, rnd(-9, 9))); tgt.y = heightAt(tgt.x, tgt.z); const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0x9aff4a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); m.scale.setScalar(4); m.position.copy(hp); scene.add(m);
          const a0 = hp.clone(), T = 1.2 + i * .1; let t = 0; spells.push({ update(dt2) { t += dt2; const k = Math.min(1, t / T); m.position.lerpVectors(a0, tgt, k).y += Math.sin(k * Math.PI) * 25; if (Math.random() < .4) spark(m.position, _v2.set(0, -2, 0), 0x9aff4a, .5, -4);
            if (k >= 1 || !boss) { scene.remove(m); m.material.dispose(); if (k >= 1) { burst(tgt, 30, 10, 0x9aff4a, .6); crater(tgt, 3.5, .8); if (Math.hypot(P.pos.x - tgt.x, P.pos.z - tgt.z) < 4.5 && P.pos.y - tgt.y < 4) hurtPlayer(10, _v.set(0, .5, 0), .3); } return false; } return true; } }); } }
      if (X.t > 1.1) A.act = null; }
    return; }
  const dx = BT.x - gp.x, dz = BT.z - gp.z, d = Math.hypot(dx, dz), want = Math.atan2(dx, dz); let dy = want - A.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); A.yaw += clamp(dy, -1.2 * dt * rage, 1.2 * dt * rage); g.rotation.y = A.yaw;
  const sp = d > 30 ? 9 * rage : d < 16 ? 0 : 4; gp.x = clamp(gp.x + Math.sin(A.yaw) * sp * dt, -290, 290); gp.z = clamp(gp.z + Math.cos(A.yaw) * sp * dt, -290, 290); gp.y = heightAt(gp.x, gp.z); walk(sp); if (sp > 0) akSmash(gp, 6);
  if (NET.guest) return;
  A.atkT -= dt * rage; if (A.atkT <= 0 && B.sense.vis) { A.atkT = rnd(2.4, 3.6); const r = Math.random();
    if (d < 34 && r < .55) bossDo('stomp');
    else if (d > 30 && r < .75 && Math.abs(dy) < .5) bossDo('charge');
    else bossDo('spit'); }
  else if (A.atkT <= 0) A.atkT = .8; }
function stageBossDown(kind) { if (CAVE.on || kind === 'antking' || NET.guest) return; const dk=STAGE.world+':'+kind; if (STAGE.downKey===dk) return; STAGE.downKey=dk; /* 같은 보스 중복 소환 방지 */ STAGE.on = true;   // 🌅아침 보스 → 🌙밤 여우 → 🌀산쪽 마법문+군사 30명 추격
  if (kind !== 'fox') { if (STAGE.phase !== 'boss') return; STAGE.on = true; STAGE.phase = 'fox'; setNight();
    say('🌙 보스를 깼다 — 밤이 됐다! 어둠 속에서 여우가 온다', '#cfe0ff');
    const goFox = () => { if (STAGE.phase !== 'fox' || CAVE.on) return; if (boss) { setTimeout(goFox, 2000); return; } summonBoss(Date.now(), 'fox'); say('🦊 여우를 깨면 산쪽에 마법문이 열린다', '#ffb070'); };
    setTimeout(goFox, 4000); return; }
  if (STAGE.phase !== 'fox') return; STAGE.on = true; STAGE.phase = 'horde'; if (CAVE.hole) { scene.remove(CAVE.hole.g); CAVE.hole = null; }
  say('🌀 여우를 깼다 — 산쪽에 마법문이 열렸다! 나를 닮은 마법군사 30명이 잡으러 온다, 산쪽 동굴로 탈출해라', '#ff9a9a');
  setTimeout(() => { if (STAGE.phase === 'horde' && !CAVE.on) spawnHorde(); }, 1200); }
function stageCaveClear() { if (STAGE.world === 2 && !FIN.done) { STAGE.caves++; finalEnter(); return; }   // 🐜 2스테이지 개미군단까지 깨면 마지막 영역해제 해골과 우주에서 싸워요
  STAGE.caves++; STAGE.world++; STAGE.phase = 'legion'; STAGE.downKey=null; waveT = -9; setDay(); impact(3);   // ✨ 클리어 → 다음 스테이지 아침
  if (CAVE.hole) { scene.remove(CAVE.hole.g); CAVE.hole = null; }
  P.pos.set(SPAWN.x, heightAt(SPAWN.x, SPAWN.z) + 2, SPAWN.z); P.yaw = SPAWN.yaw; P.vel.set(0, 0, 0); P.hp = Math.min(100, P.hp + 50); hudHp();
  say(`✨ 스테이지 클리어! 다음 ${STAGE.world}스테이지 아침 🌅 — 군단을 깨면 ${stageBossName()}이 온다`, '#ffe08a'); try { LS.set('pots_stage_clear', '1'); } catch (_) {}
  setTimeout(() => { if (!boss && !CAVE.on && STAGE.phase === 'legion' && !NET.guest) { spawnRivals(Math.min(4 + STAGE.world, 9)); say(`🧙 ${STAGE.world}스테이지 아침의 마법사 군단이다 — 다 죽이면 ${stageBossName()}이 온다`, '#ffb070'); } }, 3000); }

/* 🧙→👹→🧙🧙→🕳 순서 통합: 군단·보스 뒤 몰려오는 마법사, 동굴 추격자, 투명 은신, 미니맵 */
function spawnHorde() { if (NET.guest) return; const n = 30; for (let i = 0; i < n; i++) setTimeout(() => { if (CAVE.on || STAGE.phase !== 'horde') return;   // 🧙 30명, 한꺼번에 만들지 않고 차례로 몰려와요 (프레임)
  const a = i / n * 6.283 + rnd(-.2, .2), r = rnd(38, 58), x = clamp(P.pos.x + Math.cos(a) * r, -132, 132), z = clamp(P.pos.z + Math.sin(a) * r, -132, 132); spawnRivalAt(x, z); const e = enemies[enemies.length - 1]; e.horde = 1; e.aw = 1; e.st = 'attack'; e.last.copy(P.pos); e.cd = rnd(2, 5); e.chk = rnd(0, .6); }, i * 220); }
function clearPursuers() { for (const q of STAGE.purs) { scene.remove(q.g); if (q.orb) scene.remove(q.orb); } STAGE.purs.length = 0; for (const o of CHB) scene.remove(o.m); CHB.length = 0; CAVE.hid = null; }
const CHB = [];   // 동굴 추격자가 쏘는 붉은 마법탄
function chaseSpot() {   // 새 분대가 들어오는 곳: 내가 지나온 길 뒤쪽, 안 보이는 모퉁이 (멀리 왔어도 추격이 끊기지 않게)
  const rt = cavePath(P.pos, CAVE.start); for (let k = 4; k < Math.min(rt.length, 9); k++) if (rt[k].distanceTo(P.pos) > 17 && !caveLOS(rt[k], P.pos)) return rt[k].clone(); return CAVE.start.clone(); }
function frontSpot() {   // 맞은편에서 오는 분대: 낭떠러지로 가는 길 앞쪽 모퉁이 (안 보이는 곳)
  if (!CAVE.pit) return null; const rt = cavePath(P.pos, CAVE.pit); if (rt.length < 9) return null; for (let k = 5; k < Math.min(rt.length - 3, 10); k++) if (!caveLOS(rt[k], P.pos)) return rt[k].clone(); return null; }
function spawnPursuer(at) {   // 동굴로 쫓아 들어오는 마법군사 — 끝없이 들어와요
  const g = new THREE.Group(), body = createLineHero(THREE, 0xd0302a, 'mage', 1.15), sp = (at || CAVE.start).clone().add(_v.set(rnd(-1.5, 1.5), 0, rnd(-1.5, 1.5)));
  body.userData.speedScale = 4; body.userData.alt = 0; if (REAL) REAL.dress(body); else { inkHero(body); toonify(body); tintFoe(body); } foeLodAdd(body); g.add(body);
  const eye = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xff3a4a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); eye.scale.setScalar(.55); eye.position.set(0, 1.75, .32); g.add(eye);
  const lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xff6a30, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false })); lamp.scale.setScalar(4.2); lamp.position.set(-.4, 2, .2); g.add(lamp);   // 🔥 지팡이 불빛: 모퉁이 너머에서 불빛이 먼저 다가와요
  g.position.copy(sp); scene.add(g); STAGE.purs.push({ g, body, p: sp, path: [], pi: 0, repath: 0, last: P.pos.clone(), lost: 0, bite: 0, yaw: 0, hp: 4, ph: rnd(0, 6), st: 'hunt', wait: 0, sweep: 0, ct: rnd(1.5, 4), wind: 0, age: 0, lane: rnd(-1.1, 1.1) }); }
function cavePath(from, to) { const N = CAVE.N, si = clamp(Math.floor((from.x - CAVE_OX) / CAVE.T + N / 2), 0, N - 1), sj = clamp(Math.floor(from.z / CAVE.T + N / 2), 0, N - 1), ti = clamp(Math.floor((to.x - CAVE_OX) / CAVE.T + N / 2), 0, N - 1), tj = clamp(Math.floor(to.z / CAVE.T + N / 2), 0, N - 1);
  const prev = new Int32Array(N * N).fill(-2), q = [si * N + sj]; prev[si * N + sj] = -1;
  while (q.length) { const k = q.shift(), i = k / N | 0, j = k % N; if (i === ti && j === tj) break; for (const [a, b] of [[1,0],[-1,0],[0,1],[0,-1]]) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= N || y >= N || CAVE.grid[x * N + y] || prev[x * N + y] !== -2) continue; prev[x * N + y] = k; q.push(x * N + y); } }
  if (prev[ti * N + tj] === -2) return []; const path = []; let k = ti * N + tj; while (k >= 0) { path.push(caveC(k / N | 0, k % N)); k = prev[k]; } return path.reverse(); }
const playerHidden = () => STAGE.stealth > 0 || caveHidden() || underRubble(P.pos);
const caveCellNear = (p, lo, hi) => { const N = CAVE.N, i0 = Math.floor((p.x - CAVE_OX) / CAVE.T + N / 2), j0 = Math.floor(p.z / CAVE.T + N / 2); for (let t = 0; t < 24; t++) { const i = i0 + Math.round(rnd(-hi, hi)), j = j0 + Math.round(rnd(-hi, hi)), d = Math.abs(i - i0) + Math.abs(j - j0); if (d < lo || i < 1 || j < 1 || i >= N - 1 || j >= N - 1 || CAVE.grid[i * N + j]) continue; if (CAVE.pit && Math.hypot(caveC(i, j).x - CAVE.pit.x, caveC(i, j).z - CAVE.pit.z) < CAVE.pit.r + 1.5) continue; return caveC(i, j); } return null; };
/* 🏃 추격전: 끝없이 들어오는 마법군사가 발견 → 추격 → 놓치면 근처를 수색하며 지나가요. 다 죽일 수 없으니 따돌리고, 벽 틈에 숨고, 낭떠러지까지! */
function updatePursuers(dt) { if (!CAVE.on || !STAGE.on) return; updateHide(dt);
  const cap = Math.min(isTouch ? 11 : 16, 5 + (STAGE.t / 9 | 0)); STAGE.pursT -= dt;
  const HQ = CAVE.hid && !CAVE.hid.seen ? CAVE.hid.t : 0; if (HQ > 1) STAGE.pursT = Math.max(STAGE.pursT, 1.4);   // 숨어 있는 동안엔 새 분대가 멈춰서 '지나간 틈'이 꼭 생겨요
  if (STAGE.pursT <= 0 && STAGE.purs.length < cap) { STAGE.pursT = Math.max(2, 5 - STAGE.t / 45); STAGE.wave = (STAGE.wave || 0) + 1; const front = STAGE.wave % 3 === 0 && !STAGE.seen ? frontSpot() : null, at = front || chaseSpot(), n = STAGE.t < 7 ? 3 : 2; for (let k = 0; k < n; k++) spawnPursuer(at); if (front) { STAGE.frontT = time; say('👣 앞에서도 온다…! 벽 틈에 🙈숨어서 지나가길 기다려', '#d8c0ff'); } if (!STAGE.chSaid) { STAGE.chSaid = 1; say('🧙 마법군사들이 끝없이 들어온다! 도망쳐서 🕳낭떠러지까지 — 들키면 따돌린 뒤 벽 틈에 🙈숨어라', '#ff9a9a'); } }
  let near = null, nd = 99, seen = 0; const hid = playerHidden();
  for (let i = STAGE.purs.length - 1; i >= 0; i--) { const q = STAGE.purs[i]; q.bite -= dt; q.repath -= dt; q.ct -= dt; q.age += dt; const d = q.p.distanceTo(P.pos), fw = Math.sin(q.yaw) * (P.pos.x - q.p.x) + Math.cos(q.yaw) * (P.pos.z - q.p.z);
    const see = !hid && d < (CAVE.hush && P.dash <= 0 ? 8 : 19) && (d < 4.5 || fw > -.2 * d) && caveLOS(q.p, P.pos); q.see = see; if (d < nd) { nd = d; near = q; }
    if (see) { seen++; if (q.st !== 'chase') { q.st = 'chase'; q.repath = 0; if (time - (STAGE.alarmT || 0) > 6) { STAGE.alarmT = time; say('❗ 들켰다 — 뛰어!', '#ff6a5a'); shake = Math.max(shake, .25); sfx.antCry(0, .1); for (const o of STAGE.purs) if (o !== q && o.p.distanceTo(q.p) < 16) { o.st = 'hunt'; o.last.copy(P.pos); o.repath = 0; o.wait = 0; } } } q.last.copy(P.pos); q.lost = 0; } else q.lost += dt;
    if (q.st === 'chase' && q.lost > .8) { q.st = 'hunt'; q.repath = 0; }
    if (q.repath <= 0) { q.repath = q.st === 'chase' ? .45 : 1.1; if (q.st === 'hunt' && !hid && q.lost < 16) q.last.copy(P.pos);   // 👣 발자국을 따라 끈질기게 쫓아와요 (틈에 숨으면 끊겨요)
      if (q.st !== 'sweep') { q.path = cavePath(q.p, q.last); q.pi = 1; } }
    if (q.wait > 0) { q.wait -= dt; q.yaw += Math.sin(time * 2.6 + q.ph) * dt * 2.2; if (q.wait <= 0) { q.st = 'sweep'; q.sweep++; let c = HQ > 5 ? caveCellNear(P.pos, 5, 9) : q.sweep % 3 === 0 && CAVE.pit ? caveCellNear(CAVE.pit, 2, 5) : caveCellNear(P.pos, 1, 4); if (HQ > 5) for (let k = 0; k < 5; k++) { const e = caveCellNear(P.pos, 5, 9); if (e && (!c || e.distanceTo(P.pos) > c.distanceTo(P.pos))) c = e; } if (c) { q.path = cavePath(q.p, c); q.pi = 1; } else q.wait = .5; } }   // 두리번거리다 내 근처를 뒤지며 지나가요
    else { let wp = q.path[q.pi], last = q.pi >= q.path.length - 1; if (q.st === 'chase' && d < 9) { wp = P.pos; last = false; }
      if (wp) { const nx = q.path[q.pi + 1], ox = wp === P.pos ? 0 : q.lane, dx = wp.x + (nx && nx.z !== wp.z ? ox : 0) - q.p.x, dz = wp.z + (nx && nx.x !== wp.x ? ox : 0) - q.p.z, L = Math.hypot(dx, dz), spd = (q.wind > 0 ? .6 : q.st === 'chase' ? 6 + Math.min(.8, STAGE.t / 90) : q.st === 'hunt' ? 5.6 : 3.6);
        if (L < .75 && wp !== P.pos) q.pi++; else if (L > .05) { const vx = dx / L * spd * dt, vz = dz / L * spd * dt; if (!caveSolid(q.p.x + vx * 3, q.p.z)) q.p.x += vx; if (!caveSolid(q.p.x, q.p.z + vz * 3)) q.p.z += vz; let dy = Math.atan2(dx, dz) - q.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); q.yaw += clamp(dy, -7 * dt, 7 * dt); } }
      else if (q.st !== 'chase') q.wait = rnd(.5, 1.5); }
    for (const o of STAGE.purs) if (o !== q) { const dx = q.p.x - o.p.x, dz = q.p.z - o.p.z, L = dx * dx + dz * dz; if (L < 1.1 && L > 1e-4) { const f = dt * 1.6 / Math.sqrt(L); q.p.x += dx * f; q.p.z += dz * f; } }
    if (d < 1.7 && !hid && P.down <= 0) { const dx = q.p.x - P.pos.x, dz = q.p.z - P.pos.z, L = Math.hypot(dx, dz) || .01, k = (1.7 - L) / L, nx = q.p.x + (dx || .01) * k, nz = q.p.z + dz * k; if (!caveSolid(nx, nz)) { q.p.x = nx; q.p.z = nz; } }   // 몸이 겹치지 않게 한 걸음 앞에서 멈춰요
    if (CAVE.pit) { const dx = q.p.x - CAVE.pit.x, dz = q.p.z - CAVE.pit.z, L = Math.hypot(dx, dz), m = CAVE.pit.r + .9; if (L < m) { q.p.x = CAVE.pit.x + dx / L * m; q.p.z = CAVE.pit.z + dz / L * m; } }
    if (q.wind > 0) { q.wind -= dt; const M = q.body.userData.motion; if (M && !q.wc) { q.wc = 1; M.castKey = 'fire'; M.castAt = performance.now() * .001; } spark(_t1.copy(q.p).add(_v.set(Math.sin(q.yaw) * .7 + rnd(-.5, .5), 2.2 + rnd(-.4, .4), Math.cos(q.yaw) * .7 + rnd(-.5, .5))), _v2.set(0, 1, 0), 0xff5030, .3, 0); if (q.wind <= 0 && see) chaseBolt(q); }
    else if (see && d > 6 && d < 17 && q.ct < 0 && CHB.length < 4) { q.wind = .55; q.wc = 0; q.ct = rnd(3.2, 6); }
    q.p.y = caveH(q.p.x, q.p.z); const mv = q.wait > 0 ? .25 : 1; q.g.position.copy(q.p); q.g.rotation.y = q.yaw; q.g.position.y += Math.abs(Math.sin(time * 8 + q.ph)) * .1 * mv; q.g.rotation.z = Math.sin(time * 8 + q.ph) * .05 * mv;
    if (d < 2.1 && q.bite <= 0 && !hid && P.down <= 0 && time - (STAGE.biteT || 0) > .55) { q.bite = 1; STAGE.biteT = time; hurtPlayer(9, _v.copy(P.pos).sub(q.p).setY(0).normalize(), .3); say('🧙 붙잡힐 뻔했다! 멈추지 말고 뛰어!', '#ff9a9a'); }
    if (q.lost > 22 && d > 26 && !caveLOS(q.p, P.pos)) { scene.remove(q.g); STAGE.purs.splice(i, 1); STAGE.pursT = Math.min(STAGE.pursT, .8); } }   // 멀리 놓친 군사는 사라지고, 새 분대가 뒤쪽 모퉁이에서 다시 들어와요
  STAGE.near = nd; STAGE.seen = seen;
  if (near) { const dx = near.p.x - P.pos.x, dz = near.p.z - P.pos.z, pan = nd > .1 ? (dx * Math.cos(P.yaw) - dz * Math.sin(P.yaw)) / nd : 0; STAGE.stepT = (STAGE.stepT || 0) - dt; if (STAGE.stepT <= 0) { STAGE.stepT = near.st === 'chase' ? .27 : .42; const v = clamp(1 - nd / 24, 0, 1); if (v > .02) sfx.antStep(pan, v * v * .42); } if (REAL && nd < 22) { STAGE.lt = (STAGE.lt || 0) - dt; if (STAGE.lt <= 0) { STAGE.lt = .09; REAL.light(_t1.copy(near.p).add(_v.set(0, 2.2, 0)), 0xff6a30, 26, 13, .25); } } }   // 가장 가까운 군사의 발소리·불빛
  for (let i = CHB.length - 1; i >= 0; i--) { const o = CHB[i]; o.t += dt; o.m.position.addScaledVector(o.v, dt); if (Math.random() < .5) spark(o.m.position, _v2.set(rnd(-1, 1), rnd(0, 1), rnd(-1, 1)), 0xff6a30, .35, 0); const hit = o.m.position.distanceTo(_t1.copy(P.pos).setY(P.pos.y + 1.1)) < 1.15 && !hid;
    if (hit || o.t > 3 || caveSolid(o.m.position.x, o.m.position.z)) { burst(o.m.position, 16, 6, 0xff5a30, .4); if (hit) hurtPlayer(8, o.v.clone().normalize(), .25); scene.remove(o.m); o.m.material.dispose(); CHB.splice(i, 1); } } }
function chaseBolt(q) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xff5a2a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); if (REAL) REAL.fireSprite(m.material); m.scale.setScalar(REAL ? 1.5 : 1.1); m.position.copy(q.p).setY(q.p.y + 1.7); scene.add(m); sfx.fire(); CHB.push({ m, t: 0, v: _v.copy(P.pos).setY(P.pos.y + 1).sub(m.position).normalize().multiplyScalar(13).clone() }); }
/* 🙈 벽 틈에 숨기 */
const hideNear = () => { let b = null, bd = 2.5; for (const h of CAVE.hides) { const d = Math.hypot(P.pos.x - h.p.x, P.pos.z - h.p.z); if (d < bd) { bd = d; b = h; } } return b; };
function toggleHide() { if (!CAVE.on || P.down > 0) return; if (CAVE.hid) { const h = CAVE.hid.h; CAVE.hid = null; P.pos.copy(h.p).addScaledVector(h.n, .5).setY(caveH(h.p.x, h.p.z)); sfx.whoosh(); say('🏃 나왔다 — 낭떠러지로!', '#cfe8ff'); return; }
  const h = hideNear(); if (!h) return; const seen = STAGE.purs.some((q) => q.see && q.p.distanceTo(P.pos) < 13); CAVE.hid = { h, t: 0, seen, yaw: Math.atan2(-h.n.x, -h.n.z), out: 0 }; P.vel.set(0, 0, 0); P.dash = 0; if (!fp) viewMode(true); P.yaw = CAVE.hid.yaw; P.pitch = -.04; sfx.crumble();
  say(seen ? '⚠️ 들킨 채 숨었다 — 곧 끌려 나온다! 먼저 따돌려야 해' : '🙈 벽 틈에 숨었다 — 지나갈 때까지 기다려', seen ? '#ff8a7a' : '#bfe8ff'); }
function updateHide(dt) { const H = CAVE.hid, el = $('hideb'); { const n = P.down <= 0 && hideNear(); if (n) CAVE.cp = n.p; } if (el) { const h = H || (P.down <= 0 && hideNear()); el.style.display = h ? 'flex' : 'none'; if (h) { el.classList.toggle('on', !!H); const t = H ? '🏃 나가기' : '🙈 숨기'; if (el.firstChild.nodeValue !== t) el.firstChild.nodeValue = t; } }
  if (CAVE.slitM) CAVE.slitM.opacity = H ? 0 : time - (STAGE.frontT ?? -99) < 9 ? .16 + .09 * Math.sin(time * 6) : .09;   // 앞에서 올 땐 틈이 반짝여서 숨을 곳을 알려 줘요
  if (!H) return; H.t += dt; P.vel.set(0, 0, 0); P.pos.x += (H.h.at.x - P.pos.x) * Math.min(1, dt * 9); P.pos.z += (H.h.at.z - P.pos.z) * Math.min(1, dt * 9); let dy = P.yaw - H.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); P.yaw = H.yaw + clamp(dy, -1.05, 1.05); P.pitch = clamp(P.pitch, -.6, .5);
  const push = Math.hypot(stick.x, stick.y) > .85 || keys.KeyW || keys.KeyS || keys.KeyA || keys.KeyD; H.out = push ? H.out + dt : 0; if (H.out > .35) return toggleHide();   // 스틱을 꾹 밀면 나와요
  const nd = STAGE.near ?? 99; H.beat = (H.beat || 0) - dt; if (H.beat <= 0 && nd < 14) { H.beat = clamp(nd / 11, .38, 1.1); sfx.heart(clamp(1.1 - nd / 14, .15, .9)); }
  for (const q of STAGE.purs) if (!H.seen && !q.peek && H.t < 9 && q.st === 'sweep' && q.wait <= 0 && q.p.distanceTo(H.h.p) < 3.4) { q.peek = 1; q.wait = rnd(.9, 1.7); q.yaw = Math.atan2(P.pos.x - q.p.x, P.pos.z - q.p.z); setTimeout(() => (q.peek = 0), 9000); }   // 가끔 틈 앞에 멈춰 서서 두리번…
  if (nd < 9) H.near = 1; H.msg = H.seen ? '⚠️ 들켰다 — 빨리 나가서 도망쳐!' : nd < 5 ? '🤫 바로 앞이다… 숨 참아' : nd < 13 ? '👣 발소리가 다가온다…' : H.near ? '✅ 지나갔다 — 지금 나가자!' : '🙈 숨었다 — 조용하다…';
  if (H.seen && H.t > .9 && STAGE.purs.some((q) => q.p.distanceTo(P.pos) < 2.8)) { toggleHide(); hurtPlayer(12, _v.copy(H.h.n), .35); say('🧙 틈에서 끌려 나왔다!', '#ff7a6a'); } }
function setHeroGhost(on) { hero.traverse((o) => { if (o.isMesh && o.material) { o.material.transparent = on || o.material.opacity < 1; o.material.opacity = on ? .22 : 1; } }); }
function castStealth() { if (STAGE.stealth > 0 || STAGE.stealthCd > 0 || P.down > 0) { if (STAGE.stealthCd > 0) say(`👻 은신 ${Math.ceil(STAGE.stealthCd)}초`, '#aab'); return; }
  STAGE.stealth = 6; setHeroGhost(true); burst(_t1.copy(P.pos).add(_v.set(0, 1.2, 0)), 30, 5, 0x9fe8ff, .6, 0); say('👻 투명 은신 — 적이 못 본다 (공격하면 풀림)', '#bfe8ff'); }
function endStealth() { if (STAGE.stealth <= 0) return; STAGE.stealth = 0; STAGE.stealthCd = 10; setHeroGhost(false); }
function caveObjective() { if (!CAVE.on) return null;   // 다음 목표: 큰 던전 개미왕 → 마법문 (편지 없음)
  if (CAVE.pit) return { p: _t3.set(CAVE.pit.x, 0, CAVE.pit.z).clone(), label: '🕳 개미왕의 낭떠러지' };
  if (CAVE.stalker && CAVE.stalker.hp > 0) return { p: CAVE.arena ? CAVE.arena.c : CAVE.stalker.p, label: '👑 개미왕 던전' };
  return CAVE.gate ? { p: CAVE.gate.p, label: '🌀 마법문' } : null; }
function updateFlow(dt) {   // 미니맵·목표·은신 타이머
  if (STAGE.stealth > 0) { STAGE.stealth -= dt; if (STAGE.stealth <= 0) endStealth(); } STAGE.stealthCd = Math.max(0, STAGE.stealthCd - dt);
  const sb = $('stealth'); if (sb) { const show = STAGE.phase === 'horde' || CAVE.on; sb.style.display = show ? 'flex' : 'none'; sb.style.opacity = STAGE.stealth > 0 ? 1 : STAGE.stealthCd > 0 ? .45 : .9; }
  const hb = $('hush'); if (hb) { hb.style.display = CAVE.on ? 'flex' : 'none'; hb.classList.toggle('on', !!CAVE.hush); }   // 🤫 숨죽이기 버튼은 동굴에서만
  if (story) { const el = $('goal'), ph = STAGE.phase; el.style.display = 'none';
    el.textContent = CAVE.on ? (() => { const o = caveObjective(); if (!o) return `🕳 편지 ${STAGE.letters}/3`; const dx = o.p.x - P.pos.x, dz = o.p.z - P.pos.z, dist = Math.round(Math.hypot(dx, dz)); let rel = Math.atan2(dx, -dz) + P.yaw; rel = Math.atan2(Math.sin(rel), Math.cos(rel)); const arrow = ['⬆','↗','➡','↘','⬇','↙','⬅','↖'][(Math.round(rel / (Math.PI / 4)) + 8) % 8]; return CAVE.hid ? CAVE.hid.msg || '🙈 숨는 중' : `${arrow} ${o.label} ${dist}m · ${STAGE.seen ? '❗추격당하는 중 — 뛰어!' : CAVE.hush ? '🤫 숨죽이는 중' : STAGE.on ? (CAVE.pit ? '🧙 따돌리고 벽 틈에 🙈숨기' : CAVE.stalker && CAVE.stalker.hp > 0 ? '👑던전 개미왕+🧙군사 조심' : '🌀마법문 개방!') : '🐜추격개미 조심'}`; })() : ph === 'legion' ? `🌅 ${STAGE.world}스테이지 아침 — 마법사 군단 남은 ${enemies.length}명 (다 죽이면 ${stageBossName()})` : ph === 'boss' ? `👹 ${STAGE.world}스테이지 보스 ${stageBossName()}을 깨라 (깨면 밤)` : ph === 'fox' ? '🦊 밤 — 여우를 깨라 (깨면 산쪽 마법문)' : ph === 'king' ? (boss ? `👑 개미왕을 쓰러뜨려라 (약점: 머리·배) · 🐜 개미 군대 ${ARMY.list.length}마리 · 처치 ${ARMY.kills}` : KW.gate ? '🌀 빛기둥 마법문으로 가라' : '👑 땅이 울린다…') : ph === 'horde' ? `🧙 마법군사 ${enemies.length}명 추격! 🌀 산쪽 동굴문으로 탈출해라` : ''; if (!el.textContent) el.style.display = 'none'; }
  STAGE.mapT -= dt; if (STAGE.mapT > 0) return; STAGE.mapT = .06; const cv = $('minimap'); if (!cv) return;
  const show = started && (CAVE.on || STAGE.phase === 'horde' || STAGE.phase === 'legion' || STAGE.phase === 'fox' || STAGE.phase === 'king' || STAGE.phase === 'boss'); cv.style.display = show ? 'block' : 'none'; if (!show) return;
  const big = !!STAGE.mapBig, S = big ? 430 : 132; if (cv.width !== S) { cv.width = S; cv.height = S; } cv.classList.toggle('big', big);   // 🗺 미니맵 클릭 = 확대 지도 토글
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, k = big ? 1.9 : 1; g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(4,6,16,.82)';
  if (big) { g.fillRect(0, 0, W, H); g.strokeStyle = '#9ff0ff88'; g.lineWidth = 2; g.strokeRect(1, 1, W - 2, H - 2); }
  else { g.beginPath(); g.arc(W/2, H/2, W/2 - 2, 0, 7); g.fill(); g.strokeStyle = '#9ff0ff66'; g.lineWidth = 1; g.stroke(); }
  const dot = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r * k, 0, 7); g.fill(); };
  const clampEdge = (x, y, m) => { let dx = x - W/2, dy = y - H/2; const d = Math.hypot(dx, dy), mx = W/2 - m; if (d > mx) { dx *= mx / d; dy *= mx / d; } return [W/2 + dx, H/2 + dy]; };   // 작은 지도 밖이면 가장자리에 붙여 방향만
  let px = W/2, py = H/2;
  if (CAVE.on && CAVE.grid) { const N = CAVE.N, sc = big ? (W - 18) / (N * CAVE.T) : W / (N * CAVE.T), ox = big ? W/2 : W/2 - (P.pos.x - CAVE_OX) * sc, oz = big ? H/2 : H/2 - P.pos.z * sc;   // 확대 지도: 동굴 전체가 한 화면에, 좌표 그대로
    px = ox + (P.pos.x - CAVE_OX) * sc; py = oz + P.pos.z * sc;
    g.fillStyle = '#3a3f52'; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (CAVE.grid[i * N + j]) g.fillRect(ox + (i - N/2) * CAVE.T * sc, oz + (j - N/2) * CAVE.T * sc, CAVE.T * sc, CAVE.T * sc);
    { const o = caveObjective(); if (o) { const route = cavePath(P.pos, o.p); if (route.length > 1) { g.strokeStyle = '#e6d5ff'; g.lineWidth = 2.5 * k; g.setLineDash([4 * k, 3 * k]); g.beginPath(); g.moveTo(px, py); route.forEach((c) => g.lineTo(ox + (c.x - CAVE_OX) * sc, oz + c.z * sc)); g.stroke(); g.setLineDash([]); }   // 미니맵 점선 = 지금 가야 할 길 (내 위치에서 시작)
      const [tx, ty] = big ? [ox + (o.p.x - CAVE_OX) * sc, oz + o.p.z * sc] : clampEdge(ox + (o.p.x - CAVE_OX) * sc, oz + o.p.z * sc, 10);
      g.strokeStyle = '#ffe9a8'; g.lineWidth = 2 * k; g.beginPath(); g.arc(tx, ty, (6 + Math.sin(time * 5) * 1.5) * k, 0, 7); g.stroke(); } }
    for (const h of CAVE.hides) dot(ox + (h.p.x - CAVE_OX) * sc, oz + h.p.z * sc, 2.5, '#5fd38a');
    if (CAVE.lettersAt) CAVE.lettersAt.forEach((c, i) => { if (CAVE.letterMesh[i].visible) dot(ox + (c.x - CAVE_OX) * sc, oz + c.z * sc, 3, '#ffe9a8'); });
    if (CAVE.pathCells) for (const c of CAVE.pathCells) dot(ox + (c.x - CAVE_OX) * sc, oz + c.z * sc, 1.6, '#b08aff');
    for (const a of CAVE.ants) if (a.hp > 0) dot(ox + (a.p.x - CAVE_OX) * sc, oz + a.p.z * sc, a.king ? 7 : a.stalker ? 6 : a.boss ? 5 : 2.5, a.stalker ? '#ff2038' : a.boss ? '#ff7a30' : '#ffb040');
    for (const q of STAGE.purs) dot(ox + (q.p.x - CAVE_OX) * sc, oz + q.p.z * sc, 3.5, '#ff3a4a');
    if (CAVE.gate) { const gx = ox + (CAVE.gate.p.x - CAVE_OX) * sc, gy = oz + CAVE.gate.p.z * sc, [mx, my] = big ? [gx, gy] : clampEdge(gx, gy, 13);   // 🌀 탈출 마법문: 확대 지도에선 실제 좌표 한 지점에 정확히
      g.strokeStyle = '#fff'; g.lineWidth = 2.2 * k; g.beginPath(); g.arc(mx, my, (8.5 + Math.sin(time * 5) * 1.6) * k, 0, 7); g.stroke();
      dot(mx, my, 5.5, '#8a5cff'); g.font = `${Math.round(13 * k)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🌀', mx, my + 1);
      if (big) { g.font = 'bold 15px sans-serif'; g.fillStyle = '#e6d5ff'; g.strokeStyle = '#123'; g.lineWidth = 3; const ly = my < 34 ? my + 26 : my - 24, lx = Math.max(66, Math.min(W - 66, mx)); g.strokeText('🌀 탈출 마법문', lx, ly); g.fillText('🌀 탈출 마법문', lx, ly); } }
  } else { const sc = W / 320, ox = W/2 - P.pos.x * sc, oz = H/2 - P.pos.z * sc;
    for (const e of enemies) dot(ox + e.s.position.x * sc, oz + e.s.position.z * sc, 3, '#ff3a4a');
    for (const gh of ghosts.values()) if (gh.on) { const [fx, fy] = clampEdge(ox + gh.pos.x * sc, oz + gh.pos.z * sc, 8); dot(fx, fy, 4.5, GHOST_CSS[gh.i]); }
    for (const a of ARMY.list) if (a.t > 0 && !a.die) dot(ox + a.p.x * sc, oz + a.p.z * sc, 1.5, '#ffb040');
    if (boss) { const [bx, by] = clampEdge(ox + boss.g.position.x * sc, oz + boss.g.position.z * sc, 9); dot(bx, by, 7, '#ff5a20'); dot(bx, by, 3, '#fff0c0'); }
    if (CAVE.hole) { const [hx, hy] = clampEdge(ox + CAVE.hole.p.x * sc, oz + CAVE.hole.p.z * sc, 13);
      g.strokeStyle = '#fff'; g.lineWidth = 2 * k; g.beginPath(); g.arc(hx, hy, (7.5 + Math.sin(time * 5)) * k, 0, 7); g.stroke(); dot(hx, hy, 5, '#8a5cff');
      g.font = `${Math.round(12 * k)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🕳', hx, hy + 1);
      if (big) { g.font = 'bold 15px sans-serif'; g.fillStyle = '#e6d5ff'; g.fillText('🌀 산쪽 동굴문', Math.max(58, Math.min(W - 58, hx)), hy < 34 ? hy + 26 : hy - 24); } } }
  g.fillStyle = '#cfe8ff'; g.font = `bold ${Math.round(9 * k)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText('N', W/2, 11 * k + 2);   // 🧭 미니맵 위쪽은 늘 북쪽(-z)
  g.save(); g.translate(px, py); g.rotate(-P.yaw); g.fillStyle = 'rgba(160,220,255,.20)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 27 * k, -Math.PI/2 - .52, -Math.PI/2 + .52); g.closePath(); g.fill();   // 시야 부채꼴 = 지금 보는 방향
  g.fillStyle = '#fff'; g.strokeStyle = '#123'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -9 * k); g.lineTo(5.5 * k, 5.5 * k); g.lineTo(0, 3 * k); g.lineTo(-5.5 * k, 5.5 * k); g.closePath(); g.fill(); g.stroke(); g.restore(); }
function caveReset() { CAVE.burnSaid = 0; for (const a of CAVE.ants) { a.hp = a.king ? 48 + (STAGE.world - 1) * 16 : 0; a.st = 'patrol'; a.slow = 0; a.burn = 0; a.burnT = 0; a.smokeT = 0; a.scared = 0; a.lost = 0; a.p.copy(a.home); a.v.set(0, 0, 0); if (a.stalker) { a.path = []; a.pi = 0; a.repath = 0; } } for (const n of CAVE.nests) { n.used = true; n.g.visible = false; n.g.children.forEach((m) => m.scale.set(1, 1.3, 1)); }
  if (!CAVE.letterMesh) { CAVE.letterMesh = []; for (let k = 0; k < 3; k++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xffe9a8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); sp.scale.setScalar(2.2); CAVE.g.add(sp); CAVE.letterMesh.push(sp); } }
  const rooms = []; for (let i = 2; i < CAVE.N - 2; i++) for (let j = 2; j < CAVE.N - 2; j++) if (!CAVE.grid[i * CAVE.N + j] && Math.hypot(i - 1, j - 1) > 6) rooms.push([i, j]);
  CAVE.lettersAt = []; for (let k = 0; k < 3 && rooms.length; k++) { const [i, j] = rooms.splice(Math.random() * rooms.length | 0, 1)[0]; const c = caveC(i, j); CAVE.lettersAt.push(c); CAVE.letterMesh[k].position.set(c.x, 1.4, c.z); CAVE.letterMesh[k].visible = false; } }
const LETTER_LINES = ['✉️ 편지: \"빛나는 버섯을 따라가면 문이 보인다\"', '✉️ 편지: \"개미는 등불을 정면으로 비추면 움찔한다\"', '✉️ 편지: \"오래 머물수록 동굴이 거칠어진다. 서둘러라\"'];
function caveLetters(dt) { return;   // 편지 모드는 통합 전개에서 제거 — 개미왕만 남겨요
  if (!CAVE.lettersAt) return; CAVE.lettersAt.forEach((c, k) => { const m = CAVE.letterMesh[k]; if (!m.visible) return; m.position.y = 1.4 + Math.sin(time * 3 + k * 2) * .25;
  if (Math.hypot(P.pos.x - c.x, P.pos.z - c.z) < 1.8) { m.visible = false; STAGE.letters++; burst(_t1.copy(c).setY(1.4), 40, 6, 0xffe9a8, .7); say(`${LETTER_LINES[k]} (${STAGE.letters}/3)`, '#ffe9a8'); if (STAGE.letters >= 3) say('🌀 편지를 다 모았다 — 마법문이 열렸다!', '#e0c8ff'); } }); }
function updateDrone(dt) { if (!STAGE.on && !CAVE.on) { if (STAGE.drone) STAGE.drone.visible = false; return; }
  if (!STAGE.drone) { const g = new THREE.Group(); const body = new THREE.Mesh(new THREE.SphereGeometry(.22, 10, 8), new THREE.MeshStandardMaterial({ color: 0x8a94a8, roughness: .35, metalness: .7 })); g.add(body);
    const eye = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0x7ae8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); eye.scale.setScalar(.9); eye.position.z = .2; g.add(eye); scene.add(g); STAGE.drone = g;
    if (REAL) { body.geometry = new THREE.SphereGeometry(.17, 26, 18); body.material = REAL.std('metal', 0x4a5260); eye.scale.setScalar(.42); eye.material.opacity = .7; for (const [ge, x, y, z] of [[new THREE.TorusGeometry(.20, .022, 8, 30).rotateX(Math.PI / 2), 0, 0, 0], [new THREE.CylinderGeometry(.075, .09, .06, 20).rotateX(Math.PI / 2), 0, 0, .155]]) { const m = new THREE.Mesh(ge, body.material); m.position.set(x, y, z); g.add(m); } const l = new THREE.Mesh(new THREE.SphereGeometry(.055, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 3.2, 4) })); l.position.z = .17; g.add(l); } }
  const d = STAGE.drone; d.visible = !CAVE.hid; const tgt = CAVE.on ? (caveObjective() || {}).p : (CAVE.hole && CAVE.hole.p);
  const want = _t1.copy(P.pos).add(_v.set(Math.sin(P.yaw + 2.4) * 2.2, 2.1 + Math.sin(time * 2.4) * .18, Math.cos(P.yaw + 2.4) * 2.2));
  if (tgt && Math.random() < (CAVE.on ? .09 : .02)) spark(_t2.copy(d.position), _v.copy(tgt).sub(d.position).setY(0).normalize().multiplyScalar(7), 0x7ae8ff, .5, 0);   // 길잡이 빛 점
  d.position.lerp(want, Math.min(1, dt * 3.2)); if (tgt) d.lookAt(_t2.copy(tgt).setY(d.position.y)); }
function updateCave(dt) {
  STAGE.on = true; updateDrone(dt); if (CAVE.on) { STAGE.t += dt; caveLetters(dt); updatePursuers(dt); }
  if (!CAVE.on) {   // 지상: 동굴 입구 (스테이지에서는 여우를 깬 뒤 산쪽에 마법문으로 열려요)
    if (STAGE.phase !== 'horde') return;
    if (!CAVE.hole) { let p = null; if (NET.guest) { if (!NET.hole) return; p = new THREE.Vector3(...NET.hole.map((v) => num(v))); }
      if (STAGE.on && !p) { let bh = -1e9; for (let k = 0; k < 72; k++) { const a = k / 72 * 6.283, r = 122 + (k % 3) * 6, x = Math.cos(a) * r, z = Math.sin(a) * r, h = heightAt(x, z);   // ⛰️ 산쪽: 맵 가장자리 높은 곳
          if (h > bh && h > WATER + 2 && !buildings.some((b) => Math.abs(b.position.x - x) < b.userData.w / 2 + 3 && Math.abs(b.position.z - z) < b.userData.d / 2 + 3)) { bh = h; p = new THREE.Vector3(x, h, z); } } }
      for (let k = 0; k < 30 && !p; k++) { const a = rnd(0, 6.283), r = rnd(14, 22), x = clamp(P.pos.x + Math.cos(a) * r, -140, 140), z = clamp(P.pos.z + Math.sin(a) * r, -140, 140);
        if (!buildings.some((b) => Math.abs(b.position.x - x) < b.userData.w / 2 + 2 && Math.abs(b.position.z - z) < b.userData.d / 2 + 2) && heightAt(x, z) > WATER + .3) p = new THREE.Vector3(x, heightAt(x, z), z); }
      if (!p) return; const GT = RUINS.makeGate({ R: 6.4, beam: 60, tall: true }), hg = GT.g; hg.position.copy(p); hg.rotation.y = Math.atan2(-p.x, -p.z); crater(_t1.copy(p), 13, 0, false); { const q = ground.geometry.attributes.position, pa = q.array, W = GN + 1; for (let k = 0; k < pa.length; k += 3) { const d = Math.hypot(pa[k] - p.x, pa[k + 2] - p.z); if (d < 19) { const w = 1 - sstep(12, 19, d); pa[k + 1] += (p.y - .1 - pa[k + 1]) * w; } } q.needsUpdate = true; groundFull(); }   /* 문 앞은 평평한 제단 */
      scene.add(hg); CAVE.hole = { g: hg, p, tick: GT.tick }; killTrees(p, 17); impact(2); shake = Math.max(shake, .7); burst(_t1.copy(p).add(_v.set(0, 7, 0)), 140, 22, 0xb08aff, 1.2); say('🌀 산쪽 마법문·동굴 입구가 열렸다 — 보랏빛 기둥·미니맵을 따라 탈출해라!', '#cfb8ff'); }
    CAVE.hole.tick(dt);
    if (Math.hypot(P.pos.x - CAVE.hole.p.x, P.pos.z - CAVE.hole.p.z) < 4.8 && P.pos.y - CAVE.hole.p.y < 13 && !SW.on) caveEnter();
    return; }
  // 등불 = 시야
  updateLamp(dt); const L = SW.lamp, lit = L.on && L.over <= 0; CAVE.light.position.copy(P.pos).add(_v.set(0, 1.2, 0)); CAVE.hurtT = Math.max(0, CAVE.hurtT - dt); CAVE.light.intensity = (lit ? 15 : 23) + CAVE.hurtT * 46; CAVE.light.distance = lit ? 17 : 21; CAVE.light.color.setHex(CAVE.hurtT > 0 ? 0xffb08a : 0xffc98a);   // 피격 때 어두워지지 않고 따뜻하게 번쩍여요
  { const f = _t3.copy(aimDir()); CAVE.spot.position.copy(P.pos).add(_v.set(0, .9, 0)); CAVE.spot.target.position.copy(CAVE.spot.position).addScaledVector(f, 10); CAVE.spot.intensity = lit ? 58 : 0; }
  scene.fog.far = lit ? 82 : 64;
  if (CAVE.diaM) CAVE.diaM.opacity = .85 + Math.sin(time * 2.2) * .15;   // 💎 보라 다이아 은은한 맥동
  if (Math.random() < dt * .012) say(['🌑 어둠 속에서 누군가 속삭인다…', '🌑 발소리가 벽을 타고 온다…', '💎 천장 보라 다이아가 큰 길이 마법문 쪽이다'][Math.random() * 3 | 0], '#9a8aff');   // 공포 분위기 원리만 (Dark Meadow·Courier)
  if (P.dash > 0) caveNoise(13);   // 대시는 시끄러워요
  CAVE.stepT -= dt; if (CAVE.stepT <= 0) { CAVE.stepT = .45; const ps = Math.hypot(P.vel.x, P.vel.z); if (ps > 1.2 && P.dash <= 0) caveNoise(CAVE.hush ? 2 : 6.5); }   // 발소리: 🤫 숨죽이면 닿는 범위가 확 줄어요
  { const st = CAVE.stalker; if (st && st.hp > 0) { const dx = st.p.x - P.pos.x, dz = st.p.z - P.pos.z, d = Math.hypot(dx, dz), pan = d > .1 ? (dx * Math.cos(P.yaw) - dz * Math.sin(P.yaw)) / d : 0, vol = clamp(1 - d / 58, 0, 1);
      CAVE.antSndT -= dt; if (CAVE.antSndT <= 0) { CAVE.antSndT = clamp(d / 20, .34, 1.5); if (vol > .03) sfx.antStep(pan, .04 + vol * vol * .5); }   // 가까울수록 자주·크게, 좌우로 들려요
      CAVE.antCryT -= dt; if (CAVE.antCryT <= 0) { CAVE.antCryT = d < 18 ? rnd(3.5, 6) : rnd(7, 11); if (vol > .05) sfx.antCry(pan, .03 + vol * .16); } } }
  if (CAVE.arena && CAVE.arena.ring) { CAVE.arena.ring.material.opacity = .5 + Math.sin(time * 1.6) * .16;
    if (!CAVE.arenaSaid && CAVE.stalker && CAVE.stalker.hp > 0 && Math.hypot(P.pos.x - CAVE.arena.c.x, P.pos.z - CAVE.arena.c.z) < CAVE.arena.r + 4) { CAVE.arenaSaid = 1; impact(2); shake = Math.max(shake, .5); say('👑 큰 던전 — 개미왕이다! 이 안에서 싸워 쓰러뜨리면 🌀마법문이 개방돼요', '#ffb070'); } }
  // 둥지 (통합 전개에서는 숨김)
  for (const n of CAVE.nests) if (!n.used && Math.hypot(P.pos.x - n.p.x, P.pos.z - n.p.z) < 1.6) { n.used = true; n.g.children.forEach((m) => m.scale.multiplyScalar(.4)); swarmAlarm(_t1.copy(n.p)); }
  // 마법문
  if (CAVE.gate) { const G = CAVE.gate, kingAlive = CAVE.stalker && CAVE.stalker.hp > 0; G.sw.rotation.z += dt * 1.5; if (kingAlive && Math.hypot(P.pos.x - G.p.x, P.pos.z - G.p.z) < 2.2 && time - (CAVE.gateSaid || 0) > 4) { CAVE.gateSaid = time; say('🌀 마법문은 👑개미왕을 쓰러뜨려야 개방돼요', '#cfb8ff'); } if (!CAVE.done && !kingAlive && Math.hypot(P.pos.x - G.p.x, P.pos.z - G.p.z) < 1.8) { CAVE.done = true; burst(_t1.copy(G.p).add(_v.set(0, 2, 0)), 120, 14, 0xc8a8ff, 1); setTimeout(() => caveExit(true), 900); } }
  // 개미
  const hid = caveHidden(), me = _t2.copy(P.pos).add(_v.set(0, .5, 0)); let nB = 0, nL = 0; const ea = CAVE.antE.geometry.attributes.position.array; let ne = 0;
  for (const a of CAVE.ants) { if (a.hp <= 0) continue; a.t += dt; a.scared = Math.max(0, a.scared - dt); a.slow = Math.max(0, (a.slow || 0) - dt); a.bite -= dt;
    const d = a.p.distanceTo(P.pos), fwd = _v3.set(Math.sin(a.yaw), 0, Math.cos(a.yaw)), pSpd = Math.hypot(P.vel.x, P.vel.z), quiet = pSpd < 1.6 && P.dash <= 0, seeR = (a.king ? (CAVE.arena && Math.hypot(P.pos.x - CAVE.arena.c.x, P.pos.z - CAVE.arena.c.z) < CAVE.arena.r + 6 ? 24 : 0) : a.boss ? 14 : lit ? 11 : 4.5) * (CAVE.hush && P.dash <= 0 ? .38 : quiet && !lit ? .45 : 1), see = !hid && STAGE.stealth <= 0 && d < seeR && _v.copy(P.pos).sub(a.p).setY(0).normalize().dot(fwd) > .25 && caveLOS(a.p, me) || (a.king && !hid && STAGE.stealth <= 0 && CAVE.arena && Math.hypot(P.pos.x - CAVE.arena.c.x, P.pos.z - CAVE.arena.c.z) < CAVE.arena.r + 4);   // 앞쪽만 봐요 — 가만히·어둡게 있으면 못 보고 지나가요
    if (a.burn > 0) { a.burn -= dt; if (d < 40) { const asc0 = a.king ? 3.1 : a.boss ? 2.3 : 1; a.burnT = (a.burnT || 0) + dt * (isTouch ? 15 : 24) * (a.boss ? 1.5 : 1);   // 🔥 불타는 동안 몸(머리·가슴·배)에서 불꽃이 계속 올라요 — 기존 불티·연기 풀 재사용, 새 파일 0
        while (a.burnT >= 1) { a.burnT--; const al = rnd(-.85, .85) * asc0, sd = rnd(-.32, .32) * asc0; spark(_t1.set(a.p.x + Math.sin(a.yaw) * al + Math.cos(a.yaw) * sd, a.p.y + rnd(.45, .95) * asc0, a.p.z + Math.cos(a.yaw) * al - Math.sin(a.yaw) * sd), _v.set(rnd(-.5, .5) + a.v.x * .25, rnd(1.9, 3.4) * (a.boss ? 1.35 : 1), rnd(-.5, .5) + a.v.z * .25), [0xffd23c, 0xff8a1e, 0xff4d00, 0xffe9a8][Math.random() * 4 | 0], rnd(.4, .75), -2.6); }
        a.smokeT = (a.smokeT || 0) - dt; if (a.smokeT <= 0) { a.smokeT = a.boss ? .2 : .32; puff(_t1.copy(a.p).add(_v.set(0, .95 * asc0, 0)), 1.55 * asc0, 0xb34a08, .38, true); puff(_t1.copy(a.p).add(_v.set(0, 1.35 * asc0, 0)), 1.15 * asc0, 0x2e2622, 1.15); } } }
    if (see) { if (a.st !== 'chase' && time - (CAVE.said || 0) > 3) { CAVE.said = time; say(a.king ? '👑 개미왕이 너를 봤다! 던전 안에서 싸워라 — 공격·등불로 늦출 수 있어요' : '🐜 개미가 너를 봤다!', '#ffb080'); } a.st = 'chase'; a.last.copy(P.pos); a.lost = 0; }
    else if (a.st === 'chase' && !a.stalker) { a.lost += dt; if (a.lost > .7) a.st = 'search'; }   // 일반 개미는 금방 놓쳐요
    if (a.st === 'search') { a.lost += dt; if (a.lost > (a.stalker ? 999 : 4)) a.st = 'patrol'; }
    if (lit && d < 8.5 && _v.copy(a.p).sub(P.pos).setY(0).normalize().dot(_t1.copy(aimDir()).setY(0).normalize()) > .75) { a.scared = Math.max(a.scared, a.stalker ? 1.7 : 1.1); if (a.stalker && time - (CAVE.lampSaid || 0) > 8) { CAVE.lampSaid = time; say('🏮 등불에 추격 개미가 교란됐다 — 지금 달아나라!', '#ffd98a'); } }   // 등불을 정면으로 비추면 움찔·교란
    let tgt, spd; if (a.scared > 0) { tgt = _t1.copy(a.p).add(_v.copy(a.p).sub(P.pos).setY(0).normalize().multiplyScalar(3)); spd = 2.6; }
    else if (a.stalker && (a.st === 'chase' || a.st === 'search')) { a.repath -= dt; if (a.repath <= 0) { a.repath = 1.4; a.path = cavePath(a.p, see || d < 12 ? P.pos : a.last); a.pi = 1; } tgt = (a.path && a.path[a.pi]) || a.last; if (a.path && a.path[a.pi] && Math.hypot(tgt.x - a.p.x, tgt.z - a.p.z) < .8) a.pi++; spd = d > 38 ? 4.9 : 4.05; }   // 추격 개미: 느리지만 길 따라 끝까지 (멀면 살짝 따라잡기)
    else if (a.st === 'chase') { tgt = P.pos; spd = (a.boss ? 3.6 : 4.4) + Math.min(1, STAGE.t / 90); }   // 개미 전체 느리게, 오래 있을수록 조금만 거칠어짐
    else if (a.st === 'search') { tgt = _t1.copy(a.last).add(_v.set(Math.cos(a.t) * 2.5, 0, Math.sin(a.t) * 2.5)); spd = 2.8; }
    else { if (a.t > a.wt) { a.wt = a.t + rnd(3, 7); const wr = a.king ? CAVE.arena.r * .55 : 9; a.wp = a.home.clone().add(_v.set(rnd(-wr, wr), 0, rnd(-wr, wr))); } tgt = a.wp || a.home; spd = a.king ? 1.8 : 1.4; }   // 순찰은 느릿느릿 — 못 보고 지나가기도 해요
    if (a.slow > 0) spd *= .32;   // 공격 맞으면 속도만 확 늦어져요
    const want = _v.copy(tgt).sub(a.p).setY(0), wl = want.length(); if (wl > .3) { want.multiplyScalar(spd / wl); a.v.lerp(want, Math.min(1, dt * 4)); } else a.v.multiplyScalar(.8);
    let nx = a.p.x + a.v.x * dt, nz = a.p.z + a.v.z * dt; if (caveSolid(nx, a.p.z)) { nx = a.p.x; a.v.x *= -.3; } if (caveSolid(a.p.x, nz)) { nz = a.p.z; a.v.z *= -.3; } a.p.x = nx; a.p.z = nz; if (a.king && CAVE.arena) { const dx = a.p.x - CAVE.arena.c.x, dz = a.p.z - CAVE.arena.c.z, dl = Math.hypot(dx, dz), mx = CAVE.arena.r - 1.5; if (dl > mx) { a.p.x = CAVE.arena.c.x + dx / dl * mx; a.p.z = CAVE.arena.c.z + dz / dl * mx; } } a.p.y = caveH(a.p.x, a.p.z);
    const sp = Math.hypot(a.v.x, a.v.z); if (sp > .3) { let dy = Math.atan2(a.v.x, a.v.z) - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); a.yaw += clamp(dy, -6 * dt, 6 * dt); }
    if (a.st === 'chase' && d < (a.king ? 3.1 : a.boss ? 2.2 : 1.2) && a.bite <= 0 && !climb.cling) { a.bite = .8; hurtPlayer(a.king ? 18 : a.boss ? 14 : 6, _v.copy(P.pos).sub(a.p).setY(0).normalize(), a.boss ? .38 : .24); if (a.boss) say(a.king ? '👑 개미왕이 물었다! 도망치거나 숨거나 집중 공격!' : '👑 개미보스가 물었다! 도망치거나 숨거나 집중 공격!', '#ffb070'); }
    const bob = Math.abs(Math.sin(a.t * sp * 2.2)) * .05, asc = a.king ? 3.1 : a.boss ? 2.3 : 1, bi = nB; _ce.set(0, a.yaw, 0); _cq.setFromEuler(_ce); _cs.set(asc, asc, asc); CAVE.antB.setMatrixAt(nB++, _cm.compose(_t1.copy(a.p).setY(a.p.y + bob), _cq, _cs));
    const fl = a.burn > 0 ? .75 + Math.sin(a.t * 26 + a.ph) * .25 : 0; CAVE.antB.setColorAt(bi, fl ? _cc.setRGB(1 + fl * 1.9, 1 + fl * .55, 1 - fl * .55) : _cc.setRGB(1, 1, 1));   // 🔥 불탈 땐 몸이 주황으로 달아올라 깜빡여요
    for (let k = 0; k < 3; k++) { const sw = Math.sin(a.t * (3 + sp * 3) + k * 2.1 + a.ph) * .45 * Math.min(1, sp / 2 + .1); _ce.set(0, a.yaw + sw * (k % 2 ? 1 : -1), 0); _cq.setFromEuler(_ce);
      CAVE.antL.setMatrixAt(nL++, _cm.compose(_t1.copy(a.p).add(_v.set(Math.sin(a.yaw), 0, Math.cos(a.yaw)).multiplyScalar((.45 - k * .35) * asc)), _cq, _cs)); }
    ea[ne++] = a.p.x + Math.sin(a.yaw) * 1.02 * asc; ea[ne++] = a.p.y + .62 * asc; ea[ne++] = a.p.z + Math.cos(a.yaw) * 1.02 * asc; }
  CAVE.antB.count = nB; CAVE.antL.count = nL; CAVE.antB.instanceMatrix.needsUpdate = CAVE.antL.instanceMatrix.needsUpdate = true; if (CAVE.antB.instanceColor) CAVE.antB.instanceColor.needsUpdate = true; CAVE.antE.geometry.setDrawRange(0, ne / 3); CAVE.antE.geometry.attributes.position.needsUpdate = true;
}
/* ✨ 광속 상승·하강: 위/아래 버튼을 두 번 톡톡 → 마법진이 그려지고 빛의 속도로 솟구치거나 내리꽂혀요 */
let warp = null, warpCd = 0;
function castWarp(dir) {
  if (warp || warpCd > 0 || P.down > 0 || !started) return; if (CAVE.on) { say('🕳 동굴 안에선 광속 이동 대신 점프만 돼요', '#bfe8ff'); return; }
  const a = P.pos.clone(), sup = supportH(P.pos.x, P.pos.z, P.pos.y), b = a.clone(); b.y = dir > 0 ? Math.min(CEIL - 4, Math.max(a.y + 90, sup + 90)) : sup; if (SPACE.on) b.y = clamp(a.y + dir * 80, SPC.C.y - 190, SPC.C.y + 190);
  if (dir < 0 && a.y - sup < 4) { say('이미 땅이에요', '#dff4ff'); return; }
  const col = dir > 0 ? 0x9ff0ff : 0xffc070, c0 = makeCircle(_t1.copy(a).add(_v.set(0, .15, 0)), _v2.set(0, 1, 0), 3.2, col, 1), c1 = makeCircle(_t1.copy(b).add(_v.set(0, dir > 0 ? -1.2 : .15, 0)), _v2.set(0, 1, 0), 4.2, col, 1);
  warp = { dir, a, b, t: 0, c0, c1, col }; P.vel.set(0, 0, 0); sfx.domain(); try { navigator.vibrate && CFG.vib && navigator.vibrate(18); } catch (_) {} }
function updateWarp(dt) { warpCd = Math.max(0, warpCd - dt); if (P.floatT > 0) P.floatT -= dt; if (!warp) return; const W = warp; W.t += dt;
  const draw = sstep(0, .32, W.t); W.c0.material.opacity = draw * .95; W.c0.rotation.z += dt * (4 + draw * 10); W.c0.scale.setScalar(3.2 * (.4 + .6 * draw));
  if (W.t < .32) { P.pos.copy(W.a); P.vel.set(0, 0, 0); if (Math.random() < .7) spark(_t1.copy(W.a).add(_v.set(rnd(-2, 2), 0, rnd(-2, 2))), _v2.set(0, W.dir * rnd(4, 12), 0), W.col, .5, 0); return; }   // 마법진을 그리는 동안 제자리
  const k = Math.min(1, (W.t - .32) / .16); if (!W.go) { W.go = true; fovPunch = Math.max(fovPunch, 14); shake = Math.max(shake, .5); sfx.whoosh(); }
  P.pos.lerpVectors(W.a, W.b, k * k * (3 - 2 * k)); P.vel.set(0, 0, 0); W.c1.material.opacity = k; W.c1.rotation.z -= dt * 8;
  for (let i = 0; i < 6; i++) spark(_t1.lerpVectors(W.a, W.b, Math.random() * k).add(_v.set(rnd(-.5, .5), 0, rnd(-.5, .5))), _v2.set(0, W.dir * 30, 0), i % 2 ? 0xffffff : W.col, .35, 0);   // 빛 기둥 꼬리
  if (k >= 1) { burst(_t1.copy(W.b).add(_v.set(0, 1, 0)), 50, 16, W.col, .6);
    if (W.dir > 0) { P.floatT = 1.6; say('✨ 광속 상승', '#9ff0ff'); }
    else { shockRing(_t1.copy(W.b).add(_v.set(0, .4, 0)), 18, 0xffc070); impact(1); shake = .9; sfx.boom(.9); if (W.b.y <= heightAt(W.b.x, W.b.z) + .2) crater(_t1.set(W.b.x, 0, W.b.z), 5, 1.2); say('✨ 광속 하강', '#ffc070'); }
    const c0 = W.c0, c1 = W.c1; setTimeout(() => killMesh(c0, c1), 450); warp = null; warpCd = 1.2; } }
/* 🐾 편한 점프: 작아졌을 때 벽에 붙으면 ⤴ — 누를 때마다 창틀 한 칸(3m)씩, 맨 위면 옥상으로 */
const climb = { b: null, cling: null, hop: null, chk: 0 };
function climbFind() { let best = null, bd = 1.6; for (const b of buildings) { const u = b.userData; if (u.cracking) continue; const lx = P.pos.x - b.position.x, lz = P.pos.z - b.position.z, ex = Math.abs(lx) - u.w / 2, ez = Math.abs(lz) - u.d / 2, top = b.position.y + u.h / 2;
    if (P.pos.y > top - .3) continue; const d = Math.max(ex, ez); if (d < bd && d > -.1 && Math.min(ex, ez) < .4) { bd = d; best = b; } } return best; }
function climbGo() { const b = climb.b || climb.cling; if (!b || climb.hop) return; const u = b.userData, base = b.position.y - u.h / 2, top = base + u.h, a = P.pos.clone();
  const next = base + (Math.floor((P.pos.y - base) / 3) + 1) * 3, onRoof = top - next < 2.2, t = a.clone();
  if (onRoof) { const lx = P.pos.x - b.position.x, lz = P.pos.z - b.position.z; t.set(b.position.x + clamp(lx, -u.w / 2 + .9, u.w / 2 - .9), top, b.position.z + clamp(lz, -u.d / 2 + .9, u.d / 2 - .9)); }
  else t.y = next;
  climb.hop = { a, t, k: 0, b, roof: onRoof }; P.vel.set(0, 0, 0); sfx.whoosh(); }
function updateClimb(dt) { const el = $('climb'); if (!TINY.on) { if (el && el.style.display !== 'none') el.style.display = 'none'; climb.cling = null; return; }
  if (climb.hop) { const H = climb.hop; H.k = Math.min(1, H.k + dt / .32); P.pos.lerpVectors(H.a, H.t, H.k); P.pos.y += Math.sin(H.k * Math.PI) * .9; P.vel.set(0, 0, 0);
    if (H.k >= 1) { climb.hop = null; climb.cling = H.roof ? null : H.b; if (H.roof) puff(_t1.copy(P.pos).add(_v.set(0, .1, 0)), .6, 0x9a958c, .5); } }
  else if (climb.cling) { P.vel.set(0, 0, 0); if (MV.lengthSq() > .2 || held.down) climb.cling = null; }
  climb.chk -= dt; if (climb.chk < 0) { climb.chk = .1; climb.b = climb.hop ? null : climbFind(); }
  const show = !!(climb.b || climb.cling) && !climb.hop; if (el) el.style.display = show ? 'flex' : 'none'; }

function makeIKLab() {   // 🧪 기술연습장 (?lab=ik): 계단 7칸 + 경사 블록에서 발 IK를 확인해요 (본 게임엔 안 생겨요)
  const mat = new THREE.MeshStandardMaterial({ color: 0xc9c2b4, roughness: .9 }), x0 = P.pos.x + 6, z0 = P.pos.z;
  for (let i = 0; i < 7; i++) { const h = .35 * (i + 1), m = new THREE.Mesh(new THREE.BoxGeometry(1.4, h, 3), mat), g = heightAt(x0 + i * 1.4, z0);
    m.position.set(x0 + i * 1.4, g + h / 2, z0); m.castShadow = m.receiveShadow = true; m.userData = { w: 1.4, h, d: 3, col: 0xc9c2b4, type: 'lab' }; scene.add(m); buildings.push(m); }
  for (let i = 0; i < 10; i++) { const h = .12 * (i + 1), m = new THREE.Mesh(new THREE.BoxGeometry(.6, h, 3), mat), g = heightAt(x0 + i * .6, z0 + 5);
    m.position.set(x0 + i * .6, g + h / 2, z0 + 5); m.receiveShadow = true; m.userData = { w: .6, h, d: 3, col: 0xc9c2b4, type: 'lab' }; scene.add(m); buildings.push(m); }
  say('🧪 IK 연습장: 계단(오른쪽)·경사(앞) — 올라가 보세요', '#bfe');
}
let castGlowT = 0, boilT = 0, bossAuto = 0;   // 보스는 마법사를 모두 쓰러뜨리면 등장
const handGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0x8fe6ff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 })); handGlow.scale.setScalar(2.2); scene.add(handGlow);
scene.add(hero);
let dashDirO = null;   /* 👍 엄지 방향으로 대시할 때 쓰는 방향 */
const P = { pos: new THREE.Vector3(0, 3, 0), vel: new THREE.Vector3(), yaw: 0, pitch: -.15, dash: 0, knock: 0 };
/* ---------- 🤸 곡예 동작: 대시 공중제비·옆돌기, 점프 플립, 슈퍼히어로 착지, 맞으면 회전하며 날아감, 잔상 ---------- */
hero.userData.speedScale = 1.7; hero.userData.cadence = 1.1; hero.userData.runStyle = 1.25;   // 땅에서 영상처럼 크게 뛰어요
const acro = new THREE.Group(); acro.position.y = 1; hero.add(acro); const acroS = new THREE.Group(), acroIn = new THREE.Group(); acro.add(acroS); acroS.add(acroIn);
{ const gnd = new Set((hero.userData.ground || []).map(([m]) => m)); for (const c of [...hero.children]) if (c !== acro && !gnd.has(c)) acroIn.add(c); acroIn.position.y = -1; }   /* 몸 전체를 묶음째 1 내려요 — 예전엔 부품마다 내렸는데 애니메이션이 몸 높이를 매 프레임 덮어써서 1.15m 떠 있었어요 */
const ACR = { kind: null, t: 0, dur: 0, ax: 'x', sg: 1, turns: 1, lean: 0, leanV: 0, prevAlt: 0, prevVy: 0, air: 0, flipped: false, sink: 0, ghostT: 0, knock: 0 };
function acroStart(kind, ax, sg, dur, turns = 1) { if (ACR.kind === 'tumble' && kind !== 'tumble') return; Object.assign(ACR, { kind, ax, sg, dur, turns, t: 0 }); }
function acroOnDash(dir) {   // 대시: 출발점 흙먼지 → 진행 방향으로 몸이 길게 늘어남 + 잔상 + 옆으로 스치는 속도선 → 도착하면 눌렸다 출렁
  ACR.dash = { t: 0, dir: dir.clone().setY(0).normalize(), lines: 0 };
  const gy = Math.max(heightAt(P.pos.x, P.pos.z), P.pos.y - 1.2);
  for (let i = 0; i < 9; i++) { const sp = _t1.set(P.pos.x + rnd(-.8, .8), gy + rnd(.2, .9), P.pos.z + rnd(-.8, .8)); puff(sp.addScaledVector(dir, -rnd(.5, 1.5)), rnd(1.2, 2.4), (hero.userData.alt || 0) > 2 ? 0xf2f6fa : 0xb39672, rnd(.4, .8)); }
  if ((hero.userData.alt || 0) < 2) for (let i = 0; i < 10; i++) spark(_t1.set(P.pos.x, gy + .3, P.pos.z), _v.copy(dir).multiplyScalar(-rnd(6, 14)).add(_v2.set(rnd(-3, 3), rnd(2, 6), rnd(-3, 3))), 0x8a7050, .45, 9);   // 튀는 흙
  fovPunch = Math.max(fovPunch, 9); camKick = Math.max(camKick, 1.4); if (!TINY.on && !CAVE.on) { ACT.boom(_t1.copy(P.pos).add(_v.set(0, 1.2, 0)).addScaledVector(dir, 1), dir, (hero.userData.alt || 0) > 2 ? 1.25 : .8); sfx.pass(1.2); }
}
const streakMat = new THREE.LineBasicMaterial({ color: 0x15151c, transparent: true, opacity: .8, fog: false });
function speedStreak(dir) {   // 몸 옆을 스치는 가는 검은 선
  const side = _t2.set(-dir.z, 0, dir.x), off = rnd(.9, 2.2) * (Math.random() < .5 ? -1 : 1), L = rnd(3, 6);
  const a = P.pos.clone().addScaledVector(side, off).add(_v.set(0, rnd(.3, 2.4), 0)).addScaledVector(dir, rnd(-1, 1.5)), b = a.clone().addScaledVector(dir, -L);
  const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), streakMat.clone()); scene.add(ln); let t = 0;
  spells.push({ update(dt) { t += dt; ln.material.opacity = .8 * (1 - t / .22); if (t > .22) { scene.remove(ln); ln.geometry.dispose(); ln.material.dispose(); return false; } return true; } });
}
const ghostMat = new THREE.MeshBasicMaterial({ color: 0x5a86ff, transparent: true, opacity: .35, depthWrite: false });   // 몸 색 반투명 잔상
const heroNodes = []; hero.traverse((o) => heroNodes.push(o));
const afterImgs = [];
for (let i = 0; i < (isTouch ? 6 : 7); i++) {   // 잔상용 복제본 (재질만 반투명 청록)
  const ud = hero.userData; hero.userData = {}; const gh = hero.clone(); hero.userData = ud;
  const nodes = []; gh.traverse((o) => { nodes.push(o); if (o.isMesh) { o.material = ghostMat.clone(); o.onBeforeRender = () => {}; o.castShadow = false; } });
  (ud.ground || []).forEach(([m]) => { const k = heroNodes.indexOf(m); if (k >= 0) nodes[k].visible = false; });
  gh.visible = false; scene.add(gh); afterImgs.push({ g: gh, nodes, t: 9 });
}
const heroBlade = ACT.giveBlade(hero);
let afterHead = 0;
function spawnAfter(op = .38) { const G = afterImgs[afterHead]; afterHead = (afterHead + 1) % afterImgs.length; if (!G) return;
  for (let i = 0; i < heroNodes.length && i < G.nodes.length; i++) { const a = heroNodes[i], b = G.nodes[i]; b.position.copy(a.position); b.quaternion.copy(a.quaternion); b.scale.copy(a.scale); }
  G.g.visible = true; G.t = 0; G.op = op; }
function updateAcro(dt) {
  const sup = supportH(P.pos.x, P.pos.z, P.pos.y);
  { const M = hero.userData.motion, a = M ? performance.now() * .001 - M.castAt : 9, on = !!slashWin || (M && M.castKey === 'bigslash' && a < .85); if (M) M.ready = slashWin ? 1 : 0; if (heroBlade) { heroBlade.visible = on; heroBlade.userData.steel.emissiveIntensity = slashWin ? .9 + Math.sin(time * 18) * .3 : .35; } }   // 🗡️ 벨 때만 검을 뽑아요
  const alt = P.pos.y - sup, hsp = Math.hypot(P.vel.x, P.vel.z); hero.userData.alt = alt;   // 지붕 위에 서 있어도 땅으로 쳐요
  // 슈퍼히어로 착지: 빠르게 떨어지다 땅에 닿으면 한쪽 무릎 꿇고 쿵
  if (ACR.prevVy < -22 && P.vel.y > -4) { ACR.sink = 1; impact(1); shake = Math.max(shake, .5); sfx.boom(.5); shockRing(_t1.copy(P.pos).setY(heightAt(P.pos.x, P.pos.z)), 10, 0xdfe8ff); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; puff(_t1.set(P.pos.x + Math.cos(a) * 1.5, heightAt(P.pos.x, P.pos.z) + .4, P.pos.z + Math.sin(a) * 1.5), rnd(2, 3.5), 0xb8b0a4, 1.2); } }
  if (ACR.prevVy < 5 && P.vel.y > 9 && !ACR.flipped && hsp < 60) { ACR.flipped = true; acroStart('flip', 'x', 1, .55); }   // 뛰어오르면 공중제비
  if (Math.abs(P.vel.y) < 1.5) ACR.flipped = false;
  if (P.knock > 1.3 && ACR.knock <= 1.3) acroStart('tumble', 'x', -1, .85, 2);   // 맞아서 날아가면 빙글빙글
  ACR.knock = P.knock; ACR.prevAlt = alt; ACR.prevVy = P.vel.y;
  ACR.sink = Math.max(0, ACR.sink - dt * 2.4);
  // 빠르게 날면 슈퍼맨처럼 몸이 수평으로 (스프링으로 부드럽게)
  const leanT = alt > 2.5 ? clamp((hsp - 18) / 40, 0, 1) * 1.05 : 0;
  ACR.leanV += ((leanT - ACR.lean) * 30 - ACR.leanV * 8) * dt; ACR.lean += ACR.leanV * dt;
  let fx = 0, fz = 0;
  if (ACR.kind) { ACR.t += dt; const k = Math.min(1, ACR.t / ACR.dur), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2, ang = e * 6.283 * ACR.turns * ACR.sg;
    if (ACR.ax === 'x') fx = ang; else fz = ang;
    if ((ACR.t * 60 | 0) % 3 === 0) spawnAfter();
    if (k >= 1) ACR.kind = null; }
  else if (P.dash > 0 && (ACR.ghostT += dt) > .035) { ACR.ghostT = 0; spawnAfter(); }
  else if (hsp > (P.grounded ? 7 : 18) && (ACR.ghostT += dt) > (P.grounded ? .075 : .06)) { ACR.ghostT = 0; spawnAfter(P.grounded ? .2 : .26); }   /* 빨리 달리거나 날 때도 옅은 잔상이 남아요 */
  let sx = 1, sy = 1, sz = 1, ry = 0;
  if (ACR.dash) { const D = ACR.dash; D.t += dt; const t = D.t;
    ry = Math.atan2(D.dir.x, D.dir.z) - hero.rotation.y;   // 늘어나는 방향 = 대시 방향
    if (t < .05) { const k = t / .05; sx = 1 + .25 * k; sy = 1 - .2 * k; sz = 1 - .25 * k; }   // 출발 직전 웅크림
    else if (t < .3) { const k = Math.sin(Math.min(1, (t - .05) / .25) * Math.PI * .5); const st = 1 - Math.max(0, (t - .22) / .08); sz = 1 + 1.5 * k * st; sx = sy = 1 - .3 * k * st; }   // 길게 늘어남
    else { const k = t - .3, w = Math.exp(-k * 7) * Math.cos(k * 26); sz = 1 - .32 * w; sx = 1 + .28 * w; sy = 1 + .1 * w; }   // 도착: 눌렸다 출렁
    if (t < .3 && (D.lines += dt) > .03) { D.lines = 0; speedStreak(D.dir); speedStreak(D.dir); }
    if (t > .75) ACR.dash = null; }
  acro.rotation.set(ACR.lean + fx + ACR.sink * .35, 0, fz);
  acroS.rotation.y = ry; acroS.scale.set(sx, sy, sz); acroIn.rotation.y = -ry;
  acro.position.y = 1 - ACR.sink * .45 + (ACR.kind === 'flip' || ACR.kind === 'cart' ? Math.sin(Math.min(1, ACR.t / ACR.dur) * Math.PI) * .6 : 0);
  if (P.dash > 0 && Math.random() < .8) { const b = _t1.copy(P.pos).add(_v.set(rnd(-.6, .6), rnd(.4, 2), rnd(-.6, .6))); spark(b, _v2.copy(P.vel).multiplyScalar(-.35), 0xdff4ff, .25, 0); }   // 속도선
  for (const G of afterImgs) { if (G.t > .3) { if (G.g.visible) G.g.visible = false; continue; } G.t += dt; const op = (G.op ?? .38) * (1 - G.t / .3); G.g.traverse((o) => { if (o.isMesh) o.material.opacity = op; }); }
}

/* 🌬️ 비행 손맛: 건물 스치기 바람 · 물보라 · 저공 먼지 · 오래 날수록 붙는 순항 속도 · 기울기 */
let glide = false, passT = 0, sprayT = 0, camBank = 0, cruise = 0;
function flightFx(raw, sp, fast) { passT -= raw; if (!fast) return; const alt = hero.userData.alt || 0;
  if (sp > 26 && passT <= 0) for (const b of buildings) { const u = b.userData, dx = Math.abs(P.pos.x - b.position.x) - u.w / 2, dz = Math.abs(P.pos.z - b.position.z) - u.d / 2, dy = Math.abs(P.pos.y - b.position.y) - u.h / 2; if (dy < 0 && Math.max(dx, dz) < 4.2 && Math.max(dx, dz) > 0 && Math.min(dx, dz) < 1) { passT = .4; sfx.pass(Math.min(1.4, sp / 40)); shake = Math.max(shake, .16); fovPunch = Math.max(fovPunch, 3); break; } }
  if (sp > 16 && (sprayT += raw) > .045) { sprayT = 0; const g = heightAt(P.pos.x, P.pos.z), wet = g < WATER, base = wet ? WATER : g, h = P.pos.y - base; if (h < 5.5 && h > .3) { const s = _v.copy(P.vel).setY(0).normalize(), k = 1 - h / 6; for (const q of [-1, 1]) { _t1.set(P.pos.x - s.z * q * .8, base + .15, P.pos.z + s.x * q * .8).addScaledVector(s, -1.2); if (wet) { for (let i = 0; i < 3; i++) spark(_t1, _v2.set(-s.z * q * rnd(3, 8), rnd(4, 11) * k, s.x * q * rnd(3, 8)).addScaledVector(s, -rnd(0, 6)), 0xe8f6ff, rnd(.35, .7), 16); if (Math.random() < .35) puff(_t1, 2.2, 0xeef8ff, .7); } else if (alt > .4 && Math.random() < .5) puff(_t1, 2.4 * k + .8, 0xb0a898, .9); } } } }
function castPose(key) { const M = (REMOTE_H || hero).userData.motion; if (M) { M.castKey = key; M.castAt = performance.now() * .001; } camKick = Math.max(camKick, .5); P.vel.addScaledVector(aimDir(), -3); castGlowT = .45; if (key !== 'bigslash') castSeal(key); }   // 시전 반동 · 카메라 킥 · 손 빛

// 하얀 궤적 리본
const TN = 60, trailPts = []; for (let i = 0; i < TN; i++) trailPts.push(new THREE.Vector3(0, 3, 0));
const trailGeo = new THREE.BufferGeometry(), trailArr = new Float32Array(TN * 6), trailA = new Float32Array(TN * 2);
trailGeo.setAttribute('position', new THREE.BufferAttribute(trailArr, 3)); trailGeo.setAttribute('alpha', new THREE.BufferAttribute(trailA, 1));
{ const idx = []; for (let i = 0; i < TN - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } trailGeo.setIndex(idx); for (let i = 0; i < TN; i++) trailA[i * 2] = trailA[i * 2 + 1] = 1 - i / (TN - 1); }
const trail = new THREE.Mesh(trailGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: 'attribute float alpha; varying float va; void main(){va=alpha; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  uniforms: { uK: { value: 0 } }, fragmentShader: 'uniform float uK; varying float va; void main(){float e=pow(va,1.6);gl_FragColor=vec4(mix(vec3(.35,.7,1.2),vec3(1.3),e),e*uK*.6);}' }));   /* 대시할 때만 보여요 */
trail.frustumCulled = false; scene.add(trail);
function updateTrail() {
  const U = trail.material.uniforms.uK, on = P.dash > 0;
  U.value = on ? Math.min(1, U.value + .25) : Math.max(0, U.value - .06);
  if (U.value <= 0) { for (const q of trailPts) q.copy(P.pos).add(_v.set(0, .9, 0)); trail.visible = false; return; }   /* 대시가 아닐 땐 선을 접어 둬요 */
  trail.visible = true;
  trailPts.unshift(trailPts.pop().copy(P.pos).add(_v.set(0, .9, 0)));
  for (let i = 0; i < TN; i++) {
    const a = trailPts[i], b = trailPts[Math.min(i + 1, TN - 1)], pv = trailPts[Math.max(i - 1, 0)];
    const dir = _v.copy(pv).sub(b); if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
    const side = dir.cross(_v2.copy(camera.position).sub(a)).normalize(), w = .26 * (1 - i / TN) + .02;
    trailArr[i * 6] = a.x + side.x * w; trailArr[i * 6 + 1] = a.y + side.y * w; trailArr[i * 6 + 2] = a.z + side.z * w;
    trailArr[i * 6 + 3] = a.x - side.x * w; trailArr[i * 6 + 4] = a.y - side.y * w; trailArr[i * 6 + 5] = a.z - side.z * w;
  }
  trailGeo.attributes.position.needsUpdate = true;
}

/* ---------- 적 (방어막 눈알) — 맞으면 날아가 땅을 부수고, 적 마법은 내 마법으로 상쇄 ---------- */
const enemies = [], bolts = []; let waveT = 0;
function spawnEnemies(n = 10) {
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: eyeTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.setScalar(3.2);
    const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: hexTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .8 })); h.scale.setScalar(4.6);
    const bx = rnd(-90, 90), bz = rnd(-90, 90), base = new THREE.Vector3(bx, Math.max(heightAt(bx, bz), WATER) + rnd(14, 30), bz);
    s.position.copy(base); h.position.copy(base); scene.add(s, h);
    enemies.push({ s, h, base, ph: rnd(0, 6), hp: 3, cd: rnd(2, 5), pull: null, fly: null });
  }
}
function clearEnemies() { for (const e of enemies) { cancelCast(e, false); scene.remove(e.s, e.h); } enemies.length = 0; for (const b of bolts) scene.remove(b.m); bolts.length = 0; }
function makeBolt(from, big = Math.random() < .35) {
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: big ? 0xff4a1a : 0xff9a3a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  m.scale.setScalar(big ? 4 : 1.6); if (REAL) { REAL.fireSprite(m.material); m.scale.multiplyScalar(1.7); } m.position.copy(from); scene.add(m);
  bolts.push({ m, v: _v.copy(P.pos).add(_t1.set(0, 1, 0)).sub(from).normalize().multiplyScalar(big ? 15 : 24).clone(), t: 0, big });
  if (!applying && NET.host) { const b = bolts[bolts.length - 1]; NET.ev('bo', from.toArray().map(n1), b.v.toArray().map(n1), big ? 1 : 0); }
}
function killBolt(i, clash) { const b = bolts[i]; if (clash) { burst(b.m.position, 40, 14, 0xffe0a0, .6); shockRing(b.m.position, b.big ? 10 : 5, 0xffd080); sfx.boom(.4); } scene.remove(b.m); b.m.material.dispose(); bolts.splice(i, 1); }
function clashBoltsNear(p, R) { if (KW.on) armyHit(p, R, 2); for (let i = bolts.length - 1; i >= 0; i--) if (bolts[i].m.position.distanceTo(p) < R) killBolt(i, true); for (const e of enemies) if (e.cast && !e.cast.fired && e.cast.circ.position.distanceTo(p) < R) cancelCast(e, true); for (const c of [...bossCasts]) if (c.from.distanceTo(p) < R + 20) c.cancel(); }
function clashBoltsLine(o, dir, len, R) { if (KW.on) armyLine(o, dir, len, R); for (let i = bolts.length - 1; i >= 0; i--) { const rel = _v.copy(bolts[i].m.position).sub(o), al = rel.dot(dir); if (al > 0 && al < len && rel.addScaledVector(dir, -al).length() < R) killBolt(i, true); }
  for (const e of enemies) { if (!e.cast || e.cast.fired) continue; const rel = _v.copy(e.cast.circ.position).sub(o), al = rel.dot(dir); if (al > 0 && al < len && rel.addScaledVector(dir, -al).length() < R + 2) cancelCast(e, true); }
  for (const c of [...bossCasts]) { const rel = _v.copy(c.from).sub(o), al = rel.dot(dir); if (al > 0 && al < len + 40 && rel.addScaledVector(dir, -al).length() < R + 16) c.cancel(); } }
function updateEnemies(dt, t) {
  if (!enemies.length && !boss && !domainOn && !CAVE.on && STAGE.phase === 'legion' && started && !NET.guest) { waveT += dt; if (waveT > 1.2) { waveT = 0; STAGE.phase = 'boss'; say(`🌅 아침의 군단을 모두 쓰러뜨렸다… ${STAGE.world}스테이지 보스 ${stageBossName()}이 온다`, '#ffb070'); summonBoss(Date.now(), stageBossKind()); } }
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i]; if (e.pup) { updatePuppet(e, dt, t); continue; }
    if (e.fly) {   // 날아가는 중: 건물·땅에 부딪혀 지형을 부숴요
      if (SPACE.on && e.fly.t > 1.3) { e.fly = null; e.s.rotation.set(0, 0, 0); if (e.hp <= 0) killEnemy(e); else { e.hop = null; e.hopT = -1; } continue; } e.fly.t += dt; if (!SPACE.on) e.fly.v.y -= 30 * dt; e.s.position.addScaledVector(e.fly.v, dt); if (e.s.isSprite) e.s.material.rotation += dt * 14; else e.s.rotation.x += dt * 9;
      if (Math.random() < .8) spark(e.s.position, _v.set(0, 0, 0), 0xffb050, .5, 0);
      let crash = e.s.position.y < heightAt(e.s.position.x, e.s.position.z) + 1;
      for (const b of buildings) { const u = b.userData, lp = _v.copy(e.s.position).sub(b.position); if (Math.abs(lp.x) < u.w / 2 + 1 && Math.abs(lp.y) < u.h / 2 + 1 && Math.abs(lp.z) < u.d / 2 + 1) { shatter(b, e.s.position, 24); e.fly.v.multiplyScalar(.7); break; } }
      if (crash || e.fly.t > 4) { const at = e.s.position.clone(), dead = e.hp <= 0;
        crater(_t1.set(at.x, 0, at.z), dead ? 7 : 4.5, dead ? 3.2 : 2.2); burst(at, 50, 16, 0xffc070); shake = Math.max(shake, .6); sfx.boom(.6); impact(1);
        e.fly = null; if (!e.s.isSprite) e.s.rotation.set(0, 0, 0); if (dead) { killEnemy(e); continue; } e.base.set(at.x, Math.max(heightAt(at.x, at.z), WATER) + rnd(14, 24), at.z); }
      e.h.position.copy(e.s.position); if (e.h.material) e.h.material.opacity = 0; continue;
    }
    if (e.rival && SPACE.on) { if (!e.pull) { const T = ghosts.size ? nearestGhost(e.s.position) : null; if (T) withTarget(T, () => updateSpaceFoe(e, dt)); else updateSpaceFoe(e, dt); } continue; }
    if (e.rival) { if (!e.pull) { const T = ghosts.size ? nearestGhost(e.s.position) : null; if (T) withTarget(T, () => updateRival(e, dt, t)); else updateRival(e, dt, t); } continue; }
    if (!e.pull) e.s.position.lerp(_t2.copy(e.base).add(_v.set(Math.sin(t * .6 + e.ph) * 4, Math.sin(t * 1.3 + e.ph) * 1.5, Math.cos(t * .5 + e.ph) * 4)), Math.min(1, dt * 2));
    e.h.position.copy(e.s.position); e.h.material.opacity = e.hp >= 3 ? .55 + Math.sin(t * 4 + e.ph) * .2 : 0;
    e.cd -= dt;
    if (e.cd < 0 && !domainOn && e.s.position.distanceTo(P.pos) < 80) { e.cd = rnd(2.2, 4.2); makeBolt(e.s.position); }
  }
  for (let i = bolts.length - 1; i >= 0; i--) { const b = bolts[i]; b.t += dt; b.m.position.addScaledVector(b.v, dt); if (b.vis) { const w = WLOCK; WLOCK = true; try { if (b.t > 5 || b.m.position.y < heightAt(b.m.position.x, b.m.position.z)) { killBolt(i, false); continue; } } finally { WLOCK = w; } }
    if (Math.random() < .6) spark(b.m.position, _v.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)), b.big ? 0xff5020 : 0xffa040, .35, 0);
    if (b.m.position.distanceTo(P.pos.clone().setY(P.pos.y + 1)) < (b.big ? 2.4 : 1.5)) { burst(b.m.position, 30, 10, 0xffa040); hurtPlayer(b.big ? 15 : 8, b.v, b.big ? 1.3 : .7); killBolt(i, false); continue; }
    { let hb = null; for (const bd of buildings) { const u = bd.userData, lp = _v.copy(b.m.position).sub(bd.position); if (Math.abs(lp.x) < u.w / 2 && Math.abs(lp.y) < u.h / 2 && Math.abs(lp.z) < u.d / 2) { hb = bd; break; } }   // 건물이 엄폐물이 돼요
      if (hb) { burst(b.m.position, 22, 9, 0xffa040, .5); puff(b.m.position, 3, 0x777777, 1); if (b.big && hb.userData.h < 9) shatter(hb, b.m.position, 14); killBolt(i, false); continue; } }
    if (b.t > 5 || b.m.position.y < heightAt(b.m.position.x, b.m.position.z)) { if (b.big) crater(_t1.copy(b.m.position).setY(0), 3, 1.2, false); killBolt(i, b.big); } }
}
function hitEnemy(e, big, from) {
  if (!enemies.includes(e) || locked()) return; if (e.pup && !applying) { burst(e.s.position, 25, 10, 0x9be8ff); const M = e.body && e.body.userData.motion; if (M) M.hurtAt = performance.now() * .001; const f = from || P.pos; NET.ev('eh', e.id, big ? 1 : 0, n1(f.x), n1(f.y), n1(f.z)); return; }
  e.hp -= big ? 3 : 1; burst(e.s.position, 25, 10, 0x9be8ff); e.pull = null; if (e.cast) cancelCast(e, false); if (e.rival) { e.aw = 1; e.last.copy(P.pos); e.st = 'hide'; e.stT = 0; e.hideT = rnd(1, 2); e.cover = findCover(e); } if (e.body) { const M = e.body.userData.motion; if (M) M.hurtAt = performance.now() * .001; }
  const dir = _v.copy(e.s.position).sub(from || P.pos).setY(0); if (dir.lengthSq() < .01) dir.set(rnd(-1, 1), 0, rnd(-1, 1)); dir.normalize();
  const v = dir.multiplyScalar(big ? 44 : 26).add(_t2.set(0, big ? 18 : 12, 0));
  if (e.fly) e.fly.v.add(v); else e.fly = { v: v.clone(), t: 0 };
}
function killEnemy(e, quiet) {
  const i = enemies.indexOf(e); if (i < 0) return; if (!quiet && !applying && !REMOTE && e.id) NET.ev('ex', e.id); cancelCast(e, false); enemies.splice(i, 1); scene.remove(e.s, e.h);
  if (quiet) { burst(e.s.position, 30, 8, 0xc9a8ff, .6, 0); return; }
  impact(2); for (let k = 0; k < 3; k++) puff(_t1.copy(e.s.position).add(_v.set(rnd(-1.5, 1.5), rnd(-1.5, 1.5), rnd(-1.5, 1.5))), 5, 0x333333, 1.5);
  burst(e.s.position, 60, 18, 0xffcc66, 1); sfx.boom(.5);
}
/* 빨간 라이벌 마법사 — 숨바꼭질 심리전: 앞 130° 시야 + 건물에 가리면 못 봐요. 마법 소리를 들으면 그쪽을 수색.
   의심 '?' → 발견 '!' → 공격 후 건물 뒤로 숨기 → 빼꼼 → 다시 공격 또는 수색. 자동으로 위치를 알지 못해요. */
const indTex = { q: canvasTex(64, (g) => { g.font = 'bold 54px sans-serif'; g.textAlign = 'center'; g.lineWidth = 7; g.strokeStyle = '#000'; g.strokeText('?', 32, 54); g.fillStyle = '#ffd23a'; g.fillText('?', 32, 54); }),
  x: canvasTex(64, (g) => { g.font = 'bold 54px sans-serif'; g.textAlign = 'center'; g.lineWidth = 7; g.strokeStyle = '#000'; g.strokeText('!', 32, 54); g.fillStyle = '#ff3a2a'; g.fillText('!', 32, 54); }) };
const WAYPTS = []; for (const gx of [-70, -42, -14, 14, 42, 70, 98]) for (let gz = -56; gz <= 98; gz += 14) if (cityZone(gx, gz) && Math.abs(gz - riverZ(gx)) > 12) WAYPTS.push(new THREE.Vector3(gx, 0, gz));   // 큰길 교차로와 길 가운데
const randWay = () => WAYPTS[Math.floor(Math.random() * WAYPTS.length)].clone();
const _la = new THREE.Vector3(), _lb = new THREE.Vector3(), _ld = new THREE.Vector3();
function losClear(a, b) {   // 두 점 사이를 건물이 가리는지 (상자-선분 검사)
  _ld.copy(b).sub(a); const L = _ld.length(); if (L < .01) return true; _ld.divideScalar(L);
  for (const bd of buildings) { const u = bd.userData, p = bd.position; let tmin = 0, tmax = L, hit = true;
    for (const [ax, h] of [['x', u.w / 2], ['y', u.h / 2], ['z', u.d / 2]]) { const o = a[ax] - p[ax], dv = _ld[ax];
      if (Math.abs(dv) < 1e-6) { if (Math.abs(o) > h) { hit = false; break; } }
      else { let t1 = (-h - o) / dv, t2 = (h - o) / dv; if (t1 > t2) { const q = t1; t1 = t2; t2 = q; } tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) { hit = false; break; } } }
    if (hit) return false; }
  return true;
}
function spawnRivalAt(x, z) {
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.8, 3.2, 1.8), new THREE.MeshBasicMaterial({ visible: false }));
  const body = createLineHero(THREE, 0xd0302a, 'mage', 1.15); body.position.y = -1.6; body.userData.speedScale = 4; body.userData.alt = 0; if (REAL) REAL.dress(body); else { inkHero(body); toonify(body); } box.add(body); foeLodAdd(body); if (!REAL) tintFoe(body);
  const ind = new THREE.Sprite(new THREE.SpriteMaterial({ map: indTex.q, transparent: true, depthWrite: false, depthTest: false })); ind.scale.setScalar(2.2); ind.position.y = 3.1; ind.visible = false; box.add(ind);
  box.position.set(x, Math.max(heightAt(x, z), WATER) + 1.6, z); scene.add(box);
  const h = new THREE.Object3D(); scene.add(h);
  enemies.push({ id: ++enemyId, s: box, h, body, ind, rival: 1, base: box.position.clone(), hp: 6, cd: rnd(.4, 1), pull: null, fly: null, cast: null, st: 'patrol', tgt: randWay(), aw: 0, last: new THREE.Vector3(), stT: 0, chk: rnd(0, .25), face: rnd(0, 6.283), seen: false, cover: null, hideT: 2 });
}
function spawnRivals(n = 3) { if (NET.guest) return; STAGE.qn = n; waveT = 0; for (let i = 0; i < n; i++) { let w, tries = 0; do { w = randWay(); } while (w.distanceTo(P.pos) < 45 && tries++ < 20); spawnRivalAt(w.x, w.z); } }
function hearNoise(at, R) { for (const e of enemies) if (e.rival && !e.fly && e.st !== 'attack' && e.s.position.distanceTo(at) < R) { e.st = 'search'; e.last.copy(at); e.aw = Math.max(e.aw, .45); e.stT = 0; } }
function findCover(e) {
  let best = null, bd = 1e9; for (const b of buildings) { const d = b.position.distanceTo(e.s.position); if (d < bd && d < 60) { bd = d; best = b; } }
  if (!best) return randWay(); const away = _la.copy(best.position).sub(P.pos).setY(0).normalize();
  return best.position.clone().addScaledVector(away, Math.max(best.userData.w, best.userData.d) / 2 + 2.5).setY(0);
}
const faceTo = (e, p) => { e.face = Math.atan2(p.x - e.s.position.x, p.z - e.s.position.z); };
function updateRival(e, dt, t) {
  const pos = e.s.position, dist = pos.distanceTo(P.pos);
  e.chk -= dt; if (e.chk < 0) { e.chk = .25;   // 시야 검사
    const dx = P.pos.x - pos.x, dz = P.pos.z - pos.z, ang = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - e.face), Math.cos(Math.atan2(dx, dz) - e.face)));
    if (e.horde && STAGE.stealth <= 0) e.last.copy(P.pos);   // 🧙 추격 군사는 내 위치를 계속 쫓아와요 (은신하면 놓쳐요)
    e.seen = P.down <= 0 && STAGE.stealth <= 0 && !underRubble(P.pos) && dist < 95 && (ang < 1.13 || dist < 9) && losClear(_la.copy(pos).setY(pos.y + 1), _lb.copy(P.pos).setY(P.pos.y + 1.6)); }
  if (e.seen) { e.aw = Math.min(1, e.aw + dt * (dist < 25 ? 2 : dist < 50 ? .9 : .5)); e.last.copy(P.pos); } else e.aw = Math.max(0, e.aw - dt * .22);   // 멀수록 알아채는 데 오래 걸려요
  if (e.aw >= 1 && e.st !== 'attack' && e.st !== 'hide') { e.st = 'attack'; e.stT = 0; e.cd = rnd(.5, 1); sfx.fox(); }
  e.ind.visible = e.aw > .3 || e.st === 'attack'; e.ind.material.map = e.st === 'attack' ? indTex.x : indTex.q; e.ind.scale.setScalar(2.2 + (e.st === 'attack' ? Math.sin(t * 12) * .3 : 0));
  e.stT += dt; let goal = null, spd = 8;
  if (e.cast) { faceTo(e, P.pos); updateRivalBeam(e, dt); }
  else switch (e.st) {
    case 'patrol': goal = e.tgt; if (Math.hypot(goal.x - pos.x, goal.z - pos.z) < 3) e.tgt = randWay(); if (e.aw > .3) { e.st = 'search'; e.stT = 0; } break;
    case 'search': if (Math.hypot(e.last.x - pos.x, e.last.z - pos.z) > 3 && e.stT < 8) { goal = e.last; spd = 10; } else { e.face += dt * 1.8; if (e.stT > 11) { e.st = 'patrol'; e.tgt = randWay(); } } break;
    case 'attack': faceTo(e, e.last);
      if (e.horde && dist > 24) { goal = e.last; spd = 12.5; if (!e.seen && e.stT > 6) { e.st = 'search'; e.stT = 0; } break; }   // 🧙 몰려오는 군단은 쫓아와요
      if (!e.seen) { if (e.stT > 2.2) { e.st = 'search'; e.stT = 0; } break; }
      e.cd -= dt; if (e.cd < 0) { e.cd = e.horde ? rnd(4.5, 7.5) : rnd(2.2, 3.6);   // 30명이 한꺼번에 쏘지 않게 const M = e.body.userData.motion; if (M) { M.castKey = 'fire'; M.castAt = performance.now() * .001; }
        if (Math.random() < (e.horde ? .25 : .45)) makeBolt(pos.clone().add(_la.set(0, .8, 0)), true); else rivalBeam(e);
        e.st = 'hide'; e.stT = 0; e.hideT = rnd(1.6, 3.2); e.cover = findCover(e); } break;
    case 'hide': goal = e.cover; spd = 13; if (e.stT > e.hideT) { e.st = e.aw > .6 ? 'attack' : 'search'; e.stT = 0; } break;   // 숨었다가 빼꼼
  }
  if (goal) { _ld.set(goal.x - pos.x, 0, goal.z - pos.z); const L = _ld.length(); if (L > .8) { _ld.divideScalar(L); pos.addScaledVector(_ld, Math.min(L, spd * dt)); if (e.st !== 'attack') e.face = Math.atan2(_ld.x, _ld.z); } }
  for (const bd of buildings) { const u = bd.userData, lx = pos.x - bd.position.x, lz = pos.z - bd.position.z, ox = u.w / 2 + .9 - Math.abs(lx), oz = u.d / 2 + .9 - Math.abs(lz);
    if (ox > 0 && oz > 0) { if (ox < oz) pos.x += Math.sign(lx) * ox; else pos.z += Math.sign(lz) * oz; } }
  pos.y = Math.max(heightAt(pos.x, pos.z), WATER) + 1.6; e.s.rotation.y = e.face;
}
function rivalBeam(e) { queueMicrotask(() => { if (e.cast) NET.ev('rb', e.id, e.cast.from.toArray().map(n1), e.cast.dir.toArray().map(n3)); });
  const from = e.s.position.clone().add(_la.set(0, .8, 0)), dir = e.last.clone().add(_la.set(0, 1, 0)).sub(from).normalize();
  e.cast = { t: 0, from, dir, circ: makeCircle(from.clone().addScaledVector(dir, 1.8), dir, 1, 0xff4040), fired: false, beam: null, core: null };
}
function updateRivalBeam(e, dt) {
  const c = e.cast; c.t += dt; c.circ.rotateZ(dt * 5);
  if (!c.fired) { const k = Math.min(1, c.t / .9); c.circ.scale.setScalar(1 + k * 4.5); c.circ.material.opacity = .4 + .6 * k;
    for (let i = 0; i < 2; i++) { const a = rnd(0, 6.283), r = rnd(2, 5), p = c.circ.position; _t1.set(p.x + Math.cos(a) * r, p.y + rnd(-2, 2), p.z + Math.sin(a) * r); spark(_t1, _v2.copy(p).sub(_t1).multiplyScalar(3), 0xff5050, .3, 0); }
    if (c.t > .95) { c.fired = true; ray.set(c.from, c.dir); ray.far = 120; const h = ray.intersectObjects([...buildings, ground], false)[0], L = h ? h.distance : 120, end = c.from.clone().addScaledVector(c.dir, L);
      c.beam = beamMesh(c.from, end, .8, 0xff2a2a, .6); c.core = beamMesh(c.from, end, .3, 0xffffff, 1);
      if (h) { if (h.object === ground) crater(end, 4, 2); else if (h.object.userData.h < 14) shatter(h.object, end, 20); else { burst(end, 40, 12, 0xff5050, .6); puff(end, 5, 0x555555, 1.5); } }
      const rel = _v.copy(P.pos).add(_t1.set(0, 1, 0)).sub(c.from), al = rel.dot(c.dir); if (al > 0 && al < L && rel.addScaledVector(c.dir, -al).length() < 2.6) { hurtPlayer(20, c.dir.clone(), 1.4); impact(2); }
      sfx.beam(); shake = Math.max(shake, .4); } }
  else { const k = Math.max(0, 1 - (c.t - .95) / .4); c.beam.material.opacity = .6 * k; c.core.material.opacity = k; c.circ.material.opacity = k; if (k <= 0) cancelCast(e, false); }
}
function cancelCast(e, clash) {
  const c = e.cast; if (!c) return;
  if (clash) { if (e.id && !applying && !REMOTE) { NET.ev('rc', e.id); if (e.pup) NET.ev('eh', e.id, 0, n1(P.pos.x), n1(P.pos.y), n1(P.pos.z)); } burst(c.circ.position, 90, 20, 0xffffff, .8); shockRing(c.circ.position, 16, 0xffd0d0); impact(3); hitstop = Math.max(hitstop, .09); sfx.boom(1); say('💥 빔 상쇄!', '#ffffff'); e.cd = rnd(3, 5); }
  killMesh(c.circ, c.beam, c.core); e.cast = null;
}
function knockPlayer(v, pw) { P.vel.copy(v).setY(0).normalize().multiplyScalar(30 * pw).add(_v2.set(0, 10 * pw, 0)); P.knock = CAVE.on ? .5 : 1.5; shake = Math.max(shake, CAVE.on ? .3 : .6); const M = hero.userData.motion; if (M) M.hurtAt = performance.now() * .001; }

/* ---------- 체력 · 🛡️ 결계 (육각형 결계 마법진: 받는 피해 80% 감소, 넉백 없음, 적 마법탄 튕겨냄) ---------- */
P.hp = 100; P.down = 0;
let barrier = 0, barrierHit = 0, barrierRing = null, hpRegT = 0;
const hexRep = hexTex.clone(); hexRep.wrapS = hexRep.wrapT = THREE.RepeatWrapping; hexRep.repeat.set(6, 3); hexRep.needsUpdate = true;
const barrierMesh = new THREE.Mesh(new THREE.SphereGeometry(3.4, 24, 16), new THREE.MeshBasicMaterial({ map: hexRep, color: 0x9fe8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
barrierMesh.visible = false; scene.add(barrierMesh);
function hudHp() { $('hpfill').style.width = P.hp + '%'; $('hpfill').style.background = P.hp > 50 ? '#5fd38a' : P.hp > 25 ? '#f2b01e' : '#ff5a4a'; }
function earthBoom() {   // 🌍💥 게임 오버: 우주에서 지구에 금이 가고 폭발해요 (2D 캔버스 연출)
  if (document.getElementById('over')) return; talking = true;
  const cv = document.createElement('canvas'); cv.id = 'over'; Object.assign(cv.style, { position: 'fixed', inset: 0, width: '100%', height: '100%', zIndex: 20, background: '#000' }); document.body.appendChild(cv);
  const g = cv.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1), W = cv.width = innerWidth * dpr, H = cv.height = innerHeight * dpr, cx = W / 2, cy = H / 2, R0 = Math.min(W, H) * .26;
  const stars = Array.from({ length: 220 }, () => [Math.random() * W, Math.random() * H, Math.random() * 1.6 * dpr + .3]);
  const land = Array.from({ length: 9 }, () => [rnd(-.8, .8), rnd(-.8, .8), rnd(.18, .42)]);
  const cracks = Array.from({ length: 9 }, () => { let a = rnd(0, 6.283), r = 0; const pts = [[0, 0]]; while (r < 1) { r += rnd(.1, .22); a += rnd(-.5, .5); pts.push([Math.cos(a) * r, Math.sin(a) * r]); } return pts; });
  const frags = Array.from({ length: 70 }, () => { const a = rnd(0, 6.283), r = Math.sqrt(Math.random()) * .9; return { x: Math.cos(a) * r, y: Math.sin(a) * r, vx: Math.cos(a) * rnd(.3, 1.4), vy: Math.sin(a) * rnd(.3, 1.4), s: rnd(.05, .16), rot: rnd(0, 6), vr: rnd(-4, 4), c: Math.random() < .55 ? '#2a6fd0' : Math.random() < .6 ? '#3f9a4a' : '#7a5a3a' }; });
  sfx.domain(); const t0 = performance.now(); let boomed = false;
  const fr = () => { const t = (performance.now() - t0) / 1000; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#02030a'; g.fillRect(0, 0, W, H);
    for (const [x, y, r] of stars) { g.fillStyle = '#fff'; g.globalAlpha = .4 + .6 * Math.abs(Math.sin(t * 2 + x)); g.fillRect(x, y, r, r); } g.globalAlpha = 1;
    const sh = t > 1.2 && t < 2.4 ? (t - 1.2) * 10 * dpr : 0; g.translate(rnd(-sh, sh), rnd(-sh, sh));
    const R = R0 * (0.75 + Math.min(1, t / 1.2) * .25);
    if (t < 2.4) {   // 지구 + 금이 가며 빛나는 틈
      const gr = g.createRadialGradient(cx - R * .35, cy - R * .35, R * .1, cx, cy, R); gr.addColorStop(0, '#6fb6ff'); gr.addColorStop(.7, '#1e5fb8'); gr.addColorStop(1, '#0a2a5a');
      g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fillStyle = gr; g.fill(); g.clip();
      for (const [x, y, r] of land) { g.fillStyle = '#3f9a4a'; g.beginPath(); g.ellipse(cx + x * R + Math.sin(t * .3) * R * .05, cy + y * R, r * R, r * R * .7, x * 2, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(cx + Math.sin(i * 2 + t * .4) * R * .6, cy + (i - 2) * R * .35, R * .35, R * .06, .2, 0, 7); g.fill(); }
      const ck = Math.max(0, Math.min(1, (t - .9) / 1.3));
      if (ck > 0) { g.strokeStyle = '#ffb040'; g.shadowColor = '#ff6a10'; g.shadowBlur = 18 * dpr; g.lineWidth = (2 + ck * 6) * dpr;
        for (const c of cracks) { g.beginPath(); const n = Math.max(2, Math.floor(c.length * ck)); for (let i = 0; i < n; i++) { const [x, y] = c[i]; i ? g.lineTo(cx + x * R, cy + y * R) : g.moveTo(cx + x * R, cy + y * R); } g.stroke(); } g.shadowBlur = 0;
        g.fillStyle = `rgba(255,120,30,${ck * .35})`; g.fillRect(cx - R, cy - R, R * 2, R * 2); }
      g.restore(); g.strokeStyle = 'rgba(120,190,255,.5)'; g.lineWidth = 6 * dpr; g.beginPath(); g.arc(cx, cy, R + 4 * dpr, 0, 7); g.stroke();   // 대기
    } else {   // 폭발: 섬광 → 조각이 흩어지고 충격파 고리
      if (!boomed) { boomed = true; sfx.boom(2.5); try { CFG.vib && navigator.vibrate && navigator.vibrate([80, 40, 160]); } catch (e) {} }
      const k = t - 2.4; g.globalAlpha = Math.max(0, 1 - k * 1.3); g.fillStyle = '#fff6e0'; g.fillRect(-50, -50, W + 100, H + 100); g.globalAlpha = 1;
      const fb = g.createRadialGradient(cx, cy, 0, cx, cy, R * (1 + k * 2.2)); fb.addColorStop(0, `rgba(255,240,200,${Math.max(0, 1 - k * .6)})`); fb.addColorStop(.4, `rgba(255,120,30,${Math.max(0, .9 - k * .5)})`); fb.addColorStop(1, 'rgba(120,20,0,0)');
      g.fillStyle = fb; g.beginPath(); g.arc(cx, cy, R * (1 + k * 2.2), 0, 7); g.fill();
      g.strokeStyle = `rgba(255,200,140,${Math.max(0, 1 - k * .5)})`; g.lineWidth = (10 - Math.min(8, k * 4)) * dpr; g.beginPath(); g.ellipse(cx, cy, R * (1 + k * 3.5), R * (.25 + k * .9), -.2, 0, 7); g.stroke();
      for (const f of frags) { const px = cx + (f.x + f.vx * k * 1.6) * R, py = cy + (f.y + f.vy * k * 1.6) * R, sz = f.s * R; g.save(); g.translate(px, py); g.rotate(f.rot + f.vr * k); g.fillStyle = f.c; g.globalAlpha = Math.max(0, 1 - k / 3.5);
        g.beginPath(); g.moveTo(-sz, -sz * .6); g.lineTo(sz * .8, -sz); g.lineTo(sz, sz * .7); g.lineTo(-sz * .5, sz); g.closePath(); g.fill(); g.strokeStyle = '#ff9a40'; g.lineWidth = 2 * dpr; g.stroke(); g.restore(); } g.globalAlpha = 1;
      if (k > 1.6) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = Math.min(1, (k - 1.6) * 1.5); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `900 ${42 * dpr}px system-ui`; g.fillText('GAME OVER', cx, cy - 10 * dpr);
        g.font = `${15 * dpr}px system-ui`; g.fillStyle = '#ffb48a'; g.fillText('지구가 폭발했다…', cx, cy + 22 * dpr); g.globalAlpha = 1; if (!document.getElementById('overbtn')) {
          const b = document.createElement('button'); b.id = 'overbtn'; b.textContent = '🔄 다시 하기'; Object.assign(b.style, { position: 'fixed', left: '50%', top: '62%', transform: 'translateX(-50%)', zIndex: 21, padding: '12px 26px', fontSize: '17px', fontWeight: 700, borderRadius: '14px', border: '1px solid #ffb48a', background: '#3a1408dd', color: '#fff' });
          b.onclick = () => { cv.remove(); b.remove(); talking = false; P.down = 0; reset(); if (story) storyBegin(story.i); }; document.body.appendChild(b); } } }
    if (document.getElementById('over')) requestAnimationFrame(fr); };
  requestAnimationFrame(fr);
}
function hurtPlayer(dmg, v, pw) {
  if (TGT) { NET.to(TGT.id, 'hu', Math.round(dmg), v ? v.toArray().map(n1) : 0, pw || .5); return; }   // 방장 기기의 적이 친구를 때렸어요
  if (REMOTE || P.down > 0) return;
  if (refl) { reflectAttack(dmg); return; }   // 🪞 거울복사 타이밍 성공
  if (barrier > 0) { dmg *= .2; barrierHit = .35; burst(_t1.copy(P.pos).add(_v.set(0, 1.5, 0)), 30, 9, 0xbff4ff, .5); sfx.crumble(); if (v) P.vel.addScaledVector(_v.copy(v).setY(0).normalize(), 4); }
  else if (v) knockPlayer(v, CAVE.on ? Math.min(pw || .3, .45) : pw); if (CAVE.on) CAVE.hurtT = .35;   // 동굴에선 멀리 날아가지 않게
  P.hp = Math.max(0, P.hp - dmg); hudHp();
  if (P.hp <= 0 && CAVE.on) { P.down = 1.7; CAVE.caught = true; CAVE.hid = null; impact(3); slowmo = .5; say('💫 붙잡혔다… 마지막으로 지나온 벽 틈에서 다시!', '#ffaaaa'); return; }   // 동굴 추격전은 처음부터가 아니라 가까운 틈에서 이어 해요
  if (P.hp <= 0 && typeof FIN !== 'undefined' && FIN.on && FIN.phase === 'fight') { P.down = 2.2; FIN.retry = 1; impact(3); slowmo = .5; say('💫 쓰러졌다… 마지막 해골전부터 다시 도전!', '#ffaaaa'); return; }
  if (P.hp <= 0 && NET.on) { P.down = 6; impact(3); slowmo = .4; say('💫 쓰러졌다… 친구가 버티는 동안 6초 뒤 다시 일어나요', '#ffaaaa'); return; }
  if (P.hp <= 0) { P.down = 999; impact(3); slowmo = .6; say('💫 쓰러졌다…', '#ffaaaa'); setTimeout(earthBoom, 900); }   /* 체력이 다하면 지구가 폭발하며 게임 끝 */
}
function castBarrier() {
  castPose('barrier'); barrier = 4.5 * castPw; sfx.beam(); shockRing(P.pos.clone().setY(heightAt(P.pos.x, P.pos.z)), 8, 0x9fe8ff);
  if (barrierRing) killMesh(barrierRing); barrierRing = new THREE.Mesh(circleGeo, new THREE.MeshBasicMaterial({ map: hexTex, color: 0x9fe8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  barrierRing.rotation.x = -Math.PI / 2; barrierRing.scale.setScalar(9); scene.add(barrierRing);
}
function updateBarrier(raw) {
  if (P.down > 0) { P.down -= raw; if (P.down <= 0) { P.hp = 100; hudHp(); P.vel.set(0, 0, 0); if (CAVE.on && CAVE.caught) { CAVE.caught = false; const c = CAVE.cp || CAVE.start; clearPursuers(); STAGE.pursT = 4; P.knock = 0; P.pos.set(c.x, caveH(c.x, c.z), c.z); say('🏃 정신 차렸다 — 따라붙기 전에 뛰어!', '#bff4ff'); } else if (typeof FIN !== 'undefined' && FIN.retry) { FIN.retry = 0; finRetry(); } else { P.pos.y += 3; say('✨ 다시 일어났어요', '#bff4ff'); } } }
  barrierHit = Math.max(0, barrierHit - raw);
  if (barrier <= 0) { if (barrierMesh.visible) { barrierMesh.visible = false; if (barrierRing) { killMesh(barrierRing); barrierRing = null; } } return; }
  barrier -= raw; barrierMesh.visible = true;
  if (P.hp < 100 && P.down <= 0) { P.hp = Math.min(100, P.hp + raw * 5); hpRegT += raw; if (hpRegT > .2) { hpRegT = 0; hudHp(); spark(_t1.copy(P.pos).add(_v.set(rnd(-1.2, 1.2), rnd(0, 2), rnd(-1.2, 1.2))), _v2.set(0, 4, 0), 0x7dffb0, .6, 0); } }   /* 결계 안에서는 체력이 차올라요 (초당 5) */ barrierMesh.position.copy(P.pos).add(_v.set(0, 1.4, 0)); barrierMesh.rotation.y += raw * .8;
  barrierMesh.material.opacity = (.35 + barrierHit * 1.8) * Math.min(1, barrier * 2); barrierMesh.scale.setScalar(1 + barrierHit * .25);
  if (barrierRing) { barrierRing.position.copy(P.pos).setY(heightAt(P.pos.x, P.pos.z) + .3); barrierRing.rotateZ(raw * 1.5); barrierRing.material.opacity = Math.min(1, barrier * 2); }
  for (let i = bolts.length - 1; i >= 0; i--) if (bolts[i].m.position.distanceTo(barrierMesh.position) < 3.8) { barrierHit = .35; killBolt(i, true); }   // 결계가 적 마법탄을 튕겨내요
}

/* ---------- 연출 공용 ---------- */
const spells = []; let shake = 0, impactT = 0, slowmo = 0, domainOn = 0, darkK = 0, darkTarget = 0, fovPunch = 0, hitstop = 0, camKick = 0;
let impAt = -9; function impact(frames = 3) { const nw = performance.now() * .001; if (nw - impAt > (nw - cheat.w < 9 ? 3 : .45)) { impAt = nw; impactT = Math.max(impactT, frames); }   /* 연달아 터질 때 흑백 번쩍임이 이어지지 않게 */ if (frames >= 4) hitstop = Math.max(hitstop, .07); else if (frames >= 2) hitstop = Math.max(hitstop, .035); }   // 큰 타격은 잠깐 멈칫(히트스톱)
let fp = false, scope = false;
const ray = new THREE.Raycaster(); ray.camera = camera; ray.layers.enable(LAY);
/* 조준: 화면 조준점에서 카메라 광선을 쏴서 닿는 지점을 목표로 — 스킬이 보이는 곳에 정확히 떨어져요 */
const AIM = { point: new THREE.Vector3(0, 0, -50), dir: new THREE.Vector3(0, 0, -1), target: null }, aimRay = new THREE.Raycaster(), _ndc = new THREE.Vector2(); aimRay.layers.enable(LAY);
function updateAim() {
  if (handCam.on && handCam.stable === 'pinky' && handCam.lookOff) { const dz = .025, f = (v) => Math.sign(v) * Math.max(0, Math.abs(v) - dz), st = (dtS || 1 / 60) * CFG.sens;
    P.yaw -= f(handCam.lookOff.x) * 15 * st; P.pitch = clamp(P.pitch - f(handCam.lookOff.y) * 9 * st, -1.45, 1.35); }
  if (handCam.lookD) { const k = .7, dx = handCam.lookD.x * k, dy = handCam.lookD.y * k; P.yaw -= dx * CFG.sens; P.pitch = clamp(P.pitch - dy * CFG.sens, -1.45, 1.35); handCam.lookD.x -= dx; handCam.lookD.y -= dy; if (Math.abs(handCam.lookD.x) + Math.abs(handCam.lookD.y) < 1e-4) handCam.lookD = null; }
  if (handCam.reachT) handCam.reachL = handCam.reachL ? handCam.reachL + (handCam.reachT - handCam.reachL) * .4 : handCam.reachT; else handCam.reachL = 0;   /* 거리 표시는 화면이 그려질 때마다 부드럽게 */
  if (handCam.aimT) { const a = handCam.aimN || { x: 0, y: 0 }; handCam.aimN = { x: a.x + (handCam.aimT.x - a.x) * .35, y: a.y + (handCam.aimT.y - a.y) * .35 }; }   /* 공격 위치가 가볍고 매끄럽게 따라와요 */
  let hA = handCam.on && handCam.aimN && (charge.on || skc.key) ? handCam.aimN : null;
  if (hA) { const st = dtS || 1 / 60, dz = .08, f = (v) => Math.sign(v) * Math.max(0, Math.abs(v) - dz); P.yaw -= f(hA.x) * 1.7 * st * CFG.sens; P.pitch = clamp(P.pitch + f(hA.y) * 1.1 * st * CFG.sens, -1.45, 1.35); hA = { x: hA.x * .45, y: hA.y * .45 }; }   /* ✊ 주먹을 옮긴 쪽으로 시선도 같이 돌아가요 (조준·시선 동기화) */ aimRay.setFromCamera(_ndc.set(hA ? hA.x : 0, (fp ? 0 : .1) + (hA ? hA.y : 0)), camera); aimRay.far = 420;
  const camD = fp ? 0 : camera.position.distanceTo(P.pos) + 1;
  const h = aimRay.intersectObjects([...buildings, ground, ...bossHits()], false).find((x) => x.distance > camD);
  AIM.target = null; let far = h ? h.distance : 300;
  if (h) { AIM.point.copy(h.point); if (h.object.userData.mult) AIM.target = 'boss'; } else AIM.point.copy(aimRay.ray.origin).addScaledVector(aimRay.ray.direction, 300);
  for (const e of enemies) { const c = _t3.copy(e.s.position).add(_v3.set(0, 1.2, 0)), d = aimRay.ray.origin.distanceTo(c);   // 적은 조준선 가까이만 지나가도 잡혀요
    if (d > camD && d < far && aimRay.ray.distanceToPoint(c) < (isTouch ? 2.1 + d * .034 : 1.6 + d * .012)) { far = d; AIM.target = e; AIM.point.copy(c); } }
  if (handCam.on && handCam.reachL) { AIM.target = null; AIM.point.copy(aimRay.ray.origin).addScaledVector(aimRay.ray.direction, camD + handCam.reachL); const gy = heightAt(AIM.point.x, AIM.point.z) + .5; if (AIM.point.y < gy) AIM.point.y = gy; }
  if (!reachMark.parent) scene.add(reachMark, reachG); reachMark.visible = reachG.visible = !!(handCam.on && handCam.reachL);
  if (reachMark.visible) { reachMark.position.copy(AIM.point); reachMark.lookAt(camera.position); const pul = 1 + Math.sin(performance.now() * .012) * .08; reachMark.scale.setScalar((2 + handCam.reachL * .04) * pul); reachMark.rotation.z += .05;
    const gy = heightAt(AIM.point.x, AIM.point.z) + .3, hp = _t3.copy(P.pos).add(_v3.set(0, 1.6, 0)).addScaledVector(_v.copy(AIM.point).sub(P.pos).normalize(), 4.5),   /* 캐릭터 몸 앞에서 시작해 몸과 안 겹쳐요 */ ap = reachG.userData.beam.geometry.attributes.position, vp = reachG.userData.drop.geometry.attributes.position;   /* 🎯 손 → 목표 빛줄기 + 땅으로 내린 선 + 바닥 원 = 거리감 */
    const arcH = Math.min(40, hp.distanceTo(AIM.point) * .18), arc = (u, o) => o.set(hp.x + (AIM.point.x - hp.x) * u, hp.y + (AIM.point.y - hp.y) * u + Math.sin(u * Math.PI) * arcH, hp.z + (AIM.point.z - hp.z) * u);   /* 손에서 목표까지 부드러운 포물선 */
    { const U = reachG.userData, rp = U.ribbon.geometry.attributes.position, N = U.RN, w = .2 + handCam.reachL * .0022, nx = new THREE.Vector3(), cd = _v.copy(camera.position);
      for (let i = 0; i < N; i++) { const u = i / (N - 1); arc(u, _t2); arc(Math.min(1, u + .02), nx).sub(_t2); const side = nx.cross(_t1.copy(cd).sub(_t2)).normalize().multiplyScalar(w); rp.setXYZ(i * 2, _t2.x + side.x, _t2.y + side.y, _t2.z + side.z); rp.setXYZ(i * 2 + 1, _t2.x - side.x, _t2.y - side.y, _t2.z - side.z); }
      rp.needsUpdate = true; } vp.setXYZ(0, AIM.point.x, AIM.point.y, AIM.point.z); vp.setXYZ(1, AIM.point.x, gy, AIM.point.z); vp.needsUpdate = true;
    reachG.userData.ring.position.set(AIM.point.x, gy, AIM.point.z); reachG.userData.ring.scale.setScalar((2.5 + handCam.reachL * .05) * pul);
    const kf = clamp((handCam.reachL - 12) / 268, 0, 1), col = reachG.userData.col.setHSL(.36 - kf * .32, 1, .6); reachMark.material.color.copy(col); reachG.userData.ring.material.color.copy(col);   /* 가까우면 초록 → 멀수록 주황·빨강 */
    const dp = reachG.userData.dots.geometry.attributes.position, n = dp.count; for (let i = 0; i < n; i++) { arc((i + (performance.now() * .0015) % 1) / n, _t2); dp.setXYZ(i, _t2.x, _t2.y, _t2.z); } dp.needsUpdate = true; reachG.userData.dots.material.color.copy(col); reachG.userData.ribbon.material.uniforms.uC.value.copy(col); }   /* 손에서 목표까지 흘러가는 빛 알갱이 — 멀수록 작아 보여 거리가 느껴져요 */
  AIM.dir.copy(AIM.point).sub(_t3.copy(P.pos).add(_v3.set(0, 1.4, 0))).normalize();
}
const reachMark = new THREE.Mesh(new THREE.TorusGeometry(1, .06, 6, 40), new THREE.MeshBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: .5, depthTest: false, fog: false })); reachMark.visible = false; reachMark.renderOrder = 9;   /* 🎯 손으로 정한 공격 거리 표시 */
const reachG = (() => { const g = new THREE.Group(), lm = new THREE.LineBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: .28, depthTest: false, fog: false }), mkL = (n = 2) => { const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const l = new THREE.Line(ge, lm); l.frustumCulled = false; l.renderOrder = 9; g.add(l); return l; };
  const ring = new THREE.Mesh(new THREE.RingGeometry(.85, 1, 40), new THREE.MeshBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: .32, side: THREE.DoubleSide, depthWrite: false, fog: false })); ring.rotation.x = -Math.PI / 2; g.add(ring);
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(14 * 3), 3)); const dots = new THREE.Points(dg, new THREE.PointsMaterial({ map: softTex, color: 0x7dffb0, size: 1.6, sizeAttenuation: true, transparent: true, opacity: .8, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); dots.frustumCulled = false; dots.renderOrder = 9; g.add(dots);   /* 동그란 빛 알갱이 */
  const RN = 40, rg = new THREE.BufferGeometry(), ra = new Float32Array(RN * 2), idx = []; rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RN * 6), 3)); for (let i = 0; i < RN; i++) { const u = i / (RN - 1); ra[i * 2] = ra[i * 2 + 1] = Math.pow(Math.sin(u * Math.PI), .6) * (.35 + .65 * u); } rg.setAttribute('a', new THREE.BufferAttribute(ra, 1));
  for (let i = 0; i < RN - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } rg.setIndex(idx);
  const ribbon = new THREE.Mesh(rg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(0x7dffb0) } },
    vertexShader: 'attribute float a; varying float va; void main(){ va = a; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform vec3 uC; varying float va; void main(){ gl_FragColor = vec4(uC, va * .55); }' })); ribbon.frustumCulled = false; ribbon.renderOrder = 8; g.add(ribbon);   /* 양 끝이 가늘고 흐려지는 깔끔한 추적선 */
  g.userData = { beam: mkL(2), drop: mkL(), ring, dots, ribbon, RN, col: new THREE.Color() }; g.userData.beam.visible = false; g.visible = false; return g; })();
const _t3 = new THREE.Vector3(), _v3 = new THREE.Vector3();
function aimDir() { return AIM.dir.clone(); }
function aimPoint(maxD = 120, minD = 12) {
  const p = AIM.point.clone();
  if (p.distanceTo(P.pos) > maxD * 1.6) p.copy(P.pos).addScaledVector(AIM.dir, maxD);
  if (p.distanceTo(P.pos) < minD) p.copy(P.pos).addScaledVector(_v3.copy(AIM.dir).setY(0).normalize(), minD + 4);
  p.y = heightAt(p.x, p.z); return p;
}
function segBuildings(a, b, pad = .35) {   // 선분이 처음 건물에 닿는 비율(0~1), 없으면 1 — 카메라가 벽 속으로 안 들어가게
  const d = _v3.copy(b).sub(a), L = d.length(); if (L < .01) return 1; d.divideScalar(L); let best = 1;
  for (const bd of buildings) { const u = bd.userData, p = bd.position; let tmin = 0, tmax = L, hit = true, inside = true;
    for (const [ax, h] of [['x', u.w / 2 + pad], ['y', u.h / 2 + pad], ['z', u.d / 2 + pad]]) { const o = a[ax] - p[ax], dv = d[ax]; if (Math.abs(o) > h) inside = false;
      if (Math.abs(dv) < 1e-6) { if (Math.abs(o) > h) { hit = false; break; } }
      else { let t1 = (-h - o) / dv, t2 = (h - o) / dv; if (t1 > t2) { const q = t1; t1 = t2; t2 = q; } tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) { hit = false; break; } } }
    if (hit && !inside) best = Math.min(best, tmin / L); }
  return best;
}

const circleGeo = new THREE.PlaneGeometry(1, 1);
function makeCircle(pos, dir, size, color = 0x9ff0ff, des = (color >> 5) % 3) {   // 문양 3종 × 색
  const m = new THREE.Mesh(circleGeo, new THREE.MeshBasicMaterial({ map: MAGIC_TEX[des] || magicTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0 })); if (REAL) REAL.k(m.material, 'rune');
  m.scale.setScalar(size); m.position.copy(pos); m.lookAt(_v.copy(pos).add(dir)); scene.add(m); return m;
}
const killMesh = (...ms) => ms.forEach((m) => { if (!m) return; scene.remove(m); if (m.material) m.material.dispose(); if (m.geometry && m.geometry !== circleGeo && m.geometry !== bGeo && m.geometry !== slashTubeGeo) m.geometry.dispose(); });
const say = (txt, col = '#fff') => { if (REMOTE || TGT) return; const el = $('say'); el.textContent = txt; el.style.color = col; el.style.opacity = 1; clearTimeout(say.t); say.t = setTimeout(() => (el.style.opacity = 0), 900); };

/* ---------- 0 ⚡ 폭발 빔 — 탭: 빔 · 길게 눌러 기 모으기: 대폭발 ---------- */
function beamMesh(a, b, r, col, op) {
  const hot = (col >> 8 & 255) > 230 && (col & 255) > 200; if (REAL) { if (!hot && r > .4) REAL.light(b, col, 500 + r * 500, 40 + r * 14, .4); r *= hot ? 1.35 : 2.1; }
  const L = a.distanceTo(b), g = new THREE.CylinderGeometry(r, r, L, 12, 1, true); g.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(g, REAL ? REAL.glowMat(hot ? 'core' : 'beam', col, op) : new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.copy(a).lerp(b, .5); m.lookAt(b); scene.add(m); return m;
}
function zoltraak() { fallBoost();
  if (cd.zolt > 0) return; cd.zolt = domainOn ? .12 : .3; castPose('fire'); sfx.beam();
  const dir = aimDir(), origin = P.pos.clone().add(_v.set(0, 1.4, 0)).addScaledVector(dir, 1.6);
  const circles = [makeCircle(origin, dir, 2.6), makeCircle(origin.clone().addScaledVector(dir, 1.1), dir, 1.7), makeCircle(origin.clone().addScaledVector(dir, 2), dir, 1.1)];
  let t = 0, fired = false, beam = null, core = null;
  spells.push({ update(dt) {
    t += dt;
    circles.forEach((c, i) => { c.rotateZ(dt * (i % 2 ? -3 : 3)); c.material.opacity = Math.min(1, t * 6) * (fired ? Math.max(0, 1 - (t - .12) * 2.5) : 1); });
    if (!fired && t > .12) { fired = true; prismShot(origin, dir);
      ray.set(origin, dir); ray.far = 220;
      const hits = ray.intersectObjects([...buildings, ...enemies.map((e) => e.s), ground, ...bossHits()], false); sendCast('zolt', origin, dir);
      let len = 220, pierced = 0;
      for (const h of hits) {
        if (h.object.userData.mult) { if (!pierced) { len = h.distance; bossHit(10 * h.object.userData.mult, h.point); } break; }
        if (h.object === ground) { if (!pierced) { len = h.distance; crater(h.point, TINY.on ? 1.2 : 3.5, TINY.on ? .5 : 1.8); impact(1); shake = Math.max(shake, .35); } break; }
        const e = enemies.find((e) => e.s === h.object); if (e) { hitEnemy(e, false, origin); continue; }
        if (TINY.on) { len = h.distance; burst(h.point, 16, 6, 0x8fe6ff, .4); break; }   // 🐾 작은 몸의 폭발 빔은 약해서 건물을 못 뚫어요
        if (pierced < 2) { if (h.face) ACT.scorch(h.point, _v.copy(h.face.normal).applyQuaternion(h.object.quaternion).clone(), 3.2, h.object); shatter(h.object, h.point.clone().addScaledVector(dir, -2), 22); pierced++; len = h.distance + 30; }
      }
      if (CAVE.on) { const wt = caveWallBreak(origin, dir, Math.min(len, 60), false); if (wt) len = Math.min(len, wt + 2); }
      clashBoltsLine(origin, dir, len, 2.5); fuseHoles(origin, dir, len, 1); orbLine(origin, dir, len);
      if (pierced) { impact(2); shake = Math.max(shake, .5); }
      for (const c of chunks) { const rel = _v.copy(c.p).sub(origin), al = rel.dot(dir); if (al < 0 || al > len) continue; const pp = rel.addScaledVector(dir, -al); if (pp.length() < 3) { c.rest = 0; c.held = 0; c.v.addScaledVector(dir, 25).add(pp.normalize().multiplyScalar(6)); } }
      const end = origin.clone().addScaledVector(dir, len); if (TINY.on || CAVE.on) { swarmLine(origin, dir, len, 1.4); caveLine(origin, dir, len, .6); }
      beam = beamMesh(origin, end, TINY.on ? .25 : .55, 0x3fc8ff, .55); core = beamMesh(origin, end, .2, 0xffffff, 1);
      burst(end, 40, 14, 0x8fe6ff); P.vel.addScaledVector(dir, -4);
    }
    if (beam) { const k = Math.max(0, 1 - (t - .12) / .45); beam.material.opacity = .55 * k; core.material.opacity = k; beam.scale.set(k * 1.5 + .2, k * 1.5 + .2, 1); core.scale.set(k + .2, k + .2, 1); }
    if (t > .8) { killMesh(...circles, beam, core); return false; } return true; } });
}
const charge = { on: false, t: 0, circ: null, ding: 0 };
function chargeStart() { if (!started || charge.on) return; charge.on = true; charge.t = 0; charge.ding = 0; }
function chargeEnd() {
  if (!charge.on) return; charge.on = false; const t = charge.t;
  if (charge.circ) { killMesh(charge.circ); charge.circ = null; }
  if (t >= 1) zoltCharged(Math.min(1.4, .9 + t * .2)); else zoltraak();
}
function updateCharge(dt) {
  if (!charge.on) return; charge.t += dt; if (charge.t < .3) return;
  const dir = aimDir(), hand = _t1.copy(P.pos).add(_v.set(0, 1.4, 0)).addScaledVector(dir, 2);
  if (!charge.circ) { charge.circ = makeCircle(hand, dir, 1, 0x9ff0ff); castPose('fire'); }
  const k = Math.min(1, (charge.t - .3) / .7), full = charge.t >= 1;
  charge.circ.position.copy(hand); charge.circ.lookAt(_v.copy(hand).add(dir)); charge.circ.rotateZ(charge.t * 6);
  charge.circ.scale.setScalar(1 + k * 4 + (full ? Math.sin(charge.t * 30) * .3 : 0)); charge.circ.material.opacity = .5 + k * .5;
  charge.circ.material.color.set(full ? 0xfff2c0 : 0x9ff0ff);
  for (let i = 0; i < 3; i++) { const a = rnd(0, 6.283), r = rnd(3, 7); _t2.set(hand.x + Math.cos(a) * r, hand.y + rnd(-3, 3), hand.z + Math.sin(a) * r); spark(_t2, _v2.copy(hand).sub(_t2).multiplyScalar(2.6), full ? 0xfff0b0 : 0x8fe6ff, .4, 0); }
  if (full && !charge.ding) { charge.ding = 1; sfx.beam(); say('⚡ 풀차지 — 놓으면 대폭발', '#fff2c0'); }
  P.vel.multiplyScalar(.9);
}
function zoltCharged(pw = 1.2) { fallBoost();
  cd.zolt = .6; castPose('fire'); sfx.beam();
  const dir = aimDir(), origin = P.pos.clone().add(_v.set(0, 1.4, 0)).addScaledVector(dir, 2);
  const circles = [0, 1.6, 3.2, 4.8].map((o, i) => makeCircle(origin.clone().addScaledVector(dir, o), dir, 6.5 - i * 1.3, i % 2 ? 0xfff0c0 : 0x9ff0ff));
  ray.set(origin, dir); ray.far = 320;
  const h = ray.intersectObjects([...buildings, ground, ...bossHits()], false)[0]; sendCast('zoltc', origin, dir); prismShot(origin, dir);
  const len = h ? h.distance : 150, end = origin.clone().addScaledVector(dir, len); end.y = Math.max(end.y, heightAt(end.x, end.z));
  if (CAVE.on) { const wt = caveWallBreak(origin, dir, Math.min(len, 70), true); if (wt) len = Math.min(len, wt + 3); }
  clashBoltsLine(origin, dir, len, 5); fuseHoles(origin, dir, len, 1.4); orbLine(origin, dir, len);
  for (const e of [...enemies]) { const rel = _v.copy(e.s.position).sub(origin), al = rel.dot(dir); if (al > 0 && al < len && rel.addScaledVector(dir, -al).length() < 5) hitEnemy(e, true, origin); }
  let t = 0, beam = null, core = null, boomed = false;
  spells.push({ update(dt) {
    t += dt;
    circles.forEach((c, i) => { c.rotateZ(dt * (i % 2 ? -4 : 4)); c.material.opacity = Math.min(1, t * 8) * Math.max(0, 1 - Math.max(0, t - .5) * 2); });
    if (!beam && t > .1) { beam = beamMesh(origin, end, 1.7, 0x3fc8ff, .6); core = beamMesh(origin, end, .65, 0xffffff, 1); P.vel.addScaledVector(dir, -14); shake = Math.max(shake, .7); }
    if (beam) { const k = Math.max(0, 1 - (t - .1) / .6); beam.material.opacity = .6 * k; core.material.opacity = k; beam.scale.set(k + .3, k + .3, 1); core.scale.set(k + .3, k + .3, 1); }
    if (!boomed && t > .2) { boomed = true; bigExplosion(end, pw); }
    if (t > 1.1) { killMesh(...circles, beam, core); return false; } return true; } });
}
/* 대폭발: 처음 버전의 돔 폭발을 더 크게 — 빛기둥 · 3겹 충격파 · 버섯구름 · 깊은 크레이터(물이 차요) */
function bigExplosion(at, pw = 1) {
  const R = 22 * pw;
  impact(5); shake = 2.2; slowmo = .45; sfx.boom(2); fovPunch = 14;
  const add = (m) => { m.position.copy(at); scene.add(m); return m; };
  const dome = add(new THREE.Mesh(new THREE.SphereGeometry(1, 36, 18, 0, 6.283, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x8fe6ff, transparent: true, opacity: .6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
  const flash = add(new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  const pillar = add(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, .5, 0), new THREE.MeshBasicMaterial({ color: 0xcff6ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
  const sky = add(makeCircle(at.clone(), new THREE.Vector3(0, -1, 0), R * 2.2, 0xa8f0ff)); sky.position.y += 60;
  if (REAL) { REAL.k(dome.material, 'dome'); REAL.k(pillar.material, 'pillar'); REAL.light(_t1.copy(at).add(_v.set(0, 8, 0)), 0x9fe0ff, 6000 * pw, 160, 1.1); for (let i = 0; i < (isTouch ? 10 : 20); i++) { const a = rnd(0, 6.283), v = rnd(10, 34); REAL.puff(_t1.set(at.x + Math.cos(a) * 3, at.y + rnd(1, 6), at.z + Math.sin(a) * 3), rnd(7, 14) * pw, i % 3 ? 0xff8a30 : 0x9fdcff, rnd(.7, 1.3), true, new THREE.Vector3(Math.cos(a) * v, rnd(6, 26), Math.sin(a) * v)); } }
  crater(at, R * .75, 9 * pw); blastArea(at, R, 48, true); clashBoltsNear(at, R * 1.6); comicBurst(at, '#9fe8ff'); crackle(at.clone().add(_v.set(0, 3, 0)), R * 1.3, 8);
  burst(at, isTouch ? 220 : 340, 42, 0xbff4ff, 1.4);
  for (let i = 0; i < 22; i++) { const a = rnd(0, 6.283), r = rnd(0, R); puff(_t1.set(at.x + Math.cos(a) * r, at.y + rnd(0, 4), at.z + Math.sin(a) * r), rnd(10, 20), 0x8c8f95, 3.6); }
  shockRing(at, R * 3, 0xffffff);
  if (P.pos.distanceTo(at) < R * 1.6) knockPlayer(_v.copy(P.pos).sub(at), 1.2);
  let t = 0, r2 = 0, r3 = 0;
  spells.push({ update(dt) {
    t += dt;
    dome.scale.setScalar(Math.min(1, t * 3) * R); dome.material.opacity = Math.max(0, .6 - t * .45);
    flash.scale.setScalar(4 + t * 50); flash.material.opacity = Math.max(0, .9 - t * 4);
    pillar.scale.set(Math.max(.1, R * .35 * (1 - t * .6)), 160 * Math.min(1, t * 6), Math.max(.1, R * .35 * (1 - t * .6))); pillar.material.opacity = Math.max(0, .9 - t * .6);
    sky.rotateZ(dt * 1.2); sky.material.opacity = Math.max(0, 1 - t * .8);
    if (!r2 && t > .14) { r2 = 1; shockRing(at, R * 2.2, 0x9fe8ff); }
    if (!r3 && t > .3) { r3 = 1; shockRing(at, R * 1.6, 0xfff0c0); }
    if (t > .3 && t < 1.4 && Math.random() < .5) { const a = rnd(0, 6.283); puff(_t1.set(at.x + Math.cos(a) * R * .4, at.y + 22 + t * 18, at.z + Math.sin(a) * R * .4), rnd(14, 24), 0x9a9a9e, 3); }   // 버섯구름
    if (t > 2.2) { killMesh(dome, flash, pillar, sky); return false; } return true; } });
}

/* ---------- 1 🔥 불꽃 — 커다란 불덩이, 맞은 땅을 까맣게 그을려요 ---------- */
let castPw = 1;   // 스킬 차징 세기 1~2
function castFire(pw = castPw) {
  castPose('fire'); sfx.fire();
  const dir = aimDir(), pos = P.pos.clone().add(_v.set(0, 1.6, 0)).addScaledVector(dir, 3);
  const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xffe08a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  const shell = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: 0xff5a12, transparent: true, depthWrite: false, opacity: .95 }));
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xff5010, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: .6 }));
  core.scale.setScalar(4.5 * pw); shell.scale.setScalar(6.5 * pw); glow.scale.setScalar(12 * pw); scene.add(core, shell, glow); if (REAL) { REAL.fireSprite(shell.material); core.visible = false; glow.material.opacity = .32; }
  const vel = dir.multiplyScalar(44); let t = 0;
  spells.push({ update(dt) {
    t += dt; pos.addScaledVector(vel, dt); core.position.copy(pos); shell.position.copy(pos); glow.position.copy(pos);
    shell.material.rotation += dt * 7; const fl = 1 + Math.sin(t * 40) * .08; shell.scale.setScalar(6.5 * fl * pw); glow.scale.setScalar(12 * fl * pw);
    for (let i = 0; i < 3; i++) spark(_t1.copy(pos).add(_v.set(rnd(-1.5, 1.5), rnd(-1.5, 1.5), rnd(-1.5, 1.5))), _v2.set(rnd(-3, 3), rnd(0, 4), rnd(-3, 3)), Math.random() < .5 ? 0xff6a1a : 0xffd060, .55, -2);
    if (Math.random() < (REAL ? .75 : .4)) puff(pos, (REAL ? 2.6 : 4) * pw, 0xff5a10, .5, true); if (REAL) { REAL.light(pos, 0xff8a3a, 700 * pw, 55, .3); if (Math.random() < .35) puff(pos, 2.4 * pw, 0x2a2522, 1.3); }
    clashBoltsNear(pos, 4);
    let hit = null;
    if (pos.y < heightAt(pos.x, pos.z) + 1) hit = 'ground';
    for (const b of buildings) { const u = b.userData, lp = _v.copy(pos).sub(b.position); if (Math.abs(lp.x) < u.w / 2 + 1 && Math.abs(lp.y) < u.h / 2 + 1 && Math.abs(lp.z) < u.d / 2 + 1) { hit = b; break; } }
    for (const e of enemies) if (e.s.position.distanceTo(pos) < 3.5) { hit = e; break; }
    for (const hb of bossHits()) if (hb.getWorldPosition(_t2).distanceTo(pos) < hb.userData.r * BOSS_S + 2) { hit = 'ground'; break; }
    if (hit || t > 3) {
      killMesh(core, shell, glow);
      if (hit) { const R = SK.fire.splash * pw; sfx.boom(pw); impact(2); if (pw > 1.4) comicBurst(pos, '#ff8a2a'); shake = Math.max(shake, .8);
        if (hit.s) hitEnemy(hit, true, pos); else if (hit !== 'ground') shatter(hit, pos, 28);
        const g = _t2.set(pos.x, heightAt(pos.x, pos.z), pos.z).clone();
        crater(g, R * .75, 2.6); scorch(g, R * 1.8); blastArea(pos, R, 26 * pw, true);
        burst(pos, 110, 20, 0xff8a2a, 1); for (let i = 0; i < 8; i++) puff(_t1.copy(pos).add(_v.set(rnd(-3, 3), rnd(0, 3), rnd(-3, 3))), rnd(6, 10), 0xff6018, .9, true);
        shockRing(g, R * 2.5, 0xffa040); burning(g, R * 1.3, 6); if (REAL) { REAL.light(_t1.copy(g).add(_v.set(0, 4, 0)), 0xff8a3a, 3200 * pw, 110, .9); for (let i = 0; i < (isTouch ? 8 : 14); i++) { const a = rnd(0, 6.283), v = rnd(4, 17); REAL.puff(_t1.copy(pos), rnd(4, 8) * pw, 0xff7a20, rnd(.6, 1.1), true, new THREE.Vector3(Math.cos(a) * v, rnd(3, 15), Math.sin(a) * v)); } } }
      return false; }
    return true; } });
}
function burning(at, R, dur = 4) {   // 그을린 자리에 한참 타는 불길
  let t = 0; spells.push({ update(dt) { t += dt; const k = 1 - t / dur;
    for (let i = 0; i < 2; i++) if (Math.random() < .8 * k) { const x = at.x + rnd(-1, 1) * R * .7, z = at.z + rnd(-1, 1) * R * .7; spark(_t1.set(x, heightAt(x, z) + .3, z), _v.set(rnd(-.5, .5), rnd(3, 7), rnd(-.5, .5)), Math.random() < .5 ? 0xff5a10 : 0xffc040, .8, -1); }
    if (Math.random() < .15 * k) { const x = at.x + rnd(-1, 1) * R * .5, z = at.z + rnd(-1, 1) * R * .5; puff(_t1.set(x, heightAt(x, z) + 1.5, z), rnd(2, 4), 0xff6a20, .6, true); }
    if (Math.random() < .1 * k) puff(_t1.set(at.x + rnd(-1, 1) * R * .5, at.y + 3, at.z + rnd(-1, 1) * R * .5), 5, 0x444444, 2.2);
    return t < dur; } });
}

const activeHoles = [];
function fuseHoles(origin, dir, len, p) { for (const H of activeHoles) if (!H.launched) { const rel = _v.copy(H.at).sub(origin), al = rel.dot(dir); if (al > 0 && al < len + 25 && rel.addScaledVector(dir, -al).length() < H.s * 2 + 5) H.launch(dir.clone().setY(Math.max(dir.y, -.15)).normalize(), p); } }
/* ---------- 2 🌀 블랙홀 — 빨아들일수록 커지고 검어지다가 압축 → 폭발 ---------- */
function castBlackhole() {
  castPose('blackhole'); sfx.hum(); say('🌀 블랙홀', '#c9a8ff');
  const at = (() => { const hit = AIM.point.distanceTo(P.pos); const L = clamp(hit, 24, 90); return P.pos.clone().add(_v.set(0, 1.4, 0)).addScaledVector(AIM.dir, L); })(); at.y = Math.max(at.y, heightAt(at.x, at.z) + 6); const pw = castPw   /* 바라보는 곳에 생겨요 — 하늘을 보면 허공에 */, R = SK.blackhole.splash * pw;
  const hole = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  const ringM = new THREE.Mesh(new THREE.TorusGeometry(1.12, .04, 8, 64), new THREE.MeshBasicMaterial({ color: 0xfff0d0, transparent: true, blending: THREE.AdditiveBlending }));
  const disk = new THREE.Mesh(circleGeo, new THREE.MeshBasicMaterial({ map: spiralTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const dark = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0x000000, transparent: true, opacity: 0, depthWrite: false }));
  disk.rotation.x = -Math.PI / 2 + .35; [hole, ringM, disk, dark].forEach((m) => { m.position.copy(at); scene.add(m); }); if (REAL) { REAL.k(disk.material, 'disk'); ringM.material.color.setRGB(4.5, 3.2, 2.2); }
  const held = new Set(), DC = new THREE.Color(0xffa860), VC = new THREE.Color(0x3a0a60);
  let t = 0, eaten = 0, dug = 0, s = 1;
  const H = { at, s: 1, launched: false, vel: new THREE.Vector3(), lt: 0, fuse: 1 }; activeHoles.push(H);
  H.launch = (dir, p) => { if (H.launched || t > 3.4) return; H.launched = true; H.vel.copy(dir).multiplyScalar(48 * p); H.fuse = 1.7 * p; impact(3); hitstop = Math.max(hitstop, .1); shockRing(at, 20, 0xc9a8ff); sfx.boom(1.2); say('⚡🌀 융합 — 블랙홀 포격!', '#e0c8ff'); };
  spells.push({ update(dt) {
    t += dt;
    if (H.launched && t < 3.4) {   // 폭발 빔에 맞아 날아가며 땅을 갈아엎어요
      H.lt += dt; at.addScaledVector(H.vel, dt); at.y = Math.max(at.y, heightAt(at.x, at.z) + 3); if (H.lt < 1.7) t = Math.min(t, 3); else t = Math.max(t, 3.4);
      if (Math.random() < .5) crater(_t1.set(at.x, 0, at.z), 6 * pw, 1.6, false); [hole, ringM, disk, dark].forEach((m) => m.position.copy(at));
      for (const hb of bossHits()) if (hb.getWorldPosition(_t2).distanceTo(at) < hb.userData.r * BOSS_S + s * 2) { H.lt = 9; t = 3.4; }
      for (const b of [...buildings]) if (Math.hypot(b.position.x - at.x, b.position.z - at.z) < s * 2.5 + 3) shatter(b, at, -10); }
    H.s = s; if (REAL && t < 4) { REAL.lens.p.copy(at); REAL.lens.r = s * 1.15; REAL.lens.k = 1; REAL.lens.t = 0; if (Math.random() < .3) REAL.light(at, 0xffa050, 900, 60, .5); } if (KW.on && t < 3.4) { for (const a of ARMY.list) if (a.p.distanceTo(at) < R * 1.8) a.p.lerp(at, dt * 1.5); armyHit(at, s * 2, 9); }
    if (t < 3.4) {   // 흡입
      const mass = Math.min(1, eaten / 110); s = (1.6 + mass * 5) * pw * Math.min(1, t * 2); darkTarget = Math.max(darkTarget, Math.min(1, t * .5) * (.5 + mass * .5));
      for (const c of chunks) if (!c.dead && c.p.distanceTo(at) < R * 1.8) { c.held = 1; held.add(c); }
      for (const c of held) { const d = _v.copy(at).sub(c.p), L = d.length();
        if (L < s * 1.15) { c.dead = 1; held.delete(c); eaten++; continue; }
        d.normalize(); const tan = _v2.set(-d.z, 0, d.x); c.p.addScaledVector(d, dt * (10 + 260 / (L + 2))).addScaledVector(tan, dt * 16);
        if (L < s * 3) c.s *= 1 - dt * 1.5; _q.setFromEuler(_e.set(dt * 6, dt * 4, 0)); c.q.multiply(_q); }
      for (const b of [...buildings]) if (Math.hypot(b.position.x - at.x, b.position.z - at.z) < R && Math.random() < dt * 2.4) shatter(b, at, -8);
      for (const e of [...enemies]) { const d = e.s.position.distanceTo(at); if (d < R * 1.6) { e.pull = 1; e.fly = null; e.s.position.lerp(at, dt * 1.6); if (d < s * 1.6) { killEnemy(e, true); eaten += 10; } } }
      if (P.pos.distanceTo(at) < R) P.vel.add(_v.copy(at).sub(P.pos).normalize().multiplyScalar(dt * 16));
      dug += dt; if (dug > .4) { dug = 0; const gx = at.x + rnd(-4, 4), gz = at.z + rnd(-4, 4); crater(_t1.set(gx, 0, gz), rnd(5, 8), 1.1); }
      for (let i = 0; i < 2; i++) { const a = rnd(0, 6.283), r = rnd(s * 2, s * 5 + 6); spark(_t1.set(at.x + Math.cos(a) * r, at.y + rnd(-2, 2), at.z + Math.sin(a) * r), _v.set(-Math.cos(a) * r * 2.5, 0, -Math.sin(a) * r * 2.5), 0xffc890, .4, 0); }
      disk.material.color.copy(DC).lerp(VC, mass); this.s = s;
    } else if (t < 4) {   // 압축
      const k = (t - 3.4) / .6; s = this.s * (1 - k * .92); darkTarget = 1; fovPunch = -12 * k; shake = Math.max(shake, .3);
      for (let i = 0; i < 4; i++) { const a = rnd(0, 6.283), r = rnd(6, 20); spark(_t1.set(at.x + Math.cos(a) * r, at.y + rnd(-4, 4), at.z + Math.sin(a) * r), _v.set(-Math.cos(a) * r * 5, 0, -Math.sin(a) * r * 5), 0xe0c8ff, .2, 0); }
    } else if (!this.boom) { this.boom = 1;   // 폭발: 빨아들인 만큼 검은 압축 파편을 뿜어요
      impact(5); shake = 2; slowmo = .3; sfx.boom(1.8); fovPunch = 16; comicBurst(at, '#c9a8ff'); crackle(at, R * 1.5 * H.fuse, 8, 0xe0c8ff);
      for (const c of held) { c.held = 0; c.rest = 0; c.v.copy(c.p).sub(at).normalize().multiplyScalar(rnd(30, 60)); }
      const n = Math.min(isTouch ? 60 : 100, 20 + eaten * .6);
      for (let i = 0; i < n; i++) addChunk(_t1.copy(at).add(_v.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1))), _v2.set(rnd(-1, 1), rnd(-.3, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(30, 70)), rnd(.4, 1.2), DARK_COL);
      burst(at, 240 * H.fuse, 34 * H.fuse, 0xd8c0ff, 1.2); shockRing(at, R * 3.2 * H.fuse, 0xd0b0ff); shockRing(at.clone().setY(heightAt(at.x, at.z)), R * 2.4, 0xffffff);
      crater(_t1.set(at.x, 0, at.z), R * .75 * H.fuse, 6.5 * H.fuse); blastArea(at, R * 1.2 * H.fuse, 42 * H.fuse, true);
    }
    hole.scale.setScalar(t < 4 ? s : 0); ringM.scale.setScalar(s * 1.05); ringM.lookAt(camera.position);
    disk.scale.setScalar(s * 5.5); disk.rotateZ(dt * (t < 3.4 ? 3 : 22)); dark.scale.setScalar(s * 9); dark.material.opacity = t < 4 ? .7 * darkTarget : 0;
    if (t > 4) { const k = Math.max(0, 1 - (t - 4) * 3); disk.material.opacity = ringM.material.opacity = k; }
    if (t > 4.4) { activeHoles.splice(activeHoles.indexOf(H), 1); killMesh(hole, ringM, disk, dark); enemies.forEach((e) => (e.pull = null)); return false; }
    return true; } });
}

/* ---------- 3 🦊 여우소환 — 차원을 찢고 튀어나와 물어 으깨는 불타는 해골 여우 (기존 20배) ---------- */
const boneMat = new THREE.MeshStandardMaterial({ color: 0xebe3d0, roughness: .55, emissive: 0x4a2208 });
const toothMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .25, emissive: 0x333333 });
const voidMat = new THREE.MeshBasicMaterial({ color: 0x050008 }), inkMat = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide });
if (REAL) { REAL.k(boneMat, 'bone'); REAL.k(toothMat, 'tooth'); }
function outline(m, k = 1.06) { if (REAL) return null; const o = new THREE.Mesh(m.geometry, inkMat); o.position.copy(m.position); o.rotation.copy(m.rotation); o.scale.copy(m.scale).multiplyScalar(k); m.parent.add(o); return o; }   // 만화 외곽선
function glowEye(parent, x, y, z, s, col = 0xff2a10) { const e = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: col, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); e.position.set(x, y, z); e.scale.setScalar(s); parent.add(e); return e; }
function teethRow(parent, n, z0, z1, x0, x1, y, len, up, fang) {
  for (const sd of [-1, 1]) for (let i = 0; i < n; i++) { const k = i / (n - 1), big = i === fang, L = len * (big ? 2.4 : rnd(.8, 1.15));
    const c = new THREE.Mesh(new THREE.ConeGeometry(big ? .12 : .065, L, 4), toothMat); c.rotation.x = up ? 0 : Math.PI;
    c.position.set(sd * (x0 + (x1 - x0) * k), y + (up ? L / 2 : -L / 2), z0 + (z1 - z0) * k); parent.add(c); }
}
let KON = null;
function makeKon() {
  const g = new THREE.Group(), head = new THREE.Group(); g.add(head);
  const add = (geo, m, x, y, z, p = head) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); p.add(o); return o; };
  const cr = add(new THREE.SphereGeometry(1, 14, 10), boneMat, 0, 0, 0); cr.scale.set(1, .85, 1.15); outline(cr);
  const sn = add(new THREE.CylinderGeometry(.3, .78, 2.5, REAL ? 22 : 6), boneMat, 0, -.15, 1.55); sn.rotation.x = Math.PI / 2; outline(sn, 1.08);
  add(new THREE.SphereGeometry(.2, 8, 6), voidMat, 0, -.05, 2.8);
  for (const s of [-1, 1]) { add(new THREE.SphereGeometry(.3, 10, 8), voidMat, s * .46, .22, .78); glowEye(head, s * .46, .22, .98, 1.2);
    add(new THREE.ConeGeometry(.38, 1.4, 4), boneMat, s * .58, 1, -.25).rotation.z = -s * .35; }
  teethRow(head, 8, .7, 2.6, .66, .28, -.5, .42, false, 1);
  const jaw = new THREE.Group(); jaw.position.set(0, -.45, .15); head.add(jaw);
  add(new THREE.CylinderGeometry(.22, .6, 2.4, REAL ? 22 : 6), boneMat, 0, -.12, 1.35, jaw).rotation.x = Math.PI / 2;
  teethRow(jaw, 8, .55, 2.45, .58, .22, .02, .38, true, 1);
  const body = new THREE.Group(); g.add(body); const firePts = [new THREE.Vector3(0, .7, -.3), new THREE.Vector3(0, .5, .6)];
  for (let i = 0; i < 9; i++) { const z = -1.4 - i * 1.05, y = -.3 - i * .12; add(new THREE.SphereGeometry(.34 - i * .015, 8, 6), boneMat, 0, y, z, body);
    if (i % 2 === 0 && i < 8) add(new THREE.TorusGeometry(1.05 - i * .05, .07, 4, 12, Math.PI), boneMat, 0, y - .1, z, body).rotation.z = Math.PI;
    firePts.push(new THREE.Vector3(0, y + .4, z)); }
  for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(.13, .09, 2.8, 5), boneMat, s * .75, -1.9, -2.2, body); add(new THREE.ConeGeometry(.14, .6, 4), toothMat, s * .75, -3.4, -1.9, body).rotation.x = Math.PI / 2; }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); g.userData = { head, jaw, firePts }; return g;
}
function jagGeo(w, h, n = 10) { const s = new THREE.Shape(); s.moveTo(0, h / 2);
  for (let i = 1; i < n; i++) s.lineTo(w / 2 * rnd(.25, 1) * Math.sin(i / n * Math.PI), h / 2 - h * i / n); s.lineTo(0, -h / 2);
  for (let i = n - 1; i > 0; i--) s.lineTo(-w / 2 * rnd(.25, 1) * Math.sin(i / n * Math.PI), h / 2 - h * i / n); return new THREE.ShapeGeometry(s); }
function makeTear(pos, w, h, faceTo, col = 0xb070ff) {   // 종이를 찢은 듯한 차원 틈: 너덜너덜한 종이 가장자리 + 바깥으로 말려 젖혀지는 종이 조각
  const g = new THREE.Group(), geo = jagGeo(w, h);
  const glow = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); glow.scale.set(1.06, 1.03, 1); glow.position.z = .05;
  const rim = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xf3eee2, side: THREE.DoubleSide, fog: false })); rim.scale.set(1.1, 1.05, 1); rim.position.z = -.05;   // 하얀 종이 섬유 테두리
  const v = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x030006, side: THREE.DoubleSide, fog: false })); v.position.z = .1;
  g.add(rim, glow, v); if (REAL) { REAL.k(v.material, 'void'); rim.material.color.set(col).multiplyScalar(2.6); rim.scale.set(1.045, 1.02, 1); }
  const flapMat = new THREE.MeshBasicMaterial({ color: REAL ? 0x120e1a : 0xdfe6ee, side: THREE.DoubleSide, fog: false }), flaps = [];
  for (let i = 0; i < 8; i++) {   // 찢어진 종이 조각이 가장자리에서 바깥으로 젖혀져요
    const a = i / 8 * 6.283 + rnd(-.2, .2), sh = new THREE.Shape(), fw = rnd(.18, .3) * w, fl = rnd(.18, .32) * h;
    sh.moveTo(-fw / 2, 0); for (let k = 0; k <= 6; k++) sh.lineTo(-fw / 2 + fw * k / 6, -fl * (k % 2 ? rnd(.75, 1) : rnd(.5, .8))); sh.lineTo(fw / 2, 0);
    const piv = new THREE.Group(); piv.position.set(Math.cos(a) * w * .5, Math.sin(a) * h * .5, .02); piv.rotation.z = a - Math.PI / 2 + Math.PI; g.add(piv);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), flapMat); piv.add(m); flaps.push(piv);
    m.onBeforeRender = () => { const k = clamp(g.scale.x, 0, 1); piv.rotation.x = -k * (1.25 + Math.sin(i * 1.7) * .3); }; }
  g.position.copy(pos); g.lookAt(faceTo); scene.add(g); g.userData = { glow, v, geo, rim, flaps, flapMat }; return g;
}
function killTear(g) { scene.remove(g); const U = g.userData; U.glow.material.dispose(); U.v.material.dispose(); U.rim.material.dispose(); U.flapMat.dispose(); U.flaps.forEach((p) => p.children[0].geometry.dispose()); U.geo.dispose(); }
function chomp(at, pw) {
  if (REAL) REAL.light(_t1.copy(at).add(_v.set(0, 6, 0)), 0xff7a30, 3600, 130, .8); impact(5); shake = 2.2; slowmo = .35; sfx.boom(1.8); sfx.fox(); fovPunch = 12; comicBurst(at, '#ff7a3a'); crackle(at.clone().add(_v.set(0, 4, 0)), 26 * pw, 6, 0xffb080);
  crater(_t1.set(at.x, 0, at.z), 15 * pw, 7 * pw); blastArea(at, 20 * pw, 46, true); clashBoltsNear(at, 26);
  shockRing(at, 70 * pw, 0xff9a50); burst(at, isTouch ? 140 : 220, 30, 0xff8a30, 1);
  for (let i = 0; i < 10; i++) puff(_t1.copy(at).add(_v.set(rnd(-12, 12), rnd(0, 6), rnd(-12, 12))), rnd(10, 18), i % 2 ? 0xff5a10 : 0x8a8478, 2, i % 2 === 1);
}
function castKon() {
  castPose('kon'); say('🦊 여우소환 — 차원 소환', '#ff6a3a'); sfx.domain();
  let target = aimPoint(150, 20), onBoss = false;   // 바라보는 대상 '옆'에서 차원을 찢고 나와 물어요
  if (boss && boss.phase === 'fight' && (AIM.target === 'boss' || AIM.point.distanceTo(boss.g.position) < 150)) { onBoss = true; target = AIM.target === 'boss' ? AIM.point.clone() : boss.g.userData.core.getWorldPosition(new THREE.Vector3()); }
  else if (AIM.target && AIM.target.s) target = AIM.target.s.position.clone().setY(heightAt(AIM.target.s.position.x, AIM.target.s.position.z));
  else { const near = enemies.filter((e) => e.s.position.distanceTo(target) < 30).sort((a, b) => a.s.position.distanceTo(target) - b.s.position.distanceTo(target))[0];
    if (near) target = near.s.position.clone().setY(heightAt(near.s.position.x, near.s.position.z)); }
  const toT = _v2.copy(target).sub(P.pos).setY(0).normalize(), sg = Math.random() < .5 ? -1 : 1, fwd = new THREE.Vector3(-toT.z * sg, 0, toT.x * sg).addScaledVector(toT, .35).normalize();
  const KP = castPw, S = 8 * (1 + (KP - 1) * .6) * (onBoss ? 2.6 : 1), tearPos = target.clone().addScaledVector(fwd, 22 * S / 8).add(_v.set(0, onBoss ? S * .6 : 30, 0));
  const tear = makeTear(tearPos, 34 * S / 8, 66 * S / 8, P.pos); tear.scale.set(.01, 1, 1);
  if (!KON) KON = makeKon(); const kon = KON, { head, jaw, firePts } = kon.userData;
  const inTear = tearPos.clone().addScaledVector(fwd, 18), bite = target.clone().addScaledVector(fwd, 2.4 * S).add(_v.set(0, .75 * S, 0)), hover = bite.clone().add(_v.set(0, 1.7 * S, 0));
  kon.scale.setScalar(S); kon.position.copy(inTear); kon.visible = false; head.rotation.set(0, 0, 0); jaw.rotation.x = 0; scene.add(kon);
  let t = 0, chomps = 0;
  spells.push({ update(dt) {
    t += dt;
    tear.scale.x = Math.max(.01, sstep(0, .35, t) * (t > 3 ? Math.max(0, 1 - (t - 3) / .4) : 1)); tear.userData.glow.material.opacity = .6 + .4 * Math.sin(t * 25);
    if (t > .3 && !this.shat) { this.shat = 1; impact(1); shake = Math.max(shake, .6); sfx.crumble(); }   // 종이 찢기듯 (화면 유리 깨짐 없음)
    if (t > .35 && t < 1.05) { kon.visible = true; const k = sstep(.35, 1.05, t); kon.position.lerpVectors(inTear, hover, k); jaw.rotation.x = 1 * k; head.rotation.x = -.35 * k; }
    else if (t >= 1.05 && t < 1.25) { const k = (t - 1.05) / .2; kon.position.lerpVectors(hover, bite, k * k); head.rotation.x = -.35 + .5 * k; jaw.rotation.x = 1 - k * k; }
    else if (t >= 1.25 && t < 2.2) {
      if (chomps === 0) { chomps = 1; chomp(target, KP); if (onBoss) bossHit(70 * KP, target.clone(), 'cut'); }
      head.rotation.z = Math.sin(t * 24) * .16 * (2.2 - t); kon.position.copy(bite).y += Math.sin(t * 30) * .5;
      jaw.rotation.x = t < 1.75 ? .2 : t < 1.95 ? sstep(1.75, 1.95, t) * .9 : .9 * (1 - sstep(1.95, 2.05, t));
      if (chomps === 1 && t > 2.05) { chomps = 2; chomp(target.clone().addScaledVector(fwd, -9), .65); }
    } else if (t >= 2.2) { head.rotation.z = 0; const k = sstep(2.2, 3, t); kon.position.lerpVectors(bite, inTear, k); }
    kon.lookAt(target.x, kon.position.y, target.z);
    if (kon.visible) for (let i = 0; i < (isTouch ? 4 : 7); i++) {   // 불타는 뼈 몸통
      const wp = kon.localToWorld(_t1.copy(firePts[Math.floor(Math.random() * firePts.length)]).add(_v.set(rnd(-.7, .7), rnd(-.2, .6), rnd(-.5, .5))));
      spark(wp, _v.set(rnd(-3, 3), rnd(8, 16), rnd(-3, 3)), Math.random() < .5 ? 0xff4a10 : 0xffb030, .8, -3); if (Math.random() < .22) puff(wp, rnd(6, 12), 0xff5a10, .7, true); }
    if (t > 3.4) { scene.remove(kon); killTear(tear); return false; } return true; } });
}

/* ---------- 4 🏢 아파트 낙하 ---------- */
const aptMat = new THREE.MeshStandardMaterial({ map: aptTex, roughness: .8 });
function castApt() {   // 하늘 마법진에서 아파트가 '소환'되어 빠져나온 뒤 떨어져요
  castPose('aptdrop'); say('🏢 아파트 소환', '#ffe1a0'); sfx.hum();
  let at = aimPoint(110, 20), onBoss = false;
  if (boss && boss.phase === 'fight' && (AIM.target === 'boss' || AIM.point.distanceTo(boss.g.position) < 160)) { onBoss = true; at = boss.g.userData.head.getWorldPosition(new THREE.Vector3()); at.y += 8; }   // 마왕 머리 위로
  const R = SK.aptdrop.splash * castPw, W = 9 * castPw * (onBoss ? 1.6 : 1), H = 30 * castPw * (onBoss ? 1.6 : 1), CY = at.y + 64 + (onBoss ? 40 : 0), down = new THREE.Vector3(0, -1, 0);
  const portal = makeCircle(at.clone().setY(CY), down, 28, 0xffe2a0), portal2 = makeCircle(at.clone().setY(CY - .6), down, 18, 0x9ff0ff);
  const shadowC = makeCircle(at.clone().setY(at.y + .3), new THREE.Vector3(0, 1, 0), 16, 0xff6a3a);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xfff0c0, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 })); glow.position.set(at.x, CY, at.z); glow.scale.setScalar(44); scene.add(glow);
  const apt = new THREE.Mesh(boxGeo(W, H, W, TILE.apt), MATS.apt); apt.castShadow = true; apt.position.set(at.x, CY, at.z); apt.scale.y = .001; scene.add(apt);
  let t = 0, vy = 0;
  spells.push({ update(dt) {
    t += dt; portal.rotateZ(dt * 1.5); portal2.rotateZ(-dt * 2.6); shadowC.rotateZ(-dt * 2);
    const op = Math.min(1, t * 3) * (t > 1.6 ? Math.max(0, 1 - (t - 1.6) * 2) : 1); portal.material.opacity = portal2.material.opacity = op; glow.material.opacity = op * .7;
    shadowC.material.opacity = Math.min(.9, t * 2) * (.6 + .4 * Math.sin(t * 20));
    if (t > .45 && t < 1.25) {   // 마법진 밖으로 아파트가 빠져나와요
      const k = sstep(.45, 1.25, t); apt.scale.y = Math.max(.001, k); apt.position.y = CY - H * k / 2; shake = Math.max(shake, .15);
      for (let i = 0; i < 3; i++) { const a = rnd(0, 6.283); spark(_t1.set(at.x + Math.cos(a) * 13, CY, at.z + Math.sin(a) * 13), _v.set(-Math.cos(a) * 4, -14, -Math.sin(a) * 4), Math.random() < .5 ? 0xfff0b0 : 0x9ff0ff, .6, 0); }
    } else if (t >= 1.25) {
      if (!this.drop) { this.drop = 1; sfx.whoosh(); shockRing(at.clone().setY(CY), 30, 0xfff0c0); apt.scale.y = 1; apt.position.y = CY - H / 2; }
      vy -= 75 * dt; apt.position.y += vy * dt; apt.rotation.y += dt * .2;
      if (Math.random() < .6) spark(_t1.set(apt.position.x + rnd(-1, 1) * W / 2, apt.position.y + H / 2, apt.position.z + rnd(-1, 1) * W / 2), _v.set(0, 20, 0), 0xffffff, .3, 0);
      if (apt.position.y - H / 2 <= at.y) {
        killMesh(portal, portal2, shadowC, glow); scene.remove(apt); apt.geometry.dispose();
        impact(4); shake = 1.6; slowmo = .3; sfx.boom(1.6); sfx.crumble(); fovPunch = 10; comicBurst(at, '#ffe2a0');
        for (let i = 0; i < (isTouch ? 70 : 120); i++) addChunk(_t1.set(at.x + rnd(-.5, .5) * W, at.y + rnd(0, 1) * H * .6, at.z + rnd(-.5, .5) * W), _t2.set(rnd(-1, 1) * 22, rnd(4, 18), rnd(-1, 1) * 22), 2.1 * rnd(.5, 1.2), APT_COL);
        if (onBoss) { bossHit(75 * castPw, at.clone(), 'hole'); say('🏢 머리에 아파트 직격!', '#ffe1a0'); } else { crater(_t1.set(at.x, 0, at.z), R * .7, 5.5); blastArea(at, R, 34, true); }
        burst(at, 160, 26, 0xfff0c0, 1); for (let i = 0; i < 14; i++) { const a = rnd(0, 6.283), r = rnd(0, R); puff(_t1.set(at.x + Math.cos(a) * r, at.y + rnd(0, 4), at.z + Math.sin(a) * r), rnd(9, 16), 0x9a958a, 3.2); }
        shockRing(at, R * 3.5, 0xffffff);
        return false; } }
    return true; } });
}
function shockRing(at, maxR, color) {
  const r = new THREE.Mesh(new THREE.TorusGeometry(1, .08, 6, 64), new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  r.rotation.x = Math.PI / 2; r.position.copy(at).setY(at.y + .6); scene.add(r); let t = 0; if (REAL) REAL.shock(at, Math.min(130, maxR), clamp(maxR / 40, .35, 1.4));
  spells.push({ update(dt) { t += dt; r.scale.setScalar(2 + t * maxR * 1.4); r.material.opacity = Math.max(0, 1 - t * 1.4) * (REAL ? .28 : 1); if (t > .75) { killMesh(r); return false; } return true; } });
}

/* ---------- 👹 마왕 — 1형태: 용암 바위 거인(불타는 외눈) · 2형태: 뼈 촉수 해골뱀. 용암 균열 질감 + 굵은 잉크 외곽선 ---------- */
let BOSS_MAX = 1000; const BOSS_S = 26, BOSS_HOME = new THREE.Vector3(0, -14, -100), SKY_TEAR = new THREE.Vector3(0, 330, -90);   // 혼자면 체력을 줄여 5분 안에 끝나게
let boss = null, GIANT = null, SERPENT = null;
const lavaRock = (() => {   // 검은 바위 판 + 빛나는 용암 균열 (색 · 발광 지도 두 장)
  const S = 512, mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; }, a = mk(), b = mk(), g = a.getContext('2d'), e = b.getContext('2d');
  g.fillStyle = '#121014'; g.fillRect(0, 0, S, S); e.fillStyle = '#000'; e.fillRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) { const x = Math.random() * S, y = Math.random() * S, r = rnd(10, 34);
    g.fillStyle = `hsl(270,6%,${rnd(12, 26)}%)`; g.beginPath(); for (let k = 0; k < 6; k++) { const an = k / 6 * 6.283 + rnd(-.3, .3); g.lineTo(x + Math.cos(an) * r, y + Math.sin(an) * r * .8); } g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,.65)'; g.lineWidth = 2; g.stroke(); }
  for (let i = 0; i < 16; i++) { let x = Math.random() * S, y = Math.random() * S; const pts = [[x, y]]; for (let k = 0; k < 9; k++) { x += rnd(-45, 45); y += rnd(-45, 45); pts.push([x, y]); }
    for (const [ctx, col, w, bl] of [[g, '#ff5a12', 3, 10], [e, '#ff5a12', 5, 16], [e, '#ffd27a', 1.6, 0]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.shadowColor = '#ff3000'; ctx.shadowBlur = bl; ctx.beginPath(); pts.forEach((p, j) => (j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); } }
  const t1 = new THREE.CanvasTexture(a), t2 = new THREE.CanvasTexture(b); for (const t of [t1, t2]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); t.colorSpace = THREE.SRGBColorSpace; }
  return { map: t1, em: t2 };
})();
const giantMat = new THREE.MeshStandardMaterial({ map: lavaRock.map, emissiveMap: lavaRock.em, emissive: 0xffffff, emissiveIntensity: 1.3, roughness: .85, fog: false });
const plateMat = new THREE.MeshStandardMaterial({ color: 0x2a282e, roughness: .38, metalness: .7, fog: false });
const boneMatB = new THREE.MeshStandardMaterial({ color: 0xd9cdb2, roughness: .6, emissive: 0x1c0c02, fog: false });
const lavaMat = new THREE.MeshBasicMaterial({ color: 0xff5a12, fog: false });
const clothMat = new THREE.MeshStandardMaterial({ color: 0x2b221b, roughness: 1, side: THREE.DoubleSide, fog: false });
if (REAL) { REAL.k(boneMatB, 'bone'); REAL.k(clothMat, 'cloth'); }
const inkB = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide, fog: false });
const eyeTexB = canvasTex(256, (g, s) => { const c = s / 2;
  const r = g.createRadialGradient(c, c, 0, c, c, c); r.addColorStop(0, '#fff2b0'); r.addColorStop(.35, '#ff9a20'); r.addColorStop(.6, '#ff3a08'); r.addColorStop(.8, 'rgba(255,40,0,.5)'); r.addColorStop(1, 'rgba(255,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s);
  g.fillStyle = '#100000'; g.beginPath(); g.ellipse(c, c, s * .045, s * .2, 0, 0, 7); g.fill(); });
function darkCircle(pos, dir, size) {
  const m = new THREE.Mesh(circleGeo, new THREE.MeshBasicMaterial({ map: magicTex, color: 0x000000, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0, fog: false }));
  const glow = new THREE.Mesh(circleGeo, new THREE.MeshBasicMaterial({ map: magicTex, color: 0xff2010, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, opacity: 0, fog: false }));
  glow.scale.setScalar(1.05); glow.position.z = -.02; m.add(glow); m.scale.setScalar(size); m.position.copy(pos); m.lookAt(_v.copy(pos).add(dir)); scene.add(m); m.userData.glow = glow; return m;
}
const setDarkOp = (m, op) => { m.material.opacity = op; m.userData.glow.material.opacity = op * .8; };
const killDark = (m) => { if (!m) return; m.parent && m.parent.remove(m); m.material.dispose(); m.userData.glow.material.dispose(); };
function bossKit(g, lo = 0) {   // 부품 + 잉크 외곽선을 한 번에 (실사풍: 외곽선 없이 촘촘한 모양)
  const HI = REAL && !lo, A = (geo, mat, x, y, z, p = g, ink = 1.05) => { if (REAL) { ink = 0; if (mat === moltenMat && /Lathe|Sphere|Capsule/.test(geo.type)) { geo.computeBoundingSphere(); geo = REAL.displace(geo, geo.boundingSphere.radius * .11 + .03, 1.5); } } const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; p.add(o); if (ink) { const l = new THREE.Mesh(geo, inkB); l.scale.setScalar(ink); o.add(l); } return o; };
  const sph = (r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, HI ? 30 : 14, HI ? 20 : 10).scale(sx, sy, sz), cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, HI ? 18 : 10), spike = (r, h) => new THREE.ConeGeometry(r, h, HI ? 12 : 6);
  const eyeOf = (p, x, y, z, s) => { const eye = new THREE.Sprite(new THREE.SpriteMaterial({ map: eyeTexB, transparent: true, depthWrite: false, fog: false })); eye.scale.setScalar(s); eye.position.set(x, y, z); p.add(eye);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xff4a10, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: .8, fog: false })); glow.scale.setScalar(s * 2.2); glow.position.set(x, y, z - .1); p.add(glow); return { eye, glow }; };
  const hb = (r, x, y, z, p, mult) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); m.position.set(x, y, z); m.userData = { mult, r }; p.add(m); return m; };
  const rings = (ys, r0) => ys.map((y, i) => { const m = darkCircle(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 1); scene.remove(m); g.add(m); m.position.set(0, y, 0); m.rotation.set(-Math.PI / 2 + (i - 1) * .3, 0, 0); m.scale.setScalar(r0 + i * 1.6); setDarkOp(m, .95); return m; });
  return { A, sph, cap, spike, eyeOf, hb, rings };
}
/* ===== ☀️ 태양 거신: 금 간 검은 바위 몸(용암 틈이 빛나는 셰이더) + 태양 머리 — 모델·셰이더 모두 이 게임용으로 새로 작성 ===== */
const SUN_U = { uTime: { value: 0 }, uHeat: { value: 1 } };
const moltenMat = new THREE.MeshStandardMaterial({ color: 0x17120f, roughness: .92, metalness: .05, flatShading: true, fog: false });
moltenMat.onBeforeCompile = (sh) => {   // 물체 좌표 보로노이 경계 = 바위 사이 틈 → 용암처럼 빛나요
  sh.uniforms.uTime = SUN_U.uTime; sh.uniforms.uHeat = SUN_U.uHeat;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vOP; uniform float uTime, uHeat;
vec3 h3(vec3 p){ p = vec3(dot(p,vec3(127.1,311.7,74.7)), dot(p,vec3(269.5,183.3,246.1)), dot(p,vec3(113.5,271.9,124.6))); return fract(sin(p)*43758.5453); }
float seam(vec3 p){ vec3 i = floor(p), f = fract(p); float d1 = 8., d2 = 8.;
  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) for(int z=-1;z<=1;z++){ vec3 g = vec3(x,y,z); vec3 r = g + h3(i+g) - f; float d = dot(r,r); if(d<d1){ d2=d1; d1=d; } else if(d<d2) d2=d; }
  return 1. - smoothstep(0., .07, sqrt(d2) - sqrt(d1)); }`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float sm = seam(vOP * 1.35); float pulse = .75 + .25 * sin(uTime * 2. + vOP.y * 1.7);
totalEmissiveRadiance += vec3(1.0, .42, .07) * sm * pulse * 2.2 * uHeat;`);
};
if (REAL) REAL.k(moltenMat, 'molten');
const sunMat = new THREE.ShaderMaterial({ uniforms: { uTime: SUN_U.uTime, uCol: { value: 0 } }, fog: false,
  vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix*normal); vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec3 vN; varying vec3 vP; uniform float uTime, uCol;
float hs(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z); }
void main(){ vec3 p = normalize(vP) * 3.; float n = 0., a = .5; for(int i=0;i<4;i++){ n += a * n3(p + vec3(0., uTime*.6, uTime*.3)); p *= 2.1; a *= .5; }
  float rim = pow(1. - abs(vN.z), 2.);
  vec3 c = mix(vec3(1.,.35,.03), vec3(1.,.9,.45), n); c += rim * vec3(1.,.6,.2);
  vec3 blue = mix(vec3(.25,.5,1.), vec3(.85,.95,1.), n) + rim * vec3(.5,.7,1.), red = mix(vec3(.7,.05,.02), vec3(1.,.4,.15), n) + rim * .5, blk = vec3(.02) + rim * vec3(1.,.4,.1) * 1.5;
  c = uCol < 1. ? mix(c, blue, uCol) : uCol < 2. ? mix(blue, red, uCol - 1.) : mix(red, blk, clamp(uCol - 2., 0., 1.));
  gl_FragColor = vec4(c * ${REAL ? '(1.5+2.2*n*n)' : '1.35'}, 1.); }` });
function makeGiant() {   // 태양 거신: 굵은 어깨·팔, 깎은 바위 같은 면, 마디 손가락, 머리 대신 타오르는 태양
  const g = new THREE.Group(), { A, sph, hb, rings } = bossKit(g);
  const R = moltenMat;
  const limb = (L, r0, r1, bulge = 1.15) => { const pts = [new THREE.Vector2(0, 0)];
    const LS_ = REAL ? 16 : 8; for (let i = 0; i <= LS_; i++) { const t = i / LS_; pts.push(new THREE.Vector2((r0 + (r1 - r0) * t) * (1 + (bulge - 1) * Math.sin(Math.PI * t)), -t * L)); }
    pts.push(new THREE.Vector2(0, -L)); return new THREE.LatheGeometry(pts, REAL ? 20 : 8); };   // 면을 적게 해서 깎은 바위처럼
  const rock = (r, x, y, z, p, sx = 1, sy = 1, sz = 1) => { const m = A(REAL ? REAL.rockGeo(r * 1.06, isTouch ? 2 : 3, sx, sy, sz) : new THREE.DodecahedronGeometry(r, 0).scale(sx, sy, sz), R, x, y, z, p, 1.04); m.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3)); return m; };
  const legs = [-1, 1].map((s) => {
    const hip = new THREE.Group(); hip.position.set(s * 1.25, 4.5, 0); hip.rotation.z = s * .1; g.add(hip);
    rock(.85, 0, 0, 0, hip); A(limb(2.2, .82, .66, 1.18), R, 0, 0, 0, hip); rock(.62, s * .2, -1.1, .35, hip, 1, 1.3, .7);
    const knee = new THREE.Group(); knee.position.set(0, -2.2, .05); hip.add(knee);
    rock(.62, 0, 0, .15, knee); A(limb(2.05, .66, .5, 1.12), R, 0, 0, 0, knee); rock(.55, 0, -.9, .3, knee, 1, 1.4, .6);
    const foot = new THREE.Group(); foot.position.set(0, -2.05, 0); foot.rotation.z = -s * .1; knee.add(foot);
    A(sph(.72, 1.15, .5, 1.45), R, 0, -.15, .35, foot); rock(.42, 0, -.1, 1.1, foot, 1.3, .6, .9);
    return { hip, knee, foot }; });
  rock(1.35, 0, 4.85, 0, g, 1.1, .7, .9);   // 골반
  A(sph(1.15, 1, 1.05, .85), R, 0, 6.0, .15);   // 배
  const chest = A(sph(1.95, 1.18, .95, .85), R, 0, 7.45, .1); chest.rotation.x = .18;
  for (const s of [-1, 1]) { rock(.95, s * .95, 7.55, .85, g, 1, .8, .6); rock(.7, s * .7, 6.3, .8, g, 1, .7, .5); }   // 가슴·복근 바위판
  const cl = new THREE.Shape(); cl.moveTo(-1, 0); cl.lineTo(1, 0); for (let i = 0; i <= 8; i++) cl.lineTo(1 - i * .25, -rnd(1.3, 2.1)); A(new THREE.ShapeGeometry(cl), clothMat, 0, 4.6, 1.05, g, 0);
  const core = A(sph(.34), lavaMat, 0, 7.2, 1.22, g, 0);
  const pads = [];   // 커다란 어깨 바위 (부서져 떨어질 수 있게 묶음)
  for (const s of [-1, 1]) { const pg = new THREE.Group(); g.add(pg); pads.push(pg); rock(1.35, s * 2.35, 8.5, 0, pg, 1.1, .9, 1); rock(.75, s * 2.9, 8.0, .4, pg); }
  rock(.6, 0, 8.85, 0, g, 1.4, .6, 1);   // 목 자리 (태양이 앉는 바위 받침)
  const head = new THREE.Group(); head.position.set(0, 9.6, .35); g.add(head);
  const sun = new THREE.Mesh(new THREE.SphereGeometry(1.35, 36, 24), sunMat); sun.position.set(0, .35, 0); head.add(sun);
  const mkGlow = (c, sc, op) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: c, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: op, fog: false })); sp.scale.setScalar(sc); sp.position.set(0, .35, .1); head.add(sp); return sp; };
  const eye = mkGlow(0xffd27a, 4.2, 1), eyeGlow = mkGlow(0xff6a10, 8.5, .7);   // 태양 코로나
  const fingers = [];
  const arms = [-1, 1].map((s) => { const sh = new THREE.Group(); sh.position.set(s * 2.4, 8.15, 0); g.add(sh);
    A(limb(2.75, .74, .6, 1.25), R, 0, 0, 0, sh); rock(.7, s * .25, -1.2, .1, sh, 1, 1.3, .9);
    const el = new THREE.Group(); el.position.set(0, -2.75, 0); sh.add(el);
    rock(.6, 0, 0, 0, el); A(limb(2.75, .66, .58, 1.2), R, 0, 0, 0, el); rock(.72, s * .2, -1.4, 0, el, 1, 1.5, 1);   // 굵은 팔뚝
    const hand = new THREE.Group(); hand.position.set(0, -2.75, 0); el.add(hand);
    A(sph(.75, 1.15, .7, 1), R, 0, -.4, .05, hand);   // 큰 주먹
    for (let i = 0; i < 4; i++) {
      const f1 = new THREE.Group(); f1.position.set((i - 1.5) * .34 + (i === 0 ? -s * .2 : 0), REAL ? -.74 : -.9, .25); f1.rotation.z = (i - 1.5) * .1; hand.add(f1);
      A(limb(.6, .19, .17, 1.08), R, 0, 0, 0, f1); if (REAL) A(sph(.25), R, 0, 0, 0, f1);   // 손가락 마디: 손등과 이어지게
      const f2 = new THREE.Group(); f2.position.set(0, -.6, 0); f1.add(f2); A(limb(.5, .17, .12, 1.05), R, 0, 0, 0, f2); if (REAL) A(sph(.21), R, 0, 0, 0, f2);
      fingers.push({ f1, f2, i, s }); }
    return { sh, el, hand }; });
  const hits = [hb(1.5, 0, .35, 0, head, 2.5), hb(.9, 0, 7.2, 1, g, 2), hb(2.4, 0, 6.6, 0, g, 1), hb(1.4, 0, 2.5, 0, g, .8)];
  g.userData = { form: 'golem', legs, head, arms, hits, pads, fingers, sun, rings: rings([2.5, 5.9, 9.3], 8), core, eye, eyeGlow }; addSpine(g); return g;
}

/* 🦶 무거운 걸음: 걷는 속도에 맞춰 다리를 움직여 발이 미끄러지지 않아요 (1보 = 다리 길이로 계산) */
function bossWalk(B, dt) {
  const g = B.g, U = g.userData, d = Math.hypot(BT.x - g.position.x, BT.z - g.position.z), hpK = bossHP() / BOSS_MAX;
  const want = !B.atk && !B.stomp && d > 130 && B.kind !== 'mech' ? 1 : 0;
  B.walkK = (B.walkK || 0) + (want - (B.walkK || 0)) * Math.min(1, dt * 1.5);
  if (B.walkK < .02) return false;
  const speed = (16 + (1 - hpK) * 18) * B.walkK, stride = 2 * 4.3 * BOSS_S * Math.sin(.32);   // 체력이 줄수록 빨라져요
  const nx = g.position.x + Math.sin(g.rotation.y) * speed * dt, nz = g.position.z + Math.cos(g.rotation.y) * speed * dt;
  if (Math.abs(nx) < 135 && Math.abs(nz) < 135) { g.position.x = nx; g.position.z = nz; }
  const prev = B.wph || 0; B.wph = prev + speed * dt / stride * Math.PI;
  U.legs.forEach((L, i) => { const ph = B.wph + i * Math.PI, sw = Math.sin(ph) * .32 * B.walkK, lift = Math.max(0, Math.cos(ph)) * B.walkK;
    L.hip.rotation.x = -.12 - sw * 1.25; L.knee.rotation.x = .3 + lift * 1.25; L.foot.rotation.x = -.15 + sw * .7 - lift * .45; });
  U.arms.forEach((a, i) => { const ph = B.wph + (i ? 0 : Math.PI); const kf = Math.min(1, dt * 6); a.sh.rotation.x += (Math.sin(ph) * .85 * B.walkK - .2 - a.sh.rotation.x) * kf; a.sh.rotation.y *= 1 - kf; a.sh.rotation.z += ((i ? -1 : 1) * (.28 + Math.abs(Math.sin(ph)) * .08) - a.sh.rotation.z) * kf; a.el.rotation.x += (-.5 - Math.max(0, Math.sin(ph - .7)) * 1.2 * B.walkK - a.el.rotation.x) * kf; });
  g.position.y = BOSS_HOME.y - Math.abs(Math.sin(B.wph)) * 6 * B.walkK + 4 * B.walkK;   // 걸음마다 몸이 오르내려요
  g.rotation.z = Math.sin(B.wph) * .05 * B.walkK;
  if (Math.floor(prev / Math.PI) !== Math.floor(B.wph / Math.PI)) {   // 발이 땅에 닿는 순간
    const L = U.legs[Math.floor(B.wph / Math.PI) % 2 ? 1 : 0], fp = L.foot.getWorldPosition(new THREE.Vector3()); fp.y = Math.max(heightAt(fp.x, fp.z), WATER);
    shake = Math.max(shake, .55); sfx.boom(.7); shockRing(fp, 40, 0xffa060); for (let k = 0; k < 6; k++) puff(_t1.copy(fp).add(_v.set(rnd(-18, 18), 2, rnd(-18, 18))), rnd(10, 18), 0x8a8070, 2.2);
    for (const b of [...buildings]) if (Math.hypot(b.position.x - fp.x, b.position.z - fp.z) < 18 + Math.max(b.userData.w, b.userData.d) / 2) shatter(b, fp.clone(), 30);
    if (P.pos.distanceTo(fp) < 22) hurtPlayer(18, _v.copy(P.pos).sub(fp), 1); }
  return true;
}

/* 🦘 거신 도약: 무릎·엉덩이를 깊게 접어 웅크렸다가 팔을 휘둘러 뛰어올라 내 쪽으로 떨어져요 — 빨간 원 밖으로 피하세요 */
function bossLeap(B) {
  const g = B.g, U = g.userData, from = g.position.clone(), to = BT.clone().setY(BOSS_HOME.y); to.x = clamp(to.x, -130, 130); to.z = clamp(to.z, -130, 130);
  const mark = makeCircle(_t1.set(to.x, Math.max(heightAt(to.x, to.z), WATER) + .6, to.z), new THREE.Vector3(0, 1, 0), 70, 0xff3020, 2);
  say('⚠️ 거신이 뛰어오른다 — 빨간 원 밖으로!', '#ff7070'); B.slamming = true; let t = 0, landed = false;
  const pose = (hip, knee, foot, sh, el, k) => { U.legs.forEach((L) => { L.hip.rotation.x += (hip - L.hip.rotation.x) * k; L.knee.rotation.x += (knee - L.knee.rotation.x) * k; L.foot.rotation.x += (foot - L.foot.rotation.x) * k; });
    U.arms.forEach((a) => { a.sh.rotation.x += (sh - a.sh.rotation.x) * k; a.el.rotation.x += (el - a.el.rotation.x) * k; }); };
  return { end() { B.slamming = false; killMesh(mark); }, update(dt) {
    t += dt; mark.material.opacity = .5 + .4 * Math.sin(t * 18); mark.rotateZ(dt * 2); const k = Math.min(1, dt * 7);
    if (t < 1.0) { pose(-.9, 1.7, -.8, .9, -1.2, k); g.position.y = BOSS_HOME.y - 38 * sstep(0, 1, t); shake = Math.max(shake, .25); }   // 웅크리기
    else if (t < 2.5) { const a = (t - 1) / 1.5; g.position.x = from.x + (to.x - from.x) * a; g.position.z = from.z + (to.z - from.z) * a; g.position.y = BOSS_HOME.y + Math.sin(a * Math.PI) * 170 - (1 - a) * 0;   // 공중
      if (a < .5) pose(.2, .3, .3, -2.6, -.3, k); else pose(-.6, 1.4, -.5, -.6, -1, k); if (Math.random() < .5) spark(U.legs[0].foot.getWorldPosition(_t2), _v.set(rnd(-6, 6), -10, rnd(-6, 6)), 0xff9a40, 1, 0); }
    else { if (!landed) { landed = true; g.position.set(to.x, BOSS_HOME.y - 30, to.z); const at = _t1.set(to.x, Math.max(heightAt(to.x, to.z), WATER), to.z).clone();
        impact(5); shake = 2.4; slowmo = .3; sfx.boom(2.2); shockRing(at, 260, 0xffa040); comicBurst(at, '#ffb060'); burst(at, 260, 50, 0xffa030, 1.4);
        if (Math.abs(at.x) < 148 && Math.abs(at.z) < 148) crater(at, 38, 9); for (let i = 0; i < 14; i++) { const ang = i / 14 * 6.283; puff(_t2.set(at.x + Math.cos(ang) * 50, at.y + 3, at.z + Math.sin(ang) * 50), rnd(20, 34), 0x8a8070, 3); }
        for (const b of [...buildings]) if (Math.hypot(b.position.x - at.x, b.position.z - at.z) < 75) shatter(b, at.clone(), 40);
        if (Math.hypot(P.pos.x - at.x, P.pos.z - at.z) < 70 && P.pos.y - at.y < 40) hurtPlayer(40, _v.copy(P.pos).sub(at), 2.2); killMesh(mark); }
      g.position.y += (BOSS_HOME.y - g.position.y) * Math.min(1, dt * 2); pose(-.12, .3, -.12, -.15, -.35, Math.min(1, dt * 3));   // 일어서기
      if (t > 3.6) { B.slamming = false; return false; } }
    return true; } };
}
/* 🌞 태양 던지기: 손 위에 작은 태양을 만들어 던져요 — 폭발 빔으로 터뜨리거나 베기로 반 갈라 막을 수 있어요 */
const hostileOrbs = [];
function bossSunThrow(B) {
  const U = B.g.userData, arm = U.arms[1], orb = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), sunMat), glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xff8a20, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
  orb.add(glow); glow.scale.setScalar(3.2); orb.scale.setScalar(.01); scene.add(orb);
  say('🌞 태양을 던진다 — 쏘아 터뜨리거나 베어서 갈라요!', '#ffb060'); B.slamming = true; let t = 0; const O = { m: orb, r: 9, v: new THREE.Vector3(), live: false, dead: false };
  return { end() { B.slamming = false; if (!O.live) { scene.remove(orb); } }, update(dt) {
    t += dt; const hp = arm.hand.getWorldPosition(_t2);
    if (t < 1.3) { arm.sh.rotation.x += (-2.7 - arm.sh.rotation.x) * Math.min(1, dt * 4); arm.el.rotation.x += (-.6 - arm.el.rotation.x) * Math.min(1, dt * 4); orb.position.copy(hp).add(_v.set(0, 12, 0)); orb.scale.setScalar(9 * sstep(0, 1.2, t)); if (Math.random() < .5) spark(orb.position, _v.set(rnd(-8, 8), rnd(4, 12), rnd(-8, 8)), 0xffb030, .7, 0); return true; }
    if (!O.live) { O.live = true; hostileOrbs.push(O); const aim = BT.clone().addScaledVector(BTv, .8); O.v.copy(aim).sub(orb.position).normalize().multiplyScalar(85); sfx.whoosh(); B.slamming = false; }
    arm.sh.rotation.x += (.4 - arm.sh.rotation.x) * Math.min(1, dt * 6);
    return t < 2.2; } };
}
function updateOrbs(dt) {
  for (let i = hostileOrbs.length - 1; i >= 0; i--) { const O = hostileOrbs[i], m = O.m; if (O.dead) { hostileOrbs.splice(i, 1); continue; }
    O.v.y -= 9 * dt; m.position.addScaledVector(O.v, dt); m.rotation.y += dt * 2; if (Math.random() < .7) spark(m.position, _v.copy(O.v).multiplyScalar(-.2), 0xff9a30, .8, 0);
    const gy = Math.max(heightAt(m.position.x, m.position.z), WATER);
    if (m.position.distanceTo(P.pos) < O.r + 1 || m.position.y < gy + 2 || m.position.length() > 400) {   // 땅이나 나한테 닿으면 폭발
      const at = m.position.clone(); scene.remove(m); O.dead = true; hostileOrbs.splice(i, 1);
      impact(3); shake = Math.max(shake, 1.4); sfx.boom(1.6); comicBurst(at, '#ffb060'); shockRing(at, 60, 0xffa040); burst(at, 160, 30, 0xffa030, 1.1);
      if (Math.abs(at.x) < 148 && Math.abs(at.z) < 148) { crater(at.clone().setY(gy), 16, 5); scorch(at.clone().setY(gy), 22); }
      if (P.pos.distanceTo(at) < 26) hurtPlayer(32, _v.copy(P.pos).sub(at), 1.6); } }
}
function orbHit(pos, r, cut) {   // 내 마법이 태양에 닿으면: 베기면 반으로 갈라지고, 아니면 공중에서 터져요
  for (const O of hostileOrbs) { if (O.dead || O.m.position.distanceTo(pos) > r + O.r) continue; O.dead = true; const at = O.m.position.clone(); scene.remove(O.m);
    if (cut) { say('✂️ 태양을 반으로 갈랐다!', '#ffe08a'); for (const s of [-1, 1]) { const half = new THREE.Mesh(new THREE.SphereGeometry(9, 20, 12, 0, Math.PI), sunMat); half.position.copy(at); half.rotation.y = s > 0 ? 0 : Math.PI; scene.add(half); const v = new THREE.Vector3(s * 30, 10, 0); let t = 0;
        spells.push({ update(dt) { t += dt; v.y -= 20 * dt; half.position.addScaledVector(v, dt); half.scale.setScalar(Math.max(.01, 1 - t / 1.2)); if (Math.random() < .6) spark(half.position, _v.set(rnd(-5, 5), rnd(0, 8), rnd(-5, 5)), 0xffb030, .6, 0); if (t > 1.2) { scene.remove(half); half.geometry.dispose(); return false; } return true; } }); } }
    else say('💥 태양을 공중에서 터뜨렸다!', '#ffe08a');
    burst(at, 120, 26, 0xffd060, 1); shockRing(at, 40, 0xffe0a0); impact(2); sfx.boom(1.1); return true; }
  return false;
}
function orbLine(o, d, len) { for (const O of hostileOrbs) { if (O.dead) continue; const rel = _t1.copy(O.m.position).sub(o), al = rel.dot(d); if (al < 0 || al > len) continue; if (rel.addScaledVector(d, -al).length() < O.r + 2) orbHit(O.m.position.clone(), 1, false); } }

/* 🌟 초신성 (체력 25%): 태양 머리가 부풀며 푸른 별 → 붉은 별 → 블랙홀, 그리고 대폭발 — 건물 뒤에 숨거나 결계로 버텨요 */
function bossNova(B) {
  B.nova = true; endAtk(); say('🌟 초신성! 건물 뒤에 숨거나 결계를 쳐요!', '#ffd080'); sfx.domain(); let t = 0; const U = B.g.userData, ov = $('nova');
  B.atk = { end() { U.head.scale.setScalar(1); sunMat.uniforms.uCol.value = 0; ov.style.opacity = 0; }, update(dt) {
    t += dt; const k = Math.min(1, t / 4.2); U.head.scale.setScalar(1 + k * 2.2); sunMat.uniforms.uCol.value = k * 3; ov.style.opacity = (k * .45).toFixed(2);
    ov.style.background = k < .33 ? 'radial-gradient(circle,#9fd0ff55,#2a60ff88)' : k < .66 ? 'radial-gradient(circle,#ff906055,#c0200088)' : 'radial-gradient(circle,#000a,#ff600044)';
    shake = Math.max(shake, .3 + k * .6); if (Math.random() < .3) crackle(U.head.getWorldPosition(new THREE.Vector3()), 40 + k * 60, 6, 0xffc080);
    if (t > 4.2) { const hp = U.head.getWorldPosition(new THREE.Vector3()); impact(5); shake = 2.6; slowmo = .4; sfx.boom(2.2); fovPunch = 14;
      shockRing(_t1.copy(hp).setY(2), 420, 0xffe0a0); burst(hp, 300, 60, 0xffd080, 1.6); comicBurst(hp, '#fff0c0');
      const hide = !losClear(hp, _t2.copy(P.pos).add(_v.set(0, 1, 0))) || P.pos.y < WATER - 1.5 || inPit(P.pos);   /* 건물 뒤·물속·구멍 속이면 버텨요 */
      if (barrier > 0) say('🛡️ 결계로 초신성을 버텼다!', '#9ff0ff'); else if (hide) say(P.pos.y < WATER - 1.5 ? '🌊 물속에 숨어 피했다!' : '🏢 숨어서 피했다!', '#9ff0ff'); else hurtPlayer(48, _v.copy(P.pos).sub(hp), 2);
      buildings.slice().sort((a, b) => a.position.distanceTo(hp) - b.position.distanceTo(hp)).slice(0, 6).forEach((b) => shatter(b, hp.clone(), 26));
      return false; }
    return true; } };
}

function makeSerpent() {
  const g = new THREE.Group(), { A, sph, spike, eyeOf, hb, rings } = bossKit(g);
  A(sph(2.2, 1.2, .8, 1), giantMat, 0, 1.4, 0); A(sph(1.6, 1.1, .7, .9), plateMat, 0, 2.3, -.4);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) A(spike(.2, 1.4), plateMat, s * (1.2 + i * .3), 2.6 + i * .1, -.3, g, 0).rotation.z = -s * (.4 + i * .2);
  for (let i = 0; i < 5; i++) A(new THREE.TorusGeometry(1.45 - i * .14, .1, 6, 16, Math.PI), boneMatB, 0, 2.7 - i * .4, .7, g, 1.15).rotation.z = Math.PI;   // 갈비뼈
  const core = A(sph(.32), lavaMat, 0, 2, 1.05, g, 0);
  const neckPts = []; for (let i = 0; i < 12; i++) { const k = i / 11, y = 3 + k * 5.6, z = Math.sin(k * 2.6) * .8; A(sph(.44 - k * .16, 1, .7, 1), boneMatB, 0, y, z); A(spike(.08, .55), boneMatB, 0, y + .1, z - .48, g, 0).rotation.x = -1.2; neckPts.push(y); }
  const head = new THREE.Group(); head.position.set(0, 9.4, .5); g.add(head);
  A(sph(.85, 1, 1.05, 1.1), boneMatB, 0, 0, 0, head); A(new THREE.BoxGeometry(1.1, .45, .85), boneMatB, 0, -.55, .4, head);
  for (const s of [-1, 1]) { A(sph(.22), voidMat, s * .36, -.1, .85, head, 0);
    let px = s * .55, py = .55, a = -s * .5; for (let k = 0; k < 4; k++) { const L = .7 - k * .12; const h = A(spike(.22 - k * .045, L), plateMat, px, py, -.1, head, 0); h.rotation.z = a; px += -Math.sin(a) * L * .8; py += Math.cos(a) * L * .8; a += -s * .45; } }   // 굽은 뿔
  for (let i = 0; i < 9; i++) A(new THREE.BoxGeometry(.1, .22, .1), toothMat, (i - 4) * .12, -.82, .82, head, 0);
  const { eye, glow: eyeGlow } = eyeOf(head, 0, .3, .95, 1.6);
  const tents = []; const segG = new THREE.CylinderGeometry(.32, .38, .62, 8), spG = spike(.09, .45);
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + .3, base = new THREE.Vector3(Math.cos(a) * 1.8, .7, Math.sin(a) * 1.4), segs = [];
    for (let j = 0; j < 16; j++) { const m = A(segG, plateMat, 0, 0, 0, g, 1.08); m.scale.setScalar(1 - j * .045); const sp = new THREE.Mesh(spG, boneMatB); sp.position.set(.32, 0, 0); sp.rotation.z = -1.4; m.add(sp);
      if (j % 2) { const su = new THREE.Mesh(new THREE.SphereGeometry(.12, 6, 4), lavaMat); su.position.set(-.3, 0, 0); m.add(su); } segs.push(m); }
    tents.push({ a, base, segs, ph: rnd(0, 6), strike: 0, tp: new THREE.Vector3() }); }
  const hits = [hb(1.2, 0, 0, .3, head, 2.5), hb(.8, 0, 2, 1, g, 2), hb(2.6, 0, 1.6, 0, g, 1)];
  g.userData = { form: 'serpent', head, hits, rings: rings([1, 4.2], 9), core, eye, eyeGlow, tents }; return g;
}
const _tp = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
function animTentacles(U, t) {   // 뼈 촉수: 평소엔 꿈틀, 공격 땐 목표까지 휘둘러 내려침
  for (const T of U.tents) { const out = _tp[2].set(Math.cos(T.a), 0, Math.sin(T.a)), n = T.segs.length;
    for (let j = 0; j < n; j++) { const k = j / (n - 1);
      const idle = _tp[0].copy(T.base).addScaledVector(out, k * 6.5).add(_v.set(0, Math.sin(k * Math.PI) * 3.2 + k * 2.5 + Math.sin(t * 1.6 + T.ph + k * 5) * 1.1, 0)).addScaledVector(_v2.set(-out.z, 0, out.x), Math.sin(t * 1.2 + T.ph + k * 4) * 1.3 * k);
      if (T.strike > 0) { const mid = _tp[1].copy(T.base).lerp(T.tp, .5); mid.y += 7 * (1 - T.strike * .5); const u = 1 - k; idle.lerp(_v.copy(T.base).multiplyScalar(u * u).addScaledVector(mid, 2 * u * k).addScaledVector(T.tp, k * k), T.strike); }
      T.segs[j].position.copy(idle); }
    for (let j = 0; j < n; j++) { const a = T.segs[j].position, b = T.segs[Math.min(j + 1, n - 1)].position, p = T.segs[Math.max(j - 1, 0)].position; T.segs[j].quaternion.setFromUnitVectors(_v.set(0, 1, 0), _v2.copy(j < n - 1 ? b : a).sub(j < n - 1 ? a : p).normalize()); }
  }
}
const bossHits = () => (FIN.on && FIN.phase === 'fight' && FIN.proxy ? [FIN.proxy] : boss && boss.phase === 'fight' ? (boss.fx && boss.fx.clones.length ? boss.g.userData.hits.concat(...boss.fx.clones.map((c) => c.g.userData.hits)) : boss.g.userData.hits) : []);
function resetGiant(g) { (g.userData.rings || []).forEach((m, i) => { m.visible = true; m.scale.setScalar(8 + i * 1.6); setDarkOp(m, 1); }); g.scale.setScalar(BOSS_S); g.rotation.set(0, 0, 0); (g.userData.arms || []).forEach((a) => { a.sh.quaternion.identity(); a.sh.scale.set(1, 1, 1); }); g.userData.eye.material.opacity = 1; }
function summonBoss(id = Date.now(), kind = 'golem') {   // 맵 맨 꼭대기 하늘을 부수고 내려와요
  if (boss || (NET.guest && !applying)) return; if (kind === 'fox') return summonFox(id); if (kind === 'antking') return summonAntKing(id);
  if (GIANT && GIANT.userData.broken) GIANT = null; if (SERPENT && SERPENT.userData.broken) SERPENT = null;   // 지난 싸움에서 부서진 몸은 새로 만들어요
  let g; if (kind === 'mech') { MECH = makeMech(); g = MECH; } else { if (!GIANT) GIANT = makeGiant(); g = GIANT; } resetGiant(g); g.position.set(0, 560, -100); scene.add(g); BOSS_MAX = (kind === 'mech' ? 850 : 1000) + 550 * Math.min(2, others.length);
  const tear = makeTear(SKY_TEAR, 280, 280, SKY_TEAR.clone().add(_v.set(0, -1, 0)), 0xff2a2a); tear.scale.x = .01;
  boss = { id, g, tear, t: 0, phase: 'enter', dmg: 0, atkT: 3, atk: null, flash: 0, shards: [], kind, form2: kind === 'mech' };
  impact(1); shake = .8; sfx.domain(); sfx.crumble(); say('👹 하늘이 종이처럼 찢어진다…', '#ff5050');
  $('bossbar').style.display = 'block'; bossHud(); pres({ boss: { id, dmg: 0 } });
}
function skyShards(B) {   // 깨진 하늘 조각이 쏟아져요
  for (let i = 0; i < 26; i++) { const s = new THREE.Shape(), r = rnd(12, 30); s.moveTo(0, r); s.lineTo(rnd(-r, -r * .3), -r * rnd(.4, 1)); s.lineTo(rnd(r * .3, r), -r * rnd(.4, 1));
    const m = new THREE.Mesh(REAL ? new THREE.ExtrudeGeometry(s, { depth: .5, bevelEnabled: true, bevelSize: .5, bevelThickness: .3, bevelSegments: 1 }) : new THREE.ShapeGeometry(s), REAL ? new THREE.MeshStandardMaterial({ color: 0x9fc4e6, roughness: .04, metalness: .85, envMapIntensity: 1.5, side: THREE.DoubleSide, transparent: true, opacity: .8 }) : new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(.1, .15, rnd(.82, .95)), side: THREE.DoubleSide, fog: false, transparent: true }));   // 찢어진 종이 조각
    const a = rnd(0, 6.283), d = rnd(0, 140); m.position.set(SKY_TEAR.x + Math.cos(a) * d, SKY_TEAR.y + rnd(-10, 10), SKY_TEAR.z + Math.sin(a) * d); m.rotation.set(rnd(0, 6), rnd(0, 6), 0); scene.add(m);
    B.shards.push({ m, v: new THREE.Vector3(Math.cos(a) * rnd(3, 10), rnd(-2, 2), Math.sin(a) * rnd(3, 10)), w: new THREE.Vector3(rnd(-2, 2), rnd(-2, 2), rnd(-2, 2)) }); }
}
function bossHP() { if (!boss) return 0; let d = boss.dmg; for (const pr of others) { const b = pr.presence && pr.presence.boss; if (b && b.id === boss.id) d += clamp(+b.dmg || 0, 0, BOSS_MAX); } return Math.max(0, BOSS_MAX - d); }
function bossHud() { if (!boss) return; $('bossfill').style.width = (bossHP() / BOSS_MAX * 100).toFixed(1) + '%'; $('bossname').textContent = boss.kind === 'antking' ? '👑 거대 개미왕' : boss.kind === 'fox' ? '🦊 거울 숲의 구미호' : boss.kind === 'mech' ? '🤖 기계왕' : '☀️ 태양 거신'; }
/* 마왕 타격감: 맞은 자리가 파이고(구멍) 베이고(칼자국), 바위 조각이 떨어지고, 몸이 번쩍·흔들리고, 피해 숫자·진동 */
const woundGeoH = new THREE.DodecahedronGeometry(1, 0), woundMat = new THREE.MeshBasicMaterial({ color: 0x060203, fog: false }), woundLava = new THREE.MeshBasicMaterial({ color: 0xff4a10, fog: false }), _tw = new THREE.Vector3();
const dmgEls = []; for (let i = 0; i < 10; i++) { const d = document.createElement('div'); d.className = 'dmg'; document.body.appendChild(d); dmgEls.push({ el: d, t: 9, p: new THREE.Vector3() }); } let dmgHead = 0;
function dmgPop(n, pos, col = '#ffd36a') { const D = dmgEls[dmgHead]; dmgHead = (dmgHead + 1) % dmgEls.length; D.t = 0; D.p.copy(pos); D.el.textContent = Math.round(n); D.el.style.color = col; D.el.style.fontSize = (15 + Math.min(28, n * .3)) + 'px'; }
function updateDmg(dt) { for (const D of dmgEls) { if (D.t > .9) { if (D.el.style.opacity !== '0') D.el.style.opacity = 0; continue; } D.t += dt; const v = _tw.copy(D.p).project(camera);
  D.el.style.opacity = v.z < 1 ? (1 - D.t / .9).toFixed(2) : 0; D.el.style.transform = `translate(${((v.x * .5 + .5) * innerWidth).toFixed(0)}px,${((-v.y * .5 + .5) * innerHeight - D.t * 70).toFixed(0)}px) translate(-50%,-50%) scale(${(1 + Math.max(0, .15 - D.t) * 5).toFixed(2)})`; } }
function bossWound(pos, kind, n) {
  const U = boss.g.userData; let best = null, bd = 1e9;
  for (const hb of U.hits) { const d = hb.getWorldPosition(_tw).distanceTo(pos); if (d < bd) { bd = d; best = hb; } }
  if (!best) return; U.broken = true; const par = best.parent, lp = par.worldToLocal(pos.clone()), grp = new THREE.Group(), sz = clamp(n / 60, .12, .55);
  grp.position.copy(lp); par.add(grp);
  if (kind === 'cut') { const a = new THREE.Mesh(bGeo, woundMat), l = new THREE.Mesh(bGeo, woundLava); a.scale.set(sz * 2.8, sz * .2, sz * .3); l.scale.set(sz * 2.5, sz * .07, sz * .32); grp.add(a, l); grp.rotation.set(rnd(-.4, .4), rnd(0, 6), rnd(-1, 1)); }
  else { const a = new THREE.Mesh(woundGeoH, woundMat), l = new THREE.Mesh(woundGeoH, woundLava); a.scale.set(sz, sz, sz * .45); l.scale.setScalar(sz * .42); grp.add(a, l); grp.quaternion.setFromUnitVectors(_tw.set(0, 0, 1), lp.clone().normalize()); }
  boss.wounds = boss.wounds || []; boss.wounds.push(grp); if (boss.wounds.length > 45) { const o = boss.wounds.shift(); o.parent && o.parent.remove(o); }
  for (let i = 0; i < Math.min(6, 1 + n / 10); i++) addChunk(pos, _tw.set(rnd(-8, 8), rnd(0, 8), rnd(-8, 8)), rnd(1.2, 3.5) * (n > 30 ? 1.4 : 1), DARK_COL);   // 몸에서 떨어지는 바위 조각
}
function breakOff(obj, msg, quiet) {   // 부위가 떨어져 나가 땅에 처박혀요
  if (!obj || !obj.parent) return; scene.attach(obj); const v = new THREE.Vector3(rnd(-10, 10), rnd(5, 15), rnd(5, 20)), w = new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)); let t = 0;
  if (!quiet) { impact(3); shake = Math.max(shake, 1.4); sfx.boom(1.5); comicBurst(obj.getWorldPosition(new THREE.Vector3()), '#ff6030'); }
  if (msg) say(msg, '#ffb090');
  spells.push({ update(dt) { t += dt; v.y -= 30 * dt; obj.position.addScaledVector(v, dt); obj.rotation.x += w.x * dt; obj.rotation.z += w.z * dt;
    if (obj.position.y < Math.max(heightAt(obj.position.x, obj.position.z), WATER) || t > 8) { const p = obj.position.clone(); scene.remove(obj);
      if (Math.abs(p.x) < 148 && Math.abs(p.z) < 148) crater(p, quiet ? 7 : 18, quiet ? 2.5 : 5); else burst(p, 60, 25, 0xdff4ff, 1);
      if (!quiet) { shockRing(p.setY(Math.max(p.y, 0)), 60, 0xff6030); shake = Math.max(shake, 1.2); sfx.boom(1.4); } return false; }
    return true; } });
}
function bossBreaks(r) {
  const B = boss, U = B.g.userData; B.br = B.br || {};
  if (U.pads) { if (r < .88 && !B.br.a) { B.br.a = 1; breakOff(U.pads[1], '💥 어깨 갑옷이 부서졌다!'); }
    if (r < .74 && !B.br.b) { B.br.b = 1; breakOff(U.pads[0], '💥 반대쪽 갑옷도 깨졌다!'); }
    if (r < .6 && !B.br.c) { B.br.c = 1; const a = U.arms[0], old = a.el, op = old.position.clone(), hp = a.hand.position.clone(); U.broken = true;
      U.hits = U.hits.filter((h) => { let o = h; while (o) { if (o === old) return false; o = o.parent; } return true; });
      breakOff(old, '🦾 마왕의 팔이 잘려 나갔다!'); a.el = new THREE.Group(); a.el.position.copy(op); a.sh.add(a.el); a.hand = new THREE.Group(); a.hand.position.copy(hp); a.el.add(a.hand);
      const st = new THREE.Mesh(woundGeoH, woundLava); st.scale.setScalar(.8); a.el.add(st); } }
  if (U.tents) for (const [th, idx] of [[.4, 0], [.28, 3], [.16, 5]]) if (r < th && !B.br['t' + idx]) { B.br['t' + idx] = 1; const cut = U.tents[idx].segs.splice(7); U.broken = true; cut.forEach((m, j) => setTimeout(() => breakOff(m, j === 0 ? '🐙 촉수가 잘려 나갔다!' : null, j > 0), j * 40)); }
}
function bossHit(n, pos, kind = 'hole') {
  if (FIN.on && FIN.phase === 'fight' && !boss) { finHit(n, pos, kind); return; }
  if (!boss || boss.phase !== 'fight') return;
  if (REMOTE) { boss.flash = Math.min(.3, .1 + n * .003); burst(pos, 20 + n * .3, 12, 0xff6a30, .5); bossWound(pos, kind, n); if (kind === 'cut') ACT.wound(boss.g, pos, 5 + n * .08); return; }   // 친구가 때린 자리도 똑같이 보여요 (체력은 따로 합산)
  { const c = foxCloneAt(pos); if (c) { foxClone(boss, c, false); return; } }   // 🪞 분신을 맞히면 유리처럼 깨져요
  n *= fallK();   // ☄️ 낙하 가속
  if (P.pos.y < WATER - 1.5) n *= .5;   // 🌊 물속에서 쏘면 물이 힘을 먹어 절반만
  { const S = boss.sense; if (S && !S.vis && !decoy) { BTlast.copy(P.pos); S.lost = 0; S.spt = null; if (time - (boss.revealT ?? -9) > 2) { boss.revealT = time; say(P.pos.y < WATER - 1.5 ? '👁️ 물속에서 쏴서 들켰다 — 위치를 찾아온다!' : '👁️ 공격해서 위치가 들켰다 — 찾아온다!', '#ffb4b4'); } } }
  { const yw = boss.g.rotation.y, tp = _tw.copy(P.pos).sub(boss.g.position).setY(0).normalize(); if (tp.x * Math.sin(yw) + tp.z * Math.cos(yw) < -.35) { n *= 1.5; if (time - (boss.backT || 0) > 2) { boss.backT = time; say('🎯 등 뒤 공격 ×1.5', '#ffe08a'); } } }
  for (let i = 0; i < Math.min(isTouch ? 4 : 7, 1 + n / 10); i++) { _tw.copy(pos).add(_v2.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(4 + n * .08)); puff(_tw, rnd(6, 12) + n * .12, i % 2 ? 0x3a3236 : 0xff6a20, rnd(1.2, 2.4), i % 2 === 0); }   // 폭발 연기·먼지
  if (n >= 25) { shockRing(pos, 18 + n * .3, 0xffa050); crackle(pos, 10 + n * .2, 4, 0xffc080); }
  boss.dmg += n; boss.flash = Math.min(.4, .12 + n * .004); boss.jolt = Math.min(.12, (boss.jolt || 0) + n * .0016);
  burst(pos, 26 + n * .6, 14 + n * .2, 0xff6a30, .6); dmgPop(n, pos, kind === 'cut' ? '#dff4ff' : '#ffd36a'); bossWound(pos, kind, n); if (kind === 'cut') ACT.wound(boss.g, pos, 5 + n * .08);
  if (n >= 20) { hitstop = Math.max(hitstop, .05); shake = Math.max(shake, .5); }
  try { if (CFG.vib && navigator.vibrate) navigator.vibrate(n >= 40 ? [30, 20, 50] : n >= 15 ? 35 : 15); } catch (e) {}
  bossHud(); pres({ boss: { id: boss.id, dmg: Math.round(boss.dmg) } });
  bossMile(); }
function bossMile() { const hp = bossHP(); if (hp <= 0) bossDie(); else { if (!boss.rage && hp <= BOSS_MAX / 2) { boss.rage = true; say(boss.kind === 'fox' ? '🦊 아홉 꼬리가 모두 빛난다 — 더 빨라진다!' : boss.kind === 'mech' ? '🤖 과열 — 더 빨라진다!' : '☀️ 태양이 더 뜨겁게 타오른다 — 더 빨라져요!', '#ffb060'); }   /* 변신 대신 분노 */
    if (boss.kind === 'golem' && !boss.nova && hp <= BOSS_MAX * .25) bossNova(boss); bossBreaks(hp / BOSS_MAX); }
}
function bossBlast(at, R, power) {
  let best = 0, bp = null;
  for (const h of bossHits()) { const wp = h.getWorldPosition(_t2), r = h.userData.r * BOSS_S; if (at.distanceTo(wp) < R + r && h.userData.mult > best) { best = h.userData.mult; bp = wp.clone(); } }
  if (best) bossHit(power * R * .05 * best, bp);
}
function endAtk() { if (boss && boss.atk && boss.atk.end) boss.atk.end(); if (boss) boss.atk = null; }
function bossTransform() { endAtk(); boss.phase = 'transform'; boss.t = 0; boss.form2 = true; impact(5); slowmo = .5; shake = 2.4; sfx.boom(2); screenShatter(); say('💀 마왕의 껍질이 깨진다 — 2형태!', '#ff9070'); bossHud(); }
function bossDie() { if (!boss || boss.phase === 'die' || (NET.guest && !applying)) return; endAtk(); boss.phase = 'die'; boss.t = 0; impact(5); slowmo = .7; hitstop = .15; shake = 2.5; sfx.boom(2); screenShatter(); say(boss.kind === 'fox' ? '🦊 구미호 토벌!' : boss.kind === 'mech' ? '🤖 기계왕 파괴!' : boss.kind === 'antking' ? '👑 개미왕 토벌!' : '👹 태양 거신 토벌!', '#ffe08a');
  stageBossDown(boss.kind); if (boss.kind === 'fox' && LS.get('pots_mirror') !== '1') { LS.set('pots_mirror', '1'); markLocks(); setTimeout(() => say('🪞 새 스킬 「거울복사」 — 맞는 순간 쓰면 공격을 그대로 돌려줘요', '#bfe8ff'), 1800); } }
function removeBoss(next = false) { if (!boss) return; if (boss.kind === 'antking') armyClear(); if (boss.fx) foxCleanup(boss); if (boss.ak) akUnmark(boss); hostileOrbs.forEach((O) => scene.remove(O.m)); hostileOrbs.length = 0; $('nova').style.opacity = 0; sunMat.uniforms.uCol.value = 0; if (next && story) { story.bossDown = true; next = false; } if (MECH) scene.remove(MECH); if (next && (!STAGE.on || STAGE.phase === 'legion')) setTimeout(() => { if (!boss) { spawnRivals(5); say('👀 새 마법사들이 도시에 숨어들었어요', '#ffb070'); } }, 4000); endAtk(); scene.remove(boss.g); if (GIANT) scene.remove(GIANT); killTear(boss.tear); boss.shards.forEach((s) => scene.remove(s.m)); boss = null; $('bossbar').style.display = 'none'; }
function updateBoss(dt) {
  if (!boss) return; const B = boss, g = B.g, U = g.userData; B.t += dt;
  if (B.fx) { updateFox(B, dt); return; }
  if (B.ak) { updateAntKing(B, dt); return; }
  U.rings.forEach((m, i) => m.rotateZ(dt * (i % 2 ? -.35 : .45)));
  if (U.tents) animTentacles(U, B.t);
  for (let i = B.shards.length - 1; i >= 0; i--) { const s = B.shards[i]; s.v.y = Math.max(s.v.y - 12 * dt, -16); s.v.x += Math.sin(time * 2 + i) * 6 * dt; s.m.position.addScaledVector(s.v, dt);   // 종이처럼 팔랑팔랑 s.m.rotation.x += s.w.x * dt; s.m.rotation.y += s.w.y * dt;
    s.m.material.opacity = Math.max(0, Math.min(1, s.m.position.y / 60)); if (s.m.position.y < 0) { scene.remove(s.m); s.m.geometry.dispose(); s.m.material.dispose(); B.shards.splice(i, 1); } }
  const ep = U.head.getWorldPosition(_t2);
  if (Math.random() < .7) spark(_t1.copy(ep).add(_v.set(rnd(-14, 14), rnd(0, 16), rnd(-8, 8))), _v2.set(rnd(-4, 4), rnd(14, 26), rnd(-4, 4)), Math.random() < .5 ? 0xff5a10 : 0xffb030, 1.3, -3);   // 머리 위 불길
  B.flash = Math.max(0, B.flash - dt); U.eyeGlow.material.opacity = .8 + B.flash * 3; U.core.scale.setScalar(1 + Math.sin(B.t * 4) * .15 + B.flash * 2);
  if (B.phase === 'enter') {
    B.tear.scale.x = Math.max(.01, sstep(0, .7, B.t)); B.tear.userData.glow.material.opacity = .6 + .4 * Math.sin(B.t * 20);
    if (!B.sh && B.t > .15) { B.sh = 1; skyShards(B); }
    const R = U.arms[1], L = U.arms[0], t = B.t, ss = sstep;
    darkTarget = Math.max(darkTarget, .7); shake = Math.max(shake, .25);
    if (t < 1.8 && Math.random() < .35) { const a = rnd(0, 6.283), r = rnd(20, 120), p0 = _t1.copy(SKY_TEAR).add(_v.set(Math.cos(a) * r * .3, -5, Math.sin(a) * r * .3)); fadeMeshes(boltMeshes(p0.clone(), p0.clone().add(_v.set(Math.cos(a) * r, rnd(-40, 10), Math.sin(a) * r)), 0xff2a2a, 1.6, 10), .25); if (Math.random() < .3) sfx.crumble(); }   // 갈라지는 하늘에 붉은 번개
    const armIn = (A, t0, side) => { const k = ss(t0, t0 + 1.4, t), grip = ss(3.9, 4.9, t), out = ss(5.0, 6.4, t);
      A.sh.scale.y = 1 + (2.25 * k) * (1 - grip * .35) * (1 - out);
      A.sh.rotation.set(-.3 * k * (1 - out) + Math.sin(t * 3 + side) * .06 * k, 0, side * (.18 + .3 * grip) * (1 - out));
      A.el.rotation.x = -(1.1 * (1 - k) + .25) * (1 - out) + Math.sin(t * 4 + side) * .12 * k * (1 - out);   // 팔꿈치를 굽혔다 펴며 더듬듯이
      if (k > .98 && !A.inDone) { A.inDone = 1; const hp = A.hand.getWorldPosition(new THREE.Vector3()); impact(2); shake = 1.2; sfx.boom(1.4); crackle(hp, 60, 7, 0xff5040); burst(hp, 120, 40, 0xff4020, 1.2); say(side > 0 ? '🖐 한 손이 하늘을 찢고 나온다…' : '🖐 또 한 손…!', '#ff6060'); } };
    armIn(R, 1.0, -1); armIn(L, 2.4, 1);
    g.position.x = 0; g.position.z = -100;
    if (t < 3.9) g.position.y = 600; else if (t < 5.0) g.position.y = 600 - ss(3.9, 5.0, t) * 190;   // 손으로 틈을 잡고 몸을 끌어내려요
    else { const k = Math.min(1, (t - 5.0) / 1.4); g.position.y = 410 + (BOSS_HOME.y - 410) * k * k; }
    if (t > 6.4) { B.phase = 'fight'; R.sh.scale.y = L.sh.scale.y = 1; R.sh.rotation.set(0, 0, 0); L.sh.rotation.set(0, 0, 0); impact(4); shake = 2.2; slowmo = .4; sfx.boom(2); shockRing(_t1.set(0, 4, -100), 300, 0xff3030);
      crater(_t1.set(0, 0, -80), 26, 6); burst(_t1.set(0, 10, -90), 300, 50, 0xff6030, 1.5); boss.t0 = time; say(boss.kind === 'mech' ? '⚔️ 약점: 청록 눈 · 가슴 동력로' : '⚔️ 약점: 태양 머리 · 가슴 용암 핵 · 등 뒤', '#ffb0b0'); }
    return;
  }
  if (B.phase === 'transform') {   // 바위 껍질이 무너지고 땅에서 해골뱀이 솟아요
    if (g === GIANT) { g.position.y -= dt * 30 * B.t; g.rotation.x = -B.t * .2; for (let i = 0; i < 2; i++) { const p = _t1.copy(g.position).add(_v.set(rnd(-60, 60), rnd(40, 220), rnd(-30, 30))); burst(p, 18, 24, 0xff5020, 1); if (Math.random() < .3) puff(p, rnd(25, 45), 0x2a2228, 3); }
      if (B.t > 1.8) { scene.remove(g); if (!SERPENT) SERPENT = makeSerpent(); B.g = SERPENT; B.g.scale.setScalar(BOSS_S); B.g.rotation.set(0, 0, 0); B.g.position.set(0, -200, -100); B.g.userData.eye.material.opacity = 1; scene.add(B.g); B.t = 0; } return; }
    g.position.y = -200 + sstep(0, 2.4, B.t) * (BOSS_HOME.y + 200); shake = Math.max(shake, .5);
    if (B.t > 2.5) { B.phase = 'fight'; impact(4); shockRing(_t1.set(0, 40, -100), 260, 0xff3030); sfx.boom(2); B.atkT = 2; }
    return;
  }
  if (B.phase === 'die') {
    g.position.y -= dt * 18 * B.t; g.rotation.x = -B.t * .12; U.eye.material.opacity = Math.max(0, 1 - B.t / 3);
    for (let i = 0; i < 2; i++) { const p = _t1.copy(g.position).add(_v.set(rnd(-50, 50), rnd(30, 190), rnd(-25, 25))); burst(p, 18, 26, 0xff5020, 1); if (Math.random() < .3) puff(p, rnd(25, 45), 0x2a2228, 3); }
    if (Math.random() < .2) sfx.boom(1);
    if (B.t > 5.5) removeBoss(true); return;
  }
  B.tear.scale.x = Math.max(.01, B.tear.scale.x - dt * .25); bossSense(B, dt);
  g.position.y = BOSS_HOME.y + Math.sin(B.t * .5) * 2; { const want = Math.atan2(BT.x - g.position.x, BT.z - g.position.z); B.yaw = B.yaw ?? want; let d = want - B.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); B.yaw += clamp(d, -.32 * dt, .32 * dt); g.rotation.y = B.yaw; }   // 천천히 돌아서 등 뒤로 파고들 수 있어요
  const walking = U.arms && U.legs && !B.slamming && !(B.crip > 0) && bossWalk(B, dt);   // 멀면 무겁게 걸어와요
  if (!walking && U.arms && !B.slamming) { const pd = Math.hypot(BT.x - g.position.x, BT.z - g.position.z), reach = pd < 150, kf = Math.min(1, dt * 4);
    U.arms.forEach((a, i) => { const s = i ? -1 : 1, w = B.t * .9 + i * Math.PI;
      const tx = reach ? -1.9 + (i ? -1 : 1) * Math.sin(B.t * 1.6 + i) * .95 : Math.sin(w * 1.3) * .95 - .25;   /* 팔을 크게 휘저어요 */   /* 가까우면 두 팔을 들어 번갈아 움켜쥐려 해요 */
      const tz = s * (reach ? .45 + Math.sin(B.t * 1.1 + i) * .35 : .5 + Math.sin(B.t * .8 + i) * .4), te = reach ? -.7 + Math.sin(B.t * 2.1 + i * 2) * .6 : -.4 - Math.max(0, Math.sin(w * 1.3 - .7)) * 1.1;   /* 팔꿈치는 한 박자 늦게 */
      a.sh.rotation.x += (tx - a.sh.rotation.x) * kf; a.sh.rotation.y += (s * Math.sin(B.t * 1.2 + i * 1.7) * .45 - a.sh.rotation.y) * kf; a.sh.rotation.z += (tz - a.sh.rotation.z) * kf; a.sh.scale.lerp(_v.set(1, 1, 1), kf); a.el.rotation.x += (te - a.el.rotation.x) * Math.min(1, dt * 5); }); }
  if (U.head && B.phase === 'fight') { const wy = clamp(Math.atan2(Math.sin(Math.atan2(BT.x - g.position.x, BT.z - g.position.z) - g.rotation.y), Math.cos(Math.atan2(BT.x - g.position.x, BT.z - g.position.z) - g.rotation.y)), -.65, .65);
    const wp = clamp(Math.atan2(BT.y - (g.position.y + 9.6 * BOSS_S), Math.max(40, Math.hypot(BT.x - g.position.x, BT.z - g.position.z))), -.5, .35);
    U.head.rotation.y += (wy - U.head.rotation.y) * Math.min(1, dt * 3); U.head.rotation.x += (-wp - U.head.rotation.x) * Math.min(1, dt * 2.6); }   /* 머리가 나를 늦게 따라 노려봐요 */
  if (!walking && U.legs) {   // 무게 실린 자세 + 주기적인 발 구르기
    B.stompT = (B.stompT ?? 4) - dt; if (B.stompT < 0 && !B.stomp) { B.stomp = { i: Math.random() < .5 ? 0 : 1, t: 0 }; B.stompT = rnd(4, 7); }
    U.legs.forEach((L, i) => { const st = B.stomp && B.stomp.i === i ? Math.sin(Math.min(1, B.stomp.t / 1.1) * Math.PI) : 0; L.hip.rotation.x = -.12 - .55 * st; L.knee.rotation.x = .25 + 1 * st; L.foot.rotation.x = -.12 - .4 * st; });
    if (B.stomp) { B.stomp.t += dt; if (B.stomp.t > 1.1) { const fp = U.legs[B.stomp.i].foot.getWorldPosition(new THREE.Vector3()); fp.y = Math.max(heightAt(fp.x, fp.z), WATER);
      shockRing(fp, 120, 0xff6030); shake = Math.max(shake, 1.3); sfx.boom(1.3); burst(fp, 120, 30, 0xff7a30, 1); if (Math.abs(fp.x) < 148 && Math.abs(fp.z) < 148) crater(fp, 20, 5); B.stomp = null; } }
    g.rotation.z = Math.sin(B.t * .7) * .035; }
  if (U.arms) U.arms.forEach((a) => { if (!a.hand) return; const by = a.hand.userData.sy ?? (a.hand.userData.sy = a.hand.scale.y); a.hand.scale.y = by / Math.max(1, a.sh.scale.y); });   /* 팔이 늘어나도 주먹 모양은 그대로 */
  if (B.crip > 0 && U.legs) { const k = Math.min(1, (B.cripMax - B.crip) * 3) * Math.min(1, B.crip * 1.5);   /* 🦶 발바닥이 부서져 무릎을 꿇어요 */
    U.legs.forEach((L, i) => { L.hip.rotation.x = -.12 - 1.1 * k; L.knee.rotation.x = .25 + 1.9 * k; L.foot.rotation.x = .5 * k; if (i === B.cripFoot) L.foot.scale.set(1 + .25 * k, 1 - .5 * k, 1 + .25 * k); });
    g.position.y -= 1.6 * BOSS_S * k; g.rotation.x = .12 * k; if (Math.random() < .4) { const fp = U.legs[B.cripFoot].foot.getWorldPosition(_t2); spark(fp, _v.set(rnd(-8, 8), rnd(4, 12), rnd(-8, 8)), 0xff6a30, .6, 6); }
    if (B.crip <= dt) { U.legs.forEach((L) => L.foot.scale.set(1, 1, 1)); g.rotation.x = 0; say('⚠️ 보스가 다시 일어선다', '#ffb090'); } }
  B.losT = (B.losT || 0) - dt; if (B.losT < 0) { B.losT = .3; const bl = bossBlocker(B); if (bl && !B.hideBl) say('🫣 건물 뒤에 숨었다 — 보스가 너를 못 봐요', '#bfe'); B.hideBl = bl; }
  if (NET.guest) { if (B.crip > 0) B.crip -= dt; if (NET.acts.length) { endAtk(); B.slamming = false; B.atk = guestAct(B) || null; } else if (B.atk && !B.atk.update(dt)) B.atk = null; return; }
  if (B.crip > 0) { B.crip -= dt; }
  else if (!B.atk && B.hideBl && B.atkT < 1.2 && B.hideBl.position.distanceTo(BTlast) < 45) { B.atk = bossDo('hunt', B.hideBl.userData.id || 0); B.hideBl = null; if (!B.atk) B.atkT = 1; }
  else if (!B.atk) { if (B.atkT - dt < 0 && Math.random() < .3 && U.arms && Math.hypot(BT.x - B.g.position.x, BT.z - B.g.position.z) < 200 && B.sense && B.sense.vis) B.atk = bossDo('grab'); }
  if (B.crip > 0) {} else if (!B.atk) { B.atkT -= dt; if (B.atkT < 0) { const r = Math.random(); const far = Math.hypot(BT.x - B.g.position.x, BT.z - B.g.position.z) > 150; B.atk = bossDo(far && Math.random() < .55 && U.legs ? 'leap' : r < .26 ? 'zolt' : r < .42 ? 'slam' : r < .6 ? 'swipe' : r < .74 && U.legs ? 'leap' : r < .9 && B.kind !== 'mech' ? 'sun' : r < .9 ? 'swipe' : 'summon'); } }
  else if (!B.atk.update(dt)) { B.atk = null; B.atkT = rnd(B.form2 ? 1.8 : 2.5, B.form2 ? 3.2 : 4.5) * (B.rage ? .65 : 1); }
}
const bossCasts = [];
/* 🎯 보스의 '믿는 위치' — 보스는 내 실제 위치가 아니라 이 점을 노려요.
   보여도 초당 26m까지만 따라와서(대시 46~70m) 대시하면 엉뚱한 곳을 치고, 안 보이면 마지막으로 본 곳 주변을 뒤져요. */
const BT = new THREE.Vector3(), BTv = new THREE.Vector3(), BTlast = new THREE.Vector3(), _bsE = new THREE.Vector3(), _bsP = new THREE.Vector3();
let decoy = null;   // 🪞 거울 복제 미끼 (2장 보상)
let refl = null;   // 🪞 거울복사: 맞는 순간에 쓰면 그 공격을 차원 틈으로 그대로 돌려줘요
function castMirror() { if (refl) return false;
  const pane = new THREE.Mesh(new THREE.CircleGeometry(1.6, 28), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: .45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  const rim = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.75, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); pane.add(rim); scene.add(pane);
  refl = { t: .9, pane }; prismUp(); sfx.domain(); say('🪞 거울복사 — 지금 맞으면 그대로 돌려준다!', '#bfe8ff'); return true; }
function reflEnd(hit) { if (!refl) return; scene.remove(refl.pane); refl.pane.geometry.dispose(); refl.pane.material.dispose(); refl.pane.children[0].geometry.dispose(); refl.pane.children[0].material.dispose(); refl = null; if (!hit) makeDecoy(); }
function reflectAttack(dmg) {   // 같은 공격을 차원 틈으로 돌려보내요
  const from = _t1.copy(P.pos).add(_v.set(0, 1.4, 0)).clone(); let to = null;
  if (boss && boss.phase === 'fight') to = (boss.g.userData.head || boss.g).getWorldPosition(new THREE.Vector3());
  let foe = null; if (!to) { let bd = 1e9; for (const e of enemies) { const d = e.s.position.distanceTo(P.pos); if (d < bd) { bd = d; foe = e; to = e.s.position.clone(); } } }
  impact(2); hitstop = Math.max(hitstop, .08); shake = Math.max(shake, .8); sfx.boom(1.2);
  burst(from, 70, 20, 0xdff4ff, .7);
  if (to) { const N = 24; for (let i = 0; i <= N; i++) spark(_t2.lerpVectors(from, to, i / N), _v2.set(rnd(-2, 2), rnd(-2, 2), rnd(-2, 2)), i % 3 ? 0x9fe6ff : 0xffffff, .7, 0);
    const tear = makeTear(to.clone(), 10, 14, from, 0x9fe6ff); setTimeout(() => killTear(tear), 900); burst(to, 120, 28, 0xdff4ff, .8);
    if (boss && boss.phase === 'fight') bossHit(Math.round(dmg * 3), to); else if (foe) { hitEnemy(foe, true, from); hitEnemy(foe, true, from); } }
  say(`🪞 차원 반사! 받은 공격 ×3을 그대로 돌려줬다`, '#bfe8ff'); reflEnd(true); }
function makeDecoy() {   // 반사할 공격이 없었으면 거울 분신으로 남아 4초 동안 보스를 끌어요
  if (decoy) decoyEnd(false); const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0xd8ecff, roughness: .08, metalness: .95, transparent: true, opacity: .8, flatShading: true });
  const b = new THREE.Mesh(new THREE.CapsuleGeometry(.32, .9, 4, 8), mat), h = new THREE.Mesh(new THREE.SphereGeometry(.26, 10, 8), mat), hat = new THREE.Mesh(new THREE.ConeGeometry(.34, .7, 8), mat);
  b.position.y = .8; h.position.y = 1.55; hat.position.y = 1.95; hat.rotation.z = .2;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0x9fe6ff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); glow.scale.setScalar(4); glow.position.y = 1; g.add(b, h, hat, glow);
  const p = P.pos.clone(); g.position.copy(p); g.rotation.y = P.yaw; scene.add(g); decoy = { pos: p, g, t: 4, mat, glow };
  burst(_t1.copy(p).add(_v.set(0, 1, 0)), 40, 10, 0xcfeaff, .6); say('🪞 반사할 공격이 없어 분신으로 남았다 — 보스가 분신을 쫓는다', '#bfe8ff');
}
function decoyEnd(fx) { if (!decoy) return; const p = decoy.g.position;
  if (fx) { burst(_t1.copy(p).add(_v.set(0, 1, 0)), 60, 14, 0xdff4ff, .7); for (let i = 0; i < 6; i++) addChunk(_t1.copy(p).add(_v.set(0, 1, 0)), _v2.set(rnd(-6, 6), rnd(3, 9), rnd(-6, 6)), rnd(.3, .7), MIRROR_COL); sfx.crumble(); say('🪞 분신이 깨졌다', '#bfe8ff'); }
  BTlast.copy(p); scene.remove(decoy.g); decoy.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); decoy.mat.dispose(); decoy.glow.material.dispose(); decoy = null; }
function updateDecoy(dt) {
  if (refl) { refl.t -= dt; const f = aimDir(); refl.pane.position.copy(P.pos).add(_v.set(0, 1.3, 0)).addScaledVector(_v2.copy(f).setY(0).normalize(), 1.4); refl.pane.lookAt(_t1.copy(refl.pane.position).add(f)); refl.pane.material.opacity = .3 + Math.sin(time * 30) * .15; if (refl.t <= 0) reflEnd(false); }
  if (!decoy) return; decoy.t -= dt; decoy.g.rotation.y += dt * .5; decoy.mat.opacity = .6 + Math.sin(time * 9) * .15; decoy.glow.material.opacity = .5 + Math.sin(time * 6) * .2;
  if (Math.random() < .3) spark(_t1.copy(decoy.pos).add(_v.set(rnd(-.5, .5), rnd(0, 2), rnd(-.5, .5))), _v2.set(0, rnd(1, 3), 0), 0xdff4ff, .6, -1);
  if (decoy.t <= 0) decoyEnd(true); }
function terrainBlocks(a, b) { for (let i = 1; i < 20; i++) { const t = i / 20; _bsP.lerpVectors(a, b, t); if (heightAt(_bsP.x, _bsP.z) > _bsP.y + .6) return true; } return false; }   // 산·섬·땅이 가림
function inPit(p) { let n = 0; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; if (heightAt(p.x + Math.cos(a) * 5, p.z + Math.sin(a) * 5) > p.y + 2.2) n++; } return n >= 6; }   // 🕳️ 파낸 구멍 속
function bossSense(B, dt) {
  if (NET.guest) { B.sense = B.sense || { lost: 0, vis: true, chk: 0, search: 0, said: 0 }; const p0 = _bsP.copy(BT); BT.lerp(NET.bt, Math.min(1, dt * 9)); BTv.lerp(_v.copy(BT).sub(p0).divideScalar(Math.max(dt, 1e-3)), Math.min(1, dt * 6)); B.sense.vis = NET.vis; BTlast.copy(BT); return; }
  if (NET.host && !TGT) { B.tgT = (B.tgT || 0) - dt; if (B.tgT < 0 || (B.tg && !ghosts.has(B.tg))) { B.tgT = rnd(6, 11); const L = [null, ...ghosts.values()].filter((g) => (g ? g.on && g.hp > 0 : P.down <= 0)); const g = L[Math.random() * L.length | 0]; B.tg = g ? g.id : null; } const g = B.tg && ghosts.get(B.tg); if (g && g.on) { withTarget(g, () => bossSense(B, dt)); return; } }
  if (!B.sense) { B.sense = { lost: 0, vis: true, chk: 0, search: 0, said: 0 }; BT.copy(P.pos); BTlast.copy(P.pos); }
  const S = B.sense; S.chk -= dt;
  if (S.chk < 0) { S.chk = .15; const head = B.g.userData.head || B.g; head.getWorldPosition(_bsE); const me = _t3.copy(P.pos).add(_v3.set(0, 1.2, 0));
    const why = P.pos.y < WATER - 1.5 ? 'water' : underRubble(P.pos) ? 'rubble' : B.ak && Math.hypot(P.pos.x - B.g.position.x, P.pos.z - B.g.position.z) < 30 ? null /* 거대 개미왕 발밑은 자기가 판 구덩이라도 다 보여요 */ : inPit(P.pos) && (hero.userData.alt ?? 0) < 3 ? 'pit' : terrainBlocks(_bsE, me) ? 'terrain' : null;
    const v = !why; if (v !== S.vis) { const now = performance.now(); if (now - S.said > 1500) { S.said = now; say(v ? '👁️ 들켰다!' : why === 'water' ? '🌊 물속에 숨었다 — 보스가 너를 놓쳤다' : why === 'rubble' ? '🧱 무너진 잔해 밑에 숨었다 — 보스가 못 봐요' : why === 'pit' ? '🕳️ 구멍 속에 숨었다 — 보스가 너를 놓쳤다' : '⛰️ 지형 뒤에 숨었다 — 보스가 너를 놓쳤다', v ? '#ffb070' : '#bfe'); } }
    S.vis = v && !B.hideBl; }
  let tgt;
  if (decoy) { tgt = decoy.pos; S.lost = 0; }   // 미끼가 있으면 미끼만 봐요
  else if (S.vis) { S.lost = 0; BTlast.copy(P.pos); tgt = P.pos; }
  else { S.lost += dt; tgt = BTlast; if (S.lost > 1.2) { S.search -= dt; if (S.search < 0 || !S.spt) { S.search = 2.4; const a = rnd(0, 6.283), r = rnd(15, 45); S.spt = BTlast.clone().add(_v.set(Math.cos(a) * r, 0, Math.sin(a) * r)); S.spt.x = clamp(S.spt.x, -280, 280); S.spt.z = clamp(S.spt.z, -280, 280); S.spt.y = Math.max(heightAt(S.spt.x, S.spt.z), BTlast.y); } tgt = S.spt; } }
  const prev = _bsP.copy(BT), step = (B.trackSpd || 26) * dt, d = BT.distanceTo(tgt); if (d <= step) BT.copy(tgt); else BT.addScaledVector(_v.copy(tgt).sub(BT).normalize(), step);
  BTv.lerp(_v.copy(BT).sub(prev).divideScalar(Math.max(dt, 1e-3)), Math.min(1, dt * 6));
}/* 👀 보스 시야: 보스 눈과 나 사이를 건물이 가리면 나를 못 봐요 */
function segHitsBox(a, b, bl) { const u = bl.userData, c = bl.position; let t0 = 0, t1 = 1;
  for (const [ax, h] of [['x', u.w / 2], ['y', u.h / 2], ['z', u.d / 2]]) { const d = b[ax] - a[ax], lo = c[ax] - h - a[ax], hi = c[ax] + h - a[ax];
    if (Math.abs(d) < 1e-6) { if (lo > 0 || hi < 0) return false; continue; } let e0 = lo / d, e1 = hi / d; if (e0 > e1) [e0, e1] = [e1, e0]; t0 = Math.max(t0, e0); t1 = Math.min(t1, e1); if (t0 > t1) return false; }
  return true; }
function bossBlocker(B) { const eye = B.g.userData.head.getWorldPosition(new THREE.Vector3()), me = _t3.copy(P.pos).add(_v3.set(0, 1.2, 0)); let best = null, bd = 1e9;
  for (const bl of buildings) { if (segHitsBox(eye, me, bl)) { const d = bl.position.distanceTo(P.pos); if (d < bd) { bd = d; best = bl; } } } return best; }
function bossHunt(B, bl) {   // 🏚️ 숨은 건물을 팔로 내리쳐 부수며 나를 찾아요
  const U = B.g.userData, arm = U.arms ? U.arms[Math.random() < .5 ? 0 : 1] : null; if (!arm || !bl || !bl.parent) return null;
  say(Math.random() < .5 ? '👁️ 어디 숨었지… 건물째 부숴주마!' : '👁️ 보스가 건물을 부수며 너를 찾는다!', '#ff8a6a');
  const top = bl.position.clone().add(_v.set(0, bl.userData.h / 2, 0)); B.slamming = true; B.grip = 0; let t = 0, hit = false;
  const aim = (pt, k) => { B.g.updateMatrixWorld(); const lp = B.g.worldToLocal(pt.clone()).sub(arm.sh.position), L = lp.length(); arm.sh.quaternion.slerp(_q.setFromUnitVectors(_v.set(0, -1, 0), lp.normalize()), k); arm.sh.scale.y += (Math.max(1, L / 5.5) - arm.sh.scale.y) * k; };
  return { end() { B.slamming = false; B.grip = null; }, update(dt) { t += dt;
    if (t < .9) { aim(top.clone().add(_v.set(0, 90, 0)), Math.min(1, dt * 4)); arm.el.rotation.x += (-1.5 - arm.el.rotation.x) * Math.min(1, dt * 5); B.grip = Math.min(1, t * 1.4); }   /* 주먹을 높이 들고 */
    else if (t < 1.25) { aim(top, Math.min(1, dt * 14)); arm.el.rotation.x *= 1 - Math.min(1, dt * 14); }   /* 쾅 내리쳐요 */
    if (t >= 1.2 && !hit) { hit = true; if (bl.parent) shatter(bl, top.clone(), 48); crater(_t2.set(top.x, 0, top.z), 12, 4, false); shockRing(_t2.set(top.x, heightAt(top.x, top.z) + .5, top.z), 40, 0xff7040); shake = Math.max(shake, 1.2); sfx.boom(1.4); impact(3);
      if (Math.hypot(P.pos.x - top.x, P.pos.z - top.z) < 22) hurtPlayer(22, _v.copy(P.pos).sub(top), 1.4); }
    if (t > 1.3) { arm.sh.quaternion.slerp(_q.identity(), Math.min(1, dt * 2.5)); arm.sh.scale.y += (1 - arm.sh.scale.y) * Math.min(1, dt * 2.5); }
    if (t > 2.2) { B.slamming = false; B.grip = null; return false; } return true; } };
}
function bossGrab(B) {   // ✊ 팔을 쭉 뻗어 주먹으로 움켜쥐어요 — 대시로 피하거나, 잡히면 대시로 빠져나와요
  const U = B.g.userData, i = Math.random() < .5 ? 0 : 1, arm = U.arms ? U.arms[i] : null; if (!arm) return bossSwipe(B);
  say('✊ 보스가 손을 뻗는다 — 대시로 피해요!', '#ff7070'); B.slamming = true; B.grip = 0; let t = 0, held = 0, caught = false, freed = false;
  const tgt = BT.clone(), ring = makeCircle(_t1.copy(BT).setY(heightAt(BT.x, BT.z) + .4), new THREE.Vector3(0, 1, 0), 14, 0xff2020);
  const aim = (pt, k) => { B.g.updateMatrixWorld(); const lp = B.g.worldToLocal(pt.clone()).sub(arm.sh.position), L = lp.length(); arm.sh.quaternion.slerp(_q.setFromUnitVectors(_v.set(0, -1, 0), lp.normalize()), k); arm.sh.scale.y += (Math.max(1, L / 5.5) - arm.sh.scale.y) * k; };
  const done = () => { B.slamming = false; B.grip = null; killMesh(ring); };
  return { end: done, update(dt) { t += dt;
    if (t < 1.0) { tgt.lerp(BT, Math.min(1, dt * 3)); ring.position.set(tgt.x, heightAt(tgt.x, tgt.z) + .4, tgt.z); ring.material.opacity = .4 + .4 * Math.sin(t * 20);
      aim(tgt.clone().add(_v.set(0, 60, 0)), Math.min(1, dt * 3)); arm.el.rotation.x += (-1.6 - arm.el.rotation.x) * Math.min(1, dt * 4); B.grip = 0; }   /* 팔을 접고 손바닥을 펼쳐 겨눠요 */
    else if (!caught && t < 1.6) { aim(tgt.clone().add(_v.set(0, 3, 0)), Math.min(1, dt * 11)); arm.el.rotation.x *= 1 - Math.min(1, dt * 12); B.grip = (t - 1) / .45;   /* 쭉 뻗으며 주먹을 쥐어요 */
      const hp = arm.hand.getWorldPosition(_t2); if (Math.random() < .7) spark(hp, _v.set(rnd(-5, 5), rnd(0, 5), rnd(-5, 5)), 0xff8a40, .4, 2);
      if (t > 1.2 && hp.distanceTo(P.pos) < 16 && P.dash <= 0 && P.down <= 0) { caught = true; held = 0; this.off = _v.copy(P.pos).sub(hp).setY(0); if (this.off.lengthSq() < 1) this.off.set(0, 0, 1); this.off = this.off.normalize().multiplyScalar(26).setY(4); say('😱 잡혔다! 대시를 눌러 빠져나와요!', '#ff5050'); impact(3); sfx.boom(1); } }
    else if (caught && !freed) { held += dt; B.grip = 1; const hp = arm.hand.getWorldPosition(_t2); P.pos.copy(hp).add(this.off); P.vel.set(0, 0, 0);   /* 주먹 바로 앞에 붙잡혀 있어요 (화면이 주먹 속에 묻히지 않게) */ shake = Math.max(shake, .3);
      aim(tgt.clone().add(_v.set(0, 40 + held * 30, 0)), Math.min(1, dt * 2));   /* 들어 올려요 */
      if ((held * 2.5 | 0) !== ((held - dt) * 2.5 | 0)) hurtPlayer(7);
      if (P.dash > 0 && held > .15) { freed = true; say('💨 빠져나왔다!', '#bff'); burst(hp, 40, 14, 0xffffff, .6); bossHit(12, hp); B.grip = 0; }
      else if (held > 1.6) { freed = true; B.grip = 0; hurtPlayer(16, _v.copy(P.pos).sub(B.g.position).setY(-.6), 2); say('💥 내던져졌다!', '#ff7070'); } }
    if (t > 1.0) ring.material.opacity = Math.max(0, ring.material.opacity - dt * 2);
    if ((!caught && t > 1.6) || freed) { arm.sh.quaternion.slerp(_q.identity(), Math.min(1, dt * 2.5)); arm.sh.scale.y += (1 - arm.sh.scale.y) * Math.min(1, dt * 2.5); B.grip = Math.max(0, (B.grip || 0) - dt * 2); if (!this.rt) this.rt = t; if (t - this.rt > 1) { done(); return false; } }
    return true; } };
}
function bossZolt(B) {   // 붉은 폭발 빔: 검은 마법진 장전 → 붉은 빔 (2형태는 5연발)
  say('🔴 마왕의 붉은 폭발 빔!', '#ff6060'); const shots = [], N = B.form2 ? 5 : 3; let t = 0;
  for (let i = 0; i < N; i++) shots.push({ at: i * (B.form2 ? .5 : .75), state: 0 });
  const killShot = (s) => { killDark(s.circ); killMesh(s.beam, s.core); const k = bossCasts.indexOf(s); if (k >= 0) bossCasts.splice(k, 1); };
  return { end() { shots.forEach(killShot); }, update(dt) {
    t += dt; let alive = false;
    for (const s of shots) {
      if (s.state === 0 && t >= s.at) { s.state = 1; s.t = 0; const ep = B.g.userData.head.getWorldPosition(new THREE.Vector3());
        s.target = BT.clone().add(_v.set(0, 1, 0)).addScaledVector(BTv, .35); s.dir = s.target.clone().sub(ep).normalize();
        s.from = ep.clone().addScaledVector(s.dir, 30).add(_v.set(rnd(-25, 25), rnd(-15, 15), 0)); s.dir = s.target.clone().sub(s.from).normalize();
        s.circ = darkCircle(s.from, s.dir, 1); s.cancel = () => { s.state = 3; burst(s.from, 120, 26, 0xffffff, .9); shockRing(s.from, 30, 0xffd0d0); impact(3); hitstop = Math.max(hitstop, .1); sfx.boom(1.2); say('💥 붉은 빔 상쇄!', '#fff'); bossHit(25, s.from); killShot(s); }; bossCasts.push(s); }
      if (s.state === 1) { alive = true; s.t += dt; const k = Math.min(1, s.t / .9); s.circ.scale.setScalar(4 + k * 18); s.circ.rotateZ(dt * 4); setDarkOp(s.circ, .4 + .6 * k);
        for (let i = 0; i < 2; i++) { _t1.copy(s.from).add(_v.set(rnd(-14, 14), rnd(-14, 14), rnd(-14, 14))); spark(_t1, _v2.copy(s.from).sub(_t1).multiplyScalar(3), 0xff2a10, .35, 0); }
        if (s.t > .95) { s.state = 2; s.t = 0; const i = bossCasts.indexOf(s); if (i >= 0) bossCasts.splice(i, 1);
          ray.set(s.from, s.dir); ray.far = 700; const h = ray.intersectObject(ground, false)[0], L = h ? h.distance : 700, end = s.from.clone().addScaledVector(s.dir, L);
          s.beam = beamMesh(s.from, end, 3, 0xff1a10, .7); s.core = beamMesh(s.from, end, 1.1, 0xfff0e0, 1);
          for (const b of [...buildings]) { const rel = _v.copy(b.position).sub(s.from), al = rel.dot(s.dir); if (al > 0 && al < L && rel.addScaledVector(s.dir, -al).length() < Math.max(b.userData.w, b.userData.d) / 2 + 3) shatter(b, b.position.clone(), 26); }
          if (h) { crater(end, 8, 4); burst(end, 80, 22, 0xff4020, .9); shockRing(end, 25, 0xff5030); }
          const rel = _v.copy(P.pos).add(_t1.set(0, 1, 0)).sub(s.from), al = rel.dot(s.dir); if (al > 0 && al < L && rel.addScaledVector(s.dir, -al).length() < 4.5) { hurtPlayer(30, s.dir.clone(), 1.6); impact(3); }
          sfx.beam(); sfx.boom(.8); shake = Math.max(shake, .8); } }
      if (s.state === 2) { alive = true; s.t += dt; const k = Math.max(0, 1 - s.t / .5); s.beam.material.opacity = .7 * k; s.core.material.opacity = k; setDarkOp(s.circ, k); if (k <= 0) { s.state = 3; killShot(s); } }
      if (s.state === 0) alive = true;
    }
    return alive; } };
}
function bossSlam(B) {   // 1형태: 팔을 늘려 내려찍기 · 2형태: 뼈 촉수로 후려치기
  const target = BT.clone(); target.y = heightAt(target.x, target.z);
  const warn = makeCircle(target.clone().setY(target.y + .4), new THREE.Vector3(0, 1, 0), 40, 0xff2020);
  const U = B.g.userData; B.slamming = true; let t = 0, hit = false;
  say(U.tents ? '⚠️ 촉수가 내리친다 — 빨간 원 밖으로!' : '⚠️ 내려찍기 — 빨간 원에서 벗어나요!', '#ff7070');
  const arm = U.arms ? (target.x < B.g.position.x ? U.arms[0] : U.arms[1]) : null;
  const tent = U.tents ? U.tents.slice().sort((a, b) => Math.abs(Math.atan2(Math.sin(a.a), Math.cos(a.a)) - 1.57) - Math.abs(Math.atan2(Math.sin(b.a), Math.cos(b.a)) - 1.57))[0] : null;
  const pose = (pt, k) => { B.g.updateMatrixWorld();
    if (arm) { const lp = B.g.worldToLocal(pt.clone()).sub(arm.sh.position), L = lp.length(); arm.sh.quaternion.slerp(_q.setFromUnitVectors(_v.set(0, -1, 0), lp.normalize()), k); arm.sh.scale.y += (Math.max(1, L / 5.5) - arm.sh.scale.y) * k; }
    if (tent) { tent.tp.lerp(B.g.worldToLocal(pt.clone()), k); tent.strike += (1 - tent.strike) * k; } };
  return { end() { killMesh(warn); B.slamming = false; if (tent) tent.strike = 0; }, update(dt) {
    t += dt; warn.rotateZ(dt * 2); warn.material.opacity = .5 + .5 * Math.sin(t * 18);
    if (t < 1.3) pose(target.clone().add(_v.set(0, 120, 0)), Math.min(1, dt * 3));
    else if (t < 1.55) pose(target, Math.min(1, dt * 14));
    else if (!hit) { hit = true; killMesh(warn); impact(5); shake = 2.4; slowmo = .25; sfx.boom(2); fovPunch = 14;
      crater(target, 26, 9); blastArea(target, 26, 50, true); shockRing(target, 90, 0xff4020); comicBurst(target, '#ff5030'); crackle(target.clone().add(_v.set(0, 4, 0)), 34, 7, 0xffb090); burst(target, 200, 30, 0xff6a30, 1.2);
      if (P.pos.distanceTo(target) < 24) hurtPlayer(40, _v.copy(P.pos).sub(target), 1.6); }
    else if (t > 2.3) { if (arm) { arm.sh.quaternion.slerp(_q.identity(), Math.min(1, dt * 2)); arm.sh.scale.y += (1 - arm.sh.scale.y) * Math.min(1, dt * 2); } if (tent) tent.strike = Math.max(0, tent.strike - dt * 1.2); if (t > 3.5) { B.slamming = false; if (tent) tent.strike = 0; return false; } }
    return true; } };
}
function bossSwipe(B) {   // 팔(촉수)을 옆으로 크게 휘둘러 도시를 쓸어버려요
  const U = B.g.userData, arm = U.arms ? U.arms[Math.random() < .5 ? 0 : 1] : null, tent = U.tents ? U.tents[Math.floor(Math.random() * U.tents.length)] : null;
  const c = BT.clone(); c.y = heightAt(c.x, c.z); const toB = new THREE.Vector3().copy(B.g.position).sub(c).setY(0).normalize(), side = new THREE.Vector3(-toB.z, 0, toB.x), s0 = Math.random() < .5 ? 1 : -1;
  const warn = new THREE.Mesh(new THREE.PlaneGeometry(160, 22), new THREE.MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  warn.rotation.x = -Math.PI / 2; warn.rotation.z = -Math.atan2(side.z, side.x); warn.position.copy(c).addScaledVector(toB, 8).setY(c.y + .5); scene.add(warn);   // 휩쓸 자리를 미리 빨갛게
  B.slamming = true; let t = 0; say(U.tents ? '⚠️ 촉수가 휩쓴다 — 높이 날아요!' : '⚠️ 팔을 휘두른다 — 높이 날거나 숨어요!', '#ff7070');
  const pose = (pt, k) => { B.g.updateMatrixWorld();
    if (arm) { const lp = B.g.worldToLocal(pt.clone()).sub(arm.sh.position), L = lp.length(); arm.sh.quaternion.slerp(_q.setFromUnitVectors(_v.set(0, -1, 0), lp.normalize()), k); arm.sh.scale.y += (Math.max(1, L / 5.5) - arm.sh.scale.y) * k; arm.el.rotation.x *= 1 - k; }
    if (tent) { tent.tp.lerp(B.g.worldToLocal(pt.clone()), k); tent.strike += (1 - tent.strike) * k; } };
  return { end() { B.slamming = false; if (tent) tent.strike = 0; killMesh(warn); }, update(dt) {
    t += dt; const W0 = 1.2, k = clamp((t - W0) / 1.2, 0, 1), pt = c.clone().addScaledVector(side, s0 * (75 - 150 * k)).addScaledVector(toB, 8).add(_v.set(0, t < W0 ? 70 : 9, 0));
    warn.material.opacity = t < W0 ? (.25 + .25 * Math.sin(t * 22)) : Math.max(0, .3 - (t - W0));
    if (t < W0 + 1.2) pose(pt, Math.min(1, dt * (t < W0 ? 3 : 9)));
    if (arm) arm.el.rotation.x = t < W0 ? -1.4 * Math.min(1, t * 1.5) : -1.4 * Math.max(0, 1 - (t - W0) * 4);   // 팔꿈치를 감았다가 확 펴며 휘둘러요
    if (t >= W0 && t <= W0 + 1.2) { if (arm) { const hp0 = arm.hand.getWorldPosition(_t2); for (let i = 0; i < 3; i++) spark(hp0, _v.set(rnd(-6, 6), rnd(2, 8), rnd(-6, 6)), 0xff8a40, .5, 4); } const hp = (arm ? arm.hand : tent.segs[tent.segs.length - 1]).getWorldPosition(new THREE.Vector3());
      for (const b of [...buildings]) if (Math.hypot(b.position.x - hp.x, b.position.z - hp.z) < 16 + Math.max(b.userData.w, b.userData.d) / 2 && hp.y < b.position.y + b.userData.h / 2 + 12) shatter(b, hp.clone(), 42);
      if (P.pos.distanceTo(hp) < 20) hurtPlayer(35, _v.copy(P.pos).sub(hp), 1.7);
      for (const e of [...enemies]) if (e.s.position.distanceTo(hp) < 18) hitEnemy(e, true, hp);
      if (hp.y < heightAt(hp.x, hp.z) + 14 && Math.random() < .5) crater(_t2.set(hp.x, 0, hp.z), 10, 3.5, false);
      if (Math.random() < .6) burst(hp, 20, 22, 0xff7a30, .6); shake = Math.max(shake, .9); }
    if (t > W0 + 1.2) { if (arm) { arm.sh.quaternion.slerp(_q.identity(), Math.min(1, dt * 2)); arm.sh.scale.y += (1 - arm.sh.scale.y) * Math.min(1, dt * 2); } if (tent) tent.strike = Math.max(0, tent.strike - dt * 1.2); if (t > W0 + 2.2) { B.slamming = false; if (tent) tent.strike = 0; killMesh(warn); return false; } }
    return true; } };
}
function bossSummon(B) {   // 하수인: 도시 곳곳 땅에 검은 마법진 → 빨간 졸라맨 마법사
  say('👁 마왕이 마법사를 불렀다 — 어딘가 숨어 있어요', '#ffa070');
  const pts = [0, 1].map(() => { const w = randWay(); return darkCircle(w.setY(heightAt(w.x, w.z) + .4), new THREE.Vector3(0, 1, 0), 1); }); let t = 0;
  return { end() { pts.forEach(killDark); }, update(dt) { t += dt; pts.forEach((c) => { c.scale.setScalar(2 + Math.min(1, t) * 10); c.rotateZ(dt * 3); setDarkOp(c, Math.min(1, t * 2) * (t > 1.4 ? Math.max(0, 1 - (t - 1.4) * 3) : 1)); });
    if (t > 1 && !this.done) { this.done = 1; if (!NET.guest) pts.forEach((c) => spawnRivalAt(c.position.x, c.position.z)); }
    if (t > 1.8) { pts.forEach(killDark); return false; } return true; } };
}

/* ---------- 🌐 온라인 협동 (최대 3명) — 룸 presence로 위치·마법·마왕 피해를 공유 ---------- */
/* ---------- 🌐 같이 하기 v2 ----------
   · 링크를 열면 바로 연결. 최대 3명. 방장 기기가 적·보스·단계를 맡고, 친구 기기는 그대로 따라가요.
   · 스킬은 '누가 무엇을 어디로' 한 줄만 보내고, 받은 쪽이 진짜 스킬 함수를 그 사람 자리에서 다시 재생해요 → 모양·움직임이 똑같아요.
   · 건물 파괴·베임·구덩이는 쓴 사람 기기가 결과를 보내요 → 도시 모양이 서로 같아요. */
let others = [], REMOTE = false, WLOCK = false, applying = false, quiet = 0, TGT = null, REMOTE_H = null, netMode = 'coop', netT = 0, snapT = 0, enemyId = 0, myBoss = null, netN = 0;
const num = (v, lim = 400) => clamp(+v || 0, -lim, lim), n1 = (v) => Math.round(v * 10) / 10, n2 = (v) => Math.round(v * 100) / 100, n3 = (v) => Math.round(v * 1000) / 1000;
const ghosts = new Map(), GHOST_COLS = [0xff9a3a, 0x3fd98a], GHOST_CSS = ['#ffb066', '#6ff0ac'], outQ = [], WLOG = [], bIndex = (id) => buildings.find((b) => b.userData.id === id);
const pres = (p) => { if (p.boss) myBoss = p.boss; };
const NET = { acts: [], bt: new THREE.Vector3(), vis: true, bpos: null, want: {}, get on() { return ghosts.size > 0; }, get guest() { return LINK.mode === 'guest' && ghosts.size > 0; }, get host() { return LINK.mode === 'host' && ghosts.size > 0; },
  ev(...a) { if (ghosts.size) outQ.push(a); }, to(id, ...a) { LINK.send(LINK.mode === 'host' ? { e: [a] } : { to: id, e: [a] }, true, LINK.mode === 'host' ? id : null); },
  ask(w) { if (performance.now() - (NET.want[w] || -1e4) < 1500) return; NET.want[w] = performance.now(); NET.ev('wt', w); }, invite() { openInvite(); } };
/* 세상이 바뀌는 일: 내 기기에서 시작된 것만 알리고, 늦게 온 친구를 위해 적어 둬요 */
function worldEv(...a) { if (quiet || applying) return; NET.ev(...a); logWorld(a); }
function logWorld(a) { WLOG.push(a); if (WLOG.length > 700) { const i = WLOG.findIndex((q) => q[0] === 'k'); WLOG.splice(Math.max(0, i), 1); } }
const locked = () => (REMOTE || WLOCK) && !applying;
const LINK = makeNet({
  onUp(mode, code) { if (mode === 'host') showInvite(code); if (mode === 'off') soloAgain(); netHud(); },
  onJoin(id) { addGhost(id); if (LINK.mode === 'host') { say('👋 친구가 들어왔어요', '#9ff0ff'); sfx.beam(); const L = [['sd', WORLD_SEED], ...WLOG]; for (let i = 0; i < L.length; i += 90) LINK.send({ w: L.slice(i, i + 90), first: i === 0 ? 1 : 0, last: i + 90 >= L.length ? 1 : 0 }, true, id); LINK.send({ e: [['md', netMode]] }, true, id); } else { LINK.linked && !LINK.isRoom && LINK.linked(); say('🌐 친구 방에 들어왔어요', '#9ff0ff'); } $('invp').style.display = 'none'; netHud(); if (boss) bossHud(); },
  onLeave(id) { const gh = ghosts.get(id); if (gh) { if (boss && gh.boss && gh.boss.id === boss.id && LINK.mode === 'host') boss.dmg += clamp(gh.boss.dmg, 0, BOSS_MAX); dropGhost(id); } if (LINK.mode !== 'guest') say('👋 친구가 나갔어요', '#cfd8e8'); else { for (const k of [...ghosts.keys()]) dropGhost(k); soloAgain(); } syncOthers(); netHud(); },
  onNote(k) { const T = { retry: '📶 연결이 끊겨 다시 붙는 중…', gone: '방이 닫혔어요. 혼자 이어서 할 수 있어요', noroom: '방을 찾는 중… 친구가 게임을 열어 둬야 해요', network: '연결 서버에 닿지 못했어요. 인터넷을 확인해 주세요', nosupport: '이 브라우저는 같이 하기를 지원하지 않아요' }; say(T[k] || k, k === 'retry' ? '#ffe0a0' : '#ffc0b0'); $('invst').textContent = T[k] || ''; },
  onMsg: netMsg });
(async () => { try { const r = await window.claude?.use?.('room'); if (r && LINK.mode === 'off' && !new URLSearchParams(location.search).get('room')) LINK.useRoom(r); } catch (e) {} })();
function netHud() { const n = ghosts.size + 1; $('net').textContent = LINK.mode === 'off' || (LINK.isRoom && n < 2) ? '' : `👥 ${n}/3 ${netMode === 'pvp' ? '⚔️ 대전' : '🤝 협동'}`; if ($('invst') && LINK.mode === 'host') $('invst').textContent = n > 1 ? `${n}명이 같이 하고 있어요` : '친구를 기다리는 중이에요 (1/3)'; }
function syncOthers() { others = [...ghosts.values()].map((g) => ({ peer: g.id, presence: { boss: g.boss } })); }
/* 친구 캐릭터: 나와 똑같은 몸·동작·칼 */
function addGhost(id) { if (ghosts.has(id)) return ghosts.get(id); const i = [...ghosts.values()].some((g) => g.i === 0) ? 1 : 0, body = createLineHero(THREE, GHOST_COLS[i], 'mage', 1.15); inkHero(body); toonify(body); const g = new THREE.Group(), tilt = new THREE.Group(); tilt.position.y = 1; body.position.y = -1; tilt.add(body); g.add(tilt); const blade = ACT.giveBlade(body);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 72; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false })); tag.scale.set(4.4, 1.24, 1); tag.position.y = 3.7; tag.renderOrder = 10; g.add(tag); g.visible = false; scene.add(g);
  const gh = { id, i, g, tilt, body, blade, tag, cv, tex, pos: new THREE.Vector3(), vel: new THREE.Vector3(), aimP: new THREE.Vector3(), yaw: 0, pitch: 0, hp: 100, hpD: -1, alt: 0, buf: [], off: null, on: false, dash: 0, col: GHOST_COLS[i], boss: null, bar: null, name: `마법사 ${i + 2}` }; ghosts.set(id, gh); syncOthers(); return gh; }
function dropGhost(id) { const gh = ghosts.get(id); if (!gh) return; scene.remove(gh.g); gh.tex.dispose(); gh.tag.material.dispose(); if (gh.bar) scene.remove(gh.bar); ghosts.delete(id); syncOthers(); netHud(); }
function drawTag(gh) { const g = gh.cv.getContext('2d'); g.clearRect(0, 0, 256, 72); g.font = '800 30px system-ui,sans-serif'; g.textAlign = 'center'; g.lineWidth = 7; g.strokeStyle = '#000b'; g.strokeText(gh.name, 128, 32); g.fillStyle = GHOST_CSS[gh.i]; g.fillText(gh.name, 128, 32); g.fillStyle = '#000a'; g.fillRect(48, 46, 160, 12); g.fillStyle = gh.hp > 35 ? '#5fd38a' : '#ff6a5a'; g.fillRect(50, 48, 156 * clamp(gh.hp / 100, 0, 1), 8); gh.tex.needsUpdate = true; }
/* 다른 사람 자리에서 실행: 내 위치·조준·화면 흔들림은 잠깐 치워 뒀다가 그대로 돌려놔요 */
const _rp = new THREE.Vector3(), _rv = new THREE.Vector3(), _rap = new THREE.Vector3(), _rad = new THREE.Vector3();
function swapIn(gh, aim) { const ps = {}; for (const k in P) if (typeof P[k] !== 'object') ps[k] = P[k]; const S = { ps, cd: { ...cd }, k: [shake, hitstop, slowmo, fovPunch, camKick, impactT, castPw, castGlowT, combo, comboT, barrier], t: AIM.target }; _rp.copy(P.pos); _rv.copy(P.vel); _rap.copy(AIM.point); _rad.copy(AIM.dir); P.pos.copy(gh.pos); P.vel.copy(gh.vel); P.yaw = gh.yaw; P.pitch = gh.pitch; P.fallT = -9; P.down = 0; if (aim) { AIM.point.copy(aim.p); AIM.dir.copy(aim.d); } AIM.target = null; return S; }
function swapOut(S, gh, far) { const near = far ? 0 : clamp(1 - _rp.distanceTo(gh.pos) / 70, 0, 1) * .6, s2 = shake; Object.assign(P, S.ps); P.pos.copy(_rp); P.vel.copy(_rv); Object.assign(cd, S.cd); [shake, hitstop, slowmo, fovPunch, camKick, impactT, castPw, castGlowT, combo, comboT, barrier] = S.k; shake = Math.max(shake, s2 * near); AIM.point.copy(_rap); AIM.dir.copy(_rad); AIM.target = S.t; }
function withRemote(gh, fn, aim) { if (REMOTE) return fn(); const S = swapIn(gh, aim), st = window.setTimeout, n = spells.length; REMOTE = true; REMOTE_H = gh.body; window.setTimeout = (f, ms, ...a) => st(() => { if (ghosts.has(gh.id)) withRemote(gh, () => f(...a), aim); }, ms);
  try { return fn(); } catch (e) { console.warn('remote', e); return false; } finally { window.setTimeout = st; REMOTE = false; REMOTE_H = null; for (let i = Math.max(0, n); i < spells.length; i++) { const sp = spells[i]; if (sp.rm) continue; sp.rm = 1; const u = sp.update; sp.update = function (dt) { return withRemote(gh, () => u.call(this, dt), aim); }; } swapOut(S, gh); } }
function withTarget(gh, fn) { const S = swapIn(gh, null); P.down = gh.hp <= 0 ? 1 : 0; TGT = gh; try { return fn(); } finally { TGT = null; swapOut(S, gh, true); } }
function withLock(fn) { const n = spells.length, w = WLOCK; WLOCK = true; try { return fn(); } finally { WLOCK = w; for (let i = n; i < spells.length; i++) { const sp = spells[i]; if (sp.lk) continue; sp.lk = 1; const u = sp.update; sp.update = function (dt) { const q = WLOCK; WLOCK = true; try { return u.call(this, dt); } finally { WLOCK = q; } }; } } }
/* 가장 가까운 사람을 노려요 (방장 기기에서 적마다) */
function nearestGhost(p) { let best = null, bd = P.down > 0 ? 1e9 : p.distanceTo(P.pos); for (const gh of ghosts.values()) if (gh.on && gh.hp > 0) { const d = p.distanceTo(gh.pos); if (d < bd) { bd = d; best = gh; } } return best; }
function sendCast(k, o, d, ex) { if (REMOTE) return; hearNoise(P.pos, k === 'zolt' ? 40 : 75); if (NET.guest) NET.ev('ns', n1(P.pos.x), n1(P.pos.z), k === 'zolt' ? 40 : 75); NET.ev('x', k, n2(castPw), n1(P.pos.x), n1(P.pos.y), n1(P.pos.z), n3(d.x), n3(d.y), n3(d.z), n1(AIM.point.x), n1(AIM.point.y), n1(AIM.point.z), ex ?? 0); }
const _GEN = new Set(['fire', 'blackhole', 'kon', 'aptdrop', 'sinkhole', 'cleave', 'sun', 'thunder', 'wind', 'earth', 'domain']);
function remoteCast(gh, a) { const [, k, pw, px, py, pz, dx, dy, dz, ax, ay, az, ex] = a, d = new THREE.Vector3(num(dx, 1), num(dy, 1), num(dz, 1)); if (d.lengthSq() < .3) return; d.normalize(); const aim = { p: new THREE.Vector3(num(ax, 900), num(ay, 900), num(az, 900)), d }; gh.pos.set(num(px, 4400), num(py, 4400), num(pz, 4400)); pvpHit(gh, k, d, aim.p);
  withRemote(gh, () => { castPw = clamp(+pw || 1, .5, k === 'domain' || k === 'blackhole' ? 3 : 2.2); for (const q in cd) cd[q] = 0;
    if (k === 'zolt') zoltraak(); else if (k === 'zoltc') zoltCharged(castPw); else if (k === 'cut') slashSwing(d, 1, ex && ex !== 9 ? +ex : null); else if (k === 'cleave') { cutAng = ex ? +ex : null; castCleave(); } else if (_GEN.has(k)) CASTERS[k]();
    else if (k === 'barrier') { castPose('barrier'); sfx.beam(); shockRing(P.pos.clone().setY(heightAt(P.pos.x, P.pos.z)), 8, 0x9fe8ff); if (gh.bar) scene.remove(gh.bar); gh.bar = new THREE.Mesh(new THREE.IcosahedronGeometry(2.1, 2), new THREE.MeshBasicMaterial({ map: hexTex, color: 0x9fe8ff, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false })); gh.barT = 4.5; scene.add(gh.bar); }
    else { castPose(k); burst(_t1.copy(P.pos).add(_v.set(0, 1.4, 0)), 60, 14, gh.col, .8); shockRing(P.pos.clone().setY(heightAt(P.pos.x, P.pos.z)), 14, gh.col); } }, aim); }
/* 받은 세상 변화 적용. silent: 늦게 들어왔을 때 연출 없이 결과만 */
function applyWorld(a, silent) { const k = a[0]; applying = true; quiet++; try {
    if (k === 'k') { const at = _aw.set(num(a[1], 4400), 0, num(a[2], 4400)); if (CAVE.on !== (at.x > 2000) || SPACE.on) return; crater(at, clamp(+a[3] || 1, .5, 60), num(a[4], 20), silent ? false : !!a[5], +a[6] || 0, a[7] === undefined ? 1 : num(a[7], 3)); return; }
    if (k === 'g') { const x = clamp(+a[1] || 0, -40, 40), z = clamp(+a[2] || 0, -40, 40), sd = a[3] | 0; if (silent) { sealLand(x, z, sd); for (const b of buildings) sealShift(b, x, z, sd); killTrees(_aw.set(x, 0, z), 126); } else sealCast(x, z, sd, false); return; }
    const b = bIndex(a[1]); if (!b) return;
    if (k === 's') { const now = !!a[6]; if (silent) { if (now) { buildings.splice(buildings.indexOf(b), 1); scene.remove(b); } return; } const at = _aw.set(num(a[2]), num(a[3]), num(a[4])).clone(); if (now) b.userData.felled = 1; withLock(() => shatter(b, at, clamp(+a[5] || 10, -30, 90), now)); if (!now) { const C = crackFX.find((c) => c.b === b); if (C) C.rm = 1; } }
    else if (k === 'c') { const d = new THREE.Vector3(num(a[3], 1), 0, num(a[4], 1)); if (silent) { const n = spells.length, h = hitstop; cutBuilding(b, num(a[2]), d, { fall: 1 }); spells.length = n; hitstop = h; for (const c of [...scene.children]) if (c.userData.slab) scene.remove(c); } else withLock(() => cutBuilding(b, num(a[2]), d, { fall: !!a[5], all: false })); }
    else if (k === 'v') { if (silent) { buildings.splice(buildings.indexOf(b), 1); scene.remove(b); } else withLock(() => splitBuilding(b, [new THREE.Vector3(num(a[2]), 0, num(a[3]))], new THREE.Vector3(num(a[4], 1), 0, num(a[5], 1)))); }
  } catch (e) { console.warn('world', e); } finally { quiet--; applying = false; } }
const _aw = new THREE.Vector3();
function netEvent(id, a) { if (!Array.isArray(a) || !a.length) return; const gh = ghosts.get(id) || [...ghosts.values()][0], k = a[0]; if (!gh) return; const hostSide = LINK.mode === 'host', eOf = (i) => enemies.find((e) => e.id === i);
  if (k === 'gb') { gasBlast(num(a[1]), num(a[2]), clamp(a[3] | 0, 0, 3), false); return; }
  if (k === 'pn') { prismNuke(new THREE.Vector3(num(a[1]), num(a[2], 400), num(a[3])), clamp(+a[4] || 0, -70, 70), clamp(+a[5] || 0, -70, 70), false); return; }
  if (k === 's' || k === 'c' || k === 'v' || k === 'k' || k === 'g') { applyWorld(a); if (hostSide) logWorld(a); return; }
  if (k === 'x') { remoteCast(gh, a); return; }
  if (k === 'dr') { const pts = (a[2] || []).slice(0, 60).map((p) => new THREE.Vector3(num(p[0], 4400), num(p[1], 4400), num(p[2], 4400))); if (pts.length > 1) withRemote(gh, () => { slashSwing(_v.copy(pts[pts.length >> 1]).sub(P.pos).normalize().clone(), 1, num(a[3], 7)); slashFlight(pts.map((p) => P.pos.clone().add(_v.set(0, 1.4, 0)).lerp(p, Math.min(.5, 4 / Math.max(4, p.distanceTo(P.pos))))), pts, clamp(+a[1] || 1, .5, 2.5)); }); if (netMode === 'pvp' && pts.some((p) => p.distanceTo(P.pos) < 3.4)) hurtPlayer(20, _v.copy(P.pos).sub(gh.pos), 1); return; }
  if (k === 'ek') { const e = eOf(a[1]); if (e) { applying = true; try { slashEnemy(e, new THREE.Vector3(num(a[2], 1), num(a[3], 1), num(a[4], 1)), new THREE.Vector3(num(a[5], 1), num(a[6], 1), num(a[7], 1)), 1); } finally { applying = false; } } return; }
  if (k === 'ex') { const e = eOf(a[1]); if (e) { applying = true; try { killEnemy(e); } finally { applying = false; } } return; }
  if (k === 'eh') { const e = eOf(a[1]); if (hostSide && e) hitEnemy(e, !!a[2], _aw.set(num(a[3], 4400), num(a[4], 4400), num(a[5], 4400)).clone()); return; }
  if (k === 'ns') { if (hostSide) hearNoise(_aw.set(num(a[1]), 1, num(a[2])).clone(), clamp(+a[3] || 40, 0, 90)); return; }
  if (k === 'hu') { const v = a[2] ? new THREE.Vector3(num(a[2][0], 60), num(a[2][1], 60), num(a[2][2], 60)) : null; hurtPlayer(clamp(+a[1] || 0, 0, 60), v, clamp(+a[3] || .5, 0, 2)); return; }
  if (k === 'md') { netMode = a[1] === 'pvp' ? 'pvp' : 'coop'; say(netMode === 'pvp' ? '⚔️ 대전 — 서로의 마법에 맞아요' : '🤝 협동 — 같이 하늘을 지켜요', '#ffe9a8'); $('netmode').textContent = netMode === 'pvp' ? '⚔️ 대전 중 · 협동으로' : '🤝 협동 중 · 대전으로'; netHud(); return; }
  if (hostSide) { if (k === 'wt') { if (a[1] === 'cave' && STAGE.phase === 'horde') caveEnter(); else if (a[1] === 'king' && CAVE.on) kingWorldEnter(); else if (a[1] === 'clear' && KW.gate) kingGateUse(); else if (a[1] === 'space' && canSpace()) spaceEnter(); else if (a[1] === 'earth' && SPACE.on && !SPACE.dead && !SPACE.eat) spaceLeave(true); else if (a[1] === 'eat') eatEarth(); else if (a[1] === 'sgate' && SPACE.gate) spaceGateUse(); } return; }
  /* 아래는 친구 쪽(방장이 보낸 것) */
  if (k === 'rb') { const e = eOf(a[1]); if (e && !e.cast) { const from = new THREE.Vector3(...a[2].map((v) => num(v, 4400))), dir = new THREE.Vector3(...a[3].map((v) => num(v, 1))).normalize(); e.cast = { t: 0, from, dir, circ: makeCircle(from.clone().addScaledVector(dir, 1.8), dir, 1, 0xff4040), fired: false, beam: null, core: null }; const M = e.body.userData.motion; if (M) { M.castKey = 'fire'; M.castAt = performance.now() * .001; } } return; }
  if (k === 'ee') { applying = true; try { if (!SPACE.on) spaceEnter(); eatEarth(); } finally { applying = false; } return; }
  if (k === 'rc') { const e = eOf(a[1]); if (e && e.cast) cancelCast(e, true); return; }
  if (k === 'bo') { makeBolt(new THREE.Vector3(...a[1].map((v) => num(v, 4400))), !!a[3]); const b = bolts[bolts.length - 1]; b.v.set(...a[2].map((v) => num(v, 60))); b.vis = 1; return; }
  if (k === 'ba') { NET.acts.push(a); if (NET.acts.length > 4) NET.acts.shift(); return; }
  if (k === 'rs') { applying = true; try { WLOG.length = 0; reset(); } finally { applying = false; } return; } }
function netMsg(from, d) { const now = performance.now();
  if (d.full) { say('방이 가득 찼어요 (최대 3명)', '#ffc0b0'); LINK.leave(); return; }
  if (Array.isArray(d.w) && LINK.mode === 'guest') { if (d.first) { const g = ground.geometry; g.attributes.position.array.set(baseH); g.attributes.color.array.set(baseC); g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; clearEnemies(); applying = true; try { WORLD_SEED = (+(d.w[0] || [])[1] || WORLD_SEED) >>> 0; if (CAVE.on) caveExit(false); makeCity(); plantTrees(); } finally { applying = false; } } for (const a of d.w) if (a && a[0] !== 'sd') applyWorld(a, true); groundFull(); CITY.sync(); return; }
  if (Array.isArray(d.e)) { if (LINK.mode === 'host' && !LINK.isRoom) { if (d.to) { LINK.send({ f: from, e: d.e }, true, d.to); if (d.to !== LINK.id) return; } else { const re = d.e.filter((a) => a && !['eh', 'wt', 'ns'].includes(a[0])); if (re.length && ghosts.size > 1) LINK.send({ f: from, e: re }, true, null, from); } } for (const a of d.e.slice(0, 80)) netEvent(d.f || from, a); return; }
  if (Array.isArray(d.p)) ghostState(from, d.p, d.b, now); if (Array.isArray(d.r)) for (const q of d.r) if (Array.isArray(q) && q[0] !== LINK.id) ghostState(q[0] === 'h' ? from : q[0], q[1], q[2], now); if (Array.isArray(d.r) && LINK.mode === 'guest') { const ids = new Set(d.r.map((q) => (q[0] === 'h' ? from : q[0]))); for (const id of [...ghosts.keys()]) if (!ids.has(id) && id !== from) dropGhost(id); }
  if (d.h && LINK.mode === 'guest') followHost(d.h); }
function ghostState(id, p, b, now) { if (!Array.isArray(p) || typeof id !== 'string' || id.length > 70) return; let gh = ghosts.get(id); if (!gh) { if (ghosts.size >= 2) return; gh = addGhost(id); netHud(); } const t = +p[0] || 0, off = now - t; if (gh.off === null || off < gh.off || Math.abs(off - gh.off) > 1500) gh.off = off; else gh.off += (off - gh.off) * .01;
  gh.buf.push([t, num(p[1], 4400), num(p[2], 4400), num(p[3], 4400), num(p[4], 120), num(p[5], 120), num(p[6], 120), num(p[7], 20), num(p[8], 3)]); while (gh.buf.length > 20) gh.buf.shift(); gh.hp = clamp(+p[9] || 0, 0, 100); const fl = p[10] | 0; gh.on = !!(fl & 1); if ((fl & 2) && !gh.dash) gh.dash = 1; else if (!(fl & 2)) gh.dash = 0; gh.gr = !!(fl & 4); gh.rdy = !!(fl & 8); gh.boss = Array.isArray(b) ? { id: +b[0] || 0, dmg: Math.max(0, +b[1] || 0) } : null; syncOthers(); }
const ANG = (a, b, k) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * k; };
function updateNet(raw) { netN = (netN + 1) % 1e6; LINK.tick(); if (!ghosts.size) { outQ.length = 0; return; } const now = performance.now();
  if (outQ.length) { const L = outQ.splice(0, 60); LINK.send({ e: L }, true); }
  netT -= raw; if (netT <= 0) { netT = .066; const fl = (started ? 1 : 0) | (P.dash > 0 ? 2 : 0) | (P.grounded ? 4 : 0) | (slashWin ? 8 : 0), me = [Math.round(now), n2(P.pos.x), n2(P.pos.y), n2(P.pos.z), n1(P.vel.x), n1(P.vel.y), n1(P.vel.z), n2(P.face ?? 0), n2(P.pitch), P.down > 0 ? 0 : Math.round(P.hp), fl], mb = boss && myBoss && myBoss.id === boss.id ? [boss.id, Math.round(boss.dmg)] : 0;
    if (LINK.mode === 'host') { const r = [['h', me, mb]]; for (const g of ghosts.values()) if (g.last) r.push([g.id, g.last, g.boss ? [g.boss.id, g.boss.dmg] : 0]); const o = { r }; snapT -= .066; if (snapT <= 0) { snapT = enemies.length > 14 ? .16 : .095; o.h = hostSnap(); } LINK.send(o); } else LINK.send({ p: me, b: mb }); }
  for (const gh of ghosts.values()) { const B = gh.buf; if (B.length) { const l = B[B.length - 1]; gh.last = [Math.round(now), n2(gh.pos.x), n2(gh.pos.y), n2(gh.pos.z), n1(gh.vel.x), n1(gh.vel.y), n1(gh.vel.z), n2(gh.yawF ?? 0), n2(gh.pitch), gh.hp, (gh.on ? 1 : 0) | (gh.dash ? 2 : 0) | (gh.gr ? 4 : 0) | (gh.rdy ? 8 : 0)]; const T = now - gh.off - 105; let i = B.length - 1; while (i > 0 && B[i][0] > T) i--; const a = B[i], b = B[i + 1]; if (b) { const k = clamp((T - a[0]) / Math.max(1, b[0] - a[0]), 0, 1); _v.set(a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k); gh.vel.set(b[4], b[5], b[6]); gh.yawF = ANG(a[7], b[7], k); gh.pitch = b[8]; } else { const ex = clamp((T - l[0]) / 1000, 0, .22); _v.set(l[1] + l[4] * ex, l[2] + l[5] * ex, l[3] + l[6] * ex); gh.vel.set(l[4], l[5], l[6]); gh.yawF = l[7]; gh.pitch = l[8]; }
      if (gh.pos.distanceTo(_v) > 40) gh.pos.copy(_v); else gh.pos.lerp(_v, Math.min(1, raw * 22)); gh.yaw = Math.atan2(-Math.sin(gh.yawF), -Math.cos(gh.yawF)); }
    const here = gh.on && (gh.pos.x > 2000) === CAVE.on && (gh.pos.y > 2000) === SPACE.on; gh.g.visible = here; gh.g.position.copy(gh.pos); gh.g.rotation.y = gh.yawF || 0; const hs = Math.hypot(gh.vel.x, gh.vel.z), alt = here ? gh.pos.y - supportH(gh.pos.x, gh.pos.z, gh.pos.y) : 0; gh.body.userData.alt = gh.alt = alt; const lean = alt > 2.5 ? clamp((hs - 18) / 40, 0, 1) * 1.05 : 0; gh.tilt.rotation.x += (lean - gh.tilt.rotation.x) * Math.min(1, raw * 8); const M = gh.body.userData.motion, a = M ? now * .001 - M.castAt : 9; if (M) M.ready = gh.rdy ? 1 : 0; if (gh.blade) gh.blade.visible = gh.rdy || (M && M.castKey === 'bigslash' && a < .85);
    if (gh.hp <= 0) gh.tilt.rotation.x = 1.45; if (here && gh.dash === 1) { gh.dash = 2; ACT.boom(_t1.copy(gh.pos).add(_v.set(0, 1.2, 0)), hs > 2 ? _t2.copy(gh.vel).normalize() : _t2.set(Math.sin(gh.yawF), 0, Math.cos(gh.yawF)), 1); }
    if (here && hs > 30 && Math.random() < .5) spark(_t1.copy(gh.pos).add(_v.set(rnd(-.5, .5), rnd(.4, 2), rnd(-.5, .5))), _v2.copy(gh.vel).multiplyScalar(-.3), GHOST_COLS[gh.i], .4, 0);
    if (gh.hpD !== gh.hp) { gh.hpD = gh.hp; drawTag(gh); } const cdist = camera.position.distanceTo(gh.pos); gh.tag.scale.set(4.4, 1.24, 1).multiplyScalar(clamp(cdist / 16, .8, 9));
    if (gh.bar) { gh.barT -= raw; gh.bar.position.copy(gh.pos).add(_v.set(0, 1.2, 0)); gh.bar.rotation.y += raw; gh.bar.material.opacity = Math.min(.5, gh.barT * .3); if (gh.barT <= 0) { scene.remove(gh.bar); gh.bar.geometry.dispose(); gh.bar.material.dispose(); gh.bar = null; } } }
  if (boss && boss.phase === 'fight') { const hp = bossHP(); if (hp !== boss.hpS) { boss.hpS = hp; bossHud(); bossMile(); } } }
function hostSnap() { const B = boss, h = { ph: CAVE.on ? 'cave' : SPACE.on ? 'space' : STAGE.phase, sd: SPACE.on && SPACE.dead && SPACE.gate ? 1 : 0, w: STAGE.world, q: STAGE.qn || 5 }; if (CAVE.hole) h.o = [n1(CAVE.hole.p.x), n1(CAVE.hole.p.y), n1(CAVE.hole.p.z)]; if (KW.gate) h.g = [n1(KW.gate.p.x), n1(KW.gate.p.y), n1(KW.gate.p.z)];
  if (B && B.phase !== 'die') { const g = B.g.position; h.b = [B.id, B.kind, BOSS_MAX, n1(g.x), n1(g.y), n1(g.z), n2(B.ak ? B.ak.yaw : B.fx ? B.fx.yaw : B.g.rotation.y), n1(BT.x), n1(BT.y), n1(BT.z), B.sense ? (B.sense.vis ? 1 : 0) : 1, B.phase === 'fight' ? 1 : 0]; }
  h.e = enemies.filter((e) => e.rival).slice(0, 40).map((e) => { const p = e.s.position; return [e.id, n1(p.x), n1(p.y), n1(p.z), n1(e.face || 0), e.st === 'attack' ? 2 : e.aw > .3 ? 1 : 0, e.hp, e.fly ? 1 : 0, e.horde ? 1 : 0]; }); return h; }
/* 친구 쪽: 방장의 단계·보스·적을 그대로 따라가요 */
function followHost(h) { applying = true; try {
    STAGE.qn = clamp(h.q | 0, 1, 40); if (h.w && h.w !== STAGE.world) { if (h.w > STAGE.world && h.ph === "legion" && started) { if (KW.gate) scene.remove(KW.gate.g); KW.gate = null; KW.on = false; stageCaveClear(); } STAGE.world = clamp(h.w | 0, 1, 999); }
    const cur = CAVE.on ? 'cave' : SPACE.on ? 'space' : STAGE.phase; if (h.ph !== cur && SPACE.on) { const d = SPACE.dead; if (d && h.ph === 'cave') { SPACE.ph = 'horde'; spaceLeave(false); if (!TINY.night) setNight(); } else spaceLeave(true); } if (h.ph === 'space') { if (!SPACE.on) { if (CAVE.on) caveExit(false); spaceEnter(); } if (h.sd && !SPACE.dead && !SPACE.eat) spaceDeadNow(); } else if (h.ph !== cur && h.ph !== STAGE.phase) { if (cur === 'cave' && h.ph !== 'king') caveExit(false); if (h.ph === 'cave') { STAGE.phase = 'horde'; caveEnter(); } else if (h.ph === 'king') kingWorldEnter(); else { if (KW.on) KW.on = false; if (KW.gate) { scene.remove(KW.gate.g); KW.gate = null; } STAGE.phase = h.ph; if (h.ph === 'fox' || h.ph === 'horde') setNight(); else setDay(); if (h.ph !== 'horde' && CAVE.hole) { scene.remove(CAVE.hole.g); CAVE.hole = null; } } }
    NET.hole = Array.isArray(h.o) ? h.o : null; if (Array.isArray(h.g) && KW.on && !KW.gate) { kingWorldGate(new THREE.Vector3(...h.g)); }
    const b = h.b; if (Array.isArray(b)) { if (!boss) { if (h.ph === cur || h.ph !== 'cave') { summonBoss(+b[0], String(b[1])); NET.acts.length = 0; } } else if (boss.id !== +b[0] && boss.phase !== 'die') { removeBoss(); } if (boss && boss.id === +b[0]) { BOSS_MAX = clamp(+b[2] || 1000, 100, 9999); NET.bpos = [num(b[3]), num(b[4], 900), num(b[5]), num(b[6], 20)]; NET.bt.set(num(b[7]), num(b[8], 400), num(b[9])); NET.vis = !!b[10]; if (b[11] && boss.phase === 'enter' && boss.t < 60 && boss.kind !== 'golem' && boss.kind !== 'mech') { } } } else if (boss && boss.phase !== 'die' && boss.phase !== 'enter') bossDie();
    for (const e of [...enemies]) if (!e.pup) { cancelCast(e, false); enemies.splice(enemies.indexOf(e), 1); scene.remove(e.s, e.h); }
    const seen = new Set(); for (const q of (h.e || []).slice(0, 40)) { const id = q[0] | 0; seen.add(id); let e = enemies.find((x) => x.id === id); if (!e) { spawnRivalAt(num(q[1]), num(q[3])); e = enemies[enemies.length - 1]; e.id = id; e.pup = 1; e.s.position.set(num(q[1]), num(q[2], 4400), num(q[3])); e.np = new THREE.Vector3(); e.horde = q[8] ? 1 : 0; } e.np.set(num(q[1]), num(q[2], 4400), num(q[3])); e.nf = num(q[4], 20); e.st = q[5] === 2 ? 'attack' : 'patrol'; e.aw = q[5] ? .6 : 0; e.hp = +q[6] || 1; e.flyN = !!q[7]; }
    for (const e of [...enemies]) if (e.pup && !seen.has(e.id)) { e.miss = (e.miss || 0) + 1; if (e.miss > 3) killEnemy(e, true); } else e.miss = 0;
  } catch (e) { console.warn('follow', e); } finally { applying = false; } }
function updatePuppet(e, dt, t) { const p = e.s.position; if (p.distanceTo(e.np) > 30) p.copy(e.np); else p.lerp(e.np, Math.min(1, dt * 9)); if (e.flyN) e.s.rotation.x += dt * 9; else { e.s.rotation.x = 0; e.face = ANG(e.face || 0, e.nf, Math.min(1, dt * 9)); e.s.rotation.y = e.face; } e.ind.visible = e.aw > .3 || e.st === 'attack'; e.ind.material.map = e.st === 'attack' ? indTex.x : indTex.q; if (e.cast) { const w = WLOCK; WLOCK = true; const hp = P.hp; REMOTE = true; try { updateRivalBeam(e, dt); } finally { REMOTE = false; WLOCK = w; } } }
function fixBoss(dt) { const B = boss, n = NET.bpos; if (!B || !n || B.phase !== 'fight') return; const g = B.g.position, d = Math.hypot(g.x - n[0], g.z - n[2]); if (d > 70) g.set(n[0], n[1], n[2]); else if (!(B.fx && B.fx.air)) { const k = Math.min(1, dt * (d > 14 ? 3.5 : 1.8)); g.x += (n[0] - g.x) * k; g.z += (n[2] - g.z) * k; } const y = ANG(B.g.rotation.y, n[3], Math.min(1, dt * 3)); if (B.ak) B.ak.yaw = y; else if (B.fx) { if (!B.fx.air) B.fx.yaw = y; } else B.yaw = y; }
function soloAgain() { for (const id of [...ghosts.keys()]) dropGhost(id); for (const e of enemies) if (e.pup) { e.pup = 0; e.base.copy(e.s.position); e.tgt = randWay(); e.st = 'search'; e.last.copy(P.pos); } if (started && !boss && !enemies.length && STAGE.phase === 'legion') spawnRivals(5); if (started && !boss && (STAGE.phase === 'boss' || STAGE.phase === 'fox')) summonBoss(Date.now(), STAGE.phase === 'fox' ? 'fox' : stageBossKind()); NET.acts.length = 0; }
/* 보스 공격: 방장이 고른 이름·씨앗을 보내면 친구 쪽도 같은 공격을 같은 자리에 해요 */
function bossDo(name, arg) { const seed = (Math.random() * 1e9) | 0; NET.ev('ba', name, seed, [n1(BT.x), n1(BT.y), n1(BT.z)], arg ?? 0); return withSeed(seed, () => BACT[name](boss, arg)); }
const BACT = { zolt: (B) => bossZolt(B), slam: (B) => bossSlam(B), swipe: (B) => bossSwipe(B), leap: (B) => bossLeap(B), sun: (B) => bossSunThrow(B), summon: (B) => bossSummon(B), grab: (B) => bossGrab(B), hunt: (B, id) => { const bl = bIndex(id); return bl ? bossHunt(B, bl) : null; }, fmir: (B) => foxMirror(B), fpou: (B) => foxPounce(B), ffir: (B) => foxFire(B),
  call: (B) => { B.ak.act = { type: 'call', t: 0 }; sfx.antCry(0, .32); say(ARMY.kills ? '🐜 개미왕이 군대를 또 부른다!' : '🐜 개미왕이 군대를 부른다 — 땅속에서 개미 떼가 올라온다!', '#ffb070'); }, stomp: (B) => { const p = BT.clone(); p.y = heightAt(p.x, p.z); if (B.ak.mark) akUnmark(B); B.ak.mark = akMark(p, 12); B.ak.act = { type: 'stomp', t: 0, p }; }, charge: (B) => { B.ak.act = { type: 'charge', t: 0 }; say('👑 개미왕이 돌진한다!', '#ffb080'); }, spit: (B) => { B.ak.act = { type: 'spit', t: 0 }; } };
function guestAct(B) { const a = NET.acts.shift(); if (!a || !BACT[a[1]]) return undefined; if (Array.isArray(a[3])) BT.set(num(a[3][0]), num(a[3][1], 400), num(a[3][2])); try { return withSeed(a[2] >>> 0, () => BACT[a[1]](B, a[4])); } catch (e) { return null; } }
function runBoss(dt) { if (!NET.guest) { updateBoss(dt); return; } withLock(() => updateBoss(dt)); fixBoss(dt); }

/* ---------- 👥 친구 초대: 버튼 한 번 → 방이 생기고 링크 보내기 창이 바로 떠요 ---------- */
const PUBLIC_URL = 'https://aa7230-max.github.io/potmulation/';
const bindNet = () => {}, joinRoom = (c) => LINK.join(c), hostRoom = () => LINK.host();
function inviteUrl(code) { const here = location.protocol.startsWith('http') && (location.hostname.endsWith('github.io') || location.hostname === 'localhost') ? location.origin + location.pathname : PUBLIC_URL; return `${here}?room=${code}`; }
function showInvite(code) { $('invp').style.display = 'flex'; $('invcode').textContent = code; $('invurl').value = inviteUrl(code); $('invshare').disabled = false; netHud(); shareInvite(true); }
async function shareInvite(auto) { const u = $('invurl').value; if (!u) return; try { if (navigator.share && isTouch) { await navigator.share({ title: '팟뮤레이션', text: '같이 하늘을 지키자! 링크를 열면 바로 내 방이야', url: u }); return; } } catch (e) { if (e && e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(u); say('📋 초대 링크를 복사했어요. 친구에게 붙여 보내요', '#9ff0ff'); } catch (e) { if (!auto) { $('invurl').focus(); $('invurl').select(); } } }
function openInvite() { sfx.init(); if (LINK.isRoom) { say('이 화면을 함께 보는 사람과 자동으로 같이 해요', '#9ff0ff'); return; } const p = $('invp'); if (LINK.mode === 'off') { p.style.display = 'flex'; $('invst').textContent = '방을 만드는 중…'; $('invshare').disabled = true; LINK.host(); } else if (LINK.mode === 'guest') say('친구 방에서 같이 하고 있어요', '#9ff0ff'); else p.style.display = p.style.display === 'flex' ? 'none' : 'flex'; }
function setupInviteUi() {
  $('inv').onclick = (e) => { e.stopPropagation(); openInvite(); }; $('invshare').onclick = () => shareInvite(false);
  $('invjoin').onclick = () => { const c = $('invin').value; if (c) { LINK.leave(); $('invp').style.display = 'none'; LINK.join(c); } };
  $('netmode').onclick = () => { if (LINK.mode === 'guest') { say('방장만 바꿀 수 있어요', '#cfd8e8'); return; } netMode = netMode === 'pvp' ? 'coop' : 'pvp'; $('netmode').textContent = netMode === 'pvp' ? '⚔️ 대전 중 · 협동으로' : '🤝 협동 중 · 대전으로'; NET.ev('md', netMode); netHud(); };
  $('invclose').onclick = () => ($('invp').style.display = 'none');
  const q = new URLSearchParams(location.search).get('room'); if (q) { $('invin').value = q; const b = document.querySelector('#start [data-mode="integrated"]'), f = document.querySelector('#start [data-mode="friend"]'); if (b) b.textContent = '친구 방으로 들어가기'; if (f) f.style.display = 'none'; LINK.join(q); }   // 링크를 열자마자 연결을 시작해요
}
function pvpHit(gh, k, d, a) {   // 대전 모드: 친구 마법이 나한테 닿았는지 내 기기에서 판정
  if (netMode !== 'pvp' || P.down > 0) return; const o = _t2.copy(gh.pos).add(_v.set(0, 1.4, 0)).clone();
  if (k === 'cut') { const rel = _t1.copy(P.pos).sub(gh.pos), L = rel.length(); if (L < 6.5 && rel.dot(d) / L > .2) { hurtPlayer(16, _v.copy(d), .9); say('🗡️ 친구의 칼에 베였다!', '#ff9a7a'); } return; }
  if (k === 'zolt' || k === 'zoltc' || k === 'cleave') { const rel = _t1.copy(P.pos).sub(o), al = rel.dot(d), len = k === 'cleave' ? 80 : 220; if (al > 0 && al < len) { const dist = rel.addScaledVector(d, -al); if ((k === 'cleave' ? Math.abs(dist.y) < 2.4 && Math.hypot(dist.x, dist.z) < 8 : dist.length() < (k === 'zolt' ? 2.6 : 5))) setTimeout(() => { hurtPlayer(k === 'zolt' ? 14 : k === 'zoltc' ? 35 : 24, _v.copy(d), 1); say(k === 'cleave' ? '🗡️ 친구의 검기!' : '💥 친구의 폭발 빔!', '#ff9a7a'); }, k === 'cleave' ? al * 10 : 120); } return; }
  const s = SK[k]; if (!s || !s.dmg) return; const R = Math.max(4, s.splash || 6), at = a.clone(); setTimeout(() => { if (P.pos.distanceTo(at) < R) { hurtPlayer(Math.min(40, s.dmg * .6), _v.copy(P.pos).sub(at), 1); say(`💥 친구의 ${s.kr}!`, '#ff9a7a'); } }, 600);
}

/* ---------- 5 🕳️ 싱크홀 — 땅 밑 차원이 찢어져 주변을 빨아들이고 사라져요 ---------- */
function makeRift(at, R) {
  const s = new THREE.Shape(), n = 24; for (let i = 0; i <= n; i++) { const a = i / n * 6.283, r = R * (i === n ? 1 : rnd(.68, 1.05)); i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(r, 0); }
  const geo = new THREE.ShapeGeometry(s); geo.rotateX(-Math.PI / 2);
  const g = new THREE.Group(), glow = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xb070ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })), v = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x020004 }));
  glow.scale.setScalar(1.2); v.position.y = .08; if (REAL) REAL.k(v.material, 'void'); g.add(glow, v); g.position.copy(at); scene.add(g); g.userData = { glow, v, geo }; return g;
}
function castSink() {
  castPose('sinkhole'); say('🕳️ 싱크홀 — 차원 균열', '#c8b8ff'); sfx.hum();
  const at = aimPoint(100, 18), R = SK.sinkhole.splash * castPw; at.y = Math.max(at.y, WATER) + .3;
  const rift = makeRift(at, R); rift.scale.setScalar(.01);
  const victims = REMOTE ? [] : buildings.filter((b) => Math.hypot(b.position.x - at.x, b.position.z - at.z) < R + 3); victims.forEach((b) => b.userData.id && worldEv('s', b.userData.id, n1(at.x), n1(at.y), n1(at.z), 12, 1));
  victims.forEach((b) => buildings.splice(buildings.indexOf(b), 1));   // 빨려드는 동안 충돌·타격 대상에서 빼요
  let t = 0, step = 0;
  spells.push({ update(dt) {
    t += dt; const open = sstep(0, .6, t) * (t > 2.8 ? Math.max(0, 1 - (t - 2.8) / .35) : 1);
    rift.scale.setScalar(Math.max(.01, open)); rift.rotation.y += dt * .7; rift.userData.glow.material.opacity = .6 + .4 * Math.sin(t * 18);
    if (t < 2.8) {
      step += dt; if (step > .3) { step = 0; crater(_t1.set(at.x, 0, at.z), R * (.6 + t * .2), 1.6, false, 1); shake = Math.max(shake, .3); sfx.crumble(); }
      for (let i = victims.length - 1; i >= 0; i--) { const b = victims[i]; b.position.y -= dt * (8 + t * 12); b.scale.x *= 1 - dt * .5; b.scale.z *= 1 - dt * .5;
        b.position.x += (at.x - b.position.x) * dt * .8; b.position.z += (at.z - b.position.z) * dt * .8; b.rotation.y += dt;
        if (b.position.y + b.userData.h / 2 < at.y - 1) { scene.remove(b); victims.splice(i, 1); burst(_t1.set(b.position.x, at.y, b.position.z), 30, 10, 0xc9a8ff, .6, -4); } }
      for (const c of chunks) { const dx = at.x - c.p.x, dz = at.z - c.p.z, d = Math.hypot(dx, dz); if (d < R * 2) { c.rest = 0; c.held = 0;
        c.v.x += (dx / (d + .1) * 40 - dz / (d + .1) * 25) * dt; c.v.z += (dz / (d + .1) * 40 + dx / (d + .1) * 25) * dt; c.v.y -= 30 * dt;
        if (d < R * .55 && c.p.y < at.y + 1.5) c.dead = 1; } }
      for (const e of [...enemies]) { const d = e.s.position.distanceTo(at); if (d < R * 2.4) { e.pull = 1; e.fly = null; e.s.position.lerp(at, dt * 1.3); if (d < 4) killEnemy(e, true); } }
      if (Math.hypot(P.pos.x - at.x, P.pos.z - at.z) < R * 1.4) P.vel.add(_v.set(at.x - P.pos.x, 0, at.z - P.pos.z).normalize().multiplyScalar(dt * 14));
      for (let i = 0; i < 2; i++) { const a = rnd(0, 6.283), r = R * rnd(.8, 1.1); spark(_t1.set(at.x + Math.cos(a) * r, at.y + .3, at.z + Math.sin(a) * r), _v.set(-Math.cos(a) * 6, rnd(2, 8), -Math.sin(a) * 6), 0xc9a8ff, .6, 4); }
      if (Math.random() < .4) puff(_t1.set(at.x + rnd(-1, 1) * R, at.y + 1.5, at.z + rnd(-1, 1) * R), 6, 0x8f8778, 2);
    } else if (!this.done) { this.done = 1; victims.forEach((b) => scene.remove(b)); victims.length = 0;
      impact(3); shake = 1.2; sfx.boom(1.2); shockRing(at, R * 3, 0xc9a8ff); burst(at, 120, 20, 0xc9a8ff, 1);
      for (const e of enemies) e.pull = null; }
    if (t > 3.2) { scene.remove(rift); rift.userData.glow.material.dispose(); rift.userData.v.material.dispose(); rift.userData.geo.dispose(); return false; }
    return true; } });
}

/* ---------- 6 💀 영역해제 — 차원을 깨고 거대한 해골이 솟아 삼켜요 ---------- */
const REAPER = makeReaperKit({ THREE, REAL, isTouch, softTex, outline }); let reaper = null; const reaperPool = [];
const domR = (pw) => SK.domain.splash * (1 + (clamp(pw, 1, 3) - 1) * .62);   // 톡 55m · 끝까지 모으면 123m
const floorY = (x, z) => (SPACE.on ? P.pos.y - 16 : Math.max(heightAt(x, z), WATER));
/* ⭕ 모으는 동안: 커지는 붉은 원 = 진짜 공격 범위. 원 안의 적은 땅에서 솟은 뼈손에 붙잡혀 다쳐요 */
const DCH = { ring: null, wall: null, R: 0, hands: [], tk: 0, said: 0 };
const ringMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: 0 }, m: { value: 55 } }, vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'uniform float t,k,m;varying vec2 u;float seg(float a,float n,float w){return smoothstep(w,0.,abs(fract(a*n)-.5));}void main(){float r=length(u),a=atan(u.y,u.x)/6.2832;if(r>1.)discard;float e=smoothstep(.012,0.,abs(r-.985))*1.6+smoothstep(.10,0.,1.-r)*.30;e+=smoothstep(.006,0.,abs(r-.86))*.8+step(.87,r)*step(r,.97)*seg(a+t*.02,36.,.12)*.55;e+=smoothstep(.005,0.,abs(r-.52))*.6+step(.53,r)*step(r,.60)*seg(a-t*.04,20.,.16)*.4;float d=r*m,w=fract(d/14.-t*.9);e+=smoothstep(.035,0.,abs(w-.5))*.38*exp(-d*.014)+smoothstep(.02,0.,abs(fract(a*24.)-.5))*.25*exp(-d*.03)+.05;gl_FragColor=vec4(vec3(1.,.07,.04)*e*k*1.5,1.);}' });
/* 범위 끝에 솟는 붉은 장막: 건물 너머로도 어디까지 삼키는지 보여요 */
const wallMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float t,k;varying vec2 u;float h(float x){return fract(sin(x*91.7)*4375.5);}void main(){float c=u.x*90.,i=floor(c),f=fract(c);float s=h(i),y=u.y/(.45+.55*s*(.75+.25*sin(t*3.+s*20.)));float e=smoothstep(1.,0.,y);e*=e*(.25+.75*smoothstep(.5,.1,abs(f-.5)));e+=smoothstep(.02,0.,u.y)*.8;gl_FragColor=vec4(vec3(1.,.08,.04)*e*k*.8,1.);}' });
const wallGeo = new THREE.CylinderGeometry(1, 1, 1, 72, 1, true).translate(0, .5, 0); function domWall(at) { const m = new THREE.Mesh(wallGeo, wallMat()); m.position.copy(at); m.renderOrder = 6; m.frustumCulled = false; scene.add(m); return m; }
function boneHand(x, y, z, s, life) { let h = DCH.hands.find((q) => q.t > q.life); if (!h) { if (DCH.hands.length >= (isTouch ? 10 : 16)) return; h = { m: REAPER.lone(), t: 99, life: 0 }; scene.add(h.m); DCH.hands.push(h); } h.t = 0; h.life = life; h.s = s; h.p = new THREE.Vector3(x, y, z); h.a = rnd(0, 6.28); h.m.visible = true; h.m.scale.setScalar(s); }
function tickBoneHands(dt) { for (const h of DCH.hands) { if (h.t > h.life) { h.m.visible = false; continue; } h.t += dt; const k = sstep(0, .22, h.t) * (1 - sstep(h.life - .35, h.life, h.t)); h.m.position.copy(h.p); h.m.position.y += (k - 1) * h.s * 2.6 + k * h.s * .4; h.m.rotation.set(-.25 + Math.sin(h.t * 9) * .08, h.a, Math.sin(h.t * 7) * .12); } }
function domainCharge(raw) { const pw = 1 + Math.min(2, skc.t / 1.5), at = _dc.set(P.pos.x, floorY(P.pos.x, P.pos.z) + .5, P.pos.z), full = pw >= 3; if (skc.t < .16) return;
  if (!DCH.ring) { DCH.ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), ringMat()); DCH.ring.renderOrder = 6; DCH.ring.frustumCulled = false; scene.add(DCH.ring); DCH.wall = domWall(at); DCH.R = 6; DCH.tk = .3; DCH.said = 0; sfx.hum(); }
  DCH.R += (domR(pw) - DCH.R) * Math.min(1, raw * 6); DCH.ring.position.copy(at); if (!SPACE.on) DCH.ring.position.y += 1.2; DCH.ring.scale.setScalar(DCH.R); DCH.ring.material.uniforms.m.value = DCH.R; DCH.wall.position.copy(at); if (SPACE.on) DCH.wall.position.y -= 40; else DCH.wall.position.y -= 3; DCH.wall.scale.set(DCH.R, SPACE.on ? 90 : 26 + 22 * (pw - 1), DCH.R); DCH.wall.material.uniforms.t.value += raw; DCH.wall.material.uniforms.k.value = Math.min(1, skc.t); if ((DCH.lb = (DCH.lb || 0) - raw) < 0) { DCH.lb = .1; $('skmn').textContent = `${Math.round(domR(pw))}m`; } DCH.ring.material.uniforms.t.value += raw; DCH.ring.material.uniforms.k.value = Math.min(1, skc.t * 1.5) * (full ? 1.15 + Math.sin(skc.t * 14) * .12 : .85); darkTarget = Math.max(darkTarget, .35 + .4 * (pw - 1) / 2); shake = Math.max(shake, .05 + .09 * (pw - 1));
  if (full && !DCH.said) { DCH.said = 1; if (SPACE.on && SPACE.aimEarth()) say('💀🌍 놓으면 해골이 지구를 삼켜요', '#ff6a5a'); else say('💀 결계가 다 펼쳐졌다', '#ff8a7a'); }
  DCH.tk -= raw; if (DCH.tk > 0) return; DCH.tk = .3; const L = enemies.filter((e) => !e.fly && Math.hypot(e.s.position.x - at.x, e.s.position.z - at.z) < DCH.R && (!SPACE.on || e.s.position.distanceTo(P.pos) < DCH.R)).sort((a, b) => (a.dcT || 0) - (b.dcT || 0)).slice(0, 4);
  for (const e of L) { e.dcT = time; const q = e.s.position; boneHand(q.x, q.y - 1.6, q.z, rnd(1.5, 2.1), 1.3); burst(q, 16, 8, 0xff3030, .5); if (e.pup) { hitEnemy(e, false, q.clone().add(_v.set(0, -4, 0))); continue; } e.hp -= 1.5; if (e.cast) cancelCast(e, false); e.pull = 1; setTimeout(() => { if (e.pull === 1 && !domainOn) e.pull = null; }, 900); if (e.hp <= 0) killEnemy(e); }
  for (let i = L.length; i < 3; i++) { const a = rnd(0, 6.283), r = DCH.R * Math.sqrt(rnd(.05, .9)), x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r; if (!SPACE.on && !inBld(x, z)) boneHand(x, floorY(x, z), z, rnd(1.4, 3.2), 1.2); }
  if (boss && boss.phase === 'fight' && !SPACE.on && Math.hypot(boss.g.position.x - at.x, boss.g.position.z - at.z) < DCH.R + 8) { const p = boss.g.position; boneHand(p.x + rnd(-6, 6), floorY(p.x, p.z), p.z + rnd(-6, 6), rnd(5, 7), 1.4); bossHit(4, _t1.set(p.x, floorY(p.x, p.z) + 6, p.z), 'cut'); } }
const _dc = new THREE.Vector3(); function domainChargeOff() { if (DCH.ring) { killMesh(DCH.ring); DCH.ring = null; scene.remove(DCH.wall); DCH.wall.material.dispose(); DCH.wall = null; $('skmn').textContent = SK[curSkill].kr; } }

function castDomain() {   /* 손이 먼저 땅을 뚫고 나오고 → 해골이 몸을 일으켜 울부짖고 → 두 손으로 번갈아 움켜 입에 넣고 → 입을 쩍 벌려 결계를 통째로 삼켜요 */
  const own = !REMOTE, pw = clamp(castPw, 1, 3); if (own && SPACE.on && !FIN.on && pw > 2.4 && SPACE.aimEarth()) { eatEarth(); return; }
  castPose('domain'); say(pw > 2.4 ? '💀 영역해제 — 전부 삼켜라' : '💀 영역해제', '#ff4040'); sfx.domain(); const R = domR(pw), S = 11 + (pw - 1) * 4.2;
  const fwd = aimDir().setY(0).normalize(), at = P.pos.clone(); at.y = floorY(at.x, at.z) + .3; const D = 30 + S * 2.5, sp = at.clone().addScaledVector(fwd, D); sp.y = floorY(sp.x, sp.z); const side = new THREE.Vector3(-fwd.z, 0, fwd.x), face = fwd.clone().negate();   // side = 해골이 볼 때 오른손 쪽
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), ringMat()); ring.position.copy(at); ring.position.y += SPACE.on ? 0 : 1.4; ring.renderOrder = 6; ring.frustumCulled = false; scene.add(ring); const wall = domWall(at); ring.material.uniforms.m.value = R;
  const rp = reaperPool.pop() || REAPER.make(), g = rp.g, H = rp.head; g.scale.setScalar(S); g.position.set(sp.x, sp.y - S * 6, sp.z); g.rotation.set(0, Math.atan2(face.x, face.z), 0); H.position.set(0, 0, 0); H.rotation.set(0, 0, 0); rp.open(0); rp.glare(.2); scene.add(g); if (own) { const dc = cd.domain; for (const k of Object.keys(cd)) cd[k] = 0; cd.domain = Math.max(dc, 10); }   // 다른 스킬은 풀려도 영역해제 쿨타임은 그대로
  const DOWN = new THREE.Vector3(0, -1, 0), mouth = new THREE.Vector3(), w = [new THREE.Vector3(), new THREE.Vector3()], tgt = [null, null], tp = [new THREE.Vector3(), new THREE.Vector3()], rest = (i, o) => o.copy(sp).addScaledVector(side, (i ? 1 : -1) * S * 3.0).addScaledVector(face, S * 1.6).setY(sp.y + S * .5); let t = 0, eatN = 0, brk = 0, chewT = 9; if (own) { screenShatter(); domainOn = 1; } impact(2); slowmo = Math.max(slowmo, .15);
  const pick = (i) => { let best = null, bs = -1; const test = (p, k, o) => { const d = Math.hypot(p.x - sp.x, p.z - sp.z), s = (p.x - sp.x) * side.x + (p.z - sp.z) * side.z; if (d > S * 6 + 14 || Math.hypot(p.x - at.x, p.z - at.z) > R * 1.15) return; const v = k + (s * (i ? 1 : -1) > 0 ? 2 : 0) + Math.random(); if (v > bs) { bs = v; best = o; } }; for (const e of enemies) test(e.s.position, 4, e); for (const b of buildings) if (!b.userData.cracking) test(b.position, Math.min(3, b.userData.h / 14), b); return best; };
  const grab = (i) => { const q = tgt[i], p = tp[i]; shake = Math.max(shake, .9); impact(1); sfx.crumble(); sfx.boom(.8); burst(p, 60, 20, 0xff4020, .6); for (let k = 0; k < 5; k++) puff(_t1.copy(p).add(_v.set(rnd(-5, 5), rnd(-1, 5), rnd(-5, 5))), rnd(5, 9), 0x3a302c, 1.6); if (!q) { crater(_t1.set(p.x, 0, p.z), S * .8, 2.4); return; } if (q.s) { if (enemies.includes(q)) { q.pull = 1; q.fly = null; q.inHand = i; } } else if (buildings.includes(q)) shatter(q, p.clone(), -10, true); };
  spells.push({ update(dt) {
    t += dt; const gr = Math.min(1, t * 1.6), u = ring.material.uniforms; u.t.value += dt; u.k.value = gr * (t > 5 ? Math.max(0, 1 - (t - 5) * 2.2) : .9); ring.scale.setScalar(R * gr); wall.scale.set(R * gr, 40 + 10 * pw, R * gr); wall.material.uniforms.t.value += dt; wall.material.uniforms.k.value = u.k.value; if (own) domainAmt = Math.min(1, t * 2) * (t > 5.1 ? Math.max(0, 1 - (t - 5.1) * 2.4) : 1);
    const rise = sstep(.45, 1.35, t), sink = sstep(4.75, 5.7, t), lunge = sstep(3.75, 4.12, t) * (1 - sstep(4.5, 4.9, t)); g.position.set(sp.x, sp.y + S * (-5.6 + rise * 7.25 - sink * 8.5), sp.z).addScaledVector(face, lunge * (D * .52)); g.position.y -= lunge * S * .55; g.rotation.x = .10 + lunge * .42 + Math.sin(t * 2.1) * .03; g.rotation.z = Math.sin(t * 1.3) * .05;
    if (!this.dug && t > .08) { this.dug = 1; for (const i of [0, 1]) { rest(i, _t1); crater(_t2.copy(_t1).setY(0), S * .8, 3); burst(_t1, 70, 24, 0xff5030, .8); for (let k = 0; k < 5; k++) puff(_t3.copy(_t1).add(_v.set(rnd(-5, 5), rnd(0, 4), rnd(-5, 5))), rnd(6, 11), 0x2e2826, 2.2); } shake = Math.max(shake, 1); sfx.boom(1.1); }
    if (!this.up && t > .55) { this.up = 1; crater(_t1.set(sp.x, 0, sp.z), S * 1.5, 5); shake = 1.5; sfx.boom(1.5); for (const b of [...buildings]) { const q = clamp(((b.position.x - at.x) * fwd.x + (b.position.z - at.z) * fwd.z) / D, .25, 1.15), dx = b.position.x - at.x - fwd.x * D * q, dz = b.position.z - at.z - fwd.z * D * q; if (Math.hypot(dx, dz) < S * (.5 + q * .9) + Math.min(b.userData.w, b.userData.d) * .4) shatter(b, _t3.copy(b.position).setY(sp.y + 4).addScaledVector(fwd, 6).clone(), 24, true); }   /* 몸을 일으키며 앞의 건물을 밀어 무너뜨려요 */ for (let k = 0; k < 12; k++) puff(_t3.copy(sp).add(_v.set(rnd(-S, S), rnd(0, 6), rnd(-S, S))), rnd(9, 16), k % 3 ? 0x1c1716 : 0x5a1a10, 3); }
    /* 머리: 두리번 → 포효 → 씹기 → 삼키기 */
    const roar = sstep(1.15, 1.45, t) * (1 - sstep(1.75, 1.95, t)); chewT += dt; const chew = chewT < .7 ? Math.abs(Math.sin(chewT * 13)) * .32 : 0; let o = .12 + roar * .85 + chew + (t > 2 && t < 3.6 ? .28 + .1 * Math.sin(t * 5) : 0); if (t > 3.6 && t < 4.16) o = .3 + sstep(3.6, 3.95, t) * .95; else if (t >= 4.16) o = Math.max(0, .12 * (1 - lunge)); rp.open(o); rp.glare(.4 + rise * .8 + roar * .9 + (t > 3.6 && t < 4.3 ? .8 : 0));
    H.rotation.set(-.12 - roar * .42 + (t > 3.6 && t < 4.16 ? -.3 : 0) + chew * .2, Math.sin(t * 1.7) * .16 * (1 - lunge), Math.sin(t * 2.6) * .10); if (roar > .5 && !this.roar) { this.roar = 1; shake = Math.max(shake, 1.3); fovPunch = Math.max(fovPunch, 8); sfx.quake ? sfx.quake() : sfx.boom(1.3); shockRing(sp, R * 1.3, 0xff2a20); if (REAL) REAL.light(mouth, 0xff3010, 1600, 130, .9); }
    g.updateMatrixWorld(true); H.localToWorld(mouth.set(0, -.62, .8));
    /* 손: 0.75초씩 번갈아 움켜쥐어 입으로 */
    for (const i of [0, 1]) { const T0 = 1.85 + i * .5, ph = (t - T0) / 1.0, cyc = Math.floor(ph), f = ph - cyc, A = w[i]; rest(i, _t1); _t1.y -= (1 - sstep(0, .3, t)) * S * 3; let fd = _t2.copy(face).multiplyScalar(.75).add(_v.set(0, -.5, 0)), pm = DOWN, gp = .15 + .25 * Math.sin(t * 6 + i * 2) ** 2;
      if (t > T0 && t < 3.65 && cyc < 2) { if (this['c' + i] !== cyc) { this['c' + i] = cyc; tgt[i] = pick(i); const q = tgt[i]; if (q) tp[i].copy(q.s ? q.s.position : q.position); else tp[i].copy(at).addScaledVector(side, (i ? 1 : -1) * rnd(8, 18)).addScaledVector(fwd, rnd(4, 14)).setY(at.y); if (q && !q.s) tp[i].y = Math.min(q.position.y + q.userData.h * .2, sp.y + S * 2.4); this['g' + i] = 0; }
        const q = tgt[i]; if (q && q.s && !this['g' + i]) tp[i].copy(q.s.position); if (f < .42) { const k = sstep(0, .42, f); _t1.lerp(_t3.copy(tp[i]).addScaledVector(fwd, S * .5).add(_v.set(0, S * (.5 + Math.sin(k * 3.14) * 1.1), 0)), k); gp = -.1; } else { if (!this['g' + i]) { this['g' + i] = 1; grab(i); } const k = sstep(.45, .85, f); _t1.copy(tp[i]).addScaledVector(fwd, S * .5).add(_v.set(0, S * .5, 0)).lerp(_t3.copy(mouth).addScaledVector(face, S * .75).add(_v.set(0, -S * .35, 0)), k); gp = f > .86 ? .3 : .95; if (k > .3) { fd = _t2.copy(fwd).multiplyScalar(.7).add(_v.set(0, .6, 0)); pm = fwd; }
          for (const c of chunks) { const d = c.p.distanceToSquared(A); if (d < S * S * 1.2 || c.hnd === i + 1) { c.hnd = i + 1; c.held = 1; c.rest = 0; c.p.lerp(A, Math.min(1, dt * 12)); if (f > .84) { c.hnd = 0; c.dead = 1; } } } if (q && q.s && enemies.includes(q)) { q.pull = 1; q.fly = null; q.s.position.copy(A); if (f > .84) killEnemy(q, true); } if (f > .84 && this['e' + i] !== cyc) { this['e' + i] = cyc; chewT = 0; sfx.crumble(); shake = Math.max(shake, .6); burst(mouth, 50, 18, 0xff3018, .6); eatN++; } } }
      if (t > 3.6 && t < 4.6) { _t1.copy(at).addScaledVector(side, (i ? 1 : -1) * S * 2.5).addScaledVector(fwd, S * .4); _t1.y = at.y + S * .4; gp = .55 * sstep(3.6, 4, t); }
      if (sink > 0) { rest(i, _t1); _t1.y -= sink * S * 5; } A.lerp(_t1, t < .1 ? 1 : Math.min(1, dt * 16)); rp.reach(i, A, fd, pm, gp); }
    /* 결계 안: 적은 끌려가고, 건물은 이어서 부서져요 */
    if (t > 1.3 && t < 4.16) { const pull = 1 + 2.5 * sstep(3.4, 4, t); for (const e of [...enemies]) { if (e.inHand !== undefined) continue; const d = e.s.position.distanceTo(at); if (d < R) { e.pull = 1; e.fly = null; e.s.position.lerp(mouth, dt * .55 * pull); if (e.s.position.distanceTo(mouth) < S * .8) killEnemy(e, true); } }
      if ((brk -= dt) < 0) { brk = t > 3.3 ? .07 : .2; const L = buildings.filter((b) => !b.userData.cracking && Math.hypot(b.position.x - at.x, b.position.z - at.z) < R * sstep(1.2, 3.6, t)); if (L.length) { const b = L[Math.floor(Math.random() * L.length)], p = b.position; if (!SPACE.on) boneHand(p.x + rnd(-1, 1) * b.userData.w * .7, floorY(p.x, p.z), p.z + rnd(-1, 1) * b.userData.d * .7, rnd(3, 5), 1.1); shatter(b, p.clone().add(_v.set(rnd(-3, 3), -4, rnd(-3, 3))), 16); } }
      for (const c of chunks) if (!c.hnd) { const d = c.p.distanceTo(mouth); if (d < R && t > 2.4) { c.held = 1; c.p.lerp(mouth, Math.min(1, dt * (.5 + 22 / (d + 6)) * pull)); if (d < S * .5) c.dead = 1; } }
      if (Math.random() < .8) { const a = rnd(0, 6.283), r = rnd(1, 2.6) * S; spark(_t1.copy(mouth).add(_v.set(Math.cos(a) * r, rnd(-.6, .6) * S, Math.sin(a) * r)), _v2.copy(mouth).sub(_t1).multiplyScalar(2), 0xff2a18, .5, 0); } }
    if (t >= 4.16 && !this.shut) { this.shut = 1; for (const c of chunks) if (c.held) { c.held = 0; c.hnd = 0; if (c.p.distanceTo(at) < R) c.dead = 1; } impact(4); shake = 2.2; slowmo = Math.max(slowmo, .25); sfx.boom(1.9); fovPunch = 16; shockRing(at, R * 1.25, 0xff2020); burst(mouth, 160, 34, 0xff3a1a, 1); if (REAL) REAL.light(at, 0xff3a18, 2600, R * 1.3, .8); crater(_t1.set(at.x + fwd.x * 14, 0, at.z + fwd.z * 14), Math.min(34, S * 1.7), 6);
      for (const e of [...enemies]) if (e.s.position.distanceTo(at) < R || e.inHand !== undefined) { if (e.pup) hitEnemy(e, true, at); else killEnemy(e, Math.random() < .6); } let n = 0; for (const b of [...buildings]) if (Math.hypot(b.position.x - at.x, b.position.z - at.z) < R && n++ < 12) shatter(b, at, 30);
      if (boss && boss.phase === 'fight' && !SPACE.on && Math.hypot(boss.g.position.x - at.x, boss.g.position.z - at.z) < R + 14) { const p = boss.g.position; bossHit(Math.round(70 * pw), _t1.set(p.x, floorY(p.x, p.z) + 10, p.z).clone(), 'cut'); if (boss && boss.phase === 'fight' && boss.g.userData.legs) { const L = boss.g.userData.legs; let fi = 0, fd = 1e9; L.forEach((l, i) => { l.foot.getWorldPosition(_t2); const d = Math.hypot(_t2.x - at.x, _t2.z - at.z); if (d < fd) { fd = d; fi = i; } }); boss.crip = boss.cripMax = 4.5; boss.cripFoot = fi; boss.atk && boss.atk.end && boss.atk.end(); boss.atk = null; say('🦴💀 해골이 보스 다리를 씹어 부쉈다!', '#ff5050'); } } }
    if (t > 5.1 && !this.out) { this.out = 1; if (own) screenShatter(); impact(1); }
    if (t > 5.75) { killMesh(ring); scene.remove(wall); wall.material.dispose(); scene.remove(g); reaperPool.push(rp); if (own) { domainOn = 0; domainAmt = 0; cd.domain = Math.max(cd.domain, 10); } enemies.forEach((e) => { e.pull = null; e.inHand = undefined; }); for (const c of chunks) { c.held = 0; c.hnd = 0; } return false; }
    return true; } });
}
/* ---------- 🌌 우주: 하늘 끝을 넘으면 → 지구를 삼키는 영역해제 → 초신성 → 운석밭 전투와 마법문 ---------- */
const SPC = makeSpace({ THREE, scene, REAL, isTouch, softTex, rnd, withSeed }), CEIL = 640; setTimeout(() => SPC.warm(), 4000); const _bx = new THREE.Box3(), _sp = new THREE.Vector3(), _sp2 = new THREE.Vector3();
SPACE.aimEarth = () => SPACE.on && !SPACE.dead && !SPACE.eat && !FIN.on && aimDir().dot(_sp.copy(SPC.E).sub(P.pos).normalize()) > .82;
const canSpace = () => started && !SPACE.on && !CAVE.on && !KW.on && !TINY.on && !story && !talking && P.down <= 0;
function spaceAir(raw) {   // 높이 오를수록 하늘이 검어지고 별이 보여요
  if (SPACE.on) { SPC.dome.visible = true; SPC.DU.uK.value = 1; } else { const k = CAVE.on || KW.on || TINY.on ? 0 : sstep(270, 600, camera.position.y); SPC.DU.uK.value = k * .97; SPC.dome.visible = k > .004; if (k > .004) SPC.warm() && (SPC.DU.uM.value = SPC.warm()); if (k > .1 && !SPACE.said && canSpace()) { SPACE.said = 1; say('🌌 공기가 옅어진다 — 계속 오르면 우주', '#bcd4ff'); } if (P.pos.y < 200) SPACE.said = 0; if (P.pos.y > CEIL - 8 && canSpace()) spaceEnter(); }
  SPC.tick(raw, time, camera); }
function spaceEnter() { if (SPACE.on) return; if (NET.guest && !applying) { if ((SPACE.askT || 0) < performance.now()) { SPACE.askT = performance.now() + 1500; NET.ask('space'); } return; }
  if (UW.on) { UW.on = false; scene.fog.color.copy(UW.c); scene.fog.near = UW.n; scene.fog.far = UW.f; } if (TINY.on) setTiny(false); if (warp) { killMesh(warp.c0, warp.c1); warp = null; } endStealth();
  SPACE.on = true; SPACE.dead = SPACE.eat = false; SPACE.gate = null; SPACE.won = 0; SPACE.kills0 = 0; SPACE.ph = STAGE.phase === 'space' ? 'legion' : STAGE.phase; STAGE.phase = 'space'; SPC.build(); SPC.heal(); SPC.G.g.visible = true;
  SPACE.stash = buildings.splice(0); SPACE.stash.forEach((b) => (b.visible = false)); if (NET.guest) { clearEnemies(); SPACE.foes = []; } else { for (const e of enemies) cancelCast(e, false); SPACE.foes = enemies.splice(0); for (const e of SPACE.foes) e.s.visible = e.h.visible = false; clearEnemies(); }
  SPACE.boss = boss; if (boss) { boss.g.visible = false; boss = null; } SPACE.hid = [ground, window.__skyMesh, window.__cloudMesh, VISTA, TINY.night, ...scene.children.filter((o) => { if (!(o.isMesh || o.isGroup) || o === hero || o.isInstancedMesh || o === SPC.G.g || o === SPC.dome || o.position.y > 1500) return false; const b = _bx.setFromObject(o); return !b.isEmpty() && b.max.y < 900 && b.max.x - b.min.x > 60; })].filter((o) => o && o.visible); SPACE.hid.forEach((o) => (o.visible = false)); SPACE.bb = $('bossbar').style.display; $('bossbar').style.display = 'none';
  SPACE.prev = { h: hemi.color.getHex(), g: hemi.groundColor.getHex(), s: sun.color.getHex(), fc: scene.fog.color.getHex(), fn: scene.fog.near, ff: scene.fog.far, bg: scene.background, far: camera.far, x: P.pos.x, z: P.pos.z };
  hemi.color.set(0x8fb0ff); hemi.groundColor.set(0x3a5a9a); sun.color.set(0xfff4e6); scene.fog.color.set(0x02030a); scene.fog.near = 900; scene.fog.far = 9000; scene.background = new THREE.Color(0x010208); camera.far = 3700; camera.updateProjectionMatrix();
  P.pos.copy(SPC.C).setY(SPC.C.y - 40); P.vel.set(0, 26, 0); P.yaw = 0; P.pitch = -.42; P.dash = 0; P.knock = 0; camPos.copy(P.pos).add(_v.set(0, 4, 9)); P.floatT = 0; sfx.whoosh(); say('🌌 우주 — 발밑에 지구가 떠 있다', '#cfe0ff'); }
function worldFresh() { WLOG.length = 0; const g = ground.geometry; g.attributes.position.array.set(baseH); g.attributes.color.array.set(baseC); g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; groundFull(); makeCity(); plantTrees(); DIS.clear(); prismOff(); CITY.resetSpans(); CITY.placeLamps(); cityN = 115; lostK = 0; }   // 별이 다시 태어나듯 도시도 새로
function spaceLeave(home) { if (!SPACE.on) return; if (skc.key === 'domain') skillChargeCancel(); domainChargeOff(); SPACE.on = false; clearEnemies(); for (const m of SPC.G.rocks) { const i = buildings.indexOf(m); if (i >= 0) buildings.splice(i, 1); scene.remove(m); } if (SPACE.gate) { scene.remove(SPACE.gate.g); SPACE.gate = null; } if (SPACE.rp) { scene.remove(SPACE.rp.g); reaperPool.push(SPACE.rp); SPACE.rp = null; } SPC.G.g.visible = false; SPC.DU.uN.value = 0;
  const p = SPACE.prev; hemi.color.setHex(p.h); hemi.groundColor.setHex(p.g); sun.color.setHex(p.s); scene.fog.color.setHex(p.fc); scene.fog.near = p.fn; scene.fog.far = p.ff; scene.background = p.bg; camera.far = p.far; camera.updateProjectionMatrix(); SPACE.hid.forEach((o) => (o.visible = true)); chunks.length = 0;
  const dead = SPACE.dead || SPACE.eat; if (dead) { for (const b of SPACE.stash) scene.remove(b); } else SPACE.stash.forEach((b) => { b.visible = true; buildings.push(b); }); boss = SPACE.boss; if (boss) { boss.g.visible = true; $('bossbar').style.display = SPACE.bb; } if (dead) { for (const e of SPACE.foes) scene.remove(e.s, e.h); removeBoss(); worldFresh(); } else for (const e of SPACE.foes) { e.s.visible = e.h.visible = true; enemies.push(e); }
  SPACE.dead = SPACE.eat = false; SPACE.stash = SPACE.foes = null; SPACE.boss = null; STAGE.phase = SPACE.ph; darkK = 0;
  if (home) { P.pos.set(clamp(p.x, -120, 120), CEIL - 60, clamp(p.z, -120, 120)); P.vel.set(0, -30, 0); P.pitch = -.9; camPos.copy(P.pos).add(_v.set(0, 6, 6)); SPACE.said = 1; bossHud(); say('🌍 지구로 돌아간다', '#bfe8ff'); } }
/* 운석밭: 지구가 사라진 자리에 바위·마법문·마법 군사 */
function rockField(quick) { const G = SPC.G; SPACE.rocks = G.rocks; for (const m of G.rocks) { if (m.parent) continue; m.position.copy(m.userData.p0); m.userData.cracking = false; m.userData.set = 0; m.visible = true; scene.add(m); if (!quick) { m.userData.t0 = 0; m.position.copy(SPC.E); } buildings.push(m); } if (quick) return; let t = 0; const from = G.rocks.map((m) => SPC.E.clone().add(_v.set(rnd(-300, 300), rnd(-200, 200), rnd(-200, 200)))); spells.push({ update(dt) { if (!SPACE.on) return false; t += dt; let live = 0; G.rocks.forEach((m, i) => { const k = clamp((t - i * .06) / 3.4, 0, 1), e = 1 - Math.pow(1 - k, 3); if (k < 1) live = 1; if (m.parent) { m.position.lerpVectors(from[i], m.userData.p0, e); m.rotation.set((1 - e) * (4 + i), (1 - e) * 7, (1 - e) * 3); } }); return !!live; } }); }
const rockTop = (m) => m.position.y + m.userData.h / 2;
function spaceGateMake() { const m = SPC.G.rocks[0], GT = RUINS.makeGate({ R: 7, c1: 0x2a0c8a, c2: 0xc8a8ff, c3: 0x6fe0ff, beam: 150, tall: true }), g = GT.g; g.position.set(m.userData.p0.x, m.userData.p0.y + m.userData.h / 2 - .4, m.userData.p0.z); g.rotation.y = 0; scene.add(g); SPACE.gate = { g, tick: GT.tick, p: g.position.clone().add(_v.set(0, 7, 0)) }; burst(SPACE.gate.p, 160, 30, 0xc8a8ff, 1.2); shockRing(g.position.clone().add(_v.set(0, 1, 0)), 60, 0xb08aff); sfx.beam(); if (REAL) REAL.light(SPACE.gate.p, 0xb08aff, 1600, 120, 1); }
function spaceFoe() { if (NET.guest) return; const L = SPACE.rocks.filter((m) => m.parent && !m.userData.big && m.position.distanceTo(P.pos) > 26); if (!L.length) return; L.sort((a, b) => a.position.distanceTo(P.pos) - b.position.distanceTo(P.pos)); const m = L[Math.floor(rnd(0, Math.min(L.length, 14)))]; spawnRivalAt(m.position.x, m.position.z); const e = enemies[enemies.length - 1]; e.s.position.set(m.position.x + rnd(-.25, .25) * m.userData.w, rockTop(m) + 1.6, m.position.z + rnd(-.25, .25) * m.userData.d); e.rk = m; e.off = e.s.position.clone().sub(m.position); e.aw = 1; e.st = 'attack'; e.cd = rnd(1.5, 4); e.hopT = rnd(2, 6); burst(e.s.position, 40, 12, 0xb070ff, .7, 0); }
function updateSpaceFoe(e, dt) {   // 바위에서 바위로 뛰어다니며 쏘는 마법 군사
  const p = e.s.position, d = p.distanceTo(P.pos); e.ind.visible = true; e.ind.material.map = indTex.x; e.last.copy(P.pos); e.st = 'attack'; e.face = Math.atan2(P.pos.x - p.x, P.pos.z - p.z); e.s.rotation.set(0, e.face, 0);
  if (e.cast) { updateRivalBeam(e, dt); return; } if (e.hop) { const H = e.hop; H.k = Math.min(1, H.k + dt / H.d); p.lerpVectors(H.a, _la.copy(H.r.position).add(H.off), H.k); p.y += Math.sin(H.k * 3.14) * H.h; e.body.userData.alt = 5; if (Math.random() < .5) spark(p, _v.set(rnd(-2, 2), rnd(-2, 2), rnd(-2, 2)), 0xb070ff, .4, 0); if (H.k >= 1) { e.rk = H.r; e.off = H.off; e.hop = null; } return; }
  e.body.userData.alt = 0; const gone = !e.rk || !e.rk.parent; if (!gone) p.copy(e.rk.position).add(e.off); e.hopT -= dt;
  if (gone || e.hopT < 0) { e.hopT = rnd(3, 7); const L = SPACE.rocks.filter((m) => m.parent && m !== e.rk && m.position.distanceTo(p) < (gone || d > 120 ? 400 : 95)); if (L.length) { L.sort((a, b) => Math.abs(a.position.distanceTo(P.pos) - 38) - Math.abs(b.position.distanceTo(P.pos) - 38)); const r = L[Math.floor(rnd(0, Math.min(3, L.length)))], off = new THREE.Vector3(rnd(-.28, .28) * r.userData.w, r.userData.h / 2 + 1.6, rnd(-.28, .28) * r.userData.d), dd = p.distanceTo(r.position); e.hop = { a: p.clone(), r, off, k: 0, d: clamp(dd / 42, .5, 2), h: 5 + dd * .12 }; const M = e.body.userData.motion; if (M) M.hurtAt = -9; return; } if (gone) { killEnemy(e); return; } }
  e.cd -= dt; if (e.cd < 0 && d < 170 && losClear(_la.copy(p).setY(p.y + 1), _lb.copy(P.pos).setY(P.pos.y + 1.5))) { e.cd = rnd(3, 6); const M = e.body.userData.motion; if (M) { M.castKey = 'fire'; M.castAt = performance.now() * .001; } if (Math.random() < .55 || d > 110) { makeBolt(p.clone().add(_la.set(0, .8, 0)), Math.random() < .4); bolts[bolts.length - 1].v.multiplyScalar(1.7); } else rivalBeam(e); } }
function updateSpace(dt) { if (!SPACE.on) return; SPACE.t = (SPACE.t || 0) + dt; _sp.set(P.pos.x, P.pos.y - SPC.C.y, P.pos.z + 70);
  { const L = _sp.length(); if (L > 268) { _sp.divideScalar(L); P.pos.set(_sp.x * 268, SPC.C.y + _sp.y * 268, _sp.z * 268 - 70); const vn = P.vel.dot(_sp); if (vn > 0) P.vel.addScaledVector(_sp, -vn); if (!SPACE.dead && !SPACE.eat && !FIN.on && _sp.y < -.35) { if (NET.guest) { if ((SPACE.askT || 0) < performance.now()) { SPACE.askT = performance.now() + 1500; NET.ask('earth'); } } else spaceLeave(true); return; } if (!(SPACE.edge > SPACE.t)) { SPACE.edge = SPACE.t + 6; say(SPACE.dead ? '🌌 더 멀리는 아무것도 없다 — 마법문으로' : '🌌 여기가 끝이다 — 지구 쪽으로 내려가면 돌아가요', '#bcd4ff'); } } }
  if (!SPACE.dead) return; if (SPACE.gate) { SPACE.gate.tick(dt); if (P.pos.distanceTo(SPACE.gate.p) < 7.5) { if (NET.guest) { if ((SPACE.askT || 0) < performance.now()) { SPACE.askT = performance.now() + 1500; NET.ask('sgate'); } } else spaceGateUse(); return; } }
  if (NET.guest || !SPACE.gate) return; SPACE.foeT = (SPACE.foeT ?? 0) - dt; if (SPACE.foeT < 0) { if ((SPACE.kills0 || 0) >= 32) { SPACE.foeT = 1; if (!enemies.length && !SPACE.won) { SPACE.won = 1; say('🏅 운석밭의 마법 군사를 모두 쓰러뜨렸다 — 이제 마법문으로', '#ffe9a8'); P.hp = 100; hudHp(); } return; } const go = enemies.length < (isTouch ? 14 : 18); if (go) { SPACE.kills0 = (SPACE.kills0 || 0) + 1; spaceFoe(); } SPACE.foeT = SPACE.kills0 < 12 ? .3 : 1.6; } }
function spaceGateUse() { burst(SPACE.gate.p, 160, 26, 0xc8a8ff, 1); impact(1); SPACE.ph = 'horde'; spaceLeave(false); if (!TINY.night) setNight(); STAGE.phase = 'horde'; caveEnter(); }

/* 💀🌍 지구를 삼키는 영역해제 */
function eatEarth(late) { if (!SPACE.on || SPACE.dead || SPACE.eat) return; if (NET.guest && !applying) { NET.ask('eat'); say('💀 영역해제 — 지구를 삼켜라', '#ff4040'); return; } if (NET.host) NET.ev('ee');
  SPACE.eat = true; SPACE.eatT = 0; castPose('domain'); say('💀 영역해제 — 지구를 삼켜라', '#ff4040'); sfx.domain(); screenShatter(); shake = 1; const rp = SPACE.rp = reaperPool.pop() || REAPER.make(), g = rp.g, H = rp.head, G = SPC.G, E = SPC.E, R = SPC.ER, S = 560; let t = 0, nT = -1;
  const F = SPC.C.clone().sub(E).normalize(), U = new THREE.Vector3(0, 1, 0).addScaledVector(F, -F.y).normalize(), X = new THREE.Vector3().crossVectors(U, F).normalize(), at = (x, y, z, o) => o.copy(E).addScaledVector(X, x * R).addScaledVector(U, y * R).addScaledVector(F, z * R), base = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, U, F)), iq = new THREE.Quaternion(), w = [new THREE.Vector3(), new THREE.Vector3()], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), m = new THREE.Vector3();
  g.scale.setScalar(S); g.quaternion.copy(base); H.rotation.set(0, 0, 0); H.position.set(0, 0, 0); rp.open(0); rp.glare(0); scene.add(g); const loc = (x, y, z) => { a.set(0, 0, 0); at(x, y, z, a); return a.sub(E).applyQuaternion(iq).divideScalar(R); }, spray = (x, y, z, n) => { at(x, y, z, b); for (let i = 0; i < n; i++) { const q = b.clone().add(_v.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(R * .3)); spark(q, _v2.copy(q).sub(E).normalize().multiplyScalar(rnd(60, 260)).add(_v.set(rnd(-60, 60), rnd(-60, 60), rnd(-60, 60))), i % 3 ? 0xff6a20 : 0xffd090, rnd(1.2, 2.6), 0); } for (let i = 0; i < 7; i++) { const q = b.clone().add(_v.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(R * .35)); puff(q, rnd(130, 260), i % 2 ? 0x3a2018 : 0xff6a20, 3, i % 2 === 0); } };
  const KEY = [[2.9, 0, .74, .34, .60], [4.0, .66, .12, .46, .52], [4.95, -.62, -.10, .5, .54]];   // 세 번 물어뜯는 때·자리·크기
  spells.push({ update(dt) { if (!SPACE.on) { if (SPACE.rp === rp) { scene.remove(g); SPACE.rp = null; reaperPool.push(rp); } return false; } t += dt; SPACE.eatT = t; if (P.hp < 100) P.hp = 100;
    if (nT < 0) { const rise = sstep(0, 1.9, t), roar = sstep(1.75, 2.1, t) * (1 - sstep(2.35, 2.6, t)); let near = 0, kk = null; for (const K of KEY) { const q = sstep(K[0] - .75, K[0] - .1, t) * (1 - sstep(K[0] + .1, K[0] + .5, t)); if (q > near) { near = q; kk = K; } } const last = sstep(5.7, 6.35, t);
      at(0, -.4 + rise * 2.25, -2.3 + rise * 1.15, g.position); g.quaternion.copy(base); g.rotateX(.18 + near * .22 + last * .15); g.rotateZ(Math.sin(t * .9) * .03 + (kk ? kk[1] * near * -.18 : 0)); const jawO = .1 + roar * .85 + (kk ? sstep(kk[0] - .8, kk[0] - .2, t) * (1 - sstep(kk[0] - .06, kk[0] + .02, t)) * .95 : 0) + sstep(5.3, 5.9, t) * 1.25 * (1 - sstep(6.38, 6.5, t)); rp.open(jawO); rp.glare(.5 + rise * .8 + roar * .9 + last); H.rotation.set(.1 - roar * .5 + near * .1, Math.sin(t * 1.3) * .08, Math.sin(t * 1.9) * .05);
      g.updateMatrixWorld(true); if (kk) { H.localToWorld(m.set(0, -.68, .85)); at(kk[1], kk[2], kk[3], b); g.position.addScaledVector(b.sub(m), near); } if (last > 0) { const s = S * (1 + last * .75); g.scale.setScalar(s); g.updateMatrixWorld(true); H.localToWorld(m.set(0, -.62, .35)); g.position.addScaledVector(b.copy(E).sub(m), last); }
      for (const i of [0, 1]) { const s = i ? 1 : -1, hold = sstep(.9 + i * .2, 1.9 + i * .2, t); at(s * (2.4 - hold * 1.02 + last * 1.7), -.9 + hold * .55 + (kk ? 0 : Math.sin(t * 2 + i) * .02), -1.6 + hold * 1.75, a); w[i].lerp(a, t < .05 ? 1 : Math.min(1, dt * 9)); b.copy(F).multiplyScalar(.55).addScaledVector(X, -s * hold * .75).addScaledVector(U, .55); c.copy(E).sub(w[i]).normalize(); rp.arms[i].hand.scale.setScalar(1.05); rp.reach(i, w[i], b, c, .05 + hold * .42 + roar * .1); }
      SPC.EU.uCr.value = sstep(1.8, 4.8, t); SPC.EU.uHeat.value = sstep(3.4, 6.2, t) * .9; G.atm.material.uniforms.uA.value = 1 - sstep(2.6, 5, t); G.earth.scale.setScalar(1 - .1 * sstep(2.8, 5, t) - .45 * last); G.earth.updateMatrixWorld(true); iq.copy(G.earth.quaternion).invert();
      KEY.forEach((K, i) => { if (t > K[0] && !this['b' + i]) { this['b' + i] = 1; const q = loc(K[1], K[2], K[3]); SPC.bites(i, q.x, q.y, q.z, K[4]); G.core.visible = G.inner.visible = true; spray(K[1], K[2], K[3], isTouch ? 110 : 220); shake = Math.max(shake, 1.5); impact(1); sfx.boom(1.7); sfx.crumble(); fovPunch = Math.max(fovPunch, 8); } }); if (roar > .5 && !this.r) { this.r = 1; shake = 1.6; sfx.boom(1.5); say('🌍 지각이 갈라진다', '#ffb080'); } if (t > 1.1 && t < 2.2) shake = Math.max(shake, .35);
      if (t > 6.45) { this.ate = 1; G.earth.visible = false; nT = 0; g.getWorldPosition(m); this.p0 = g.position.clone(); shake = 2; impact(2); sfx.boom(1.8); say('🕳 중력이 무너진다', '#ffd0a0'); } return true; }
    nT += dt;   /* 삼킨 별의 무게에 해골까지 한 점으로 무너져요 → 고요 → 초신성 (번쩍임은 한 번만) */
    if (nT < 2.3) { const k = Math.pow(clamp(nT / 2.1, 0, 1), 2.4); g.scale.setScalar(Math.max(.5, S * 1.75 * (1 - k))); g.position.lerpVectors(this.p0, E, Math.min(1, k * 1.15)); g.rotateZ(dt * (.3 + k * 9)); rp.open(.15 + .1 * Math.sin(nT * 30)); rp.glare(2.2 + k * 3); G.hole.visible = k > .12; G.hole.scale.setScalar(70 + 190 * Math.sin(Math.min(1, k * 1.05) * 3.14)); G.star.visible = true; G.star.scale.setScalar(500 + 1500 * (1 - k)); shake = Math.max(shake, .3 + k * .8); if (P.vel.length() < 34) P.vel.addScaledVector(_sp2.copy(E).sub(P.pos).normalize(), dt * 34 * k); for (let i = 0; i < (isTouch ? 6 : 12); i++) { const z = rnd(-1, 1), an = rnd(0, 6.283), r = rnd(500, 1300); b.copy(E).addScaledVector(X, Math.cos(an) * r).addScaledVector(U, Math.sin(an) * r * .5).addScaledVector(F, z * 200); spark(b, _v2.copy(E).sub(b).multiplyScalar(1.5), i % 2 ? 0xffa050 : 0xa0c8ff, .65, 0); } return true; }
    if (!this.gone) { this.gone = 1; scene.remove(g); g.scale.setScalar(1); rp.arms.forEach((A) => A.hand.scale.setScalar(1.55)); reaperPool.push(rp); SPACE.rp = null; G.hole.visible = false; G.star.scale.setScalar(26); }
    const k = nT - 2.95; if (k < 0) { G.star.scale.setScalar(26 + 14 * Math.sin(nT * 40)); darkTarget = 1; return true; }
    if (!this.nv) { this.nv = 1; SPC.setDead(true); skyFlash(.96, '#fff6e8'); impact(1); shake = 3; fovPunch = 24; sfx.boom(2); sfx.boom(1.4); if (REAL) REAL.light(_t1.copy(P.pos).addScaledVector(_sp2.copy(E).sub(P.pos).normalize(), 30), 0xffe0c0, 3000, 160, 2.4); say('💥 초신성', '#ffe9c0'); SPACE.dead = true; SPACE.eat = false; }
    SPC.nova(k); SPACE.eatT = 9 + k; if (k > 1.15 && !this.wv) { this.wv = 1; shake = 2.2; _sp2.copy(P.pos).sub(E).normalize(); P.vel.addScaledVector(_sp2, 46); sfx.whoosh(); sfx.boom(1.1); rockField(false); } if (k > 5.2 && !this.gt) { this.gt = 1; spaceGateMake(); say('🌀 운석밭에 마법문이 열렸다 — 마법 군사들이 지킨다', '#d8c8ff'); SPACE.foeT = .4; SPACE.kills0 = 0; }
    if (k > 10.5) { SPC.setDead(true); return false; } return true; } }); }
function spaceDeadNow() { SPACE.dead = true; SPACE.eat = false; SPC.setDead(true); rockField(true); spaceGateMake(); }   // 늦게 들어온 친구: 연출 없이 운석밭부터

/* ---------- 💀🏁 마지막 영역해제 해골 (v46) — 2스테이지 개미군단까지 깨면 우주에서 싸우고, 이기면 다른 우주로 날아가 엔딩 ---------- */
const FIN = { on: false, done: false, phase: '', hp: 0, max: 950, t: 0, atkT: 3, rp: null, g: null, proxy: null, orbs: [], rocks: [], planets: [], pat: 0, grab: null, retry: 0, el: null, saidHalf: 0 };
function finHud() { if (!FIN.on) return; $('bossbar').style.display = 'block'; $('bossname').textContent = '💀 마지막 영역해제 해골'; $('bossfill').style.width = Math.max(0, FIN.hp / FIN.max * 100).toFixed(1) + '%'; }
function finalEnter() { if (FIN.on || FIN.done) return; FIN.on = true; FIN.phase = 'fight'; FIN.hp = FIN.max; FIN.t = 0; FIN.atkT = 2.4; FIN.saidHalf = 0; FIN.pat = 0; FIN.grab = null; FIN.retry = 0; FIN.orbs.length = 0; FIN.rocks.length = 0;
  STAGE.phase = 'final'; setDay(); if (CAVE.hole) { scene.remove(CAVE.hole.g); CAVE.hole = null; }
  armyClear(); clearEnemies(); impact(3); screenShatter(); sfx.domain(); shake = Math.max(shake, 1.2);
  say('💀 개미군단을 다 깼다… 마지막 결계가 우주에 펼쳐진다!', '#ff8a7a');
  spaceEnter();   // 우주로 — 지구는 발밑에, 해골은 정면에
  const rp = FIN.rp = reaperPool.pop() || REAPER.make(), g = FIN.g = rp.g;
  g.scale.setScalar(34); g.position.set(0, SPC.C.y + 26, -380); P.pitch = .06; finPlanets(); g.rotation.set(0, 0, 0); rp.head.rotation.set(0, 0, 0); rp.open(.7); rp.glare(1.4); scene.add(g);
  if (!FIN.proxy) { FIN.proxy = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false, fog: false })); FIN.proxy.userData = { r: 1.05, mult: 1.4 }; FIN.proxy.frustumCulled = false; }
  FIN.proxy.scale.setScalar(52); FIN.proxy.position.copy(g.position); scene.add(FIN.proxy);
  P.hp = 100; hudHp(); finHud();
  setTimeout(() => { if (FIN.on && FIN.phase === 'fight') say('💀 마지막 영역해제 해골 — 내 영역해제는 막혔다! 다른 마법으로 쓰러뜨려라', '#ffb0a0'); }, 2600); }

function finPlanets() {   // 🌌 해골 주변을 도는 작은 행성들 — 부숴서 운석으로 던져요 (새 파일 0개)
  for (const q of FIN.planets) scene.remove(q.m); FIN.planets.length = 0;
  const cols = [0x7a9ac8, 0xc87a5a, 0x8ac88a, 0xb89ad8, 0xd8c88a, 0x6ac8c0];
  for (let i = 0; i < 6; i++) { const r = rnd(9, 17), m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 2), new THREE.MeshStandardMaterial({ color: cols[i], roughness: .9, flatShading: true }));
    m.frustumCulled = false; scene.add(m); FIN.planets.push({ m, r, a: i / 6 * 6.283, rad: rnd(270, 430), h: rnd(-90, 110), sp: rnd(.05, .11) * (i % 2 ? -1 : 1), hp: 3 }); } }
function finClearShots() { finClearShots(); for (const q of FIN.planets) scene.remove(q.m); FIN.planets.length = 0;
  for (const o of FIN.rocks) { scene.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); } FIN.rocks.length = 0; FIN.grab = null; }
function finRetry() {   // 💀 죽으면 처음부터가 아니라 이 해골전에서 다시 도전 (해골 체력도 회복)
  if (!FIN.on || FIN.phase !== 'fight') return; finClearShots(); FIN.hp = FIN.max; FIN.saidHalf = 0; FIN.atkT = 3.2; FIN.pat = 0;
  if (FIN.g) FIN.g.position.set(0, SPC.C.y + 26, -380); finPlanets();
  P.pos.copy(SPC.C).setY(SPC.C.y - 40); P.vel.set(0, 10, 0); P.yaw = 0; P.pitch = .06; P.hp = 100; hudHp(); finHud();
  say('💀 다시 도전 — 마지막 해골전부터!', '#ffe9a8'); }
function finMeteor() {   // ☄️ 행성 하나를 부숴 운석 조각으로 던져요
  const g = FIN.g, alive = FIN.planets.filter((q) => q.hp > 0); if (!g || !alive.length) { finPlanets(); return; }
  const q = alive[(Math.random() * alive.length) | 0]; q.hp = 0; q.m.visible = false;
  burst(q.m.position, isTouch ? 90 : 150, 30, 0xffa050, 1.1, 0); shockRing(q.m.position.clone(), q.r * 4, 0xffb060); sfx.boom(1.2); shake = Math.max(shake, .7);
  say('☄️ 해골이 행성을 부숴 운석을 던진다 — 피해라!', '#ffb0a0');
  const n = FIN.hp < FIN.max / 2 ? 7 : 5;
  for (let i = 0; i < n; i++) { const r = rnd(2.6, 5.2), m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), new THREE.MeshStandardMaterial({ color: 0x8a6a55, roughness: 1, flatShading: true, emissive: 0x903010, emissiveIntensity: .55 }));
    m.position.copy(q.m.position).add(_v.set(rnd(-8, 8), rnd(-8, 8), rnd(-8, 8))); m.frustumCulled = false; scene.add(m);
    const tgt = P.pos.clone().add(_v.set(rnd(-14, 14), rnd(-6, 8), rnd(-14, 14)));
    FIN.rocks.push({ m, r, v: tgt.sub(m.position).normalize().multiplyScalar(rnd(88, 110)), t: 0, spin: rnd(-3, 3) }); } }
function finZolt() {   // ⚡ 해골의 폭발 빔: 검붉은 마법진 → 굵은 빔 (예고 보고 피하기)
  const g = FIN.g; if (!g) return; sfx.domain(); say('⚡💀 해골의 폭발 빔 — 옆으로 피해라!', '#ff7060');
  const from = g.position.clone().add(_v.set(0, 26, 0)), dir0 = P.pos.clone().sub(from).normalize();
  const circ = makeCircle(from.clone().addScaledVector(dir0, 34), dir0, 17, 0xff4030);
  let t = 0, fired = false; const shots = FIN.hp < FIN.max / 2 ? 3 : 2;
  spells.push({ update(dt) { t += dt; circ.rotateZ(dt * 4); circ.material.opacity = Math.min(1, t * 5);
    if (!fired && t > .85) { fired = true; killMesh(circ);
      for (let i = 0; i < shots; i++) setTimeout(() => { if (!FIN.on || FIN.phase !== 'fight') return;
        const a = g.position.clone().add(_v.set(rnd(-20, 20), rnd(8, 34), 0)), tgt = P.pos.clone().add(_v.set(rnd(-5, 5), rnd(-2, 3), rnd(-5, 5)));
        const d = tgt.clone().sub(a).normalize(), end = a.clone().addScaledVector(d, 430);
        const beam = beamMesh(a, end, 2.4, 0xff3020, .8), core = beamMesh(a, end, .9, 0xffffff, 1); sfx.beam(); shake = Math.max(shake, .8);
        const rel = _t1.copy(P.pos).sub(a), al = rel.dot(d);
        if (al > 0 && al < 430 && rel.addScaledVector(d, -al).length() < 6.5) hurtPlayer(26, d, 1.5);
        burst(tgt, 60, 22, 0xff6a3a, .8, 0); fadeMeshes([beam, core], .5); }, i * 420); }
    return t < 1.1; } }); }
function finGrab() {   // 🦴 손을 뻗어 뭉개기: 손이 날아와 움켜쥐어요 (예고 후 닫힘)
  const g = FIN.g; if (!g) return; say('🦴 해골이 손을 뻗어 뭉개려 한다 — 대시로 빠져라!', '#ffb0a0'); sfx.domain();
  FIN.grab = { side: Math.random() < .5 ? 0 : 1, t: 0, at: P.pos.clone(), hit: false }; }
function finHit(n, pos, kind = 'hole') { if (!FIN.on || FIN.phase !== 'fight' || !(n > 0)) return;
  FIN.hp -= n; burst(pos, 24 + n * .5, 15, 0xff5a2a, .65); dmgPop(n, pos, kind === 'cut' ? '#dff4ff' : '#ffd36a'); shake = Math.max(shake, .35);
  if (FIN.hp <= FIN.max / 2 && !FIN.saidHalf) { FIN.saidHalf = 1; say('💀 해골이 갈라진다 — 반 왔다! 몰아쳐라', '#ffb080'); impact(2); }
  finHud(); if (FIN.hp <= 0) finalWin(); }
function finRank(secs) { const box = FIN.el.querySelector('#finrank'), inp = box.querySelector('input'), list = box.querySelector('ol');
  const load = () => { try { return JSON.parse(LS.get('pots_rank') || '[]'); } catch (_) { return []; } };
  const fmt = (s) => Math.floor(s / 60) + '분 ' + String(Math.floor(s % 60)).padStart(2, '0') + '초';
  const paint = (me) => { list.innerHTML = load().slice(0, 5).map((r, i) => '<li style="' + (r === me ? 'color:#ffe9a8' : '') + '">' + (i + 1) + '위 ' + r.n.replace(/[<>&]/g, '') + ' · ' + fmt(r.t) + '</li>').join('') || '<li>아직 기록이 없어요</li>'; };
  box.querySelector('#fintime').textContent = '⏱ 걸린 시간 ' + fmt(secs); paint();
  box.querySelector('button').onclick = () => { const n = inp.value.trim().slice(0, 12) || '이름 없음'; const me = { n, t: Math.round(secs) }; const a = load(); a.push(me); a.sort((x, y) => x.t - y.t); try { LS.set('pots_rank', JSON.stringify(a.slice(0, 20))); } catch (_) {} inp.disabled = true; box.querySelector('button').disabled = true; paint(me); };
  setTimeout(() => { if (FIN.phase === 'ending') box.style.display = 'block'; }, 4000); }
function finalWin() { if (FIN.phase !== 'fight') return; FIN.phase = 'ending'; FIN.t = 0; FIN.done = true;
  try { LS.set('pots_ending', '1'); } catch (_) {}
  $('bossbar').style.display = 'none'; if (FIN.proxy) scene.remove(FIN.proxy);
  impact(5); slowmo = .6; hitstop = .15; shake = 2.4; fovPunch = 16; sfx.boom(2); screenShatter(); skyFlash(.75, '#fff2e0');
  if (FIN.g) { burst(FIN.g.position, isTouch ? 220 : 340, 42, 0xff6a2a, 1.4); burst(FIN.g.position, 140, 28, 0xffd23c, 1.1); shockRing(FIN.g.position.clone(), 130, 0xff8a4a); }
  for (const o of FIN.orbs) scene.remove(o.m); FIN.orbs.length = 0;
  say('🏆 승리하셨습니다. 다른 우주를 구하러 가세요', '#ffe9a8');
  if (!FIN.el) { const d = FIN.el = document.createElement('div');
    d.style.cssText = 'position:fixed;inset:0;z-index:9;pointer-events:none;overflow:hidden;text-align:center;font-family:system-ui,sans-serif;color:#fff;text-shadow:0 2px 18px #000';
    d.innerHTML = '<div id="finwin" style="position:absolute;left:0;right:0;top:22%;opacity:0;transition:opacity 1.2s"><div style="font-size:clamp(30px,8vw,58px);font-weight:900;letter-spacing:2px">승리하셨습니다</div><div style="margin-top:10px;font-size:clamp(16px,4.4vw,26px);font-weight:700;color:#cfe0ff">다른 우주를 구하러 가세요</div></div>'
      + '<div id="fincred" style="position:absolute;left:0;right:0;top:105%;line-height:2.1;font-weight:700"><div style="font-size:clamp(24px,6vw,40px);font-weight:900">팟뮤레이션</div><div style="font-size:clamp(15px,4vw,20px);color:#d8e4ff">마법사 군단 · 태양거신 · 기계왕 · 여우불</div><div style="font-size:clamp(15px,4vw,20px);color:#d8e4ff">마법군사 추격 · 동굴탐험 · 개미왕</div><div style="font-size:clamp(15px,4vw,20px);color:#ffb0a0">마지막 영역해제 해골</div><div style="margin-top:26px;font-size:clamp(22px,6vw,36px);font-weight:900;color:#ffe9a8">하승룡 만듦</div><div style="margin-top:18px;font-size:14px;color:#aab8d8">— THE END —</div></div>'
      + '<div id="finrank" style="position:absolute;left:50%;bottom:15%;transform:translateX(-50%);display:none;pointer-events:auto;background:#101830cc;border:1px solid #fff6;border-radius:16px;padding:12px 16px;min-width:min(320px,86vw)"><div id="fintime" style="font-weight:900;color:#ffe9a8"></div><div style="margin:8px 0;font-weight:800">🏆 다 깬 사람 이름</div><input maxlength="12" placeholder="이름" style="padding:9px 12px;border-radius:999px;border:0;width:55%;font-size:16px;text-align:center"> <button style="padding:9px 14px;border-radius:999px;border:0;background:#ffe9a8;font-weight:900">기록</button><ol style="margin:10px 0 0;padding:0;list-style:none;line-height:1.7;font-weight:700"></ol></div>'
      + '<button id="finagain" style="position:absolute;left:50%;bottom:7%;transform:translateX(-50%);pointer-events:auto;display:none;padding:12px 22px;border-radius:999px;border:1px solid #fff8;background:#1a2340cc;color:#fff;font-size:16px;font-weight:800">🌅 처음부터 다시</button>';
    document.body.appendChild(d);
    d.querySelector('#finagain').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); location.reload(); }); }
  FIN.el.style.display = 'block';
  const win = FIN.el.querySelector('#finwin'), cred = FIN.el.querySelector('#fincred'), again = FIN.el.querySelector('#finagain');
  win.style.opacity = 0; cred.style.transition = 'none'; cred.style.top = '105%'; again.style.display = 'none';
  requestAnimationFrame(() => { win.style.opacity = 1; cred.style.transition = 'top 13s linear 2.6s'; cred.style.top = '-62%'; });
  finRank(Math.max(1, (Date.now() - (window.__runStart || Date.now())) / 1000));
  setTimeout(() => { if (FIN.phase === 'ending') again.style.display = 'block'; }, 15500); }
function updateFinal(dt) { if (!FIN.on) return; FIN.t += dt; const g = FIN.g, rp = FIN.rp; if (!g || !rp) return;
  if (FIN.phase === 'ending') {   // 다른 우주로 날아가는 연출: 해골은 가라앉아 사라지고, 주인공은 별 사이로 가속
    g.position.y -= dt * 16; g.rotation.z += dt * .35; g.rotation.x += dt * .18; const sc = Math.max(.01, g.scale.x - dt * 2.2); g.scale.setScalar(sc);
    if (sc <= .02 && g.parent) { scene.remove(g); reaperPool.push(rp); FIN.g = FIN.rp = null; }
    P.vel.lerp(_t1.set(0, 20, -62), Math.min(1, dt * .8)); P.yaw += (0 - P.yaw) * Math.min(1, dt * 1.2); P.pitch += (-.18 - P.pitch) * Math.min(1, dt);
    if (Math.random() < .85) spark(_t1.copy(P.pos).add(_v.set(rnd(-26, 26), rnd(-16, 16), rnd(-30, 6))), _v2.set(0, -6, 46), Math.random() < .5 ? 0xcfe0ff : 0xffe9a8, .7, 0);
    return; }
  if (FIN.phase !== 'fight') return;
  /* 해골: 주인공과 거리 유지하며 떠다니고, 얼굴은 항상 주인공 쪽, 두 손은 뻗어 위협 */
  const toP = _t1.copy(P.pos).sub(g.position), dist = Math.max(1, toP.length()), want = 238;
  g.position.addScaledVector(toP.normalize(), clamp(dist - want, -1, 1) * dt * 15);
  g.position.y += Math.sin(FIN.t * .9) * dt * 6.5; g.position.x += Math.sin(FIN.t * .37) * dt * 9;
  g.position.x = clamp(g.position.x, -430, 430); g.position.z = clamp(g.position.z, -560, 300);
  g.position.y = clamp(g.position.y, SPC.C.y - 270, SPC.C.y + 320);
  g.rotation.y = Math.atan2(P.pos.x - g.position.x, P.pos.z - g.position.z);
  g.rotation.x = .08 + Math.sin(FIN.t * 1.4) * .04; g.rotation.z = Math.sin(FIN.t * .8) * .04;
  rp.open(.35 + Math.max(0, Math.sin(FIN.t * .7)) * .55); rp.glare(1.15 + Math.sin(FIN.t * 3) * .25);
  for (const i of [0, 1]) { const s = i ? 1 : -1, side = _t2.set(Math.cos(g.rotation.y), 0, -Math.sin(g.rotation.y));
    _t3.copy(g.position).addScaledVector(side, s * 88).add(_v.copy(P.pos).sub(g.position).normalize().multiplyScalar(52)); _t3.y = g.position.y - 30 + Math.sin(FIN.t * 1.7 + i * 2.4) * 15;
    rp.reach(i, _t3, _v.copy(P.pos).sub(_t3).normalize(), _v2.set(0, -1, 0), .35 + .3 * Math.sin(FIN.t * 2.2 + i * 3)); }
  if (FIN.proxy) FIN.proxy.position.copy(g.position).y -= 20;
  for (const q of FIN.planets) { if (q.hp <= 0) continue; q.a += dt * q.sp; q.m.position.set(g.position.x + Math.cos(q.a) * q.rad, g.position.y + q.h + Math.sin(FIN.t * .5 + q.a * 3) * 12, g.position.z + Math.sin(q.a) * q.rad * .72); q.m.rotation.y += dt * .25; q.m.rotation.x += dt * .1; }
  /* 공격: 행성 운석 · 폭발 빔 · 손 뭉개기 · 뼈탄을 번갈아 적극적으로 (전부 예고 있음) */
  FIN.atkT -= dt;
  if (FIN.atkT <= 0 && P.down <= 0) { const half = FIN.hp < FIN.max / 2; FIN.atkT = half ? rnd(1.7, 2.4) : rnd(2.2, 3.0);
    const pat = FIN.pat++ % 4; shake = Math.max(shake, .45);
    if (pat === 0) finMeteor(); else if (pat === 1) finZolt(); else if (pat === 2) finGrab();
    else { sfx.domain(); const n = half ? 6 : 4;
      for (let i = 0; i < n; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xff3a1a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
        m.scale.setScalar(13); m.position.copy(g.position).add(_v.set(rnd(-34, 34), rnd(-16, 22), 0)); scene.add(m);
        FIN.orbs.push({ m, v: P.pos.clone().add(_v.set(rnd(-9, 9), rnd(-4, 6), rnd(-9, 9))).sub(m.position).normalize().multiplyScalar(76), t: 0 }); }
      say('💀 해골이 뼈탄을 쏜다 — 피해라!', '#ffb0a0'); } }
  for (let i = FIN.orbs.length - 1; i >= 0; i--) { const o = FIN.orbs[i]; o.t += dt; o.m.position.addScaledVector(o.v, dt);
    if (Math.random() < .6) spark(o.m.position, _v.set(rnd(-2, 2), rnd(-2, 2), rnd(-2, 2)), 0xff5a2a, .45, 0);
    if (o.m.position.distanceTo(P.pos) < 5.2) { hurtPlayer(19, _v.copy(o.v).normalize(), .8); scene.remove(o.m); FIN.orbs.splice(i, 1); }
    else if (o.t > 8) { scene.remove(o.m); FIN.orbs.splice(i, 1); } }
  for (let i = FIN.rocks.length - 1; i >= 0; i--) { const o = FIN.rocks[i]; o.t += dt; o.m.position.addScaledVector(o.v, dt); o.m.rotation.x += dt * o.spin; o.m.rotation.y += dt * o.spin * .7;
    if (Math.random() < .8) spark(o.m.position, _v.set(rnd(-3, 3), rnd(-3, 3), rnd(-3, 3)), 0xff8a3a, .5, 0);
    if (o.m.position.distanceTo(P.pos) < o.r + 3.4) { hurtPlayer(30, _v.copy(o.v).normalize(), 1.7); burst(o.m.position, 70, 24, 0xff8a3a, .9, 0); impact(2); scene.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); FIN.rocks.splice(i, 1); }
    else if (o.t > 10) { scene.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); FIN.rocks.splice(i, 1); } }
  if (FIN.grab) { const G = FIN.grab; G.t += dt; const k = Math.min(1, G.t / 1.15), ease = k * k * (3 - 2 * k);
    const side = _t2.set(Math.cos(g.rotation.y), 0, -Math.sin(g.rotation.y)), s = G.side ? 1 : -1;
    _t3.copy(g.position).addScaledVector(side, s * 88).lerp(G.at, ease); _t3.y += Math.sin(ease * Math.PI) * 18;
    rp.reach(G.side, _t3, _v.copy(G.at).sub(_t3).normalize(), _v2.set(0, -1, 0), G.t > 1.15 ? Math.min(1, (G.t - 1.15) * 3.2) : .12);
    if (!G.hit && G.t > 1.28) { G.hit = true; burst(G.at, 80, 26, 0xffd8b0, .8, 0); shockRing(G.at.clone(), 34, 0xffb060); shake = Math.max(shake, 1); sfx.boom(1);
      if (P.pos.distanceTo(G.at) < 17) { hurtPlayer(34, _v.copy(P.pos).sub(g.position).setY(.3).normalize(), 1.6); say('🦴💀 뭉개졌다 — 예고 때 대시로 빠져라!', '#ff8a7a'); }
      else say('💨 손을 피했다!', '#ffe0c0'); }
    if (G.t > 2.1) FIN.grab = null; }
  if (dist < 72 && (FIN.swipeT = (FIN.swipeT || 0) - dt) <= 0) { FIN.swipeT = 1.9; hurtPlayer(24, _v.copy(P.pos).sub(g.position).setY(.3).normalize(), 1.1); say('🦴 해골 손에 맞았다 — 거리 벌려라!', '#ffb0a0'); } }
const slashGeo = new THREE.PlaneGeometry(1, 1);
function slash(p) {
  const m = new THREE.Mesh(slashGeo, new THREE.MeshBasicMaterial({ color: 0xff1a1a, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.position.copy(p); m.lookAt(camera.position); m.rotateZ(rnd(-1, 1)); m.scale.set(rnd(14, 24), .5, 1); scene.add(m); let t = 0;
  burst(p, 25, 12, 0xff3030, .5);
  spells.push({ update(dt) { t += dt; m.scale.y = .5 + t * 3; m.material.opacity = Math.max(0, 1 - t * 3); if (t > .35) { killMesh(m); return false; } return true; } });
}

/* ---------- 새 스킬 (영상 참고, 코드·에셋은 직접 새로 만듦): 8 베기 · 9 태양 · 10 번개 · 11 바람 · 12 대지 ---------- */
const _c3 = new THREE.Vector3(); let comics = [];
function comicBurst(at, col = '#ffd040') {   // 만화풍 집중선 폭발(화면 2D, 가벼움)
  const v = _c3.copy(at).project(camera); if (v.z > 1 || Math.abs(v.x) > 1.6 || Math.abs(v.y) > 1.6) return;
  comics.push({ x: (v.x * .5 + .5) * fx.width, y: (-v.y * .5 + .5) * fx.height, t: 0, col, seed: Math.random() * 6 });
}
function drawComics(dt) {
  for (let i = comics.length - 1; i >= 0; i--) { const c = comics[i]; c.t += dt; const k = c.t / .4; if (k >= 1) { comics.splice(i, 1); continue; }
    const R = Math.max(fx.width, fx.height) * (.35 + k * .7); fg.save(); fg.globalAlpha = (1 - k) * .9;
    for (let j = 0; j < 30; j++) { const a = j / 30 * 6.283 + c.seed, w = .035 + (j % 3) * .02; fg.fillStyle = j % 2 ? '#ffffff' : c.col; fg.beginPath();
      fg.moveTo(c.x + Math.cos(a) * R * .12, c.y + Math.sin(a) * R * .12); fg.lineTo(c.x + Math.cos(a - w) * R, c.y + Math.sin(a - w) * R); fg.lineTo(c.x + Math.cos(a + w) * R, c.y + Math.sin(a + w) * R); fg.fill(); }
    fg.restore(); }
}
function boltMeshes(a, b, col = 0xbfe4ff, r = .35, seg = 9) {   // 지그재그 번개 한 줄
  if (REAL) { if (r > .3) REAL.light(b, col, 900 + r * 1200, 70 + r * 40, .28); return REAL.bolt(a, b, col, r * .8); }
  const out = [], L = a.distanceTo(b), pts = [a.clone()];
  for (let i = 1; i < seg; i++) pts.push(a.clone().lerp(b, i / seg).add(_v.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(L * .07)));
  pts.push(b.clone());
  for (let i = 0; i < pts.length - 1; i++) { out.push(beamMesh(pts[i], pts[i + 1], r * 2.4, col, .5), beamMesh(pts[i], pts[i + 1], r, 0xffffff, 1)); }
  return out;
}
function fadeMeshes(list, dur = .3) { let t = 0; spells.push({ update(dt) { t += dt; const k = Math.max(0, 1 - t / dur); list.forEach((m) => (m.material.opacity = k * (m.userData.op0 ??= m.material.opacity))); if (k <= 0) { killMesh(...list); return false; } return true; } }); }
function crackle(at, R, n = 5, col = 0xd8ecff) { const all = []; for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), e = rnd(-.2, .8); all.push(...boltMeshes(at, at.clone().add(_v.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).multiplyScalar(R * rnd(.6, 1.2))), col, .25, 6)); } fadeMeshes(all, .25); }

/* 8 🗡️ 베기: 허공을 가르는 초승달 검기 — 건물 윗부분이 잘려 미끄러져 떨어지고, 땅엔 물이 차는 고랑 */
function cutBuilding(b, y, dir, opt = {}) { if (locked()) return; if (b.userData.rock) { shatter(b, b.position.clone().addScaledVector(dir, -4), 24, true); return; }
  const u = b.userData, bottom = b.position.y - u.h / 2, top = b.position.y + u.h / 2;
  if (y >= top - .5) return; if (y <= bottom + 1.5) { u.felled = 1; shatter(b, b.position.clone(), 20, true); return; }
  const i = buildings.indexOf(b); if (i < 0) return; if (u.id && !applying && quiet <= 1) { const q = quiet; quiet = 0; worldEv('c', u.id, n1(y), n2(dir.x), n2(dir.z), opt.fall ? 1 : 0); quiet = q; } buildings.splice(i, 1); scene.remove(b);
  const hB = y - bottom, hT = top - y, type = u.type || 'apt';
  const low = new THREE.Mesh(boxGeo(u.w, hB, u.d, TILE[type]), b.material); low.position.set(b.position.x, bottom + hB / 2, b.position.z); low.castShadow = low.receiveShadow = true; low.userData = { ...u, h: hB, inst: 0, cracking: false, felled: hB < 40 }; scene.add(low); buildings.push(low); CITY.keep(low, b, -1);
  const slab = new THREE.Mesh(boxGeo(u.w, hT, u.d, TILE[type]), b.material); slab.position.set(b.position.x, y + hT / 2 + .3, b.position.z); slab.castShadow = true; slab.userData = { ...u, h: hT, inst: 0, felled: true, id: 0, slab: 1 }; scene.add(slab); SLABS.push(slab); CITY.keep(slab, b, 1);
  if (!opt.fall) { ACT.hotEdge(null, _t1.set(b.position.x, y, b.position.z), u.w, u.d); ACT.hotEdge(slab, _t1.set(0, -hT / 2, 0), u.w, u.d); if (REAL) REAL.light(_t1.set(b.position.x, y, b.position.z), 0xffa050, 420, 45, .5); }
  else { for (let k = 0; k < 7; k++) puff(_t1.set(b.position.x + rnd(-.6, .6) * u.w, y + rnd(-2, 2), b.position.z + rnd(-.6, .6) * u.d), rnd(5, 9), 0x8f8a82, 2.4); for (let k = 0; k < 14; k++) addChunk(_t1.set(b.position.x + rnd(-.5, .5) * u.w, y + rnd(-1.5, 1.5), b.position.z + rnd(-.5, .5) * u.d), _v2.copy(dir).multiplyScalar(rnd(2, 12)).add(_v.set(rnd(-5, 5), rnd(1, 7), rnd(-5, 5))), rnd(.5, 1.5), u.col); }
  if (hB > 9) DIS.fireAt(b.position.x, y - .3, b.position.z, Math.min(4, u.w * .3)); DIS.scare(b.position, 55, 0); if (opt.fall && u.tint) CITY.char(low, 0);
  if (b.geometry !== bGeo) b.geometry.dispose();
  for (let k = 0; k < 14; k++) spark(_t1.set(b.position.x + rnd(-.5, .5) * u.w, y, b.position.z + rnd(-.5, .5) * u.d), _v.copy(dir).multiplyScalar(rnd(6, 16)).add(_v2.set(0, rnd(0, 4), 0)), 0xffffff, .5, 4);
  const big = hT > 22 || opt.fall, slope = dir.clone().multiplyScalar(big ? 2.6 : rnd(7, 11)), v = opt.fall ? slope.clone().multiplyScalar(.5) : slope.clone().add(_v.set(0, big ? 0 : 1.5, 0)), axis = new THREE.Vector3(dir.z, 0, -dir.x); let t = 0, w = 0, dust = 0;
  const ext = () => { let lo = 1e9, lx = 0, lz = 0; for (const s of [-1, 1]) { _tw2.set(0, s * hT / 2, 0).applyQuaternion(slab.quaternion).add(slab.position); const g = _tw2.y - heightAt(_tw2.x, _tw2.z) - Math.abs(_v3.set(1, 0, 0).applyQuaternion(slab.quaternion).y) * u.w / 2; if (g < lo) { lo = g; lx = _tw2.x; lz = _tw2.z; } } return lo; };
  spells.push({ update(dt) { t += dt; const slide = !opt.fall && t < (big ? .55 : .22);   /* 베인 윗동은 잠깐 미끄러진 뒤 넘어가요 */
    if (slide) { slab.position.addScaledVector(slope, dt * Math.min(1, t * 5)); if (Math.random() < .6) spark(_t1.set(slab.position.x + rnd(-.5, .5) * u.w, y, slab.position.z + rnd(-.5, .5) * u.d), _v.copy(dir).multiplyScalar(rnd(3, 9)).add(_v2.set(0, rnd(1, 4), 0)), 0xffc070, .5, 9); return true; }
    v.y -= 20 * dt; w = Math.min(big ? 1.1 : 2.6, w + dt * (big ? .55 : 2)); slab.position.addScaledVector(v, dt); slab.rotateOnWorldAxis(axis, dt * w); if (big && (dust += dt) > .12) { dust = 0; _tw2.set(0, -hT / 2, 0).applyQuaternion(slab.quaternion).add(slab.position); puff(_tw2, rnd(4, 7), 0x9a958c, 1.8); }
    for (const o of buildings) { if (o === low || !big || o.userData.cracking) continue; const q = o.userData; if (Math.abs(o.position.x - slab.position.x) < q.w / 2 + u.w / 2 && Math.abs(o.position.z - slab.position.z) < q.d / 2 + u.d / 2 && Math.abs(o.position.y - slab.position.y) < q.h / 2 + hT * .3) { shatter(o, slab.position.clone(), 20); break; } }   /* 옆 건물을 덮치면 같이 무너져요 */
    if (ext() < 0 || t > 7) { buildings.push(slab); shatter(slab, slab.position.clone(), 16, true); crater(_t1.set(slab.position.x, 0, slab.position.z), Math.max(u.w, u.d) * .7, 2.2); shake = Math.max(shake, big ? 1.3 : .7); sfx.boom(big ? 1.4 : .8); if (big) { shockRing(_t1.set(slab.position.x, heightAt(slab.position.x, slab.position.z), slab.position.z), 26, 0xcfc8ba); impact(2); } if (opt.all && buildings.includes(low)) { low.userData.felled = 1; shatter(low, slab.position.clone(), 18); } return false; }
    return true; } });
}
/* 🗡️ 칼질: 3연속 콤보(내려베기 → 되돌려 가로베기 → 돌며 올려베기). 몸이 한 발 파고들고, 칼 궤적이 칼을 따라 남아요 */
let combo = 0, comboT = -9;
let cutCd = 0, cutHold = false; const CUT_CD = .38;
/* 🗡️ 베기 버튼: 톡 = 3연속 콤보(가까운 적에게 파고들어요) · 누른 채 끌기 = 끈 방향으로 검기 */
function quickCut(ang = null) { if (!started || P.down > 0 || slashWin) return false; endStealth(); if (ang !== null && cd.cleave <= 0) { cutAng = ang; cutCd = CUT_CD * .8; cast('cleave'); return true; } if (cutCd > 0) return false; cutCd = CUT_CD;
  const d = aimDir(); let e = null, bd = CAVE.on ? 7 : 17; for (const q of enemies) { const rel = _t1.copy(q.s.position).sub(P.pos), L = rel.length(); if (L < bd && (L < 3 || rel.dot(d) / L > .5)) { bd = L; e = q; } } if (e) { d.copy(e.s.position).sub(P.pos).normalize(); if (bd > 4) { P.vel.addScaledVector(d, (bd - 3) * 5.5); ACT.boom(_t1.copy(P.pos).add(_v.set(0, 1.2, 0)), d, .7); spawnAfter(.5); } }
  const dash = e && bd > 6; setTimeout(() => { const S = slashSwing(d, 1, ang); if (!CAVE.on) for (const b of [...buildings]) { const u = b.userData, f = _t1.copy(P.pos).addScaledVector(d, 4); if (Math.abs(f.x - b.position.x) < u.w / 2 && Math.abs(f.z - b.position.z) < u.d / 2 && P.pos.y + 1.4 < b.position.y + u.h / 2) { if (u.h < 9) cutBuilding(b, P.pos.y + 1.4, d.clone().setY(0).normalize()); else ACT.scorch(f.clone().addScaledVector(d, -1.6).setY(P.pos.y + 1.7), d.clone().setY(0).normalize().negate(), 2.2, b); break; } }
    for (const hb of bossHits()) if (hb.getWorldPosition(_t1).distanceTo(P.pos) < hb.userData.r * BOSS_S + 7) { bossHit(11, _t1.clone().lerp(P.pos, .5), 'cut'); break; } sendCast('cut', P.pos, d, ang === null ? 0 : n2(ang) || .001); return S; }, dash ? 90 : 0); return true; }
let cutAng = null;
function slashSwing(aim, pw = 1, ang = null) {
  const M = (REMOTE_H || hero).userData.motion; combo = time - comboT < 2.6 ? (combo + 1) % 3 : 0; comboT = time; if (ang !== null) combo = Math.abs(Math.sin(ang)) < .45 ? 1 : Math.sin(ang) > 0 ? 2 : 0;
  if (M) { M.combo = combo; } castPose('bigslash'); sfx.whoosh(); sfx.slash(Math.min(1.3, pw)); camKick = Math.max(camKick, 1.1); fovPunch = Math.max(fovPunch, 5);
  const d = aim.clone().normalize(), sg = ang !== null ? (Math.cos(ang) >= 0 ? -1 : 1) : combo === 1 ? -1 : 1, roll = ang !== null ? Math.atan(Math.tan(ang)) * 1 : [-.75, .10, .9][combo], c = P.pos.clone().add(_v.set(0, 1.7, 0)).addScaledVector(d, .5);
  P.vel.addScaledVector(_v.copy(d).setY(d.y * .3), 13);   /* 한 발 파고들기 */
  ACT.arc(c, d, roll, sg, 4.4 * Math.sqrt(pw), null, combo === 2 ? 3.4 : 2.7, .36); setTimeout(() => ACT.arc(c.clone().addScaledVector(d, .8), d, roll + .05, sg, 5.6 * Math.sqrt(pw), 0x3f8fd8, 2.3, .44), 34);
  const side = _v.crossVectors(new THREE.Vector3(0, 1, 0), d).normalize(), up = new THREE.Vector3().crossVectors(d, side), n = up.clone().multiplyScalar(Math.cos(roll)).addScaledVector(side, -Math.sin(roll)).normalize(); if (n.y < 0) n.negate();
  for (const e of [...enemies]) { const rel = _t1.copy(e.s.position).sub(P.pos), L = rel.length(); if (L < 7.2 * pw && (L < 2.4 || rel.dot(d) / L > .25)) slashEnemy(e, n, d); }
  if (CAVE.on) slashPurs(P.pos, 4.6, n, d); return { n, roll, sg }; }
/* ✂️ 적을 벤 순간: 멈칫 → 칼면대로 두 동강 → 갈라진 몸이 엇갈려 쓰러져요 (피 대신 마력이 새는 빛) */
function cutFx(p, n, dir, k = 1) { sfx.cut(k); hitstop = Math.max(hitstop, .085 * k); shake = Math.max(shake, .35); const s = _t2.crossVectors(n, dir).normalize(); for (let i = 0; i < (isTouch ? 16 : 26); i++) spark(_t3.copy(p).addScaledVector(s, rnd(-1.1, 1.1)), _v2.copy(dir).multiplyScalar(rnd(4, 18)).addScaledVector(s, rnd(-9, 9)).add(_v3.set(0, rnd(-1, 6), 0)), i % 3 ? 0xffb060 : 0xffffff, rnd(.3, .7), 12); if (REAL) { REAL.light(p, 0xffc080, 90, 18, .22); REAL.shock(p.clone(), 5, .25, .35); } }
function slashEnemy(e, n, dir) { const i = enemies.indexOf(e); if (i < 0 || locked()) return; const at = e.s.position.clone(); if (e.rival) at.y -= .35 + rnd(-.15, .2);
  if (e.noCut || (e.hp > 6 && !e.fly)) { cutFx(at, n, dir, .8); hitEnemy(e, true, P.pos); return; }
  let vis = []; if (e.body) { e.body.traverse((o) => { if (!o.visible && o.isMesh === undefined) return; }); if (!e.body.visible) { vis.push(e.body); e.body.visible = true; } }
  const parts = e.s.isSprite ? null : ACT.slice(e.s, n, at, _v3.copy(dir).multiplyScalar(5.5).clone()); vis.forEach((o) => (o.visible = false));
  if (!parts) { hitEnemy(e, true, P.pos); cutFx(at, n, dir, .8); return; }
  if (!applying && e.id) NET.ev('ek', e.id, n2(n.x), n2(n.y), n2(n.z), n2(dir.x), n2(dir.y), n2(dir.z)); cancelCast(e, false); enemies.splice(i, 1); scene.remove(e.s, e.h); if (applying) { const h = hitstop; cutFx(at, n, dir, .7); hitstop = h; } else cutFx(at, n, dir); }
function slashPurs(p, R, n, dir) { if (REMOTE) return; for (let i = STAGE.purs.length - 1; i >= 0; i--) { const q = STAGE.purs[i]; if (!q || Math.hypot(q.p.x - p.x, q.p.z - p.z) > R + .8 || Math.abs(q.p.y - p.y) > 5) continue; const at = q.p.clone().setY(q.p.y + rnd(1, 1.35)); const v = q.body && !q.body.visible; if (v) q.body.visible = true; const ok = ACT.slice(q.g, n, at, _v3.copy(dir).multiplyScalar(4).clone()); if (v) q.body.visible = false; cutFx(at, n, dir); pursHurt(i, 99); } }
function castCleave(pw = castPw) {
  const ca = cutAng; cutAng = null; const SL = slashSwing(aimDir(), pw, ca), steep = ca !== null && Math.abs(Math.sin(ca)) > .72; sfx.beam();
  const dir = aimDir().setY(0).normalize(), W = 16 * pw, y0 = P.pos.y + 1.4, pos = P.pos.clone().setY(y0).addScaledVector(dir, 3);
  const grp = new THREE.Group(), mk = (r0, r1, col, op) => { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 40, 1, -Math.PI * .42, Math.PI * .84), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })); if (REAL) REAL.k(m.material, 'slash'); m.rotation.x = -Math.PI / 2; grp.add(m); return m; };
  const blade = mk(W * .44, W * .5, 0xffffff, 1), glow = mk(W * .36, W * .5, 0x9fe8ff, .45), tail = mk(W * .3, W * .5, 0xbfe8ff, .18); tail.position.x = -3;
  grp.position.copy(pos); grp.rotation.y = Math.atan2(-dir.z, dir.x); grp.rotateX(clamp(SL.roll, -.5, .5) * -1); scene.add(grp);
  const side = new THREE.Vector3(-dir.z, 0, dir.x), hitB = new Set(), hitE = new Set(); let t = 0, step = 0, bossDone = false;
  clashBoltsLine(pos, dir, 90 * pw, W / 2);
  spells.push({ update(dt) {
    t += dt; pos.addScaledVector(dir, 95 * dt); grp.position.copy(pos); const k = Math.max(0, 1 - t / (.85 * pw)); blade.material.opacity = k; glow.material.opacity = .45 * k; tail.material.opacity = .18 * k;
    for (let i = 0; i < 3; i++) spark(_t1.copy(pos).addScaledVector(side, rnd(-W / 2, W / 2)), _v.copy(dir).multiplyScalar(-rnd(5, 15)), 0xdff4ff, .35, 0);
    const front = pos.clone().addScaledVector(dir, W * .45);
    for (const b of [...buildings]) { if (hitB.has(b)) continue; const rel = _v.copy(b.position).sub(front), lat = Math.abs(rel.dot(side)), al = Math.abs(rel.dot(dir)); if (lat < W / 2 + b.userData.w / 2 && al < Math.max(b.userData.w, b.userData.d) / 2 + 2) { hitB.add(b); if (steep) splitBuilding(b, [b.position.clone()], dir); else cutBuilding(b, y0, dir); } }
    for (const e of [...enemies]) { if (hitE.has(e)) continue; const rel = _v.copy(e.s.position).sub(front); const al = rel.dot(dir); if (Math.abs(rel.dot(side)) < W / 2 && al < 5 && al > (t < .07 ? -W * .45 - 5 : -5) && Math.abs(rel.y) < 7) { hitE.add(e); slashEnemy(e, SL.n, dir); } }
    if (CAVE.on) slashPurs(front, W * .5, SL.n, dir);
    if (!bossDone) for (const hb of bossHits()) if (hb.getWorldPosition(_t1).distanceTo(front) < hb.userData.r * BOSS_S + W / 2) { bossDone = true; bossHit(32 * pw, _t1.clone(), 'cut'); comicBurst(_t1, '#bfe8ff'); }
    step += 95 * dt; if (step > 4 && y0 - heightAt(pos.x, pos.z) < 9) { step = 0; crater(_t1.set(pos.x, 0, pos.z), 2.6 * pw, 3.4 * pw, true); }   // 땅을 가르면 물길이 생겨요
    if (t > .85 * pw) { scene.remove(grp); grp.children.forEach((m) => { m.geometry.dispose(); m.material.dispose(); }); return false; } return true; } });
}

/* 9 ☀️ 태양: 노란 마법진 위로 거대한 불덩이 태양이 생겨 천천히 떨어져요 */
const sunTex = canvasTex(256, (g, s) => { const c = s / 2, r = g.createRadialGradient(c, c, 0, c, c, c); r.addColorStop(0, '#fff6c0'); r.addColorStop(.5, '#ffb020'); r.addColorStop(1, '#ff5a08'); g.fillStyle = r; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 420; i++) { const x = Math.random() * s, y = Math.random() * s, rr = rnd(3, 14); g.fillStyle = `rgba(${255},${Math.floor(rnd(60, 200))},${Math.floor(rnd(0, 40))},${rnd(.15, .5)})`; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill(); } });
function castSun(pw = castPw) {
  castPose('meteor'); say('☀️ 태양 낙하', '#ffd060'); sfx.hum();
  const at = aimPoint(140, 25), R = SK.sun.splash * pw, top = at.clone().add(_v.set(0, 120, 0));
  const c1 = makeCircle(at.clone().setY(at.y + .4), new THREE.Vector3(0, 1, 0), R * 2.4, 0xffd040), c2 = makeCircle(at.clone().setY(at.y + .5), new THREE.Vector3(0, 1, 0), R * 1.4, 0xff7020);
  const sun = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), REAL ? Object.assign(sunMat.clone(), { uniforms: { uTime: SUN_U.uTime, uCol: { value: 0 } } }) : new THREE.MeshBasicMaterial({ map: sunTex, fog: false }));
  const corona = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xff8a20, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
  sun.position.copy(top); corona.position.copy(top); sun.scale.setScalar(.01); scene.add(sun, corona);
  const SR = R * .55; let t = 0;
  spells.push({ update(dt) {
    t += dt; c1.rotateZ(dt * .8); c2.rotateZ(-dt * 1.4); c1.material.opacity = c2.material.opacity = Math.min(1, t * 2);
    const grow = sstep(0, 1.2, t); sun.scale.setScalar(SR * grow); sun.rotation.y += dt * .5; corona.scale.setScalar(SR * 4.2 * grow * (1 + Math.sin(t * 20) * .05));
    if (t > 1.2) { const k = sstep(1.2, 3, t); sun.position.lerpVectors(top, at, k * k); corona.position.copy(sun.position); shake = Math.max(shake, .2 + k * .5); darkTarget = Math.max(darkTarget, -.0); } if (REAL) REAL.light(sun.position, 0xffa040, 5200 * grow, 190, .4);
    for (let i = 0; i < 4; i++) { const p = _t1.copy(sun.position).add(_v.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(SR * grow)); spark(p, _v.copy(p).sub(sun.position).normalize().multiplyScalar(rnd(4, 14)), Math.random() < .5 ? 0xffc040 : 0xff5a10, .8, -1); }
    if (t >= 3) {
      killMesh(sun, corona, c1, c2); impact(6); hitstop = .12; slowmo = .5; shake = 2.6; fovPunch = 18; sfx.boom(2.2); comicBurst(at, '#ffb020');
      crater(at, R * .8, 10 * pw); scorch(at, R * 2.2); blastArea(at, R * 1.15, 62 * pw, true);
      shockRing(at, R * 4, 0xffc040); shockRing(at, R * 2.6, 0xffffff); burst(at, isTouch ? 260 : 400, 46, 0xffa030, 1.5);
      for (let i = 0; i < 24; i++) { const a = rnd(0, 6.283), r = rnd(0, R); puff(_t1.set(at.x + Math.cos(a) * r, at.y + rnd(0, 6), at.z + Math.sin(a) * r), rnd(12, 24), i % 3 ? 0xff6a18 : 0x3a302c, 3, i % 3 !== 0); }
      crackle(at.clone().add(_v.set(0, 4, 0)), R * 1.4, 7, 0xffe0a0); burning(at, R, 8); return false; }
    return true; } });
}

/* 10 ⚡ 번개: 하늘에서 내리꽂히고 가까운 적들로 사슬처럼 튀어요 */

/* 11 🌪️ 바람: 넓은 돌풍이 파편·적·마법탄을 쓸어 날려요 */
function castWind(pw = castPw) {
  castPose('fire'); sfx.whoosh(); say('🌪️ 돌풍', '#e8fff4');
  const dir = aimDir().setY(0).normalize(), side = new THREE.Vector3(-dir.z, 0, dir.x), W = 26 * pw, pos = P.pos.clone().addScaledVector(dir, 2), hit = new Set(); let t = 0;
  spells.push({ update(dt) {
    t += dt; pos.addScaledVector(dir, 70 * dt);
    for (let i = 0; i < 8; i++) { const p = _t1.copy(pos).addScaledVector(side, rnd(-W / 2, W / 2)); p.y = heightAt(p.x, p.z) + rnd(.5, 8); spark(p, _v.copy(dir).multiplyScalar(rnd(30, 60)).add(_v2.set(0, rnd(0, 3), 0)), 0xf4fff8, .5, 0); }
    if (Math.random() < .5) puff(_t1.copy(pos).addScaledVector(side, rnd(-W / 2, W / 2)).setY(heightAt(pos.x, pos.z) + 1), 4, 0xc8c2b0, 1.2);
    for (const c of chunks) { const rel = _v.copy(c.p).sub(pos); if (Math.abs(rel.dot(side)) < W / 2 && Math.abs(rel.dot(dir)) < 6) { c.rest = 0; c.held = 0; c.v.addScaledVector(dir, 50 * dt * 10).y += 8 * dt * 10; } }
    for (const e of [...enemies]) { if (hit.has(e)) continue; const rel = _v.copy(e.s.position).sub(pos); if (Math.abs(rel.dot(side)) < W / 2 && Math.abs(rel.dot(dir)) < 6) { hit.add(e); hitEnemy(e, pw > 1.5, pos.clone().addScaledVector(dir, -10)); } }
    clashBoltsNear(pos, W / 2); if (pw > 1.5) killTrees(pos, W / 3);
    return t < .9 * pw; } });
}

/* 12 ⛰️ 대지: 조준한 방향으로 땅이 솟구치며 바위 가시가 줄지어 터져 나와요 */
function castEarth(pw = castPw) {
  castPose('sinkhole'); say('⛰️ 대지 융기', '#d8c8a0'); sfx.crumble();
  const dir = aimDir().setY(0).normalize(), n = Math.round(10 * pw), spikes = []; let t = 0, made = 0;
  spells.push({ update(dt) {
    t += dt;
    while (made < n && t > made * .06) { const p = P.pos.clone().addScaledVector(dir, 7 + made * 3.6); p.y = heightAt(p.x, p.z); made++;
      crater(p, 4.5, -2.6 * pw, false);   // 음수 깊이 = 땅이 솟아요
      if (KW.on) armyHit(p, 5.5 * pw, 9);
      const h = rnd(6, 11) * pw, m = REAL ? new THREE.Mesh(REAL.displace(new THREE.ConeGeometry(rnd(1.5, 2.3) * pw, h, 14, 9), 1.5 * pw, .42), (REAL.rockM ||= REAL.std('rock', 0x7a6e62))) : new THREE.Mesh(new THREE.ConeGeometry(rnd(1.3, 2) * pw, h, 6), MATS.stone); m.castShadow = true; m.position.set(p.x + rnd(-1, 1), p.y - h / 2, p.z + rnd(-1, 1)); m.rotation.set(rnd(-.25, .25), rnd(0, 6), rnd(-.25, .25)); scene.add(m);
      spikes.push({ m, h, y1: p.y + 2.6 * pw + h * .35, t: 0 }); shake = Math.max(shake, .35);
      for (let k = 0; k < 6; k++) addChunk(_t1.set(p.x + rnd(-2, 2), p.y + 1, p.z + rnd(-2, 2)), _t2.set(rnd(-4, 4), rnd(8, 16), rnd(-4, 4)), rnd(.4, 1), GROUND_COL);
      for (const e of [...enemies]) if (Math.hypot(e.s.position.x - p.x, e.s.position.z - p.z) < 4.5 * pw && e.s.position.y < p.y + h) { hitEnemy(e, true, p.clone().add(_v.set(0, -5, 0))); }
      for (const b of [...buildings]) if (Math.hypot(b.position.x - p.x, b.position.z - p.z) < Math.max(b.userData.w, b.userData.d) / 2 + 2.5) shatter(b, p.clone().add(_v.set(0, -6, 0)), 30);
      for (const hb of bossHits()) if (hb.getWorldPosition(_t1).distanceTo(p) < hb.userData.r * BOSS_S + 6) bossHit(8 * pw, p);
      if (P.pos.distanceTo(p) < 3) P.vel.y += 18; }
    for (const s of spikes) { s.t += dt; s.m.position.y += (s.y1 - s.m.position.y) * Math.min(1, dt * 14); if (s.t > 6) s.m.position.y -= dt * 6; }
    if (t > 7.5) { spikes.forEach((s) => { scene.remove(s.m); s.m.geometry.dispose(); }); return false; }
    return true; } });
}

/* ---------- 🌊 성벽 쓰나미: 성벽 높이 물벽이 솟아올라 휩쓸어요 (셰이더 물결·포말·물보라) ---------- */
function castTsunami(pw = castPw) {
  castPose('tsunami'); say('🌊 성벽 쓰나미', '#9fe8ff'); sfx.crumble();
  const dir = aimDir().setY(0).normalize(), side = new THREE.Vector3(-dir.z, 0, dir.x);
  const W = 96 * pw, H = 36 * pw, start = P.pos.clone().addScaledVector(dir, 10);
  const uni = { uT: { value: 0 }, uRise: { value: 0 }, uFade: { value: 1 } };
  const vert = `uniform float uT; uniform float uRise; varying vec2 vUv; varying float vFoam;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
    float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
    void main(){ vUv = uv; vec3 p = position;
      float top = smoothstep(.45, 1., uv.y);
      float n = noise(vec2(uv.x * 14., uT * .9)) * .6 + noise(vec2(uv.x * 34. + 7., uT * 1.7)) * .4;
      p.z += top * top * 9. * uRise + sin(uv.x * 40. + uT * 3.) * .5 * uv.y;   // 마루가 앞으로 말려 넘어가요
      p.y += (n - .5) * 4.5 * top * uRise;
      p.z += (noise(vec2(uv.x * 9., uv.y * 3. - uT * 1.2)) - .5) * 3.2 * uv.y;
      vFoam = n;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`;
  const frag = `uniform float uT; uniform float uFade; varying vec2 vUv; varying float vFoam;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
    float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
    void main(){
      vec3 deep = vec3(.015,.16,.34), mid = vec3(.02,.45,.66), lite = vec3(.25,.85,.95), foamC = vec3(.97,1.,1.);
      float flow = noise(vec2(vUv.x * 60., vUv.y * 7. - uT * 2.6));
      float streak = noise(vec2(vUv.x * 160., vUv.y * 4. - uT * 3.4));
      vec3 col = mix(deep, mid, smoothstep(0., .55, vUv.y));
      col = mix(col, lite, smoothstep(.5, .92, vUv.y) * (.45 + .55 * flow));
      float foam = smoothstep(.78, .98, vUv.y + (vFoam - .5) * .22) + smoothstep(.72, .95, flow * .6 + streak * .55) * smoothstep(.35, .9, vUv.y);
      col = mix(col, foamC, clamp(foam, 0., 1.));
      col += lite * pow(streak, 3.) * .35;   // 물결 반짝임
      float edge = smoothstep(0., .06, vUv.x) * smoothstep(1., .94, vUv.x);
      float a = (.88 - .25 * vUv.y + foam * .12) * edge * uFade;
      gl_FragColor = vec4(col, a); }`;
  const grp = new THREE.Group(); scene.add(grp);
  const layers = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W * (1 - i * .07), H * (1 - i * .13), 96, 28),
      new THREE.ShaderMaterial({ uniforms: uni, vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    m.position.z = -i * 3.2; m.renderOrder = 20 + i; grp.add(m); layers.push(m);
  }
  // 마루 포말 파티클
  const FN = isTouch ? 500 : 1100, fPos = new Float32Array(FN * 3), fSeed = new Float32Array(FN);
  for (let i = 0; i < FN; i++) { fSeed[i] = Math.random(); }
  const fGeo = new THREE.BufferGeometry(); fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  const foamPts = new THREE.Points(fGeo, new THREE.PointsMaterial({ size: 1.5, map: softTex, color: 0xf4fdff, transparent: true, opacity: .95, depthWrite: false }));
  foamPts.frustumCulled = false; foamPts.renderOrder = 24; grp.add(foamPts);
  // 물보라 안개
  const mists = [];
  for (let i = 0; i < 26; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xcdf2ff, transparent: true, opacity: 0, depthWrite: false }));
    s.userData = { x: rnd(-W / 2, W / 2), y: rnd(.55, 1.05), ph: rnd(0, 6.28) }; s.renderOrder = 25; grp.add(s); mists.push(s); }
  grp.position.copy(start); grp.lookAt(start.clone().add(dir));
  const hitSet = new Set(); let t = 0, dist = 10, boomed = false;
  spells.push({ update(dt) {
    t += dt; uni.uT.value = t;
    const rise = Math.min(1, t / 1.1); uni.uRise.value = rise * rise * (3 - 2 * rise);
    const speed = 30 * pw * Math.min(1, t / .8 + .25); dist += speed * dt;
    const c = P.pos.clone().addScaledVector(dir, dist);
    const gy = heightAt(c.x, c.z);
    grp.position.set(c.x, gy + H / 2 * uni.uRise.value - 2, c.z);
    grp.scale.y = Math.max(.02, uni.uRise.value);
    if (t > 3.4) uni.uFade.value = Math.max(0, 1 - (t - 3.4) / 1.1);
    // 포말: 마루에서 솟았다 떨어져요
    for (let i = 0; i < FN; i++) { const sd = fSeed[i], cyc = (t * (.55 + sd * .5) + sd * 7) % 1;
      fPos[i * 3] = (sd - .5) * W + Math.sin(sd * 40 + t * 2) * 1.2;
      fPos[i * 3 + 1] = H / 2 - 1 + Math.sin(cyc * Math.PI) * (3 + sd * 5) - cyc * 7;
      fPos[i * 3 + 2] = 4 + cyc * 9 + Math.sin(sd * 90) * 2; }
    fGeo.attributes.position.needsUpdate = true;
    foamPts.material.opacity = .95 * uni.uFade.value;
    for (const s of mists) { const u = s.userData, k = .5 + .5 * Math.sin(t * 1.6 + u.ph);
      s.position.set(u.x, H * (u.y - .5) + k * 4, 6 + k * 5); const sc = 10 + k * 16; s.scale.set(sc, sc * .62, 1);
      s.material.opacity = .34 * uni.uRise.value * uni.uFade.value * k; }
    shake = Math.max(shake, .55 * uni.uRise.value * uni.uFade.value);
    if (!boomed && rise >= 1) { boomed = true; sfx.boom(.8); }
    // 휩쓸기: 물벽 앞면에 닿은 적·건물·보스
    const front = c.clone().addScaledVector(dir, 5);
    for (const e of [...enemies]) { if (hitSet.has(e)) continue; const rel = e.s.position.clone().sub(front);
      if (Math.abs(rel.dot(dir)) < 7 && Math.abs(rel.dot(side)) < W / 2 && e.s.position.y < gy + H) { hitSet.add(e); hitEnemy(e, true, front.clone().add(_v.set(0, -8, 0))); burst(e.s.position, 26, 15, 0xbdf0ff, .8, 12); } }
    for (const b of [...buildings]) { if (hitSet.has(b)) continue; const rel = b.position.clone().sub(front);
      if (Math.abs(rel.dot(dir)) < 8 && Math.abs(rel.dot(side)) < W / 2) { hitSet.add(b); shatter(b, front.clone().add(_v.set(0, -6, 0)), 42); burst(b.position.clone().add(_v.set(0, 6, 0)), 30, 16, 0xd8f6ff, .9, 12); } }
    for (const hb of bossHits()) { if (hitSet.has(hb)) continue; const hp = hb.getWorldPosition(_t1), rel = hp.clone().sub(front);
      if (Math.abs(rel.dot(dir)) < 9 && Math.abs(rel.dot(side)) < W / 2) { hitSet.add(hb); bossHit(34 * pw, front); } }
    if (Math.random() < .8) { const p = front.clone().addScaledVector(side, rnd(-W / 2, W / 2)); p.y = gy + H * rnd(.7, 1.02);
      spark(p, _v2.copy(dir).multiplyScalar(rnd(6, 16)).add(_v.set(0, rnd(2, 9), 0)), 0xdff8ff, rnd(.5, 1.1), 13); }
    if (t > 4.6) { scene.remove(grp); layers.forEach((m) => { m.geometry.dispose(); m.material.dispose(); });
      fGeo.dispose(); foamPts.material.dispose(); mists.forEach((s) => s.material.dispose()); return false; }
    return true; } });
}

/* ---------- 시전 입구 (버튼·키·음성·손 모두 여기로) ---------- */
const CASTERS = { fire: castFire, blackhole: castBlackhole, kon: castKon, aptdrop: castApt, sinkhole: castSink, domain: castDomain, barrier: castBarrier, cleave: castCleave, sun: castSun, thunder: castThunder, wind: castGravity, earth: castEarth, tsunami: castTsunami, mirror: castMirror };
function cast(key, src = '') {
  if (!started) return false; if (key !== 'dash' && key !== 'barrier' && key !== 'mirror') endStealth();
  if (key === 'zolt') { zoltraak(); return true; }
  if (key === 'zoltc') { if (cd.zolt > 0) return false; say('⚡ 폭발 빔 — 대폭발', '#fff2c0'); zoltCharged(1.3); return true; }
  if (key === 'dash') { if (P.dash > 0) return false; P.dash = .35; const dd = dashDirO ? _t2.copy(dashDirO) : MV.lengthSq() > .01 ? _t2.copy(MV).setY(0).normalize() : _t2.copy(aimDir()).setY(0).normalize(); dashDirO = null; acroOnDash(dd.clone()); P.vel.addScaledVector(dd, 38); camKick = .8; sfx.whoosh(); return true; }
  const s = SK[key]; if (!s || !CASTERS[key]) return false;
  if (key !== 'barrier' && key !== 'mirror') fallBoost();
  if (SPACE.on && ['aptdrop', 'sinkhole', 'earth', 'thunder', 'tsunami'].includes(key)) { say('🌌 땅도 구름도 없는 우주에선 못 써요', '#bcd4ff'); return false; }
  if (SPACE.eat && key !== 'barrier') { say('💀 결계가 펼쳐진 동안엔 지켜볼 수밖에 없다', '#ffb0a0'); return false; }
  if (key === 'domain' && FIN.on && FIN.phase === 'fight') { say('💀 마지막 해골이 결계를 막고 있어요 — 영역해제 없이 겨뤄야 해요', '#ffb0a0'); return false; }
  if (key === 'domain' && domainOn) { say('💀 결계가 이미 펼쳐져 있어요 — 끝나고 10초 뒤에 또 쓸 수 있어요', '#ffb0a0'); return false; }   // 동시에 두 번 금지
  if (CAVE.on && ['aptdrop', 'sinkhole', 'domain', 'sun', 'tsunami'].includes(key)) { say('🕳 좁은 동굴 안에선 못 써요', '#cfb8ff'); return false; }
  if (s.lock && LS.get(s.lock) !== '1') { say('🔒 2장 「거울 숲의 여우」를 깨면 열려요', '#aab'); return false; }
  if (cd[key] > 0) { say(`${s.em} ${Math.ceil(cd[key])}초`, '#aaa'); return false; }
  cd[key] = key === 'domain' ? 10 : domainOn ? s.cd * .3 : s.cd; const ang = key === 'cleave' && cutAng !== null ? cutAng || .001 : 0, ad = aimDir(); sendCast(key, P.pos, ad, n2(ang)); CASTERS[key](); if (src) say(`${s.em} ${src === 'full' ? '풀차지 ' : ''}${s.kr}`, src === 'full' ? '#ffe9a8' : '#fff'); return true;
}

/* ---------- 입력: 키보드·마우스 (좌클릭 짧게 = 빔, 길게 = 기 모아 대폭발) ---------- */
const keys = {}; let started = false; const SPAWN = { x: 14, z: 20, yaw: 0 };   // 큰길 한복판: 북쪽으로 고층 빌딩 사이가 트여 보이는 자리
document.body.classList.add('menu');
$('start').addEventListener('pointerdown', (e) => { const mode = e.target.dataset && e.target.dataset.mode; if (!mode) return; started = true; window.__runStart = Date.now(); document.body.classList.remove('menu'); introT = 2.4; P.pos.set(SPAWN.x, heightAt(SPAWN.x, SPAWN.z) + .3, SPAWN.z); P.yaw = SPAWN.yaw; P.pitch = -.02; if (mode === 'friend') setTimeout(() => NET.invite(), 350); STAGE.on = true; STAGE.phase = 'legion'; for (const e of enemies) e.cd = rnd(8, 11); setTimeout(() => { const lab = new URLSearchParams(location.search).get('lab'); if (lab === 'ik') makeIKLab(); }, 50); $('start').remove(); sfx.init(); if (!isTouch) canvas.requestPointerLock?.(); });   // 모든 모드 통합: 기본→밤→동굴탐험 한 흐름만
addEventListener('keydown', (e) => { if (e.code === 'KeyJ' && !e.repeat) quickCut(); if (e.code === 'Tab' && started) { e.preventDefault(); QUEST.show(!QUEST.open); } });
const KEYMAP = { Digit1: 'fire', Digit2: 'blackhole', Digit3: 'kon', Digit4: 'aptdrop', Digit5: 'sinkhole', Digit6: 'domain', Digit7: 'barrier', Digit8: 'cleave', Digit9: 'thunder', Digit0: 'wind', KeyT: 'thunder', KeyG: 'wind', KeyE: 'earth', KeyM: 'mirror', KeyU: 'tsunami' };
let kdT = 0, kdC = '';
addEventListener('keydown', (e) => { keys[e.code] = true; if (!started || e.repeat) return;
  if (e.code === 'Space' || e.code === 'ControlLeft') { const now = performance.now(); if (kdC === e.code && now - kdT < 320) { castWarp(e.code === 'Space' ? 1 : -1); kdT = 0; } else { kdT = now; kdC = e.code; } }
  if (e.code === 'KeyV' && TINY.on) climbGo(); if (e.code === 'KeyL') SW.lamp.on = true; if (e.code === 'KeyR') reset(); if (e.code === 'KeyV') toggleFP(); if (e.code === 'KeyB') summonBoss(); if (e.code === 'KeyQ') castStealth(); if (e.code === 'KeyX' && CAVE.on) CAVE.hush = true; if (e.code === 'KeyF') chargeStart(); if (KEYMAP[e.code]) skillChargeStart(KEYMAP[e.code]); });
addEventListener('keyup', (e) => { keys[e.code] = false; if (e.code === 'KeyL') SW.lamp.on = false; if (e.code === 'KeyX') CAVE.hush = false; if (e.code === 'KeyF') chargeEnd(); if (KEYMAP[e.code] && skc.key === KEYMAP[e.code]) skillChargeEnd(); });
canvas.addEventListener('mousedown', (e) => { if (!started) return; if (!isTouch && document.pointerLockElement !== canvas) canvas.requestPointerLock?.(); if (e.button === 0) { if (slashWin) { mouseDraw = true; slashWin.cur = [{ x: innerWidth / 2, y: innerHeight * .45 }]; slashWin.strokes.push(slashWin.cur); } else chargeStart(); } if (e.button === 2) { scope = !scope; $('scb').classList.toggle('on', scope); } });
addEventListener('mouseup', (e) => { if (e.button === 0) { mouseDraw = false; chargeEnd(); } });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => { if (slashWin && mouseDraw && slashWin.cur && document.pointerLockElement === canvas) { const l = slashWin.cur[slashWin.cur.length - 1]; slashWin.cur.push({ x: clamp(l.x + e.movementX * 1.6, 0, innerWidth), y: clamp(l.y + e.movementY * 1.6, 0, innerHeight) }); return; }
  if (document.pointerLockElement === canvas) { const sn = (scope ? .3 : 1) * CFG.sens; P.yaw -= e.movementX * .0022 * sn; P.pitch = clamp(P.pitch - e.movementY * .0022 * sn, -1.3, 1.2); } });

/* ---------- 🪐 중력 (바람을 바꿈): 누르고 있으면 주변 파편·적을 끌어모아 뭉치고, 놓으면 조준점으로 던져요 ---------- */
let gravHold = null;
function gravStart() { gravHold = { set: new Set(), es: new Set(), t: 0, ripped: false, circ: darkCircle(P.pos.clone(), new THREE.Vector3(0, 1, 0), 1) }; sfx.hum(); castPose('blackhole'); }
function gravUpdate(dt, R) {
  const G = gravHold; if (!G) return; G.t += dt; const c0 = _t1.copy(P.pos).add(_v.set(0, 3, 0)).addScaledVector(AIM.dir, 9);
  G.circ.position.copy(P.pos).setY(heightAt(P.pos.x, P.pos.z) + .4); G.circ.rotation.set(-Math.PI / 2, 0, G.t * 2); G.circ.scale.setScalar(R * 1.2); setDarkOp(G.circ, Math.min(1, G.t * 3));
  for (const c of chunks) if (!c.dead && !c.held && G.set.size < 140 && c.p.distanceTo(P.pos) < R) { c.held = 1; G.set.add(c); }
  if (!G.ripped && G.t > .25 && G.set.size < 15) { G.ripped = true; const p = P.pos.clone().addScaledVector(_v.copy(AIM.dir).setY(0).normalize(), 10); crater(p.setY(0), 7, 3.5);   // 모을 게 없으면 땅을 뜯어내요
    const b = buildings.slice().sort((a, c) => a.position.distanceTo(P.pos) - c.position.distanceTo(P.pos))[0]; if (b && b.position.distanceTo(P.pos) < 45) shatter(b, b.position.clone(), -4); }
  let i = 0; for (const c of G.set) { if (c.dead) { G.set.delete(c); continue; } i++; const a = G.t * (2 + (i % 4)) + i * 2.399, r = 2 + (i % 9) * .55 + R * .04;
    _v.set(c0.x + Math.cos(a) * r, c0.y + Math.sin(a * 1.3) * 1.6, c0.z + Math.sin(a) * r); c.p.lerp(_v, Math.min(1, dt * 4)); _q.setFromEuler(_e.set(dt * 3, dt * 2, 0)); c.q.multiply(_q); c.rest = 0; }
  for (const e of enemies) if (!G.es.has(e) && e.s.position.distanceTo(P.pos) < R * .8) G.es.add(e);
  for (const e of G.es) { if (!enemies.includes(e)) { G.es.delete(e); continue; } e.pull = 1; e.fly = null; e.s.position.lerp(_v.copy(c0).add(_v2.set(0, 3, 0)), Math.min(1, dt * 3)); }
  if (Math.random() < .8) { const a = rnd(0, 6.283), r = rnd(4, R); _t2.set(P.pos.x + Math.cos(a) * r, P.pos.y + rnd(0, 6), P.pos.z + Math.sin(a) * r); spark(_t2, _v2.copy(c0).sub(_t2).multiplyScalar(2), 0xc9a8ff, .4, 0); }
  P.vel.multiplyScalar(.92);
}
function gravThrow(pw) {
  const G = gravHold; if (!G) return; gravHold = null; killDark(G.circ); const tgt = AIM.point.clone(); let n = 0;
  for (const c of G.set) { if (c.dead) continue; n++; c.held = 0; c.rest = 0; c.thrown = 2.5; c.v.copy(tgt).sub(c.p).normalize().multiplyScalar(rnd(75, 100)).add(_v.set(rnd(-4, 4), rnd(-2, 4), rnd(-4, 4))); }
  for (const e of G.es) if (enemies.includes(e)) { e.pull = null; hitEnemy(e, true, P.pos); if (e.fly) e.fly.v.copy(tgt).sub(e.s.position).normalize().multiplyScalar(65); }
  castPose('fire'); sfx.whoosh(); sfx.boom(.8); impact(2); shake = Math.max(shake, .6); camKick = 1;
  const dist = tgt.distanceTo(P.pos), R = (8 + n * .06) * pw;
  setTimeout(() => { crater(tgt.clone().setY(heightAt(tgt.x, tgt.z)), R * .7, 2.5 * pw); blastArea(tgt, R, 30 * pw, true); comicBurst(tgt, '#c9a8ff'); shockRing(tgt, R * 2.5, 0xc9a8ff); sfx.boom(1.2); }, dist / 90 * 1000);
  say(`🪐 중력 투척 ×${n}`, '#e0c8ff');
}
function castGravity(pw = castPw) {
  if (gravHold) { gravThrow(pw); return; }
  gravStart(); let t = 0; spells.push({ update(dt) { t += dt; gravUpdate(dt, 30 * pw); if (t > 1) { gravThrow(pw); return false; } return !!gravHold; } });
}
function thrownHit(c) {   // 던진 파편이 건물·적·마왕에 부딪혀요
  for (const hb of bossHits()) if (hb.getWorldPosition(_t2).distanceTo(c.p) < hb.userData.r * BOSS_S + c.s) { bossHit(3 + c.s * 2.5, c.p.clone()); c.thrown = 0; c.v.multiplyScalar(-.2); return; }
  for (const e of enemies) if (e.s.position.distanceTo(c.p) < 2.6) { hitEnemy(e, true, c.p); c.thrown = 0; return; }
  for (const b of buildings) { const u = b.userData, lp = _v.copy(c.p).sub(b.position); if (Math.abs(lp.x) < u.w / 2 && Math.abs(lp.y) < u.h / 2 && Math.abs(lp.z) < u.d / 2) { shatter(b, c.p.clone(), 22); c.thrown = 0; return; } }
}

/* ---------- 🗡️ 그어서 베기: 베기 버튼을 누른 채 화면에 선을 그으면, 그 선 모양 그대로 세상이 잘려요 ---------- */
const slashDraw = { pts: [], id: null };
const slashTubeGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).rotateX(Math.PI / 2), ENEMY_CHUNK = new THREE.Color(0xc8282a);
function splitBuilding(b, pts, camDir) { if (locked()) return; if (b.userData.id && buildings.includes(b)) { const c = pts.reduce((a, p) => [a[0] + p.x / pts.length, a[1] + p.z / pts.length], [0, 0]); worldEv('v', b.userData.id, n1(c[0]), n1(c[1]), n2(camDir.x), n2(camDir.z)); }   // 세로로 그으면 건물이 둘로 갈라져 양쪽으로 넘어져요
  const u = b.userData, i = buildings.indexOf(b); if (i < 0) return; buildings.splice(i, 1); scene.remove(b);
  const n = new THREE.Vector3(-camDir.z, 0, camDir.x), ax = Math.abs(n.x) > Math.abs(n.z) ? 'x' : 'z', avg = pts.reduce((a, p) => a + p[ax], 0) / pts.length;
  const span = ax === 'x' ? u.w : u.d, lo = b.position[ax] - span / 2, hi = lo + span, cutAt = clamp(avg, lo + 1, hi - 1), type = u.type || 'apt';
  [[lo, cutAt, -1], [cutAt, hi, 1]].forEach(([a, c, sg]) => {
    const L = c - a, w = ax === 'x' ? L : u.w, d = ax === 'z' ? L : u.d;
    const m = new THREE.Mesh(boxGeo(w, u.h, d, TILE[type]), b.material); m.castShadow = true; m.position.copy(b.position); m.position[ax] = (a + c) / 2; m.userData = { ...u, w, d }; scene.add(m); m.userData.felled = true; m.userData.inst = 0; m.userData.id = 0; { const e = new THREE.Vector3(); e[ax] = -sg * L / 2; ACT.hotEdge(m, e, ax === 'x' ? -.0 : w, ax === 'x' ? d : -.0, 2.4, u.h); }
    const axis = ax === 'x' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0), dirv = new THREE.Vector3(); dirv[ax] = sg;
    const pivot = m.position.clone(); pivot[ax] += sg * L / 2; pivot.y = b.position.y - u.h / 2; const off = m.position.clone().sub(pivot); let t = 0, ang = 0;
    spells.push({ update(dt) { t += dt; ang = Math.min(1.45, ang + dt * (.2 + t * 1.7)); const q = new THREE.Quaternion().setFromAxisAngle(axis, ang * sg * (ax === 'x' ? -1 : 1));
      m.position.copy(pivot).add(off.clone().applyQuaternion(q)); m.quaternion.copy(q);
      if (ang >= 1.45) { buildings.push(m); shatter(m, pivot.clone().addScaledVector(dirv, u.h * .5), 18, true); crater(pivot.clone().addScaledVector(dirv, u.h * .6).setY(0), Math.max(w, d), 2.2); shake = Math.max(shake, .8); sfx.boom(.9); return false; }
      return true; } }); });
  if (b.geometry !== bGeo) b.geometry.dispose(); burst(b.position, 60, 18, 0xffffff, .6);
}
function slashFlight(near, world, pw) {   // 그은 모양 그대로 빛이 날아가요 (친구 화면에서도 같은 함수로 재생)
  const mk = (r, col, op) => { const m = new THREE.Mesh(slashTubeGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false })); m.scale.set(r, r, 1); scene.add(m); return m; };
  const segs = []; for (let i = 0; i < world.length - 1; i++) segs.push([mk(.9 * pw, 0x9fe8ff, .65), mk(.3 * pw, 0xffffff, 1)]);
  const cur = near.map((v) => v.clone()); let t = 0;   // 그린 모양 그대로 빛이 날아가요
  spells.push({ update(dt) { t += dt; const k = Math.min(1, t / .26), e = k * k;
    for (let i = 0; i < cur.length; i++) cur[i].lerpVectors(near[i], world[i], e);
    segs.forEach(([a, b], i) => { for (const m of [a, b]) { const L = cur[i].distanceTo(cur[i + 1]) || .01; m.position.copy(cur[i]).lerp(cur[i + 1], .5); m.lookAt(cur[i + 1]); m.scale.z = L; } });
    if (Math.random() < .7) spark(cur[Math.floor(Math.random() * cur.length)], _v.set(rnd(-3, 3), rnd(-3, 3), rnd(-3, 3)), 0xdff4ff, .4, 0);
    if (k >= 1) { fadeMeshes(segs.flat(), .35); return false; } return true; } });
}
function cleaveDrawn(pts, pw) {
  const sp = [pts[0]]; let acc = 0; for (let i = 1; i < pts.length; i++) { acc += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); if (acc > 10) { sp.push(pts[i]); acc = 0; } } if (sp.length < 2) sp.push(pts[pts.length - 1]);
  const rc = new THREE.Raycaster(); rc.layers.enable(LAY); const nd = new THREE.Vector2(), camD = fp ? 0 : camera.position.distanceTo(P.pos) + 1, objs = [...buildings, ground, ...bossHits()];
  const world = [], cutB = new Map(), hitE = new Set(), hitBoss = [], trench = [], vert = Math.abs(pts[pts.length - 1].y - pts[0].y) > Math.abs(pts[pts.length - 1].x - pts[0].x);
  for (const p of sp) { rc.setFromCamera(nd.set(p.x / innerWidth * 2 - 1, -(p.y / innerHeight) * 2 + 1), camera); rc.far = 170 * pw;
    const hs = rc.intersectObjects(objs, false).filter((h) => h.distance > camD);
    for (const e of enemies) { const c = _t3.copy(e.s.position).add(_v3.set(0, 1.2, 0)); if (rc.ray.distanceToPoint(c) < 2.4 && rc.ray.origin.distanceTo(c) < (hs[0] ? hs[0].distance + 3 : 170)) hitE.add(e); }
    world.push(hs[0] ? hs[0].point.clone() : rc.ray.origin.clone().addScaledVector(rc.ray.direction, 60));
    for (const h of hs) { const o = h.object;
      if (o === ground) { trench.push(h.point.clone()); break; }
      if (o.userData.mult) { hitBoss.push(h.point.clone()); break; }
      if (buildings.includes(o)) { const r = cutB.get(o) || { ys: [], pts: [] }; r.ys.push(h.point.y); r.pts.push(h.point.clone()); cutB.set(o, r); } } }
  const near = sp.map((q) => { rc.setFromCamera(nd.set(q.x / innerWidth * 2 - 1, -(q.y / innerHeight) * 2 + 1), camera); return rc.ray.origin.clone().addScaledVector(rc.ray.direction, (fp ? 2 : camera.position.distanceTo(P.pos)) + 3); });
  slashFlight(near, world, pw); { const st = Math.max(1, Math.ceil(world.length / 40)); NET.ev('dr', n2(pw), world.filter((_, i) => i % st === 0 || i === world.length - 1).map((q) => [n1(q.x), n1(q.y), n1(q.z)]), n2(Math.atan2(-(pts[pts.length - 1].y - pts[0].y), pts[pts.length - 1].x - pts[0].x))); }
  const p0 = pts[0], p1 = pts[pts.length - 1], SL = slashSwing(aimDir(), pw, Math.atan2(-(p1.y - p0.y), p1.x - p0.x)); sfx.beam(); impact(1); shake = Math.max(shake, .5); say('🗡️ 그은 모양대로 베기', '#dff4ff');
  const camDir = camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize(), camF = camera.getWorldDirection(new THREE.Vector3()), camR = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), camU = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion), cutN = camR.multiplyScalar((p1.y - p0.y) / (Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1)).addScaledVector(camU, (p1.x - p0.x) / (Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1)); if (cutN.y < 0) cutN.negate(); ACT.screenCut(p0.x / innerWidth, 1 - p0.y / innerHeight, p1.x / innerWidth, 1 - p1.y / innerHeight, Math.min(1.3, pw * .8));
  setTimeout(() => {
    for (const [b, r] of cutB) { if (!buildings.includes(b)) continue; if (vert) splitBuilding(b, r.pts, camDir); else cutBuilding(b, r.ys.reduce((a, c) => a + c, 0) / r.ys.length, camDir); }
    for (const e of hitE) if (enemies.includes(e)) { for (let i = 0; i < (isTouch ? 8 : 12); i++) addChunk(_tw.copy(e.s.position).add(_v.set(rnd(-.8, .8), rnd(.5, 2.5), rnd(-.8, .8))), _v2.set(rnd(-9, 9), rnd(4, 14), rnd(-9, 9)), rnd(.2, .45), ENEMY_CHUNK); slashEnemy(e, cutN, camF); }   // 그은 각도 그대로 적이 갈라져요
    if (CAVE.on) for (const p of world) slashPurs(p, 2.6, cutN, camF);
    let budget = 70 * pw, lastB = null; for (const p of hitBoss) { if (budget <= 0) break; if (lastB && lastB.distanceTo(p) < 6) continue; const d = Math.min(budget, 14 * pw); budget -= d; bossHit(d, p, 'cut'); lastB = p; }
    let last = null; for (const p of trench) if (!last || last.distanceTo(p) > 3) { crater(p, 2.4 * pw, 3.4 * pw, true); last = p; }   // 땅에 그은 선 모양 그대로 물길이 생겨요
    world.forEach((p, i) => { orbHit(p, 8, true); if (i % 2 === 0) burst(p, 12, 10, 0xdff4ff, .4); });
  }, 270);
}


/* 🕺 보스 생동감 층: 기본 동작 위에 숨·무게 이동·어깨·허리·고개·손목 움직임과 몸짓(포효·가슴 치기·손가락질·으쓱·웅크리기)을 더해요.
   매 프레임 더했다가 다음 프레임 시작 때 정확히 빼기 때문에 공격 판정과 원래 동작은 그대로예요. */
function addSpine(g) { const U = g.userData, pv = new THREE.Group(), inn = new THREE.Group(); pv.position.y = 4.9; inn.position.y = -4.9; pv.add(inn); const keep = new Set([...U.legs.map((l) => l.hip), ...U.rings]); for (const c of [...g.children]) if (!keep.has(c) && (c.position.y > 4.95 || U.pads.includes(c))) inn.add(c); g.add(pv); U.spine = pv; }
const lifeR = (B, o, ax, v) => { if (!o || !v) return; o.rotation[ax] += v; B.lf.push(o.rotation, ax, v); }, lifeP = (B, o, ax, v) => { if (!o || !v) return; o.position[ax] += v; B.lf.push(o.position, ax, v); };
function lifeUndo() { const L = boss && boss.lf; if (!L) return; for (let i = L.length - 3; i >= 0; i -= 3) L[i][L[i + 1]] -= L[i + 2]; L.length = 0; }
const GEST = ['roar', 'pound', 'point', 'shrug', 'crouch', 'look'];
function bossLife(B, raw) { const U = B.g.userData; B.lf = B.lf || []; if (B.phase === 'die' || B.phase === 'transform') return; const fight = B.phase === 'fight', t = (B.lt = (B.lt || 0) + raw * (B.rage ? 1.4 : 1)), S = Math.sin; B.lw = (B.lw ?? 0) + ((fight ? 1 : .35) - (B.lw ?? 0)) * Math.min(1, raw * 2); const w = B.lw;
  B.lkT = (B.lkT || 0) - raw; if (B.lkT < 0) { B.lkT = rnd(.6, 2.1); B.lk = [rnd(-.42, .42), rnd(-.22, .18), rnd(-.28, .28)]; } B.lc = B.lc || [0, 0, 0]; for (let i = 0; i < 3; i++) B.lc[i] += (B.lk[i] - B.lc[i]) * Math.min(1, raw * 6);   // 고개를 홱홱 돌려 살펴요
  const busy = B.slamming || B.atk || (B.ak && B.ak.act) || (B.fx && B.fx.air); B.gsT = (B.gsT ?? 1.5) - raw; if (!B.gs && B.gsT < 0 && !busy && fight) { B.gs = { k: GEST[Math.random() * GEST.length | 0], t: 0, d: rnd(1.5, 2.5), s: Math.random() < .5 ? 0 : 1 }; if (B.gs.k === 'roar') { shake = Math.max(shake, .5); sfx.hum(); } }
  B.gw = (B.gw || 0) + ((B.gs && !busy ? 1 : 0) - (B.gw || 0)) * Math.min(1, raw * 7); let G = '', e = 0, gt = 0, gs = 0; if (B.gs) { B.gs.t += raw; gt = B.gs.t; gs = B.gs.s; const q = B.gs.t / B.gs.d; e = Math.pow(S(Math.min(1, q) * Math.PI), .6) * B.gw; G = B.gs.k; if (q >= 1) { B.gs = null; B.gsT = rnd(.8, 2.6); } }
  if (B.ak) return antLife(B, U, t, w, G, e, gt); if (B.fx) return foxLife(B, U, t, w, raw); if (!U.spine) return;
  const sl = B.slamming ? .4 : 1, near = clamp(1 - Math.hypot(BT.x - B.g.position.x, BT.z - B.g.position.z) / 170, 0, 1), sp = U.spine, br = S(t * 1.25), W = w * sl;
  lifeR(B, sp, 'x', W * (.05 * br + near * .15 + .05 * S(t * .53)) + e * (G === 'roar' ? -.36 : G === 'crouch' ? .42 : G === 'pound' ? -.10 + .06 * S(gt * 22) : 0));
  lifeR(B, sp, 'y', W * (.20 * S(t * .71) + .08 * S(t * 1.83 + 1)) + e * (G === 'look' ? .55 * S(gt * 2.6) : G === 'point' ? (gs ? .3 : -.3) : 0)); lifeR(B, sp, 'z', W * (.085 * S(t * .92 + 1) + .03 * S(t * 2.3)) + e * (G === 'shrug' ? .10 * S(gt * 7) : 0)); lifeP(B, sp, 'y', W * .07 * br - e * (G === 'crouch' ? .35 : 0));
  lifeR(B, U.head, 'x', W * (B.lc[1] + .06 * S(t * 2.1)) + e * (G === 'roar' ? -.55 : G === 'crouch' ? -.35 : 0)); lifeR(B, U.head, 'y', W * B.lc[0] + e * (G === 'look' ? .5 * S(gt * 3.4 + .6) : 0)); lifeR(B, U.head, 'z', W * (B.lc[2] + .10 * S(t * .8)) + (G === 'point' ? e * .22 : 0)); lifeP(B, U.head, 'z', W * .10 * S(t * 1.1)); lifeP(B, U.head, 'y', W * .05 * S(t * 1.7) + (G === 'roar' ? e * .25 : 0));
  U.pads.forEach((p, i) => { if (!p.parent || p.parent === scene) return; const s = i ? 1 : -1; lifeP(B, p, 'y', W * (.13 * S(t * 1.25 + i * 1.3) + .05 * S(t * 2.9 + i)) + e * (G === 'shrug' ? .5 * Math.max(0, S(gt * 7 + i * Math.PI)) : G === 'roar' ? .3 : 0)); lifeP(B, p, 'x', W * s * .05 * S(t * 1.6 + i)); lifeP(B, p, 'z', W * .08 * S(t * 1.05 + i * 2)); });
  U.arms.forEach((a, i) => { const s = i ? -1 : 1, act = B.slamming ? .12 : 1, hw = w * act; lifeP(B, a.sh, 'y', w * .12 * S(t * 1.25 + i * 1.3) * act + e * (G === 'shrug' ? .4 * Math.max(0, S(gt * 7 + i * Math.PI)) : 0));
    lifeR(B, a.sh, 'x', hw * (.20 * S(t * 1.31 + i * 2.1) + .08 * S(t * 2.7 + i)) + e * (G === 'roar' ? .9 : G === 'pound' ? -.55 + .38 * S(gt * 11 + i * Math.PI) : G === 'point' && gs === i ? -1.15 : G === 'crouch' ? .55 : 0));
    lifeR(B, a.sh, 'y', hw * .22 * S(t * .97 + i * 1.4) + e * (G === 'pound' ? s * .55 : 0)); lifeR(B, a.sh, 'z', hw * s * (.15 * S(t * 1.13 + i * .8) + .07) + e * s * (G === 'roar' ? .95 : G === 'crouch' ? .5 : G === 'shrug' ? .28 : G === 'pound' ? -.15 : 0));
    lifeR(B, a.el, 'x', hw * (-.16 - .22 * S(t * 1.73 + i * 1.9)) + e * (G === 'roar' ? -.75 : G === 'pound' ? -1.05 : G === 'point' && gs === i ? .45 : 0)); lifeR(B, a.el, 'y', hw * .32 * S(t * 1.5 + i * 2.4)); lifeR(B, a.el, 'z', hw * .12 * S(t * 1.9 + i));
    if (a.hand) { lifeR(B, a.hand, 'x', w * .34 * S(t * 2.05 + i * 1.7)); lifeR(B, a.hand, 'z', w * .30 * S(t * 1.57 + i * 2.6)); lifeR(B, a.hand, 'y', w * .22 * S(t * 1.2 + i)); } });
  if (!(B.crip > 0)) U.legs.forEach((l, i) => { const k = W * (.045 * br + .03) + e * (G === 'crouch' ? .30 : 0), sh = W * .05 * S(t * .92 + 1) * (i ? 1 : -1); lifeR(B, l.hip, 'x', -k - sh); lifeR(B, l.knee, 'x', k * 2 + sh * 1.6); lifeR(B, l.foot, 'x', -k - sh * .6); }); }
function antLife(B, U, t, w, G, e, gt) { const S = Math.sin, g = B.g, dx = BT.x - g.position.x, dz = BT.z - g.position.z; let dy = Math.atan2(dx, dz) - g.rotation.y; dy = Math.atan2(S(dy), Math.cos(dy)); const dist = Math.hypot(dx, dz), pit = clamp(Math.atan2(g.position.y + 22 - BT.y, dist), -.6, .6), X = B.ak.act, snap = X && X.type === 'charge' ? 1 : G === 'pound' ? e : 0;
  B.hy = (B.hy || 0) + (clamp(dy, -.85, .85) - (B.hy || 0)) * .12; lifeR(B, U.head, 'y', w * (B.hy + B.lc[0] * .5)); lifeR(B, U.head, 'x', w * (pit * .7 + B.lc[1] + .07 * S(t * 1.9)) + e * (G === 'roar' ? -.5 : 0)); lifeR(B, U.head, 'z', w * (B.lc[2] * 1.2 + .1 * S(t * .9)));   // 고개로 나를 쫓아요
  lifeR(B, U.body, 'y', w * (.09 * S(t * .8) + .04 * S(t * 2.2)) + (G === 'look' ? e * .3 * S(gt * 3) : 0)); lifeR(B, U.body, 'z', w * (.07 * S(t * 1.05 + 1) + .03 * S(t * 2.6)) + (G === 'shrug' ? e * .14 * S(gt * 8) : 0)); lifeR(B, U.body, 'x', w * .05 * S(t * 1.3) + e * (G === 'roar' ? -.42 : G === 'crouch' ? .16 : 0)); lifeP(B, U.body, 'y', w * .035 * S(t * 1.6) + e * (G === 'crouch' ? -.14 : G === 'roar' ? .12 : 0));
  U.seg.forEach((q, i) => { lifeR(B, q, 'x', w * (.10 * S(t * 1.7 - i * .7) + .03) + (X && X.type === 'spit' ? -.16 : 0) + (G === 'roar' ? e * .14 : 0)); lifeR(B, q, 'y', w * .13 * S(t * 1.15 - i * .8)); lifeR(B, q, 'z', w * .05 * S(t * 1.4 - i)); });   // 배 마디가 물결쳐요
  U.mand.forEach((m) => { const o = .02 + .13 * S(t * 2.4) + (snap ? .26 * (S(t * 19) > 0 ? 1 : -.5) * snap : 0) + (G === 'roar' ? e * .26 : X && X.type === 'call' ? .26 : 0); lifeR(B, m.g, 'y', m.s * o); lifeR(B, m.g, 'x', .08 * S(t * 3.1 + m.s)); });
  U.ants.forEach((a, i) => { lifeR(B, a.a1, 'x', w * (.32 * S(t * 2.3 + i * 1.9) + .12 * S(t * 5.7 + i))); lifeR(B, a.a1, 'z', w * .28 * S(t * 1.7 + i * 2.7)); lifeR(B, a.a2, 'x', w * .42 * S(t * 3.1 + i * 1.3)); lifeR(B, a.a2, 'z', w * .3 * S(t * 2.6 + i * 2)); });
  const rear = (X && (X.type === 'call' || (X.type === 'stomp' && X.t < .9)) ? 1 : 0) + (G === 'roar' ? e : 0); B.rear = (B.rear || 0) + (Math.min(1, rear) - (B.rear || 0)) * .2; U.legs.forEach((l, i) => { const f = l.k === 0 ? B.rear : 0; lifeR(B, l.hip, 'z', l.s * (f * (.75 + .2 * S(t * 9 + i)) + w * .05 * S(t * 1.6 + i))); lifeR(B, l.hip, 'y', w * .07 * S(t * 1.2 + i * 1.9) - l.s * f * .35); lifeR(B, l.knee, 'z', -l.s * (f * .5 + w * .06 * S(t * 1.9 + i * 1.3))); }); }   // 앞다리를 번쩍 들고 위협
function foxLife(B, U, t, w, raw) { const S = Math.sin, all = [B.g, ...B.fx.clones.map((c) => c.g)]; all.forEach((g, n) => { const V = g.userData, tt = t + n * 1.7; let dy = Math.atan2(BT.x - g.position.x, BT.z - g.position.z) - g.rotation.y; dy = Math.atan2(S(dy), Math.cos(dy)); const yr = g.rotation.y - (V.py ?? g.rotation.y); V.py = g.rotation.y; V.bk = (V.bk || 0) + (clamp(-Math.atan2(S(yr), Math.cos(yr)) / Math.max(.008, raw) * .12, -.4, .4) - (V.bk || 0)) * Math.min(1, raw * 6);
    lifeR(B, V.head, 'y', w * (clamp(dy, -1, 1) * .8 + B.lc[0] * .5)); lifeR(B, V.head, 'x', w * (B.lc[1] + .08 * S(tt * 2.2))); lifeR(B, V.head, 'z', w * (B.lc[2] + .1 * S(tt * 1.1))); lifeR(B, V.body, 'z', w * (V.bk + .05 * S(tt * 1.4))); lifeR(B, V.body, 'y', w * .10 * S(tt * 1.9)); lifeR(B, V.body, 'x', w * .05 * S(tt * 2.7)); lifeP(B, V.body, 'y', w * .04 * S(tt * 2.1));
    V.tails.forEach((T, i) => { const c = B.gs ? .28 : .1; lifeR(B, T.root, 'x', w * c * S(tt * 1.3 + i * .9)); lifeR(B, T.root, 'y', w * c * S(tt * 1.7 + i * .6)); T.segs.forEach((q, j) => lifeR(B, q, 'y', w * .10 * S(tt * 3.3 - j * .8 + i))); }); }); }
function bossJoltUndo() { lifeUndo(); if (boss && boss.jo) boss.g.position.sub(boss.jo); }
const bossShadow = (() => { const t = canvasTex(256, (g, s) => { const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); r.addColorStop(0, 'rgba(0,0,0,.62)'); r.addColorStop(.55, 'rgba(0,0,0,.35)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); m.visible = false; m.renderOrder = 1; scene.add(m); return m; })();
const sunLight = new THREE.PointLight(0xff9a40, 0, 420, 0); scene.add(sunLight);   // 태양 머리가 주변을 주황빛으로 물들여요
function bossJoltApply(raw) { SUN_U.uTime.value = time; if (!boss) { bossShadow.visible = false; sunLight.intensity = 0; return; } const B = boss; SUN_U.uHeat.value = B.rage ? 1.5 : 1;
  { const gp = B.g.position, gy = Math.max(heightAt(gp.x, gp.z), WATER) + .4, hgt = Math.max(0, gp.y - BOSS_HOME.y); bossShadow.visible = B.phase !== 'die' || B.t < 3; bossShadow.position.set(gp.x, gy, gp.z); bossShadow.scale.setScalar(Math.max(40, 230 - hgt * .35)); bossShadow.material.opacity = clamp(1 - hgt / 500, .15, 1); }   /* 발밑 큰 그림자 */
  { const U0 = B.g.userData; if (U0.sun) { U0.head.getWorldPosition(sunLight.position); sunLight.intensity = (B.phase === "die" ? Math.max(0, 1 - B.t / 3) : 1) * (1.3 + Math.sin(time * 7) * .15 + (B.rage ? .5 : 0)); } else sunLight.intensity = 0; }
  if (B.phase === 'fight' && !B.unsealed && B.g.userData.rings && B.g.userData.rings.length) { const RG = B.g.userData.rings; B.us = (B.us || 0) + raw; const k = Math.min(1, B.us / 1.6);   /* 봉인 해제: 몸을 묶던 검은 고리가 터지며 퍼져 사라져요 */
    if (!B.usSaid) { B.usSaid = 1; say('🔓 봉인이 풀렸다!', '#ffb070'); sfx.boom(1.6); RG.forEach((m) => { const c = m.getWorldPosition(new THREE.Vector3()); crackle(c, 90, 8, 0xff5040); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; spark(_t1.copy(c).add(_v.set(Math.cos(a) * 60, 0, Math.sin(a) * 60)), _v.set(Math.cos(a) * 40, rnd(-5, 15), Math.sin(a) * 40), 0xff4a2a, 1.2, -5); } }); }
    RG.forEach((m, i) => { m.scale.setScalar((8 + i * 1.6) * (1 + k * 2.8)); setDarkOp(m, 1 - k); }); if (k >= 1) { RG.forEach((m) => (m.visible = false)); B.unsealed = true; } }
  for (const F of B.g.userData.fingers || []) { const c = B.grip != null ? B.grip : B.slamming ? 1 : B.phase === 'enter' ? .2 : .35 + .3 * Math.sin(time * 1.6 + F.i * .7 + F.s); F.f1.rotation.x = .25 + c * .7; F.f2.rotation.x = .3 + c * .9 + Math.sin(time * 2.3 + F.i) * .08; }   /* 손가락 마디가 쥐었다 폈다 */
  bossLife(B, raw);
  B.jo = B.jo || new THREE.Vector3(); B.jolt = Math.max(0, (B.jolt || 0) - raw * .35);
  B.jo.set(rnd(-1, 1), rnd(-.4, .4), rnd(-1, 1)).multiplyScalar(B.jolt * BOSS_S * .5); B.g.position.add(B.jo); }   // 맞으면 몸이 움찔
let lockT = 0, spotOn = false;
function updateLock(raw) {   // 조준점이 적·마왕 위면 빨간 불, 화면에 보이는 적이 있으면 주황 테두리
  document.body.classList.toggle('lock', !!AIM.target);
  lockT -= raw; if (lockT > 0) return; lockT = .2; spotOn = false;
  for (const e of enemies) { const v = _t1.copy(e.s.position).project(camera); if (v.z < 1 && Math.abs(v.x) < .9 && Math.abs(v.y) < .9 && e.s.position.distanceTo(P.pos) < 140 && losClear(camera.position, e.s.position)) { spotOn = true; break; } }
  if (boss && boss.phase === 'fight') spotOn = true;
  document.body.classList.toggle('spot', spotOn);
}
/* ===== v9: 색색 마법진 · 1초 그어 베기 · 마법진 번개 · 기계 거신 · 스토리 모드 ===== */
const magicTex2 = canvasTex(512, (g, s) => {   // 육망성 + 사각 룬 마법진
  const c = s / 2; g.strokeStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 6;
  const ring = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(c, c, r, 0, 7); g.stroke(); };
  ring(s * .48, 3); ring(s * .455, 1.5); ring(s * .36, 2.5); ring(s * .2, 2); ring(s * .08, 2);
  const poly = (n, r, off) => { g.beginPath(); for (let i = 0; i <= n; i++) { const a = i / n * 6.283 + off; const x = c + Math.cos(a) * r, y = c + Math.sin(a) * r; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); };
  g.lineWidth = 2.5; poly(3, s * .36, -1.571); poly(3, s * .36, 1.571); poly(6, s * .2, 0); poly(4, s * .455, .785); poly(4, s * .455, 0);
  g.font = `${s * .038}px serif`; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const rn = '◇△▽☆✦✧⟁⌬⏃⏚⍜⍙'; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; g.save(); g.translate(c + Math.cos(a) * s * .408, c + Math.sin(a) * s * .408); g.rotate(a + 1.571); g.fillText(rn[i % rn.length], 0, 0); g.restore(); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; g.beginPath(); g.arc(c + Math.cos(a) * s * .28, c + Math.sin(a) * s * .28, s * .03, 0, 7); g.stroke(); }
});
const magicTex3 = canvasTex(512, (g, s) => {   // 오망성 + 점 고리 마법진
  const c = s / 2; g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 7;
  const ring = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(c, c, r, 0, 7); g.stroke(); };
  ring(s * .47, 5); ring(s * .39, 2); ring(s * .33, 2); ring(s * .15, 3);
  g.lineWidth = 3; g.beginPath(); for (let i = 0; i <= 5; i++) { const a = i * 2 / 5 * 6.283 - 1.571, x = c + Math.cos(a) * s * .33, y = c + Math.sin(a) * s * .33; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
  for (let i = 0; i < 48; i++) { const a = i / 48 * 6.283; g.beginPath(); g.arc(c + Math.cos(a) * s * .43, c + Math.sin(a) * s * .43, i % 4 ? s * .006 : s * .014, 0, 7); g.fill(); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; g.lineWidth = 2; g.beginPath(); g.moveTo(c + Math.cos(a) * s * .15, c + Math.sin(a) * s * .15); g.lineTo(c + Math.cos(a) * s * .07, c + Math.sin(a) * s * .07); g.stroke(); }
});
const MAGIC_TEX = [magicTex, magicTex2, magicTex3];
const SEAL_COL = { fire: 0xff6a2a, blackhole: 0xb070ff, kon: 0xff4a3a, aptdrop: 0xffd060, sinkhole: 0x9a7cff, domain: 0xff3050, barrier: 0x7fe8ff, cleave: 0xdff4ff, bigslash: 0xdff4ff,
  sun: 0xffb020, thunder: 0xfff27a, wind: 0xd58cff, earth: 0x9ee06a, zolt: 0x9ff0ff };
const SEAL_DES = { fire: 2, blackhole: 1, kon: 2, aptdrop: 1, sinkhole: 1, domain: 0, barrier: 1, cleave: 1, bigslash: 1, sun: 2, thunder: 2, wind: 1, earth: 0, zolt: 0 };
let sealGate = 0;
function castSeal(key) {   // 스킬마다 색·문양이 다른 마법진이 발밑과 손끝에 펼쳐져요
  const col = SEAL_COL[key]; if (col === undefined || time - sealGate < .12) return; sealGate = time;
  const des = SEAL_DES[key] || 0, gy = heightAt(P.pos.x, P.pos.z), dir = aimDir();
  const gnd = makeCircle(new THREE.Vector3(P.pos.x, Math.max(gy, P.pos.y - 1) + .25, P.pos.z), new THREE.Vector3(0, 1, 0), 3, col, des);
  const hnd = makeCircle(P.pos.clone().add(_v.set(0, 1.6, 0)).addScaledVector(dir, 2.2), dir, 1.4, col, (des + 1) % 3);
  let t = 0; spells.push({ update(dt) { t += dt; const k = t / .75, op = k < .2 ? k * 5 : Math.max(0, 1 - (k - .2) / .8);
    gnd.rotateZ(dt * 3); gnd.scale.setScalar(3 + k * 5); gnd.material.opacity = op * .9; hnd.rotateZ(-dt * 6); hnd.scale.setScalar(1.4 + k * 2.4); hnd.material.opacity = op;
    if (t > .75) { killMesh(gnd, hnd); return false; } return true; } });
}
function fadeCircle(m, life, spin = 2, grow = 0) { let t = 0, s0 = m.scale.x; spells.push({ update(dt) { t += dt; const k = t / life; m.material.opacity = k < .15 ? k / .15 : Math.max(0, 1 - (k - .7) / .3); m.rotateZ(dt * spin); m.scale.setScalar(s0 * (1 + grow * k)); if (t > life) { killMesh(m); return false; } return true; } }); }

/* ---------- 🗡️ 1초 그어 베기: 베기를 누르면 1초 동안 화면에 그은 선(여러 줄, X도 OK)대로 베어요 ---------- */
let slashWin = null, mouseDraw = false;
function startSlashWindow() {
  if (slashWin) return; if (cd.cleave > 0) { cast('cleave'); return; }
  const dir = aimDir(); slashWin = { t: 0, strokes: [], cur: null, circ: makeCircle(P.pos.clone().add(_v.set(0, 1.6, 0)).addScaledVector(dir, 3), dir, 5, 0xdff4ff, 1), circ2: makeCircle(P.pos.clone().add(_v.set(0, 1.6, 0)).addScaledVector(dir, 3.4), dir, 3, 0x9fd8ff, 2) };
  castPose('cleave'); sfx.hum(); if (!handCam.quietSlash) say('🗡️ 화면에 원하는 모양을 그어요 — 다 그리면 날아가요', '#dff4ff'); slashDraw.pts = []; slashDraw.id = null;
}
function updateSlashWin(raw) {
  const W = slashWin; if (!W) return; W.t += raw; const dir = aimDir(), h = _t1.copy(P.pos).add(_v.set(0, 1.6, 0));
  for (const [m, d, sp] of [[W.circ, 3, 4], [W.circ2, 3.4, -7]]) { m.position.copy(h).addScaledVector(dir, d); m.lookAt(_v.copy(m.position).add(dir)); m.rotateZ(W.t * sp); m.material.opacity = Math.min(1, W.t * 5); m.scale.setScalar((d === 3 ? 5 : 3) * (1 + W.t * .5)); }
  W.idle = W.cur && slashDraw.id === null ? (W.idle || 0) + raw : 0;
  if ((W.strokes.length && slashDraw.id === null && W.idle > .45) || (W.t >= 3 && !handCam.cut)) finishSlash();   /* 손 모드에서 긋는 동안은 시간 제한이 없어요 */
}
function finishSlash() {
  const W = slashWin; slashWin = null; slashDraw.id = null; mouseDraw = false; killMesh(W.circ, W.circ2);
  const ss = W.strokes.filter((s) => s.length >= 3);
  if (!ss.length) { cast('cleave'); return; }
  if (ss.length === 1 && trySeal(ss[0])) { cd.cleave = SK.cleave.cd; return; }
  const pw = W.pw || 1, chaikin = (a) => { if (a.length < 4) return a; let r = a; for (let it = 0; it < 2; it++) { const o = [r[0]]; for (let i = 0; i < r.length - 1; i++) { const A = r[i], B = r[i + 1]; o.push({ x: A.x * .75 + B.x * .25, y: A.y * .75 + B.y * .25 }, { x: A.x * .25 + B.x * .75, y: A.y * .25 + B.y * .75 }); } o.push(r[r.length - 1]); r = o; } return r; };   /* 손으로 그린 선은 모양은 그대로, 떨림만 다듬어요 */
  ss.slice(0, 4).forEach((s, i) => setTimeout(() => cleaveDrawn(s.hand ? chaikin(s) : s, (ss.length === 1 ? 1.4 : 1.15) * pw), i * 130));
  if (pw > 1.3) say(`⚡ 차지 베기 ×${pw.toFixed(1)}`, '#dff4ff');
  cd.cleave = SK.cleave.cd; if (ss.length >= 2) setTimeout(() => say(ss.length === 2 ? '✖️ 십자 베기!' : `🗡️ ${ss.length}연속 베기!`, '#dff4ff'), 150);
}
function slashTouchStart(t) { if (!slashWin || slashDraw.id !== null) return false; slashWin.idle = 0; slashDraw.id = t.identifier; slashWin.cur = [{ x: t.clientX, y: t.clientY }]; slashWin.strokes.push(slashWin.cur); return true; }
function drawSlash() {
  const W = slashWin; if (!W) return; fg.save(); fg.lineCap = fg.lineJoin = 'round';
  for (const pts of W.strokes) { if (pts.length < 2) continue; const hx = pts.hand ? (handCam.cut ? (handCam.cut.pw - 1) * 14 : 0) : 0; for (const [w, c] of pts.hand ? [[22 + hx, 'rgba(120,210,255,.16)'], [11 + hx * .6, 'rgba(170,235,255,.4)'], [5, 'rgba(230,250,255,.9)'], [2, '#fff']] : [[12, 'rgba(160,230,255,.35)'], [3, '#fff']]) {   /* 손으로 그은 선은 빛을 여러 겹으로 촘촘하게 */ fg.strokeStyle = c; fg.lineWidth = w; fg.beginPath(); fg.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length - 1; i++) fg.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2); fg.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y); fg.stroke(); } }   /* 곡선으로 부드럽게, 차지될수록 굵게 */
  fg.strokeStyle = '#dff4ff'; fg.lineWidth = 5; fg.beginPath(); fg.arc(innerWidth / 2, 70, 22, -1.571, -1.571 + 6.283 * (handCam.cut ? (handCam.cut.pw || 1) - 1 : Math.max(0, 1 - W.t / 3))); fg.stroke(); fg.restore();   /* 손 모드: 차지 게이지 */
}

/* ---------- 🔥 재앙이 덮친 도시 (v43) ---------- */
let warK = 0; const WAR = new THREE.Color(0x8f7a68), DAYF = new THREE.Color(0xcee1f2);
function warSky() { if (SPACE.on) return; const r = !TINY.night && !CAVE.on && !KW.on && !UW.on ? DIS.ruin : 0; if (r < .01 && warK < .01) return; if (TINY.night || CAVE.on || KW.on) { warK = 0; return; } if (UW.on) return; warK = r; if (window.__skyMesh) window.__skyMesh.material.color.setRGB(1 - .42 * r, 1 - .54 * r, 1 - .64 * r); sun.intensity = 2.2 - .9 * r; sun.color.setRGB(1, 1 - .16 * r, 1 - .34 * r); scene.fog.color.copy(DAYF).lerp(WAR, r * .9); scene.fog.near = 220 - 150 * r; scene.fog.far = 1600 - 700 * r; }   // 매연으로 하늘이 누렇게 흐려져요
const inBld = (x, z) => { for (const b of buildings) { const u = b.userData; if (Math.abs(x - b.position.x) < u.w / 2 + .5 && Math.abs(z - b.position.z) < u.d / 2 + .5 && b.position.y - u.h / 2 < heightAt(x, z) + 2.5) return true; } for (const s of CITY.solids) if (!s.deck && Math.abs(x - s.x) < s.hx + .4 && Math.abs(z - s.z) < s.hz + .4 && s.y - s.hy < heightAt(x, z) + 1.8 && s.y + s.hy > heightAt(x, z) + .5) return true; return false; };
const DIS = makeDisaster({ THREE, scene, camera, REAL, isTouch, CITY, heightAt, WATER, softTex, rnd, blocked: inBld, spark: (...a) => spark(...a), light: REAL ? REAL.light : null, onBlast: (x, z, gen) => { NET.ev('gb', n1(x), n1(z), gen); gasBlast(x, z, gen, true); } });
let cityN = 115, lostT = 0, lostK = 0;
/* 가스관·기름통이 터져요 */
function gasBlast(x, z, gen, own) { const y = heightAt(x, z), p = new THREE.Vector3(x, y + 1.5, z), s = 1.15 - gen * .18, near = clamp(1 - p.distanceTo(P.pos) / 120, 0, 1); burst(p, 60, 24 * s, 0xffa040, .9); for (let i = 0; i < 6; i++) puff(_t1.copy(p).add(_v.set(rnd(-3, 3), rnd(0, 4), rnd(-3, 3))), rnd(5, 9) * s, 0xff7a20, .7, true); for (let i = 0; i < 5; i++) puff(_t1.copy(p).add(_v.set(rnd(-4, 4), rnd(2, 7), rnd(-4, 4))), rnd(7, 12) * s, 0x24211f, 3.4); if (REAL) REAL.light(p, 0xff9a4a, 1500 * s, 70, .6); shockRing(p.clone().setY(y), 16 * s, 0xffc890); shake = Math.max(shake, .8 * near); sfx.boom(.45 + .5 * near); DIS.fireAt(x, y, z, 3 * s);
  if (own) { crater(_t1.set(x, 0, z).clone(), 5.5 * s, 1.6); for (const b of [...buildings]) if (Math.random() < .4 && Math.hypot(b.position.x - x, b.position.z - z) < Math.max(b.userData.w, b.userData.d) / 2 + 6) { shatter(b, p, 22); break; } if (P.pos.distanceTo(p) < 6 && P.knock <= 0 && barrier <= 0) knockPlayer(_v.copy(P.pos).sub(p), .6); } }
/* 몸이 부딪히는 것: 다리·난간·교각·남은 벽·가로등·차·나무 */
function collideSolids(h) { let hit = false; const p = P.pos;
  for (const s of CITY.solids) { const dx = p.x - s.x, dz = p.z - s.z, hx = s.hx + .45, hz = s.hz + .45; if (Math.abs(dx) >= hx || Math.abs(dz) >= hz) continue; const top = s.y + s.hy, bot = s.y - s.hy; if (p.y >= top - .02 || p.y + 2 <= bot) { const was = p.y - P.vel.y * h; if (!(s.deck && p.y < bot && was >= top - .3)) continue; p.y = top; P.vel.y = 0; continue; }
    if (s.deck && p.y > top - (s.st || 1.2)) { p.y = top; if (P.vel.y < 0) P.vel.y = 0; continue; }
    if (s.wall && P.dash > 0 && P.vel.length() > 24) { DIS.hitWalls(s, .5); for (let i = 0; i < 6; i++) addChunk(_t1.set(s.x, s.y, s.z), _v2.copy(P.vel).multiplyScalar(.4).add(_v.set(rnd(-6, 6), rnd(2, 8), rnd(-6, 6))), rnd(.4, 1.1), STONE_COL); shake = Math.max(shake, .4); sfx.crumble(); break; }
    const ox = hx - Math.abs(dx), oz = hz - Math.abs(dz), up = top - p.y, dn = p.y + 2 - bot; hit = true;
    if (Math.min(up, dn) < Math.min(ox, oz)) { if (up < dn) { p.y = top; if (P.vel.y < 0) P.vel.y = 0; } else { p.y = bot - 2; if (P.vel.y > 0) P.vel.y = 0; } } else if (ox < oz) { p.x += Math.sign(dx || 1) * ox; P.vel.x = 0; } else { p.z += Math.sign(dz || 1) * oz; P.vel.z = 0; } }
  const gy = heightAt(p.x, p.z), rnd1 = (x, z, r) => { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d < r && d > 1e-3) { p.x = x + dx / d * r; p.z = z + dz / d * r; const vn = (P.vel.x * dx + P.vel.z * dz) / d; if (vn < 0) { P.vel.x -= vn * dx / d; P.vel.z -= vn * dz / d; } } };
  if (p.y < gy + 6) { for (const l of CITY.lamps) if (l.on) rnd1(l.x, l.z, .55); if (p.y < gy + 3) { for (const t of trees) if (t.alive) rnd1(t.x, t.z, .8); } }
  if (p.y < gy + 14) for (const c of CITY.cars) { if (c.dead > 0 && c.dead < 1) continue; const [x, z] = CITY.carAt(c), y = c.y ?? gy; if (p.y > y + 1.5 || p.y < y - 2) continue; const lx = c.ax ? 1.3 : 2.5, lz = c.ax ? 2.5 : 1.3, dx = p.x - x, dz = p.z - z; if (Math.abs(dx) < lx && Math.abs(dz) < lz) { if (lx - Math.abs(dx) < lz - Math.abs(dz)) p.x = x + Math.sign(dx || 1) * lx; else p.z = z + Math.sign(dz || 1) * lz; } }
  return hit; }
/* 사건 소식을 재앙 쪽에 알려요 (모든 기기에서 같이 불려요) */
function disCrater(at, R, burn) { if (CAVE.on || KW.on || TINY.on) return; DIS.scare(at, 16 + R * 4.5, R * .95); DIS.hitWalls(at, R * .55); CITY.hitSpans(at, R * (R > 9 ? 1 : .6), (x, z) => { for (let i = 0; i < 16; i++) addChunk(_t1.set(x + rnd(-4, 4), 1.5, z + rnd(-11, 11)), _v2.set(rnd(-6, 6), rnd(5, 14), rnd(-6, 6)), rnd(.8, 2), STONE_COL); splash(_t1.set(x, WATER, z), 4); puff(_t1.set(x, 2, z), 10, 0x8f8a82, 2.6); sfx.crumble(); });
  if (burn && R >= 5) for (const b of buildings) if (b.userData.tint && Math.hypot(b.position.x - at.x, b.position.z - at.z) < R * 1.5 + b.userData.w / 2) CITY.char(b, .28);
  if (R >= 3) CITY.stopCars(at, 14 + R * 3, (x, z) => DIS.evac(x, z, 2, 1, at, 0)); }
function disBuilding(b, at) { if (SPACE.on || CAVE.on || KW.on || TINY.on) return; const u = b.userData, p = b.position, own = !applying && !REMOTE; if (u.type === 'lab' || u.type === 'stone') return; DIS.scare(p, 48, Math.max(u.w, u.d) * .55); DIS.evac(p.x, p.z, Math.max(u.w, u.d) * .5 + 3.5, 3, at || p, .3); if (!u.slab) DIS.stub(p.x, p.z, u);
  const y = heightAt(p.x, p.z); if (y > WATER + .4) { if (Math.random() < .72) DIS.fireAt(p.x + rnd(-.3, .3) * u.w, y, p.z + rnd(-.3, .3) * u.d, rnd(2.2, 4.2)); if (own) DIS.chain(p.x, p.z, 0, .34); } for (const o of buildings) if (o.userData.tint && Math.hypot(o.position.x - p.x, o.position.z - p.z) < 17) CITY.char(o, .22); }

/* ---------- 🤫 숨은 기술 ① 하늘에서 베기로 동그라미 → 대지가 마법진 모양으로 잘려요 ---------- */
const cheat = { t: -99, w: -99, prism: null }, cheatReady = () => started && !SPACE.on && !CAVE.on && !KW.on && !TINY.on && P.down <= 0 && time - cheat.t > 20, airH = () => P.pos.y - Math.max(WATER, heightAt(P.pos.x, P.pos.z));
function isCircle(p) { if (!p || p.length < 7) return false; let cx = 0, cy = 0; for (const q of p) { cx += q.x / p.length; cy += q.y / p.length; } let R = 0; for (const q of p) R += Math.hypot(q.x - cx, q.y - cy) / p.length; if (R < 26) return false; let bad = 0, sw = 0, a0 = null; for (const q of p) { const d = Math.hypot(q.x - cx, q.y - cy); if (Math.abs(d - R) > R * .42) bad++; const a = Math.atan2(q.y - cy, q.x - cx); if (a0 !== null) sw += Math.atan2(Math.sin(a - a0), Math.cos(a - a0)); a0 = a; } return bad / p.length < .14 && Math.abs(sw) > 5; }
function trySeal(p) { if (REMOTE || !cheatReady() || airH() < 18 || !isCircle(p)) return false; cheat.t = time; const cx = n1(clamp(P.pos.x, -34, 34)), cz = n1(clamp(P.pos.z, -34, 34)), sd = Math.random() * 1e6 | 0; worldEv('g', cx, cz, sd); sealCast(cx, cz, sd, true); return true; }
const SEAL_R = [0, 20, 46, 74, 104, 128], SEAL_N = [1, 6, 12, 12, 24], hsh = (x) => { const s = Math.sin(x * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
function sealCell(dx, dz, sd) { const r = Math.hypot(dx, dz); if (r >= 128) return null; let i = 0; while (r >= SEAL_R[i + 1]) i++; const n = SEAL_N[i], w = 6.28319 / n, a = (Math.atan2(dz, dx) + 12.566 + i * .2618) % 6.28319, s = Math.floor(a / w), f = a / w - s; return { i, off: hsh(sd % 997 + i * 31 + s * 7) * 4.4 + .2, edge: Math.min(i ? r - SEAL_R[i] : 99, SEAL_R[i + 1] - r, n > 1 ? Math.min(f, 1 - f) * w * r : 99), rad: n > 1 && Math.min(f, 1 - f) * w * r < 9 }; }
function sealLand(cx, cz, sd, ring) { const p = ground.geometry.attributes.position.array, ca = ground.geometry.attributes.color.array, g = GSTEP * .62; for (let k = 0; k < p.length / 3; k++) { if (baseH[k * 3 + 1] < -.6) continue; const c = sealCell(p[k * 3] - cx, p[k * 3 + 2] - cz, sd); if (!c || (ring !== undefined && c.i !== ring)) continue; if (c.edge < g) { p[k * 3 + 1] = Math.min(p[k * 3 + 1], WATER + .25); for (let q = 0; q < 3; q++) ca[k * 3 + q] *= .3; } else { p[k * 3 + 1] += c.off; for (let q = 0; q < 3; q++) ca[k * 3 + q] *= .8; } } ground.geometry.attributes.position.needsUpdate = ground.geometry.attributes.color.needsUpdate = true; groundFull(); }
const sealShift = (b, cx, cz, sd) => { const u = b.userData; let o = 9; for (const [x, z] of [[0, 0], [-.45, -.45], [.45, -.45], [-.45, .45], [.45, .45]]) { const c = sealCell(b.position.x + x * u.w - cx, b.position.z + z * u.d - cz, sd); o = Math.min(o, c ? c.off : 0); } b.position.y += o; };
function sealLines(cx, cz) { const V = [], C = [], D = [], I = [], add = (pts, w, bright) => { for (const up of [0, 1]) { const o = V.length / 3; pts.forEach(([x, z], i) => { const q = pts[Math.min(pts.length - 1, i + 1)], r = pts[Math.max(0, i - 1)], dx = q[0] - r[0], dz = q[1] - r[1], l = Math.hypot(dx, dz) || 1, X = cx + x, Z = cz + z, y = Math.max(heightAt(X, Z), WATER) + .35, d = Math.hypot(x, z); if (up) V.push(X, y - .4, Z, X, y + 7 * bright, Z); else V.push(X - dz / l * w, y, Z + dx / l * w, X + dz / l * w, y, Z - dx / l * w); C.push(up ? .5 * bright : bright, up ? 0 : bright); D.push(d, d); if (i) I.push(o + i * 2 - 2, o + i * 2 - 1, o + i * 2, o + i * 2 - 1, o + i * 2 + 1, o + i * 2); }); } };
  const seg = (a, b) => { const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.2)), L = []; for (let i = 0; i <= n; i++) L.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); return L; }, pol = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
  for (let i = 1; i < 6; i++) { const L = [], R = SEAL_R[i] - .1, n = Math.ceil(R * 2.9); for (let k = 0; k <= n; k++) L.push(pol(R, k / n * 6.28319)); add(L, .75, 1); } for (let i = 1; i < 5; i++) for (let s = 0; s < SEAL_N[i]; s++) { const a = s / SEAL_N[i] * 6.28319 - i * .2618; add(seg(pol(SEAL_R[i], a), pol(SEAL_R[i + 1], a)), .65, .9); }
  for (let s = 0; s < 6; s++) { const a = s / 6 * 6.28319; add(seg(pol(104, a), pol(104, a + 2.0944)), .4, .55); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 1)); g.setAttribute('aD', new THREE.Float32BufferAttribute(D, 1)); g.setIndex(I); const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uF: { value: 0 }, uA: { value: 1 } }, vertexShader: 'attribute float aC,aD;varying float c,d;void main(){c=aC;d=aD;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float c,d;uniform float uF,uA;void main(){if(d>uF)discard;float h=exp(-(uF-d)*.09);gl_FragColor=vec4((mix(vec3(.10,.55,1.),vec3(.35,.95,1.),c)+vec3(1.4,1.2,.9)*h)*c*uA,1.);}' })); m.frustumCulled = false; m.renderOrder = 5; scene.add(m); return m; }
function sealCast(cx, cz, sd, own) { cheat.w = performance.now() * .001; let t = 0, done = 0, ring = 0, L = null, front = 0, cuts = isTouch ? 22 : 40, dust = 0; const sky = [makeCircle(_t1.set(cx, 170, cz).clone(), _v.set(0, -1, 0).clone(), 124, 0x9ff0ff, 0), makeCircle(_t1.set(cx, 178, cz).clone(), _v.set(0, -1, 0).clone(), 84, 0xfff0c0, 1), makeCircle(_t1.set(cx, 186, cz).clone(), _v.set(0, -1, 0).clone(), 46, 0xc8a0ff, 2)];
  if (own) { castPose('cleave'); say('🔯 대지에 마법진을 새긴다', '#bff4ff'); } sfx.hum(); sfx.domain(); DIS.scare(_t2.set(cx, 0, cz).clone(), 130, 0); const hitB = new Set(), hitE = new Set(), c0 = new THREE.Vector3(cx, 0, cz);
  spells.push({ update(dt) { t += dt; const k = Math.min(1, t / 1.5), e = k * k * k; sky.forEach((m, i) => { m.position.y = (170 + i * 8) * (1 - e) + 6 + i * 2; m.rotateZ(dt * (i % 2 ? -1 : 1) * (.5 + i * .3)); m.material.opacity = t < 1.5 ? Math.min(.95, t * 1.6) : Math.max(0, .95 - (t - 1.5) * 1.4); });
    if (t > 1.5 && !done) { done = 1; impact(4); shake = Math.max(shake, 1.6); fovPunch = Math.max(fovPunch, 8); sfx.boom(1.6); skyFlash(.55, '#d8f6ff'); killTrees(c0, 126); CITY.hitLamps(c0, 124); DIS.hitWalls(c0, 126); CITY.hitSpans(c0, 110); }
    if (done) { front += 78 * dt; while (ring < 5 && front > SEAL_R[ring + 1] - 6) { sealLand(cx, cz, sd, ring); ring++; shake = Math.max(shake, 1); sfx.crumble(); if (ring === 5) L = L || null; }
      if (!L) { L = sealLines(cx, cz); L.userData.r = 0; } if (L.userData.r !== ring) { scene.remove(L); L.geometry.dispose(); const f = L.material; L.material = null; L = sealLines(cx, cz); L.userData.r = ring; f.dispose(); } L.material.uniforms.uF.value = front; L.material.uniforms.uA.value = t < 6 ? 1 + Math.sin(t * 9) * .15 : Math.max(0, 1 - (t - 6) / 3);
      if ((dust += dt) > .05 && front < 130) { dust = 0; for (let i = 0; i < 3; i++) { const a = rnd(0, 6.283), x = cx + Math.cos(a) * front, z = cz + Math.sin(a) * front; puff(_t1.set(x, heightAt(x, z) + 1, z), rnd(5, 9), 0x9a9184, 2.2); spark(_t1, _v.set(rnd(-4, 4), rnd(8, 22), rnd(-4, 4)), 0xa8f0ff, 1, 12); } }
      let n = 0; for (const b of [...buildings]) { if (hitB.has(b) || b.userData.slab) continue; const dx = b.position.x - cx, dz = b.position.z - cz, d = Math.hypot(dx, dz); if (d > front || d > 124) continue; hitB.add(b); b.userData.cracking = false; sealShift(b, cx, cz, sd); if (!own) continue; const c = sealCell(dx, dz, sd), u = b.userData, reach = Math.max(u.w, u.d) / 2 + 2.5; if (!c || cuts <= 0 || n > 3 || (c.edge > reach && u.h < 34)) continue; cuts--; n++; const dir = _t3.set(dx, 0, dz).normalize().clone(); if (c.rad && c.edge < reach && u.h < 40) splitBuilding(b, [b.position.clone()], dir); else cutBuilding(b, b.position.y - u.h / 2 + u.h * rnd(.32, .66), dir); }
      if (own) for (const q of [...enemies]) { if (hitE.has(q)) continue; if (Math.hypot(q.s.position.x - cx, q.s.position.z - cz) < Math.min(front, 126)) { hitE.add(q); slashEnemy(q, _t1.set(rnd(-.4, .4), 1, rnd(-.4, .4)).normalize().clone(), _t2.copy(q.s.position).sub(c0).setY(0).normalize().clone()); } }
      if (own && boss && boss.phase === 'fight' && !this.bs && front > 60) { this.bs = 1; bossHit(420, (boss.g.userData.head || boss.g).getWorldPosition(new THREE.Vector3()), 'cut'); } CITY.hitCars(_t1.set(cx, 0, cz), Math.min(front, 122), (p, c) => { puff(p, 4, 0x2a2826, 1.6); burst(p, 8, 9, 0xffa040, .5); }); }
    if (t > 9) { killMesh(...sky); scene.remove(L); L.geometry.dispose(); L.material.dispose(); return false; } return true; } }); }
let skF = null; function skyFlash(a, col = '#fff') { if (!skF) { skF = document.createElement('div'); skF.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4;opacity:0'; document.body.appendChild(skF); } skF.style.transition = 'none'; skF.style.background = col; skF.style.opacity = a; skF.offsetWidth; skF.style.transition = 'opacity 1.5s ease-out'; skF.style.opacity = 0; }

/* ---------- 🤫 숨은 기술 ② 하늘에 띄운 거울에 폭발 빔 → 프리즘으로 갈라져 도시 전체에 쏟아지고 버섯구름 ---------- */
function prismUp() { if (REMOTE || !cheatReady() || airH() < 18) return; prismOff(); const d = camera.getWorldDirection(new THREE.Vector3()), pos = camera.position.clone().addScaledVector(d, camera.position.distanceTo(P.pos) + 15); pos.y = Math.max(pos.y, heightAt(pos.x, pos.z) + 14); const g = new THREE.Group(), core = new THREE.Mesh(new THREE.OctahedronGeometry(1.5, 0), REAL ? new THREE.MeshStandardMaterial({ color: 0xe8f6ff, metalness: 1, roughness: .04, envMapIntensity: 2.2, flatShading: true }) : new THREE.MeshStandardMaterial({ color: 0xbfe8ff, flatShading: true, emissive: 0x4488aa })), halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xbfe4ff, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false })); core.scale.set(1, 1.5, 1); halo.scale.setScalar(8); g.add(core, halo); g.position.copy(pos); scene.add(g); cheat.prism = { g, core, halo, t: 11 }; }
function prismOff() { const p = cheat.prism; if (!p) return; cheat.prism = null; scene.remove(p.g); p.core.geometry.dispose(); p.core.material.dispose(); p.halo.material.dispose(); }
function prismTick(dt) { if (cheat.owe > 0) { cheat.owe -= dt; if (boss && boss.phase === 'fight') { cheat.owe = 0; bossHit(1000, (boss.g.userData.head || boss.g).getWorldPosition(new THREE.Vector3()), 'zolt'); } } const p = cheat.prism; if (!p) return; p.t -= dt; p.core.rotation.y += dt * 1.6; p.halo.material.opacity = .35 + .25 * Math.sin(time * 6); p.halo.material.color.setHSL(time * .25 % 1, .7, .75); if (p.t <= 0 || CAVE.on || KW.on) prismOff(); }
function prismShot(o, d) { const p = cheat.prism; if (REMOTE || !p) return; const rel = _v3.copy(p.g.position).sub(o), al = rel.dot(d); if (al < 0 || rel.addScaledVector(d, -al).length() > Math.max(3.4, al * .09)) return; const pos = p.g.position.clone(); let x = pos.x, z = pos.z; if (d.y < -.12) { const k = Math.min(150, (pos.y - 2) / -d.y); x += d.x * k; z += d.z * k; } x = n1(clamp(x, -62, 62)); z = n1(clamp(z, -62, 62)); prismOff(); cheat.t = time; NET.ev('pn', n1(pos.x), n1(pos.y), n1(pos.z), x, z); prismNuke(pos, x, z, true); }
function prismNuke(pos, cx, cz, own) { cheat.w = performance.now() * .001; const c = new THREE.Vector3(cx, Math.max(heightAt(cx, cz), WATER), cz); let t = 0, stage = 0, front = 0, tall = isTouch ? 5 : 9, dust = 0; const hitB = new Set(), hitE = new Set(), lands = [];
  burst(pos, 120, 30, 0xffffff, .9); impact(3); skyFlash(.5); sfx.domain(); if (own) { slowmo = Math.max(slowmo, .5); say('🌈 폭발 빔 — 천 갈래', '#ffffff'); } if (REAL) REAL.light(pos, 0xffffff, 4000, 160, .6); DIS.scare(c, 135, 0);
  DIS.prism(pos, c, 122, (p, i) => { if (i % (isTouch ? 5 : 3) === 0) { puff(_t1.copy(p).add(_v.set(0, 1.5, 0)), rnd(4, 7), 0xffb060, .5, true); puff(_t1.copy(p).add(_v.set(0, 2, 0)), rnd(5, 9), 0x5a534c, 2.2); } if (i % 2) burst(p, 5, 13, 0xffd9a0, .6); if (i % 23 === 0) { sfx.boom(.5); shake = Math.max(shake, .5); } if (i % 13 === 0) DIS.fireAt(p.x, heightAt(p.x, p.z), p.z, rnd(1.8, 3)); if (own) lands.push(p); });
  spells.push({ update(dt) { t += dt;
    for (let q = 0; own && q < 3 && lands.length; q++) { const p = lands.shift(); let near = null, bd = 9; for (const b of buildings) { const d = Math.hypot(b.position.x - p.x, b.position.z - p.z) - b.userData.w / 2; if (d < bd && !hitB.has(b)) { bd = d; near = b; } } if (near && Math.random() < .25) { hitB.add(near); if (near.userData.h > 26 && tall-- <= 0) near.userData.felled = 1; shatter(near, p, 40); } for (const e of [...enemies]) if (!hitE.has(e) && e.s.position.distanceTo(p) < 9) { hitE.add(e); hitEnemy(e, true, p); } }
    if (t > 2 && !stage) { stage = 1; DIS.nuke(c, 1.7); skyFlash(1); impact(5); hitstop = Math.max(hitstop, .12); shake = 2.2; fovPunch = 14; sfx.boom(2.2); setTimeout(() => sfx.boom(1.6), 380); setTimeout(() => sfx.crumble(), 900); shockRing(c, 125, 0xfff0d0); if (own) { crater(c.clone().setY(0), 30, 6); crater(c.clone().setY(0), 118, 0, false, 0, .2); if (boss && boss.phase === 'enter') cheat.owe = 14; if (boss && boss.phase === 'fight') bossHit(1000, (boss.g.userData.head || boss.g).getWorldPosition(new THREE.Vector3()), 'zolt'); const rel = _v.copy(P.pos).sub(c), d = rel.length(); if (d < 110 && P.down <= 0) { P.vel.addScaledVector(rel.normalize(), 46 * (1 - d / 130)); P.vel.y += 20; } } }
    if (stage) { front += 72 * dt; shake = Math.max(shake, Math.max(0, 1.1 - (t - 2) * .16)); DIS.scare(c, 140, Math.min(120, front)); if ((dust += dt) > .06 && front < 140) { dust = 0; for (let i = 0; i < 3; i++) { const a = rnd(0, 6.283), x = cx + Math.cos(a) * front, z = cz + Math.sin(a) * front; puff(_t1.set(x, heightAt(x, z) + 2, z), rnd(8, 13), 0xa3937f, 2.6); } }
      let n = 0; for (const b of [...buildings]) { const u = b.userData; if (hitB.has(b) || u.slab) continue; const d = Math.hypot(b.position.x - cx, b.position.z - cz); if (d > front || d > 142) continue; if (own && n > 5) break; hitB.add(b); n++; if (d > 98 && hsh(u.id || 1) < .6) { CITY.char(b, .9); if (hsh((u.id || 1) + 9) < .4) DIS.fireAt(b.position.x, b.position.y + u.h / 2, b.position.z, 3.2); continue; } if (own) { if (u.h > 26 && tall-- <= 0) u.felled = 1; shatter(b, c.clone().setY(Math.min(b.position.y, 14)), 46, true); } }
      if (own) for (const e of [...enemies]) if (!hitE.has(e) && e.s.position.distanceTo(c) < front) { hitE.add(e); hitEnemy(e, true, c); } }
    return t < 8; } }); }

/* ---------- ⚡ 번개: 손끝 마법진에서 번개가 뿜어져 나가 직접 때리고, 하늘 마법진에서 마무리 낙뢰 ---------- */
function castThunder(pw = castPw) {
  castPose('thunder'); say('⚡ 뇌격', '#fff6a0'); sfx.beam();
  const dir = aimDir(), hand = P.pos.clone().add(_v.set(0, 1.6, 0)).addScaledVector(dir, 3);
  const onBoss = AIM.target === 'boss' && boss && boss.phase === 'fight';
  const at = onBoss ? AIM.point.clone() : AIM.target && AIM.target.s ? AIM.target.s.position.clone().add(_v.set(0, 1, 0)) : aimPoint(150, 8);
  const c1 = makeCircle(hand, dir, 4.5 * pw, 0xfff27a, 2), c2 = makeCircle(hand.clone().addScaledVector(dir, .8), dir, 2.6 * pw, 0xbfe4ff, 1);
  const skyP = at.clone().add(_v.set(0, onBoss ? 40 : 45, 0)), sky = makeCircle(skyP, new THREE.Vector3(0, -1, 0), 14 * pw, 0xfff27a, 0);
  fadeCircle(c1, 1.1, 5); fadeCircle(c2, 1.1, -8); fadeCircle(sky, 1.3, 2, .3);
  const up = new THREE.Vector3(0, 1, 0), sd = new THREE.Vector3().crossVectors(dir, up).normalize(), u2 = new THREE.Vector3().crossVectors(sd, dir).normalize();
  const N = Math.round(3 + pw * 1.5);
  for (let i = 0; i < N; i++) setTimeout(() => {   // 마법진 테두리 곳곳에서 번개가 뻗어 나가요
    const a = i / N * 6.283 + rnd(0, .5), from = hand.clone().addScaledVector(sd, Math.cos(a) * 2.2 * pw).addScaledVector(u2, Math.sin(a) * 2.2 * pw), to = at.clone().add(_v.set(rnd(-1.5, 1.5), rnd(-.5, 1.5), rnd(-1.5, 1.5)));
    fadeMeshes(boltMeshes(from, to, 0xf4f8ff, .55 * pw, 14), .22); fadeMeshes(boltMeshes(from, to, 0xfff27a, .2 * pw, 10), .18);
    hemi.intensity = 2.6; sfx.beam(); burst(to, 24, 18, 0xfff6c0, .45); impact(1);
    if (i === 0) { if (!onBoss) { crater(at.clone().setY(heightAt(at.x, at.z)), 4 * pw, 2 * pw); blastArea(at, 7 * pw, 26 * pw, true); } }
    if (onBoss) bossHit(9 * pw, to, 'hole');
  }, i * 70);
  setTimeout(() => {   // 하늘 마법진에서 굵은 낙뢰
    const g = at.clone(); if (!onBoss) g.y = heightAt(g.x, g.z);
    fadeMeshes(boltMeshes(skyP, g, 0xffffff, 1.3 * pw, 14), .35); fadeMeshes(boltMeshes(skyP, g, 0xfff27a, .5 * pw, 10), .3);
    hemi.intensity = 3.4; impact(3); shake = Math.max(shake, 1); sfx.boom(1.1); comicBurst(g, '#fff27a'); crackle(g.clone().add(_v.set(0, 2, 0)), 16 * pw, 7, 0xfff6c0);
    if (onBoss) bossHit(28 * pw, g, 'hole'); else { crater(g, 6 * pw, 3 * pw); blastArea(g, 10 * pw, 34 * pw, true); }
    shockRing(g, 30 * pw, 0xfff27a);
    const chain = enemies.filter((e) => e.s.position.distanceTo(g) < 60 * pw).sort((a, b) => a.s.position.distanceTo(g) - b.s.position.distanceTo(g)).slice(0, Math.round(3 + 2 * pw));
    let prev = g.clone(); chain.forEach((e, i) => { const from = prev.clone(), to = e.s.position.clone(); prev = to;
      setTimeout(() => { fadeMeshes(boltMeshes(from, to, 0xfff6c0, .4 * pw, 8), .3); if (enemies.includes(e)) hitEnemy(e, true, from); burst(to, 40, 16, 0xfff6c0, .5); sfx.beam(); }, 110 * (i + 1)); });
  }, N * 70 + 120);
}

/* ---------- 🤖 기계 거신 (스토리 4장 보스): 강철 몸, 청록 외눈, 팔 대포 ---------- */
const mechMat = new THREE.MeshStandardMaterial({ color: 0x3a4352, roughness: .35, metalness: .85, fog: false });
const mechDark = new THREE.MeshStandardMaterial({ color: 0x15191f, roughness: .5, metalness: .7, fog: false });
const mechGlow = new THREE.MeshBasicMaterial({ color: 0x30e8ff, fog: false });
const mechRed = new THREE.MeshBasicMaterial({ color: 0xff2a2a, fog: false });
if (REAL) { REAL.k(mechMat, 'metal'); REAL.k(mechDark, 'metal'); mechGlow.color.multiplyScalar(2.6); mechRed.color.multiplyScalar(2.6); }
let MECH = null;
function makeMech() {
  const g = new THREE.Group(), { A, sph, cap, hb, rings } = bossKit(g), box = (w, h, d) => (REAL ? REAL.bevel(w, h, d) : new THREE.BoxGeometry(w, h, d)), cyl = (r1, r2, h, n = 12) => new THREE.CylinderGeometry(r1, r2, h, REAL ? 28 : n);
  const legs = [-1, 1].map((s) => {
    const hip = new THREE.Group(); hip.position.set(s * 1.4, 4.5, 0); hip.rotation.z = s * .14; g.add(hip);
    A(box(1.3, 2.2, 1.3), mechMat, 0, -1.1, 0, hip); A(box(.2, 1.6, .2), mechGlow, s * .66, -1.1, .4, hip, 0);
    const knee = new THREE.Group(); knee.position.set(0, -2.3, .05); hip.add(knee); A(sph(.6), mechDark, 0, 0, .2, knee); A(box(1.1, 2, 1.2), mechMat, 0, -1.05, 0, knee); A(box(1.25, .5, .5), mechDark, 0, -.3, .65, knee);
    const foot = new THREE.Group(); foot.position.set(0, -2.1, 0); foot.rotation.z = -s * .14; knee.add(foot); A(box(1.5, .6, 2.3), mechMat, 0, -.1, .35, foot); A(box(1.2, .12, .12), mechGlow, 0, .1, 1.5, foot, 0);
    return { hip, knee, foot }; });
  A(box(3.2, 1.4, 2), mechDark, 0, 4.8, 0); A(box(3.8, 2.6, 2.4), mechMat, 0, 6.6, 0); A(box(4.6, 1.6, 2.6), mechMat, 0, 8.2, 0);
  for (let i = 0; i < 4; i++) A(box(3, .1, .1), mechGlow, 0, 5.8 + i * .55, 1.22, g, 0);
  const core = A(cyl(.5, .5, .3, 16), mechGlow, 0, 7.2, 1.28, g, 0); core.rotation.x = 1.571; A(new THREE.TorusGeometry(.62, .1, 6, 20), mechDark, 0, 7.2, 1.3);
  for (let i = 0; i < 3; i++) A(cyl(.18, .25, 1.6, 8), mechDark, -.9 + i * .9, 9.4, -1.1).rotation.x = -.4;   // 등 배기관
  const pads = [];
  for (const s of [-1, 1]) { const pg = new THREE.Group(); g.add(pg); pads.push(pg); A(box(1.9, 1.2, 2.2), mechMat, s * 2.7, 8.7, 0, pg); A(box(1.7, .15, .15), mechRed, s * 2.7, 9.35, 1.05, pg, 0); A(box(.3, 1.4, .3), mechDark, s * 3.2, 9.6, -.5, pg); }
  const head = new THREE.Group(); head.position.set(0, 9.6, .2); g.add(head);
  A(box(1.5, 1.1, 1.4), mechMat, 0, 0, 0, head); A(box(1.7, .3, 1.5), mechDark, 0, .6, 0, head); A(box(.15, .9, .15), mechDark, .6, 1, -.3, head);
  A(box(1.2, .22, .1), mechGlow, 0, .05, .72, head, 0);
  const eye = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0x30e8ff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); eye.scale.set(2.4, .9, 1); eye.position.set(0, .05, .8); head.add(eye);
  const eyeGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0x30e8ff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: .8, fog: false })); eyeGlow.scale.setScalar(4); eyeGlow.position.set(0, .05, .9); head.add(eyeGlow);
  const arms = [-1, 1].map((s) => { const sh = new THREE.Group(); sh.position.set(s * 2.6, 8.1, 0); g.add(sh);
    A(box(1.2, 2.6, 1.2), mechMat, 0, -1.3, 0, sh); A(sph(.6), mechDark, 0, -2.7, 0, sh);
    const el = new THREE.Group(); el.position.set(0, -2.75, 0); sh.add(el);
    A(cyl(.75, .85, 2.4), mechMat, 0, -1.3, 0, el); A(cyl(.9, .9, .3), mechDark, 0, -.5, 0, el); for (let i = 0; i < 3; i++) A(box(.1, 1.6, .1), mechGlow, Math.cos(i * 2.1) * .8, -1.3, Math.sin(i * 2.1) * .8, el, 0);
    const hand = new THREE.Group(); hand.position.set(0, -2.75, 0); el.add(hand);
    A(cyl(.5, .6, .9), mechDark, 0, 0, 0, hand); A(cyl(.3, .3, .2), mechRed, 0, -.5, 0, hand, 0);   // 팔 끝 포구
    return { sh, el, hand }; });
  const hits = [hb(1.1, 0, 0, .3, head, 2.5), hb(.9, 0, 7.2, 1, g, 2), hb(2.2, 0, 6.8, 0, g, 1), hb(1.3, 0, 4.6, 0, g, 1), ...arms.map((a) => hb(1, 0, -1.3, 0, a.el, 1)), ...legs.map((L) => hb(1, 0, -1, 0, L.knee, 1))];
  g.userData = { form: 'mech', legs, head, arms, hits, pads, rings: rings([3, 7], 8), core, eye, eyeGlow }; addSpine(g); return g;
}

/* ---------- 📖 스토리 모드 ---------- */
/* ===== 🦊 2장 보스: 거울 숲의 구미호 — 빠르게 뛰어오르고, 거울 분신을 만들고, 냄새로 쫓아요 (모델·동작 모두 이 게임용으로 새로 작성) ===== */
const FOX_S = BOSS_S * .55, FS = .55, MIRROR_COL = new THREE.Color(0xcfe8ff);
const foxMat = new THREE.MeshStandardMaterial({ color: 0xe9f2ff, roughness: .22, metalness: .55, flatShading: true }),
  foxDark = new THREE.MeshStandardMaterial({ color: 0x2a3550, roughness: .5, metalness: .3, flatShading: true }),
  foxTip = new THREE.MeshBasicMaterial({ color: 0x8fd8ff, fog: false });
const foxGround = (x, z) => Math.max(heightAt(x, z), WATER);
if (REAL) { REAL.k(foxMat, 'fur'); REAL.k(foxDark, 'leather'); foxTip.color.multiplyScalar(2.2); }
function makeFox(lite) {
  const g = new THREE.Group(), K = bossKit(g, 1), { sph, cap, hb } = K, SN_ = lite ? 4 : isTouch ? 6 : 10;
  const A = REAL ? (geo, mat, x, y, z, p, ink) => { if (mat === foxMat) { geo.computeBoundingSphere(); geo = REAL.shells(geo, SN_, Math.min(.15, .05 + geo.boundingSphere.radius * .11)); } return K.A(geo, mat, x, y, z, p, 0); } : K.A;
  const body = new THREE.Group(); body.position.y = 1.45; g.add(body);
  A(sph(.62, 1, .8, 1.5), foxMat, 0, 0, 0, body); A(sph(.42, 1, .9, 1), foxMat, 0, .25, .78, body);
  const head = new THREE.Group(); head.position.set(0, .6, 1.15); body.add(head);
  A(sph(.34, .9, .82, 1.1), foxMat, 0, 0, 0, head);
  A(new THREE.ConeGeometry(.17, .78, 6).rotateX(Math.PI / 2), foxMat, 0, -.1, .52, head);
  A(sph(.07), foxDark, 0, -.1, .9, head, 0);
  for (const s of [-1, 1]) { const e = A(new THREE.ConeGeometry(.15, .5, 4), foxMat, s * .2, .4, -.05, head); e.rotation.z = -s * .25; A(new THREE.ConeGeometry(.08, .3, 4), foxDark, 0, .03, .04, e, 0);
    const ey = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0x8fe4ff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); ey.scale.setScalar(.22); ey.position.set(s * .15, .08, .3); head.add(ey); }
  const legs = [];
  for (const [x, z] of [[-.32, .55], [.32, .55], [-.32, -.55], [.32, -.55]]) { const L = new THREE.Group(); L.position.set(x, -.25, z); body.add(L); A(cap(.14, .55), foxMat, 0, -.35, 0, L);
    const k = new THREE.Group(); k.position.y = -.68; L.add(k); A(cap(.09, .45), foxMat, 0, -.25, 0, k); A(sph(.11, 1, .6, 1.4), foxDark, 0, -.5, .05, k, 0); legs.push({ L, k, f: z > 0 }); }
  const tails = [];
  for (let i = 0; i < 9; i++) { let par = new THREE.Group(); par.position.set(0, .2, -.85); body.add(par); const root = par, segs = [], sp = (i - 4) / 4;
    for (let j = 0; j < 6; j++) { const s = new THREE.Group(); s.position.z = j ? -.34 : 0; par.add(s); A(sph(.2 - j * .022, 1, 1, 1.6), j === 5 ? foxTip : foxMat, 0, 0, -.17, s, j === 5 ? 0 : 1.05); segs.push(s); par = s; }
    root.rotation.set(.55 + Math.abs(sp) * .35, sp * 1.15, 0); tails.push({ root, segs, ph: i * .7 }); }
  const hits = [hb(.55 * FS, 0, 0, 0, head, 2), hb(.85 * FS, 0, 0, 0, body, 1), hb(.6 * FS, 0, .25, .78, body, 1.2), hb(.7 * FS, 0, 0, 0, tails[4].segs[2], 1.4)];
  g.userData = { hits, head, body, legs, tails, rings: [] }; return g;
}
function foxAnim(g, spd, t) { const U = g.userData, ph = t * (5 + spd * .2), amp = Math.min(1, spd / 16);
  U.legs.forEach((l, i) => { const o = ph + (l.f ? 0 : Math.PI) + (i % 2) * .6; l.L.rotation.x = Math.sin(o) * .8 * amp; l.k.rotation.x = Math.max(0, -Math.cos(o)) * .9 * amp; });
  U.body.rotation.x = Math.sin(ph * 2) * .05 * amp; U.body.position.y = 1.45 + Math.abs(Math.sin(ph)) * .14 * amp;
  U.tails.forEach((T) => T.segs.forEach((s, j) => { s.rotation.y = Math.sin(t * 2.2 + T.ph - j * .55) * (.16 + j * .05); s.rotation.x = -.08 + Math.sin(t * 1.7 + T.ph + j * .4) * .12 - amp * .06; }));
  U.head.rotation.x = Math.sin(t * 1.3) * .06; }
function foxShadowMesh() { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x04060c, transparent: true, opacity: .55, depthWrite: false })); m.renderOrder = 1; scene.add(m); return m; }
function foxMark(p, r) { const m = new THREE.Mesh(new THREE.RingGeometry(r * .82, r, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff5a5a, transparent: true, opacity: .55, depthWrite: false, fog: false })); m.position.copy(p).y += .35; scene.add(m); return m; }
function foxDispose(g) { scene.remove(g); g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.isSprite) o.material.dispose(); }); }
function summonFox(id) {
  const g = makeFox(), sp = new THREE.Vector3(0, 0, -70); sp.y = foxGround(sp.x, sp.z); g.scale.setScalar(.3 * FOX_S); scene.add(g);
  BOSS_MAX = 650 + 400 * Math.min(2, others.length);
  const tc = new THREE.Vector3(0, sp.y + 26, -78), tear = makeTear(tc, 34, 44, _t2.set(0, sp.y + 26, 0), 0x9fe6ff); tear.scale.x = 1;
  boss = { id, g, tear, t: 0, phase: 'enter', dmg: 0, atkT: 3, atk: null, flash: 0, shards: [], kind: 'fox', trackSpd: 30,
    fx: { orb: 0, yaw: 0, atkT: 2.5, air: null, clones: [], sh: foxShadowMesh(), spd: 0, from: tc.clone(), to: sp, sniff: 0 } };
  impact(1); shake = .6; sfx.crumble(); say('🪞 허공의 거울이 금 가며 갈라진다…', '#bfe8ff');
  $('bossbar').style.display = 'block'; bossHud(); pres({ boss: { id, dmg: 0 } });
}
function foxClone(B, c, quiet) { const i = B.fx.clones.indexOf(c); if (i < 0) return; B.fx.clones.splice(i, 1); const p = c.g.userData.body.getWorldPosition(new THREE.Vector3());
  if (!quiet) { burst(p, 90, 26, 0xdff4ff, .8); burst(p, 40, 16, 0x8fe4ff, .6); for (let k = 0; k < 10; k++) addChunk(p, _v2.set(rnd(-14, 14), rnd(4, 16), rnd(-14, 14)), rnd(1, 2.6), MIRROR_COL); sfx.crumble(); hitstop = Math.max(hitstop, .04); shake = Math.max(shake, .5);
    say(B.fx.clones.length ? '🪞 가짜였다 — 유리처럼 깨졌다!' : '🪞 분신이 모두 깨졌다 — 진짜만 남았다', '#bfe8ff'); }
  foxDispose(c.g); }
function foxCloneAt(pos) { const F = boss && boss.fx; if (!F || !F.clones.length) return null; const real = boss.g.userData.body.getWorldPosition(_t3).distanceTo(pos);
  let best = null, bd = 1e9; for (const c of F.clones) { const d = c.g.userData.body.getWorldPosition(_v3).distanceTo(pos); if (d < bd) { bd = d; best = c; } } return bd < real ? best : null; }
function foxCleanup(B) { const F = B.fx; F.clones.slice().forEach((c) => foxClone(B, c, true)); if (F.sh) { scene.remove(F.sh); F.sh.geometry.dispose(); F.sh.material.dispose(); F.sh = null; } if (F.mark) { scene.remove(F.mark); F.mark = null; } foxDispose(B.g); }
function foxMirror(B) { const F = B.fx, n = B.rage ? 3 : 2, gp = B.g.position, slots = [];
  for (let i = 0; i <= n; i++) { const a = F.orb + i / (n + 1) * 6.283; slots.push(a); }
  for (let i = 0; i < n; i++) { const c = makeFox(1); c.scale.setScalar(FOX_S); c.position.copy(gp); c.rotation.y = B.g.rotation.y; scene.add(c); F.clones.push({ g: c, a: 0, ph: rnd(0, 6) }); }
  const all = [null, ...F.clones], pick = Math.floor(Math.random() * all.length); all.forEach((c, i) => { const a = (i + pick) % all.length; if (c) c.a = a / all.length * 6.283; else F.off = a / all.length * 6.283; });
  burst(_t1.copy(gp).add(_v.set(0, 20, 0)), 120, 30, 0xdff4ff, .8); impact(1); sfx.domain(); F.cloneT = B.rage ? 11 : 9; say('🪞 거울 분신! 그림자가 있는 쪽이 진짜다', '#bfe8ff'); }
function foxFire(B) { const hp = B.g.userData.head.getWorldPosition(new THREE.Vector3()), n = B.rage ? 7 : 5;
  for (let i = 0; i < n; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0x7fd8ff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); m.scale.setScalar(5); if (REAL) REAL.fireSprite(m.material, true); m.position.copy(hp); scene.add(m);
    const v = new THREE.Vector3(Math.cos(i / n * 6.283), rnd(.4, 1), Math.sin(i / n * 6.283)).normalize().multiplyScalar(20); let t = 0;
    spells.push({ update(dt) { t += dt; const tg = _t1.copy(decoy ? decoy.pos : BT).add(_v.set(0, 1.2, 0)).sub(m.position);
      if (t > .6) v.lerp(tg.normalize().multiplyScalar(B.rage ? 28 : 22), Math.min(1, dt * 1.5)); m.position.addScaledVector(v, dt); m.scale.setScalar((4 + Math.sin(t * 20) * .6) * (REAL ? 1.7 : 1));
      if (Math.random() < .5) spark(m.position, _v2.set(rnd(-2, 2), rnd(1, 4), rnd(-2, 2)), 0x9fe6ff, .5, -2);
      const hit = m.position.distanceTo(_t2.copy(P.pos).add(_v.set(0, 1, 0))) < 2.6, hd = decoy && m.position.distanceTo(decoy.pos) < 3, gr = m.position.y < heightAt(m.position.x, m.position.z) + .5;
      if (hit || hd || gr || t > 4.5 || !boss) { scene.remove(m); m.material.dispose(); burst(m.position, 18, 10, 0x9fe6ff, .5); if (hit) hurtPlayer(9, v, 6); else if (hd) decoyEnd(true); return false; } return true; } }); }
  say('🔵 여우불!', '#9fe6ff'); }
function foxPounce(B) { const F = B.fx, a = B.g.position.clone(), b = BT.clone().addScaledVector(BTv, .45); b.x = clamp(b.x, -280, 280); b.z = clamp(b.z, -280, 280); b.y = foxGround(b.x, b.z);
  F.crouch = .4; F.air = { a, b, t: 0, T: B.rage ? .7 : .9, h: 14 + a.distanceTo(b) * .22 }; F.yaw = Math.atan2(b.x - a.x, b.z - a.z); F.mark = foxMark(b, 11); }
function foxLand(B) { const F = B.fx, p = F.air.b; F.air = null; B.g.rotation.x = 0; if (F.mark) { scene.remove(F.mark); F.mark.geometry.dispose(); F.mark.material.dispose(); F.mark = null; }
  if (Math.abs(p.x) < 148 && Math.abs(p.z) < 148 && p.y > WATER) crater(p, 9, 2.2); else burst(p, 60, 20, 0xdff4ff, .8);
  shockRing(_t1.copy(p).setY(p.y + .5), 28, 0x9fe6ff); shake = Math.max(shake, .9); sfx.boom(1.1);
  const dh = Math.hypot(P.pos.x - p.x, P.pos.z - p.z);
  if (decoy && decoy.pos.distanceTo(p) < 12) decoyEnd(true);
  if (dh < 11 && P.pos.y - p.y < 8) hurtPlayer(B.rage ? 22 : 16, _v.set(P.pos.x - p.x, 0, P.pos.z - p.z), 14);
  else if (dh < 40 && time - (F.missT || 0) > 3) { F.missT = time; say('💨 피했다 — 여우가 헛짚었다!', '#dff4ff'); }
  F.atkT = rnd(1.4, 2.4); }
function foxRun(g, F, tx, tz, maxSp, dt, look) { const gp = g.position, mx = tx - gp.x, mz = tz - gp.z, md = Math.hypot(mx, mz), sp = Math.min(md * 2.2, maxSp);
  if (md > .1) { gp.x = clamp(gp.x + mx / md * sp * dt, -285, 285); gp.z = clamp(gp.z + mz / md * sp * dt, -285, 285); } gp.y = foxGround(gp.x, gp.z);
  const face = md > 8 ? Math.atan2(mx, mz) : Math.atan2(look.x - gp.x, look.z - gp.z); let d = face - g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); g.rotation.y += clamp(d, -5 * dt, 5 * dt); return sp; }
function updateFox(B, dt) {
  const g = B.g, F = B.fx, gp = g.position; B.flash = Math.max(0, B.flash - dt); B.tear.scale.x = Math.max(.01, B.tear.scale.x - dt * (B.phase === 'enter' ? .15 : .6));
  if (F.sh) { F.sh.position.set(gp.x, foxGround(gp.x, gp.z) + .3, gp.z); const lift = Math.max(0, gp.y - foxGround(gp.x, gp.z)); F.sh.scale.setScalar(FOX_S * .9 / (1 + lift * .03)); F.sh.material.opacity = .55 / (1 + lift * .04); }
  if (B.phase === 'enter') { const k = sstep(.3, 1.5, B.t); gp.lerpVectors(F.from, F.to, k); gp.y += Math.sin(k * Math.PI) * 10; g.scale.setScalar(FOX_S * (.3 + .7 * k)); foxAnim(g, 20, B.t);
    if (Math.random() < .8) spark(_t1.copy(F.from).add(_v.set(rnd(-14, 14), rnd(-18, 18), 0)), _v2.set(rnd(-6, 6), rnd(-2, 6), rnd(2, 10)), 0xdff4ff, .8, 2);
    if (B.t > 1.6) { B.phase = 'fight'; boss.t0 = time; impact(2); shake = 1.2; sfx.boom(1.4); shockRing(_t1.copy(F.to), 60, 0x9fe6ff); say('⚔️ 약점: 머리 · 꼬리 뿌리 — 붉은 원이 뜨면 대시로 피해!', '#bfe8ff'); }
    return; }
  if (B.phase === 'die') { g.scale.setScalar(FOX_S * Math.max(.01, 1 - B.t / 2.4)); g.rotation.y += dt * 3; for (let i = 0; i < 3; i++) spark(_t1.copy(gp).add(_v.set(rnd(-15, 15), rnd(5, 35), rnd(-15, 15))), _v2.set(rnd(-8, 8), rnd(4, 16), rnd(-8, 8)), i ? 0xdff4ff : 0x8fe4ff, .9, 3);
    if (B.t > 3) removeBoss(true); return; }
  bossSense(B, dt); F.cloneT = (F.cloneT || 0) - dt; if (F.clones.length && F.cloneT < 0) { F.clones.slice().forEach((c) => foxClone(B, c, false)); }
  B.losT = (B.losT || 0) - dt; if (B.losT < 0) { B.losT = .3; B.hideBl = bossBlocker(B); }
  if (F.air) { if (F.crouch > 0) { F.crouch -= dt; g.userData.body.position.y = 1.2; F.spd = 0; foxAnim(g, 0, B.t); return; }
    const A = F.air; A.t += dt; const k = Math.min(1, A.t / A.T); gp.lerpVectors(A.a, A.b, k); gp.y += Math.sin(k * Math.PI) * A.h; g.rotation.y = F.yaw; g.rotation.x = (k - .5) * .7;
    g.userData.legs.forEach((l) => { l.L.rotation.x = (l.f ? -1 : 1) * .9 * (1 - k * .6); l.k.rotation.x = .3; });
    if (Math.random() < .6) spark(_t1.copy(gp).add(_v.set(0, 18, 0)), _v2.set(rnd(-3, 3), rnd(-2, 2), rnd(-3, 3)), 0xdff4ff, .5, 0);
    if (k >= 1) foxLand(B); return; }
  F.orb += dt * (B.rage ? .9 : .6);
  const R = 26, off = F.off || 0; F.spd = foxRun(g, F, BT.x + Math.cos(F.orb + off) * R, BT.z + Math.sin(F.orb + off) * R, B.rage ? 38 : 30, dt, BT); foxAnim(g, F.spd, B.t);
  for (const c of F.clones) { const s = foxRun(c.g, F, BT.x + Math.cos(F.orb + c.a) * R, BT.z + Math.sin(F.orb + c.a) * R, B.rage ? 38 : 30, dt, BT); foxAnim(c.g, s, B.t + c.ph); }
  if (NET.guest) { if (NET.acts.length) guestAct(B); return; }
  F.atkT -= dt * (B.rage ? 1.35 : 1);
  if (F.atkT < 0) {
    if (!decoy && !B.sense.vis && B.sense.lost > .6) { F.atkT = 1.4; if (time - F.sniff > 4) { F.sniff = time; say('🦊 킁킁… 냄새를 쫓는다 (아직 못 찾았다)', '#bfe8ff'); } return; }
    const r = Math.random(); if (!F.clones.length && r < .3) { bossDo('fmir'); F.atkT = 1.2; } else if (r < .72) bossDo('fpou'); else { bossDo('ffir'); F.atkT = rnd(2, 3); }
  }
}
const STORY = [
  { title: '서장 · 봉인의 마법', lines: ['천 년 전, 용사 일행은 하늘 너머의 마왕을 봉인했다.', '봉인의 열쇠는 단 하나의 살인 마법 — 폭발 빔.', '그리고 오늘, 그 마법을 물려받은 마지막 마법사가 바로 너다.'], goal: null },
  { title: '1장 · 잿빛 교단', lines: ['봉인을 풀려는 잿빛 교단의 마법사들이 도시에 숨어들었다.', '그들은 건물 뒤에 숨어 너를 노린다. 먼저 찾아내라.', '목표: 숨은 교단 마법사 5명 쓰러뜨리기'], goal: 'rivals', n: 5 },
  { title: '2장 · 거울 숲의 여우', lines: ['교단이 깨뜨린 거울 하나가 숲의 여우를 깨웠다 — 꼬리가 아홉 달린, 바람보다 빠른 여우.', '여우는 분신을 만든다. 하지만 거울에 비친 것은 그림자를 남기지 못한다.', '눈이 아니라 냄새로 쫓아오니, 물속이나 구덩이에 숨으면 놓친다.', '목표: 구미호 토벌 (붉은 원이 뜨면 대시!)'], goal: 'boss', kind: 'fox' },
  { title: '3장 · 하늘이 깨지는 날', lines: ['교단의 마지막 주문이 하늘 꼭대기를 깨뜨렸다.', '균열 사이로 산보다 큰 손이 내려온다 — 머리 대신 태양이 타오르는 거신.', '목표: 태양 거신 토벌 (던지는 태양은 베어서 가를 수 있다)'], goal: 'boss', kind: 'golem' },
  { title: '4장 · 균열 너머의 쇳소리', lines: ['마왕은 쓰러졌다. 그런데 깨진 하늘이 닫히지 않는다.', '균열 너머에서 쇠가 갈리는 소리가 들린다… 누군가 마왕의 심장을 가져갔다.', '교단 잔당이 다시 모였다. 목표: 교단 마법사 7명 쓰러뜨리기'], goal: 'rivals', n: 7 },
  { title: '5장 · 기계 거신', lines: ['마왕의 심장을 엔진으로 삼은 거대한 기계가 균열을 뚫고 내려온다.', '마법을 모르는 강철의 거신. 팔 대포로 붉은 폭발 빔을 흉내 낸다.', '목표: 기계 거신 파괴'], goal: 'boss', kind: 'mech' },
  { title: '종장 · 여정은 계속된다', lines: ['기계 거신이 무너지고, 하늘의 균열이 천천히 닫혔다.', '하지만 마법사의 여행은 여기서 끝나지 않는다.', '자유 모드가 열렸다. 다음 이야기 「결계의 계승자」는 팟게임에서 이어진다.'], goal: 'end' },
];
let story = null, talking = false;
const LS = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
/* 🧭 지금 할 일: 단계마다 '무엇을 · 얼마나 · 어디로 · 어떻게'를 정확히 알려 줘요 */
const MUSIC = makeMusic(), QUEST = makeQuest({ LS, isTouch, onOpen: () => {} }), QA = {}; let qYaw = 0, fightT = 0;
const HINT = { golem: '던져 오는 태양은 🗡️ 베기로 가를 수 있어요. 바닥이 붉어지면 💨 대시로 벗어나요.', mech: '팔 대포가 빛나면 건물 뒤로 숨어요. 등 뒤를 치면 1.5배로 아파해요.', fox: '분신은 맞으면 깨져요. 물속이나 구덩이에 숨으면 여우가 냄새를 놓쳐요.' };
function questState(raw) {
  { const hs = Math.hypot(P.vel.x, P.vel.z), M = hero.userData.motion; let dy = P.yaw - qYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); qYaw = P.yaw; QA.move = hs > 4 && P.grounded; QA.turn = (QA.turn || 0) * (1 - Math.min(1, raw * .8)) + Math.abs(dy); QA.look = QA.turn > .7; QA.fly = (hero.userData.alt || 0) > 7; QA.dash = P.dash > 0; QA.hit = cd.zolt > 0 || cd.fire > 0; QA.cut = !!(M && M.castKey === 'bigslash' && performance.now() * .001 - M.castAt < .5); }
  const ph = CAVE.on ? 'cave' : SPACE.on ? 'space' : STAGE.phase, st = { on: started && !story && !TINY.on, keep: started, key: ph, kind: stageBossKind(), world: STAGE.world, title: '', n: 0, m: 0, unit: '', hint: '', target: null, dist: 0, ang: 0, acts: QA }; let t = null;
  const bossP = () => { t = boss.g.position.clone(); t.y += 26; st.n = Math.max(0, BOSS_MAX - bossHP()); st.m = BOSS_MAX; st.unit = '%'; return { label: boss.kind === 'fox' ? '구미호' : boss.kind === 'antking' ? '개미왕' : boss.kind === 'mech' ? '기계 거신' : '태양 거신', near: 12 }; };
  if (ph === 'legion') { let e = null, bd = 1e9; for (const q of enemies) { const d = q.s.position.distanceTo(P.pos); if (d < bd) { bd = d; e = q; } } const n = STAGE.qn || 5; st.m = n; st.n = Math.max(0, n - enemies.length); st.title = enemies.length ? `숨은 정찰대 ${n}명을 모두 쓰러뜨리기` : waveT < 0 ? '새 아침이 밝았다' : st.n >= n ? '정찰대를 모두 쓰러뜨렸다!' : '정찰대가 다가온다…'; if (e) { t = e.s.position.clone(); t.y += 2.4; st.target = { label: '정찰대', near: 7 }; } if (waveT < 0) st.n = 0; st.hint = !e ? (waveT < 0 ? '곧 새 정찰대가 나타나요. 숨을 고르세요.' : '하늘이 어두워져요. 곧 다음 보스가 나타나요.') : bd > 45 ? '화살표 쪽으로 날아가요. 높이 날면 숨은 적이 잘 보여요.' : e.st === 'attack' || e.cast ? '붉은 마법진을 쏘기 전에 공격하면 끊을 수 있어요!' : '가까워요. 🔥 불꽃으로 터뜨리거나 🗡️ 베기로 갈라요.'; }
  else if (ph === 'boss' || ph === 'fox') { const k = ph === 'fox' ? 'fox' : stageBossKind(), nm = k === 'fox' ? '구미호' : k === 'mech' ? '기계 거신' : '태양 거신'; if (boss && boss.phase !== 'die') { st.target = bossP(); st.title = `${nm} 쓰러뜨리기`; st.hint = P.hp < 35 ? '체력이 낮아요. 건물 뒤에 숨으면 보스가 놓쳐요.' : HINT[k]; } else { st.title = `${nm}이 온다`; if (k === 'fox') st.title = '구미호가 온다'; st.hint = '높은 곳으로 올라가 싸울 자리를 잡아요.'; } }
  else if (ph === 'horde') { st.title = '산꼭대기 마법문으로 탈출하기'; if (CAVE.hole) { t = CAVE.hole.p.clone(); t.y += 7; st.target = { label: '마법문', near: 6 }; } st.hint = enemies.length > 6 ? `군사 ${enemies.length}명이 쫓아와요. 싸우지 말고 보랏빛 기둥으로 날아가요.` : '보랏빛 기둥을 향해 날아가 소용돌이 속으로 들어가요.'; if (STAGE.stealthCd <= 0) st.hint += ' 👻 은신도 쓸 수 있어요.'; }
  else if (ph === 'cave') { st.title = '유적 끝 낭떠러지로 도망치기'; const pit = CAVE.pit; if (pit) { const rt = cavePath(P.pos, new THREE.Vector3(pit.x, 0, pit.z)); let left = 0, a = P.pos; for (const c of rt) { left += Math.hypot(c.x - a.x, c.z - a.z); a = c; } STAGE.qLen = Math.max(STAGE.qLen || 1, left); st.m = STAGE.qLen; st.n = STAGE.qLen - left; st.unit = '%'; let w = null; for (let i = Math.min(rt.length - 1, 4); i >= 0; i--) if (caveLOS(P.pos, rt[i])) { w = rt[i]; break; } if (left < 9 || !rt.length) { t = new THREE.Vector3(pit.x, .5, pit.z); st.title = '낭떠러지로 뛰어내리기'; } else t = (w || rt[Math.min(1, rt.length - 1)]).clone().setY(1.6); st.target = { label: left < 9 ? '뛰어내려요' : '이쪽', near: 3 }; st.left = left; }
    st.hint = CAVE.hid ? '숨을 죽이고 군사가 지나갈 때까지 기다려요.' : STAGE.seen ? '들켰어요! 모퉁이를 돌아 시야를 끊고, 벽 틈에서 🙈 숨기를 눌러요.' : '횃불 아치와 천장의 보라 다이아가 길이에요. 군사는 끝없이 나오니 싸우지 말고 가요.'; }
  else if (ph === 'king') { if (KW.gate) { st.title = '마법문으로 돌아가기'; t = KW.gate.p.clone(); t.y += 6; st.target = { label: '돌아가는 문', near: 5 }; st.hint = '문을 지나면 다음 날 아침이 와요.'; } else if (boss) { st.target = bossP(); st.title = '개미왕 쓰러뜨리기'; st.hint = `약점은 머리와 배예요. 땅에 있으면 개미 떼가 덮치니 날면서 싸워요.${ARMY.kills ? ` (개미 ${ARMY.kills}마리 처치)` : ''}`; } else { st.title = '땅이 울린다'; st.hint = '무언가 거대한 것이 깨어나요.'; } }
  else if (ph === 'space') { if (SPACE.eat) { st.title = '해골이 지구를 삼킨다'; st.hint = '눈을 떼지 말아요. 별 하나가 무너지고 있어요.'; } else if (!SPACE.dead) { t = _sp2.copy(SPC.E).sub(P.pos).setLength(240).add(P.pos).clone(); st.title = '지구를 향해 영역해제를 끝까지 모으기'; st.target = { label: '지구', near: 1 }; st.hint = curSkill === 'domain' ? (SPACE.aimEarth() ? '좋아요. 💀 버튼을 3초 동안 꾹 눌렀다 놓아요.' : '화면을 돌려 지구를 가운데 두고 💀를 꾹 눌러요.') : '🎯에서 💀 영역해제를 골라요. 그냥 돌아가려면 지구 쪽으로 날아가요.'; }
    else if (SPACE.gate) { t = SPACE.gate.p.clone(); st.title = '운석 위 마법문으로 들어가기'; st.target = { label: '마법문', near: 6 }; st.hint = SPACE.won ? '군사를 모두 쓰러뜨렸어요. 문 너머는 땅속 유적이에요.' : `마법 군사 ${enemies.length}명이 바위를 뛰어다녀요. 싸워도 되고, 바로 문으로 가도 돼요.`; } else { st.title = '초신성을 견디기'; st.hint = '파편이 모여 운석밭이 돼요.'; } }
  if (ph !== 'cave') STAGE.qLen = 0;
  if (t && st.target) { st.target.x = t.x; st.target.y = t.y; st.target.z = t.z; const dx = t.x - P.pos.x, dz = t.z - P.pos.z; st.dist = st.left ?? Math.hypot(dx, dz, Math.max(0, Math.abs(t.y - P.pos.y) - 8)); st.ang = Math.atan2(dx, -dz) + P.yaw; }
  return st; }
const _qp = new THREE.Vector3(), qProj = (T) => { _qp.set(T.x, T.y, T.z).applyMatrix4(camera.matrixWorldInverse); const back = _qp.z > -.5; _qp.applyMatrix4(camera.projectionMatrix); return { x: (_qp.x * .5 + .5) * innerWidth, y: (.5 - _qp.y * .5) * innerHeight, back }; };
/* 🎵 싸움의 열기 0~1 → 음악이 한 겹씩 올라와요 */
function heat() { if (!started) return .05; if (SPACE.on) return SPACE.eat ? 1 : SPACE.dead ? (enemies.length ? .84 : .4) : .22; if (CAVE.on) return STAGE.seen ? .78 : .2; if (boss && boss.phase === 'fight') return boss.rage || KW.on ? 1 : .86; if (KW.on) return .5; if (STAGE.phase === 'horde') return .74; let near = 0; for (const e of enemies) if (e.s.position.distanceTo(P.pos) < 48) { near = .5; if (e.st !== 'patrol') { near = .62; break; } } if (P.dash > 0 || (P.vel.length() > 30)) near = Math.max(near, .36); return Math.max(.14, near); }
function storyBegin(i) {
  story = { i, phase: 'talk', line: 0, bossDown: false }; LS.set('pots_story', String(i)); const S = STORY[i];
  clearEnemies(); removeBoss(); talking = true; P.hp = 100; P.down = 0; hudHp();
  const box = $('story'); box.style.display = 'flex'; $('stt').textContent = S.title; $('stl').textContent = S.lines[0]; $('stp').textContent = `1 / ${S.lines.length}`;
}
function storyNext() {
  if (!story || story.phase !== 'talk') return; const S = STORY[story.i]; story.line++;
  if (story.line < S.lines.length) { $('stl').textContent = S.lines[story.line]; $('stp').textContent = `${story.line + 1} / ${S.lines.length}`; return; }
  $('story').style.display = 'none'; talking = false; story.phase = 'play'; story.t0 = time;
  if (S.goal === 'rivals') { spawnRivals(S.n); say(`🎯 숨은 마법사 ${S.n}명`, '#ffb070'); }
  else if (S.goal === 'boss') summonBoss(Date.now(), S.kind);
  else if (S.goal === 'end') { story = null; LS.set('pots_story', '0'); LS.set('pots_clear', '1'); spawnRivals(5); say('⚔️ 자유 모드', '#9ff0ff'); }
  else storyBegin(story.i + 1);
}
function updateStory() {
  if (!story || story.phase !== 'play') return; const S = STORY[story.i];
  const done = S.goal === 'rivals' ? enemies.length === 0 : S.goal === 'boss' ? story.bossDown : false;
  if (done) { story.phase = 'wait'; say('✨ 장 클리어!', '#ffe08a'); setTimeout(() => storyBegin(story.i + 1), 3500); }
}
function updateStoryHud() { const el = $('goal'); if (!story || story.phase !== 'play') { el.style.display = 'none'; return; } const S = STORY[story.i]; el.style.display = 'block';
  const tt = Math.floor(time - (story.t0 || time)); const ts = `⏱ ${Math.floor(tt / 60)}:${String(tt % 60).padStart(2, '0')}`;
  el.textContent = S.goal === 'rivals' ? `${S.title} — 남은 마법사 ${enemies.length} · ${ts}` : `${S.title} · ${ts}`; }


/* ---------- ⚙️ 설정: 친구 초대 · 업데이트 패치 · 그래픽 · 소리 · 진동 · 감도 · 스토리 ---------- */
let loadedVer = null, newVer = null;
const onServer = location.hostname.endsWith('github.io') || location.hostname === 'appassets.androidplatform.net' || location.hostname === 'localhost';
async function fetchVer() { const base = location.hostname === 'appassets.androidplatform.net' ? PUBLIC_URL : './'; const r = await fetch(base + 'version.json?t=' + Date.now(), { cache: 'no-store' }); const j = await r.json(); return String(j.v ?? j.version ?? ''); }   /* version.json 키는 v */ 
async function checkUpdate(manual) {
  if (!onServer) { if (manual) $('updst').textContent = '이 화면은 claude 링크라 자동으로 최신이에요'; return; }
  try { const v = await fetchVer(); if (!loadedVer) loadedVer = v; newVer = v !== loadedVer ? v : null; }
  catch (e) { if (manual) $('updst').textContent = '서버에 연결하지 못했어요 (인터넷 확인)'; return; }
  $('setb').classList.toggle('dot', !!newVer); $('updgo').style.display = newVer ? 'block' : 'none';
  $('updst').textContent = newVer ? `🆕 새 패치가 있어요 (${newVer})` : `✅ 최신 버전이에요 (${loadedVer})`;
}
function applyQuality() { const t = CFG.q === 'high' ? Math.min(devicePixelRatio, 2) : CFG.q === 'low' ? .85 : Math.min(devicePixelRatio, PR_MAX); pr = t; qStage = 0; shDiv = 2; renderer.setPixelRatio(pr); resize(); bloom.enabled = CFG.q !== 'low'; renderer.shadowMap.enabled = CFG.q !== 'low'; }
function syncSet() { document.querySelectorAll('#setp [data-q]').forEach((b) => b.classList.toggle('on', b.dataset.q === CFG.q)); document.querySelectorAll('#setp [data-gm]').forEach((b) => b.classList.toggle('on', b.dataset.gm === (CFG.gm || 'base')));
  $('setbgm').textContent = CFG.bgm ? '🎵 음악 켜짐' : '🎵 음악 꺼짐'; $('setvfly').textContent = CFG.vfly ? '🕊️ 보는 방향으로 날기 켜짐' : '🕊️ 보는 방향으로 날기 꺼짐'; $('setbgm').classList.toggle('on', !!CFG.bgm); $('setvfly').classList.toggle('on', !!CFG.vfly);
  $('setmute').textContent = CFG.mute ? '🔇 소리 꺼짐' : '🔊 소리 켜짐'; $('setvib').textContent = CFG.vib ? '📳 진동 켜짐' : '📴 진동 꺼짐'; $('setsens').value = CFG.sens; $('sensv').textContent = CFG.sens.toFixed(1); }
function setupSettings() {
  $('setb').onclick = (e) => { e.stopPropagation(); $('setp').style.display = 'flex'; syncSet(); checkUpdate(true); };
  $('setclose').onclick = () => ($('setp').style.display = 'none');
  $('setinv').onclick = () => { $('setp').style.display = 'none'; $('inv').click(); };
  $('setapp').onclick = async () => { const u = PUBLIC_URL + 'potmulation.apk'; try { if (navigator.share) await navigator.share({ title: '팟뮤레이션 앱', text: '팟뮤레이션 안드로이드 앱 받기', url: u }); else { await navigator.clipboard.writeText(u); say('📋 앱 링크 복사됨', '#9ff0ff'); } } catch (e) {} };
  $('updchk').onclick = () => { $('updst').textContent = '확인 중…'; checkUpdate(true); };
  $('updgo').onclick = () => { $('updst').textContent = '패치 적용 중…'; const q = new URLSearchParams(location.search); q.set('v', newVer || Date.now()); location.search = q.toString(); };
  document.querySelectorAll('#setp [data-q]').forEach((b) => (b.onclick = () => { CFG.q = b.dataset.q; saveCfg(); applyQuality(); syncSet(); }));
  document.querySelectorAll('#setp [data-gm]').forEach((b) => (b.onclick = () => say('🌅 모든 모드 통합 — 기본→밤→동굴탐험 한 흐름이에요', '#ffe08a')));
  { const rb = $('setreal'), t = () => (rb.textContent = CFG.real ? '🎬 실사풍 켜짐' : '🎨 만화풍 (가벼움)'); if (rb) { t(); rb.onclick = () => { CFG.real = CFG.real ? 0 : 1; saveCfg(); t(); say('화면을 다시 불러와요…', '#9ff0ff'); setTimeout(() => location.reload(), 500); }; } }
  $('setmute').onclick = () => { CFG.mute = !CFG.mute; saveCfg(); syncSet(); };
  $('setbgm').onclick = () => { CFG.bgm = CFG.bgm ? 0 : 1; saveCfg(); syncSet(); }; $('setvfly').onclick = () => { CFG.vfly = CFG.vfly ? 0 : 1; saveCfg(); syncSet(); };
  $('more').onclick = (e) => { e.stopPropagation(); $('tools').classList.toggle('open'); }; $('jrn').onclick = (e) => { e.stopPropagation(); QUEST.show(true); };
  { const b = $('cutb'); let id = null, x0 = 0, y0 = 0, done = 0, tm = 0, path = [], lx = 0, ly = 0; const stop = () => { id = null; cutHold = false; clearTimeout(tm); b.classList.remove('dn'); };   // 🗡️ 톡 = 연속 베기 · 꾹 누르면 계속 베면서 그 손가락으로 시선 돌리기 · 빠르게 튕기면 그 방향으로 (이어서 지그재그도 돼요)
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); id = e.pointerId; x0 = e.clientX; y0 = e.clientY; lx = x0; ly = y0; done = 0; path = [{ x: x0, y: y0 }]; b.classList.add('dn'); try { b.setPointerCapture(id); } catch (_) {} tm = setTimeout(() => { if (id !== null && !done) { done = 1; cutHold = true; quickCut(null); } }, 130); });
    b.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; path.push({ x: e.clientX, y: e.clientY }); if (path.length > 9 && airH() > 18 && trySeal(path)) { path = []; done = 1; return; } if (path.length > 90) path.shift(); if (cutHold) { const sn = (scope ? .3 : 1) * CFG.sens; P.yaw -= (e.clientX - lx) * .0065 * sn; P.pitch = clamp(P.pitch - (e.clientY - ly) * .0065 * sn, -1.3, 1.2); lx = e.clientX; ly = e.clientY; return; }   /* 👀 꾹 누른 채 그 손가락을 움직이면 시선이 돌아가요 (베기는 계속) */ lx = e.clientX; ly = e.clientY; const dx = e.clientX - x0, dy = e.clientY - y0; if (Math.hypot(dx, dy) > 24) { cutHold = false; if (quickCut(Math.atan2(-dy, dx)) !== false) { done = 1; x0 = e.clientX; y0 = e.clientY; } } });
    b.addEventListener('pointerup', (e) => { if (e.pointerId !== id) return; if (!done) quickCut(null); stop(); }); b.addEventListener('pointercancel', stop); }
  $('setvib').onclick = () => { CFG.vib = !CFG.vib; saveCfg(); syncSet(); if (CFG.vib) try { navigator.vibrate && navigator.vibrate(30); } catch (e) {} };
  $('setsens').oninput = (e) => { CFG.sens = clamp(+e.target.value || 1, .4, 2); saveCfg(); $('sensv').textContent = CFG.sens.toFixed(1); };
  $('setstory').onclick = () => { $('setp').style.display = 'none'; reset(); say('🌅 통합 스테이지 처음부터 — 1스테이지 아침이다', '#ffe08a'); };
  checkUpdate(false); setInterval(() => checkUpdate(false), 5 * 60 * 1000);   // 5분마다 새 패치 확인
}

/* ---------- 스킬 버튼 (폭발 빔 버튼은 누르고 있으면 기 모으기) ---------- */
const SK_LIST = SKILLS.filter((s) => !s.hide && s.key !== 'barrier'); let curSkill = (() => { try { return localStorage.getItem('potmul_skill') || 'fire'; } catch (e) { return 'fire'; } })(); if (!SK[curSkill] || curSkill === 'barrier') curSkill = 'fire';
$('sk').innerHTML = '<button id="cutb">🗡️<small>베기</small><i></i></button><button id="barb" data-k="barrier">🛡️<small>결계</small><i></i></button><button id="zolt" data-k="zolt">폭발<br>빔<small style="position:static;display:block;font-size:7.5px">길게=폭발</small></button><button id="skm"><span id="skme"></span><small id="skmn"></small><i></i></button><button id="dashb" data-k="dash">💨<small>대시</small></button>';
$('wheel').innerHTML = SK_LIST.map((s, i) => `<button data-k="${s.key}">${s.em}<small>${i + 1} ${s.kr}</small><i></i></button>`).join('');
function markLocks() { document.querySelectorAll('#wheel button').forEach((b) => { const s = SK[b.dataset.k]; b.classList.toggle('lock', !!(s && s.lock && LS.get(s.lock) !== '1')); }); } markLocks();
const held = {}, skc = { key: null, t: 0, circ: null, ding: 0 };
const SKC_COL = { domain: 0xff2a20, cleave: 0xdff4ff, sun: 0xffc040, thunder: 0xbfe4ff, wind: 0xe8fff4, earth: 0xd8c8a0, fire: 0xff7a2a, blackhole: 0xc9a8ff, kon: 0xff6a3a, aptdrop: 0xffe2a0, sinkhole: 0xb28cff, barrier: 0x9fe8ff, mirror: 0xcfe8ff, tsunami: 0x2fd4ff };
function skillChargeStart(k) {   // 길게 누를수록 더 세고 크게 (최대 2배)
  if (!started || skc.key) return; if (k === 'domain' && (CAVE.on || SPACE.eat || domainOn)) { cast(k); return; } if (k === 'dash') { cast(k); return; } if (k === 'cleave') { startSlashWindow(); return; }
  if (cd[k] > 0) { cast(k); return; } skc.key = k; skc.t = 0; skc.fast = 1; skc.ding = 0; skc.hint = 0; castPose(k);
  if (k === 'wind') gravStart();
}
function skillChargeEnd() {
  if (!skc.key) return; const k = skc.key, pw = k === 'blackhole' || k === 'domain' ? 1 + Math.min(2, skc.t / 1.5) : 1 + Math.min(1, skc.t / 1.2), held2 = skc.t; skc.key = null; domainChargeOff();   /* 블랙홀은 3초까지 모을수록 최대 3배로 커져요 */ if (skc.circ) { killMesh(skc.circ); skc.circ = null; }
  document.querySelectorAll('#sk button').forEach((b) => b.classList.remove('red'));
  if (k === 'wind') { gravThrow(pw); cd.wind = SK.wind.cd; }   // 놓으면 모은 걸 조준점으로 던져요
  else if (k === 'cleave' && slashDraw.pts.length > 3) { cleaveDrawn(slashDraw.pts, pw); slashDraw.pts = []; slashDraw.id = null; cd.cleave = SK.cleave.cd; }
  else if (k === 'fire' && held2 >= 2) { castPw = 1.5; cd.sun = 0; cast('sun', 'full'); cd.fire = SK.fire.cd; }   // 불꽃 풀차지 = 빨간 마법진에서 태양이 내려와요
  else { castPw = pw; cast(k, pw > 1.6 ? 'full' : ''); } castPw = 1; document.querySelectorAll('#sk button').forEach((b) => b.style.removeProperty('--ch'));
}
function updateSkillCharge(raw) {
  if (!skc.key) return; skc.t += raw * (skc.fast || 1); castGlowT = .45; const k = Math.min(1, skc.t / (skc.key === 'domain' ? 3 : 1.2)), dir = aimDir(), hand = _t1.copy(P.pos).add(_v.set(0, 1.5, 0)).addScaledVector(dir, 1.8);
  if (!skc.circ && skc.t > .2) skc.circ = makeCircle(hand, dir, 1, SKC_COL[skc.key] || 0xffffff);
  if (skc.circ) { skc.circ.position.copy(hand); skc.circ.lookAt(_v.copy(hand).add(dir)); skc.circ.rotateZ(skc.t * 5); skc.circ.scale.setScalar(skc.key === 'blackhole' ? 1 + Math.min(1, skc.t / 3) * 6 : 1 + k * 3); skc.circ.material.opacity = .4 + .6 * k; }
  if (Math.random() < .6) { const a = rnd(0, 6.283); _t2.set(hand.x + Math.cos(a) * 4, hand.y + rnd(-2, 2), hand.z + Math.sin(a) * 4); spark(_t2, _v2.copy(hand).sub(_t2).multiplyScalar(2.5), SKC_COL[skc.key] || 0xffffff, .4, 0); }
  const btn = skc.key === curSkill ? $('skm') : document.querySelector(`#sk button[data-k="${skc.key}"]`); if (btn) btn.style.setProperty('--ch', k.toFixed(2));
  if (skc.key === 'fire' ? skc.t >= 2 && skc.ding < 2 : k >= 1 && !skc.ding) { skc.ding = 2; sfx.beam(); if (skc.key === 'fire') { say('🔴 태양 준비 — 손을 떼면 태양이 내려와요', '#ff8a6a'); if (btn) btn.classList.add('red'); } else say(`${SK[skc.key].em} 풀차지`, '#ffe9a8'); }   /* 불꽃은 2초를 넘겨야 빨개져요 */
  if (skc.key === 'fire' && skc.circ) skc.circ.material.color.setHex(skc.t >= 2 ? 0xff2010 : 0xff7a2a);
  if (skc.key === 'wind') gravUpdate(raw, 20 + 18 * k); if (skc.key === 'domain') domainCharge(raw);
  if (skc.key === 'cleave' && skc.t > .4 && !slashDraw.pts.length && !skc.hint) { skc.hint = 1; say('✍️ 다른 손가락으로 화면에 선을 그으면 그 모양대로 베어요', '#dff4ff'); }
}
function setSkill(k) { curSkill = k; $('skme').textContent = SK[k].em; $('skmn').textContent = SK[k].kr; try { localStorage.setItem('potmul_skill', k); } catch (e) {} }
setSkill(curSkill);
{ /* 🎯 스킬 작동칸은 작동만 해요(탭=시전, 꾹=차징, 밀면 조준). 다른 스킬 보기는 🎯 스킬 버튼을 눌렀을 때만 열려요 (v52) */
  const m = $('skm'), W = $('wheel'); let down = false, lx = 0, ly = 0, startK = null;
  const layout = () => { const r = m.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, its = [...W.children], n1 = 5;
    its.forEach((it, i) => { const ring = i < n1 ? 0 : 1, idx = ring ? i - n1 : i, cnt = ring ? its.length - n1 : n1, R = ring ? 182 : 116, a = Math.PI * (.5 + .5 * (cnt > 1 ? idx / (cnt - 1) : .5));   /* 버튼 위·왼쪽으로 부채꼴 두 줄 */
      it.style.left = (cx + Math.cos(a) * R - 23) + 'px'; it.style.top = (cy - Math.sin(a) * R - 23) + 'px'; it.classList.toggle('cur', it.dataset.k === curSkill); }); };
  let keepT = 0; const closeWheel = () => { clearTimeout(keepT); W.classList.remove('on', 'keep'); [...W.children].forEach((c) => c.classList.remove('hov')); };
  m.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); sfx.init(); if (!started) return; closeWheel(); down = true; lx = e.clientX; ly = e.clientY; try { m.setPointerCapture(e.pointerId); } catch (_) {}
    startK = curSkill; if (SK[startK] && startK !== 'domain' && cd[startK] <= 0) skillChargeStart(startK); });   /* 작동칸: 누르는 순간 차징 시작 (휠은 안 열려요) */
  m.addEventListener('pointermove', (e) => { if (!down) return;
    const sn = (scope ? .3 : 1) * CFG.sens; P.yaw -= (e.clientX - lx) * .007 * sn; P.pitch = clamp(P.pitch - (e.clientY - ly) * .007 * sn, -1.3, 1.2); lx = e.clientX; ly = e.clientY; });   // 누른 채 밀어서 조준
  const up = (e) => { if (!down) return; e.preventDefault(); down = false;
    if (skc.key) skillChargeEnd(); else if (!(startK === 'cleave' && slashWin)) skillChargeStart(startK); };   // 탭 = 바로 시전 (베기·영역해제도)
  m.addEventListener('pointerup', up); m.addEventListener('pointercancel', up); addEventListener('resize', () => W.classList.contains('on') && layout());
  $('skp').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); sfx.init(); if (!started) return;   /* 🎯 탭하면 스킬 휠이 4초 떠 있고, 고르기만 해요 (시전 안 함) */
    if (W.classList.contains('on')) { closeWheel(); W.classList.remove('keep'); return; } layout(); W.classList.add('on', 'keep'); clearTimeout(keepT); keepT = setTimeout(() => W.classList.remove('on', 'keep'), 4000); try { navigator.vibrate && CFG.vib && navigator.vibrate(10); } catch (_) {} });
}
$('hideb').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); toggleHide(); }); addEventListener('keydown', (e) => { if (e.code === 'KeyE' && !e.repeat) toggleHide(); });
$('climb').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); climbGo(); });
$('stealth').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); castStealth(); });
$('minimap').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); STAGE.mapBig = 0; });   // 🗺 미니맵은 클릭해도 커지지 않아요 (게임 화면 안 가리기)
{ const b = $('hush'), on = (v) => (e) => { e.preventDefault(); e.stopPropagation(); CAVE.hush = v && CAVE.on; b.classList.toggle('on', !!CAVE.hush); if (v && CAVE.on) say('🤫 숨죽이기 — 느려지지만 발소리·발견 범위가 줄어요', '#cfe8ff'); };
  b.addEventListener('pointerdown', on(true)); b.addEventListener('pointerup', on(false)); b.addEventListener('pointercancel', on(false)); b.addEventListener('pointerleave', on(false)); }   // 🤫 꾹 누르는 동안만 숨죽여요
{ const b = $('lamp'); let lx=0, ly=0, down=false;   /* 🏮 누른 채 밀면 등불 켜진 상태로 시선전환 */
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); down=true; lx=e.clientX; ly=e.clientY; SW.lamp.on=true; try{b.setPointerCapture(e.pointerId);}catch(_){} });
  b.addEventListener('pointermove', (e) => { if(!down) return; const sn=(scope?.3:1)*CFG.sens; P.yaw-=(e.clientX-lx)*.007*sn; P.pitch=clamp(P.pitch-(e.clientY-ly)*.007*sn,-1.3,1.2); lx=e.clientX; ly=e.clientY; });
  const off=(e)=>{ down=false; SW.lamp.on=false; }; b.addEventListener('pointerup',off); b.addEventListener('pointercancel',off); }
document.querySelectorAll('#wheel button').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); const k = b.dataset.k; if (!k || k === curSkill) return;
  skillChargeCancel(); setSkill(k); say(`${SK[k].em} ${SK[k].kr} 선택`, '#dff4ff'); $('wheel').classList.remove('on', 'keep'); }));   /* 스킬 버튼을 누른 채 다른 손가락으로 골라도 돼요 */
function skillChargeCancel() { if (!skc.key) return; if (skc.key === 'wind' && gravHold) gravThrow(1); skc.key = null; domainChargeOff(); if (skc.circ) { killMesh(skc.circ); skc.circ = null; } m_resetCharge(); }
function m_resetCharge() { document.querySelectorAll('#sk button, #wheel button').forEach((b) => { b.classList.remove('red'); b.style.removeProperty('--ch'); }); }
{ const b = $('skyh'), on = (v) => (e) => { e.preventDefault(); e.stopPropagation(); held.sky = v; b.classList.toggle('on', v); if (v && (hero.userData.alt ?? 0) > 2.4) say('☁️ 하늘 고정', '#bfe8ff'); };   /* ☁️ 누르고 있으면 그 높이에 떠 있어요 */
  b.addEventListener('pointerdown', on(true)); b.addEventListener('pointerup', on(false)); b.addEventListener('pointercancel', on(false)); b.addEventListener('pointerleave', on(false)); }
{ /* ⬆⬇ 위/아래 버튼 하나: 위쪽을 누르면 올라가고 아래쪽을 누르면 내려가요 (누른 채 위아래로 밀어도 돼요) */
  const u = $('ud'); let on = false; const set = (e) => { const r = u.getBoundingClientRect(), upH = e.clientY < r.top + r.height / 2; held.up = upH; held.down = !upH; u.classList.toggle('goup', upH); u.classList.toggle('godn', !upH); };
  let lastT = 0, lastUp = null;
  u.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); sfx.init(); on = true; try { u.setPointerCapture(e.pointerId); } catch (_) {} set(e);
    const now = performance.now(), isUp = held.up; if (now - lastT < 320 && lastUp === isUp) { castWarp(isUp ? 1 : -1); lastT = 0; } else { lastT = now; lastUp = isUp; } });   /* 두 번 톡톡 = ✨ 광속 상승·하강 */
  u.addEventListener('pointermove', (e) => { if (on) set(e); });
  const off = (e) => { on = false; held.up = held.down = false; u.classList.remove('goup', 'godn'); }; u.addEventListener('pointerup', off); u.addEventListener('pointercancel', off);
}
document.querySelectorAll('#sk button[data-k]').forEach((b) => {
  const k = b.dataset.k; let lx = 0, ly = 0;
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); sfx.init(); held[k] = true; lx = e.clientX; ly = e.clientY; try { b.setPointerCapture(e.pointerId); } catch (_) {}
    if (k === 'zolt') chargeStart(); else if (SK[k]) skillChargeStart(k); else if (k !== 'up' && k !== 'down') cast(k); });
  b.addEventListener('pointermove', (e) => { if (!held[k] || (k !== 'zolt' && !SK[k])) return;   // 누른 채 밀어서 조준
    const sn = (scope ? .3 : 1) * CFG.sens; P.yaw -= (e.clientX - lx) * .007 * sn; P.pitch = clamp(P.pitch - (e.clientY - ly) * .007 * sn, -1.3, 1.2); lx = e.clientX; ly = e.clientY; });
  const up = (e) => { e.preventDefault(); if (!held[k]) return; held[k] = false; if (k === 'zolt') chargeEnd(); else if (SK[k]) skillChargeEnd(); };
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
});
$('rst').onclick = () => reset();
function toggleFP() { fp = !fp; $('fpb').classList.toggle('on', fp); document.body.classList.toggle('fp', fp); say(fp ? '👁 1인칭' : '🎥 3인칭', '#fff'); }
$('fpb').onclick = toggleFP; $('bsb').onclick = () => { sfx.init(); if (boss) say('👹 이미 마왕이 있어요', '#faa'); else summonBoss(); };
{ const sc = $('scb');   // 한 번 누르면 켜지고, 다시 누르면 꺼져요 (켠 채로 스킬 사용)
  sc.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); scope = !scope; sc.classList.toggle('on', scope); say(scope ? '🔭 스나이퍼 모드 — 다시 누르면 해제' : '🔭 해제', '#fff'); }); }

/* ---------- 🎙 음성 시전 — 번호("3번")나 이름("여우소환") 둘 다. 이름 판정은 팟게임 voice.js 그대로 ---------- */
const ALLOWED = [...SKILLS.map((s) => s.key), 'dash'];   // 태양(sun)은 버튼 없이 이름으로도 나가요
const ZOLT_WORDS = ['폭발 빔', '폭발빔', '폭발', '일반공격', '빔'];
const NUMW = { 0: 'zolt', 영: 'zolt', 공: 'zolt', 1: 'fire', 일: 'fire', 하나: 'fire', 2: 'blackhole', 이: 'blackhole', 둘: 'blackhole', 3: 'kon', 삼: 'kon', 셋: 'kon', 상: 'kon',
  4: 'aptdrop', 사: 'aptdrop', 넷: 'aptdrop', 5: 'sinkhole', 오: 'sinkhole', 다섯: 'sinkhole', 6: 'domain', 육: 'domain', 륙: 'domain', 여섯: 'domain', 7: 'barrier', 칠: 'barrier', 일곱: 'barrier', 8: 'cleave', 팔: 'cleave', 여덟: 'cleave', 9: 'thunder', 구: 'thunder', 아홉: 'thunder', 10: 'wind', 십: 'wind', 열: 'wind', 11: 'earth', 십일: 'earth', 열하나: 'earth' };
const MY_ALIAS = { cleave: ['베기', '베어', '참격', '검기'], sun: ['태양', '썬', '해를'], thunder: ['번개', '천둥', '라이트닝', '벼락'], wind: ['중력', '그래비티', '바람', '돌풍', '뭉쳐'], earth: ['대지', '융기', '바위', '땅솟아'] };
const REMAP = { bigslash: 'cleave', meteor: 'sun', whirl: 'wind', terra: 'earth' };
const NUM_RE = /(열하나|열둘|십일|십이|다섯|여섯|일곱|여덟|아홉|하나|1[0-2]|[0-9]|영|공|일|이|둘|삼|셋|상|사|넷|오|육|륙|칠|팔|구|십|열)(번|뻔|본|펀|빈)/g;
const CHARGE_RE = /(풀차지|차지|기모아|기모으|기를모아|대폭발|풀파워|모아서)/;
let lastVoice = { key: '', at: 0 };
function voiceText(text, final) {
  const _hd = $('heard'); _hd.textContent = text ? `“${text}”` : ''; clearTimeout(_hd._t); _hd._t = setTimeout(() => (_hd.textContent = ''), 1600);
  const now = performance.now(), t = text.replace(/\s+/g, '');
  const fire = (k) => { if (k === lastVoice.key && now - lastVoice.at < 1500) return; lastVoice = { key: k, at: now }; cast(k, 'voice'); };
  if (CHARGE_RE.test(t)) { fire('zoltc'); return; }
  const nums = [...t.matchAll(NUM_RE)].map((m) => NUMW[m[1]]).filter(Boolean);
  if (nums.length) { if (nums.length > 1 && final) nums.slice(0, 3).forEach((k, i) => setTimeout(() => fire(k), i * 380)); else fire(nums[0]); return; }
  if (ZOLT_WORDS.some((w) => t.includes(w))) { fire('zolt'); return; }
  for (const [k, ws] of Object.entries(MY_ALIAS)) if (ws.some((w) => t.includes(w))) { fire(k); return; }
  const seq = final ? parseVoiceSequence(text, [...ALLOWED, 'bigslash', 'meteor', 'whirl', 'terra']) : [];
  if (seq.length > 1) { seq.forEach((k, i) => setTimeout(() => fire(REMAP[k] || k), i * 380)); return; }
  const k = matchVoiceSkill(text, [...ALLOWED, 'bigslash', 'meteor', 'whirl', 'terra']); if (k) fire(REMAP[k] || k);   // 부분 인식에서도 바로 발동 → 지연 최소
}
let dict = null, webRec = null, listening = false;
window.__nativeVoice = (text, fin) => voiceText(String(text || '').slice(0, 200), !!fin); window.__nativeVoiceState = (on) => $('mic').classList.toggle('on', !!on);
(async () => { try { dict = await window.claude?.use?.('dictation'); } catch (e) { dict = null; }
  if (dict) { dict.onPartial(({ text }) => voiceText(text, false)); dict.onFinal(({ text }) => voiceText(text, true));
    dict.onState(({ state }) => { listening = state === 'listening'; $('mic').classList.toggle('on', listening); }); } })();
$('mic').addEventListener('click', () => {
  sfx.init();
  if (dict) { if (listening) dict.stop().catch(() => {}); else dict.start().catch((e) => say(e && e.message === 'not_granted' ? '마이크 거절됨' : '음성 시작 실패', '#faa')); return; }
  if (window.PotsNative) { window.PotsNative.toggleVoice(); return; }   // 팟츠 게임 앱: 안드로이드 음성 인식 사용
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { say('이 브라우저는 음성 미지원', '#faa'); return; }
  if (webRec) { webRec.stop(); webRec = null; $('mic').classList.remove('on'); return; }
  webRec = new SR(); webRec.lang = 'ko-KR'; webRec.continuous = true; webRec.interimResults = true;
  webRec.onresult = (ev) => { const r = ev.results[ev.results.length - 1]; voiceText(r[0].transcript, r.isFinal); };
  webRec.onend = () => { if (webRec) try { webRec.start(); } catch (e) {} };
  webRec.onerror = (e) => { if (e.error === 'not-allowed') { say('마이크 거절됨', '#faa'); webRec = null; $('mic').classList.remove('on'); } };
  try { webRec.start(); $('mic').classList.add('on'); } catch (e) {}
});

/* ---------- ✋ 손 그리기 (수인 시뮬레이션) ---------- */
let handMode = false; const draw = { pts: [], id: null, two: false, t0: 0, sx: 0, sy: 0 };
$('hand').addEventListener('click', () => { sfx.init(); handCam.on ? handCamStop() : handCamStart(); });
/* 📷 손 동작 모드 — 카메라로 손 모양을 읽어 마법을 써요 (MediaPipe 손 인식, Apache-2.0, 휴대폰 안에서만 처리하고 영상은 어디에도 보내지 않아요)
   ☝️ 검지 = 폭발 빔 · ✌️ 브이 = 날기 · 🤟 손가락 셋 = 베기(검지 끝으로 허공에 그린 모양대로) · 🖐 손가락 넷 = 블랙홀
   ✋ 다섯 = 결계 · 🤙 새끼손가락 = 시선 이동 · ✊ 주먹 = 차징, 펴면 발동 */
const handCam = { candT: 0, pinN: 0, relN: 0, sel: 'zolt', cut: null, sm: null, on: false, lm: null, video: null, cv: null, label: '', cand: '', candN: 0, stable: '', last: 0, pk: null, pts: null, sup: 0, busy: false };
const GEST_KR = { five: '✋ 준비', fist: '✊ 차징', one: '☝️ 폭발 빔 선택', two: '✌️ 날기', twodown: '🔻 내려가기', three: '🔥 불꽃 선택', four: '🖐 블랙홀 선택', ily: '🤟 결계', pinky: '🤙 시선', pinch: '👌 긋기', thumb_u: '👍 앞으로 대시', thumb_d: '👎 뒤로 대시', thumb_l: '👈 왼쪽 대시', thumb_r: '👉 오른쪽 대시', '': '' };
const SEL_KR = { zolt: '폭발 빔', blackhole: '블랙홀', fire: '불꽃' };
async function handCamStart() {
  if (handCam.busy) return; handCam.busy = true; say('📷 손 인식을 준비하는 중…', '#dff4ff');
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('nocam');
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 30 } }, audio: false });
    const base = new URL('lib/mediapipe/', location.href).href;
    if (!handCam.worker && !handCam.lm && !handCam.noWorker) handCam.worker = await new Promise((ok) => {   /* 손 인식을 따로 돌려서 게임 화면이 끊기지 않게 */
      let w; try { w = new Worker(new URL('hand_worker.js', location.href).href); } catch (e) { ok(null); return; }
      const to = setTimeout(() => { try { w.terminate(); } catch (e) {} ok(null); }, 30000);
      w.onmessage = (ev) => { const m = ev.data; if (m.type === 'ready') { clearTimeout(to); handCam.dlg = m.dlg; w.onmessage = handWorkerMsg; ok(w); } else if (m.type === 'error') { clearTimeout(to); try { w.terminate(); } catch (e) {} ok(null); } };
      w.onerror = () => { clearTimeout(to); ok(null); }; w.postMessage({ type: 'init', base, dlg: LS.get('potmul_hbest') || 'GPU' }); });   /* 따로 도는 작업자 안에서 GPU로 빠르게 — 느리거나 손을 못 찾으면 CPU로 자동 전환 */
    if (!handCam.worker) handCam.noWorker = true;
    if (!handCam.worker && !handCam.lm) { const V = await import(base + 'vision_bundle.mjs'), fs = await V.FilesetResolver.forVisionTasks(base + 'wasm');
      const mk = (d) => V.HandLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: base + 'hand_landmarker.task', delegate: d }, runningMode: 'VIDEO', numHands: PRAY.n, minHandDetectionConfidence: .45, minHandPresenceConfidence: .45, minTrackingConfidence: .4 });
      handCam.mk = mk; handCam.dlg = LS.get('potmul_hdlg') || 'GPU';
      try { handCam.lm = await mk(handCam.dlg); } catch (e) { handCam.dlg = 'CPU'; handCam.lm = await mk('CPU'); } }
    handCam.frames = 0; handCam.hits = 0; handCam.t0 = performance.now(); handCam.fps = 0; handCam.fc = 0; handCam.ft = performance.now();
    let v = $('hvid'); v.srcObject = stream; await v.play(); handCam.video = v; handCam.cv = $('hcv'); handCam.on = true; $('hcam').style.display = 'block'; $('hand').classList.add('on');
    say('✋ 손 모드: ☝️폭발 빔·🖐블랙홀 고르고 ✊차징(뒤로 빼면 멀리)→펴서 발동 · 손가락 셋 베기 · 🤟결계 · 👍대시 · ✌️날기 · 👐두 손바닥→🙏모아서 떼면 영역해제', '#bfffd8'); handNext();
  } catch (e) { say(e && (e.name === 'NotAllowedError' || e.message === 'nocam') ? '📷 카메라를 쓸 수 없어요 — 앱 v1.2 이상이나 웹 주소에서 카메라를 허용해 주세요' : '📷 손 인식을 불러오지 못했어요', '#ffb0a0'); handCamStop(); }
  handCam.busy = false;
}
function handCamStop() { if (PRAY.st === 'pray' && skc.key === 'domain') skillChargeCancel(); PRAY.st = ''; handCount(1); handCam.on = false; handCam.reachL = 0; handCam.reachT = 0; handCam.aimN = null; handCam.pending = false; const v = $('hvid'); if (v && v.srcObject) { v.srcObject.getTracks().forEach((t) => t.stop()); v.srcObject = null; } $('hcam').style.display = 'none'; $('hand').classList.remove('on'); handGesture('', null); held.up = false; }
const fState = [false, false, false, false, false];
function classifyHand(L, W) {
  const P3 = W || L, d = (a, b) => Math.hypot(P3[a].x - P3[b].x, P3[a].y - P3[b].y, P3[a].z - P3[b].z);
  const ang = (a, b, c) => { const ux = P3[b].x - P3[a].x, uy = P3[b].y - P3[a].y, uz = P3[b].z - P3[a].z, vx = P3[c].x - P3[b].x, vy = P3[c].y - P3[b].y, vz = P3[c].z - P3[b].z;
    return Math.acos(clamp((ux * vx + uy * vy + uz * vz) / (Math.hypot(ux, uy, uz) * Math.hypot(vx, vy, vz) + 1e-9), -1, 1)) * 57.3; };
  const bend = (m) => ang(0, m, m + 1) * .3 + ang(m, m + 1, m + 2) + ang(m + 1, m + 2, m + 3);   /* 손가락 마디 셋이 얼마나 꺾였는지 (도) */
  const fing = [5, 9, 13, 17].map((m, i) => { const b = bend(m); if (b < 70) fState[i] = true; else if (b > 105) fState[i] = false; return fState[i]; });   /* 확실히 펴짐/굽힘일 때만 바꾸고 애매하면 그대로 (떨림 방지) */
  const palm = d(5, 17), tb = ang(1, 2, 3) + ang(2, 3, 4), tr = d(4, 9) / palm;
  if (tr > 1.05 && tb < 60) fState[4] = true; else if (tr < .8 || tb > 90) fState[4] = false;
  const [I, M, R, K] = fing, T = fState[4];
  const c = '' + +I + +M + +R + +K;
  if (c === '1100') return L[8].y > L[5].y && L[12].y > L[9].y ? 'twodown' : 'two';   /* 브이를 아래로 뒤집으면 내려가기 */
  if (c === '0000' && tb < 40 && d(2, 4) / palm > .55 && d(4, 5) / palm > .65) {   /* 엄지가 곧고 길게 뻗어 검지 뿌리에서 떨어져 있을 때 */ const vx = -(L[4].x - L[2].x), vy = L[4].y - L[2].y; if (Math.hypot(vx, vy) > Math.hypot(L[5].x - L[17].x, L[5].y - L[17].y) * .55)   /* 👍 엄지만 곧게 쭉 — 가리키는 방향으로 대시 */
    return Math.abs(vx) > Math.abs(vy) * 1.2 ? (vx > 0 ? 'thumb_r' : 'thumb_l') : Math.abs(vy) > Math.abs(vx) * 1.2 ? (vy < 0 ? 'thumb_u' : 'thumb_d') : ''; }
  if (K && !I && !M) return 'pinky';   /* 🤙 새끼손가락 (약지가 살짝 따라 올라와도 인정) */
  return c === '0000' ? 'fist' : c === '1000' ? 'one' : c === '1110' ? 'three' : c === '1111' ? (T ? 'five' : 'four') : c === '1001' ? (T ? 'ily' : '') : c === '0001' ? 'pinky' : '';
}
function handNext() { const v = handCam.video; if (!handCam.on) return; if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(() => handLoop(performance.now())); else requestAnimationFrame(handLoop); }   /* 카메라에 새 장면이 들어올 때마다 바로 읽어요 */
async function handSwapDelegate() {   // GPU로 손을 하나도 못 찾으면 CPU로 바꿔요 (일부 안드로이드는 GPU 인식이 비어서 나와요)
  if (handCam.swapping || handCam.dlg === 'CPU') return; handCam.swapping = true;
  try { const n = await handCam.mk('CPU'); try { handCam.lm.close(); } catch (e) {} handCam.lm = n; handCam.dlg = 'CPU'; LS.set('potmul_hdlg', 'CPU'); handCam.t0 = performance.now(); handCam.frames = handCam.hits = 0; say('📷 손 인식을 CPU 방식으로 바꿨어요', '#bfe'); } catch (e) {}
  handCam.swapping = false; }
function handWorkerMsg(ev) { const m = ev.data;
  if (m.type === 'res') { handCam.pending = false; handCam.ms = handCam.ms ? handCam.ms + (m.ms - handCam.ms) * .15 : m.ms; handCam.msN = (handCam.msN || 0) + 1; handBench(); if (handCam.on) handFrame(m.A || (m.L ? [m.L] : []), m.B || (m.W ? [m.W] : []), m.ts); }
  else if (m.type === 'swapped') { if (handCam.bench && handCam.wantDlg && m.dlg !== handCam.wantDlg) handCam.bench[handCam.wantDlg === 'GPU' ? 'gpu' : 'cpu'] = 1e9;   /* 바꾸기 실패 = 그 방식은 못 씀 */
    handCam.dlg = m.dlg; handCam.swapping = false; handCam.t0 = performance.now(); handCam.frames = handCam.hits = 0; handCam.ms = 0; handCam.msN = 0; } }
function handBench() {   // ⚡ 처음 한 번: GPU와 CPU를 각각 재 보고 더 빠른 쪽으로 (비슷하면 게임 화면과 안 다투는 CPU)
  if (handCam.swapping || LS.get('potmul_hbest') || handCam.msN < 25) return; const B = handCam.bench || (handCam.bench = {});
  if (handCam.dlg === 'GPU' && B.gpu == null) { B.gpu = handCam.ms; if (B.cpu == null) { handCam.swapping = true; handCam.wantDlg = 'CPU'; handCam.worker.postMessage({ type: 'swap', to: 'CPU' }); } }
  else if (handCam.dlg === 'CPU' && B.cpu == null) { B.cpu = handCam.ms; if (B.gpu == null) { handCam.swapping = true; handCam.wantDlg = 'GPU'; handCam.worker.postMessage({ type: 'swap', to: 'GPU' }); } }
  if (B.gpu != null && B.cpu != null) { const best = B.gpu < B.cpu * .7 ? 'GPU' : 'CPU'; LS.set('potmul_hbest', best); if (best !== handCam.dlg) { handCam.swapping = true; handCam.wantDlg = best; handCam.worker.postMessage({ type: 'swap', to: best }); } say(`⚡ 손 인식 최적화: ${best} (${Math.round(Math.min(B.gpu, B.cpu))}ms)`, '#bfe'); } }
function handLoop(ts) {
  if (!handCam.on) return; handNext();
  if (handCam.video.readyState < 2 || handCam.swapping || ts - handCam.last < 16) return;
  if (handCam.worker) { if (handCam.pending && ts - handCam.last < 500) return; handCam.pending = true; handCam.last = ts;   /* 앞 장면 결과가 오면 다음 장면을 보내요 (밀리지 않게) */
    createImageBitmap(handCam.video, { resizeWidth: 320, resizeHeight: 240, resizeQuality: 'low' }).then((bmp) => { if (!handCam.on || !handCam.worker) { bmp.close(); handCam.pending = false; return; } handCam.worker.postMessage({ type: 'frame', bmp, ts }, [bmp]); }).catch(() => { handCam.pending = false; });
    return; }
  handCam.last = ts;
  let r; try { r = handCam.lm.detectForVideo(handCam.video, ts); } catch (e) { return; }
  handFrame(r.landmarks || [], r.worldLandmarks || [], ts);
}
/* 🙏 두 손 영역해제: 두 손바닥 보이기 = 💀 선택 → 기도하듯 모으기 = 1초 만에 끝까지 차징 → 손바닥 떼기 = 최대로 발동
   손을 모으면 두 손이 겹쳐 하나로 보이거나 아예 안 보이는 게 보통이라, '가까워지다가 사라짐'도 모은 것으로 봐요 */
const PRAY = { n: 1, st: '', t: 0, palm: 0, open: 0, seen2: 0, far: 0, last: 9, gone: 0, sep: 0, off: 0, at: null, away: 0 };
function handCount(n) { if (PRAY.n === n) return; PRAY.n = n; if (handCam.worker) handCam.worker.postMessage({ type: 'hands', n }); else if (handCam.lm) handCam.lm.setOptions({ numHands: n }).catch(() => {}); }
const HX = 4 / 3, hLen = (L) => Math.hypot((L[0].x - L[9].x) * HX, L[0].y - L[9].y) || .01, hMid = (L) => ({ x: (L[0].x + L[9].x) / 2 * HX, y: (L[0].y + L[9].y) / 2 });
function palmOpen(L, W) { const P3 = W || L, a = (i, j, k) => { const u = [P3[j].x - P3[i].x, P3[j].y - P3[i].y, P3[j].z - P3[i].z], v = [P3[k].x - P3[j].x, P3[k].y - P3[j].y, P3[k].z - P3[j].z]; return Math.acos(clamp((u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v) + 1e-9), -1, 1)) * 57.3; }; let n = 0; for (const m of [5, 9, 13, 17]) if (a(m, m + 1, m + 2) + a(m + 1, m + 2, m + 3) < 80) n++; return n >= 3; }
function prayEnd(msg, col) { PRAY.st = ''; PRAY.palm = PRAY.gone = PRAY.sep = 0; PRAY.off = performance.now() + 700; handCam.stable = ''; handCam.candN = 0; if (msg) say(msg, col || '#cfd8e8'); }
function handFrame(A, B, ts) {
  const now = performance.now(), two = A.length > 1; if (two) PRAY.seen2 = ts; let i0 = 0; if (two && handCam.lp) { const d = A.map((L) => Math.hypot(L[9].x - handCam.lp.x, L[9].y - handCam.lp.y)); i0 = d[1] < d[0] ? 1 : 0; } const L = A[i0] || null, W = B[i0] || null; if (L) handCam.lp = { x: L[9].x, y: L[9].y };
  if (PRAY.n === 1) { if (L && !handCam.cut && !skc.key && !charge.on && palmOpen(L, W) && (handCam.stable === 'five' || handCam.stable === 'four')) { PRAY.open = PRAY.open || ts; if (ts - PRAY.open > (handCam.stable === 'five' ? 60 : 600)) { PRAY.seen2 = ts; handCount(2); } } else PRAY.open = 0; }
  else if (!PRAY.st && ts - PRAY.seen2 > 700 && !['five', 'four', ''].includes(handCam.stable)) { PRAY.open = 0; handCount(1); }   /* 한 손 동작으로 돌아오면 바로 빠른 한 손 인식으로 */
  else if (!PRAY.st && ts - PRAY.seen2 > 2500) { PRAY.open = 0; if (handCam.stable !== 'five' || ts - PRAY.seen2 > 6000) handCount(1); }
  if (prayTick(A, B, ts, now)) { handCam.frames++; if (L) { handCam.hits++; handCam.seen = ts; } handCam.fc++; if (ts - handCam.ft > 1000) { handCam.fps = handCam.fc; handCam.fc = 0; handCam.ft = ts; } drawHand(A[0] || null, A[1]); return; }
  handProcess(L, W, ts); }
function prayTick(A, B, ts, now) {
  const S = PRAY; if (!started || P.down > 0) { if (S.st) { if (skc.key === 'domain') skillChargeCancel(); prayEnd(); } return false; } if (handCam.cut) return false; let dist = 9, pair = false;
  if (A.length > 1) { const a = hMid(A[0]), b = hMid(A[1]), sz = (hLen(A[0]) + hLen(A[1])) / 2; dist = Math.hypot(a.x - b.x, a.y - b.y) / sz; const l = a.x < b.x ? 0 : 1, Lf = A[l], Rt2 = A[1 - l]; pair = dist > 1.1 && palmOpen(A[0], B[0]) && palmOpen(A[1], B[1]) && Lf[5].x > Lf[17].x - .01 && Rt2[5].x < Rt2[17].x + .01 && hLen(Lf) / hLen(Rt2) > .5 && hLen(Lf) / hLen(Rt2) < 2; }   /* 엄지 쪽이 서로 마주 보면 손바닥, 바깥이면 손등 */
  if (!S.st) { if (now < S.off) return A.length > 1; S.palm = pair ? S.palm + 1 : Math.max(0, S.palm - 1); if (S.palm < 3) return S.palm > 0; S.palm = 0;
    if (skc.key || charge.on || slashWin) return false; if (CAVE.on || SPACE.eat || domainOn || (FIN.on && FIN.phase === 'fight')) { if (now - (S.no || 0) > 3000) { S.no = now; say(CAVE.on ? '🕳 좁은 동굴 안에선 영역해제를 못 써요' : '💀 결계가 이미 펼쳐져 있어요', '#cfb8ff'); } return false; } if (cd.domain > 0) { if (now - (S.no || 0) > 2500) { S.no = now; say(`💀 영역해제 ${Math.ceil(cd.domain)}초 뒤에 쓸 수 있어요`, '#ccc'); } return false; }
    held.up = held.down = false; handCam.stable = ''; handCam.anchor = null; S.st = 'palm'; S.t = ts; S.far = dist; S.last = dist; S.gone = 0; if (curSkill !== 'domain') setSkill('domain'); castGlowT = .45; sfx.hum(); buzz(20); say('💀 영역해제 — 🙏 두 손을 기도하듯 모아요', '#ff8a7a'); return true; }
  S.d = dist; if (S.st === 'palm') { castGlowT = Math.max(castGlowT, .25); let on = false;
    if (A.length > 1) { S.gone = 0; S.t = ts; S.far = Math.max(S.far, dist); S.last = dist; S.sep = dist < .85 || (dist < 1.05 && dist < S.far * .5) ? S.sep + 1 : 0; on = S.sep >= 2; const a = hMid(A[0]), b = hMid(A[1]); S.at = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; if (!pair && dist > 1.1 && !palmOpen(A[0], B[0]) && !palmOpen(A[1], B[1])) { if (++S.away > 6) { S.away = 0; prayEnd(); return false; } } else S.away = 0; }
    else { S.gone = S.gone || ts; const m = A.length ? hMid(A[0]) : null, mid = m && S.at && Math.hypot(m.x - S.at.x, m.y - S.at.y) < hLen(A[0]) * .6; if (ts - S.gone > 110 && ((mid && S.far > 1.4) || (S.last < 1.75 && S.last < S.far * .78))) on = true; else if (ts - S.gone > 1600) { prayEnd(); return false; } }   /* 남은 한 손이 두 손의 가운데로 와 있어도 모은 거예요 (한 손만 내리면 남은 손은 제자리) */   /* 가까워지다가 하나로 겹쳐 보이면 모은 거예요 */
    if (!on) return true; S.st = 'pray'; S.t = ts; S.sep = S.gone = S.away = 0; skillChargeStart('domain'); if (skc.key !== 'domain') { prayEnd(); return false; } skc.fast = 3.2; buzz([20, 40, 30]); say('🙏 결계를 모으는 중 — 손을 떼면 펼쳐져요', '#ff8a7a'); return true; }
  /* 모은 채: 1초면 끝까지. 두 손이 다시 떨어져 보이면 발동 */
  if (skc.key !== 'domain') { prayEnd(); return false; } if (A.length > 1) { S.gone = S.away = 0; S.sep = dist > 1.0 ? S.sep + 1 : 0; if (S.sep >= 2 && ts - S.t > 300) { skc.t = Math.max(3, skc.t); buzz([30, 30, 80]); skillChargeEnd(); prayEnd(); } return true; }
  S.sep = 0; if (!A.length) { S.gone = S.gone || ts; S.away = 0; if (ts - S.gone > 7000) { skillChargeCancel(); prayEnd('손이 보이지 않아 결계를 거뒀어요'); } return true; }
  S.gone = 0; const m = hMid(A[0]); if (S.at && Math.hypot(m.x - S.at.x, m.y - S.at.y) > hLen(A[0]) * 1.9) { S.away = S.away || ts; if (ts - S.away > 900) { skillChargeCancel(); prayEnd('한 손이 떨어져 결계를 거뒀어요'); } } else S.away = 0; return true; }
function handProcess(L, W, ts) {
  handCam.frames++; if (L) handCam.hits++; handCam.fc++; if (ts - handCam.ft > 1000) { handCam.fps = handCam.fc; handCam.fc = 0; handCam.ft = ts; }
  if (LS.get('potmul_hbest') && handCam.dlg === 'GPU' && ((!handCam.hits && handCam.frames > 60 && ts - handCam.t0 > 4000) || (ts - handCam.t0 > 4000 && handCam.fps > 0 && handCam.fps < 9))) {   /* GPU가 손을 못 찾거나 너무 느리면 CPU로 */ if (handCam.worker) { if (!handCam.swapping) { handCam.swapping = true; LS.set('potmul_hbest', 'CPU'); handCam.worker.postMessage({ type: 'swap', to: 'CPU' }); } } else handSwapDelegate(); }
  if (L) handCam.seen = ts; else if (handCam.cut && ts - (handCam.seen || ts) > 2500) { slashDraw.id = null; handCam.cut = null; }   /* 손이 오래 사라지면 긋기를 마쳐요 */
  if (handCam.cut) { if (L) classifyHand(L, W); handCut(L, W); drawHand(L); return; }   /* 스케치하는 동안은 긋기만 (손이 잠깐 안 보여도 끊지 않아요) */
  if (handCam.stable === 'five' && L) { handCam.readyT = ts; castGlowT = Math.max(castGlowT, .25); }   /* ✋ 손바닥을 다 펴면 준비 자세 */
  const ready = handCam.stable === 'five' || ts - (handCam.readyT || -1e9) < 1500;
  const pinNow = L && started && P.down <= 0 && !(handCam.stable === 'fist' && (charge.on || skc.key)) && isPinch(L, W); handCam.pinN = pinNow ? handCam.pinN + 1 : 0;
  if (handCam.pinN >= (ready ? 1 : 3)) {   /* 준비 자세에서 붙이면 그 순간 바로, 아니면 조금 더 확인 */ handCam.pinN = 0; handCutStart(L, W); drawHand(L); return; }   /* 👌 2번 연속 붙어 있어야 시작 (스치는 집게 무시) */   /* 👌 엄지·검지를 붙이면 바로 베기 긋기 시작 */
  const g = L ? classifyHand(L, W) : '';
  if (g === handCam.cand) handCam.candN++; else { handCam.cand = g; handCam.candN = 1; handCam.candT = ts; }
  const needMs = g === 'two' || g === 'twodown' || g === 'pinky' || g === 'five' ? 0 : g === 'fist' ? 200 : g.startsWith('thumb') ? 200 : 90;   /* ✌️·🤙는 바로, ✊는 0.26초 쥐고 있어야 (다른 동작 사이에 스치는 주먹은 무시) */
  if (g !== handCam.stable && ts - handCam.candT >= needMs && (needMs === 0 || handCam.candN >= 2)) handGesture(g, L);   // 같은 모양이 2번 연속이면 바로 (빠르게, 그래도 한 번 튀는 건 걸러요)
  else if (L) handHold(handCam.stable, L, W);
  drawHand(L);
}
const tipScreen = (L, i) => ({ x: (1 - L[i].x) * innerWidth, y: L[i].y * innerHeight });   // 거울처럼 좌우를 뒤집어요
const handSize = (L) => Math.hypot(L[0].x - L[9].x, L[0].y - L[9].y) + Math.hypot(L[5].x - L[17].x, L[5].y - L[17].y);   /* 화면 속 손 크기 (멀어지면 작아져요) */
const smoothPt = (key, p, k = .45) => { const o = handCam[key]; if (!o) { handCam[key] = { x: p.x, y: p.y }; return handCam[key]; } o.x += (p.x - o.x) * k; o.y += (p.y - o.y) * k; return o; };   /* 손떨림을 줄여요 */
function handGesture(g, L) {
  const prev = handCam.stable; handCam.stable = g; handCam.pk = null; handCam.sm = null; const now = performance.now();
  if (handCam.cut) return;   // 베기 긋는 중에는 다른 동작으로 안 바뀌어요
  if (prev === 'pinky') { handCam.anchor = null; handCam.lookOff = null; }
  if (prev === 'fist') { handCam.fistT = now; if (handCam.sel === 'zolt' && charge.on) chargeEnd(); else if (skc.key) skillChargeEnd(); handCam.reachL = 0; handCam.reachT = 0; handCam.s0 = 0; handCam.aimN = null; handCam.aimT = null; handCam.fa = null; }   // ✊ 주먹을 펴야만 공격이 나가요 (그때 잰 거리로)
  if (prev === 'two') held.up = false;
  if (prev === 'twodown') held.down = false;
  if (!g || !started || P.down > 0) return;
  if (g === 'one' || g === 'four' || g === 'three') { const k = g === 'one' ? 'zolt' : g === 'four' ? 'blackhole' : 'fire'; if (handCam.sel !== k) { handCam.sel = k; say(`${g === 'one' ? '☝️' : g === 'four' ? '🖐' : '🔥'} ${SEL_KR[k]} 선택 — ✊ 주먹으로 모았다가 손을 펴면 발동`, '#dff4ff'); sfx.whoosh(); } return; }
  if (g.startsWith('thumb')) { if (now - (handCam.dashT || 0) > 450 && now - (handCam.fistT || 0) > 500 && !charge.on && !skc.key) { handCam.dashT = now;
      const f = aimDir().setY(0).normalize(), r = new THREE.Vector3(-f.z, 0, f.x), dir = g === 'thumb_u' ? f : g === 'thumb_d' ? f.clone().negate() : g === 'thumb_r' ? r : r.clone().negate();
      dashDirO = dir.normalize(); cast('dash'); handCam.actT = now; } return; }
  if (g === 'fist' && now - (handCam.actT || 0) < 600) return;   /* 베기·대시·결계 직후 스치는 주먹은 차징 안 해요 */
  if (g === 'fist') { handCam.s0 = L ? handSize(L) : 0; handCam.reachL = 0; handCam.reachT = 0; handCam.szF = {}; handCam.fa = L ? { x: 1 - L[9].x, y: L[9].y } : null; handCam.fx = {}; handCam.fy = {}; handCam.aimN = null; handCam.aimT = null; if (handCam.sel === 'zolt') chargeStart(); else if (cd[handCam.sel] <= 0) skillChargeStart(handCam.sel); else say(`⏳ ${SEL_KR[handCam.sel]} 재사용 대기`, '#ccc'); return; }
  if (g === 'two') { held.up = true; P.hover = true; return; }
  if (g === 'twodown') { held.down = true; return; }
  if (g === 'ily') { if (now - (handCam.barT || 0) > 1200) { handCam.barT = now; cast('barrier', 'hand'); handCam.actT = now; } return; }
}
const buzz = (p) => { try { if (CFG.vib && navigator.vibrate) navigator.vibrate(p); } catch (e) {} };
function oneEuro(st, x, t, minCut = 1.6, beta = .006) {   // 손떨림은 줄이고 빠른 움직임은 바로 따라가는 필터
  if (!st.t) { st.t = t; st.x = x; st.dx = 0; return x; } const dt = Math.max(.001, (t - st.t) / 1000); st.t = t;
  const a = (fc) => 1 / (1 + 1 / (6.283 * fc * dt)); const dx = (x - st.x) / dt; st.dx += (dx - st.dx) * a(1); st.x += (x - st.x) * a(minCut + beta * Math.abs(st.dx)); return st.x; }
function pinchRatio(L, W) { const P3 = W || L, palm = Math.hypot(P3[5].x - P3[17].x, P3[5].y - P3[17].y, P3[5].z - P3[17].z); return Math.hypot(P3[4].x - P3[8].x, P3[4].y - P3[8].y, P3[4].z - P3[8].z) / palm; }
function isPinch(L, W) { const P3 = W || L, d = (a, b) => Math.hypot(P3[a].x - P3[b].x, P3[a].y - P3[b].y, P3[a].z - P3[b].z);
  return pinchRatio(L, W) < .34 && d(4, 0) > d(2, 0) && (fState[1] || fState[2] || fState[3] || d(8, 0) > d(6, 0) * .6); }   /* 👌 손끝끼리 붙음 + (나머지 손가락이 펴졌거나 검지가 주먹처럼 다 말리지 않음) */
function cutPoint(L, t) {   /* 손이 '움직인 만큼'을 화면 가운데(캐릭터 앞)부터 크게 옮겨 그려요 — 카메라 속 손 위치와 상관없이 */
  const C = handCam.cut, nx = oneEuro(C.fx, 1 - (L[4].x * .35 + L[8].x * .65), t, 1.3, .9), ny = oneEuro(C.fy, L[4].y * .35 + L[8].y * .65, t, 1.3, .9);
  if (!C.n0) C.n0 = { x: nx, y: ny }; const G = Math.min(innerWidth, innerHeight) * 2.1;   /* 첫 획의 시작점을 기준으로 다음 획도 같은 자리 감각으로 */
  return { x: clamp(innerWidth / 2 + (nx - C.n0.x) * G, 8, innerWidth - 8), y: clamp(innerHeight * .46 + (ny - C.n0.y) * G, 8, innerHeight - 8) }; }
function handCutStart(L, W) {   // 👌 붙이는 순간 베기 긋기 시작 (긋는 동안 자동으로 힘이 모여요)
  const now = performance.now(); if (cd.cleave > 0) { if (now - (handCam.cdSay || 0) > 3000) { handCam.cdSay = now; say('⏳ 베기 재사용 대기', '#ccc'); } return; }
  handCam.quietSlash = true; startSlashWindow(); handCam.quietSlash = false; if (!slashWin) return; handCam.cut = { ds: now, fx: {}, fy: {}, raw: [], bz: now, drawing: true, relT: now }; handCam.relN = 0; buzz(25); say('👌 붙여서 그리고, 떼고 다시 붙이면 이어 그리기 — 잠깐 쉬면 발사', '#dff4ff'); handCam.stable = ''; handCam.candN = 0;
  const p = cutPoint(L, now); slashDraw.id = 'hand'; slashWin.idle = 0; slashWin.cur = [p]; slashWin.cur.hand = true; slashWin.strokes.push(slashWin.cur); sfx.hum();
}
function handCut(L, W) {   // ✍️ 자유 스케치: 붙이면 긋고, 떼면 획이 끝나요. 0.65초 안에 다시 붙이면 이어서 다음 획, 아니면 그린 모양대로 발사
  const C = handCam.cut, now = performance.now(); if (!slashWin) { handCam.cut = null; if (slashDraw.id === 'hand') slashDraw.id = null; return; }
  slashWin.idle = 0; slashWin.t = Math.min(slashWin.t, 1);
  if (!L) { if (!C.drawing && now - C.relT > 1200) cutFire(C, now); return; }   // 손이 잠깐 사라져도 획은 그대로
  const pr = pinchRatio(L, W), pinched = pr < .36 && (fState[1] || fState[2] || fState[3] || true);
  if (!C.drawing) {
    if (pinched) { C.drawing = true; C.fx = {}; C.fy = {}; C.raw = []; const p = cutPoint(L, now); slashDraw.id = 'hand'; slashWin.cur = [p]; slashWin.cur.hand = true; slashWin.strokes.push(slashWin.cur); buzz(18); }   /* 다음 획 */
    else if (now - C.relT > 650) cutFire(C, now);
    return; }
  const p = cutPoint(L, now), R = C.raw, c = slashWin.cur, q = R.length ? R[R.length - 1] : c[c.length - 1];
  const mv = Math.hypot(p.x - q.x, p.y - q.y); if (mv > 4 && now - C.bz > 70) { C.bz = now; buzz(Math.min(18, 5 + mv * .12)); }   /* 긋는 동안 손끝에 드르륵 진동 */
  if (mv > 2) { R.push(p);   /* 인식된 점 사이를 곡선(캣멀롬)으로 채워서 끊기거나 꺾이지 않게 */
    if (R.length >= 3) { const p0 = R[R.length - 4] || R[R.length - 3], p1 = R[R.length - 3], p2 = R[R.length - 2], p3 = R[R.length - 1], n = Math.max(2, Math.min(12, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / 6)));
      for (let k = 1; k <= n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; c.push({ x: .5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3), y: .5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3) }); } } }
  C.pw = 1 + Math.min(1, (now - C.ds) / 1200);   /* 긋는 시간만큼 최대 2배까지 자동 차지 */
  handCam.relN = pr > .62 ? handCam.relN + 1 : 0;   /* 확실히 벌어진 게 3번 연속이어야 획이 끝나요 (빨리 그을 때 살짝 벌어져도 안 끊김) */
  if (handCam.relN >= 3) { handCam.relN = 0; if (R.length >= 2) c.push(R[R.length - 1]); C.drawing = false; C.relT = now; slashDraw.id = null; buzz(12); }
}
function cutFire(C, now) { buzz([20, 30, 45]); slashWin.pw = C.pw; slashDraw.id = null; handCam.cut = null; handCam.actT = now; handCam.stable = ''; handCam.candN = 0; slashWin.idle = 1; }   /* 그린 획들을 한꺼번에 발사 */
function handHold(g, L, W) {
  if (g === 'fist' && handCam.s0 && (charge.on || skc.key)) { handCam.szF = handCam.szF || {}; const sz = oneEuro(handCam.szF, handSize(L), performance.now(), 4, 20), r = handCam.s0 / Math.max(.02, sz); handCam.reachT = clamp(50 * Math.pow(r, 2.6), 12, 280);
    if (handCam.fa) { const t = performance.now(), x = oneEuro(handCam.fx, 1 - L[9].x, t, 4, 3), y = oneEuro(handCam.fy, L[9].y, t, 4, 3); handCam.aimT = { x: clamp((x - handCam.fa.x) * 2.8, -.92, .92), y: clamp(-(y - handCam.fa.y) * 2.8, -.85, .85) }; } }   /* ✊ 모은 채 주먹을 옮기면 공격 방향이 따라가요 */   /* 주먹을 뒤로 빼면(손이 작아지면) 멀리, 앞으로 내밀면 가까이 */
  if (g === 'pinky') { const t = performance.now(); handCam.pf = handCam.pf || { x: {}, y: {} }; const x = oneEuro(handCam.pf.x, 1 - L[20].x, t, 6, 4) + (handCam.pf.x.dx || 0) * .05, y = oneEuro(handCam.pf.y, L[20].y, t, 6, 4) + (handCam.pf.y.dx || 0) * .05;   /* 지연을 더 줄이고 움직이는 방향으로 살짝 앞질러 예측 */
    if (!handCam.anchor) { handCam.anchor = { x, y }; handCam.pf2 = { x, y }; }
    handCam.lookD = { x: (handCam.lookD ? handCam.lookD.x : 0) + (x - handCam.pf2.x) * 4.2, y: (handCam.lookD ? handCam.lookD.y : 0) + (y - handCam.pf2.y) * 3.2 };   /* 움직인 만큼을 화면 프레임마다 나눠서 부드럽게 바로 반영 */ handCam.pf2 = { x, y };   /* 움직인 만큼 바로 */
    handCam.lookOff = { x: x - handCam.anchor.x, y: y - handCam.anchor.y }; }   // 🤙 처음 자리에서 벗어난 만큼 계속 돌아가요 (조이스틱처럼, 끝없이 돌 수 있어요)
}
function drawHand(L, L2) {
  const cv = handCam.cv; if (!cv) return; const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); $('hlab').textContent = (handCam.reachL ? `🎯 ${Math.round(handCam.reachL)}m · ` : '') + (PRAY.st ? (PRAY.st === 'palm' ? '👐 두 손을 모아요' : skc.t >= 3 ? '🙏 다 모였다 — 떼면 발동' : '🙏 모으는 중') : handCam.cut ? (handCam.cut.drawing ? '✍️ 긋는 중' : '✍️ 이어 그리기 대기') : GEST_KR[handCam.stable] || (L ? '…' : '손을 보여 주세요')) + ` · ${PRAY.st ? '영역해제' : SEL_KR[handCam.sel]} · ${handCam.fps}fps${handCam.ms ? ' ' + Math.round(handCam.ms) + 'ms' : ''}`;
  if (L2) handSkel(g, cv, L2, true); if (!L) return; handSkel(g, cv, L, !!L2 || !!PRAY.st); }
function handSkel(g, cv, L, plain) { const c0 = plain ? '#ff7a6a' : '#7dffb0'; g.fillStyle = c0; g.strokeStyle = c0; g.lineWidth = 2;
  L.forEach((q, k) => { g.fillStyle = plain ? '#ffd0c0' : [4, 8, 12, 16, 20].includes(k) ? (fState[[4, 8, 12, 16, 20].indexOf(k) === 0 ? 4 : [4, 8, 12, 16, 20].indexOf(k) - 1] ? '#ffe066' : '#ff6a6a') : '#7dffb0'; g.beginPath(); g.arc((1 - q.x) * cv.width, q.y * cv.height, k % 4 === 0 ? 3 : 2, 0, 7); g.fill(); });   /* 손끝: 노랑 = 펴짐, 빨강 = 굽힘 */
  for (const ch of [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [0, 17, 18, 19, 20], [5, 9, 13, 17]]) { g.beginPath(); ch.forEach((k, j) => { const x = (1 - L[k].x) * cv.width, y = L[k].y * cv.height; j ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); }
}
function recognize(pts, two, dur) {
  if (pts.length < 2) return 'zolt';
  const a = pts[0], b = pts[pts.length - 1], dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy);
  let len = 0, turns = 0, lastSign = 0, ang = 0;
  for (let i = 1; i < pts.length; i++) { len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    const sx = Math.sign(pts[i].x - pts[i - 1].x); if (sx && lastSign && sx !== lastSign && Math.abs(pts[i].x - pts[i - 1].x) > 2) turns++; if (sx) lastSign = sx;
    if (i > 1) { const a1 = Math.atan2(pts[i - 1].y - pts[i - 2].y, pts[i - 1].x - pts[i - 2].x), a2 = Math.atan2(pts[i].y - pts[i - 1].y, pts[i].x - pts[i - 1].x); let d = a2 - a1; while (d > Math.PI) d -= 6.283; while (d < -Math.PI) d += 6.283; ang += d; } }
  if (two) { if (Math.abs(ang) > 4) return 'barrier'; if (len < 30 && dur > 500) return 'domain'; if (dy > 50) return 'sinkhole'; return null; }
  if (len < 18) return dur > 650 ? 'zoltc' : 'zolt';
  if (Math.abs(ang) > 4.5 && dist < len * .4) return 'blackhole';
  if (turns >= 3) return 'kon';
  if (dy < -50 && Math.abs(dx) < Math.abs(dy)) return 'fire';
  if (dy > 50 && Math.abs(dx) < Math.abs(dy)) return 'aptdrop';
  return null;
}
const SEAL_NAME = { barrier: '🛡️ 결계', zoltc: '⚡ 기 모아 대폭발', zolt: '⚡ 폭발 빔', fire: '🔥 불꽃', blackhole: '🌀 블랙홀', kon: '🦊 여우소환', aptdrop: '🏢 아파트 낙하', sinkhole: '🕳️ 싱크홀', domain: '💀 영역해제' };

/* ---------- 터치: 왼쪽 조이스틱 · 오른쪽 시점(손 모드면 그리기) ---------- */
const stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 }, look = { id: null, x: 0, y: 0 }, knob = $('knob');
canvas.addEventListener('touchstart', (e) => {
  if (!started) return;
  for (const t of e.changedTouches) {
    if (slashTouchStart(t)) continue;   // 베기 1초 동안은 화면을 그으면 그대로 베어요
    if (t.clientX < innerWidth * .45 && stick.id === null) { stick.id = t.identifier; stick.ox = t.clientX; stick.oy = t.clientY; stick.x = stick.y = 0; const st = $('stick'); st.style.left = (t.clientX - 55) + 'px'; st.style.top = (t.clientY - 55) + 'px'; st.style.bottom = 'auto'; st.classList.add('on'); }   /* 엄지 닿은 곳에 이동 키가 생겨요 */
    else if (handMode) { if (draw.id === null) { draw.id = t.identifier; draw.pts = [{ x: t.clientX, y: t.clientY }]; draw.two = false; draw.t0 = performance.now(); } else draw.two = true; }
    else if (look.id === null) { look.id = t.identifier; look.x = t.clientX; look.y = t.clientY; }
  }
  e.preventDefault(); }, { passive: false });
canvas.addEventListener('touchmove', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === stick.id) { const dx = t.clientX - stick.ox, dy = t.clientY - stick.oy, L = Math.min(50, Math.hypot(dx, dy)) || 1, a = Math.atan2(dy, dx);
      stick.x = Math.cos(a) * L / 50; stick.y = Math.sin(a) * L / 50; knob.style.transform = `translate(${stick.x * 35}px,${stick.y * 35}px)`; }
    if (t.identifier === look.id) { const sn = (scope ? .3 : 1) * CFG.sens; P.yaw -= (t.clientX - look.x) * .006 * sn; P.pitch = clamp(P.pitch - (t.clientY - look.y) * .006 * sn, -1.3, 1.2); look.x = t.clientX; look.y = t.clientY; }
    if (t.identifier === draw.id) { draw.pts.push({ x: t.clientX, y: t.clientY }); if (draw.pts.length > 200) draw.pts.shift(); }
    if (t.identifier === slashDraw.id && slashWin && slashWin.cur) slashWin.cur.push({ x: t.clientX, y: t.clientY });
  }
  e.preventDefault(); }, { passive: false });
const touchEnd = (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === stick.id) { stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; const st = $('stick'); st.classList.remove('on'); st.style.left = '22px'; st.style.top = 'auto'; st.style.bottom = '22px'; }
    if (t.identifier === look.id) look.id = null;
    if (t.identifier === slashDraw.id) slashDraw.id = null;
    if (t.identifier === draw.id) { const k = recognize(draw.pts, draw.two, performance.now() - draw.t0); draw.id = null; sealFlash = { pts: draw.pts, t: 0, ok: !!k };
      if (k) { say(SEAL_NAME[k], '#ffe9a8'); cast(k); } else say('?', '#aaa'); draw.pts = []; }
  }
};
canvas.addEventListener('touchend', touchEnd); canvas.addEventListener('touchcancel', touchEnd);
let sealFlash = null;

/* ---------- 리셋 · 후처리 ---------- */
function reset() { if (NET.guest && !applying) { P.hp = 100; P.down = 0; hudHp(); P.pos.set(SPAWN.x, 3, SPAWN.z); return; } WLOG.length = 0; if (NET.host) NET.ev('rs');
  if (SPACE.on) { SPACE.boss = null; spaceLeave(false); } if (CAVE.on) caveExit(false); KW.on = false; if (KW.gate) { scene.remove(KW.gate.g); KW.gate = null; } CAVE.pitSaid = 0;   // 동굴·개미왕 세계에서 쓰러져도 깨끗이 처음으로
  chunks.length = 0; puffs.forEach((p) => (p.m.visible = false)); clearEnemies();
  { const g = ground.geometry; g.attributes.position.array.set(baseH); g.attributes.color.array.set(baseC); g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; groundFull(); }
  removeBoss(); bossAuto = 0; setDay(); if (TINY.on) setTiny(false); STAGE.on = true; STAGE.world = 1; STAGE.caves = 0; STAGE.phase = 'legion'; STAGE.letters = 0; clearPursuers(); endStealth(); STAGE.stealthCd = 0; if (CAVE.hole) { scene.remove(CAVE.hole.g); CAVE.hole = null; } P.hp = 100; P.down = 0; hudHp(); makeCity(); plantTrees(); spawnRivals(5); QUEST.resetKey(); P.pos.set(SPAWN.x, 3, SPAWN.z); P.yaw = SPAWN.yaw; P.vel.set(0, 0, 0); P.knock = 0; ACT.clear(); DIS.clear(); prismOff(); cheat.t = -99; CITY.resetSpans(); CITY.placeLamps(); for (const p of trailPts) p.copy(P.pos);
}
let domainAmt = 0, menuT = 0, introT = 0; const _mc = new THREE.Vector3(), _mp = new THREE.Vector3(), _mq = new THREE.Quaternion();
const UW = { on: false, c: new THREE.Color(), n: 220, f: 1600 };
let dtS = 1 / 60, camYawPrev = null, camRollV = 0, camTurnF = 0;
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .4, .4, .9); composer.addPass(bloom);
// 만화 톤 패스: 영역해제(흑백 + 빨강만 남김)와 임팩트 프레임(반전)을 한 패스에서 처리 → CSS 필터보다 가벼워요
const toon = new ShaderPass({ uniforms: { tDiffuse: { value: null }, dom: { value: 0 }, imp: { value: 0 }, hor: { value: 0 }, tm: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float dom, imp, hor, tm; varying vec2 vUv;
    void main(){ vec4 c=texture2D(tDiffuse,vUv); float l=dot(c.rgb,vec3(.299,.587,.114));
      float red=smoothstep(.12,.3,c.r-max(c.g,c.b));
      vec3 ink=mix(vec3(smoothstep(.12,.88,l)*1.05), vec3(1.,.08,.05), red);   // 중간 회색을 남겨 형체가 보이게
      vec3 o=mix(c.rgb, ink, dom);
      if(imp>.5){ float b=smoothstep(.45,.55,l); o = imp>1.5 ? vec3(1.-b) : vec3(b); o=mix(o,vec3(1.,.1,.05),red); }
      if(hor>.01){ float v=smoothstep(.95,.28,length(vUv-.5)*1.3); o*=mix(1.,v,hor*.85); o+=(fract(sin(dot(vUv*913.7+tm,vec2(12.9898,78.233)))*43758.5453)-.5)*.07*hor; }   // 공포 분위기: 가장자리 어둠 + 필름 노이즈
      gl_FragColor=vec4(o,c.a); }` });
Object.assign(toon.uniforms, ACT.POST.uniforms); toon.material.fragmentShader = toon.material.fragmentShader.replace('varying vec2 vUv;', 'varying vec2 vUv;\n' + ACT.POST.head).replace('vec4 c=texture2D(tDiffuse,vUv);', 'vec2 cu=ctu(vUv);vec4 c=texture2D(tDiffuse,vUv);' + ACT.POST.blur).replace('vec4 c=texture2D(tDiffuse,vUv);', 'vec4 c=texture2D(tDiffuse,cu);').replace('gl_FragColor=vec4(o,c.a); }', ACT.POST.line + 'gl_FragColor=vec4(o,c.a); }'); toon.material.needsUpdate = true;
if (REAL) { Object.assign(toon.uniforms, REAL.POST.uniforms); toon.material.fragmentShader = toon.material.fragmentShader.replace('varying vec2 vUv;', 'varying vec2 vUv;\n' + REAL.POST.head).replace('texture2D(tDiffuse,cu)', 'texture2D(tDiffuse,warp(cu))').replace('*.07*hor;', '*.10*hor*(.06+min(l,.6));').replace('gl_FragColor=vec4(o,c.a); }', 'gl_FragColor=vec4(o,c.a);\n' + REAL.POST.tail + '}'); toon.material.needsUpdate = true; }
composer.addPass(toon); composer.addPass(new OutputPass()); const fxaa = new ShaderPass(FXAAShader); composer.addPass(fxaa);   /* 계단 현상(깨진 테두리)을 부드럽게 */
const fx = $('fx'), fg = fx.getContext('2d');
let rzW = 0, rzH = 0, rzPr = 0, rzT = 0;
function resize() { const w = innerWidth, h = innerHeight; if (w === rzW && h === rzH && pr === rzPr) return;   /* 같은 크기면 버퍼를 다시 잡지 않아요 (끊김 방지) */
  const sameSize = w === rzW && h === rzH; rzW = w; rzH = h; rzPr = pr; renderer.setSize(w, h, false);
  if (composer._pixelRatio !== pr) composer.setPixelRatio(pr);   /* 후처리 버퍼 해상도도 같이 낮춰야 실제로 가벼워져요 (예전엔 렌더러만 낮춰졌어요) */
  if (!sameSize) composer.setSize(w, h);
  fxaa.uniforms.resolution.value.set(1 / (w * pr), 1 / (h * pr)); bloom.resolution.set(w / (isTouch ? 4 : 3), h / (isTouch ? 4 : 3));   /* v54: 폰 빛번짐 버퍼 축소 */ camera.aspect = w / h; const asp = w / h; fovBase = asp < .7 ? 84 : asp < 1.1 ? 78 : h < 560 ? 76 : 70; camK = asp < .7 ? 1.28 : asp < 1.1 ? 1.15 : h < 560 ? 1.12 : 1; camera.updateProjectionMatrix(); if (fx.width !== w) fx.width = w; if (fx.height !== h) fx.height = h; }
toon.uniforms.uRuin = { value: 0 }; toon.material.uniforms.uRuin = toon.uniforms.uRuin; toon.material.fragmentShader = toon.material.fragmentShader.replace('varying vec2 vUv;', 'varying vec2 vUv;uniform float uRuin;').replace('gl_FragColor=vec4(o,c.a);', '{float rl=dot(o,vec3(.3,.59,.11));vec3 rg=mix(vec3(rl),o,.50)*vec3(1.05,.93,.80)+vec3(.012,.008,.004);rg=mix(rg,o,smoothstep(.12,.45,o.r-o.b));o=mix(o,rg*(1.-.22*dot(vUv-.5,vUv-.5)*2.),uRuin*.85);}\ngl_FragColor=vec4(o,c.a);'); toon.material.needsUpdate = true;   /* 폐허가 될수록 색이 바래고 매캐해져요 */
addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(resize, 120); }); resize(); makeCity(); plantTrees(); spawnRivals(5);   /* 주소창이 오르내릴 때 리사이즈가 몰려도 한 번만 버퍼를 다시 잡아요 */

function drawOverlay(dt, speedK) {
  fg.clearRect(0, 0, fx.width, fx.height);
  if (speedK > .05) { const cx = fx.width / 2, cy = fx.height * .45; fg.strokeStyle = `rgba(255,255,255,${.5 * speedK})`; fg.lineWidth = 1.5; fg.beginPath();
    for (let i = 0; i < 36 * speedK; i++) { const a = Math.random() * 6.283, r1 = Math.max(fx.width, fx.height) * rnd(.35, .55), r2 = r1 + rnd(80, 280); fg.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); fg.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); } fg.stroke(); }
  const strokeP = (pts, col, w) => { if (pts.length < 2) return; fg.strokeStyle = col; fg.lineWidth = w; fg.lineCap = fg.lineJoin = 'round'; fg.shadowColor = '#ffd36a'; fg.shadowBlur = 14; fg.beginPath(); pts.forEach((p, i) => (i ? fg.lineTo(p.x, p.y) : fg.moveTo(p.x, p.y))); fg.stroke(); fg.shadowBlur = 0; };
  if (draw.id !== null) strokeP(draw.pts, '#fff3c4', 6);
  if (sealFlash) { sealFlash.t += dt; const k = 1 - sealFlash.t / .5; if (k <= 0) sealFlash = null; else strokeP(sealFlash.pts, sealFlash.ok ? `rgba(255,220,120,${k})` : `rgba(160,160,160,${k})`, 6 + (1 - k) * 10); }
}

/* ---------- 🪞 차원 깨짐: 지금 화면을 찍어 유리 조각처럼 깨서 날려 보내요 (2D 캔버스, 가벼움) ---------- */
const snap = document.createElement('canvas'), sg = snap.getContext('2d'); let shatterFx = null, wantSnap = false;
function screenShatter() { if (!shatterFx) wantSnap = true; }   // 겹쳐 부르면 검은 조각이 쌓여요 — 한 번만
function takeSnap() {
  const w = fx.width, h = fx.height; snap.width = w; snap.height = h; try { sg.drawImage(canvas, 0, 0, w, h); } catch (e) {}
  let snapBlack = false; try { const d = sg.getImageData(0, 0, w, h).data; let lum = 0, cnt = 0; for (let i = 0; i < d.length; i += 4 * 997) { lum += d[i] + d[i + 1] + d[i + 2]; cnt++; } snapBlack = cnt > 0 && lum / cnt < 24; } catch (e) { snapBlack = true; }   // WebGL 버퍼가 비어 검게 찍히면 조각 그림을 쓰지 않아요
  const cx = w * rnd(.4, .6), cy = h * rnd(.38, .52), N = 9, R1 = Math.min(w, h) * rnd(.16, .26), R2 = Math.hypot(w, h);
  const angs = [...Array(N)].map((_, i) => (i + rnd(.2, .8)) / N * 6.283), shards = [];
  const pt = (a, r) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  for (let i = 0; i < N; i++) { const a0 = angs[i], a1 = i === N - 1 ? angs[0] + 6.283 : angs[i + 1], r0 = R1 * rnd(.8, 1.2), r1 = R1 * rnd(.8, 1.2);
    shards.push([[cx, cy], pt(a0, r0), pt(a1, r1)], [pt(a0, r0), pt(a0, R2), pt(a1, R2), pt(a1, r1)]); }
  shatterFx = { t: 0, cx, cy, black: snapBlack, shards: shards.map((poly) => { const c = poly.reduce((s, p) => [s[0] + p[0] / poly.length, s[1] + p[1] / poly.length], [0, 0]), d = Math.hypot(c[0] - cx, c[1] - cy) || 1;
    return { poly, c, vx: (c[0] - cx) / d * rnd(250, 4400), vy: (c[1] - cy) / d * rnd(250, 4400) + rnd(-80, 120), rot: rnd(-2.5, 2.5) }; }) };
}
function drawShatter(dt) {
  if (!shatterFx) return; const S = shatterFx; S.t += dt; const path = (poly) => { fg.beginPath(); poly.forEach((p, i) => (i ? fg.lineTo(p[0], p[1]) : fg.moveTo(p[0], p[1]))); fg.closePath(); };
  if (S.t < .14) { fg.strokeStyle = '#fff'; fg.lineWidth = 2; fg.shadowColor = '#c9a8ff'; fg.shadowBlur = 12; S.shards.forEach((s) => { path(s.poly); fg.stroke(); }); fg.shadowBlur = 0; return; }
  const tt = S.t - .14, k = tt / .85; if (k >= 1) { shatterFx = null; return; }
  const gr = fg.createRadialGradient(S.cx, S.cy, 0, S.cx, S.cy, Math.hypot(fx.width, fx.height) * .6); gr.addColorStop(0, `rgba(150,60,255,${(1 - k) * (S.black ? .35 : .9)})`); gr.addColorStop(1, `rgba(5,0,15,${(1 - k) * (S.black ? .3 : .95)})`);
  fg.fillStyle = gr; fg.fillRect(0, 0, fx.width, fx.height);
  fg.globalAlpha = 1 - k * k;
  for (const s of S.shards) { fg.save(); fg.translate(s.c[0] + s.vx * tt, s.c[1] + s.vy * tt + 300 * tt * tt); fg.rotate(s.rot * tt); fg.translate(-s.c[0], -s.c[1]);
    path(s.poly); if (S.black) { fg.fillStyle = 'rgba(170,130,255,.16)'; fg.fill(); } else { fg.save(); fg.clip(); fg.drawImage(snap, 0, 0); fg.restore(); } fg.strokeStyle = 'rgba(255,255,255,.9)'; fg.lineWidth = 2; fg.stroke(); fg.restore(); }
  fg.globalAlpha = 1;
}

/* ---------- 루프 ---------- */
const clock = new THREE.Clock(); let time = 0, fpsAcc = 0, fpsN = 0, qDown = 0, qUp = 0, qClock = 0, qLast = -99;   /* 자동 품질 히스테리시스: 연속 판정 + 쿨다운으로 해상도가 오르내리지 않게 */
let shF = 0; const camPos = new THREE.Vector3(0, 6, 10), F = new THREE.Vector3(), Rt = new THREE.Vector3(), MV = new THREE.Vector3(), BACK = new THREE.Vector3(), LOOKE = new THREE.Euler(0, 0, 0, 'YXZ');
const btnEls = Object.fromEntries([...document.querySelectorAll('#wheel button i')].map((i) => [i.parentElement.dataset.k, i])); const skmI = $('skm').querySelector('i');
const cutI = $('cutb')?.querySelector('i'), barI = $('barb')?.querySelector('i');
const setCd = (el, v) => { if (!el) return; const t = v.toFixed(3); if (el._cd !== t) { el._cd = t; el.style.setProperty('--cd', t); } };   /* v54: 쿨다운 DOM은 바뀔 때만 갱신 */
function tick() {
  requestAnimationFrame(tick);
  const raw0 = Math.min(clock.getDelta(), .05); dtS = Math.abs(raw0 - dtS) < .012 ? dtS + (raw0 - dtS) * .2 : raw0; const raw = dtS; let dt = raw;   /* 프레임 간격의 작은 흔들림을 고르게 펴서 움직임이 덜덜거리지 않게 */
  // 품질 자동 조절 (v48 히스테리시스): 낮출 땐 2초 연속 느릴 때만(30fps 아래는 바로), 올릴 땐 4초 연속 빠를 때만 + 바꾼 뒤 한참 쉬어요.
  // 해상도를 바꿀 때마다 후처리 버퍼를 다시 잡아서 그 자체가 끊김이 되므로, 오르내림을 막는 게 핵심이에요. 그림자 켜고 끄기는 셰이더 재컴파일로 크게 끊겨서 자동 조절에선 안 건드려요.
  qClock += raw; fpsAcc += raw; fpsN++; if (fpsAcc > 1) { const fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0;
    foeNear = fps < 38 ? 14 : fps > 57 ? 24 : foeNear;
    if (REAL && started && fps < 24) { REAL.slow = (REAL.slow || 0) + 1; if (REAL.slow === 14) say('🐢 화면이 느리면 ⚙️ 설정에서 🎬 실사풍을 눌러 꺼 보세요', '#ffe0a0'); } else if (REAL && REAL.slow < 14) REAL.slow = 0;
    if (CFG.q !== 'auto') { qDown = qUp = 0; }
    else if (fps < 45) { qUp = 0; qDown++; if ((fps < 38 && qStage === 0) || ((fps < 30 || qDown >= 2) && qClock - qLast > 3)) { qDown = 0; qLast = qClock;   /* v54: 스킬 순간 급락하면 흐려지지 않는 1단계(빛번짐 끔)부터 바로 */
      if (qStage === 0) { qStage = 1; bloom.enabled = false; shDiv = 3; }   /* 1단계: 빛 번짐 끄기+그림자 덜 그리기 — 화면은 안 흐려져요 */
      else if (pr > 1.02) { qStage = 2; pr = Math.max(1, pr - .1); renderer.setPixelRatio(pr); resize(); }   /* 2단계: 해상도는 1.0까지만 (그 아래는 흐려서 안 내려요) */
      else if (qStage < 3) { qStage = 3; shDiv = 4; foeNear = 10; } } }   /* 3단계: 그림자·먼 적 표시를 더 줄여 속도 확보 */
    else if (fps > 57) { qDown = 0; qUp++; if (qUp >= 5 && qClock - qLast > 12) { qUp = 0; qLast = qClock;
      if (pr < Math.min(devicePixelRatio, PR_MAX) - .01) { pr = Math.min(pr + .08, PR_MAX); renderer.setPixelRatio(pr); resize(); }
      else if (qStage > 0) { qStage--; if (qStage === 0) { bloom.enabled = true; shDiv = 2; } else if (qStage === 1) shDiv = 3; } } }
    else { qDown = qUp = 0; } }
  if (QUEST.open && !NET.on) { MUSIC.tick(AC, raw, { heat: .05, mode: 'day', on: CFG.bgm && !CFG.mute, vol: .4 }); return; }   // 📜 일지를 보는 동안은 멈춰요 (같이 할 때는 계속)
  if (slowmo > 0) { slowmo -= raw; dt *= .3; }
  if (hitstop > 0) { hitstop -= raw; dt *= .02; }
  time += dt; for (const k in cd) cd[k] = Math.max(0, cd[k] - raw);
  for (const s of SKILLS) setCd(btnEls[s.key], cd[s.key] / (domainOn ? s.cd * .3 : s.cd));
  { setCd(cutI, Math.max(cutCd / CUT_CD, 0)); cutCd = Math.max(0, cutCd - raw); if (cutHold && cutCd <= 0) quickCut(null); }
  setCd(barI, cd.barrier / (domainOn ? SK.barrier.cd * .3 : SK.barrier.cd));
  { const s = SK[curSkill]; setCd(skmI, cd[curSkill] / (domainOn ? s.cd * .3 : s.cd)); }

  // 이동
  F.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)); Rt.set(Math.cos(P.yaw), 0, -Math.sin(P.yaw)); MV.set(0, 0, 0);
  if (keys.KeyW) MV.add(F); if (keys.KeyS) MV.sub(F); if (keys.KeyD) MV.add(Rt); if (keys.KeyA) MV.sub(Rt);
  MV.addScaledVector(F, -stick.y).addScaledVector(Rt, stick.x);
  if (keys.Space || held.up) MV.y += 1; if (keys.ControlLeft || keys.KeyC || held.down) MV.y -= 1; if (CAVE.on || warp) MV.y = 0;   /* 동굴 안에서만 상승·하강이 점프로 바뀌고, 동굴 밖에서는 날아다녀요 */
  { const fw = clamp(-stick.y + (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), -1, 1), alt = hero.userData.alt || 0; glide = false;   /* 🕊️ 보는 방향으로 날기: 하늘에서 앞으로 밀면 시선을 따라 오르내리고, 놓으면 내려와요 */
    if (CFG.vfly && !CAVE.on && !TINY.on && !warp && alt > 2.4 && Math.abs(fw) > .3 && MV.y === 0 && P.pos.y > WATER) { glide = true; const p = Math.abs(P.pitch) < .1 ? 0 : P.pitch - Math.sign(P.pitch) * .1; MV.y = clamp(Math.tan(clamp(p, -1.2, 1.2)), -1.8, 1.8) * fw; if (MV.y !== 0) glide = 2; if (glide === 2) P.vel.y += (Math.sin(p) * fw * Math.max(12, Math.hypot(P.vel.x, P.vel.z)) - P.vel.y) * Math.min(1, raw * 4.5); if (MV.y === 0) P.vel.y *= 1 - Math.min(1, raw * 5); } }
  if (P.down > 0 || CAVE.hid) MV.set(0, 0, 0);
  if (keys.ShiftLeft && MV.lengthSq() > 0 && P.dash <= 0) { P.dash = .35; sfx.whoosh(); acroOnDash(_t2.copy(MV).setY(0).normalize()); }
  let speed = (SPACE.on ? 34 : CAVE.on ? (CAVE.hush ? 2.7 : 5.4) : P.grounded ? 10.5 : 22) * (TINY.on ? .55 : 1); if (P.dash > 0) { P.dash -= dt; speed = CAVE.on ? 11 : TINY.on ? 10.5 : P.grounded ? 46 : 70; }   // 🕳 동굴에선 느리게 걷기(긴장감), 대시는 짧은 탈출용이라 시끄러워요   /* 🐾 작은 몸의 대시는 달리기 정도 */   /* 땅: 팟게임 비율의 달리기 속도 */
  { const fw = MV.x * F.x + MV.z * F.z, air = !P.grounded && !CAVE.on && !TINY.on; cruise = clamp(cruise + (air && fw > .6 && !slashWin && !charge.on ? raw * .55 : -raw * 1.6), 0, 1); if (air && P.dash <= 0) speed += 16 * cruise * cruise; }   // 계속 앞으로 날면 22 → 38까지 붙는 순항
  if (P.knock > 0) { P.knock -= dt; if (!SPACE.on) P.vel.y -= 28 * dt; } else if (MV.lengthSq() > 0) { if (MV.length() > 1) MV.normalize(); if (!SPACE.on && !CAVE.on && !KW.on && P.pos.y > 180) speed *= 1 + 2.4 * sstep(180, 420, P.pos.y);   /* 🚀 높은 하늘은 공기가 옅어 더 빨라요 → 우주까지 금방 */ const vy = P.vel.y; P.vel.lerp(MV.multiplyScalar(speed), Math.min(1, dt * (P.dash > 0 ? 7 : 2.2))); if (MV.y === 0) P.vel.y = vy; } else { const vy = P.vel.y; P.vel.multiplyScalar(Math.pow(.35, dt)); P.vel.y = vy; }   // 묵직한 가속·관성
  { const st = Math.max(1, Math.min(16, Math.ceil(P.vel.length() * dt / .4)));   // 빠르게 움직여도 벽을 뚫지 않게 잘게 나눠 이동
    for (let si = 0; si < st; si++) { P.pos.addScaledVector(P.vel, dt / st); collideCave(); if (collideBuildings(dt / st)) break; } }
  { const gh = heightAt(P.pos.x, P.pos.z);   // 맞고 날아가 땅에 처박히면 지형이 부서져요
    if (!CAVE.on && P.knock > 0 && P.pos.y <= gh + .05 && P.vel.length() > 14) { crater(_t1.set(P.pos.x, 0, P.pos.z), 4, 1.8); impact(1); shake = Math.max(shake, .9); sfx.boom(.7); P.vel.multiplyScalar(.25); P.knock = 0; }
    if (!SPACE.on) P.pos.y = clamp(P.pos.y, gh, KW.on || TINY.on || story ? 280 : CEIL);   /* 하늘 끝(640m)을 넘으면 우주 */
    const upRaw = keys.Space || held.up, up = upRaw && !CAVE.on, sup = supportH(P.pos.x, P.pos.z, P.pos.y), alt = P.pos.y - sup;   /* 땅(지붕)에 붙어서 걸어요: 위 버튼을 안 누르면 비탈을 따라 내려가고, 낮게 뜨면 내려앉아요 */
    P.grounded = alt < .35;
    if (P.grounded) P.coyote = .12; else P.coyote = Math.max(0, (P.coyote || 0) - dt); if (upRaw && !P.jumpLock) P.jbuf = .12; else P.jbuf = Math.max(0, (P.jbuf || 0) - dt);   /* 코요테 타임·점프 입력 저장: 가장자리에서 살짝 늦게 눌러도 점프 */
    if (P.jbuf > 0 && P.coyote > 0 && !P.jumpLock && P.down <= 0 && !CAVE.hid) { P.vel.y = CAVE.on ? 11 : 24; P.jumpLock = true; P.jbuf = P.coyote = 0; sfx.whoosh(); }   /* 땅에서 위 = 점프 (꾹 누르면 계속 날아올라요) */
    if (!upRaw) P.jumpLock = false;
    if (P.hover && alt < .35 && !up && P.vel.y <= 0) P.hover = false;
    if (climb.cling || climb.hop || warp) { P.vel.y = 0; }
    else if (SPACE.on) { if (P.knock <= 0 && !up) { if (alt < 2.4 && P.vel.y < 6 && MV.y >= 0) { P.pos.y += (sup - P.pos.y) * Math.min(1, dt * 8); if (P.vel.y < 0) P.vel.y = 0; } else if (glide !== 2 && MV.y === 0) P.vel.y *= 1 - Math.min(1, dt * 1.6); } }   /* 🌌 무중력: 손을 놓으면 떠 있어요 */
    else if (!up && P.knock <= 0 && P.down <= 0 && ((P.hover && handCam.on) || held.sky || keys.KeyH || P.floatT > 0 || glide) && !held.down && alt >= 2.4) { if (glide !== 2) P.vel.y *= 1 - Math.min(1, dt * 6); }   /* 손 모드로 날아오르면 손이 사라져도 그 높이에 떠 있어요 */
    else if (!up && P.knock <= 0 && P.down <= 0) { if (alt < 2.4 && P.vel.y < 6) { P.pos.y += (sup - P.pos.y) * Math.min(1, dt * 16); if (P.vel.y < 0) P.vel.y = 0; } else if (P.pos.y < WATER) { P.vel.y = Math.max(P.vel.y - 7 * dt, -9); P.vel.x *= 1 - Math.min(1, dt * 1.2); P.vel.z *= 1 - Math.min(1, dt * 1.2); } else P.vel.y = Math.max(P.vel.y - 34 * dt, -48); } }   /* 위를 놓으면 떨어져 착지 · 물속에선 천천히 가라앉아요 */
  if (!CAVE.on && !SPACE.on) { P.pos.x = clamp(P.pos.x, -290, 290); P.pos.z = clamp(P.pos.z, -290, 290); }   /* 바다와 섬까지 넓어진 맵 */   // 맵 밖 들판까지 날아가 마왕 뒤로 돌 수 있어요
  collideBuildings();
  hero.position.copy(P.pos); updateAcro(dt);
  { const hs = Math.hypot(P.vel.x, P.vel.z), M0 = hero.userData.motion, casting = (M0 && M0.castAt && performance.now() * .001 - M0.castAt < .7) || skc.key || charge.on || slashWin;
    const want = casting || hs < 1.5 ? P.yaw + Math.PI : Math.atan2(P.vel.x, P.vel.z);   /* 팟게임처럼 이동 방향을 바라봐요 */
    P.face = P.face ?? want; let dd = want - P.face; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); P.face += dd * Math.min(1, raw * (casting ? 16 : 10)); hero.rotation.y = P.face; }
  boilT -= raw; if (boilT < 0) { boilT = .09; for (const m of inkParts) m.scale.setScalar(rnd(1.1, 1.19)); }   // 선 떨림(손그림 보일)
  castGlowT = Math.max(0, castGlowT - raw); { const on = charge.on ? Math.min(1, charge.t * 2) : castGlowT / .45;
    handGlow.position.copy(P.pos).add(_v.set(0, 1.7, 0)).addScaledVector(aimDir(), 1.1).addScaledVector(Rt, .45); handGlow.material.opacity = on * .9; handGlow.scale.setScalar(1.6 + on * 1.6 + Math.sin(time * 30) * .15); }
  { const gh0 = heightAt(P.pos.x, P.pos.z); if (P.pos.y - gh0 < .3 && Math.hypot(P.vel.x, P.vel.z) > 8 && Math.random() < .25) puff(_t1.set(P.pos.x, gh0 + .3, P.pos.z), 1.6, 0xb8b2a6, .8); }   // 발밑 흙먼지
  hero.userData.handFollow = draw.id !== null && draw.pts.length ? { on: true, x: clamp((draw.pts[draw.pts.length - 1].x / innerWidth - .5) * 2, -1, 1), y: clamp((.5 - draw.pts[draw.pts.length - 1].y / innerHeight) * 2, -1, 1), prepared: true } : null;

  // 카메라
  BACK.set(0, 0, 1).applyEuler(LOOKE.set(P.pitch, P.yaw, 0));
  if (fp) {   // 1인칭: 머리 위치에서 그대로 봐요
    camPos.copy(P.pos).add(_v.set(0, 2.6, 0)); camera.position.copy(camPos).addScaledVector(BACK, camKick * .3); camera.rotation.set(P.pitch, P.yaw, 0, 'YXZ');
  } else {
    const want = _t1.copy(P.pos).addScaledVector(BACK, TINY.on ? 3.4 : (9 + clamp((P.vel.length() - 24) * .07, 0, 2.6)) * camK).add(_v.set(0, TINY.on ? 1.05 : 3.4 * camK, 0)); want.y = Math.max(want.y, heightAt(want.x, want.z) + .5);
    camPos.lerp(want, 1 - Math.pow(.002, raw)); camera.position.copy(camPos).addScaledVector(BACK, camKick);
    { const head = _t2.copy(P.pos).add(_v.set(0, TINY.on ? .75 : 2.2, 0)), f = segBuildings(head, camera.position); if (f < 1) { camera.position.lerpVectors(head, camera.position, Math.max(.08, f - .04)); camPos.copy(camera.position); }
      if (!CAVE.on && !TINY.on) { const c = camera.position; let up = 0; const hd = c.distanceTo(head); if (hd < 2) c.y += (2 - hd) * 1.1;   /* 벽에 밀려 모자가 화면을 가리지 않게 */ for (let i = 1; i <= 5; i++) { const t = i / 5; up = Math.max(up, (heightAt(head.x + (c.x - head.x) * t, head.z + (c.z - head.z) * t) + .5 - (head.y + (c.y - head.y) * t)) / t); } if (up > 0) c.y += Math.min(up, 9); } }   // 벽 뒤로 카메라가 들어가지 않게
    if (CAVE.on) { const h = _t3.copy(P.pos).add(_v.set(0, .75, 0)), c = camera.position; let k = 1; for (let i = 1; i <= 12; i++) { const t = i / 12; if (caveSolid(h.x + (c.x - h.x) * t, h.z + (c.z - h.z) * t)) { k = Math.max(.1, (i - 1.5) / 12); break; } } c.lerpVectors(h, c, k); c.y = Math.min(c.y, 6.2); camPos.copy(c); }   // 🕳 동굴 벽·천장 뒤로 카메라가 안 들어가게
    camera.lookAt(_t2.copy(P.pos).add(_v.set(0, TINY.on ? 1.6 : 2.2, 0)).addScaledVector(BACK, -6));
  }
  { let dy = P.yaw - (camYawPrev ?? P.yaw); dy = Math.atan2(Math.sin(dy), Math.cos(dy)); camYawPrev = P.yaw; const rate = dy / Math.max(.008, raw);   /* 🎥 빠르게 돌면 화면이 살짝 기울고 당겨져서 입체감 */
    camRollV += (clamp(rate * .05, -.16, .16) - camRollV) * Math.min(1, raw * 7); camTurnF += (Math.min(9, Math.abs(rate) * 2.4) - camTurnF) * Math.min(1, raw * 6); { const lat = CAVE.on || TINY.on || P.grounded ? 0 : clamp(-(P.vel.x * Rt.x + P.vel.z * Rt.z) * .0052, -.17, .17); camBank += (lat - camBank) * Math.min(1, raw * 4.5); } const rl = camRollV + camBank; if (Math.abs(rl) > .001) camera.rotateZ(rl); }
  { const uw = !CAVE.on && camera.position.y < WATER - .2;   /* 🌊 물속: 파랗고 뿌연 시야 + 거품 */
    if (uw && !UW.on) { UW.on = true; UW.c.copy(scene.fog.color); UW.n = scene.fog.near; UW.f = scene.fog.far; scene.fog.color.setHex(0x1b5f80); scene.fog.near = 1; scene.fog.far = 70; scene.background = null; }
    else if (!uw && UW.on) { UW.on = false; scene.fog.color.copy(UW.c); scene.fog.near = UW.n; scene.fog.far = UW.f; }
    if (uw && Math.random() < .25) spark(_t1.copy(P.pos).add(_v.set(rnd(-1, 1), rnd(.5, 2), rnd(-1, 1))), _v2.set(rnd(-.5, .5), rnd(2, 4), rnd(-.5, .5)), 0xdff6ff, .9, 0); }
  if (CAVE.on) introT = 0; if (!started || introT > 0) {   /* 🎬 첫 화면: 도시를 천천히 돌아보다가, 시작하면 주인공 뒤로 내려앉아요 */
    menuT += raw; const a = .55 + menuT * .035, mp = _mc.set(Math.cos(a) * 168, 62 + Math.sin(menuT * .11) * 14, Math.sin(a) * 168), k = started ? 1 - Math.pow(1 - Math.min(1, 1 - introT / 2.4), 3) : 0; if (started) introT -= raw;
    _mq.copy(camera.quaternion); _mp.copy(camera.position); camera.position.copy(mp); camera.lookAt(0, 38, 0); camera.quaternion.slerp(_mq, k); camera.position.lerp(_mp, k); }
  if (window.__camFix) { const F = window.__camFix; camera.position.set(...F.p); camera.lookAt(...F.l); }   /* 전/후 비교용 고정 카메라 (개발용) */
  camKick *= Math.pow(.01, raw); hero.visible = !fp; if (fp) trail.visible = false;
  const fovT = scope ? 22 : (P.dash > 0 ? fovBase + 22 : fovBase + Math.min(10, P.vel.length() * .2)) + fovPunch + camTurnF - (handCam.on && handCam.reachL ? clamp((handCam.reachL - 40) / 240, -.15, 1) * 16 : 0);   /* 멀리 겨눌수록 살짝 당겨 보여요 */ fovPunch *= Math.pow(.05, raw); camera.fov += (fovT - camera.fov) * Math.min(1, raw * 6); camera.updateProjectionMatrix();
  if (shake > 0) { camera.position.add(_v.set(rnd(-.5, .5) * shake, rnd(-.5, .5) * shake, rnd(-.5, .5) * shake)); shake = Math.max(0, shake - raw * 2.5); }
  sun.target.position.set(Math.round(P.pos.x / 3) * 3, Math.round(P.pos.y / 3) * 3, Math.round(P.pos.z / 3) * 3); sun.position.copy(sun.target.position).add(_v.set(90, 180, 56));   /* 그림자 기준점을 3m씩 끊어 떨림을 없애요 */

  updateAim(); updateLock(raw); updateSlashWin(raw); updateStory(); updateStoryHud(); updateCharge(raw); updateSkillCharge(raw); darkTarget = 0; updateBarrier(raw); bossJoltUndo(); runBoss(dt); bossJoltApply(raw); if (NET.guest) withLock(() => updateOrbs(dt)); else updateOrbs(dt); updateNet(raw); updateDmg(raw);
  if (!boss && started && bossAuto > 0 && !SPACE.on) { bossAuto -= raw; if (bossAuto <= 0) summonBoss(); }   // 시작 50초 뒤 마왕 등장
  for (let i = spells.length - 1; i >= 0; i--) if (!spells[i].update.call(spells[i], dt)) spells.splice(i, 1);
  darkK += (darkTarget - darkK) * Math.min(1, raw * 3); { const L = LIGHT_K(); hemi.intensity = 1.15 * (1 - .6 * darkK) * L[0]; sun.intensity = 2.2 * (1 - .7 * darkK) * L[1]; }   /* 밤·동굴 밝기가 매 프레임 낮 밝기로 덮이던 문제 수정 */
  updateChunks(dt); updateFX(dt); updateCracks(dt); updateGlows(dt); updateDecoy(dt); updateWarp(dt); updateClimb(dt); updateSwarm(dt); updateArmy(dt); updateCave(dt); updateFoeLod(raw); updateKingWorld(dt); updateSpace(dt); updateFinal(dt); updateHorde(dt); tickBoneHands(dt); updateFlow(raw); if (!talking) updateEnemies(dt, time); updateTrail();
  fixNormals();   /* v54: 파인 부분만 법선 재계산 (프레임당 한 번) */
  if (P.vel.length() > 30 && Math.random() < .3) puff(_t1.copy(P.pos).setY(Math.max(heightAt(P.pos.x, P.pos.z) + .5, P.pos.y)), 3, 0xb8bcc4, 1.2);
  { const sp = P.vel.length(), fast = !CAVE.on && !TINY.on; ACT.tick(dt, raw, { vel: P.vel, speed: TINY.on ? sp * .5 : sp, dash: P.dash, cave: CAVE.on, night: TINY.night, floor: fxGround, stop: hitstop > 0, spark: (p, v) => spark(p, v, Math.random() < .6 ? 0xffa050 : 0xffe0a0, .45, 8) }); flightFx(raw, sp, fast); }
  drawOverlay(raw, P.dash > 0 ? .55 : 0); drawShatter(raw); drawComics(raw); drawSlash();

  QUEST.tick(raw, questState(raw), qProj); MUSIC.tick(AC, raw, { heat: heat(), mode: CAVE.on ? 'cave' : 'day', on: CFG.bgm && !CFG.mute, vol: .42 });
  document.body.classList.toggle('scope', scope);
  toon.uniforms.dom.value = domainAmt; toon.uniforms.hor.value += ((CAVE.hid ? 1.45 : CAVE.on ? (REAL ? .75 : 1) : SPACE.on ? 0 : KW.on ? .1 : TINY.night ? .45 : 0) - toon.uniforms.hor.value) * Math.min(1, raw * 2); toon.uniforms.tm.value = (time % 100);
  toon.uniforms.imp.value = impactT > 0 ? (impactT % 2 ? 2 : 1) : 0; if (impactT > 0) impactT--;
  spaceAir(raw); RUINS.tick(time);
  const MODE = SPACE.on || CAVE.on ? 'cave' : KW.on ? 'king' : TINY.night ? 'night' : 'day'; CITY.tick(dt, time, MODE);
  if (!SPACE.on && (lostT -= raw) < 0) { lostT = .7; let n = 0; for (const b of buildings) if (b.userData.id && !b.userData.slab) n++; cityN = Math.max(cityN, n); lostK = clamp((cityN - n) / (cityN * .62), 0, 1); }
  DIS.tick(dt, MODE, TINY.on, P.pos.x, P.pos.z, lostK); warSky(); prismTick(dt); toon.uniforms.uRuin.value = DIS.ruin * (CAVE.on || KW.on || SPACE.on ? 0 : 1); if (REAL) { REAL.U.uTm.value = time % 1000; DIS.AL.forEach((a, i) => REAL.U.uAl.value[i].copy(a)); }
  if (REAL) { REAL.tick(raw, time, SPACE.on ? 'space' : MODE, SUN_U.uHeat.value, fxGround); const nt = SPACE.on || CAVE.on || TINY.night; bloom.strength = KW.on ? .34 : nt ? .5 : .3; bloom.threshold = KW.on ? 1.05 : nt ? .8 : 1; REAL.pre(sun, hemi); }
  if (isTouch) { renderer.shadowMap.autoUpdate = false; if ((shF = (shF + 1) % shDiv) === 0) renderer.shadowMap.needsUpdate = true; }   // 그림자는 shDiv번에 한 번만 다시 그려요 (느릴수록 자동 그래픽이 간격을 늘려요)
  composer.render(); if (REAL) REAL.post(sun, hemi);
  if (wantSnap) { wantSnap = false; takeSnap(); }
}
tick();

// 디버그·테스트용
setupInviteUi(); setupSettings(); if (CFG.q === 'low') applyQuality();
$('story').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); storyNext(); });
{ if ($('contb')) $('contb').style.display = 'none'; }   // 통합 모드라 스토리 이어하기 없음
window.__sb = { FIN, finalEnter, finHit, PRAY, handCam, SPACE, SPC, spaceEnter, spaceLeave, eatEarth, spaceGateUse, updateSpace, REAPER, castDomain, skillChargeStart, skillChargeEnd, skc, DCH, SLABS, domR, slashWin: () => slashWin, look, zoltraak, prismUp, DIS, CITY, cheat, trySeal, sealCast, prismNuke, gasBlast, killTrees, NET, LINK, ghosts, WLOG, bossDo, castCleave, cleaveDrawn, QUEST, MUSIC, questState, quickCut, heat, ACT, acroOnDash, slashSwing, slashEnemy, cutBuilding, shatter, CITY, withSeed, time: () => time, caveLOS, keys, stick, cavePath, caveCellNear, REAL, ARMY, armyWave, toggleHide, hideNear, CHB, bossLife, P, say, BT, BTlast, bossSense, THREE, updateHorde, reset, updateAntKing, STAGE, KW, kingWorldEnter, getFp: () => fp, IMPS, forceLod: () => { foeT = 0; updateFoeLod(0); }, FOES, renderer, composer, scene, caveC, CAVE, caveEnter, caveExit, STAGE, stageBossKind, stageBossName, stageBossDown, stageCaveClear, spawnHorde, setNight, setDay, spawnPursuer, caveWallBreak, antHurt, castStealth, updateFlow, SW, swarmAlarm, heightAt, castWarp, climbGo, climb, warp: () => warp, setTiny, TINY, spawnRivalAt, fallK, rubble, underRubble, hurtPlayer, held, refl: () => refl, hero, foxMirror, foxPounce, bossHit, cast, storyBegin, decoy: () => decoy, IK, heroRig: () => hero.userData.rig, crater: (a, r, d) => crater(new THREE.Vector3(...a), r, d, true), shatterNear: (x, z) => { let b = null, bd = 1e9; for (const q of buildings) { const d = Math.hypot(q.position.x - x, q.position.z - z); if (d < bd) { bd = d; b = q; } } if (b) shatter(b, b.position.clone().add(new THREE.Vector3(0, b.userData.h * .2, b.userData.d / 2)), 40); return b && b.userData.type; }, camRoll: () => camRollV, handProcess, skyQ: () => skyQuakeT, isPinch, handCutStart, AIM, handCut, charge, held, handCam, classifyHand, handGesture, handHold, handCamStart, skc, cd, curSk: () => curSkill, slashWinOn: () => !!slashWin, grab: () => { if (boss) { boss.atk && boss.atk.end && boss.atk.end(); boss.atk = bossGrab(boss); } }, hunt: () => boss && bossBlocker(boss), supportH, castDomain: () => castDomain(), hurt: (n) => hurtPlayer(n), orbs: hostileOrbs, sunThrow: () => { if (boss) boss.atk = bossSunThrow(boss); }, nova: () => boss && bossNova(boss), orbHit, acr: () => ACR, story: () => story, storyNext, storyBegin, MECH: () => MECH, boss: () => boss, enemies, bossHit, AIM, slashDraw, buildings, scope: () => scope, skc, skillChargeStart, skillChargeEnd, chargeStart, chargeEnd, summonBoss, toggleFP, kon: () => KON, skull: () => SKULL, cam: camera, cast, reset, P, started: () => started, start: () => { started = true; $('start')?.remove(); } };
