// Percorre o aplicativo já construído (npm run build && npm run preview) em iPhone e computador.
import { createRequire } from 'node:module'; import { mkdirSync } from 'node:fs'; import assert from 'node:assert/strict';
const { chromium, devices } = createRequire(import.meta.url)('playwright'); const URL_ = process.env.URL_VYRA ?? 'http://localhost:4173/'; mkdirSync('testes/capturas', { recursive: true });
const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] }); const so = process.argv[2];
async function roda(nome, opcoes) {
  const c = await b.newContext({ ...opcoes, locale: 'pt-BR' }), p = await c.newPage(), erros = []; p.on('pageerror', (e) => erros.push(e.message)); p.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
  const foto = async (n) => { await p.waitForTimeout(3500); await p.screenshot({ path: `testes/capturas/${nome}-${n}.png` }); };
  const t0 = Date.now(); await p.goto(URL_); await p.locator('.abertura').waitFor({ state: 'detached', timeout: 60000 }); console.log(nome, 'abriu em', Date.now() - t0, 'ms');
  const sobra = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.equal(await sobra(), 0);
  await foto('1-geral');
  // toque numa sala, direto no 3D
  const sala = await p.locator('.rotulo', { hasText: 'Marketing' }).boundingBox(); await p.mouse.click(sala.x + sala.width / 2, sala.y + sala.height + 14);
  await p.waitForFunction(() => location.hash === '#marketing' || location.hash.startsWith('#mkt-'), null, { timeout: 15000 }); console.log(nome, 'toque no 3D abriu', await p.evaluate(() => location.hash));
  await p.goto(URL_ + '#marketing'); await p.getByRole('heading', { name: 'Marketing' }).waitFor(); await foto('2-sala');
  // toque numa pessoa, direto no 3D
  const pes = await p.locator('.rotulo', { hasText: 'Motions' }).boundingBox(); await p.mouse.click(pes.x + pes.width / 2, pes.y + pes.height + 22);
  await p.waitForFunction(() => location.hash.startsWith('#mkt-'), null, { timeout: 15000 }); console.log(nome, 'toque na pessoa abriu', await p.evaluate(() => location.hash)); await foto('3-pessoa');
  await p.goBack(); await p.getByRole('heading', { name: 'Marketing' }).waitFor();
  await p.getByRole('button', { name: 'Escritório', exact: true }).click(); await p.getByRole('button', { name: 'Falar com o gerente-geral' }).click();
  await p.getByLabel('Seu pedido').fill('Bom dia'); await p.getByRole('button', { name: 'Enviar pedido' }).click(); await p.getByText('Qual departamento cuida disso?').waitFor();
  await p.getByLabel('Seu pedido').fill('Criar um site para um cliente novo'); await p.getByRole('button', { name: 'Enviar pedido' }).click();
  const empate = await p.getByText('Qual departamento cuida disso?').count(); if (empate) await p.getByRole('button', { name: 'Desenvolvimento', exact: true }).last().click();
  await p.getByText('Encaminhado para Desenvolvimento').waitFor(); await foto('4-diretoria');
  await p.reload(); await p.getByText('Pedidos guardados').waitFor(); await p.locator('.abertura').waitFor({ state: 'detached', timeout: 60000 });
  await p.getByRole('button', { name: /Apagar o pedido/ }).click(); assert.equal(await p.getByText('Pedidos guardados').count(), 0);
  await p.getByRole('button', { name: 'Escritório', exact: true }).click(); await p.getByRole('switch').click(); assert.equal(await p.locator('.aviso').count(), 0); await p.goto(URL_ + '#dev-sites'); await p.getByText('Este agente ainda não foi ativado.').waitFor();
  assert.equal(await sobra(), 0); assert.deepEqual(erros, []);
  // sem internet
  await p.waitForFunction(() => navigator.serviceWorker?.controller, null, { timeout: 15000 }); await p.reload(); await p.locator('.abertura').waitFor({ state: 'detached', timeout: 60000 }); await c.setOffline(true); await p.reload(); await p.locator('.abertura').waitFor({ state: 'detached', timeout: 60000 }); console.log(nome, 'abre sem internet: ok'); await c.close();
}
const casos = { iphone: devices['iPhone 14'], computador: { viewport: { width: 1440, height: 860 }, deviceScaleFactor: 1 } };
for (const [n, o] of Object.entries(casos)) if (!so || so === n) { const { defaultBrowserType: _, ...x } = o; await roda(n, x); }
await b.close(); console.log('tudo certo');
