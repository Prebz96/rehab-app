// Doseringsregler. Appen FORESLÅR – du bestemmer.
// Rene funksjoner uten DOM, så de kan testes (se tests/).

// Er økta fullført (teller mot ukemålet)?
export function isCompleted(session) {
  return Boolean(session.endedAt) && !session.redFlag &&
    session.exercises.some((e) => !e.skipped && e.sets.length > 0);
}

// Alle svar for én øvelse i én økt.
function feelingsFor(session, exId) {
  const ex = session.exercises.find((e) => e.id === exId);
  if (!ex || ex.skipped) return null;
  const f = ex.sets.map((s) => s.feeling).filter(Boolean);
  return f.length ? f : null;
}

// Reps: start på min. Hvis de to siste øktene med øvelsen bare hadde
// «Bedre»-svar, foreslå maks. Returnerer null hvis ingen forslag.
export function suggestReps(ex, pastSessions) {
  if (ex.reps.min === ex.reps.max) return null;
  const recent = [...pastSessions]
    .sort((a, b) => b.startedAt - a.startedAt)
    .map((s) => feelingsFor(s, ex.id))
    .filter(Boolean)
    .slice(0, 2);
  if (recent.length < 2) return null;
  const allBetter = recent.every((f) => f.every((x) => x === 'bedre'));
  return allBetter ? ex.reps.max : null;
}

// Hva skal appen foreslå etter et set?
//   'stop'     – Verre: foreslå å avslutte øvelsen
//   'extraSet' – likt/bedre etter siste vanlige set, og doseringen tillater flere
//   'next'     – flere vanlige set igjen
//   'done'     – øvelsen er ferdig
export function afterSet(ex, setNumber, feeling) {
  if (feeling === 'verre') return setNumber < ex.sets.min ? 'stop' : 'done';
  if (setNumber < ex.sets.min) return 'next';
  if (setNumber < ex.sets.max) return 'extraSet';
  return 'done';
}

// Mandag 00:00 lokal tid for uka som inneholder date.
export function weekStart(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

// Antall dager denne uka med fullført økt.
export function weekCount(sessions, now = new Date()) {
  const start = weekStart(now).getTime();
  const days = new Set(
    sessions
      .filter((s) => isCompleted(s) && s.startedAt >= start)
      .map((s) => new Date(s.startedAt).toDateString()),
  );
  return days.size;
}
