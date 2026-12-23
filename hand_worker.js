/* 손 인식 전용 작업자 — 게임 화면과 따로 돌아서 인식하는 동안에도 화면이 멈추지 않아요.
   MediaPipe Hand Landmarker (Apache-2.0). 카메라 장면은 이 기기 안에서만 처리하고 어디에도 보내지 않아요. */
let lm = null, mk = null, dlg = 'GPU', nh = 1;
self.onmessage = async (e) => {
  const m = e.data;
  if (m.type === 'init') {
    try {
      const V = await import(m.base + 'vision_bundle.mjs');
      const fs = await V.FilesetResolver.forVisionTasks(m.base + 'wasm');
      mk = (d) => V.HandLandmarker.createFromOptions(fs, {
        baseOptions: { modelAssetPath: m.base + 'hand_landmarker.task', delegate: d },
        runningMode: 'VIDEO', numHands: nh, minHandDetectionConfidence: 0.45, minHandPresenceConfidence: 0.45, minTrackingConfidence: 0.4,
      });
      dlg = m.dlg || 'GPU';
      try { lm = await mk(dlg); } catch (err) { dlg = 'CPU'; lm = await mk('CPU'); }
      self.postMessage({ type: 'ready', dlg });
    } catch (err) { self.postMessage({ type: 'error', msg: String(err && err.message || err) }); }
  } else if (m.type === 'swap') {   // 위임 방식 바꾸기 (기본 CPU, 속도 비교 후 GPU로 돌아갈 수도 있어요)
    const to = m.to || 'CPU';
    try { const n = await mk(to); try { lm.close(); } catch (er) {} lm = n; dlg = to; self.postMessage({ type: 'swapped', dlg }); } catch (err) { self.postMessage({ type: 'swapped', dlg }); }
  } else if (m.type === 'hands') {   // 🙏 손바닥이 보일 때만 두 손을 찾아요 (한 손일 때 두 손을 찾으면 두 배 느려져요)
    nh = m.n === 2 ? 2 : 1; try { if (lm) await lm.setOptions({ numHands: nh }); } catch (err) {}
  } else if (m.type === 'frame') {
    let r = null; const t0 = performance.now();
    try { if (lm) r = lm.detectForVideo(m.bmp, m.ts); } catch (err) {}
    const ms = performance.now() - t0;   // 한 장 인식에 걸린 시간 — 더 빠른 방식을 고르는 데 써요
    try { m.bmp.close(); } catch (er) {}
    self.postMessage({ type: 'res', ms, ts: m.ts, L: (r && r.landmarks && r.landmarks[0]) || null, W: (r && r.worldLandmarks && r.worldLandmarks[0]) || null, A: (r && r.landmarks) || [], B: (r && r.worldLandmarks) || [] });
  }
};
