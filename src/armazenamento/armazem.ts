import { VOCE, type Ator } from '../dominio/acesso';
import { aplicar, ErroOperacao, operacaoVazia, type Comando, type Operacao } from '../dominio/operacao';
import { validar } from './validar';

export const CHAVE = 'vyra:operacao:v2'; export const CHAVE_V1 = 'vyra:operacao:v1'; const PEDIDOS_ANTIGOS = 'vyra:pedidos:v1';
export type Resultado = { ok: true; id: string } | { ok: false; erro: string };
export type Aviso = 'nao-guarda' | 'dados-invalidos' | null;
type Disco = Pick<Storage, 'getItem' | 'setItem'>;
export const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/**
 * Guarda a operação neste aparelho e avisa a tela. É a peça a trocar quando houver servidor:
 * a tela só usa ler, assinar, escutar e executar.
 */
export class Armazem {
  private op: Operacao; private bruto: string | null = null; private ouvintes = new Set<() => void>(); private escutas = new Set<(c: Comando) => void>();
  aviso: Aviso = null;

  constructor(private disco: Disco | null, private agora = Date.now) {
    this.op = operacaoVazia(agora()); const t = this.leDisco();
    if (t !== null) this.abrir(t); else if (!this.trazerVersao1()) this.trazerPedidosAntigos();
  }
  ler = () => this.op;
  assinar = (f: () => void) => { this.ouvintes.add(f); return () => { this.ouvintes.delete(f); }; };
  escutar = (f: (c: Comando) => void) => { this.escutas.add(f); return () => { this.escutas.delete(f); }; };

  executar(c: Comando, ator: Ator = VOCE): Resultado {
    this.sincronizar();
    try {
      const { operacao, id } = aplicar(this.op, c, ator, { agora: this.agora(), novoId });
      if (operacao !== this.op) { this.op = operacao; this.grava(); this.avisa(); this.escutas.forEach((f) => f(c)); }
      return { ok: true, id };
    } catch (e) { if (e instanceof ErroOperacao) return { ok: false, erro: e.message }; throw e; }
  }
  /** Outra aba pode ter mudado os dados: usa sempre a versão mais nova. */
  sincronizar = () => { const t = this.leDisco(); if (t !== null && t !== this.bruto && this.aviso !== 'nao-guarda') { this.abrir(t); this.avisa(); } };

  copia = () => JSON.stringify(this.op, null, 1);
  /** Substitui tudo pelo conteúdo de uma cópia. Se ela não for válida, nada muda. */
  restaurar(texto: string): Resultado {
    let x: Operacao | null = null; try { x = validar(JSON.parse(texto)); } catch { /* tratado abaixo */ }
    if (!x) return { ok: false, erro: 'Este arquivo não é uma cópia válida da VYRA. Nada foi alterado.' };
    x.registros = [...x.registros, { n: Math.max(0, ...x.registros.map((r) => r.n)) + 1, em: this.agora(), ator: VOCE, tipo: 'copia.restaurada', texto: 'Cópia de segurança restaurada' }];
    this.op = x; this.grava(); this.avisa(); return { ok: true, id: '' };
  }

  private avisa() { this.ouvintes.forEach((f) => f()); }
  private leDisco() { try { return this.disco?.getItem(CHAVE) ?? null; } catch { return null; } }
  private grava() { const t = JSON.stringify(this.op); try { if (!this.disco) throw 0; this.disco.setItem(CHAVE, t); this.bruto = t; this.aviso = this.aviso === 'dados-invalidos' ? this.aviso : null; } catch { this.aviso = 'nao-guarda'; } }
  private abrir(t: string) {
    let x: Operacao | null = null; try { x = validar(JSON.parse(t)); } catch { /* tratado abaixo */ }
    this.bruto = t; if (x) { this.op = x; return; }
    // não descarta o que não entendeu: separa uma cópia antes de recomeçar
    try { this.disco?.setItem(`${CHAVE}:ilegivel:${this.agora()}`, t); } catch { /* sem espaço */ } this.aviso = 'dados-invalidos';
  }
  /** Converte os dados da Fase 1. A chave antiga fica intacta, para uma volta de versão não perder nada. */
  private trazerVersao1() {
    let t: string | null = null; try { t = this.disco?.getItem(CHAVE_V1) ?? null; } catch { /* sem acesso */ } if (t === null) return false;
    this.abrir(t); if (!this.aviso) this.grava(); return true;
  }
  /** Pedidos feitos na versão anterior viram solicitações para o MANAGER. A chave antiga não é apagada. */
  private trazerPedidosAntigos() {
    let l: unknown; try { l = JSON.parse(this.disco?.getItem(PEDIDOS_ANTIGOS) ?? '[]'); } catch { return; } if (!Array.isArray(l)) return;
    for (const p of l.reverse()) if (p && typeof p.texto === 'string' && p.texto.trim()) this.executar(solicitacao(p.texto));
  }
}
/** Uma solicitação é uma tarefa entregue ao MANAGER. A primeira linha vira o título. */
export function solicitacao(texto: string): Comando {
  const t = texto.trim(), l = t.split('\n')[0], titulo = l.length > 90 ? `${l.slice(0, 89).trimEnd()}…` : l;
  return { tipo: 'criarTarefa', titulo, descricao: titulo === t ? '' : t, agente: 'manager', projeto: null, prioridade: 'media', acao: null };
}
