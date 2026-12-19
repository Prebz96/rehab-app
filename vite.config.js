import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

// Lager service worker (dist/sw.js) med liste over alle filer i bygget,
// slik at hele appen lagres for offline-bruk ved første besøk.
function serviceWorker() {
  return {
    name: 'rehab-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map'));
      const publicFiles = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
      const all = ['./', ...[...files, ...publicFiles].map((f) => './' + f)];
      const version = Date.now().toString(36);
      const template = readFileSync('src/sw-template.js', 'utf8');
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: template
          .replace('__VERSION__', version)
          .replace('__FILES__', JSON.stringify(all)),
      });
    },
  };
}

export default defineConfig({
  base: './', // relative stier: fungerer på https://bruker.github.io/repo-navn/
  plugins: [serviceWorker()],
});
