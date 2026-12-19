// Selvkalibrerende rep-teller. Ren logikk, ingen DOM (testes i tests/).
//
// 1. Glatter signalet (glidende snitt).
// 2. Følger min/maks de siste sekundene og normaliserer til 0–1.
// 3. Tilstandsmaskin med hysterese: «opp» over 0,7, «ned» under 0,3.
//    Én rep = ned → opp → ned.
export class RepCounter {
  constructor({ minRange, minRepMs = 1000, windowMs = 8000, smooth = 5, up = 0.7, down = 0.3 }) {
    Object.assign(this, { minRange, minRepMs, windowMs, smooth, up, down });
    this.lastRep = -Infinity;
    this.raw = [];
    this.hist = []; // { t, v } glattede verdier
    // Vi antar at du starter i hvilestilling («ned»), så første rep også telles.
    this.state = 'down';
    this.norm = null;
    this.value = null;
    this.max = -Infinity;
  }

  // Legg inn ny måling. Returnerer true når en rep er fullført.
  push(value, t) {
    this.raw.push(value);
    if (this.raw.length > this.smooth) this.raw.shift();
    const v = this.raw.reduce((a, b) => a + b, 0) / this.raw.length;
    this.value = v;
    if (v > this.max) this.max = v;

    this.hist.push({ t, v });
    while (this.hist.length && this.hist[0].t < t - this.windowMs) this.hist.shift();

    let min = Infinity, max = -Infinity;
    for (const h of this.hist) { if (h.v < min) min = h.v; if (h.v > max) max = h.v; }
    const range = max - min;
    if (range < this.minRange) { this.norm = null; return false; } // for lite bevegelse

    this.norm = (v - min) / range;
    if (this.norm < this.down) {
      const wasUp = this.state === 'up';
      this.state = 'down';
      // Hindrer dobbelttelling: en rep kan ikke komme rett etter forrige.
      if (wasUp && t - this.lastRep >= this.minRepMs) { this.lastRep = t; return true; }
      return false;
    }
    if (this.norm > this.up && this.state === 'down') this.state = 'up';
    return false;
  }

  // Når kroppen forsvinner ut av bildet: ikke la gamle verdier lure telleren.
  reset() {
    this.raw = [];
    this.hist = [];
    this.state = 'down';
    this.norm = null;
  }
}
