import type { AgenteId } from '../../src/dominio/agentes';
import type { AcaoSensivel } from '../../src/dominio/aprovacoes';
import { TIPOS, type Consumo, type TipoPedido } from '../../src/dominio/pedidos';
import { FalhaPassageira, type Cerebro, type RetornoIA } from '../../src/servicos/ia';

/**
 * IA simulada, para desenvolver e testar o fluxo sem gastar nada. Ela não entende o pedido nem produz trabalho:
 * escolhe um roteiro por palavras e devolve textos que dizem, em cada entrega, que nada foi feito.
 */
const UM: Consumo = { chamadas: 1, entrada: 0, saida: 0, custo: 0 };
const simples = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const PALAVRAS: [TipoPedido, RegExp][] = [['proposta', /proposta|orcamento/], ['carrossel', /carrossel|post\b|instagram/], ['landing', /landing|pagina de venda/], ['analise', /analis|auditoria|avali/], ['leads', /leads?\b|prospec|clientes novos/], ['campanha', /campanha|anuncio/], ['site', /\bsite|pagina/], ['organizar', /organiz|planej|agenda|semana/]];
type Item = [string, AgenteId, string, string, string[], AcaoSensivel?];
const PLANOS: Record<TipoPedido, Item[]> = {
  site: [['estrategia', 'strategist', 'Definir objetivo e páginas', 'Objetivo, público e lista de páginas.', []], ['textos', 'copywriter', 'Escrever os textos', 'Textos de cada página.', ['estrategia']], ['visual', 'creative', 'Definir a direção visual', 'Direção visual conforme a marca.', ['estrategia']], ['busca', 'seo', 'Preparar para a busca', 'Títulos, descrições e palavras.', ['textos']], ['codigo', 'frontend', 'Construir as páginas', 'Páginas a partir dos textos e do visual.', ['textos', 'visual']], ['teste', 'qa', 'Conferir no celular e no computador', 'Conferência das páginas.', ['codigo', 'busca']], ['publicar', 'ops', 'Preparar a publicação', 'Passos para publicar.', ['teste'], 'publicar']],
  landing: [['oferta', 'strategist', 'Definir a oferta', 'Público, oferta e chamada principal.', []], ['textos', 'copywriter', 'Escrever a página', 'Textos da página.', ['oferta']], ['visual', 'creative', 'Definir a direção visual', 'Direção visual conforme a marca.', ['oferta']], ['codigo', 'frontend', 'Construir a página', 'Página a partir dos textos e do visual.', ['textos', 'visual']], ['teste', 'qa', 'Conferir no celular e no computador', 'Conferência da página.', ['codigo']]],
  carrossel: [['ideia', 'strategist', 'Escolher a ideia', 'Uma ideia, uma pessoa e uma ação.', []], ['textos', 'copywriter', 'Escrever os slides', 'Texto de cada slide e legenda.', ['ideia']], ['visual', 'creative', 'Montar o visual', 'Visual dos slides nas medidas certas.', ['textos']], ['teste', 'qa', 'Conferir medidas e textos', 'Conferência slide por slide.', ['visual']]],
  leads: [['vyra', 'vyra-prospect', 'Situação da prospecção da agência', 'Resumo do que já foi registrado.', []], ['studio', 'vyra-studio-prospect', 'Situação da prospecção de barbearias', 'Resumo do que já foi registrado.', []], ['proximos', 'strategist', 'Sugerir os próximos passos', 'Prioridades, separadas por operação.', ['vyra', 'studio']]],
  analise: [['pesquisa', 'research', 'Levantar informações', 'Informações públicas, com a fonte.', []], ['busca', 'seo', 'Avaliar a presença na busca', 'Pontos fortes e fracos.', ['pesquisa']], ['tela', 'qa', 'Avaliar o uso no celular', 'Problemas de uso.', ['pesquisa']], ['parecer', 'strategist', 'Escrever o parecer', 'Prioridades do que mudar.', ['busca', 'tela']]],
  proposta: [['contexto', 'research', 'Levantar o contexto do cliente', 'Informações públicas, com a fonte.', []], ['escopo', 'strategist', 'Definir o escopo', 'O que entra, o que não entra e o prazo.', ['contexto']], ['texto', 'copywriter', 'Escrever a proposta', 'Texto da proposta.', ['escopo']], ['revisao', 'qa', 'Conferir a proposta', 'Conferência de valores e promessas.', ['texto']]],
  campanha: [['plano', 'strategist', 'Definir objetivo e público', 'Objetivo, público e verba.', []], ['textos', 'copywriter', 'Escrever os anúncios', 'Textos dos anúncios.', ['plano']], ['visual', 'creative', 'Definir as peças', 'Peças conforme a marca.', ['plano']], ['verba', 'ops', 'Preparar a compra de mídia', 'Passos para contratar a mídia.', ['textos', 'visual'], 'gastar']],
  organizar: [['lista', 'strategist', 'Separar e ordenar o trabalho', 'Lista por prioridade.', []], ['rotina', 'ops', 'Montar a rotina', 'Ordem, prazos e responsáveis.', ['lista']]],
  outro: [['caminho', 'strategist', 'Definir o caminho', 'Objetivo e etapas.', []], ['producao', 'copywriter', 'Preparar o material', 'Primeira versão.', ['caminho']], ['teste', 'qa', 'Conferir o material', 'Conferência.', ['producao']]],
};
const AVISO = 'SIMULAÇÃO. Nenhuma IA participou e nenhum trabalho foi feito.';

export interface OpcoesSimulado { /** Espera em cada passo, para o andamento aparecer na tela. */ pausa?: number; /** Só para teste: decide se um passo falha, e como. */ falha?: (passo: string) => 'passageira' | 'definitiva' | null }
export function criarSimulado({ pausa = 0, falha }: OpcoesSimulado = {}): Cerebro {
  const devolve = async (valor: unknown): Promise<RetornoIA> => { if (pausa) await new Promise((ok) => setTimeout(ok, pausa)); return { valor, consumo: { ...UM } }; };
  return {
    id: 'simulado', simulado: true, custoMaximo: 0,
    entender: (c) => {
      const t = simples(`${c.pedido} ${c.respostas.join(' ')}`), tipo = PALAVRAS.find(([, r]) => r.test(t))?.[0] ?? 'outro', vago = tipo === 'outro' && c.pedido.trim().split(/\s+/).length < 5;
      return devolve({ resumo: `Pedido classificado por palavras como: ${TIPOS[tipo]}. A simulação não interpreta o texto.`, tipo, perguntas: vago ? ['O que você quer receber no final? Por exemplo: um site, um carrossel, uma proposta.'] : [], suposicoes: c.cliente ? [] : ['Nenhum cliente informado. O trabalho seria para a própria VYRA.'] });
    },
    planejar: (c) => devolve(PLANOS[c.entendimento?.tipo ?? 'outro'].map(([id, agente, titulo, instrucao, depende, acao]) => ({ id, agente, titulo, instrucao, depende, acao: acao ?? null }))),
    trabalhar: async (c, a, p, anteriores) => {
      const f = falha?.(p.id); if (f === 'passageira') throw new FalhaPassageira('Falha passageira simulada.'); if (f) throw new Error('Falha definitiva simulada.');
      return devolve({ titulo: p.titulo, conteudo: `${AVISO}\n\nCom uma IA ligada, ${a.nome} faria aqui: ${p.instrucao}\nReceberia: ${anteriores.length ? anteriores.map((y) => y.titulo.toLowerCase()).join(', ') : 'só o pedido'}.\nMemória que usaria: ${c.memoria.map((m) => m.titulo).join(', ') || 'nenhuma'}.${p.correcao ? `\nCorreção pedida: ${p.correcao}` : ''}`, fontes: [], arquivos: [] });
    },
    revisar: () => devolve({ problemas: [] }),
    juntar: (c, passos) => {
      // só repete a frase da própria pessoa: a simulação não cria conhecimento
      const frase = c.pedido.split(/(?<=[.!?\n])\s+/).map((f) => f.trim()).find((f) => /\b(sempre|nunca|lembre)\b/i.test(f) && f.length <= 400), feitos = passos.filter((p) => p.situacao === 'feito');
      return devolve({ titulo: 'Simulação concluída', texto: `${AVISO}\n\nO caminho foi percorrido em ${feitos.length} ${feitos.length === 1 ? 'passo' : 'passos'}. Você pode levar o plano para o escritório como tarefas de verdade.`, pendencias: ['Ligar uma IA real para produzir o trabalho.'],
        lembrar: frase ? [{ camada: c.projeto ? 'projeto' : c.cliente ? 'cliente' : 'global', titulo: 'Preferência citada em um pedido', conteudo: frase }] : [] });
    },
  };
}
