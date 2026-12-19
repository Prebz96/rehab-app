// Enkle egne strektegninger (SVG). Ingen bilder fra nettet.
const wrap = (inner) =>
  `<svg class="drawing" viewBox="0 0 120 62" fill="none" stroke="currentColor" stroke-width="3"
     stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
     <line x1="4" y1="57" x2="116" y2="57" stroke-width="1.5" opacity=".35"/>${inner}</svg>`;

const head = (x, y) => `<circle cx="${x}" cy="${y}" r="6"/>`;
const arrow = (x, y1, y2) =>
  `<g class="accent"><line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}"/>
   <polyline points="${x - 4},${y2 + 5} ${x},${y2} ${x + 4},${y2 + 5}"/></g>`;

export const drawings = {
  svai: wrap(`
    ${head(26, 22)}
    <polyline points="110,54 62,54 34,32"/>
    <polyline points="34,32 38,54 20,54"/>
    ${arrow(46, 34, 18)}`),

  benloft: wrap(`
    ${head(14, 42)}
    <polyline points="22,48 62,50 112,53"/>
    <polyline points="62,50 104,26" class="accent"/>
    <polyline points="26,47 20,36 14,36"/>`),

  taloft: wrap(`
    ${head(58, 10)}
    <line x1="58" y1="16" x2="58" y2="38"/>
    <polyline points="58,22 50,32"/><polyline points="58,22 66,32"/>
    <line x1="58" y1="38" x2="58" y2="53"/>
    <polyline points="56,54 72,47" class="accent"/>
    ${arrow(80, 50, 36)}`),

  sideplanke: wrap(`
    ${head(18, 26)}
    <polyline points="26,34 66,42 106,54"/>
    <polyline points="26,34 28,54 42,54"/>
    <polyline points="26,34 66,50 106,54" stroke-dasharray="3 5" stroke-width="2" opacity=".5"/>
    ${arrow(66, 54, 32)}`),

  catcamel: wrap(`
    ${head(20, 28)}
    <path d="M30 32 Q57 10 86 32" class="accent"/>
    <path d="M30 32 Q57 46 86 32" stroke-dasharray="3 5" stroke-width="2" opacity=".5"/>
    <line x1="30" y1="32" x2="30" y2="54"/>
    <polyline points="86,32 86,54 106,54"/>`),
};
