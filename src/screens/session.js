import { exercises, settings, sidesFor, doseText, SIDE_LABEL } from '../exercises.js';
import { drawings } from '../drawings.js';
import { getAll, put } from '../db.js';
import { suggestReps, afterSet } from '../dosing.js';
import { sound } from '../audio.js';
import { keepAwake, allowSleep } from '../wakelock.js';
import { ring, setRing, pop, esc, countdown } from '../ui.js';

const FEELING = { bedre: 'Bedre', likt: 'Likt', verre: 'Verre' };

export async function session(app, { id, check, startedAt }, go) {
  const past = (await getAll('sessions')).filter((s) => s.id !== id && !s.redFlag);
  const record = { id, startedAt, check, exercises: [] };

  let exIndex = 0;
  let ex, log, sides, setNo, sideIdx, target, part;
  let stopTimer = null;
  let counting = false; // true mens telleskjermen vises
  const clearTimer = () => { stopTimer?.(); stopTimer = null; };

  keepAwake();
  const save = () => put('sessions', record);

  // ---------- Flyt ----------
  function startExercise() {
    ex = exercises[exIndex];
    sides = sidesFor(ex);
    setNo = 1;
    sideIdx = 0;
    log = { id: ex.id, name: ex.name, target: ex.reps.min, sets: [], skipped: false };
    record.exercises.push(log);
    intro();
  }

  function nextExercise() {
    exIndex++;
    if (exIndex < exercises.length) startExercise();
    else finish();
  }

  async function finish() {
    clearTimer();
    if (counting && part > 0) log.sets.at(-1).parts.push({ side: sides[sideIdx], reps: part, target });
    counting = false;
    for (const e of record.exercises) {
      e.sets = e.sets.filter((s) => s.parts.some((p) => p.reps > 0));
      if (!e.sets.length && !e.skipped) e.skipped = true;
    }
    record.exercises = record.exercises.filter((e) => e.skipped || e.sets.length || e.done);
    record.endedAt = Date.now();
    await save();
    go('summary', { id });
  }

  function startSet() {
    sideIdx = 0;
    log.sets.push({ n: setNo, parts: [], feeling: null });
    count();
  }

  function endPart() {
    counting = false;
    const set = log.sets.at(-1);
    set.parts.push({ side: sides[sideIdx], reps: part, target });
    save();
    if (sideIdx < sides.length - 1) { sideIdx++; sidePause(); }
    else rest();
  }

  // ---------- Skjermer ----------
  function header(extra = '') {
    return `<header class="top">
      <span class="progress-text">Øvelse ${exIndex + 1} av ${exercises.length}</span>
      ${extra}
      <button class="btn-small" data-quit>Avslutt</button>
    </header>`;
  }

  function wireHeader() {
    app.querySelector('[data-quit]').onclick = (e) => {
      e.stopPropagation();
      if (confirm('Avslutte økta nå? Det du har gjort er lagret og teller.')) finish();
    };
  }

  function intro() {
    clearTimer();
    const suggestion = suggestReps(ex, past);
    app.innerHTML = `
      ${header()}
      <section class="ex-card">
        ${drawings[ex.id] ?? ''}
        <h2 class="ex-name">${esc(ex.name)}</h2>
        ${ex.subtitle ? `<p class="ex-sub">${esc(ex.subtitle)}</p>` : ''}
        <p class="ex-dose">${esc(doseText(ex))}</p>
        <p class="ex-cue">${esc(ex.cue)}</p>
      </section>
      ${suggestion ? `
        <p class="suggest">De to siste gangene kjentes det <b>bedre</b>. Vil du prøve ${suggestion} reps?</p>
        <div class="row">
          <button class="btn-big" data-reps="${ex.reps.min}">${ex.reps.min} reps</button>
          <button class="btn-big" data-reps="${suggestion}">${suggestion} reps</button>
        </div>` : `<button class="btn-huge" data-reps="${ex.reps.min}">Start</button>`}
      <button class="btn-link" data-skip>Hopp over øvelsen</button>`;
    wireHeader();
    app.querySelectorAll('[data-reps]').forEach((b) => {
      b.onclick = () => {
        log.target = Number(b.dataset.reps);
        if (ex.holdSec) hold(); else startSet();
      };
    });
    app.querySelector('[data-skip]').onclick = skip;
  }

  function hold() {
    clearTimer();
    app.innerHTML = `
      ${header()}
      <section class="hold" data-tap>
        <h2 class="ex-name">${esc(ex.name)}</h2>
        <p class="set-info">Statisk hold</p>
        <div class="hold-num" id="hold-num">${ex.holdSec}</div>
        <div class="bar"><div class="bar-fill" id="bar"></div></div>
        <p class="tap-hint" id="hint">Trykk når du er i posisjon</p>
      </section>
      <div class="small-row"><button class="btn-small" data-skiphold>Hopp over hold</button></div>`;
    wireHeader();
    const zone = app.querySelector('[data-tap]');
    let started = false;
    zone.onclick = () => {
      if (started) return;
      started = true;
      app.querySelector('#hint').textContent = 'Hold…';
      stopTimer = countdown(ex.holdSec, (left) => {
        app.querySelector('#hold-num').textContent = left;
        app.querySelector('#bar').style.width = `${(1 - left / ex.holdSec) * 100}%`;
        if (left > 0 && left <= 3) sound.tick();
      }, () => {
        sound.timerDone();
        log.holdDone = true;
        save();
        setTimeout(startSet, 900);
      });
    };
    app.querySelector('[data-skiphold]').onclick = () => { clearTimer(); startSet(); };
  }

  function count() {
    clearTimer();
    target = log.target;
    part = 0;
    counting = true;
    let locked = false;
    const side = sides[sideIdx];
    const setsLabel = setNo > ex.sets.min ? `Ekstra set ${setNo}` : `Set ${setNo} av ${ex.sets.min}`;

    app.innerHTML = `
      ${header()}
      <section class="count" data-tap>
        <h2 class="ex-name">${esc(ex.name)}</h2>
        <p class="set-info">${setsLabel}${side ? ` · <b class="side side-${side}">${SIDE_LABEL[side]}</b>` : ''}</p>
        ${ring(0, target, { size: 260, label: `av ${target}`, id: 'rep-ring' })}
        <p class="tap-hint">Trykk hvor som helst</p>
      </section>
      <div class="small-row">
        <button class="btn-small" data-undo>↶ Angre</button>
        <button class="btn-small" data-endset>Ferdig</button>
        <button class="btn-small" data-skip>Hopp over</button>
      </div>`;
    wireHeader();
    const ringEl = app.querySelector('#rep-ring');

    app.querySelector('[data-tap]').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (locked) return;
      part++;
      setRing(ringEl, part, target);
      pop(ringEl.querySelector('.ring-num'));
      if (part >= target) {
        locked = true;
        sound.last();
        ringEl.classList.add('complete');
        setTimeout(endPart, 900);
      } else sound.rep();
    });
    app.querySelector('[data-undo]').onclick = () => {
      if (locked || part === 0) return;
      part--;
      sound.undo();
      setRing(ringEl, part, target);
    };
    app.querySelector('[data-endset]').onclick = () => { if (!locked) { locked = true; endPart(); } };
    app.querySelector('[data-skip]').onclick = skip;
  }

  function sidePause() {
    clearTimer();
    const side = sides[sideIdx];
    app.innerHTML = `
      ${header()}
      <section class="center pause">
        <p class="set-info">Bytt side</p>
        <h2 class="big-side side-${side}">${SIDE_LABEL[side]}</h2>
        <div class="hold-num" id="t">${settings.sidePauseSec}</div>
      </section>
      <button class="btn-huge" data-go>Klar</button>`;
    wireHeader();
    stopTimer = countdown(settings.sidePauseSec,
      (left) => { app.querySelector('#t').textContent = left; },
      () => { sound.timerDone(); count(); });
    app.querySelector('[data-go]').onclick = count;
  }

  function rest() {
    clearTimer();
    const set = log.sets.at(-1);
    app.innerHTML = `
      ${header()}
      <section class="center pause">
        <p class="set-info">Pause</p>
        <div class="hold-num" id="t">${settings.restSec}</div>
      </section>
      <section id="step">
        <h2 class="q-title">Hvordan kjennes det?</h2>
        <div class="row3">
          ${Object.entries(FEELING).map(([k, v]) =>
            `<button class="btn-big btn-${k}" data-feel="${k}">${v}</button>`).join('')}
        </div>
      </section>`;
    wireHeader();
    stopTimer = countdown(settings.restSec,
      (left) => { const t = app.querySelector('#t'); if (t) t.textContent = left; },
      () => { sound.timerDone(); app.querySelector('#t').textContent = '✓'; });

    app.querySelectorAll('[data-feel]').forEach((b) => {
      b.onclick = () => {
        set.feeling = b.dataset.feel;
        save();
        decide(afterSet(ex, setNo, set.feeling));
      };
    });
  }

  function decide(what) {
    const step = app.querySelector('#step');
    const last = exIndex === exercises.length - 1;
    const nextLabel = last ? 'Ferdig med økta' : 'Neste øvelse';
    const nextSet = () => { clearTimer(); setNo++; startSet(); };
    const doneEx = () => { clearTimer(); log.done = true; save(); nextExercise(); };

    if (what === 'next') {
      step.innerHTML = `<button class="btn-huge" data-a>Neste set</button>`;
      step.querySelector('[data-a]').onclick = nextSet;
    } else if (what === 'stop') {
      log.suggestedStop = true;
      step.innerHTML = `
        <div class="card-suggest">
          <p><b>Forslag:</b> Avslutt øvelsen nå.</p>
          <p>Du får full uttelling.</p>
        </div>
        <button class="btn-huge btn-go" data-a>Avslutt øvelsen</button>
        <button class="btn-link" data-b>Fortsett likevel</button>`;
      step.querySelector('[data-a]').onclick = () => { log.acceptedStop = true; doneEx(); };
      step.querySelector('[data-b]').onclick = nextSet;
    } else if (what === 'extraSet') {
      step.innerHTML = `
        <h2 class="q-title">Vil du ta ett set til?</h2>
        <p class="q-hint">Helt valgfritt.</p>
        <div class="row">
          <button class="btn-big" data-b>Nei, ferdig</button>
          <button class="btn-big" data-a>Ja, ett til</button>
        </div>`;
      step.querySelector('[data-a]').onclick = nextSet;
      step.querySelector('[data-b]').onclick = doneEx;
    } else {
      step.innerHTML = `<button class="btn-huge" data-a>${nextLabel}</button>`;
      step.querySelector('[data-a]').onclick = doneEx;
    }
  }

  function skip(e) {
    e?.stopPropagation();
    if (!confirm('Hoppe over resten av denne øvelsen?')) return;
    counting = false;
    clearTimer();
    // Fjern et påbegynt set uten registrerte reps.
    const lastSet = log.sets.at(-1);
    if (lastSet && !lastSet.parts.some((p) => p.reps > 0)) log.sets.pop();
    if (log.sets.length === 0) log.skipped = true; else log.done = true;
    save();
    nextExercise();
  }

  startExercise();

  return () => { clearTimer(); allowSleep(); };
}
