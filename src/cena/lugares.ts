import type { AgenteId, SetorId } from '../dominio/agentes';
import type { Modelo } from './carregar';

/** Quem senta em cada lugar do modelo 3D. O modelo não muda quando a equipe muda. */
const PESSOAS: Record<string, AgenteId> = {
  'gerente-geral': 'manager', 'pro-contato': 'research', 'pro-propostas': 'strategist', 'mkt-motion': 'creative', 'mkt-video': 'copywriter', 'mkt-conteudo': 'seo',
  'dev-sites': 'frontend', 'dev-landing': 'backend', 'bar-contato': 'qa', 'bar-demonstracao': 'ops', 'com-vyra': 'vyra-prospect', 'com-studio': 'vyra-studio-prospect',
};
const AREAS: Record<string, SetorId> = { diretoria: 'direcao', prospeccao: 'estrategia', marketing: 'criacao', desenvolvimento: 'engenharia', barber: 'operacoes', comercial: 'comercial', 'comercial-studio': 'comercial-studio' };

/** Troca os nomes do modelo pelos da equipe. Lugar sem agente fica vazio. */
export function arrumar(m: Modelo) {
  m.pessoas = m.pessoas.filter((p) => PESSOAS[p.id]).map((p) => ({ ...p, id: PESSOAS[p.id], sala: AREAS[p.sala] }));
  const troca = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [AREAS[k] ?? k, v]));
  m.zonas = troca(m.zonas); m.rotas = troca(m.rotas);
}
