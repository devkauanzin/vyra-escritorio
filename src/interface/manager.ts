import { useSyncExternalStore } from 'react';
import type { DadosLembranca, Lembranca } from '../dominio/memoria';
import { anda, resumir, type Pedido, type ResumoPedido } from '../dominio/pedidos';
import { novoId } from '../armazenamento/armazem';
import { chama, Fechada, sincronizar } from './nuvem';

/** O que a Central sabe. Tudo vem do servidor: nada aqui é estimado pela tela. */
export interface Central { carregada: boolean; simulado: boolean; provedor: string; mes: string; anterior: string; gastoMes: number; tetos: { pedido: number; dia: number; mes: number } | null; lista: ResumoPedido[]; pedidos: Record<string, Pedido>; memoria: Lembranca[] | null; erro: string }
let c: Central = { carregada: false, simulado: true, provedor: '', mes: '', anterior: '', gastoMes: 0, tetos: null, lista: [], pedidos: {}, memoria: null, erro: '' };
const ouvintes = new Set<() => void>(), muda = (x: Partial<Central>) => { c = { ...c, ...x }; ouvintes.forEach((f) => f()); };
export const useCentral = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; }, () => c);
/** Sem acesso, nada do que já foi baixado fica na memória da página. */
export const esquecer = () => muda({ carregada: false, lista: [], pedidos: {}, memoria: null, erro: '' });
/** As tarefas nascem no servidor: quando um plano termina de ser distribuído, busca o escritório de novo. */
const aceita = (p: Pedido) => { if (p.distribuido && c.pedidos[p.id]?.distribuido === false) void sincronizar(); const r = resumir(p), tem = c.lista.some((x) => x.id === p.id); muda({ pedidos: { ...c.pedidos, [p.id]: p }, lista: tem ? c.lista.map((x) => (x.id === p.id ? r : x)) : [r, ...c.lista] }); return p; };
/** Devolve o motivo quando não dá certo. Perder o acesso já troca a tela sozinho. */
const tenta = async (f: () => Promise<unknown>): Promise<string> => { try { await f(); muda({ erro: '' }); return ''; } catch (e) { const m = e instanceof Fechada ? '' : (e as Error).message; return m; } };

export const carregar = (mes?: string) => tenta(async () => { const x = await chama<Omit<Central, 'lista' | 'pedidos' | 'memoria'> & { pedidos: ResumoPedido[] }>('manager', { acao: 'listar', mes }); if (x.configurada === false) throw new Error('O servidor não está configurado.'); muda({ carregada: true, simulado: x.simulado, provedor: x.provedor, tetos: x.tetos, gastoMes: x.gastoMes, mes: x.mes, anterior: x.anterior, lista: mes ? [...c.lista, ...x.pedidos.filter((p) => !c.lista.some((y) => y.id === p.id))] : x.pedidos }); }).then((erro) => { if (erro) muda({ erro, carregada: true }); return erro; });
const pede = async (corpo: object) => { const x = await chama<{ pedido: Pedido }>('manager', corpo); if (!x.pedido) throw new Error('O servidor não está configurado.'); return aceita(x.pedido); };
/** A chave é a mesma se a pessoa tentar de novo depois de uma queda: o servidor não cria dois. */
let chaveNova = novoId();
export async function criar(texto: string, cliente: string, projeto: string, tarefa?: string): Promise<{ id: string } | { erro: string }> { let id = ''; const erro = await tenta(async () => { if (tarefa) await sincronizar(); /* a solicitação pode ainda não ter saído deste aparelho */ id = (await pede({ acao: 'criar', chave: chaveNova, texto, cliente, projeto, tarefa })).id; chaveNova = novoId(); }); return erro ? { erro } : { id }; }
export const agir = (pedido: string, acao: 'responder' | 'autorizar' | 'retomar' | 'corrigir' | 'cancelar' | 'editar' | 'replanejar' | 'aprovar' | 'iniciar', x: object = {}) => tenta(async () => { const p = await pede({ acao, pedido, ...x }); if (anda(p)) void seguir(pedido); });
export const abrir = (id: string) => tenta(async () => { if (anda(await pede({ acao: 'ver', pedido: id }))) void seguir(id); });

const seguindo = new Set<string>();
const linhas = async (pedido: string) => {
  const r = await fetch('/api/manager', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ acao: 'executar', pedido }) }); if (!r.ok || !r.body) throw new Error('O servidor não respondeu.');
  const l = r.body.pipeThrough(new TextDecoderStream()).getReader(); let resto = '', erro = ''; for (;;) { const { done, value } = await l.read(); if (value) { const t = (resto + value).split('\n'); resto = t.pop()!; for (const y of t) if (y) { const x = JSON.parse(y); if (x.pedido) aceita(x.pedido); if (x.erro) erro = x.erro; } } if (done) break; } if (erro) throw new Error(erro);
};
/** Acompanha até o pedido parar. Se outra tela já está executando, só olha de tempos em tempos. */
export async function seguir(id: string) {
  if (seguindo.has(id)) return; seguindo.add(id); let quedas = 0;
  try { while (c.pedidos[id] && anda(c.pedidos[id])) { try { await linhas(id); quedas = 0; if (c.pedidos[id].trava && anda(c.pedidos[id])) await new Promise((ok) => setTimeout(ok, 8000)); } catch (e) { if (e instanceof Fechada) return; if (++quedas >= 3) { muda({ erro: 'O acompanhamento parou. O que ficou pronto está guardado. Abra o pedido de novo para continuar.' }); return; } await new Promise((ok) => setTimeout(ok, 3000 * quedas)); await pede({ acao: 'ver', pedido: id }).catch(() => {}); } } }
  finally { seguindo.delete(id); }
}

const memoria = async (corpo: object) => { const x = await chama<{ item?: Lembranca }>('memoria', corpo); if (x.item && c.memoria) { const i = x.item; muda({ memoria: c.memoria.some((y) => y.id === i.id) ? c.memoria.map((y) => (y.id === i.id ? i : y)) : [...c.memoria, i] }); } return x; };
export const lerMemoria = () => tenta(async () => { muda({ memoria: (await chama<{ itens: Lembranca[] }>('memoria', { acao: 'listar' })).itens ?? [] }); });
export async function lembrar(dados: DadosLembranca, arquivo?: { nome: string; base64: string }, id?: string): Promise<{ id: string } | { erro: string }> { let novo = ''; const erro = await tenta(async () => { novo = (await memoria(id ? { acao: 'editar', id, dados } : arquivo ? { acao: 'guardar', dados, ...arquivo } : { acao: 'criar', dados })).item!.id; }); return erro ? { erro } : { id: novo }; }
export const situar = (id: string, para: 'valendo' | 'arquivada') => tenta(() => memoria({ acao: 'situar', id, para }));
export const apagar = (id: string) => tenta(async () => { await memoria({ acao: 'apagar', id }); muda({ memoria: c.memoria?.filter((y) => y.id !== id) ?? null }); });
export const baixarArquivo = (id: string) => tenta(async () => { const a = (await chama<{ arquivo: { nome: string; tipo: string; base64: string } }>('memoria', { acao: 'baixar', id })).arquivo; salvarNoAparelho(a.nome, a.tipo, Uint8Array.from(atob(a.base64), (y) => y.charCodeAt(0))); });

/** Baixa em vez de abrir: um HTML guardado nunca roda dentro do escritório. */
export function salvarNoAparelho(nome: string, tipo: string, conteudo: BlobPart) { const u = URL.createObjectURL(new Blob([conteudo], { type: tipo })), a = document.createElement('a'); a.href = u; a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10_000); }
export const emBase64 = (b: Blob) => new Promise<string>((ok, nao) => { const l = new FileReader(); l.onload = () => ok(String(l.result).split(',')[1] ?? ''); l.onerror = () => nao(new Error('Não foi possível ler o arquivo.')); l.readAsDataURL(b); });
export const tamanho = (n: number) => (n < 1024 ? `${n} bytes` : n < 1_048_576 ? `${Math.round(n / 1024)} KB` : `${(n / 1_048_576).toFixed(1).replace('.', ',')} MB`);
