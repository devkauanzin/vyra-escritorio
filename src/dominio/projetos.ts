import type { AgenteId } from './agentes';

export type StatusProjeto = 'ativo' | 'pausado' | 'concluido' | 'arquivado';
export interface Projeto { id: string; nome: string; cliente: string; descricao: string; briefing: string; status: StatusProjeto; equipe: AgenteId[]; criadoEm: number; mudouEm: number }
export const STATUS_PROJETO: Record<StatusProjeto, string> = { ativo: 'Ativo', pausado: 'Pausado', concluido: 'Concluído', arquivado: 'Arquivado' };
