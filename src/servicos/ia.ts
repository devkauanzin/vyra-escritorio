import type { Agente, AgenteId } from '../dominio/agentes';
import type { AcaoSensivel } from '../dominio/aprovacoes';
import type { ComercialId, EntregaMissao, indicadores, Lead, Mensagem } from '../dominio/comercial';
import type { DadosTarefa } from '../dominio/operacao';
import type { Projeto } from '../dominio/projetos';
import type { Tarefa } from '../dominio/tarefas';

/** O que um agente recebe para trabalhar. */
export interface PedidoIA { agente: Agente; tarefa: Tarefa; projeto: Projeto | null; entregasAnteriores: { titulo: string; conteudo: string }[];
  /** Só do próprio agente comercial. O MANAGER recebe os dois, em separado. */
  comercial: Carteira[] }
export interface Carteira { agente: ComercialId; indicadores: ReturnType<typeof indicadores>; leads: Lead[]; conversa: Mensagem[]; entregas: EntregaMissao[] }
export type RespostaIA =
  | { tipo: 'entrega'; titulo: string; conteudo: string }
  | { tipo: 'aprovacao'; acao: AcaoSensivel; titulo: string; detalhe: string; dados: Record<string, string> };
export type ItemPlano = Pick<DadosTarefa, 'titulo' | 'descricao' | 'agente' | 'prioridade'> & { acao: AcaoSensivel | null };

/**
 * Ligação com um modelo de IA real. A implementação deve chamar o servidor da VYRA:
 * a chave da API nunca entra no código que roda no navegador.
 */
export interface ProvedorIA {
  id: string;
  executar(p: PedidoIA, sinal: AbortSignal): Promise<RespostaIA>;
  /** Só o MANAGER usa: transforma uma solicitação em tarefas. O retorno é conferido antes de valer. */
  planejar?(p: PedidoIA, equipe: Agente[], sinal: AbortSignal): Promise<unknown>;
}
export type Conexoes = ReadonlyMap<AgenteId, ProvedorIA>;

/** Fase 1: nenhum agente está conectado. É esta lista que a tela consulta para dizer a verdade. */
export const CONEXOES: Conexoes = new Map();
