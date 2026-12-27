// Fotografa telas: node testes/foto.mjs 390x844 '#rota' arquivo.png [...]. Se existir DADOS, abre com essa cópia de segurança.
import { createRequire } from 'node:module'; import { readFileSync } from 'node:fs'; const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] }), a = process.argv.slice(2), dados = process.env.DADOS && readFileSync(process.env.DADOS, 'utf8');
await Promise.all(Array.from({ length: a.length / 3 }, (_, i) => a.slice(i * 3, i * 3 + 3)).map(async ([t, rota, arq]) => {
  const [width, height] = t.split('x').map(Number), p = await (await b.newContext({ viewport: { width, height }, locale: 'pt-BR' })).newPage(); p.on('pageerror', (e) => console.log('ERRO', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('ERRO', m.text()));
  if (dados) await p.addInitScript((d) => localStorage.setItem('vyra:operacao:v1', d), dados);
  await p.goto('http://localhost:4173/' + rota); await p.locator('.abertura').waitFor({ state: 'detached', timeout: 60000 }); await p.waitForTimeout(5000); await p.screenshot({ path: arq });
  const n = await p.evaluate(() => { const n = document.querySelector('nav'), r = n.getBoundingClientRect(); return n.lastElementChild.getBoundingClientRect().right - r.right; }); if (n > 0) console.log('ABAS PASSAM', t, n);
})); await b.close();
