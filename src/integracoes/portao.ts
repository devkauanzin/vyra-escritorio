import type { Armazem, Resultado } from '../armazenamento/armazem';
import { SISTEMA } from '../dominio/acesso';
import type { AcaoSensivel } from '../dominio/aprovacoes';

/** Uma ação externa conhecida. Não existe integração genérica que rode comandos ou endereços livres. */
export interface Integracao { acao: AcaoSensivel; executar(dados: Readonly<Record<string, string>>): Promise<void> }

/** Fase 1: nenhuma integração externa existe. */
export const INTEGRACOES: ReadonlyMap<AcaoSensivel, Integracao> = new Map();

/** Único caminho para fora. Exige aprovação humana, usa cada uma só uma vez e envia exatamente o que foi aprovado. */
export async function executarExterna(a: Armazem, aprovacao: string, integracoes = INTEGRACOES): Promise<Resultado> {
  const p = a.ler().aprovacoes.find((y) => y.id === aprovacao); if (!p) return { ok: false, erro: 'Aprovação não encontrada.' };
  const i = integracoes.get(p.acao); if (!i) return { ok: false, erro: 'Nenhuma integração faz esta ação ainda.' };
  const r = a.executar({ tipo: 'usarAprovacao', aprovacao }, SISTEMA); if (!r.ok) return r; // gasta a autorização antes de agir
  try { await i.executar(p.dados); return r; } catch (e) { return { ok: false, erro: e instanceof Error ? e.message : 'A ação externa falhou.' }; }
}
