import type { AgenteId } from './agentes';
import type { AcaoSensivel } from './aprovacoes';
import type { Ator } from './acesso';

export type StatusTarefa = 'pendente' | 'andamento' | 'aprovacao' | 'concluida' | 'erro' | 'cancelada';
export type Prioridade = 'baixa' | 'media' | 'alta' | 'urgente';
export interface Entrega { id: string; titulo: string; conteudo: string; em: number; autor: Ator }
export interface Tarefa {
  id: string; titulo: string; descricao: string; agente: AgenteId | null; projeto: string | null; prioridade: Prioridade; status: StatusTarefa;
  /** Ação externa ou irreversível que esta tarefa executa. Exige aprovação humana. */
  acao: AcaoSensivel | null;
  /** Solicitação de onde esta tarefa saiu. */
  origem: string | null; /** Plano do MANAGER que criou ou dividiu esta tarefa. */ pedido?: string; /** Tarefas que precisam terminar antes. */ depende?: string[]; entregas: Entrega[]; criadaEm: number; mudouEm: number;
}

export const STATUS_TAREFA: Record<StatusTarefa, string> = { pendente: 'Pendente', andamento: 'Em andamento', aprovacao: 'Aguarda aprovação', concluida: 'Concluída', erro: 'Com erro', cancelada: 'Cancelada' };
export const PRIORIDADES: Record<Prioridade, string> = { urgente: 'Urgente', alta: 'Alta', media: 'Média', baixa: 'Baixa' };
const ORDEM: Prioridade[] = ['urgente', 'alta', 'media', 'baixa'];

/** De "aprovacao" só se sai pela decisão de uma pessoa, ou cancelando. */
export const PROXIMOS: Record<StatusTarefa, StatusTarefa[]> = {
  pendente: ['andamento', 'cancelada'], andamento: ['concluida', 'pendente', 'erro', 'cancelada'], aprovacao: ['cancelada'],
  erro: ['pendente', 'cancelada'], concluida: ['pendente'], cancelada: ['pendente'],
};
/** O que ainda falta terminar antes desta tarefa. Uma dependência cancelada não segura ninguém. */
export const esperaPor = (t: Tarefa, todas: Tarefa[]) => (t.depende ?? []).flatMap((d) => todas.filter((x) => x.id === d && !encerrada(x)));
export const encerrada = (t: Tarefa) => t.status === 'concluida' || t.status === 'cancelada';
export const porPrioridade = (a: Tarefa, b: Tarefa) => ORDEM.indexOf(a.prioridade) - ORDEM.indexOf(b.prioridade) || b.criadaEm - a.criadaEm;
