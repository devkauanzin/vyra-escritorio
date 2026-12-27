import { AGENTES } from './equipe';
import { encaminhar } from './encaminhar';
import type { Evento, Fonte, Pedido, SalaId, Situacao } from './tipos';

export interface Retrato { situacoes: Record<string, Situacao>; pedidos: Pedido[]; demonstracao: boolean }

const CHAVE = 'vyra:pedidos:v1', CHAVE_DEMO = 'vyra:demonstracao:v1';
const le = (c: string) => { try { return localStorage.getItem(c); } catch { return null; } };
const grava = (c: string, v: string) => { try { localStorage.setItem(c, v); return true; } catch { return false; } };

function lePedidos(): Pedido[] {
  try {
    const l: unknown = JSON.parse(le(CHAVE) ?? '[]');
    return Array.isArray(l) ? l.filter((p): p is Pedido => !!p && typeof p.id === 'string' && typeof p.texto === 'string' && typeof p.em === 'number' && typeof p.sala === 'string') : [];
  } catch { return []; }
}
const vazio = (): Record<string, Situacao> => Object.fromEntries(AGENTES.map((a) => [a.id, { estado: 'desconectado', desde: Date.now() }]));

/** Única dona do estado. Recebe eventos de uma Fonte e avisa a interface e o 3D. */
export class Central {
  private retrato: Retrato;
  private ouvintes = new Set<() => void>();
  private escutas = new Set<(e: Evento) => void>();
  private parar?: () => void;

  constructor(private demo: Fonte) {
    this.retrato = { situacoes: vazio(), pedidos: lePedidos(), demonstracao: le(CHAVE_DEMO) !== 'nao' };
  }
  ler = () => this.retrato;
  assinar = (f: () => void) => { this.ouvintes.add(f); return () => { this.ouvintes.delete(f); }; };
  escutar = (f: (e: Evento) => void) => { this.escutas.add(f); return () => { this.escutas.delete(f); }; };
  private muda(p: Partial<Retrato>) { this.retrato = { ...this.retrato, ...p }; this.ouvintes.forEach((f) => f()); }

  receber = (e: Evento) => {
    if (e.tipo === 'estado') {
      if (!(e.agente in this.retrato.situacoes)) return;
      this.muda({ situacoes: { ...this.retrato.situacoes, [e.agente]: { estado: e.estado, atividade: e.atividade, desde: e.em } } });
    }
    this.escutas.forEach((f) => f(e));
  };
  ligar() { this.parar?.(); this.parar = this.retrato.demonstracao ? this.demo.iniciar(this.receber) : undefined; }
  desligar() { this.parar?.(); this.parar = undefined; }
  usarDemonstracao(sim: boolean) {
    grava(CHAVE_DEMO, sim ? 'sim' : 'nao'); this.desligar(); this.muda({ demonstracao: sim, situacoes: vazio() }); this.ligar();
  }

  /** Guarda o pedido neste aparelho. Sem departamento definido, devolve null para a pessoa escolher. */
  pedir(texto: string, sala: SalaId | null = encaminhar(texto)): { pedido: Pedido; salvo: boolean } | null {
    const t = texto.trim(); if (!t || !sala) return null;
    const pedido: Pedido = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, texto: t, sala, em: Date.now() };
    const pedidos = [pedido, ...this.retrato.pedidos]; const salvo = grava(CHAVE, JSON.stringify(pedidos)); this.muda({ pedidos });
    const destino = AGENTES.find((a) => a.sala === sala)!; this.receber({ tipo: 'mensagem', em: pedido.em, de: 'gerente-geral', para: destino.id, texto: t });
    return { pedido, salvo };
  }
  apagarPedido(id: string) { const pedidos = this.retrato.pedidos.filter((p) => p.id !== id); grava(CHAVE, JSON.stringify(pedidos)); this.muda({ pedidos }); }
}
