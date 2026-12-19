import { getAll } from '../db.js';
import { settings } from '../exercises.js';
import { weekCount } from '../dosing.js';
import { ring, confetti, formatDuration } from '../ui.js';
import { sound } from '../audio.js';

export function totals(session) {
  const done = session.exercises.filter((e) => !e.skipped && e.sets.length);
  const reps = done.reduce((sum, e) =>
    sum + e.sets.reduce((s, set) => s + set.parts.reduce((p, x) => p + x.reps, 0), 0), 0);
  const sec = ((session.endedAt ?? Date.now()) - session.startedAt) / 1000;
  return { exercises: done.length, reps, sec, smart: session.exercises.some((e) => e.acceptedStop) };
}

export async function summary(app, { id }, go) {
  const sessions = await getAll('sessions');
  const s = sessions.find((x) => x.id === id);
  const t = totals(s);
  const week = weekCount(sessions);

  app.innerHTML = `
    <section class="center">
      <h1 class="win-title">Økt fullført!</h1>
      ${t.smart ? `<div class="badge">🧠 Smart økt<small>Du lyttet til kroppen</small></div>` : ''}
      <div class="stats">
        <div><b>${t.exercises}</b><span>øvelser</span></div>
        <div><b>${t.reps}</b><span>reps</span></div>
        <div><b>${formatDuration(t.sec)}</b><span>tid</span></div>
      </div>
      ${ring(week, settings.weeklyGoal, { size: 160, label: `av ${settings.weeklyGoal}` })}
      <p class="week-text"><b>${week} av ${settings.weeklyGoal}</b> økter denne uka</p>
    </section>
    <button class="btn-huge" id="home">Ferdig</button>`;

  app.querySelector('#home').onclick = () => go('home');
  sound.win();
  confetti();
}
