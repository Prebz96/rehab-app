import { getAll, put, del } from '../db.js';
import { esc, formatDate } from '../ui.js';

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export async function notes(app, _p, go) {
  const list = (await getAll('notes')).sort((a, b) => b.date - a.date);

  app.innerHTML = `
    <header class="top">
      <button class="btn-small" id="back">‹ Hjem</button>
      <h1>Notater</h1><span></span>
    </header>
    <section class="panel">
      <input type="date" id="date" value="${today()}">
      <textarea id="text" rows="3" placeholder="F.eks. «Strikkøvelsen var vond»"></textarea>
      <button class="btn-huge" id="save">Lagre notat</button>
    </section>
    <section class="panel">
      ${list.length ? `<ul class="list">${list.map((n) => `
        <li><b>${formatDate(n.date)}</b> ${esc(n.text)}
          <button class="btn-del" data-del="${n.id}" aria-label="Slett">✕</button></li>`).join('')}</ul>`
        : '<p class="empty">Ingen notater ennå.</p>'}
    </section>`;

  app.querySelector('#back').onclick = () => go('home');
  app.querySelector('#save').onclick = async () => {
    const text = app.querySelector('#text').value.trim();
    if (!text) return;
    const d = app.querySelector('#date').value || today();
    const [y, m, day] = d.split('-').map(Number);
    await put('notes', { date: new Date(y, m - 1, day, 12).getTime(), text });
    go('notes');
  };
  app.querySelectorAll('[data-del]').forEach((b) => {
    b.onclick = async () => {
      if (confirm('Slette notatet?')) { await del('notes', Number(b.dataset.del)); go('notes'); }
    };
  });
}
