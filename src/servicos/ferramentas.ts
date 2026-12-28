import type { AcaoSensivel } from '../dominio/aprovacoes';
import type { AgenteId } from '../dominio/agentes';

/**
 * Encaixe para o trabalho real das próximas fases: publicar, enviar, gerar imagem, mexer num repositório.
 * Uma ferramenta roda no servidor, só para os agentes listados, e devolve uma prova do que fez (endereço, número, arquivo).
 * Sem prova não existe execução real. A lista está vazia de propósito: hoje nenhum agente age fora do escritório.
 */
export interface Ferramenta { id: string; nome: string; agentes: AgenteId[]; /** Ação externa. Com ela, só roda depois do sim de uma pessoa. */ acao: AcaoSensivel | null; confere(entrada: unknown): boolean; usar(entrada: unknown, sinal: AbortSignal): Promise<{ prova: string }> }
export const FERRAMENTAS: ReadonlyMap<string, Ferramenta> = new Map();
/** Motivo da recusa, ou vazio quando pode. */
export function recusa(f: Ferramenta | undefined, agente: AgenteId, autorizado: boolean, entrada: unknown): string {
  return !f ? 'Esta ferramenta não existe.' : !f.agentes.includes(agente) ? 'Este agente não pode usar esta ferramenta.' : f.acao && !autorizado ? 'Falta o seu sim para esta ação.' : !f.confere(entrada) ? 'Os dados da ação não são válidos.' : '';
}
