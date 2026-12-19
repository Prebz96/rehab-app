import { getAll, exportAll, importAll, del } from '../db.js';
import { isCompleted } from '../dosing.js';
import { chart, wireChart } from '../chart.js';
import { buildReport } from '../report.js';
import { totals } from './summary.js';
import { esc, formatDate, formatDuration } from '../ui.js';

export async function log(app, _p, go) {
  const sessions = (await getAll('sessions')).sort((a, b) => a.startedAt - b.startedAt);
  const notes = await getAll('notes');
  const clips = (await getAll('clips')).sort((a, b) => b.createdAt - a.createdAt);
  const points = sessions
    .filter((s) => s.check && typeof s.check.pain === 'number')
    .map((s) => ({ t: s.startedAt, pain: s.check.pain, foot: s.check.foot }));
  const recent = sessions.filter((s) => isCompleted(s) || s.redFlag).slice(-10).reverse();

  app.innerHTML = `
    <header class="top">
      <button class="btn-small" id="back">‹ Hjem</button>
      <h1>Logg</h1><span></span>
    </header>

    <section class="panel">
      <h2>Smerte og fot over tid</h2>
      ${chart(points)}
    </section>

    <section class="panel">
      <h2>Fysio-rapport</h2>
      <div class="row3" id="weeks">
        <button class="btn-big" data-w="2">2 uker</button>
        <button class="btn-big" data-w="3">3 uker</button>
        <button class="btn-big" data-w="4">4 uker</button>
      </div>
      <div id="report" hidden>
        <textarea id="report-text" readonly rows="14"></textarea>
        <button class="btn-huge" id="copy">Kopier</button>
      </div>
    </section>

    <section class="panel">
      <h2>Siste økter</h2>
      ${recent.length ? `<ul class="list">${recent.map((s) => {
        if (s.redFlag) return `<li><b>${formatDate(s.startedAt)}</b> <span class="muted">Stoppet – rødt flagg</span></li>`;
        const t = totals(s);
        return `<li><b>${formatDate(s.startedAt)}</b> ${t.exercises} ${t.exercises === 1 ? 'øvelse' : 'øvelser'} · ${t.reps} reps · ${formatDuration(t.sec)}
          ${t.smart ? '🧠' : ''}<span class="muted"> Smerte ${s.check.pain}, fot ${s.check.foot}</span></li>`;
      }).join('')}</ul>` : '<p class="empty">Ingen økter ennå.</p>'}
    </section>

    <section class="panel">
      <h2>📹 Videoklipp</h2>
      ${clips.length ? `<ul class="list">${clips.map((c) => `
        <li class="clip"><b>${formatDate(c.createdAt)}</b> ${esc(c.name)}
          <div class="row3 clip-btns">
            <button class="btn-small" data-play="${esc(c.id)}">▶︎ Spill</button>
            <button class="btn-small" data-share="${esc(c.id)}">Lagre/del</button>
            <button class="btn-small" data-delclip="${esc(c.id)}">Slett</button>
          </div></li>`).join('')}</ul>
        <video id="player" controls playsinline hidden></video>`
        : '<p class="empty">Ingen klipp ennå. Trykk «⏺ Film» under et set med kamera på.</p>'}
      <p class="muted">Ett klipp per øvelse per uke. Klipp blir aldri sendt noen steder.</p>
    </section>

    <section class="panel">
      <h2>Backup</h2>
      <p class="muted">Data ligger bare på denne telefonen. Ta backup av og til.</p>
      <div class="row">
        <button class="btn-big" id="export">Eksporter</button>
        <label class="btn-big" for="import-file">Importer</label>
      </div>
      <input type="file" id="import-file" accept="application/json,.json" hidden>
    </section>`;

  app.querySelector('#back').onclick = () => go('home');
  wireChart(app, points);

  // Rapport
  const reportBox = app.querySelector('#report');
  const reportText = app.querySelector('#report-text');
  app.querySelectorAll('[data-w]').forEach((b) => {
    b.onclick = () => {
      app.querySelectorAll('[data-w]').forEach((x) => x.classList.toggle('chosen', x === b));
      reportText.value = buildReport(sessions, notes, Number(b.dataset.w));
      reportBox.hidden = false;
    };
  });
  app.querySelector('#copy').onclick = async (e) => {
    try {
      await navigator.clipboard.writeText(reportText.value);
    } catch {
      reportText.select();
      document.execCommand('copy');
    }
    e.target.textContent = 'Kopiert ✓';
    setTimeout(() => (e.target.textContent = 'Kopier'), 2000);
  };

  // Videoklipp
  const player = app.querySelector('#player');
  const clipById = (id) => clips.find((c) => c.id === id);
  app.querySelectorAll('[data-play]').forEach((b) => {
    b.onclick = () => {
      if (player.src) URL.revokeObjectURL(player.src);
      player.src = URL.createObjectURL(clipById(b.dataset.play).blob);
      player.hidden = false;
      player.play();
    };
  });
  app.querySelectorAll('[data-share]').forEach((b) => {
    b.onclick = async () => {
      const c = clipById(b.dataset.share);
      const ext = c.mime?.includes('mp4') ? 'mp4' : 'webm';
      const file = new File([c.blob], `${c.exId}-${new Date(c.createdAt).toISOString().slice(0, 10)}.${ext}`, { type: c.mime || 'video/mp4' });
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file] }); } catch { /* avbrutt */ }
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(file);
        a.download = file.name;
        a.click();
      }
    };
  });
  app.querySelectorAll('[data-delclip]').forEach((b) => {
    b.onclick = async () => {
      if (confirm('Slette klippet?')) { await del('clips', b.dataset.delclip); go('log'); }
    };
  });

  // Eksport: del-ark på iPhone (lagre i Filer), ellers vanlig nedlasting.
  app.querySelector('#export').onclick = async () => {
    const data = JSON.stringify(await exportAll(), null, 2);
    const name = `rehab-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([data], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); return; } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  app.querySelector('#import-file').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!confirm(`Erstatte ALLE data med backupen?\n${data.sessions?.length ?? 0} økter, ${data.notes?.length ?? 0} notater.`)) return;
      await importAll(data);
      alert('Backup importert.');
      go('log');
    } catch (err) {
      alert(`Kunne ikke importere: ${err.message}`);
    }
  };
}
