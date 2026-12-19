import { put } from '../db.js';
import { esc } from '../ui.js';

// Sjekk før økta: ett spørsmål om gangen, bare trykk.
const scale = (key) =>
  `<div class="grid-11">${Array.from({ length: 11 }, (_, i) =>
    `<button class="btn-num" data-${key}="${i}">${i}</button>`).join('')}</div>`;

const steps = [
  {
    key: 'pain',
    title: 'Smerte nå',
    hint: '0 = ingen · 10 = verst tenkelig',
    body: () => scale('pain'),
  },
  {
    key: 'radiation',
    title: 'Utstråling ned i leggen',
    hint: 'Sammenlignet med sist',
    body: () => `<div class="stack">
      <button class="btn-big" data-radiation="mer">Mer</button>
      <button class="btn-big" data-radiation="likt">Likt</button>
      <button class="btn-big" data-radiation="mindre">Mindre</button></div>`,
  },
  {
    key: 'foot',
    title: 'Løfte venstre fot',
    hint: 'Hvor tungt? 0 = lett · 10 = klarer ikke',
    body: () => scale('foot'),
  },
  {
    key: 'flags',
    title: 'Har du noe av dette nå?',
    hint: '',
    body: () => `<div class="stack">
      <button class="btn-big btn-flag" data-flag="numbness">Nummenhet i skrittet</button>
      <button class="btn-big btn-flag" data-flag="bladder">Problemer med å tisse eller holde på avføring</button>
      <button class="btn-huge btn-go" data-flag="none">Nei, ingen av disse<br><small>Start økta</small></button></div>`,
  },
];

export function check(app, _p, go) {
  const answers = {};
  let i = 0;

  function render() {
    const s = steps[i];
    app.innerHTML = `
      <header class="top">
        <button class="btn-small" id="back">‹ ${i ? 'Tilbake' : 'Hjem'}</button>
        <span class="dots">${steps.map((_, n) => `<i class="${n <= i ? 'on' : ''}"></i>`).join('')}</span>
      </header>
      <h2 class="q-title">${esc(s.title)}</h2>
      ${s.hint ? `<p class="q-hint">${esc(s.hint)}</p>` : ''}
      ${s.body()}`;

    app.querySelector('#back').onclick = () => (i ? (i--, render()) : go('home'));

    app.querySelectorAll('button[data-pain],button[data-foot],button[data-radiation]').forEach((b) => {
      b.onclick = () => {
        const [k, v] = Object.entries(b.dataset)[0];
        answers[k] = k === 'radiation' ? v : Number(v);
        b.classList.add('chosen');
        setTimeout(() => { i++; render(); }, 180);
      };
    });

    app.querySelectorAll('button[data-flag]').forEach((b) => {
      b.onclick = async () => {
        const flag = b.dataset.flag;
        const now = Date.now();
        if (flag === 'none') {
          const id = await put('sessions', { startedAt: now, check: answers, exercises: [] });
          go('session', { id, check: answers, startedAt: now });
        } else {
          await put('sessions', {
            startedAt: now, endedAt: now, check: answers, exercises: [], redFlag: flag,
          });
          redFlag(app, go);
        }
      };
    });
  }
  render();
}

function redFlag(app, go) {
  app.className = 'screen-redflag';
  app.innerHTML = `
    <section class="redflag">
      <h2>Stopp økta</h2>
      <p class="redflag-text">Ring legevakt <b>116 117</b> nå.<br>Ved akutt forverring: ring <b>113</b>.</p>
      <a class="btn-huge btn-call" href="tel:116117">Ring 116 117</a>
      <a class="btn-big btn-call-113" href="tel:113">Ring 113</a>
      <button class="btn-link" id="home">Til start</button>
    </section>`;
  app.querySelector('#home').onclick = () => go('home');
}
