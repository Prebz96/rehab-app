// Holder skjermen våken under økta (der nettleseren støtter det).
let lock = null;
let wanted = false;

async function request() {
  try {
    if ('wakeLock' in navigator && document.visibilityState === 'visible') {
      lock = await navigator.wakeLock.request('screen');
    }
  } catch {
    /* ikke støttet eller avslått – ikke kritisk */
  }
}

document.addEventListener('visibilitychange', () => {
  if (wanted && document.visibilityState === 'visible') request();
});

export function keepAwake() {
  wanted = true;
  request();
}

export function allowSleep() {
  wanted = false;
  lock?.release().catch(() => {});
  lock = null;
}
