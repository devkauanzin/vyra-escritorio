import { gzipSync } from 'node:zlib';
import { validar } from '../src/armazenamento/validar';
import { VOCE } from '../src/dominio/acesso';
import { ehComercial, type ComercialId } from '../src/dominio/comercial';
import { ErroOperacao } from '../src/dominio/regras';
import { FalhaDefinitiva } from '../src/servicos/ia';
import { rodarAgente, type Pesquisador } from '../src/servicos/rotina-diaria';
import type { Escolha } from './ia/provedor';
import { Manager, type Tetos } from './manager';
import { MemoriaServidor } from './memoria';
import { APAGA, MuitasTentativas, PorteiroReal, type Sessao } from './porteiro';
import { indicadores, nomeComercial } from '../src/dominio/comercial';
import { situacaoReal } from '../src/dominio/rotina';
import type { Resultado as Entrega } from '../src/dominio/pedidos';
import { CofreServidor, lerPedidos, LIMITE, LimiteDoMes, type Deposito } from './cofre';
import { mesmaOrigem, portador } from './sessao';

export interface Ambiente { segredoDoRelogio?: string; /** O relógio da Vercel só funciona na versão publicada. */ producao?: boolean; deposito: Deposito | null; /** Chave do link pessoal. Sem ela, nada abre. */ chave?: string; ia: Escolha; tetos: Tetos; pausa?: number; pesquisador: Pesquisador; agora?: () => number }
const TAMANHO = 4_000_000;

function responde(corpo: object, status = 200, cabecalhos: Record<string, string> = {}, r?: Request) {
  const h: Record<string, string> = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...cabecalhos }, t = JSON.stringify(corpo);
  if (t.length > 2000 && /\bgzip\b/.test(r?.headers.get('accept-encoding') ?? '')) return new Response(new Uint8Array(gzipSync(t)), { status, headers: { ...h, 'content-encoding': 'gzip', vary: 'accept-encoding' } });
  return new Response(t, { status, headers: h });
}
async function corpo(r: Request): Promise<Record<string, unknown>> { const t = await r.text(); if (t.length > TAMANHO) throw new ErroOperacao('Pedido grande demais.'); let x: unknown; try { x = JSON.parse(t); } catch { x = null; } if (!x || typeof x !== 'object' || Array.isArray(x)) throw new ErroOperacao('Pedido inválido.'); return x as Record<string, unknown>; }

/** As portas do servidor. O ambiente entra por fora, para os testes usarem o mesmo código sem rede. */
export function criarApi(a: Ambiente) {
  const agora = a.agora ?? Date.now, pronta = () => !!a.deposito, cofre = (b?: ComercialId) => new CofreServidor(a.deposito!, agora, b ? [b] : undefined);
  const porteiro = new PorteiroReal(a.deposito, a.chave, agora);
  /** Toda porta passa por aqui. Só a de entrada abre sem sessão. A conferência é feita no servidor, a cada pedido. */
  const protege = (f: (r: Request, s: Sessao | null) => Promise<Response>, semSessao = false) => async (r: Request) => {
    if (!pronta()) return responde({ configurada: false }); if (!mesmaOrigem(r)) return responde({ erro: 'Origem não permitida.' }, 403);
    if (!porteiro.configurado) return responde({ acesso: 'configurar', erro: 'Falta configurar a chave de acesso no servidor. Até lá, ninguém entra.' }, 503);
    try { const s = await porteiro.autorizar(r); if (!s && !semSessao) return responde({ acesso: 'pedir', erro: 'Este aparelho não está autorizado. Abra o seu link pessoal.' }, 401); return await f(r, s); } catch (e) {
      if (e instanceof MuitasTentativas) return responde({ erro: e.message }, 429); if (e instanceof LimiteDoMes) return responde({ erro: e.message }, 429); if (e instanceof ErroOperacao) return responde({ erro: e.message }, 400); console.error('vyra', e); return responde({ erro: 'O servidor não conseguiu atender agora. Tente de novo em instantes.' }, 500); }
  };

  const memoria = () => new MemoriaServidor(a.deposito!, agora), projeto = async (id: string) => (await cofre().ler()).projetos.find((p) => p.id === id) ?? null;
  /** Só números do que já foi registrado, de uma operação por vez. Nome e contato de lead não entram no trabalho dos outros agentes. */
  async function consultar(id: ComercialId): Promise<Entrega> {
    const o = await cofre(id).ler(), i = indicadores(o.leads, id), e = o.execucoes.filter((y) => y.agente === id).sort((x, y) => y.inicio - x.inicio)[0];
    return { titulo: `Prospecção de ${nomeComercial(id)}`, conteudo: `Leads registrados: ${i.leads}\nQualificados: ${i.qualificados}\nAbordagens enviadas por você: ${i.enviadas}\nRespostas: ${i.respostas}\nOportunidades abertas: ${i.abertas}\nÚltima pesquisa: ${e ? `${e.dia}, ${{ rodando: 'em andamento', concluida: 'concluída', falha: 'falhou', interrompida: 'interrompida' }[situacaoReal(e, agora())]}` : 'nenhuma'}`, fontes: [], arquivos: [] };
  }
  const manager = () => { if (!a.ia.cerebro) throw new ErroOperacao(a.ia.erro); return new Manager({ deposito: a.deposito!, cerebro: a.ia.cerebro, tetos: a.tetos, agora, pausa: a.pausa, projeto, consultar, tarefas: async () => (await cofre().ler()).tarefas,
    distribuir: async (d) => { const r = await cofre().executar({ tipo: 'distribuirPlano', ...d }, { tipo: 'agente', id: 'manager' }, LIMITE.pessoa).catch((e) => { throw e instanceof LimiteDoMes ? new FalhaDefinitiva(e.message) : e; }); if (!r.ok) throw new FalhaDefinitiva(r.erro); return r.id; },
    memoria: () => memoria().itens(), propor: async (l, p) => { await memoria().propor(l, p, p.projeto ? (await projeto(p.projeto))?.nome : ''); } }); };
  /** Manda uma linha a cada avanço. Se a tela fechar, a execução segue até o fim do tempo desta chamada, e o resto continua na próxima. */
  function acompanhar(id: unknown) {
    const e = new TextEncoder(); let aberta = true;
    return new Response(new ReadableStream({ async start(c) { const manda = (x: object) => { if (aberta) try { c.enqueue(e.encode(`${JSON.stringify(x)}\n`)); } catch { aberta = false; } }; try { manda({ pedido: await manager().executar(id, (p) => manda({ pedido: p })) }); } catch (x) { if (!(x instanceof ErroOperacao || x instanceof LimiteDoMes)) console.error('vyra manager', x); manda({ erro: x instanceof ErroOperacao || x instanceof LimiteDoMes ? x.message : 'O servidor não conseguiu continuar. O que ficou pronto está guardado.' }); } if (aberta) c.close(); }, cancel() { aberta = false; } }), { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' } });
  }

  async function rodar(id: ComercialId, manual: boolean) { const resultado = await rodarAgente(cofre(id), id, a.pesquisador, { manual }); console.log(`vyra rotina ${id}: ${resultado}`); return resultado; }
  return {
    estado: protege(async (r) => {
      const x = await corpo(r), c = cofre(), saida = (y: { operacao: unknown; revisao: string; recusados?: unknown[] }) => responde({ configurada: true, relogio: !!a.producao && (a.segredoDoRelogio ?? '').length >= 16, ...(y.revisao === x.revisao && !y.recusados?.length ? { revisao: y.revisao } : y) }, 200, {}, r);
      if (x.acao === 'ler') return saida(await c.abrirTudo());
      if (x.acao === 'enviar') return saida(await c.atender(lerPedidos(x.pedidos), VOCE));
      if (x.acao === 'trazer') { const o = validar(x.operacao); if (!o) throw new ErroOperacao('Os dados enviados não são válidos. Nada foi alterado.'); const { operacao, revisao } = await c.trazer(o); return saida({ operacao, revisao }); }
      throw new ErroOperacao('Pedido inválido.');
    }),
    pesquisar: protege(async (r) => { const { agente } = await corpo(r); if (!ehComercial(agente)) throw new ErroOperacao('Este agente não pesquisa.'); return responde({ configurada: true, resultado: await rodar(agente, true) }); }),
    /** Troca o link pessoal por uma sessão, lista os aparelhos e tira o acesso deles. */
    chave: protege(async (r, s) => {
      const x = await corpo(r);
      if (x.acao === 'entrar') { const { sessao, cookie } = await porteiro.entrar(r, x.chave, x.nome); return responde({ configurada: true, atual: sessao.id }, 200, { 'set-cookie': cookie }); }
      if (!s) return responde({ acesso: 'pedir', erro: 'Este aparelho não está autorizado. Abra o seu link pessoal.' }, 401);
      if (x.acao === 'remover') { if (typeof x.id !== 'string') throw new ErroOperacao('Pedido inválido.'); await porteiro.revogar((y) => y.id === x.id); }
      else if (x.acao === 'remover-outros') await porteiro.revogar((y) => y.id !== s.id); else if (x.acao !== 'listar') throw new ErroOperacao('Pedido inválido.');
      const aparelhos = await porteiro.listar(), fica = aparelhos.some((y) => y.id === s.id); return responde({ configurada: true, atual: s.id, aparelhos: fica ? aparelhos : [], saiu: !fica }, 200, fica ? {} : { 'set-cookie': APAGA });
    }, true),
    manager: protege(async (r) => {
      const x = await corpo(r), m = manager(), um = async (p: Promise<unknown>) => responde({ configurada: true, pedido: await p }, 200, {}, r);
      switch (x.acao) {
        case 'listar': return responde({ configurada: true, simulado: a.ia.cerebro!.simulado, provedor: a.ia.cerebro!.id, tetos: a.tetos, ...(await m.listar(x.mes)) }, 200, {}, r);
        case 'criar': return um(m.criar(x)); case 'ver': return um(m.ver(x.pedido)); case 'responder': return um(m.responder(x.pedido, x.texto)); case 'autorizar': return um(m.autorizar(x.pedido, x.passo, x.sim));
        case 'editar': return um(m.editar(x.pedido, x.versao, x.passos)); case 'replanejar': return um(m.replanejar(x.pedido, x.versao, x.texto)); case 'aprovar': return um(m.aprovar(x.pedido, x.versao)); case 'iniciar': return um(m.iniciar(x.pedido));
        case 'retomar': return um(m.retomar(x.pedido)); case 'corrigir': return um(m.corrigir(x.pedido, x.passo, x.texto)); case 'cancelar': return um(m.cancelar(x.pedido)); case 'executar': return acompanhar(x.pedido);
      }
      throw new ErroOperacao('Pedido inválido.');
    }),
    memoria: protege(async (r) => {
      const x = await corpo(r), m = memoria(), um = async (p: Promise<unknown>) => responde({ configurada: true, item: await p }, 200, {}, r);
      switch (x.acao) {
        case 'listar': return responde({ configurada: true, itens: await m.itens() }, 200, {}, r); case 'criar': return um(m.criar(x.dados)); case 'editar': return um(m.editar(x.id, x.dados)); case 'situar': return um(m.situar(x.id, x.para));
        case 'apagar': await m.apagar(x.id); return responde({ configurada: true }); case 'guardar': return um(m.guardarArquivo(x.dados, x.nome, x.base64)); case 'baixar': return responde({ configurada: true, arquivo: await m.baixar(x.id) });
      }
      throw new ErroOperacao('Pedido inválido.');
    }),
    /** Chamado pelo relógio da Vercel. A resposta não traz nenhum dado de lead. */
    rotina: (id: ComercialId) => async (r: Request) => {
      if (!portador(r, a.segredoDoRelogio)) return responde({ erro: 'Não autorizado.' }, 401); if (!pronta()) return responde({ erro: 'Servidor sem configuração.' }, 503);
      try { return responde({ agente: id, resultado: await rodar(id, false) }); } catch (e) { console.error('vyra rotina', id, e); return responde({ agente: id, erro: 'A rotina não conseguiu gravar.' }, 500); }
    },
  };
}
