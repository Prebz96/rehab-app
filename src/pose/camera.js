// Kamera + MediaPipe Pose Landmarker. Alt kjører lokalt i nettleseren.
// Ingen video sendes noen steder.

const BASE = import.meta.env.BASE_URL + 'mediapipe';

// Linjer i skjelettet (indekser i MediaPipe Pose).
const BONES = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28],
  [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32],
  [0, 11], [0, 12],
];

let landmarkerPromise = null;

async function loadLandmarker() {
  landmarkerPromise ??= (async () => {
    const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
    const fileset = await FilesetResolver.forVisionTasks(BASE);
    const options = (delegate) => ({
      baseOptions: { modelAssetPath: `${BASE}/pose_landmarker_lite.task`, delegate },
      runningMode: 'VIDEO',
      numPoses: 1,
    });
    try {
      return await PoseLandmarker.createFromOptions(fileset, options('GPU'));
    } catch {
      return PoseLandmarker.createFromOptions(fileset, options('CPU'));
    }
  })();
  try {
    return await landmarkerPromise;
  } catch (e) {
    landmarkerPromise = null;
    throw e;
  }
}

export function pickMimeType() {
  if (typeof MediaRecorder === 'undefined') return null;
  const types = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
  return types.find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
}

// Lager et kamera-objekt. Må startes fra et brukertrykk (iOS).
export function createCamera() {
  const video = document.createElement('video');
  video.playsInline = true; // viktig på iPhone
  video.muted = true;
  video.setAttribute('playsinline', '');
  const canvas = document.createElement('canvas');
  canvas.className = 'cam-canvas';
  const g = canvas.getContext('2d');

  let stream = null;
  let landmarker = null;
  let running = false;
  let lastTs = -1;
  let recorder = null;
  let chunks = [];

  const cam = {
    canvas,
    onFrame: null,      // (landmarks | null, w, h) => void
    overlay: '',        // tekst som tegnes på bildet (f.eks. «7 / 14»)
    seen: false,

    async start() {
      if (running) return;
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Kamera støttes ikke i denne nettleseren.');
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      video.srcObject = stream;
      await video.play();
      landmarker = await loadLandmarker();
      running = true;
      requestAnimationFrame(loop);
    },

    stop() {
      running = false;
      cam.stopRecording();
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
    },

    get active() { return running; },

    startRecording() {
      const mimeType = pickMimeType();
      if (mimeType === null || !canvas.captureStream) return false;
      chunks = [];
      recorder = new MediaRecorder(canvas.captureStream(30), mimeType ? { mimeType } : undefined);
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      recorder.start(1000);
      return true;
    },

    // Returnerer Promise<Blob | null>.
    stopRecording() {
      if (!recorder || recorder.state === 'inactive') return Promise.resolve(null);
      const r = recorder;
      recorder = null;
      return new Promise((resolve) => {
        r.onstop = () => resolve(chunks.length ? new Blob(chunks, { type: r.mimeType || 'video/mp4' }) : null);
        r.stop();
      });
    },

    get recording() { return recorder?.state === 'recording'; },
  };

  function loop() {
    if (!running) return;
    const w = video.videoWidth, h = video.videoHeight;
    if (w && h) {
      if (canvas.width !== w) { canvas.width = w; canvas.height = h; }
      // Speilvendt visning (som et speil).
      g.save();
      g.translate(w, 0);
      g.scale(-1, 1);
      g.drawImage(video, 0, 0, w, h);

      let lm = null;
      const ts = performance.now();
      if (ts > lastTs) {
        lastTs = ts;
        try {
          lm = landmarker.detectForVideo(video, ts).landmarks?.[0] ?? null;
        } catch { lm = null; }
      }
      if (lm) drawSkeleton(lm, w, h);
      g.restore();

      if (cam.overlay) {
        g.font = `bold ${Math.round(h * 0.14)}px -apple-system, sans-serif`;
        g.fillStyle = 'rgba(0,0,0,.5)';
        g.fillRect(0, 0, w, h * 0.2);
        g.fillStyle = '#fff';
        g.textBaseline = 'middle';
        g.fillText(cam.overlay, w * 0.04, h * 0.1);
      }
      cam.seen = Boolean(lm);
      cam.onFrame?.(lm, w, h);
    }
    requestAnimationFrame(loop);
  }

  function drawSkeleton(lm, w, h) {
    const ok = (i) => (lm[i]?.visibility ?? 0) >= 0.5;
    g.lineWidth = Math.max(3, w / 160);
    g.strokeStyle = '#338ced';
    g.lineCap = 'round';
    for (const [a, b] of BONES) {
      if (!ok(a) || !ok(b)) continue;
      g.beginPath();
      g.moveTo(lm[a].x * w, lm[a].y * h);
      g.lineTo(lm[b].x * w, lm[b].y * h);
      g.stroke();
    }
    g.fillStyle = '#efefef';
    for (let i = 11; i < 33; i++) {
      if (!ok(i)) continue;
      g.beginPath();
      g.arc(lm[i].x * w, lm[i].y * h, g.lineWidth, 0, Math.PI * 2);
      g.fill();
    }
  }

  return cam;
}
