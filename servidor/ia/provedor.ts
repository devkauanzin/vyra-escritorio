import type { Cerebro } from '../../src/servicos/ia';
import type { Tetos } from '../manager';
import { CAMINHOS, criarAnthropic, MODELO_PADRAO, PRECOS, type Caminho } from './anthropic';
import { criarSimulado } from './simulado';

/** Lidas só no servidor. Nenhuma tem o prefixo VITE_, então nenhuma chega ao navegador. */
export interface AmbienteIA { VYRA_IA_PROVEDOR?: string; /** Nome próprio de propósito: uma chave deixada no servidor para outra coisa nunca é usada aqui. */ VYRA_IA_CHAVE?: string; VYRA_IA_MODELO?: string; VYRA_IA_MODELO_AVANCADO?: string; VYRA_IA_TETO_PEDIDO?: string; VYRA_IA_TETO_DIA?: string; VYRA_IA_TETO_MES?: string }
export type Escolha = { cerebro: Cerebro; erro: '' } | { cerebro: null; erro: string };

/**
 * Sem configuração, vale o planejamento por regras, sem custo. Configuração errada desliga o MANAGER, com o motivo:
 * voltar às regras em silêncio faria um plano sem IA passar por um plano com IA.
 */
export function escolherCerebro(e: AmbienteIA, rede?: typeof fetch): Escolha {
  const p = (e.VYRA_IA_PROVEDOR ?? '').trim(), nao = (erro: string): Escolha => ({ cerebro: null, erro }); if (!p || p === 'simulado') return { cerebro: criarSimulado({ pausa: 400 }), erro: '' };
  if (!Object.hasOwn(CAMINHOS, p)) return nao(`O provedor de IA "${p.slice(0, 40)}" não foi instalado.`);
  const chave = (e.VYRA_IA_CHAVE ?? '').trim(), modelo = (e.VYRA_IA_MODELO ?? '').trim() || MODELO_PADRAO, avancado = (e.VYRA_IA_MODELO_AVANCADO ?? '').trim();
  if (!chave) return nao('Falta a chave da IA no servidor.');
  for (const m of [modelo, avancado]) if (m && !Object.hasOwn(PRECOS, m)) return nao(`O modelo de IA "${m.slice(0, 40)}" não tem preço cadastrado, e sem preço não dá para controlar o gasto.`);
  return { cerebro: criarAnthropic({ caminho: p as Caminho, chave, modelo, avancado: avancado || undefined, fetch: rede }), erro: '' };
}
const valor = (t: string | undefined, padrao: number) => { const n = Number(t); return t && Number.isFinite(n) && n >= 0 ? n : padrao; };
export const lerTetos = (e: AmbienteIA): Tetos => ({ pedido: valor(e.VYRA_IA_TETO_PEDIDO, 0.5), dia: valor(e.VYRA_IA_TETO_DIA, 1), mes: valor(e.VYRA_IA_TETO_MES, 5) });
