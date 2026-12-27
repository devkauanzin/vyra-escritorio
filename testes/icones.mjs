// Gera os ícones do aplicativo a partir do símbolo oficial.
import { createRequire } from 'node:module'; import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright'); const b = await chromium.launch(), s = readFileSync('public/marca/simbolo.svg', 'utf8');
for (const n of [180, 192, 512]) { const p = await b.newPage({ viewport: { width: n, height: n } }); await p.setContent(`<body style="margin:0;background:#000;color:#fff;display:grid;place-items:center;height:100vh"><div style="width:58%;line-height:0">${s}</div>`); await p.screenshot({ path: `public/marca/icone-${n}.png` }); }
await b.close();
