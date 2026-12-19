// Lager tekst-rapport til fysioterapeut. Ren funksjon – ingen DOM.
import { exercises } from './exercises.js';
import { isCompleted } from './dosing.js';

const fmtDate = (ts) => new Date(ts).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' });
const avg = (a) => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1).replace('.', ',') : '–');
const median = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
};

export function buildReport(sessions, notes, weeks, now = Date.now()) {
  const from = now - weeks * 7 * 864e5;
  const inRange = sessions.filter((s) => s.startedAt >= from).sort((a, b) => a.startedAt - b.startedAt);
  const done = inRange.filter(isCompleted);
  const flags = inRange.filter((s) => s.redFlag);
  const checks = inRange.filter((s) => s.check && s.check.pain !== undefined && !s.redFlag);
  const days = new Set(done.map((s) => new Date(s.startedAt).toDateString())).size;

  const series = (key) => checks.map((s) => s.check[key]).filter((v) => typeof v === 'number');
  const line = (label, key) => {
    const v = series(key);
    return v.length ? `${label}: snitt ${avg(v)} (første ${v[0]}, siste ${v.at(-1)})` : `${label}: ingen data`;
  };
  const rad = { mer: 0, likt: 0, mindre: 0 };
  checks.forEach((s) => { if (s.check.radiation in rad) rad[s.check.radiation]++; });

  const out = [];
  out.push(`Rehab-rapport: ${fmtDate(from)} – ${fmtDate(now)} (siste ${weeks} uker)`);
  out.push('');
  out.push(`Økter fullført: ${done.length} (på ${days} dager)`);
  out.push(line('Smerte før økt (0–10)', 'pain'));
  out.push(line('Tyngde løfte venstre fot (0–10)', 'foot'));
  out.push(`Utstråling i leggen vs. forrige: Mer ${rad.mer} · Likt ${rad.likt} · Mindre ${rad.mindre}`);
  out.push(`Røde flagg krysset av: ${flags.length}${flags.length ? ` (${flags.map((s) => fmtDate(s.startedAt)).join(', ')})` : ''}`);
  out.push('');
  out.push('Øvelser:');

  for (const ex of exercises) {
    const logs = done.flatMap((s) => s.exercises.filter((e) => e.id === ex.id));
    const doneLogs = logs.filter((e) => !e.skipped && e.sets.length);
    const skipped = logs.filter((e) => e.skipped).length;
    if (!logs.length) { out.push(`- ${ex.name}: ikke gjort`); continue; }
    if (!doneLogs.length) { out.push(`- ${ex.name}: hoppet over ${skipped} ${skipped === 1 ? 'gang' : 'ganger'}.`); continue; }
    const feel = { bedre: 0, likt: 0, verre: 0 };
    doneLogs.forEach((e) => e.sets.forEach((s) => { if (s.feeling in feel) feel[s.feeling]++; }));
    const reps = median(doneLogs.flatMap((e) => e.sets.flatMap((s) => s.parts.map((p) => p.reps))));
    const sets = median(doneLogs.map((e) => e.sets.length));
    const perSide = ex.sides === 'each' ? ' per side' : '';
    const early = doneLogs.filter((e) => e.acceptedStop).length;
    const parts = [
      `${doneLogs.length} ${doneLogs.length === 1 ? 'gang' : 'ganger'}`,
      reps !== null ? `typisk ${reps} reps${perSide} × ${sets} set` : null,
      `svar etter set: Bedre ${feel.bedre}, Likt ${feel.likt}, Verre ${feel.verre}`,
      early ? `avsluttet tidlig pga. «verre» ${early} ${early === 1 ? 'gang' : 'ganger'}` : null,
      skipped ? `hoppet over ${skipped} ${skipped === 1 ? 'gang' : 'ganger'}` : null,
    ].filter(Boolean);
    out.push(`- ${ex.name}: ${parts.join(', ')}.`);
  }

  const noteList = notes.filter((n) => n.date >= from).sort((a, b) => a.date - b.date);
  if (noteList.length) {
    out.push('');
    out.push('Notater:');
    noteList.forEach((n) => out.push(`- ${fmtDate(n.date)}: ${n.text}`));
  }
  return out.join('\n');
}
