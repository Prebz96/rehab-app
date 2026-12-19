// Poeng og fremgang. Rene funksjoner – testes i tests/.
//
// POENG belønner at du GJENNOMFØRER og LOGGER – ikke flest reps.
//   Sjekk før økta ........... 10
//   Øvelse fullført .......... 20  (også når du stoppet fordi det ble verre)
//   Øvelse delvis gjort ...... 10
//   Svar etter hvert set ...... 2
//   Smart stopp .............. 10  (du stoppet da appen foreslo det)
//   Ekstra set og ekstra reps . 0  (appen skal aldri friste deg til mer)
import { exercises } from './exercises.js';
import { weekStart, isCompleted } from './dosing.js';

export const POINTS = { check: 10, done: 20, partial: 10, feeling: 2, smart: 10 };

export function score(session) {
  if (session.redFlag) return { total: 0, items: [] };
  const items = [];
  if (session.check && typeof session.check.pain === 'number') items.push(['Sjekk før økta', POINTS.check]);
  let done = 0, partial = 0, feelings = 0, smart = 0;
  for (const log of session.exercises ?? []) {
    if (log.skipped || !log.sets?.length) continue;
    const ex = exercises.find((e) => e.id === log.id);
    const regularSets = log.sets.filter((s) => s.n <= (ex?.sets.min ?? 1)).length;
    if (log.acceptedStop || regularSets >= (ex?.sets.min ?? 1)) done++;
    else partial++;
    feelings += log.sets.filter((s) => s.feeling).length;
    if (log.acceptedStop) smart++;
  }
  if (done) items.push([`${done} øvelser fullført`, done * POINTS.done]);
  if (partial) items.push([`${partial} delvis`, partial * POINTS.partial]);
  if (feelings) items.push([`${feelings} svar logget`, feelings * POINTS.feeling]);
  if (smart) items.push(['Smart stopp', smart * POINTS.smart]);
  return { total: items.reduce((s, [, p]) => s + p, 0), items };
}

export function weekPoints(sessions, now = new Date()) {
  const start = weekStart(now).getTime();
  return sessions
    .filter((s) => s.startedAt >= start && (isCompleted(s) || s.check))
    .reduce((sum, s) => sum + score(s).total, 0);
}

// ---------- Fremgang fra kameraet ----------
const round = (v) => Math.round(v);
function ago(days) {
  if (days < 14) return `${days} dager siden`;
  const w = Math.round(days / 7);
  return `${w} uker siden`;
}

// Finn en tidligere måling å sammenligne med: helst ca. 2 uker gammel.
function findBaseline(past, exId, key, now) {
  const found = past
    .filter((s) => s.startedAt < now - 2 * 864e5)
    .map((s) => ({ t: s.startedAt, v: s.exercises?.find((e) => e.id === exId)?.metrics?.[key] }))
    .filter((x) => typeof x.v === 'number');
  if (!found.length) return null;
  const target = now - 14 * 864e5;
  return found.reduce((a, b) => (Math.abs(b.t - target) < Math.abs(a.t - target) ? b : a));
}

// Tekstlinjer til oppsummeringen, f.eks.
// «Tåløft · Venstre fot: 18° – 5° høyere enn for 2 uker siden»
export function progressLines(session, pastSessions) {
  const now = session.startedAt;
  const lines = [];
  for (const log of session.exercises ?? []) {
    const ex = exercises.find((e) => e.id === log.id);
    if (!log.metrics || !ex) continue;
    const unit = ex.camera?.unit ?? '';
    for (const [key, value] of Object.entries(log.metrics)) {
      const base = findBaseline(pastSessions, log.id, key, now);
      const label = `${ex.name} · ${key}: ${round(value)}${unit}`;
      if (!base) { lines.push({ text: `${label} – første måling`, up: false }); continue; }
      const days = Math.round((now - base.t) / 864e5);
      const diff = round(value - base.v);
      if (diff >= 1) lines.push({ text: `${label} – ${diff}${unit} høyere enn for ${ago(days)}`, up: true });
      else lines.push({ text: `${label} (for ${ago(days)}: ${round(base.v)}${unit})`, up: false });
    }
  }
  return lines;
}

// Venstre mot høyre, der det gir mening.
export function sideComparisons(session) {
  const out = [];
  for (const log of session.exercises ?? []) {
    const m = log.metrics;
    if (!m) continue;
    const ex = exercises.find((e) => e.id === log.id);
    const unit = ex?.camera?.unit ?? '';
    const pairs = [['Venstre fot', 'Høyre fot'], ['Benvinkel – venstre', 'Benvinkel – høyre']];
    for (const [l, r] of pairs) {
      if (typeof m[l] === 'number' && typeof m[r] === 'number') {
        out.push(`${ex.name}: venstre ${round(m[l])}${unit} · høyre ${round(m[r])}${unit}`);
      }
    }
  }
  return out;
}
