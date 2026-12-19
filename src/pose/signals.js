// Gjør MediaPipe-landemerker om til ett tall per øvelse.
// Tallet øker når du er i «opp»-posisjon.
// lm = liste med 33 punkter { x, y, visibility } (0–1), w/h = bildestørrelse i piksler.

const I = {
  nose: 0, lShoulder: 11, rShoulder: 12, lHip: 23, rHip: 24,
  lAnkle: 27, rAnkle: 28, lHeel: 29, rHeel: 30, lToe: 31, rToe: 32,
};
const MIN_VIS = 0.35; // liggende stillinger gir ofte lav «visibility»
const DEG = 180 / Math.PI;

function pt(lm, i, w, h) {
  const p = lm[i];
  return p && (p.visibility ?? 1) >= MIN_VIS ? { x: p.x * w, y: p.y * h } : null;
}
const mid = (a, b) => (a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a || b);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// Vinkel over horisontalen (grader). Positiv når «to» ligger høyere enn «from».
const elevation = (from, to) => Math.atan2(from.y - to.y, Math.abs(to.x - from.x)) * DEG;

// Velg siden av kroppen som kameraet ser best.
function bestSide(lm, w, h, a, b) {
  const vis = (i) => lm[i]?.visibility ?? 0;
  const left = vis(I['l' + a]) + vis(I['l' + b]);
  const right = vis(I['r' + a]) + vis(I['r' + b]);
  const s = left >= right ? 'l' : 'r';
  return [pt(lm, I[s + a], w, h), pt(lm, I[s + b], w, h)];
}

export const signals = {
  // Svai: vinkel mellom linjen hofte→skulder og horisontalen.
  svai(lm, w, h) {
    const [shoulder, hip] = bestSide(lm, w, h, 'Shoulder', 'Hip');
    if (!shoulder || !hip) return null;
    const v = elevation(hip, shoulder);
    return { value: v, metrics: { 'Høyde': v } };
  },

  // Sideliggende benløft: vinkel mellom overkroppen (forlenget gjennom hofta) og det øverste benet.
  // Trenger bare skulder, hofte og én ankel (eller kne) – det nederste benet er ofte skjult.
  benloft(lm, w, h, side) {
    const shoulder = mid(pt(lm, I.lShoulder, w, h), pt(lm, I.rShoulder, w, h));
    const hip = mid(pt(lm, I.lHip, w, h), pt(lm, I.rHip, w, h));
    if (!shoulder || !hip) return null;
    const feet = [I.lAnkle, I.rAnkle, 25, 26].map((i) => pt(lm, i, w, h)).filter(Boolean);
    if (!feet.length) return null;
    const top = feet.reduce((a, b) => (b.y < a.y ? b : a)); // høyest i bildet
    const body = Math.atan2(hip.y - shoulder.y, hip.x - shoulder.x);
    const leg = Math.atan2(top.y - hip.y, top.x - hip.x);
    let d = Math.abs(body - leg) * DEG;
    if (d > 180) d = 360 - d;
    const key = side === 'hoyre' ? 'Benvinkel – høyre' : 'Benvinkel – venstre';
    return { value: d, metrics: { [key]: d } };
  },

  // Tåløft: vinkel hæl→tå mot horisontalen, hver fot for seg.
  taloft(lm, w, h, side) {
    const foot = (heel, toe) => {
      const a = pt(lm, heel, w, h), b = pt(lm, toe, w, h);
      return a && b ? elevation(a, b) : null;
    };
    const l = foot(I.lHeel, I.lToe);
    const r = foot(I.rHeel, I.rToe);
    // Øver du på én fot, brukes den foten. Synes den ikke, brukes den andre.
    const own = side === 'venstre' ? l : side === 'hoyre' ? r : null;
    if (own !== null) return { value: own, metrics: { [side === 'venstre' ? 'Venstre fot' : 'Høyre fot']: own } };
    const vals = [l, r].filter((x) => x !== null);
    if (!vals.length) return null;
    return { value: Math.max(...vals), metrics: {} };
  },

  // Sideplanke: hvor rett kroppen er. Negativ avstand fra hofta til linjen skulder→ankel.
  sideplanke(lm, w, h) {
    const s = mid(pt(lm, I.lShoulder, w, h), pt(lm, I.rShoulder, w, h));
    const a = mid(pt(lm, I.lAnkle, w, h), pt(lm, I.rAnkle, w, h));
    const hip = mid(pt(lm, I.lHip, w, h), pt(lm, I.rHip, w, h));
    if (!s || !a || !hip) return null;
    const len = dist(s, a);
    if (len < 1) return null;
    const cross = ((a.x - s.x) * (hip.y - s.y) - (a.y - s.y) * (hip.x - s.x)) / len;
    return { value: (-Math.abs(cross) / len) * 100, metrics: {} };
  },

  // Cat and camel: nesens høyde over skuldrene, delt på torso-lengden.
  catcamel(lm, w, h) {
    const nose = pt(lm, I.nose, w, h);
    const s = mid(pt(lm, I.lShoulder, w, h), pt(lm, I.rShoulder, w, h));
    const hip = mid(pt(lm, I.lHip, w, h), pt(lm, I.rHip, w, h));
    if (!nose || !s || !hip) return null;
    const torso = dist(s, hip);
    if (torso < 1) return null;
    return { value: (s.y - nose.y) / torso, metrics: {} };
  },
};
