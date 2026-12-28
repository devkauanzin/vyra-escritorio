// Aplicativo construído + servidor de teste: banco em memória e pesquisa inventada. Nada sai desta máquina.
// node testes/servidor.mjs [porta] [sem-servidor|com-servidor]
import { createServer as http } from 'node:http'; import { readFile } from 'node:fs/promises'; import { extname, join, normalize } from 'node:path'; import { createServer } from 'vite';
const porta = Number(process.argv[2] ?? 4173), ligado = process.argv[3] !== 'sem-servidor';
const v = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } }), m = (x) => v.ssrLoadModule(x);
const [{ criarApi }, { depositoMemoria }, { criarPesquisador }, { redeFalsa, CHAVE_TESTE }, { criarSimulado }, { lerTetos }] = await Promise.all(['/servidor/api.ts', '/servidor/deposito.ts', '/servidor/pesquisa/pesquisador.ts', '/testes/falsos.ts', '/servidor/ia/simulado.ts', '/servidor/ia/provedor.ts'].map(m));
let falha = false, falhaPasso = ''; const pesquisa = criarPesquisador(redeFalsa(), { pausa: 0 }), dep = depositoMemoria();
const api = criarApi({ segredoDoRelogio: 'segredo-so-de-teste', producao: true, chave: CHAVE_TESTE, tetos: lerTetos({}), ia: { cerebro: criarSimulado({ pausa: 250, falha: (p) => (p === falhaPasso ? 'definitiva' : null) }), erro: '' }, pausa: 200, deposito: ligado ? dep : null, pesquisador: { pesquisar: async (...a) => { await new Promise((ok) => setTimeout(ok, 1500)); if (falha) throw new Error('o mapa não respondeu'); return pesquisa.pesquisar(...a); } } });
const portas = { estado: api.estado, pesquisar: api.pesquisar, chave: api.chave, manager: api.manager, memoria: api.memoria, 'rotina-vyra': api.rotina('vyra-prospect'), 'rotina-studio': api.rotina('vyra-studio-prospect') };
const cab = Object.fromEntries(JSON.parse(await readFile('vercel.json', 'utf8')).headers[0].headers.map((h) => [h.key, h.value])), tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
http(async (q, s) => {
  const u = new URL(q.url, `http://localhost:${porta}`);
  if (u.pathname === '/_teste/falha') { falha = u.search === '?sim'; s.end('ok'); return; }
  if (u.pathname === '/_teste/limpa') { dep.m.clear(); s.end('ok'); return; }
  if (u.pathname === '/_teste/passo') { falhaPasso = u.search.slice(1); s.end('ok'); return; }
  const f = portas[/^\/api\/(.+)$/.exec(u.pathname)?.[1]];
  if (f) { const p = []; for await (const x of q) p.push(x); const r = await f(new Request(u, { method: q.method, headers: q.headers, body: p.length ? Buffer.concat(p) : undefined })); s.writeHead(r.status, { ...cab, ...Object.fromEntries(r.headers) }); for await (const y of r.body) s.write(y); s.end(); return; }
  const c = normalize(u.pathname).replace(/^\/+/, '') || 'index.html'; try { const b = await readFile(join('dist', c)); s.writeHead(200, { ...cab, 'content-type': tipos[extname(c)] ?? 'application/octet-stream' }); s.end(b); } catch { s.writeHead(404); s.end(); }
}).listen(porta, () => console.log(`pronto em http://localhost:${porta}`));
