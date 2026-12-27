import type { Armazem, Resultado } from '../armazenamento/armazem';
import { SISTEMA } from '../dominio/acesso';
import { agente, AGENTES, ehAgente, type AgenteId, type StatusAgente } from '../dominio/agentes';
import { ehAcao } from '../dominio/aprovacoes';
import { COMERCIAIS, ehComercial, indicadores } from '../dominio/comercial';
import type { Operacao } from '../dominio/operacao';
import { PRIORIDADES, type Prioridade } from '../dominio/tarefas';
import type { Carteira, Conexoes, ItemPlano, PedidoIA } from './ia';

const MAX_TAREFAS = 20;
/** A resposta de um modelo é dado não confiável: só passa o que o sistema conhece. */
export function conferirPlano(x: unknown): ItemPlano[] {
  const l = Array.isArray(x) ? x : []; if (!l.length || l.length > MAX_TAREFAS) throw new Error('O plano veio vazio ou grande demais.');
  return l.map((t) => {
    if (!t || typeof t.titulo !== 'string' || typeof t.descricao !== 'string' || !ehAgente(t.agente) || t.agente === 'manager' || !Object.hasOwn(PRIORIDADES, t.prioridade) || !(t.acao === null || ehAcao(t.acao))) throw new Error('O plano tem uma tarefa inválida.');
    return { titulo: t.titulo, descricao: t.descricao, agente: t.agente, prioridade: t.prioridade as Prioridade, acao: t.acao };
  });
}

/** Cada agente comercial vê só o que é dele. O MANAGER vê os dois, sem misturar. */
export const carteiras = (o: Operacao, id: AgenteId): Carteira[] => COMERCIAIS.filter((c) => id === 'manager' || c === id).map((c) => ({ agente: c, indicadores: indicadores(o.leads, c), leads: o.leads.filter((l) => l.agente === c), conversa: o.mensagens.filter((m) => m.agente === c), entregas: o.entregas.filter((e) => e.agente === c) }));

/** Leva tarefas aos agentes conectados e grava o que aconteceu. Não contém inteligência nem respostas prontas. */
export class Orquestrador {
  constructor(private a: Armazem, private conexoes: Conexoes) {}

  async executar(tarefaId: string, sinal = new AbortController().signal): Promise<Resultado> {
    const o = this.a.ler(), t = o.tarefas.find((y) => y.id === tarefaId);
    if (!t?.agente) return { ok: false, erro: 'Escolha um responsável para a tarefa.' };
    const id = t.agente, ia = this.conexoes.get(id); if (!ia) return { ok: false, erro: `${agente(id).nome} ainda não está conectado a uma IA.` };
    if (['WORKING', 'WAITING_APPROVAL'].includes(o.agentes[id].status)) return { ok: false, erro: `${agente(id).nome} já está ocupado.` };
    const inicio = this.a.executar({ tipo: 'moverTarefa', tarefa: t.id, para: 'andamento' }, SISTEMA); if (!inicio.ok) return inicio;
    this.status(id, 'WORKING', t.id);
    try {
      const pedido: PedidoIA = { agente: agente(id), tarefa: t, projeto: o.projetos.find((p) => p.id === t.projeto) ?? null, entregasAnteriores: o.tarefas.filter((y) => y.origem === t.id).flatMap((y) => [...y.entregas, ...o.entregas.filter((e) => e.tarefa === y.id).map((e) => ({ titulo: e.missao, conteudo: e.informacoes }))]), comercial: carteiras(o, id) }, ator = { tipo: 'agente', id } as const;
      if (id === 'manager' && ia.planejar) {
        for (const i of conferirPlano(await ia.planejar(pedido, AGENTES, sinal))) this.certo(this.a.executar({ tipo: 'criarTarefa', ...i, projeto: t.projeto, origem: t.id }, ator));
      } else {
        const r = await ia.executar(pedido, sinal);
        if (r.tipo === 'aprovacao') { const p = this.certo(this.a.executar({ tipo: 'pedirAprovacao', tarefa: t.id, acao: r.acao, titulo: r.titulo, detalhe: r.detalhe, dados: r.dados }, ator)); this.status(id, 'WAITING_APPROVAL', t.id); return { ok: true, id: p }; }
        if (ehComercial(id)) this.certo(this.a.executar({ tipo: 'entregarMissao', tarefa: t.id, formato: 'resultado', informacoes: r.conteudo, observacoes: '', pendencias: '', anexos: [] }, ator));
        else this.certo(this.a.executar({ tipo: 'registrarEntrega', tarefa: t.id, titulo: r.titulo, conteudo: r.conteudo }, ator));
      }
      this.certo(this.a.executar({ tipo: 'moverTarefa', tarefa: t.id, para: 'concluida' }, ator)); this.status(id, 'COMPLETED', t.id); return { ok: true, id: t.id };
    } catch (e) {
      const erro = e instanceof Error ? e.message.slice(0, 300) : 'Falha desconhecida';
      this.a.executar({ tipo: 'moverTarefa', tarefa: t.id, para: 'erro', motivo: erro }, SISTEMA); this.status(id, 'ERROR', t.id, erro); return { ok: false, erro };
    }
  }
  private certo(r: Resultado) { if (!r.ok) throw new Error(r.erro); return r.id; }
  private status(a: AgenteId, status: StatusAgente, tarefa: string, erro?: string) { this.a.executar({ tipo: 'statusAgente', agente: a, status, tarefa, erro }, SISTEMA); }
}
