import { useSyncExternalStore } from 'react';
import { validar } from '../armazenamento/validar';
import type { ComercialId } from '../dominio/comercial';
import { armazem } from './dados';

/**
 * Conversa com o servidor da VYRA. Sem servidor configurado, o aplicativo segue guardando só neste aparelho.
 * "local": sem servidor. "aberta": sincronizando. "fechada": o servidor não reconhece este aparelho, e nada é mostrado.
 */
export interface Conta { estado: 'verificando' | 'local' | 'aberta' | 'fechada'; /** Falta configurar a chave no servidor. */ semChave: boolean; /** O relógio das 7h está ligado. */ relogio: boolean; ocupada: boolean; ultima: number | null; erro: string; pesquisando: ComercialId | null }
let conta: Conta = { estado: 'verificando', semChave: false, relogio: false, ocupada: false, ultima: null, erro: '', pesquisando: null }, tentou = 0, envio: ReturnType<typeof setTimeout> | undefined, fila: Promise<unknown> = Promise.resolve();
const ouvintes = new Set<() => void>(), muda = (x: Partial<Conta>) => { conta = { ...conta, ...x }; ouvintes.forEach((f) => f()); };
export const useConta = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; }, () => conta);

const FORA = 'Sem contato com o servidor. O que você fizer fica guardado aqui e vai quando a conexão voltar.', LOTE = 60, RELEITURA = 120_000;
interface Volta { configurada?: boolean; relogio?: boolean; revisao?: string; operacao?: unknown; recusados?: { erro: string }[]; erro?: string; ok?: boolean; resultado?: string; acesso?: 'pedir' | 'configurar' }
/** O servidor recusou este aparelho. */
export class Fechada extends Error {}
const fecha = (x: Volta): never => { armazem.trancar(); muda({ estado: 'fechada', semChave: x.acesso === 'configurar', erro: '' }); throw new Fechada(x.erro); };
export async function chama<X extends object = Volta>(porta: string, corpo: object, keepalive = false): Promise<X & Volta> {
  let r: Response; try { r = await fetch(`/api/${porta}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo), keepalive }); } catch { throw new Error(FORA); }
  let x: (X & Volta) | null = null; try { x = await r.json(); } catch { /* não é a nossa API */ } if (!x) { if (r.status === 404) return { configurada: false } as X & Volta; throw new Error(FORA); } if (x.acesso) fecha(x); if (x.erro && !r.ok) throw new Error(x.erro); return x;
}
/** Uma chamada de cada vez, para uma resposta velha não chegar depois da nova. */
const emOrdem = <X,>(f: () => Promise<X>): Promise<X> => { const p = fila.then(f, f); fila = p.catch(() => {}); return p; };

function aceita(x: Volta, enviados: string[] = []): boolean {
  if (x.configurada === false) { if (armazem.trancado()) { muda({ estado: 'fechada' }); return false; } muda({ estado: armazem.naNuvem() ? 'aberta' : 'local', erro: armazem.naNuvem() ? FORA : '' }); return false; }
  armazem.receber(x.revisao!, x.operacao, enviados); const n = x.recusados?.length ?? 0;
  muda({ estado: 'aberta', relogio: !!x.relogio, ultima: Date.now(), erro: n ? `${n === 1 ? 'Uma mudança não foi aceita' : `${n} mudanças não foram aceitas`}: ${x.recusados![0].erro}` : '' }); return true;
}
/** Lê o servidor e envia o que está esperando. Na primeira vez, leva junto o que já existia neste aparelho. */
async function atualiza() {
  tentou = Date.now(); muda({ ocupada: true });
  try {
    if (!armazem.naNuvem()) { const meus = armazem.ler(); aceita(await chama('estado', meus.registros.length ? { acao: 'trazer', operacao: meus } : { acao: 'ler' })); return; } // num pedido só: ou soma tudo, ou tenta de novo na próxima vez
    do { const l = armazem.pendentes().slice(0, LOTE); if (!aceita(await chama('estado', l.length ? { acao: 'enviar', pedidos: l, revisao: armazem.revisao() } : { acao: 'ler', revisao: armazem.revisao() }), l.map((p) => p.chave))) return; } while (armazem.pendentes().length);
  } catch (e) { if (e instanceof Fechada) return; if (armazem.trancado()) { muda({ estado: 'fechada', erro: (e as Error).message }); return; } muda({ estado: armazem.naNuvem() ? 'aberta' : conta.estado === 'verificando' ? 'local' : conta.estado, erro: armazem.naNuvem() ? (e as Error).message : '' }); } finally { muda({ ocupada: false }); }
}
export const sincronizar = () => emOrdem(atualiza);
/** Restaurar com a conta aberta soma: o que já está no servidor não é apagado. */
export const somarCopia = (texto: string): Promise<string> => emOrdem(async () => { let o = null; try { o = validar(JSON.parse(texto)); } catch { /* tratado abaixo */ } if (!o) return 'Este arquivo não é uma cópia válida da VYRA. Nada foi alterado.'; try { aceita(await chama('estado', { acao: 'trazer', operacao: o })); return ''; } catch (e) { return (e as Error).message; } });
/** Pede uma pesquisa agora. Ela roda no servidor e continua mesmo se esta tela fechar. */
export async function pesquisar(agente: ComercialId): Promise<string> {
  muda({ pesquisando: agente, erro: '' }); let r = ''; const olha = setTimeout(sincronizar, 5000);
  try { const x = await chama('pesquisar', { agente }); r = x.resultado === 'concluida' ? 'Pesquisa concluída.' : `A pesquisa não foi concluída. ${x.resultado ?? ''}`; } catch (e) { r = (e as Error).message === FORA ? 'A conexão caiu. A pesquisa pode ter continuado no servidor: atualize em alguns minutos.' : (e as Error).message; }
  clearTimeout(olha); await sincronizar(); muda({ pesquisando: null }); return r;
}
const aparelho = () => { const u = navigator.userAgent; return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'iPad' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : 'Navegador'; };
/** Aceita o link inteiro ou só a chave. Devolve o motivo quando não dá certo. */
export const entrar = (t: string): Promise<string> => emOrdem(async () => {
  const chave = (/#chave=(.+)$/.exec(t.trim())?.[1] ?? t).trim(); if (!chave) return 'Cole o seu link pessoal.';
  try { const x = await chama('chave', { acao: 'entrar', chave: decodeURIComponent(chave), nome: `${aparelho()}${matchMedia('(display-mode: standalone)').matches ? ', aplicativo' : ''}` }); if (x.configurada === false) return 'O servidor não está configurado.'; } catch (e) { return e instanceof Fechada ? '' : (e as Error).message; }
  muda({ estado: 'verificando' }); await atualiza(); return '';
});
/** O link pessoal traz a chave depois do "#", que não chega aos registros do servidor. Ela sai do endereço antes de tudo. */
async function peloLink() { if (!/^#chave=/.test(location.hash)) return false; const h = location.hash; history.replaceState(null, '', location.pathname + location.search); dispatchEvent(new HashChangeEvent('hashchange')); const erro = await entrar(h); if (erro) { await sincronizar(); muda({ erro }); } return true; }
export interface Aparelho { id: string; nome: string; criadaEm: number; expira: number }
export async function aparelhos(corpo: object = { acao: 'listar' }): Promise<{ atual: string; aparelhos: Aparelho[] }> { const x = await chama<{ atual: string; aparelhos: Aparelho[]; saiu?: boolean }>('chave', corpo); if (x.saiu) fecha({ erro: '' }); return x; }

export function ligarNuvem() {
  addEventListener('hashchange', () => void peloLink());
  // junta mudanças seguidas numa gravação só: o plano gratuito tem limite de gravações por mês
  armazem.escutar(() => { if (armazem.naNuvem()) { clearTimeout(envio); envio = setTimeout(sincronizar, 4000); } });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { if (armazem.pendentes().length) { clearTimeout(envio); void sincronizar(); } } else if (conta.estado !== 'local' && Date.now() - tentou > RELEITURA) void sincronizar(); });
  addEventListener('online', () => { if (conta.estado !== 'local') void sincronizar(); }); void peloLink().then((x) => { if (!x) void sincronizar(); });
}
