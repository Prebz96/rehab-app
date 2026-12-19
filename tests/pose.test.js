import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RepCounter } from '../src/pose/counter.js';
import { signals } from '../src/pose/signals.js';
import { score, progressLines, sideComparisons } from '../src/scoring.js';

// Simuler en bevegelse: n reps, 30 bilder/sek, med litt støy.
function simulate(counter, { reps, periodSec = 2.5, low = 5, high = 25, noise = 1, startPause = 1 }) {
  let count = 0, t = 0;
  const fps = 30;
  const frames = Math.round((startPause + reps * periodSec + 1) * fps);
  for (let i = 0; i < frames; i++) {
    t = (i / fps) * 1000;
    const s = i / fps - startPause;
    const phase = s < 0 || s > reps * periodSec ? 0 : (1 - Math.cos((2 * Math.PI * s) / periodSec)) / 2;
    const v = low + (high - low) * phase + (Math.random() - 0.5) * 2 * noise;
    if (counter.push(v, t)) count++;
  }
  return count;
}

test('teller riktig antall reps', () => {
  for (const reps of [1, 5, 14]) {
    assert.equal(simulate(new RepCounter({ minRange: 8 }), { reps }), reps);
  }
});
test('teller langsomme reps (5 sek per rep)', () => {
  assert.equal(simulate(new RepCounter({ minRange: 8 }), { reps: 6, periodSec: 5 }), 6);
});
test('teller ikke støy når du ligger stille', () => {
  assert.equal(simulate(new RepCounter({ minRange: 8 }), { reps: 10, low: 5, high: 7, noise: 1.5 }), 0);
});
test('reset nullstiller tilstand', () => {
  const c = new RepCounter({ minRange: 8 });
  simulate(c, { reps: 2 });
  c.reset();
  assert.equal(c.state, 'down');
  assert.equal(c.hist.length, 0);
});

// Lag landemerker (alle synlige) fra et kart { indeks: [x, y] } i piksler for 1000×1000.
const lms = (pts) => Array.from({ length: 33 }, (_, i) =>
  pts[i] ? { x: pts[i][0] / 1000, y: pts[i][1] / 1000, visibility: 0.9 } : { x: 0, y: 0, visibility: 0 });

test('svai: vinkel hofte→skulder', () => {
  const flat = signals.svai(lms({ 11: [300, 800], 23: [600, 800] }), 1000, 1000);
  const up = signals.svai(lms({ 11: [300, 627], 23: [600, 800] }), 1000, 1000); // ~30°
  assert.ok(Math.abs(flat.value) < 0.5);
  assert.ok(Math.abs(up.value - 30) < 1, up.value);
});
test('tåløft: måler foten du øver på', () => {
  const feet = lms({ 29: [500, 900], 31: [600, 900], 30: [500, 900], 32: [600, 842] });
  const l = signals.taloft(feet, 1000, 1000, 'venstre');
  const r = signals.taloft(feet, 1000, 1000, 'hoyre');
  assert.ok(Math.abs(l.metrics['Venstre fot']) < 0.5);
  assert.ok(Math.abs(r.metrics['Høyre fot'] - 30) < 1);
});
test('benløft: vinkel mellom overkropp og øverste ben', () => {
  // Ligger på siden: skulder → hofte horisontalt, øverste ankel løftet 30°
  const r = signals.benloft(lms({ 11: [100, 500], 12: [100, 500], 23: [500, 500], 24: [500, 500],
    27: [846, 300], 28: [900, 510] }), 1000, 1000, 'venstre');
  assert.ok(Math.abs(r.value - 30) < 1, r.value);
  assert.ok('Benvinkel – venstre' in r.metrics);
});
test('benløft: virker selv om nederste ben er skjult', () => {
  const r = signals.benloft(lms({ 11: [100, 500], 23: [500, 500], 27: [846, 300] }), 1000, 1000, 'hoyre');
  assert.ok(Math.abs(r.value - 30) < 1);
});
test('teller ikke dobbelt ved rask skjelving', () => {
  // Rask risting (0,3 s per svingning) skal ikke gi mange reps med minRepMs 700
  const c = new RepCounter({ minRange: 12, minRepMs: 700 });
  const n = simulate(c, { reps: 20, periodSec: 0.3, low: 0, high: 20, noise: 0 });
  assert.ok(n <= 9, `talte ${n}`);
});
test('sideplanke: rett kropp = 0, hofte som henger = negativ', () => {
  const straight = signals.sideplanke(lms({ 11: [200, 400], 12: [200, 400], 27: [800, 700], 28: [800, 700], 23: [500, 550], 24: [500, 550] }), 1000, 1000);
  const sag = signals.sideplanke(lms({ 11: [200, 400], 12: [200, 400], 27: [800, 700], 28: [800, 700], 23: [500, 650], 24: [500, 650] }), 1000, 1000);
  assert.ok(Math.abs(straight.value) < 0.01);
  assert.ok(sag.value < -5);
});
test('signal er null når kroppen ikke synes', () => {
  assert.equal(signals.svai(lms({}), 1000, 1000), null);
});

const mk = (t, exs) => ({ startedAt: t, endedAt: t + 1, check: { pain: 2, foot: 3, radiation: 'likt' }, exercises: exs });
const set = (n, feeling) => ({ n, parts: [{ reps: 12 }], feeling });

test('poeng: fullført = 20, ekstra set gir ikke mer', () => {
  const two = score(mk(0, [{ id: 'benloft', sets: [set(1, 'likt'), set(2, 'likt')] }]));
  const three = score(mk(0, [{ id: 'benloft', sets: [set(1, 'likt'), set(2, 'likt'), set(3, 'likt')] }]));
  assert.equal(two.total, 10 + 20 + 4);
  assert.equal(three.total - two.total, 2); // bare loggingen av svaret teller
});
test('poeng: smart stopp gir full uttelling + bonus', () => {
  const p = score(mk(0, [{ id: 'benloft', acceptedStop: true, sets: [set(1, 'verre')] }]));
  assert.equal(p.total, 10 + 20 + 2 + 10);
});
test('poeng: rødt flagg = 0', () => {
  assert.equal(score({ ...mk(0, []), redFlag: 'numbness' }).total, 0);
});

test('fremgang: sammenligner med ca. 2 uker siden', () => {
  const day = 864e5, now = 100 * day;
  const past = [
    mk(now - 20 * day, [{ id: 'taloft', sets: [], metrics: { 'Venstre fot': 10 } }]),
    mk(now - 14 * day, [{ id: 'taloft', sets: [], metrics: { 'Venstre fot': 13 } }]),
  ];
  const cur = mk(now, [{ id: 'taloft', sets: [], metrics: { 'Venstre fot': 18, 'Høyre fot': 20 } }]);
  const lines = progressLines(cur, past).map((l) => l.text);
  assert.ok(lines.some((l) => l.includes('Venstre fot: 18° – 5° høyere enn for 2 uker siden')), lines.join('\n'));
  assert.ok(lines.some((l) => l.includes('Høyre fot: 20° – første måling')));
  assert.deepEqual(sideComparisons(cur), ['Tåløft: venstre 18° · høyre 20°']);
});
