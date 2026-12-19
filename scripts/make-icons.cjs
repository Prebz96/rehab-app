// Lager app-ikoner (PNG) fra en SVG. Kjør: node scripts/make-icons.cjs
const { chromium } = require('playwright');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" fill="#121417"/>
  <circle cx="50" cy="50" r="32" fill="none" stroke="#272b32" stroke-width="9"/>
  <circle cx="50" cy="50" r="32" fill="none" stroke="#338ced" stroke-width="9" stroke-linecap="round"
    stroke-dasharray="201" stroke-dashoffset="50" transform="rotate(-90 50 50)"/>
  <polyline points="36,51 46,61 65,40" fill="none" stroke="#efefef" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<style>body{margin:0}svg{width:${size}px;height:${size}px;display:block}</style>${svg}`);
    await p.screenshot({ path: `public/${name}` });
  }
  await b.close();
})();
