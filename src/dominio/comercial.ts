import type { Ator } from './acesso';
import { agente } from './agentes';
import type { Aprovacao } from './aprovacoes';

/** Os dois agentes comerciais. Cada um tem a própria lista: nada passa de uma para a outra. */
export type ComercialId = 'vyra-prospect' | 'vyra-studio-prospect';
export const COMERCIAIS: ComercialId[] = ['vyra-prospect', 'vyra-studio-prospect'];
export const ehComercial = (x: unknown): x is ComercialId => COMERCIAIS.includes(x as ComercialId);
export const nomeComercial = (id: ComercialId) => agente(id).nome;

export type Origem = 'indicacao' | 'busca' | 'mapa' | 'rede-social' | 'contato-recebido' | 'evento' | 'outro';
export type SituacaoLead = 'novo' | 'qualificado' | 'descartado';
export type Canal = 'whatsapp' | 'email' | 'telefone' | 'instagram' | 'presencial';
export type EtapaOportunidade = 'aberta' | 'proposta' | 'ganha' | 'perdida';

/** O envio é feito pela pessoa, fora do aplicativo. A situação vem da aprovação ligada. */
export interface Abordagem { id: string; canal: Canal; destino: string; mensagem: string; em: number; autor: Ator; aprovacao: string; enviadaEm?: number; resposta?: { texto: string; em: number } }
export interface Oportunidade { id: string; titulo: string; etapa: EtapaOportunidade; proximoPasso: string; em: number; mudouEm: number }
export interface DadosLead {
  nome: string; segmento: string; cidade: string; estado: string;
  /** Só contatos públicos do negócio. Vazio significa "não encontrado", nunca um palpite. */
  site: string; instagram: string; telefone: string; email: string;
  necessidade: string; justificativa: string; mensagem: string; observacoes: string;
  origem: Origem; /** Endereço da página, ou quem indicou. Obrigatório. */ fonte: string;
  /** Tarefa em que o lead foi encontrado. */ missao: string | null;
}
export interface Lead extends DadosLead {
  id: string; agente: ComercialId; situacao: SituacaoLead; abordagens: Abordagem[]; oportunidades: Oportunidade[]; autor: Ator; criadoEm: number; mudouEm: number;
  pesquisadoEm: number; /** Quando uma pessoa conferiu os dados. Sem isso, a tela avisa que não foram conferidos. */ conferidoEm: number | null;
}

export interface Mensagem { id: string; agente: ComercialId; em: number; autor: Ator; texto: string }
export type Formato = 'resultado' | 'relatorio';
export interface DadosEntrega { formato: Formato; informacoes: string; observacoes: string; pendencias: string; anexos: string[] }
/** Os números são contados dos leads registrados na missão, no momento da entrega. */
export interface EntregaMissao extends DadosEntrega { id: string; agente: ComercialId; tarefa: string; missao: string; em: number; autor: Ator; encontrados: number; qualificados: number; consolidacao: string | null }
export interface Consolidacao { id: string; titulo: string; texto: string; em: number; autor: Ator; entregas: string[] }

export const ORIGENS: Record<Origem, string> = { busca: 'Busca na internet', mapa: 'Mapa', 'rede-social': 'Rede social', indicacao: 'Indicação', 'contato-recebido': 'Entrou em contato', evento: 'Evento', outro: 'Outra' };
export const SITUACOES_LEAD: Record<SituacaoLead, string> = { novo: 'A analisar', qualificado: 'Qualificado', descartado: 'Descartado' };
export const CANAIS: Record<Canal, string> = { whatsapp: 'WhatsApp', email: 'E-mail', telefone: 'Telefone', instagram: 'Instagram', presencial: 'Presencial' };
export const ETAPAS: Record<EtapaOportunidade, string> = { aberta: 'Aberta', proposta: 'Proposta enviada', ganha: 'Ganha', perdida: 'Perdida' };
export const FORMATOS: Record<Formato, string> = { resultado: 'Resultado', relatorio: 'Relatório' };

export const local = (l: Pick<Lead, 'cidade' | 'estado'>) => [l.cidade, l.estado].filter(Boolean).join(', ');
export const destinoDe = (l: DadosLead, c: Canal) => (c === 'whatsapp' || c === 'telefone' ? l.telefone : c === 'email' ? l.email : c === 'instagram' ? l.instagram : local(l));
export const situacaoAbordagem = (a: Abordagem, aprovacoes: Aprovacao[]) => {
  if (a.resposta) return 'Respondida'; if (a.enviadaEm) return 'Enviada por você';
  const s = aprovacoes.find((p) => p.id === a.aprovacao)?.situacao; return s === 'aprovada' ? 'Aprovada, falta enviar' : s === 'recusada' ? 'Recusada' : s === 'pendente' ? 'Espera a sua aprovação' : 'Cancelada';
};
/** Indicadores de um agente, sempre calculados dos registros dele. */
export function indicadores(leads: Lead[], id: ComercialId) {
  const l = leads.filter((x) => x.agente === id), ab = l.flatMap((x) => x.abordagens), op = l.flatMap((x) => x.oportunidades);
  return { leads: l.length, qualificados: l.filter((x) => x.situacao === 'qualificado').length, enviadas: ab.filter((a) => a.enviadaEm).length, respostas: ab.filter((a) => a.resposta).length, abertas: op.filter((x) => x.etapa === 'aberta' || x.etapa === 'proposta').length, ganhas: op.filter((x) => x.etapa === 'ganha').length };
}

const COMPARTILHADOS = /(^|\.)(instagram|facebook|linktr|wa|whatsapp|google|linkedin|tiktok|youtube|bio)\./;
export const digitos = (t: string) => t.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
export const dominio = (t: string) => { const h = t.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#:]/)[0]; return h.includes('.') && !COMPARTILHADOS.test(h) ? h : ''; };
export const perfil = (t: string) => t.trim().toLowerCase().replace(/^.*instagram\.com\//, '').replace(/^@/, '').split(/[/?#]/)[0];
const plano = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** O mesmo negócio, por telefone, site, Instagram ou nome com cidade. */
export function repetido<L extends Pick<DadosLead, 'nome' | 'cidade' | 'estado' | 'site' | 'instagram' | 'telefone'>>(leads: L[], d: Pick<DadosLead, 'nome' | 'cidade' | 'estado' | 'site' | 'instagram' | 'telefone'>) {
  const igual = (a: string, b: string) => a !== '' && a === b;
  return leads.find((l) => igual(digitos(l.telefone), digitos(d.telefone)) || igual(dominio(l.site), dominio(d.site)) || igual(perfil(l.instagram), perfil(d.instagram)) || (plano(l.nome) === plano(d.nome) && plano(l.cidade) === plano(d.cidade) && plano(l.estado) === plano(d.estado)));
}
