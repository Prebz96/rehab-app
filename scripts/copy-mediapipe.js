// Kopierer MediaPipe sine wasm-filer til public/mediapipe, så appen virker offline
// og ikke henter noe fra Google sine servere. Kjøres automatisk før dev/build.
import { copyFileSync, mkdirSync } from 'node:fs';
const from = 'node_modules/@mediapipe/tasks-vision/wasm/';
const to = 'public/mediapipe/';
mkdirSync(to, { recursive: true });
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) copyFileSync(from + f, to + f);
console.log('MediaPipe wasm kopiert.');
