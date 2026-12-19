// Linjegraf: smerte og fot-tyngde over tid (samme skala 0–10, én akse).
import { formatDate } from './ui.js';

const SERIES = [
  { key: 'pain', name: 'Smerte', cls: 's1' },
  { key: 'foot', name: 'Fot-tyngde', cls: 's2' },
];

export function chart(points) {
  if (points.length < 2) {
    return `<p class="empty">Grafen vises etter to økter.</p>`;
  }
  const W = 340, H = 200, L = 26, R = 74, T = 12, B = 26;
  const t0 = points[0].t, t1 = points.at(-1).t;
  const x = (t) => L + ((t - t0) / (t1 - t0 || 1)) * (W - L - R);
  const y = (v) => T + (1 - v / 10) * (H - T - B);

  const grid = [0, 5, 10].map((v) =>
    `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/>
     <text class="axis" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('');

  // Sluttetiketter: hold minst 14 px avstand så de ikke overlapper.
  const ends = SERIES.map((s) => {
    const pts = points.filter((p) => typeof p[s.key] === 'number');
    return pts.length ? y(pts.at(-1)[s.key]) : null;
  });
  if (ends[0] !== null && ends[1] !== null && Math.abs(ends[0] - ends[1]) < 14) {
    const mid = (ends[0] + ends[1]) / 2;
    const up = ends[0] <= ends[1] ? 0 : 1;
    ends[up] = mid - 7; ends[1 - up] = mid + 7;
  }

  const lines = SERIES.map((s, si) => {
    const pts = points.filter((p) => typeof p[s.key] === 'number');
    if (!pts.length) return '';
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p[s.key]).toFixed(1)}`).join('');
    const last = pts.at(-1);
    const dots = pts.length <= 30
      ? pts.map((p) => `<circle class="dot ${s.cls}" cx="${x(p.t)}" cy="${y(p[s.key])}" r="4"/>`).join('') : '';
    return `<path class="line ${s.cls}" d="${d}"/>${dots}
      <text class="end-label" x="${x(last.t) + 8}" y="${ends[si] + 4}">${s.name} ${last[s.key]}</text>`;
  }).join('');

  const xLabels = `
    <text class="axis" x="${L}" y="${H - 6}">${formatDate(t0)}</text>
    <text class="axis" x="${W - R}" y="${H - 6}" text-anchor="end">${formatDate(t1)}</text>`;

  const rows = [...points].reverse().map((p) =>
    `<tr><td>${formatDate(p.t)}</td><td>${p.pain ?? '–'}</td><td>${p.foot ?? '–'}</td></tr>`).join('');

  return `
    <div class="legend">
      ${SERIES.map((s) => `<span><i class="key ${s.cls}"></i>${s.name}</span>`).join('')}
    </div>
    <div class="chart-wrap">
      <svg class="chart" data-geo="${[t0, t1, L, R, W].join(',')}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Graf over smerte og fot-tyngde">
        ${grid}${lines}${xLabels}
        <line class="cross" id="cross" y1="${T}" y2="${H - B}" visibility="hidden"/>
        <rect class="hit" x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}"/>
      </svg>
      <div class="tooltip" id="tip" hidden></div>
    </div>
    <details class="table-view"><summary>Vis som tabell</summary>
      <table><thead><tr><th>Dato</th><th>Smerte</th><th>Fot</th></tr></thead><tbody>${rows}</tbody></table>
    </details>`;
}

// Trykk/dra på grafen for å se verdiene for nærmeste økt.
export function wireChart(root, points) {
  const svg = root.querySelector('.chart');
  if (!svg) return;
  const tip = root.querySelector('#tip');
  const cross = root.querySelector('#cross');
  const [t0, t1, L, R, W] = svg.dataset.geo.split(',').map(Number);
  const show = (e) => {
    const box = svg.getBoundingClientRect();
    const sx = ((e.clientX - box.left) / box.width) * W;
    const t = t0 + ((sx - L) / (W - L - R)) * (t1 - t0);
    const p = points.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
    const px = L + ((p.t - t0) / (t1 - t0 || 1)) * (W - L - R);
    cross.setAttribute('x1', px); cross.setAttribute('x2', px);
    cross.setAttribute('visibility', 'visible');
    tip.hidden = false;
    tip.innerHTML = `<b>${formatDate(p.t, { weekday: 'short', day: 'numeric', month: 'short' })}</b>
      <span><i class="key s1"></i>Smerte ${p.pain ?? '–'}</span>
      <span><i class="key s2"></i>Fot ${p.foot ?? '–'}</span>`;
    const left = (px / W) * box.width;
    tip.style.left = `${Math.min(Math.max(left, 60), box.width - 60)}px`;
  };
  const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); };
  svg.addEventListener('pointerdown', show);
  svg.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'mouse') show(e); });
  svg.addEventListener('pointerleave', hide);
}
