// Percorre o aplicativo já construído (npm run build && npm run preview): node testes/navegador.mjs [iphone|ipad|computador|ultrawide] [geral|comercial]
import { createRequire } from 'node:module'; import { mkdirSync } from 'node:fs'; import assert from 'node:assert/strict';
const { chromium, devices } = createRequire(import.meta.url)('playwright'); const URL_ = process.env.URL_VYRA ?? 'http://localhost:4173/'; mkdirSync('testes/capturas', { recursive: true });
const partes = process.argv[3] ? [process.argv[3]] : ['geral', 'comercial'];
const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] }); const so = process.argv[2];
// nitidez reduzida: o 3D sem placa de vídeo é lento, e o layout não muda
const casos = { iphone: { ...devices['iPhone 14'], deviceScaleFactor: 1 }, ipad: { ...devices['iPad Pro 11'], deviceScaleFactor: 1 }, computador: { viewport: { width: 1440, height: 860 }, deviceScaleFactor: 0.5 }, ultrawide: { viewport: { width: 2560, height: 1080 }, deviceScaleFactor: 0.5 } };

async function roda(nome, opcoes, parte) {
  const c = await b.newContext({ deviceScaleFactor: 1, ...opcoes, locale: 'pt-BR' }), p = await c.newPage(), erros = []; p.on('pageerror', (e) => erros.push(e.message)); p.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
  const botao = (n, o = {}) => p.getByRole('button', { name: n, ...o }), titulo = (n) => p.getByRole('heading', { level: 1, name: n, exact: true }).waitFor(), aba = (n) => p.getByRole('navigation').getByRole('button', { name: n }).click();
  const abriu = () => p.locator('.abertura').waitFor({ state: 'detached', timeout: 60000 }), passo = (t) => console.log(nome, 'ok:', t);
  // nada sai da tela, e nenhum rótulo cobre a logo
  const confere = async (n) => { await p.waitForTimeout(1800); await p.screenshot({ path: `testes/capturas/${nome}-${n}.png` }); const x = await p.evaluate(() => { const l = document.querySelector('.logo').getBoundingClientRect(), r = [...document.querySelectorAll('.rotulo')].map((e) => e.getBoundingClientRect()), s = document.querySelector('.rolagem'); return { sobra: document.documentElement.scrollWidth - innerWidth, painel: s.scrollWidth - s.clientWidth, abas: Math.max(0, Math.ceil(document.querySelector('nav').lastElementChild.getBoundingClientRect().right - document.querySelector('nav').getBoundingClientRect().right)), cobre: r.some((e) => e.left < l.right && e.right > l.left && e.top < l.bottom && e.bottom > l.top) }; }); assert.deepEqual(x, { sobra: 0, painel: 0, abas: 0, cobre: false }, n); };
  await p.goto(URL_); await abriu(); await titulo('Escritório'); await confere('1-inicio');
  assert.deepEqual(await p.locator('.numeros strong').allTextContents(), ['12', '0', '0', '0', '0', '0']); await p.getByText('Nenhum agente está ligado a uma IA').waitFor(); passo('painel começa zerado e honesto');

  if (parte === 'comercial') {
  // comercial: conversa, missão, lead, abordagem e entrega, sem misturar as listas
  await botao(/^Central de Conversas/).click(); await botao(/^VYRA PROSPECT/).click(); await titulo('VYRA PROSPECT'); await p.getByText('ainda não tem IA e não responde').waitFor(); await p.getByLabel('Texto').fill('Comece por clínicas'); await botao('Guardar mensagem').click(); await p.locator('.balao', { hasText: 'Comece por clínicas' }).waitFor();
  await p.getByLabel('Enviar como').selectOption('missao'); await p.getByLabel('Texto').fill('Clínicas de Santos'); await botao('Passar missão').click(); await p.locator('.marco', { hasText: 'Clínicas de Santos' }).waitFor(); await confere('14-conversa'); await p.locator('.marco').click(); await titulo('Clínicas de Santos');
  await botao('Registrar lead nesta missão').click(); await titulo('Novo lead'); await botao('Registrar lead').click(); await p.getByRole('alert').waitFor(); for (const [k, v] of Object.entries({ 'Nome do negócio': 'Negócio de teste', Cidade: 'Santos', Estado: 'sp', 'Fonte da informação': 'https://exemplo.com/um-endereco-muito-comprido-para-testar-a-quebra-de-linha-na-tela', 'Telefone ou WhatsApp': '13 3000-0000', 'Justificativa da qualificação': 'Não tem site', 'Mensagem sugerida': 'Olá' })) await p.getByLabel(k).fill(v); await confere('15-novo-lead'); await botao('Registrar lead').click();
  await titulo('Negócio de teste'); await botao('Qualificar').click(); await botao('Preparar abordagem').click(); await botao('Pedir aprovação').click(); assert.equal(await botao('Já enviei').count(), 0); await botao('Aprovar').click(); await botao('Já enviei').click(); await p.getByText('Enviada por você').waitFor(); await confere('16-lead'); passo('abordagem só depois do sim');
  await botao(/^Leads/).click(); await titulo('Leads'); await botao(/^Qualificados 1/).click(); await botao(/^Negócio de teste/).waitFor(); await confere('17-leads'); await p.goto(URL_ + '#leads-vyra-studio-prospect'); await p.getByText('Nenhum lead registrado').waitFor();
  await p.goto(URL_ + '#vyra-prospect'); await titulo('VYRA PROSPECT'); await p.getByText('Público e responsabilidades').click(); await confere('18-perfil'); await botao(/^Clínicas de Santos/).click(); await botao('Registrar entrega').click(); await p.getByLabel('Informações coletadas').fill('Um negócio sem site'); await botao('Entregar', { exact: true }).click(); await botao(/^Resultado/).click(); await titulo('Clínicas de Santos'); await confere('19-entrega');
  await botao('Caixa de Entregas').click(); await p.getByText('ainda não está ativa').waitFor(); await botao('Consolidar entregas').click(); await p.getByLabel('Título').fill('Semana'); await p.getByLabel('Resumo').fill('Resumo'); await botao('Guardar consolidação').click(); await p.getByText('1 lead, 1 qualificado)').waitFor(); await confere('20-entregas'); await p.goto(URL_ + '#manager'); await botao(/^VYRA STUDIO PROSPECT/).waitFor(); passo('conversa, lead, entrega e consolidação');
  await p.reload(); await abriu(); await botao(/^VYRA STUDIO PROSPECT/).waitFor(); await p.goto(URL_ + '#conversa-vyra-prospect'); await p.locator('.balao', { hasText: 'Comece por clínicas' }).waitFor(); passo('conversa guardada depois de recarregar');
  assert.deepEqual(erros, []); await c.close(); return; }

  // o 3D abre setor e agente
  const s = await p.locator('.rotulo', { hasText: 'Criação' }).boundingBox(); await p.mouse.click(s.x + s.width / 2, s.y + s.height + 14); await p.waitForFunction(() => ['criacao', 'creative', 'copywriter', 'seo'].includes(location.hash.slice(1)), null, { timeout: 15000 });
  await p.goto(URL_ + '#criacao'); await titulo('Criação'); await confere('2-setor');
  const q = await p.locator('.rotulo', { hasText: 'CREATIVE' }).boundingBox(); await p.mouse.click(q.x + q.width / 2, q.y + q.height + 22); await p.waitForFunction(() => ['creative', 'copywriter', 'seo'].includes(location.hash.slice(1)), null, { timeout: 15000 });
  await p.goto(URL_ + '#creative'); await titulo('CREATIVE'); await p.getByText('Não conectada').waitFor(); await confere('3-agente'); passo('toque no 3D');
  await aba('Agentes'); await titulo('Agentes'); assert.equal(await p.locator('.lista li').count(), 12); await confere('4-agentes');

  // projeto, solicitação e tarefa
  await aba('Projetos'); await botao('Novo projeto').click(); await botao('Criar projeto').click(); await p.getByRole('alert').waitFor();
  await p.getByLabel('Nome do projeto').fill('Projeto de teste'); await p.getByLabel('Cliente').fill('Cliente de teste'); await p.getByLabel('Briefing').fill('Texto do briefing'); await p.getByLabel('FRONTEND').check(); await confere('5-novo-projeto'); await botao('Criar projeto').click(); await titulo('Projeto de teste'); passo('projeto criado');
  await botao('Nova tarefa').click(); await p.getByLabel('Título').fill('Publicar a página'); await p.getByLabel('Responsável').selectOption('ops'); await p.getByLabel('Prioridade').selectOption('alta'); await p.getByLabel('Exige sua aprovação?').selectOption('publicar'); await confere('6-nova-tarefa'); await botao('Criar tarefa').click();
  await titulo('Publicar a página'); assert.equal(await botao('Começar').count(), 0); await confere('7-tarefa-aprovacao');
  await aba('Aprovações'); await confere('8-aprovacoes'); await botao('Aprovar').click(); await p.getByText('Nada espera a sua decisão.').waitFor(); await botao(/Publicar a página/).click();
  await botao('Começar').click(); await botao('Registrar entrega').click(); await p.getByLabel('Nome da entrega').fill('Endereço'); await p.getByLabel('Texto ou link').fill('texto'.repeat(60)); await botao('Guardar entrega').click(); await botao('Concluir').click(); await botao('Reabrir').waitFor(); await confere('9-tarefa-feita'); passo('tarefa sensível: aprovada, entregue e concluída');
  await p.goto(URL_ + '#manager'); await p.getByLabel('Nova solicitação').fill('Site novo'); await botao('Enviar solicitação').click(); await p.getByText('Solicitação guardada').waitFor(); await confere('10-manager'); await botao(/^Site novo/).click(); await botao('Criar tarefa desta solicitação').click(); await p.getByLabel('Título').fill('Textos do site'); await p.getByLabel('Responsável').selectOption('copywriter'); await botao('Criar tarefa', { exact: true }).click(); await titulo('Textos do site'); passo('solicitação dividida');
  await botao('Cancelar tarefa').click(); await botao('Confirmar cancelamento').click(); await botao('Reabrir').waitFor();
  await botao('VYRA, ver o escritório inteiro').click(); await titulo('Escritório'); assert.deepEqual(await p.locator('.numeros strong').allTextContents(), ['12', '0', '1', '1', '1', '0']); await confere('11-inicio-com-dados');

  // histórico, cópia de segurança e recarga
  await botao(/^Histórico/).click(); await titulo('Histórico'); assert.ok(await p.locator('.registros li').count() >= 9); const [d] = await Promise.all([p.waitForEvent('download'), botao('Baixar cópia').click()]); const arq = await d.path(); await confere('12-historico');
  await p.evaluate(() => localStorage.clear()); await p.reload(); await titulo('Histórico'); await p.getByText('Nada registrado ainda.').waitFor(); await p.locator('input[type=file]').setInputFiles(arq); await botao('Substituir os dados').click(); await p.getByText('Cópia restaurada.').waitFor();
  await p.reload(); await abriu(); await aba('Tarefas'); assert.equal(await p.locator('.lista li').count(), 1); await confere('13-tarefas'); passo('dados guardados, copiados e restaurados');
  await p.goto(URL_ + '#tarefa-naoexiste'); await titulo('Não encontrado'); assert.deepEqual(erros, []);
  // sem internet
  await p.waitForFunction(() => navigator.serviceWorker?.controller, null, { timeout: 15000 }); await p.reload(); await abriu(); await c.setOffline(true); await p.reload(); await abriu(); passo('abre sem internet'); await c.close();
}
for (const [n, o] of Object.entries(casos)) if (!so || so === n) { const { defaultBrowserType: _, ...x } = o; for (const q of partes) await roda(n, x, q); }
await b.close(); console.log('tudo certo');
