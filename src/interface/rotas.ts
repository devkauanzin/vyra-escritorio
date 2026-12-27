import { useSyncExternalStore } from 'react';
import { agente, ehAgente, SETORES, type AgenteId, type SetorId } from '../dominio/agentes';

export type Rota =
  | { p: 'inicio' | 'agentes' | 'tarefas' | 'projetos' | 'aprovacoes' | 'historico' | 'nova-tarefa' | 'novo-projeto' }
  | { p: 'setor'; id: SetorId } | { p: 'agente'; id: AgenteId } | { p: 'tarefa' | 'projeto' | 'aprovacao'; id: string };
const SIMPLES = ['agentes', 'tarefas', 'projetos', 'aprovacoes', 'historico', 'nova-tarefa', 'novo-projeto'] as const;

export function lerRota(h: string): Rota {
  const s = SIMPLES.find((x) => x === h); if (s) return { p: s }; if (ehAgente(h)) return { p: 'agente', id: h };
  const e = SETORES.find((x) => x.id === h); if (e) return { p: 'setor', id: e.id };
  const m = /^(tarefa|projeto|aprovacao)-([a-z0-9]+)$/.exec(h); return m ? { p: m[1] as 'tarefa', id: m[2] } : { p: 'inicio' };
}
const atual = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } };
const ouvintes = new Set<() => void>(), avisa = () => ouvintes.forEach((f) => f());
addEventListener('hashchange', avisa); addEventListener('popstate', avisa);

export function ir(h = '', trocar = false) {
  if (h === atual()) return; history[trocar ? 'replaceState' : 'pushState'](null, '', h ? `#${h}` : location.pathname + location.search); avisa();
}
export const useEndereco = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f); }, atual);
/** Para onde a câmera olha em cada página. */
export const alvoDoAgente = (id: AgenteId) => ({ sala: agente(id).setor, pessoa: id });
