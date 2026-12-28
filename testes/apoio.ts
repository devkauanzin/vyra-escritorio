import { criarApi, type Ambiente } from '../servidor/api';
import { depositoMemoria } from '../servidor/deposito';
import { escolherCerebro, lerTetos } from '../servidor/ia/provedor';
import { criarSimulado } from '../servidor/ia/simulado';
import { criarPesquisador } from '../servidor/pesquisa/pesquisador';
import type { Cerebro } from '../src/servicos/ia';
import { CHAVE_TESTE, entrar, OITO, redeFalsa } from './falsos';

/** Servidor inteiro em memória, com relógio na mão. Todos os dados são inventados. */
export function bancada(x: Partial<Ambiente> = {}) {
  const t = { agora: OITO }, dep = depositoMemoria(), cria = (y: Partial<Ambiente> = {}) => criarApi({ segredoDoRelogio: 'segredo-so-de-teste', producao: true, deposito: dep, pesquisador: criarPesquisador(redeFalsa(), { agora: () => t.agora, pausa: 0 }), agora: () => t.agora, chave: CHAVE_TESTE, ia: { cerebro: criarSimulado(), erro: '' }, tetos: lerTetos({}), pausa: 1, ...x, ...y });
  let api = cria(), cookie = '';
  type Porta = 'estado' | 'pesquisar' | 'chave' | 'manager' | 'memoria';
  const pede = (corpo: unknown, h: Record<string, string> = {}) => new Request('https://vyra.teste/api/x', { method: 'POST', body: JSON.stringify(corpo), headers: { origin: 'https://vyra.teste', 'x-forwarded-for': '10.1.1.1', cookie, ...h } });
  const cru = (p: Porta, corpo: unknown, h?: Record<string, string>) => api[p](pede(corpo, h)), chama = async (p: Porta, corpo: unknown, h?: Record<string, string>) => { const r = await cru(p, corpo, h); return { status: r.status, ...(await r.json()) }; };
  /** Lê todas as linhas da execução. */
  const executar = async (pedido: string) => (await (await cru('manager', { acao: 'executar', pedido })).text()).trim().split('\n').map((l) => JSON.parse(l));
  let n = 0; const criar = async (texto: string, y: object = {}) => (await chama('manager', { acao: 'criar', chave: `chaveteste${++n}`, texto, ...y })).pedido;
  /** Leva o pedido até a execução: plano, aprovação, tarefas criadas e o "sim" para executar. Se parar antes, devolve onde parou. */
  const segue = async (pedido: string) => {
    let p = (await executar(pedido)).at(-1).pedido; if (p.situacao !== 'plano') return p;
    await chama('manager', { acao: 'aprovar', pedido, versao: p.versao }); p = (await executar(pedido)).at(-1).pedido; if (p.situacao !== 'distribuido') throw new Error(`As tarefas não foram criadas: ${p.situacao} ${p.erro}`);
    return (await chama('manager', { acao: 'iniciar', pedido })).pedido;
  };
  return { t, dep, get api() { return api; }, troca: (y: Partial<Ambiente>) => { api = cria(y); }, async entra(nome?: string) { cookie = await entrar(api.chave, '10.1.1.1', nome); return cookie; }, usa: (c: string) => { cookie = c; }, cru, chama, executar, criar, segue, arquivo: (nome: string) => dep.m.get(nome)?.texto ?? '' };
}
export const comIA = (c: Cerebro): Partial<Ambiente> => ({ ia: { cerebro: c, erro: '' } }); export { escolherCerebro };
