/* 🎙️ 음성 공격 — Web Speech API(ko-KR) 공유 모듈
   연습장·1:1 마법대결·모험이 같은 매칭 규칙을 써요. 음성은 기기/브라우저가 처리하고
   이 게임 서버로 전송하지 않아요(브라우저 음성 인식 서비스 정책은 브라우저를 따라요).
   켤 때 마이크 권한을 명시적으로 요청하고, 거부·미지원이면 이유와 해결법을 알려요. */

export const VOICE_ALIASES = {
  fire: ['화염구', '화염', '불꽃', '불덩이', '파이어', '불꽂', '불꽃아', '불꼿', '화연', '불'],
  frost: ['서리 창', '서리창', '서리', '얼음 창', '얼음창', '얼음', '어름', '얼름', '얼은', '서리짱'],
  meteor: ['유성 낙하', '유성', '운석', '별똥별', '운색', '운석아'],
  volley: ['삼연사', '연사', '화살 세 발'],
  rain: ['화살비', '화살 비'],
  pierce: ['바람 관통', '관통', '바람 화살'],
  wave: ['검기', '초승달'],
  whirl: ['회오리 베기', '회오리'],
  slam: ['대지 강타', '강타', '내려찍기'],
  blackhole: ['블랙홀', '블랙 홀', '블렉홀', '블랙콜', '검은 구멍', '검정 구멍'],
  voidgrip: ['공허의 움켜쥠', '움켜쥐어', '움켜쥠', '움켜줘', '움켜쥐', '거대한 팔', '공허의 손', '공허'],
  kon: ['차원 여우', '여우 소환', '물어버려', '콘', '콩', '여우'],
  sinkhole: ['싱크홀', '싱크 홀', '씽크홀', '싱크콜', '소용돌이 구멍', '바닥 구멍', '구멍으로 떨어져'],
  bigslash: ['크게 베어', '베어버려', '네 조각', '사등분', '베기', '배기', '베어', '배어'],
  dash: ['대쉬해줘', '대쉬', '대시', '대쉬해', '대씨', '피하기', '피해줘'],
  barrier: ['완전 결계', '완전결계', '결계 쳐', '결계', '결게', '완전결게', '결계해', '결계쳐'],
  domain: ['영역전개', '영역 전개', '영역전게', '영역 전개해', '영역전개해', '영역전개합니다', '영역전개한다', '영역전개할게', '영력전개', '영억전개', '영역천개', '영역전개다', '영역'],
  slow: ['슬로우', '슬로', '실로우', '슬로모션', '느리게'],
  aptdrop: ['아파트 낙하', '아파트 떨어져', '아파트'],
  tidal: ['차원 파도', '물 회오리', '파도'],
  tsunami: ['성벽 쓰나미', '쓰나미', '츠나미', '물벽'],
  runebeam: ['에너지파', '에너지 파', '에너지빔', '에너지 빔', '파동포', '기공파', '룬 빔', '룬빔'],
  firewave: ['화염 파도', '불 파도', '화염 물결'],
  terra: ['지형 가르기', '땅 가르기', '지형', '홍해'],
  shadow: ['그림자 이동', '그림자이동', '그림자', '순간이동'],
  rise: ['하늘 끝까지', '올라가', '상승', '높이 날아', '날아올라'],
  dive: ['급강하', '내려가', '하강', '떨어져'],
  land: ['착륙해', '착륙'], 
};
export const VOICE_LABEL = { barrier:'결계', fire:'1번 불꽃', frost:'2번 얼음', meteor:'3번 운석', blackhole:'4번 블랙홀', voidgrip:'5번 움켜쥠', kon:'6번 콘', sinkhole:'7번 싱크홀', bigslash:'8번 베기', aptdrop:'9번 아파트 낙하', tidal:'10번 차원 파도', runebeam:'11번 에너지파', firewave:'12번 화염 파도', terra:'13번 지형 가르기', shadow:'18번 그림자 이동', domain:'영역전개', dash:'대쉬', slow:'슬로우', rise:'상승', dive:'급강하', land:'착륙' };
const norm = (s) => {
  let t = String(s || '').normalize('NFKC').replace(/[\s.,!?~·…"'“”‘’()[\]]/g, '').toLowerCase();
  t = t.replace(/[０-９]/g, (c) => String(c.charCodeAt(0) - 65248));
  for (let i = 0; i < 3; i++) t = t.replace(/(해주세요|해줘요|해줘|해라|해요|스킬|공격|발동|써줘|써라|입니다|이에요|예요|요|아|야)$/, '');
  return t;
};
const TEN_KEYS = ['fire','frost','meteor','blackhole','voidgrip','kon','sinkhole','bigslash','aptdrop','tidal','runebeam','firewave','terra'];
const NUM_KEY = {18:'shadow'};
/* 한국어 숫자: 한자음·고유어·붙여 말하기 + 자주 나는 오인식 변형.
   단독 한 글자(일/이/사/오…)는 문장 전체가 그 말일 때만 높은 점수, '번'이 붙으면 확정 점수. */
const NUM_FORMS = [
  [18,['십팔','열여덟','18']],[13,['십삼','열셋','13']],[12,['십이','열둘','12']],[11,['십일','열하나','11']],[10,['십','열','10']],
  [9,['아홉','구']],[8,['여덟','팔']],[7,['일곱','칠']],[6,['여섯','육','륙']],[5,['다섯','오']],
  [4,['넷','네','사']],[3,['셋','세','삼','상']],[2,['둘','두','이']],[1,['하나','한','일']],[0,['영','공','빵','0']],
];
const NUM_MISHEAR = { '십팔번':18,'시팔번':18,'열여덟번':18,'십삼번':13,'시삼번':13,'십싼번':13,'십이번':12,'시이번':12,'십일번':11,'시일번':11,'십번':10,'열번':10,'구번':9,'아홉번':9,'팔번':8,'여덟번':8,'칠번':7,'일곱번':7,'육번':6,'여섯번':6,'오번':5,'다섯번':5,'사번':4,'넷번':4,'삼번':3,'상번':3,'셋번':3,'이번':2,'둘번':2,'일번':1,'하나번':1,'영번':0,'공번':0 };
function editDist(a,b){ const m=a.length,n=b.length; if(Math.abs(m-n)>2)return 9; const d=Array.from({length:m+1},(_,i)=>[i,...Array(n).fill(0)]); for(let j=0;j<=n;j++)d[0][j]=j;
  for(let i=1;i<=m;i++)for(let j=1;j<=n;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1)); return d[m][n]; }
/* 💀 영역전개 우선 규칙 — 첫 음절 '영'을 0번으로 오인하지 않게 해요.
   결계는 '결계'라고 부르고, 예전 '0번/영번/공번'도 결계로 받되 표시명은 결계예요. */
const DOMAIN_LIKE = ['영역전개','영역전게','영력전개','영억전개','영역천개','영역전개해','영역전개합니다','영역전개한다'];
function domainLikeScore(t) {
  if (!t) return 0;
  if (DOMAIN_LIKE.some((a) => t === a || t.includes(a))) return 118;
  if (t.includes('영역') && /(전|천|게|개|해|다|합니다)/.test(t)) return 112;
  if (t.length >= 3 && t.length <= 8 && editDist(t, '영역전개') <= 2) return 104;
  if (/^영.{1,3}(전|천)(개|게)/.test(t)) return 108;
  return 0;
}
function explicitBarrierText(t) {
  return /(^|[^0-9])(0번|영번|공번|결계|결게)/.test(t) || t === '0' || t === '영' || t === '공';
}
/** 한 후보 문장의 명령 점수 목록 — 정확 일치 > 번호+번 > 포함 > 유사 발음 순 */
export function scoreVoiceText(text, allowedKeys = null) {
  const t = norm(text); if (!t) return [];
  const out = new Map();
  const add = (key, score, why) => { if (allowedKeys && !allowedKeys.includes(key)) return;
    const prev = out.get(key); if (!prev || score > prev.score) out.set(key, { key, score, why, label: VOICE_LABEL[key] || key }); };
  const keyOfNum = (n) => n === 0 ? 'barrier' : (NUM_KEY[n] || TEN_KEYS[n - 1]);
  const dScore = domainLikeScore(t);
  if (dScore) add('domain', dScore, '영역전개 우선');
  // 오인식 통째 사전 (예: 상번→3번, 시삼번→13번)
  for (const [form, n] of Object.entries(NUM_MISHEAR)) if (t === form || t.startsWith(form)) add(keyOfNum(n), 105, '번호 오인식 보정');
  // 숫자+번/뻔/본/펀 (붙여 말하기 포함)
  const bun = t.match(/(18|13|12|11|10|[0-9]|십팔|열여덟|십삼|열셋|십이|열둘|십일|열하나|십|열|아홉|여덟|일곱|여섯|다섯|하나|넷|셋|둘|구|팔|칠|육|륙|오|사|삼|상|이|일|영|공)(?:번|뻔|본|펀|번이|번째)/);
  if (bun) { const form = NUM_FORMS.find(([,fs]) => fs.includes(bun[1])); const n = /^\d+$/.test(bun[1]) ? +bun[1] : (bun[1]==='상' ? 3 : form && form[0]);
    if (n != null && n >= 0 && (n <= 13 || n === 18)) add(keyOfNum(n), 100, '번호+번'); }
  // 숫자만 말한 경우: 전체가 숫자일 때만 (부분 인식 조기 발동용, 단독 한 글자는 조금 낮게)
  for (const [n, forms] of NUM_FORMS) for (const f of forms) {
    if (t === f) add(keyOfNum(n), f.length >= 2 || /^\d+$/.test(f) ? 90 : 84, '숫자만');
    else if (t === f + '번') add(keyOfNum(n), 100, '번호+번');
  }
  // 스킬 이름 별칭
  for (const [key, aliases] of Object.entries(VOICE_ALIASES)) for (const a0 of aliases) {
    const a = norm(a0); if (!a) continue;
    if (t === a) add(key, 95, '이름 정확');
    else if (t.includes(a)) add(key, 78 + Math.min(14, a.length * 2), '이름 포함');
    else if (a.length >= 3) { const d = editDist(t, a);
      if (d === 1) add(key, 68, '유사 발음');
      else if (d === 2 && a.length >= 5) add(key, 56, '유사 발음(2)');
      else if (t.length > a.length) { // 문장 속 한 글자 틀린 별칭 찾기
        for (let i = 0; i + a.length <= t.length; i++) if (editDist(t.slice(i, i + a.length), a) === 1) { add(key, 64, '문장 속 유사 발음'); break; } }
    }
  }
  if (dScore && !explicitBarrierText(t)) out.delete('barrier');
  return [...out.values()].sort((a,b) => b.score - a.score);
}
/** 후보 5개 전부 점수화해 가장 그럴듯한 명령 선택. 애매하면 ambiguous=true(발동 금지, 표시만) */
export function parseVoiceCandidates(cands, allowedKeys = null) {
  const list = (Array.isArray(cands) ? cands : [cands]).map((c) =>
    typeof c === 'string' ? { text: c, confidence: 0 } : { text: String(c?.text ?? c?.transcript ?? ''), confidence: +c?.confidence || 0 }).filter((c) => c.text.trim());
  const best = new Map();
  list.forEach((c, rank) => {
    for (const hit of scoreVoiceText(c.text, allowedKeys)) {
      const score = hit.score + Math.max(0, 4 - rank) * 1.5 + Math.min(1, Math.max(0, c.confidence)) * 6;
      const prev = best.get(hit.key);
      if (!prev || score > prev.score) best.set(hit.key, { ...hit, score: Math.round(score * 10) / 10, text: c.text.trim(), rank });
    }
  });
  const ranked = [...best.values()].sort((a,b) => b.score - a.score);
  if (!ranked.length) return { key: null, score: 0, text: list[0]?.text || '', ambiguous: false, ranked: [] };
  let top = ranked[0], second = ranked[1];
  const domainHit = ranked.find((x) => x.key === 'domain');
  const barrierHit = ranked.find((x) => x.key === 'barrier');
  let confirm = false;
  if (domainHit && barrierHit && Math.abs(domainHit.score - barrierHit.score) < 18) {
    // 애매하면 영역전개 우선 + 확인 표시(결계로 잘못 나가지 않게)
    top = { ...domainHit, score: Math.max(domainHit.score, barrierHit.score + 1), why: '영역전개 우선 확인', label: '영역전개 ✓확인' };
    second = barrierHit; confirm = true;
  }
  const ambiguous = !confirm && !!second && top.score < 80 && (top.score - second.score) < 4;   // v73 애매 판정 완화 — 바로 듣기
  return { ...top, ambiguous, confirm, second: second || null, ranked };
}
/** 🎙️🎙️ 두 스킬 연달아 부르기: "1번 2번"·"불꽃 얼음"·"결계 에너지파" 순서대로 최대 2개.
   등장 위치 순으로 정렬하고, 같은 키 중복·영역전개 오인식은 제거해요. */
export function parseVoiceSequence(text, allowedKeys = null) {
  const t = norm(text); if (!t) return [];
  const hits = [];
  const push = (key, idx, score) => { if (!key || (allowedKeys && !allowedKeys.includes(key))) return;
    const prev = hits.find((h) => h.key === key); if (prev) { prev.idx = Math.min(prev.idx, idx); prev.score = Math.max(prev.score, score); } else hits.push({ key, idx, score }); };
  const keyOfNum = (n) => n === 0 ? 'barrier' : (NUM_KEY[n] || TEN_KEYS[n - 1]);
  const numRe = /(18|13|12|11|10|[0-9]|십팔|열여덟|십삼|열셋|십이|열둘|십일|열하나|십|열|아홉|여덟|일곱|여섯|다섯|넷|셋|둘|하나|구|팔|칠|육|륙|오|사|삼|상|이|일|영|공)(?:번|뻔|본|펀|번째)/g;
  let m; while ((m = numRe.exec(t))) { const form = NUM_FORMS.find(([, fs]) => fs.includes(m[1]));
    const n = /^\d+$/.test(m[1]) ? +m[1] : (m[1] === '상' ? 3 : form && form[0]);
    if (n != null && n >= 0 && (n <= 13 || n === 18)) push(keyOfNum(n), m.index, 100); }
  for (const [form, n] of Object.entries(NUM_MISHEAR)) { const i = t.indexOf(form); if (i >= 0) push(keyOfNum(n), i, 105); }
  if (domainLikeScore(t)) push('domain', Math.max(0, t.indexOf('영역')), 118);
  for (const [key, aliases] of Object.entries(VOICE_ALIASES)) for (const a0 of aliases) {
    const a = norm(a0); if (!a || a.length < 2) continue; const i = t.indexOf(a);
    if (i >= 0) push(key, i, 78 + Math.min(14, a.length * 2)); }
  if (hits.some((h) => h.key === 'domain') && !explicitBarrierText(t)) {
    const bi = hits.findIndex((h) => h.key === 'barrier'); if (bi >= 0) hits.splice(bi, 1); }
  return hits.sort((a, b) => a.idx - b.idx || b.score - a.score).slice(0, 2).map((h) => h.key);
}
/* 🎯 v75 번호 즉시 발동: "1번"만 외쳐도 바로 나갑니다. "선택"이라고 할 때만 선택만 해요. */
export function voiceIntent(text, key) {
  const t = String(text || '');
  if (/선택|준비/.test(t) && !/스킬|발동|공격|쏴/.test(t)) return 'select';
  return 'fire';
}
export function matchVoiceSkill(text, allowedKeys = null) {
  const r = parseVoiceCandidates([text], allowedKeys);
  return r.key && !r.ambiguous && r.score >= 56 ? r.key : null;
}

const isWebView = () => /; wv\)|WebView/i.test(navigator.userAgent || '');
function unsupportedMsg() {
  return isWebView()
    ? '이 앱 버전은 음성 인식을 지원하지 않아요. 마이크 권한이 들어간 새 팟 게임 APK를 설치해 주세요.'
    : '이 브라우저는 음성 인식을 지원하지 않아요. 크롬에서 열거나 버튼으로 공격해 주세요.';
}
const DENIED_MSG = '마이크 권한이 꺼져 있어요. 앱이면 설정 → 앱 → 팟 게임 → 권한 → 마이크를 허용하고, 브라우저면 주소창 🔒 → 마이크 허용 후 다시 눌러 주세요.';

export function createVoice(opts = {}) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const native = window.FarmNativeVoice || null;   // 📱 새 APK 네이티브 음성 인식 브릿지
  let rec = null, on = false, wantOn = false, pausedKeep = false, restartTimer = null, lastFireAt = 0, lastText = '', lastMatch = null; const lastKeyAt = {}; const firedResults = new Map(); let interimKey = '', interimAt = 0;
  let status = (SR || native) ? 'idle' : 'unsupported';
  let reason = '', level = 0, lastHeardAt = 0, silenceTimer = null;
  let lastError = (SR || native) ? '' : 'unsupported';
  let restartWait = 120, heardThisSession = false;   // v68 말한 뒤엔 바로, 조용할 땐 오래 기다려 켜졌다꺼졌다 효과음(시스템 띠롱) 횟수 줄이기
  const coolMs = opts.coolMs ?? 450;   // v75 같은 스킬 연속 입력 짧게   // v73 같은 스킬 연속 입력 빠르게   // v68 같은 스킬 연속 입력 더 빠르게   // 부분인식→최종인식이 1초 뒤 다시 와도 한 번만 (스킬 쿨 0.9초보다 길게)
  function state() { return { supported: !!(SR || native), native: !!native, on, wantOn, lastText, lastMatch, status, lastError, reason, level, webview: isWebView() }; }
  function emit() { if (opts.onState) opts.onState(state()); }
  function fail(kind, msg) {
    try { opts.onDuck && opts.onDuck(false); } catch (e) {}
    wantOn = false; on = false; status = kind === 'denied' ? 'denied' : kind === 'unsupported' ? 'unsupported' : 'error';
    lastError = kind;
    if (opts.onError) opts.onError(kind, msg);
    emit();
    return false;
  }
  /** 마이크 권한을 먼저 명시 요청해요 — 권한 팝업이 확실히 뜨고, 거부 이유를 구분할 수 있어요. */
  async function requestMic() {
    if (!window.isSecureContext) return fail('insecure', '음성 인식은 https 주소에서만 돼요. https 링크로 열어 주세요.');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return true;   // 구형 브라우저는 인식기가 직접 물어봐요
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());   // 권한 확인용 — 실제 수음은 인식기가 해요
      return true;
    } catch (e) {
      const name = (e && e.name) || '';
      if (name === 'NotAllowedError' || name === 'SecurityError') return fail('denied', DENIED_MSG);
      if (name === 'NotFoundError' || name === 'OverconstrainedError') return fail('no-mic', '마이크를 찾지 못했어요. 마이크 연결을 확인하고 다시 눌러 주세요.');
      if (name === 'NotReadableError') return fail('busy', '마이크를 다른 앱이 쓰고 있어요. 그 앱을 닫고 다시 눌러 주세요.');
      return fail('error', `마이크를 열지 못했어요 (${name || '알 수 없음'}). 다시 눌러 보세요.`);
    }
  }
  function handleText(text, isFinal) {
    const cands = (Array.isArray(text) ? text : [text]).map((x) =>
      typeof x === 'string' ? { text: x.trim(), confidence: 0 } : { text: String(x?.text ?? x?.transcript ?? '').trim(), confidence: +x?.confidence || 0 }).filter((x) => x.text);
    if (!cands.length) return false;
    lastText = cands[0].text; lastHeardAt = performance.now(); reason = ''; heardThisSession = true;
    const keys = opts.allowedKeys ? opts.allowedKeys() : null;
    const r = parseVoiceCandidates(cands, keys);   // 후보 5개 전부 점수화
    lastMatch = r.key ? { key: r.key, label: r.label, score: r.score, ambiguous: r.ambiguous, confirm: !!r.confirm, text: r.text, why: r.why } : null;
    if (r.text) lastText = r.text;
    emit();
    // 🎙️🎙️ 연달아 두 스킬: 가장 좋은 후보에서 순서 추출, 0.55초 간격으로 이어서 발동(연계)
    const seq = parseVoiceSequence(cands[0].text, keys);
    const seqIntent = voiceIntent(cands[0].text, seq[0]);
    if (seq.length >= 2 && (isFinal || seq.every((k) => k !== 'domain'))) {
      const nowS = performance.now(), seqId = seq.join('+');
      if (isFinal && interimKey === seqId && nowS - interimAt < 3500) { interimKey = ''; return true; }
      if (nowS - lastFireAt < 220) return true;
      lastFireAt = nowS; seq.forEach((k) => { lastKeyAt[k] = nowS; });
      if (!isFinal) { interimKey = seqId; interimAt = nowS; } else interimKey = '';
      lastMatch = { key: seq[0], label: seq.map((k) => VOICE_LABEL[k] || k).join(' → '), score: 100, ambiguous: false, confirm: false, text: cands[0].text, why: '두 스킬 연계' };
      emit();
      if (opts.onSkill) { const m={...r,intent:seqIntent}; opts.onSkill(seq[0], cands[0].text, m); setTimeout(() => { if (wantOn) opts.onSkill(seq[1], cands[0].text, m); }, 550); }
      return true;
    }
    if (!r.key || r.ambiguous) return false;        // 애매하면 표시만 하고 발동 안 함
    const intent = voiceIntent(r.text, r.key); r.intent = intent;
    // v70 선택은 무해하니 부분인식 낮은 점수도 바로 선택, 발동은 확실할 때만
    if (!isFinal && r.score < (intent === 'select' ? 55 : 62)) return false;   // v75 부분인식 62점부터 즉시 발동(신속)
    if (isFinal && r.score < 56) return false;
    const key = r.key, now = performance.now(), sig = key + ':' + intent;
    if (isFinal && interimKey === sig && now - interimAt < 3500) { interimKey = ''; return true; }
    if (intent === 'fire' && (now - lastFireAt < 120 || now - (lastKeyAt[key] || 0) < coolMs)) return true;
    if (intent === 'fire') { lastFireAt = now; lastKeyAt[key] = now; }
    if (!isFinal) { interimKey = sig; interimAt = now; } else interimKey = '';
    if (opts.onSkill) opts.onSkill(key, r.text, r);
    return true;
  }
  function startNative() {
    window.__farmVoiceResult = (text, isFinal) => { if (wantOn) handleText(text, !!isFinal); };
    window.__farmVoiceState = (st, extra) => {
      if (!wantOn) return;
      if (st === 'listening') { on = true; status = 'listening'; lastError = ''; }
      else if (st === 'requesting') { status = 'requesting'; }
      else if (st === 'rms') { level = Math.max(0, Math.min(1, ((+extra || 0) + 2) / 12)); }
      else if (st === 'reason') { reason = String(extra || ''); }
      else if ((st === 'stopped' || st === 'ended' || st === 'idle') && wantOn && !pausedKeep) { on = false; status = 'listening'; clearTimeout(restartTimer); restartTimer = setTimeout(() => { if (wantOn && !pausedKeep) { try { native.start(); } catch (e) {} } }, heardThisSession ? 60 : 180); heardThisSession = false; }   // v73 바로 다시 듣기 // v68 네이티브도 조용하면 간격 늘려 효과음 줄이기
      emit();
    };
    window.__farmVoiceError = (code) => {
      if (!wantOn) return;
      if (code === 'denied') fail('denied', DENIED_MSG);
      else if (code === 'no-mic') fail('no-mic', '마이크를 찾지 못했어요. 연결을 확인하고 다시 눌러 주세요.');
      else if (code === 'unsupported') fail('unsupported', unsupportedMsg());
      else { lastError = String(code || 'error'); reason = lastError; status = 'listening'; emit(); } // 일시 오류는 앱이 자동 재시작 — 이유만 표시
    };
    try {
      const ok = native.start();
      if (ok === false) return fail('unsupported', unsupportedMsg());
      status = 'requesting'; emit(); return true;
    } catch (e) { return fail('error', '앱 음성 인식을 시작하지 못했어요. 다시 눌러 보세요.'); }
  }
  function startRec() {
    firedResults.clear();
    rec = new SR();
    rec.lang = 'ko-KR';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 5;
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const alts = [...r].map((a) => ({ text: (a.transcript || '').trim(), confidence: a.confidence || 0 })).filter((a) => a.text);
        if (!alts.length) continue;
        const sig = alts[0].text.replace(/\s/g,'');
        if (firedResults.get(i) === sig) continue;   // v70 같은 글자만 중복 방지 — "1번" 뒤 "스킬"이 붙으면 다시 처리
        restartWait = 80;
        const fired = handleText(alts, !!r.isFinal);
        if (fired) firedResults.set(i, sig);
      }
    };
    rec.onerror = (e) => {
      const err = (e && e.error) || 'error';
      if (err === 'not-allowed' || err === 'service-not-allowed') { fail('denied', DENIED_MSG); return; }
      if (err === 'audio-capture') { fail('no-mic', '마이크를 찾지 못했어요. 연결을 확인하고 다시 눌러 주세요.'); return; }
      if (err === 'network') { lastError = 'network'; reason = 'network'; status = 'listening'; emit(); return; } // v67 끊겨도 계속 재시도
      if (err === 'no-speech' || err === 'aborted') { /* 조용하면 브라우저가 끊어요 — onend에서 다시 시작 */ }
      else { lastError = err; if (opts.onError) opts.onError(err, `음성 인식 오류 (${err}). 다시 눌러 보세요.`); }
      emit();
    };
    rec.onend = () => {
      on = false;
      if (wantOn && !pausedKeep) { status = 'listening'; emit(); const w = heardThisSession ? 60 : restartWait; heardThisSession = false; restartWait = Math.min(180, restartWait * 1.3 + 40); setTimeout(() => { if (wantOn && !on && !pausedKeep) startRec(); }, w); } // v68 조용하면 재시작 간격 늘려 띠롱 줄이고, 말한 직후엔 바로 다시 듣기
      else { if (status === 'listening' && !wantOn) status = 'idle'; emit(); }
    };
    try { rec.start(); on = true; status = 'listening'; lastError = ''; emit(); return true; }
    catch (err) { on = false; return fail('error', '음성 인식을 시작하지 못했어요. 다시 눌러 보세요.'); }
  }
  async function start() {
    if (!SR && !native) return fail('unsupported', unsupportedMsg());
    if (wantOn) return true;
    wantOn = true; pausedKeep = false; restartWait = 120; try { opts.onDuck && opts.onDuck(true); } catch (e) {} status = 'requesting'; reason = ''; lastHeardAt = performance.now(); emit();
    clearInterval(silenceTimer);
    silenceTimer = setInterval(() => { if (wantOn && performance.now() - lastHeardAt > 7000 && !reason) { reason = 'no-speech'; emit(); } }, 1000);
    if (native) return startNative();   // 앱: 네이티브가 RECORD_AUDIO 권한 요청 + 인식
    // v65 음악 끊김 방지: getUserMedia로 마이크를 미리 열고 닫으면 오디오 포커스·블루투스 이어폰
    // 모드가 바뀌어 듣던 음악이 멈춰요. 인식기가 직접 권한을 묻도록 두고, 세션은 재생+녹음 믹싱으로.
    try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch (e) {}
    return startRec();
  }
  function pauseKeep() { // v67 백그라운드: 켜짐 의도는 유지하고 세션만 잠깐 멈춤
    pausedKeep = true; on = false; clearTimeout(restartTimer);
    try { native && native.stop(); } catch (e) {}
    try { rec && rec.abort(); } catch (e) {}
    emit();
  }
  function resumeKeep() {
    if (!wantOn) return false;
    pausedKeep = false; restartWait = 120;
    if (native) return startNative();
    return startRec();
  }
  function stop() {
    try { opts.onDuck && opts.onDuck(false); } catch (e) {}
    wantOn = false; pausedKeep = false; clearTimeout(restartTimer); on = false; status = (SR || native) ? 'idle' : 'unsupported'; reason = ''; level = 0; clearInterval(silenceTimer);
    try { native && native.stop(); } catch (e) { }
    try { rec && rec.abort(); } catch (e) { try { rec && rec.stop(); } catch (e2) { } }
    rec = null; emit();
  }
  return {
    start, stop, pauseKeep, resumeKeep,
    toggle: async () => (wantOn ? (stop(), false) : start()),
    state, get on() { return wantOn; }, get supported() { return !!(SR || native); },
  };
}
