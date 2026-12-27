import type { AgenteId } from './agentes';
import type { Ator } from './acesso';

/** Trilha de auditoria: só cresce. Nenhum comando altera ou apaga um registro. */
export interface Registro { n: number; em: number; ator: Ator; tipo: string; texto: string; tarefa?: string; projeto?: string; aprovacao?: string; lead?: string; agente?: AgenteId }
