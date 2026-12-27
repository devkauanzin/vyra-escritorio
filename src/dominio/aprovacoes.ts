import type { Ator } from './acesso';

export type AcaoSensivel = 'publicar' | 'contratar' | 'gastar' | 'mensagem-externa' | 'irreversivel';
/** "usada" impede que uma autorização sirva para duas execuções. */
export type SituacaoAprovacao = 'pendente' | 'aprovada' | 'recusada' | 'usada' | 'cancelada';
export interface Aprovacao {
  id: string; acao: AcaoSensivel; titulo: string; detalhe: string; tarefa: string | null; /** Lead da abordagem, quando houver. */ lead?: string; pedidaPor: Ator; pedidaEm: number; situacao: SituacaoAprovacao;
  /** Conteúdo exato que será executado. A integração recebe isto, e não algo enviado depois. */
  dados: Record<string, string>;
  decisao?: { por: Ator; em: number; nota: string };
}
export const ACOES: Record<AcaoSensivel, string> = { publicar: 'Publicar algo', contratar: 'Contratar serviço ou pessoa', gastar: 'Gastar dinheiro', 'mensagem-externa': 'Enviar mensagem para fora', irreversivel: 'Alteração irreversível' };
export const SITUACAO_APROVACAO: Record<SituacaoAprovacao, string> = { pendente: 'Aguarda decisão', aprovada: 'Aprovada', recusada: 'Recusada', usada: 'Aprovada e executada', cancelada: 'Cancelada' };
export const ehAcao = (x: unknown): x is AcaoSensivel => typeof x === 'string' && Object.hasOwn(ACOES, x);
