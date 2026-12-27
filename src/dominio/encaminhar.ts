import { SALAS } from './equipe';
import type { SalaId } from './tipos';

const normaliza = (t: string) => t.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/**
 * Regra provisória do gerente-geral: conta palavras de cada departamento.
 * Devolve null quando não há um vencedor claro, e a pessoa escolhe.
 */
export function encaminhar(texto: string): SalaId | null {
  const palavras = normaliza(texto).split(/[^a-z0-9]+/).filter(Boolean);
  const pontos = SALAS.map((s) => ({ id: s.id, n: palavras.filter((p) => s.palavras.includes(p)).length })).sort((a, b) => b.n - a.n);
  // "site para uma barbearia" é trabalho de desenvolvimento; empate real fica para você decidir
  return pontos[0].n > 0 && pontos[0].n > pontos[1].n ? pontos[0].id : null;
}
