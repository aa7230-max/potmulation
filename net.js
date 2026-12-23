/* 🌐 같이 하기 — 연결만 맡아요 (v42). 링크 하나로 들어오고, 끊기면 알아서 다시 붙어요.
   PeerJS(MIT, lib/peerjs) 무료 공개 연결 서버 + 기기끼리 직접 통신(WebRTC). 별 모양: 방장 1 + 친구 2.
   통로 2개: st(위치처럼 새 값만 중요한 것, 빠르고 버려도 됨) · ev(스킬·파괴처럼 하나도 빠지면 안 되는 것). */
const PREFIX = 'potmul-v2-', MAX = 3, ID = /^[\w-]{1,64}$/;
export function makeNet({ onUp, onJoin, onLeave, onMsg, onNote }) {
  let peer = null, mode = 'off', code = '', dead = false, tries = 0, room = null, seq = 0, roomSeen = new Map(), roomBox = {}, ring = [];
  const links = new Map();   // 상대 id → { ev, st, ok, heard }
  const size = (o) => { try { return JSON.stringify(o).length; } catch (e) { return 1e9; } };
  const load = () => (window.Peer ? Promise.resolve() : new Promise((ok, no) => { const go = (src, next) => { const s = document.createElement('script'); s.src = src; s.onload = () => (window.Peer ? ok() : next ? next() : no()); s.onerror = () => (next ? next() : no()); document.head.appendChild(s); }; go(new URL('./lib/peerjs/peerjs.min.js', import.meta.url).href, () => go('https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js')); }));
  const opt = () => Object.assign({ debug: 0 }, window.__peerOpt || {});
  const take = (id, d) => { const L = links.get(id); if (L) L.heard = performance.now(); if (!d || typeof d !== 'object' || size(d) > 60000) return; onMsg(id, d); };
  const wire = (id, c) => { let L = links.get(id); if (!L) links.set(id, (L = { ev: null, st: null, ok: false, heard: performance.now() })); const kind = c.label === 'st' ? 'st' : 'ev'; L[kind] = c; c.on('data', (d) => take(id, d));
    const open = () => { if (kind === 'ev' && !L.ok) { L.ok = true; onJoin(id); } }; if (c.open) open(); else c.on('open', open); c.on('close', () => { if (links.get(id) === L && L[kind] === c && kind === 'ev') drop(id); }); c.on('error', () => {}); };
  const drop = (id) => { const L = links.get(id); if (!L) return; links.delete(id); try { L.ev && L.ev.close(); L.st && L.st.close(); } catch (e) {} if (L.ok) onLeave(id); if (mode === 'guest' && !dead) retry(); };
  const retry = () => { if (dead || mode !== 'guest') return; if (tries++ >= 5) { mode = 'off'; onNote('gone'); onUp('off'); return; } onNote('retry'); setTimeout(() => { if (!dead && mode === 'guest' && !links.size) dial(); }, 700 + tries * 900); };
  const dial = () => { const h = PREFIX + code; if (!peer || peer.destroyed) { boot(null, dial); return; } if (peer.disconnected) { try { peer.reconnect(); } catch (e) {} } const ev = peer.connect(h, { label: 'ev', reliable: true, serialization: 'json' }), st = peer.connect(h, { label: 'st', reliable: false, serialization: 'json' }); if (!ev || !st) { retry(); return; } wire(h, ev); wire(h, st); const L = links.get(h); setTimeout(() => { if (links.get(h) === L && !L.ok) { links.delete(h); try { ev.close(); st.close(); } catch (e) {} retry(); } }, 9000); };
  const boot = (id, then) => { peer = id ? new window.Peer(id, opt()) : new window.Peer(opt()); peer.on('open', () => then && then()); peer.on('disconnected', () => { if (!dead) setTimeout(() => { try { if (peer && !peer.destroyed && peer.disconnected) peer.reconnect(); } catch (e) {} }, 1200); });
    peer.on('error', (e) => { const t = (e && e.type) || ''; if (t === 'unavailable-id' && mode === 'host') { code = mk(); boot(PREFIX + code, () => onUp('host', code)); return; } if (t === 'peer-unavailable') { links.clear(); onNote(tries ? 'retry' : 'noroom'); retry(); return; } if (t === 'network' || t === 'server-error' || t === 'socket-error') { onNote('network'); return; } if (t === 'browser-incompatible') onNote('nosupport'); });
    if (mode === 'host') peer.on('connection', (c) => { if (!links.has(c.peer) && links.size >= MAX - 1) { c.on('open', () => { c.send({ full: 1 }); setTimeout(() => c.close(), 400); }); return; } wire(c.peer, c); }); };
  const mk = () => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', r = crypto.getRandomValues(new Uint8Array(6)); return [...r].map((v) => A[v % A.length]).join(''); };
  const N = {
    get mode() { return mode; }, get code() { return code; }, get id() { return room ? roomBox.me || 'me' : peer ? peer.id : ''; }, get peers() { return [...links.entries()].filter(([, L]) => L.ok).map(([k]) => k); }, get isRoom() { return !!room; },
    async host() { if (mode !== 'off') return; dead = false; mode = 'host'; try { await load(); } catch (e) { mode = 'off'; onNote('network'); return; } code = mk(); boot(PREFIX + code, () => onUp('host', code)); },
    async join(c) { c = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); if (!c || mode !== 'off') return; dead = false; tries = 0; mode = 'guest'; code = c; try { await load(); } catch (e) { mode = 'off'; onNote('network'); return; } boot(null, dial); },
    linked() { tries = 0; onUp('guest', code); },
    send(d, sure = false, only = null, except = null) { if (room) { if (sure) { ring.push([++seq, only, d]); while (ring.length > 40) ring.shift(); roomBox.dirty = 1; } else roomBox.st = d; return; } for (const [id, L] of links) { if (!L.ok || (only && id !== only) || id === except) continue; const c = sure ? L.ev : L.st && L.st.open ? L.st : L.ev; if (!c || !c.open) continue; if (!sure && c.dataChannel && c.dataChannel.bufferedAmount > 60000) continue; try { c.send(d); } catch (e) {} } },
    kick(id) { drop(id); }, leave() { dead = true; for (const id of [...links.keys()]) drop(id); try { peer && peer.destroy(); } catch (e) {} peer = null; mode = 'off'; },
    /* 상대가 말이 없으면(전파 끊김) 정리해요 */
    tick() { if (room) { if (roomBox.dirty || roomBox.st) { const p = { v2: 1, s: roomBox.st || null, e: ring.slice(-24) }; roomBox.dirty = 0; room.presence(p).catch(() => {}); } return; } const t = performance.now(); for (const [id, L] of links) if (L.ok && t - L.heard > 11000) drop(id); },
    /* claude 안에서 열었을 때: 같은 약속을 방 기능으로 흉내 내요 (id가 가장 앞선 사람이 방장) */
    useRoom(r) { room = r; r.onPeers(({ peers }) => { const vs = peers.filter((p) => p.kind === 'viewer'), me = vs.find((p) => p.sameTab) || {}; roomBox.me = me.peer || roomBox.me || 'me'; const ot = vs.filter((p) => !p.sameTab && p.presence && p.presence.v2).slice(0, MAX - 1), ids = new Set(ot.map((p) => p.peer)), want = ot.length ? ([roomBox.me, ...ids].sort()[0] === roomBox.me ? 'host' : 'guest') : 'off'; if (want !== mode) { mode = want; onUp(mode, ''); }
        for (const p of ot) { if (!links.has(p.peer)) { links.set(p.peer, { ok: true, heard: 0 }); const last = (p.presence.e || []).at(-1); roomSeen.set(p.peer, last ? last[0] : 0); onJoin(p.peer); } if (p.presence.s) onMsg(p.peer, p.presence.s); for (const [q, only, d] of p.presence.e || []) if (q > (roomSeen.get(p.peer) || 0)) { roomSeen.set(p.peer, q); if (!only || only === roomBox.me) onMsg(p.peer, d); } }
        for (const id of [...links.keys()]) if (!ids.has(id)) { links.delete(id); onLeave(id); } }); roomBox.st = { hi: 1 }; } };
  return N;
}
