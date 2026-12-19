// Små felles hjelpere for skjermene.

export const $ = (sel, root = document) => root.querySelector(sel);

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// Ring som fylles. value/max, stort tall i midten.
export function ring(value, max, { size = 220, label = '', id = '' } = {}) {
  const r = 44;
  const c = 2 * Math.PI * r;
  const frac = max ? Math.min(value / max, 1) : 0;
  return `
    <div class="ring" style="width:${size}px;height:${size}px" ${id ? `id="${id}"` : ''}>
      <svg viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="${r}" class="ring-bg"/>
        <circle cx="50" cy="50" r="${r}" class="ring-fg"
          stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - frac)}"/>
      </svg>
      <div class="ring-text">
        <span class="ring-num">${value}</span>
        ${label ? `<span class="ring-label">${label}</span>` : ''}
      </div>
    </div>`;
}

export function setRing(el, value, max) {
  const fg = el.querySelector('.ring-fg');
  const c = parseFloat(fg.getAttribute('stroke-dasharray'));
  fg.setAttribute('stroke-dashoffset', c * (1 - Math.min(value / max, 1)));
  el.querySelector('.ring-num').textContent = value;
}

export function pop(el) {
  el.classList.remove('pop');
  void el.offsetWidth; // start animasjonen på nytt
  el.classList.add('pop');
}

export function formatDate(ts, opts = { day: 'numeric', month: 'short' }) {
  return new Date(ts).toLocaleDateString('nb-NO', opts);
}

export function formatDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return m ? `${m} min${s ? ` ${s} s` : ''}` : `${s} s`;
}

// Nedtelling. Kaller onTick(sekIgjen) og onDone(). Returnerer stopp-funksjon.
export function countdown(seconds, onTick, onDone) {
  const end = Date.now() + seconds * 1000;
  let last = -1;
  const id = setInterval(() => {
    const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    if (left !== last) { last = left; onTick(left); }
    if (left <= 0) { clearInterval(id); onDone(); }
  }, 100);
  onTick(seconds);
  return () => clearInterval(id);
}

// Konfetti på en canvas over hele skjermen.
export function confetti(duration = 2500) {
  const canvas = document.getElementById('confetti');
  const g = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  g.scale(dpr, dpr);
  const colors = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#9887ef'];
  const bits = Array.from({ length: 140 }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 80,
    y: innerHeight * 0.35,
    vx: (Math.random() - 0.5) * 12,
    vy: -Math.random() * 14 - 4,
    s: 5 + Math.random() * 6,
    r: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.3,
    c: colors[Math.floor(Math.random() * colors.length)],
  }));
  const start = performance.now();
  canvas.style.display = 'block';
  (function frame(now) {
    g.clearRect(0, 0, innerWidth, innerHeight);
    for (const b of bits) {
      b.vy += 0.35; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.r += b.vr;
      g.save(); g.translate(b.x, b.y); g.rotate(b.r);
      g.fillStyle = b.c; g.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2);
      g.restore();
    }
    if (now - start < duration) requestAnimationFrame(frame);
    else { g.clearRect(0, 0, innerWidth, innerHeight); canvas.style.display = 'none'; }
  })(start);
}
