// Fotografa telas: node testes/foto.mjs iphone|computador '#rota' arquivo.png
import { createRequire } from 'node:module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] }); const a = process.argv.slice(2);
await Promise.all(Array.from({ length: a.length / 3 }, (_, i) => a.slice(i * 3, i * 3 + 3)).map(async ([ap, rota, arq]) => {
  const { defaultBrowserType: _, ...d } = ap === 'iphone' ? devices['iPhone 14'] : { viewport: { width: 1440, height: 860 }, deviceScaleFactor: 1.5 };
  const p = await (await b.newContext(d)).newPage(); p.on('pageerror', (e) => console.log('ERRO', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('ERRO', m.text()));
  await p.goto('http://localhost:4173/' + rota); await p.locator('.abertura').waitFor({ state: 'detached', timeout: 60000 }); await p.waitForTimeout(6000); await p.screenshot({ path: arq });
})); await b.close();
