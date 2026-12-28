import type { Cerebro } from '../../src/servicos/ia';
import type { Tetos } from '../manager';
import { criarSimulado } from './simulado';

/** Lidas só no servidor. Nenhuma tem o prefixo VITE_, então nenhuma chega ao navegador. */
export interface AmbienteIA { VYRA_IA_PROVEDOR?: string; VYRA_IA_TETO_PEDIDO?: string; VYRA_IA_TETO_DIA?: string; VYRA_IA_TETO_MES?: string }
export type Escolha = { cerebro: Cerebro; erro: '' } | { cerebro: null; erro: string };

/** Provedor desconhecido desliga o MANAGER. Cair na simulação em silêncio faria uma simulação passar por trabalho. */
export function escolherCerebro(e: AmbienteIA): Escolha {
  const p = (e.VYRA_IA_PROVEDOR ?? '').trim(); if (!p || p === 'simulado') return { cerebro: criarSimulado({ pausa: 700 }), erro: '' };
  // para ligar um provedor real: import da biblioteca oficial, criarDeModelo('nome', custoMaximo, chamada) e um "if" aqui
  return { cerebro: null, erro: `O provedor de IA "${p.slice(0, 40)}" ainda não foi instalado.` };
}
const valor = (t: string | undefined, padrao: number) => { const n = Number(t); return t && Number.isFinite(n) && n >= 0 ? n : padrao; };
export const lerTetos = (e: AmbienteIA): Tetos => ({ pedido: valor(e.VYRA_IA_TETO_PEDIDO, 0.5), dia: valor(e.VYRA_IA_TETO_DIA, 1), mes: valor(e.VYRA_IA_TETO_MES, 5) });
