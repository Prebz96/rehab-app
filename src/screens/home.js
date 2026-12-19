import { getAll } from '../db.js';
import { settings } from '../exercises.js';
import { weekCount } from '../dosing.js';
import { ring } from '../ui.js';
import { unlockAudio } from '../audio.js';
import { weekPoints } from '../scoring.js';

export async function home(app, _p, go) {
  const sessions = await getAll('sessions');
  const done = weekCount(sessions);
  const goal = settings.weeklyGoal;
  const reached = done >= goal;

  app.innerHTML = `
    <header class="top"><h1>Rehab</h1></header>
    <section class="center">
      ${ring(done, goal, { size: 200, label: `av ${goal}` })}
      <p class="week-points">⭐ <b>${weekPoints(sessions)}</b> poeng denne uka</p>
      <p class="week-text">${reached ? '<b>Ukemålet er nådd!</b>' : `<b>${done} av ${goal}</b> økter denne uka`}</p>
    </section>
    <button class="btn-huge" id="start">Start økt</button>
    <nav class="links">
      <button class="btn-link" id="log">📈 Logg</button>
      <button class="btn-link" id="notes">📝 Notater</button>
    </nav>`;

  app.querySelector('#start').onclick = () => { unlockAudio(); go('check'); };
  app.querySelector('#log').onclick = () => go('log');
  app.querySelector('#notes').onclick = () => go('notes');
}
