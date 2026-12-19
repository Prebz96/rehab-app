// Lyd med Web Audio. iOS krever at lyden låses opp med et trykk først.
let ctx;

export function unlockAudio() {
  try {
    // Safari 16.4+: spill lyd selv om ringebryteren står på stille.
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    // Spill en stille lyd – dette låser opp lyden på iOS.
    const buf = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    /* ingen lyd tilgjengelig – appen virker likevel */
  }
}

function tone(freq, start, dur, vol = 0.25, type = 'sine') {
  if (!ctx) return;
  const t = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sound = {
  rep: () => tone(660, 0, 0.12),
  last: () => { tone(660, 0, 0.15); tone(880, 0.12, 0.15); tone(1320, 0.24, 0.35, 0.3); },
  undo: () => tone(330, 0, 0.1, 0.15, 'triangle'),
  timerDone: () => { tone(523, 0, 0.2); tone(659, 0.15, 0.2); tone(784, 0.3, 0.4); },
  tick: () => tone(1000, 0, 0.05, 0.08),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.3, 0.25, 'triangle')),
};
