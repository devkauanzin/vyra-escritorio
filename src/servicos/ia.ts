import type { Consumo, Entendimento, Passo } from '../dominio/pedidos';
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

/** O que o MANAGER e os agentes recebem na execução pelo servidor. */
export interface ContextoIA { pedido: string; respostas: string[]; cliente: string; projeto: { nome: string; descricao: string; briefing: string } | null; entendimento: Entendimento | null; memoria: { titulo: string; conteudo: string; camada: string }[];
  /** Tarefas que já existem na solicitação. O plano não deve repetir. */ jaCriadas: { titulo: string; agente: AgenteId | null }[] }
export interface RetornoIA { valor: unknown; consumo: Consumo }
/**
 * Contrato da IA do MANAGER. O orquestrador só conhece isto: trocar de provedor não muda o fluxo.
 * Todo retorno é "unknown" de propósito e passa por conferência antes de valer.
 */
export interface Cerebro {
  id: string; /** Verdadeiro quando não existe modelo de IA por trás. */ simulado: boolean;
  /** Maior custo possível de uma chamada, em dólares. É reservado antes de chamar. */ custoMaximo: number;
  /** O mesmo, para planejar, quando um modelo mais caro cuida dos planos complexos. */ custoPlano?: number;
  entender(c: ContextoIA, s: AbortSignal): Promise<RetornoIA>;
  planejar(c: ContextoIA, equipe: Agente[], s: AbortSignal): Promise<RetornoIA>;
  trabalhar(c: ContextoIA, a: Agente, passo: Passo, anteriores: Passo[], s: AbortSignal): Promise<RetornoIA>;
  revisar(c: ContextoIA, passos: Passo[], s: AbortSignal): Promise<RetornoIA>;
  juntar(c: ContextoIA, passos: Passo[], s: AbortSignal): Promise<RetornoIA>;
}
/** Falha que pode passar sozinha: rede, limite por minuto, provedor ocupado. */
export class FalhaPassageira extends Error { constructor(m: string, /** O que já foi cobrado, mesmo sem resposta útil. */ public consumo?: Consumo) { super(m); } }
/** Falha que não adianta repetir: chave recusada, sem saldo, pedido negado pelo modelo. A mensagem é escrita para a pessoa. */
export class FalhaDefinitiva extends Error { constructor(m: string, public consumo?: Consumo) { super(m); } }
