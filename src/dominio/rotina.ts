import type { ComercialId } from './comercial';

/** Rotina diária de pesquisa. Este arquivo só tem regras: quem acorda na hora certa é o servidor, que ainda não existe. */
export const FUSO = 'America/Sao_Paulo', INICIO = 7, ENTREGA = 8, TENTATIVAS = 3, TRAVA = 15 * 60_000;

export interface Contagem { pesquisados: number; qualificados: number; descartados: number; novos: number; atualizados: number; repetidos: number; semTelefone: number }
export interface Execucao {
  id: string; agente: ComercialId; /** Dia em São Paulo, AAAA-MM-DD. Só existe uma execução por agente e dia. */ dia: string;
  situacao: 'rodando' | 'concluida' | 'falha'; tentativas: number; inicio: number; fim: number | null; erro: string | null; contagem: Contagem | null; leads: string[]; fontes: string[]; /** Achados recusados por falta de prova, com o motivo. */ recusados: string[];
}
/** O que o pesquisador devolve para cada negócio. */
export interface Achado { nome: string; segmento: string; cidade: string; estado: string; site: string; instagram: string; telefone: string; necessidade: string; justificativa: string; mensagem: string; fonte: string; qualificado: boolean }

const relogio = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
export function agoraNoBrasil(em: number) { const p = Object.fromEntries(relogio.formatToParts(em).map((x) => [x.type, x.value])); return { dia: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour) }; }

/** Motivo para não começar agora, ou null. Vale para o relógio e para a trava contra execução dupla. */
export function impedimento(e: Execucao | undefined, em: number): string | null {
  if (agoraNoBrasil(em).hora < INICIO) return 'Ainda não é hora.'; if (!e) return null;
  if (e.situacao === 'concluida') return 'A pesquisa de hoje já foi concluída.';
  if (e.situacao === 'rodando' && em - e.inicio < TRAVA) return 'A pesquisa de hoje já está em andamento.';
  return e.tentativas >= TENTATIVAS ? 'As tentativas de hoje acabaram.' : null;
}
