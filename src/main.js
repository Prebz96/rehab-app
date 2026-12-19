import './style.css';
import { home } from './screens/home.js';
import { check } from './screens/check.js';
import { session } from './screens/session.js';
import { summary } from './screens/summary.js';
import { log } from './screens/log.js';
import { notes } from './screens/notes.js';

const screens = { home, check, session, summary, log, notes };
const app = document.getElementById('app');
let cleanup = null;

// Bytt skjerm. Hver skjerm kan returnere en opprydningsfunksjon.
export async function go(name, params = {}) {
  if (typeof cleanup === 'function') cleanup();
  cleanup = null;
  app.innerHTML = '';
  app.className = `screen-${name}`;
  window.scrollTo(0, 0);
  cleanup = await screens[name](app, params, go);
}

go('home');

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js');
}
