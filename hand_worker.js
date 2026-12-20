/* 손 인식 전용 작업자 — 게임 화면과 따로 돌아서 인식하는 동안에도 화면이 멈추지 않아요.
   MediaPipe Hand Landmarker (Apache-2.0). 카메라 장면은 이 기기 안에서만 처리하고 어디에도 보내지 않아요. */
let lm = null, mk = null, dlg = 'GPU';
self.onmessage = async (e) => {
  const m = e.data;
  if (m.type === 'init') {
    try {
      const V = await import(m.base + 'vision_bundle.mjs');
      const fs = await V.FilesetResolver.forVisionTasks(m.base + 'wasm');
      mk = (d) => V.HandLandmarker.createFromOptions(fs, {
        baseOptions: { modelAssetPath: m.base + 'hand_landmarker.task', delegate: d },
        runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: 0.45, minHandPresenceConfidence: 0.45, minTrackingConfidence: 0.4,
      });
      dlg = m.dlg || 'GPU';
      try { lm = await mk(dlg); } catch (err) { dlg = 'CPU'; lm = await mk('CPU'); }
      self.postMessage({ type: 'ready', dlg });
    } catch (err) { self.postMessage({ type: 'error', msg: String(err && err.message || err) }); }
  } else if (m.type === 'swap') {
    try { const n = await mk('CPU'); try { lm.close(); } catch (er) {} lm = n; dlg = 'CPU'; self.postMessage({ type: 'swapped', dlg }); } catch (err) {}
  } else if (m.type === 'frame') {
    let r = null;
    try { if (lm) r = lm.detectForVideo(m.bmp, m.ts); } catch (err) {}
    try { m.bmp.close(); } catch (er) {}
    self.postMessage({ type: 'res', ts: m.ts, L: (r && r.landmarks && r.landmarks[0]) || null, W: (r && r.worldLandmarks && r.worldLandmarks[0]) || null });
  }
};
