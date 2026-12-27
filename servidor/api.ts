import { gzipSync } from 'node:zlib';
import { validar } from '../src/armazenamento/validar';
import { VOCE } from '../src/dominio/acesso';
import { ehComercial, type ComercialId } from '../src/dominio/comercial';
import { ErroOperacao } from '../src/dominio/regras';
import { rodarAgente, type Pesquisador } from '../src/servicos/rotina-diaria';
import { CofreServidor, lerPedidos, LimiteDoMes, type Deposito } from './cofre';
import { mesmaOrigem, portador } from './sessao';

export interface Ambiente { segredoDoRelogio?: string; /** O relógio da Vercel só funciona na versão publicada. */ producao?: boolean; deposito: Deposito | null; pesquisador: Pesquisador; agora?: () => number }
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
  const protege = (f: (r: Request) => Promise<Response>) => async (r: Request) => {
    if (!pronta()) return responde({ configurada: false }); if (!mesmaOrigem(r)) return responde({ erro: 'Origem não permitida.' }, 403);
    try { return await f(r); } catch (e) { if (e instanceof LimiteDoMes) return responde({ erro: e.message }, 429); if (e instanceof ErroOperacao) return responde({ erro: e.message }, 400); console.error('vyra', e); return responde({ erro: 'O servidor não conseguiu atender agora. Tente de novo em instantes.' }, 500); }
  };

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
    /** Chamado pelo relógio da Vercel. A resposta não traz nenhum dado de lead. */
    rotina: (id: ComercialId) => async (r: Request) => {
      if (!portador(r, a.segredoDoRelogio)) return responde({ erro: 'Não autorizado.' }, 401); if (!pronta()) return responde({ erro: 'Servidor sem configuração.' }, 503);
      try { return responde({ agente: id, resultado: await rodar(id, false) }); } catch (e) { console.error('vyra rotina', id, e); return responde({ agente: id, erro: 'A rotina não conseguiu gravar.' }, 500); }
    },
  };
}
