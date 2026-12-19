import { exercises, settings, sidesFor, doseText, sideName } from '../exercises.js';
import { drawings } from '../drawings.js';
import { getAll, put } from '../db.js';
import { suggestReps, afterSet, weekStart } from '../dosing.js';
import { createCamera } from '../pose/camera.js';
import { signals } from '../pose/signals.js';
import { RepCounter } from '../pose/counter.js';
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
  const clearTimer = () => {
    stopTimer?.(); stopTimer = null;
    if (cam) { cam.onFrame = null; cam.overlay = ''; }
  };

  // ---------- Kamera ----------
  let camOn = localStorage.getItem('rehab-camera') === '1';
  let cam = null;
  let partMetrics = {};

  // Starter kameraet. Må kalles fra et trykk (iOS).
  async function ensureCamera() {
    if (!camOn || cam?.active) return;
    cam ??= createCamera();
    try {
      await cam.start();
    } catch (err) {
      camOn = false;
      cam = null;
      alert(`Kameraet kunne ikke starte. Du teller med trykk i stedet.\n\n${err.message || err.name}`);
    }
  }

  // Lagre klipp: bare ett per øvelse per uke (nytt erstatter gammelt).
  async function stopClip() {
    if (!cam?.recording) return;
    const e = ex; // øvelsen kan ha byttet før opptaket er ferdig
    const blob = await cam.stopRecording();
    if (!blob) return;
    const week = weekStart(new Date(startedAt));
    const weekKey = `${week.getFullYear()}-${String(week.getMonth() + 1).padStart(2, '0')}-${String(week.getDate()).padStart(2, '0')}`;
    await put('clips', {
      id: `${e.id}-${weekKey}`, exId: e.id, name: e.name, week: week.getTime(),
      createdAt: Date.now(), blob, mime: blob.type,
    });
  }

  // Glatter målinger til fremgang (unngår at ett støy-bilde blir «rekord»).
  function trackMetrics(metrics) {
    for (const [key, v] of Object.entries(metrics)) {
      const m = (partMetrics[key] ??= { buf: [], max: -Infinity });
      m.buf.push(v);
      if (m.buf.length > 5) m.buf.shift();
      const avg = m.buf.reduce((a, b) => a + b, 0) / m.buf.length;
      if (m.buf.length === 5 && avg > m.max) m.max = avg;
    }
  }

  function saveMetrics() {
    for (const [key, m] of Object.entries(partMetrics)) {
      if (m.max === -Infinity) continue;
      log.metrics ??= {};
      log.metrics[key] = Math.max(log.metrics[key] ?? -Infinity, m.max);
    }
    partMetrics = {};
  }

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
    await stopClip();
    if (counting) saveMetrics();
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

  async function endPart() {
    counting = false;
    if (cam) cam.onFrame = null;
    const set = log.sets.at(-1);
    set.parts.push({ side: sides[sideIdx], reps: part, target, camera: Boolean(cam?.active) });
    saveMetrics();
    save();
    await stopClip();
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
      <button class="cam-toggle ${camOn ? 'on' : ''}" data-cam>📷 Kamera: <b>${camOn ? 'På' : 'Av'}</b></button>
      ${camOn && ex.camera ? `<p class="cam-guide">📱 ${esc(ex.camera.guide)}</p>` : ''}
      <button class="btn-link" data-skip>Hopp over øvelsen</button>`;
    wireHeader();
    app.querySelector('[data-cam]').onclick = () => {
      camOn = !camOn;
      localStorage.setItem('rehab-camera', camOn ? '1' : '0');
      if (!camOn && cam) { cam.stop(); cam = null; }
      intro();
    };
    app.querySelectorAll('[data-reps]').forEach((b) => {
      b.onclick = () => {
        log.target = Number(b.dataset.reps);
        const camReady = ensureCamera(); // startes fra trykket (krav på iPhone)
        if (ex.holdSec) hold(camReady); else { startSet(); }
      };
    });
    app.querySelector('[data-skip]').onclick = skip;
  }

  function hold(camReady) {
    clearTimer();
    app.innerHTML = `
      ${header()}
      <section class="hold" data-tap>
        <h2 class="ex-name">${esc(ex.name)}</h2>
        <p class="set-info">Statisk hold</p>
        <div class="cam-box" id="cam-box" hidden></div>
        <div class="hold-num" id="hold-num">${ex.holdSec}</div>
        <div class="bar"><div class="bar-fill" id="bar"></div></div>
        <p class="tap-hint" id="hint">Trykk når du er i posisjon</p>
      </section>
      <div class="small-row"><button class="btn-small" data-skiphold>Hopp over hold</button></div>`;
    wireHeader();
    const zone = app.querySelector('[data-tap]');
    let started = false;
    const holdDone = () => {
      if (cam) cam.onFrame = null;
      sound.timerDone();
      log.holdDone = true;
      save();
      setTimeout(startSet, 900);
    };

    // Med kamera: tiden går bare mens overkroppen er oppe. Pauser ellers.
    const box = app.querySelector('#cam-box');
    let base = Infinity, held = 0, lastT = 0, lastSec = -1;
    const attach = () => {
      if (!cam?.active || started || !box.isConnected) return; // skjermen kan være byttet
      box.hidden = false;
      box.appendChild(cam.canvas);
      app.querySelector('#hint').textContent = 'Kom deg i posisjon – tiden starter når du løfter';
      cam.onFrame = (lm, w, h) => {
        const now = performance.now();
        const dt = lastT ? Math.min(now - lastT, 200) : 0;
        lastT = now;
        const r = lm && signals.svai(lm, w, h);
        if (!r) { app.querySelector('#hint').textContent = 'Ser deg ikke – trykk for vanlig timer'; return; }
        base = Math.min(base, r.value);
        const up = r.value - base >= settings.holdMinRaise;
        if (up) { held += dt; trackMetrics(r.metrics); }
        const left = Math.max(0, Math.ceil(ex.holdSec - held / 1000));
        app.querySelector('#hint').textContent = up ? 'Hold…' : 'Pause – løft overkroppen';
        app.querySelector('#hold-num').textContent = left;
        app.querySelector('#bar').style.width = `${Math.min(held / 10 / ex.holdSec, 100)}%`;
        if (left !== lastSec && left > 0 && left <= 3) sound.tick();
        lastSec = left;
        if (left === 0) { started = true; saveMetrics(); holdDone(); }
      };
    };
    camReady?.then(attach);
    attach();

    zone.onclick = () => {
      if (started) return;
      started = true;
      if (cam) { cam.onFrame = null; box.hidden = true; }
      app.querySelector('#hint').textContent = 'Hold…';
      stopTimer = countdown(ex.holdSec, (left) => {
        app.querySelector('#hold-num').textContent = left;
        app.querySelector('#bar').style.width = `${(1 - left / ex.holdSec) * 100}%`;
        if (left > 0 && left <= 3) sound.tick();
      }, holdDone);
    };
    app.querySelector('[data-skiphold]').onclick = () => { started = true; clearTimer(); startSet(); };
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
        <p class="set-info">${setsLabel}${side ? ` · <b class="side side-${side}">${sideName(ex, side)}</b>` : ''}</p>
        <div class="cam-box" id="cam-box" hidden><span class="cam-status" id="cam-status"></span></div>
        ${ring(0, target, { size: 260, label: `av ${target}`, id: 'rep-ring' })}
        <p class="tap-hint" id="tap-hint">Trykk hvor som helst</p>
      </section>
      <div class="small-row">
        <button class="btn-small" data-undo>↶ Angre</button>
        <button class="btn-small" data-endset>Ferdig</button>
        <button class="btn-small" data-rec hidden>⏺ Film</button>
        <button class="btn-small" data-skip>Hopp over</button>
      </div>`;
    wireHeader();
    const ringEl = app.querySelector('#rep-ring');

    // Kamera: teller automatisk. Trykk virker alltid i tillegg.
    const attachCam = () => {
      if (!cam?.active || !counting) return;
      const box = app.querySelector('#cam-box');
      if (!box) return;
      box.hidden = false;
      box.prepend(cam.canvas);
      app.querySelector('.count').classList.add('with-cam');
      app.querySelector('#tap-hint').textContent = 'Kameraet teller · trykk for å telle selv';
      const status = app.querySelector('#cam-status');
      const recBtn = app.querySelector('[data-rec]');
      recBtn.hidden = !window.MediaRecorder;
      recBtn.onclick = (e) => {
        e.stopPropagation();
        if (cam.recording) return;
        if (cam.startRecording()) { recBtn.textContent = '● Filmer'; recBtn.classList.add('rec'); }
      };
      const counter = new RepCounter({ minRange: ex.camera?.minRange ?? 5, minRepMs: ex.camera?.minRepMs ?? 1000 });
      let lost = 0;
      cam.overlay = `${part} / ${target}`;
      cam.onFrame = (lm, w, h) => {
        const r = lm && signals[ex.id]?.(lm, w, h, sides[sideIdx]);
        if (!r) {
          if (++lost > 30) { counter.reset(); status.textContent = 'Ser deg ikke – trykk for å telle'; status.className = 'cam-status warn'; }
          return;
        }
        lost = 0;
        status.textContent = counter.norm === null ? 'Ser deg ✓ – start bevegelsen' : 'Ser deg ✓';
        status.className = 'cam-status ok';
        trackMetrics(r.metrics);
        if (counter.push(r.value, performance.now())) addRep();
      };
    };
    if (cam) {
      if (cam.active) attachCam();
      else { // kameraet laster fortsatt
        const t = setInterval(() => { if (!cam || cam.active || !counting) { clearInterval(t); attachCam(); } }, 300);
      }
    }

    function addRep() {
      if (locked) return;
      part++;
      if (cam) cam.overlay = `${part} / ${target}`;
      setRing(ringEl, part, target);
      pop(ringEl.querySelector('.ring-num'));
      if (part >= target) {
        locked = true;
        sound.last();
        ringEl.classList.add('complete');
        setTimeout(endPart, 900);
      } else sound.rep();
    }

    app.querySelector('[data-tap]').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      addRep();
    });
    app.querySelector('[data-undo]').onclick = () => {
      if (locked || part === 0) return;
      part--;
      if (cam) cam.overlay = `${part} / ${target}`;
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
        <h2 class="big-side side-${side}">${sideName(ex, side)}</h2>
        <div class="hold-num" id="t">${settings.sidePauseSec}</div>
      </section>
      <button class="btn-huge" data-go>Klar</button>`;
    wireHeader();
    stopTimer = countdown(settings.sidePauseSec,
      (left) => { app.querySelector('#t').textContent = left; },
      () => { sound.timerDone(); count(); });
    app.querySelector('[data-go]').onclick = count;
  }

  // Etter et set: mellom vanlige set bare en kort «gjør deg klar»-pause.
  // Bedre/Likt/Verre spørres én gang, etter siste vanlige set (og etter ekstra set).
  function rest() {
    clearTimer();
    if (setNo < ex.sets.min) readyPause();
    else askFeeling();
  }

  function readyPause() {
    app.innerHTML = `
      ${header()}
      <section class="center pause">
        <p class="set-info">Gjør deg klar</p>
        <p class="next-set">Set ${setNo + 1} av ${ex.sets.min}${sides[0] ? ` · ${sideName(ex, sides[0])}` : ''}</p>
        <div class="hold-num" id="t">${settings.restSec}</div>
      </section>
      <button class="btn-huge" data-go>Start nå</button>
      <button class="btn-link btn-worse" data-worse>Det ble verre – stopp øvelsen</button>`;
    wireHeader();
    const next = () => { clearTimer(); setNo++; startSet(); };
    stopTimer = countdown(settings.restSec,
      (left) => {
        const t = app.querySelector('#t'); if (t) t.textContent = left;
        if (left > 0 && left <= 3) sound.tick();
      },
      () => { sound.timerDone(); next(); });
    app.querySelector('[data-go]').onclick = next;
    app.querySelector('[data-worse]').onclick = () => {
      clearTimer();
      log.sets.at(-1).feeling = 'verre';
      log.suggestedStop = true;
      log.acceptedStop = true; // du stoppet selv – full uttelling
      log.done = true;
      save();
      nextExercise();
    };
  }

  function askFeeling() {
    const set = log.sets.at(-1);
    app.innerHTML = `
      ${header()}
      <section id="step">
        <h2 class="q-title">Hvordan kjennes det?</h2>
        <p class="q-hint">${esc(ex.name)} er ferdig</p>
        <div class="row3">
          ${Object.entries(FEELING).map(([k, v]) =>
            `<button class="btn-big btn-${k}" data-feel="${k}">${v}</button>`).join('')}
        </div>
      </section>`;
    wireHeader();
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
    stopClip();
    // Fjern et påbegynt set uten registrerte reps.
    const lastSet = log.sets.at(-1);
    if (lastSet && !lastSet.parts.some((p) => p.reps > 0)) log.sets.pop();
    if (log.sets.length === 0) log.skipped = true; else log.done = true;
    save();
    nextExercise();
  }

  startExercise();

  return () => { clearTimer(); allowSleep(); cam?.stop(); };
}
