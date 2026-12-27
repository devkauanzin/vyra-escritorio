import type { ComercialId, Nivel, Origem, Prova } from './comercial';

/** Rotina diária de pesquisa. Este arquivo só tem regras: quem acorda na hora certa é o relógio da Vercel (vercel.json). */
export const FUSO = 'America/Sao_Paulo', INICIO = 7, /** Minutos depois das 7h, iguais aos do vercel.json. Da segunda em diante só roda se a anterior falhou. */ MINUTOS = [0, 20, 40], ENTREGA = 8, TENTATIVAS = 3, TRAVA = 15 * 60_000;

export interface Contagem { pesquisados: number; qualificados: number; descartados: number; novos: number; atualizados: number; repetidos: number; semTelefone: number; /** Novos que ainda dependem da sua análise. */ analisar?: number }
/** Cidade pesquisada: quantos negócios novos havia e quantos ficaram para outro dia. */
export interface Local { nome: string; novos: number; restam: number; erro?: string }
export interface Execucao {
  id: string; agente: ComercialId; /** Dia em São Paulo, AAAA-MM-DD. Só existe uma execução por agente e dia. */ dia: string;
  situacao: 'rodando' | 'concluida' | 'falha'; tentativas: number; inicio: number; fim: number | null; erro: string | null; contagem: Contagem | null; leads: string[]; fontes: string[]; /** Achados recusados por falta de prova, com o motivo. */ recusados: string[];
  locais?: Local[]; /** Negócios já analisados, para não gastar outra pesquisa com eles. */ vistos?: string[];
}
/** O que o pesquisador devolve para cada negócio. */
export interface Achado { nome: string; segmento: string; cidade: string; estado: string; site: string; instagram: string; telefone: string; necessidade: string; justificativa: string; mensagem: string; fonte: string; qualificado: boolean;
  whatsapp?: string; email?: string; endereco?: string; observacoes?: string; nivel?: Nivel; provas?: Prova[]; origem?: Origem }

const relogio = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
export function agoraNoBrasil(em: number) { const p = Object.fromEntries(relogio.formatToParts(em).map((x) => [x.type, x.value])); return { dia: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour) }; }

/** Motivo para não começar agora, ou null. Vale para o relógio e para a trava contra execução dupla. */
export function impedimento(e: Execucao | undefined, em: number, manual = false): string | null {
  if (!manual && agoraNoBrasil(em).hora < INICIO) return 'Ainda não é hora.'; if (!e) return null;
  if (e.situacao === 'concluida') return 'A pesquisa de hoje já foi concluída.';
  if (e.situacao === 'rodando' && em - e.inicio < TRAVA) return 'A pesquisa de hoje já está em andamento.';
  return e.tentativas >= TENTATIVAS ? 'As tentativas de hoje acabaram.' : null;
}
/** Uma execução que passou da trava sem terminar foi interrompida. Nunca aparece como concluída. */
export const situacaoReal = (e: Execucao, em: number) => (e.situacao === 'rodando' && em - e.inicio >= TRAVA ? 'interrompida' : e.situacao);
/** Próximo horário em que o relógio vai pesquisar de fato. O Brasil não tem horário de verão. */
export function proximaExecucao(l: Execucao[], agente: ComercialId, em: number): number {
  const { dia } = agoraNoBrasil(em), e = l.find((x) => x.agente === agente && x.dia === dia), sete = Date.parse(`${dia}T0${INICIO}:00:00-03:00`);
  const hoje = e && (e.situacao === 'concluida' || e.tentativas >= TENTATIVAS) ? undefined : MINUTOS.map((m) => sete + m * 60_000).find((x) => x > em);
  return hoje ?? sete + 24 * 3600_000;
}
