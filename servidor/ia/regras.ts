import type { AgenteId } from '../../src/dominio/agentes';
import type { AcaoSensivel } from '../../src/dominio/aprovacoes';
import { TIPOS, type TipoPedido } from '../../src/dominio/pedidos';
import type { Prioridade } from '../../src/dominio/tarefas';

/**
 * Planejamento por regras fixas, de graça e sem IA. Ele reconhece palavras, não entende a frase:
 * serve para usar o caminho inteiro hoje, e o plano sempre passa pela aprovação de uma pessoa.
 */
const simples = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
interface Item { id: string; agente: AgenteId; titulo: string; instrucao: string; prioridade: Prioridade; depende: string[]; acao: AcaoSensivel | null }
const i = (id: string, agente: AgenteId, titulo: string, instrucao: string, prioridade: Prioridade, depende: string[] = [], acao: AcaoSensivel | null = null): Item => ({ id, agente, titulo, instrucao, prioridade, depende, acao });

const PALAVRAS: [Exclude<TipoPedido, 'outro'>, RegExp][] = [
  ['landing', /landing|pagina de (venda|captura)/], ['proposta', /proposta|orcamento/], ['carrossel', /carrossel|\bposts?\b|instagram/], ['analise', /\banalis|auditoria|\bavali/],
  ['leads', /\bleads?\b|prospec|clientes novos|novos clientes/], ['campanha', /campanha|anuncio/], ['site', /\bsites?\b|\bpagina|sistema|aplicativo|loja virtual/], ['organizar', /\borganiz|\bplanej|agenda da|semana/]];
const PLANOS: Record<TipoPedido, Item[]> = {
  landing: [
    i('estrategia', 'strategist', 'Definir público, posicionamento e estrutura', 'Diga para quem é a página, o que ela oferece, qual é a ação principal e a ordem das seções.', 'alta'),
    i('pesquisa', 'research', 'Pesquisar referências do segmento', 'Levante páginas e concorrentes do mesmo segmento, sempre com o endereço da fonte.', 'media', ['estrategia']),
    i('textos', 'copywriter', 'Escrever os textos da página', 'Escreva título, seções e chamadas, sem prometer nada que o cliente não confirmou.', 'alta', ['estrategia', 'pesquisa']),
    i('visual', 'creative', 'Definir a direção visual', 'Escolha cores, letras e imagens conforme a marca do cliente e as referências.', 'media', ['estrategia', 'pesquisa']),
    i('codigo', 'frontend', 'Desenvolver a página', 'Construa a página a partir dos textos e da direção visual, para celular e computador.', 'alta', ['textos', 'visual']),
    i('busca', 'seo', 'Preparar para os buscadores', 'Defina título, descrição, palavras principais e a estrutura da página para a busca.', 'media', ['codigo']),
    i('teste', 'qa', 'Validar funcionamento e responsividade', 'Confira botões, formulário, textos e medidas em celular, tablet e computador.', 'alta', ['codigo', 'busca'])],
  site: [
    i('estrategia', 'strategist', 'Definir objetivo e páginas', 'Diga o objetivo do site, o público e a lista de páginas.', 'alta'),
    i('textos', 'copywriter', 'Escrever os textos', 'Escreva os textos de cada página.', 'alta', ['estrategia']),
    i('visual', 'creative', 'Definir a direção visual', 'Escolha cores, letras e imagens conforme a marca.', 'media', ['estrategia']),
    i('codigo', 'frontend', 'Construir as páginas', 'Construa as páginas a partir dos textos e do visual.', 'alta', ['textos', 'visual']),
    i('busca', 'seo', 'Preparar para os buscadores', 'Defina títulos, descrições, palavras e a estrutura das páginas.', 'media', ['codigo']),
    i('teste', 'qa', 'Conferir em celular e computador', 'Confira páginas, botões, formulários e textos.', 'alta', ['codigo', 'busca']),
    i('publicar', 'ops', 'Preparar a publicação', 'Liste os passos para publicar. Publicar depende do seu sim.', 'baixa', ['teste'], 'publicar')],
  carrossel: [
    i('ideia', 'strategist', 'Escolher a ideia', 'Escolha uma ideia, uma pessoa e uma ação.', 'alta'),
    i('textos', 'copywriter', 'Escrever os slides e a legenda', 'Escreva o texto de cada slide e a legenda.', 'alta', ['ideia']),
    i('visual', 'creative', 'Montar o visual', 'Monte os slides nas medidas certas do Instagram.', 'media', ['textos']),
    i('teste', 'qa', 'Conferir medidas e textos', 'Confira slide por slide: cortes, letras pequenas e erros.', 'media', ['visual'])],
  leads: [
    i('vyra', 'vyra-prospect', 'Resumir a prospecção da agência', 'Resuma o que já foi registrado para a agência. Não pesquise e não mude leads.', 'alta'),
    i('studio', 'vyra-studio-prospect', 'Resumir a prospecção de barbearias', 'Resuma o que já foi registrado para o VYRA Studio. Não pesquise e não mude leads.', 'alta'),
    i('proximos', 'strategist', 'Sugerir os próximos passos', 'Ordene as prioridades, sem misturar as duas operações.', 'media', ['vyra', 'studio'])],
  analise: [
    i('pesquisa', 'research', 'Levantar informações públicas', 'Levante informações públicas sobre o que será analisado, com a fonte.', 'alta'),
    i('busca', 'seo', 'Avaliar a presença na busca', 'Aponte pontos fortes e fracos na busca.', 'media', ['pesquisa']),
    i('tela', 'qa', 'Avaliar o uso no celular', 'Aponte problemas de uso, leitura e velocidade.', 'media', ['pesquisa']),
    i('parecer', 'strategist', 'Escrever o parecer', 'Junte o que foi visto e diga o que mudar primeiro.', 'alta', ['busca', 'tela'])],
  proposta: [
    i('contexto', 'research', 'Levantar o contexto do cliente', 'Levante informações públicas do cliente, com a fonte.', 'media'),
    i('escopo', 'strategist', 'Definir o escopo', 'Diga o que entra, o que não entra e o prazo. Deixe o preço para você confirmar.', 'alta', ['contexto']),
    i('texto', 'copywriter', 'Escrever a proposta', 'Escreva a proposta com base no escopo.', 'alta', ['escopo']),
    i('revisao', 'qa', 'Conferir a proposta', 'Confira valores, prazos e promessas.', 'media', ['texto'])],
  campanha: [
    i('plano', 'strategist', 'Definir objetivo e público', 'Defina objetivo, público, verba e prazo.', 'alta'),
    i('textos', 'copywriter', 'Escrever os anúncios', 'Escreva os textos dos anúncios.', 'alta', ['plano']),
    i('visual', 'creative', 'Definir as peças', 'Defina as peças conforme a marca.', 'media', ['plano']),
    i('verba', 'ops', 'Preparar a compra de mídia', 'Liste os passos para contratar a mídia. Gastar depende do seu sim.', 'baixa', ['textos', 'visual'], 'gastar')],
  organizar: [
    i('lista', 'strategist', 'Separar e ordenar o trabalho', 'Liste o que precisa ser feito e ordene por prioridade.', 'alta'),
    i('rotina', 'ops', 'Montar a rotina', 'Coloque ordem, prazos e responsáveis.', 'media', ['lista'])],
  outro: [i('caminho', 'strategist', 'Detalhar o pedido e propor o caminho', 'Escreva o objetivo, o resultado esperado e as etapas.', 'alta')],
};
const SERVIDOR = i('servidor', 'backend', 'Preparar dados e integrações', 'Defina e construa o que precisa de servidor: cadastro, agenda, pagamento ou acesso.', 'alta', ['estrategia']), PEDE_SERVIDOR = /agendament|login|pagament|cadastr|painel|sistema|banco de dados|integra|aplicativo|loja virtual/;
/** Trabalhos que cabem numa pessoa só. Valem quando o pedido começa pelo verbo do trabalho, e não por "criar um site". */
const SOZINHOS: [RegExp, Item][] = [
  [/^(escrev|redig|reescrev|traduz)|^(cri|faz|faca|mont)\w* (uma |um |a |o )?(legenda|texto|e-?mail|frase|roteiro)/, i('texto', 'copywriter', 'Escrever o texto', 'Escreva o texto pedido.', 'media')],
  [/^(pesquis|levant|procur)\w* (?!.*(barbearia|clientes|leads))/, i('pesquisa', 'research', 'Fazer a pesquisa', 'Pesquise o que foi pedido, sempre com a fonte.', 'media')],
  [/palavras?-chave|^(otimiz|melhor)\w* .*(busca|google|seo)/, i('busca', 'seo', 'Trabalhar a presença na busca', 'Faça o trabalho de busca pedido.', 'media')],
  [/^(test|confir|confer|valid|revis)/, i('teste', 'qa', 'Fazer a conferência', 'Confira o que foi pedido e liste os problemas.', 'media')],
  [/^(cri|faz|faca|desenh|defin|escolh)\w* (uma |um |a |o )?(logo|identidade|paleta|capa|banner|arte)/, i('visual', 'creative', 'Criar a peça visual', 'Crie o que foi pedido, conforme a marca.', 'media')],
  [/^(ajust|corrij|corrig|mud|tro[cq]|alter)\w* .*(botao|botoes|menu|tela|cor|layout|cabecalho|rodape)/, i('tela', 'frontend', 'Ajustar a tela', 'Faça o ajuste pedido e confira no celular.', 'media')],
  [/\bapi\b|webhook|banco de dados|^integr/, i('servidor', 'backend', 'Trabalhar no servidor', 'Construa a parte de servidor pedida.', 'media')],
  [/dominio|hospedagem|backup|monitora/, i('infra', 'ops', 'Cuidar da infraestrutura', 'Prepare o que foi pedido. Mudança externa depende do seu sim.', 'media')],
  [/barbearia.*(prospec|lead|contato)|(prospec|lead|contato).*barbearia/, i('studio', 'vyra-studio-prospect', 'Cuidar da prospecção de barbearias', 'Trabalhe só com o que já foi registrado para o VYRA Studio.', 'media')],
];
const CORTESIA = /^(oi|ola|bom dia|boa tarde|boa noite|por favor|manager|preciso( de)?( que)?|quero( que)?|pode|voce|vc|me|gostaria de|eu)[\s,.!]+/;

/** Tira a cortesia do começo, para o verbo do trabalho ficar na frente. */
const comeco = (t: string) => { let x = simples(t).trim(); for (let n = 0; n < 6 && CORTESIA.test(x); n++) x = x.replace(CORTESIA, ''); return x; };
const NEGA = /\b(sem|nao)\s+(\w+\s+){0,2}/;
export function classificar(textos: string[]): { tipo: TipoPedido; sozinho: Item | null; tambem: TipoPedido[] } {
  // a resposta mais nova vale mais que o pedido inicial
  for (const t of textos.toReversed()) {
    const x = comeco(t), sozinho = SOZINHOS.find(([r]) => r.test(x))?.[1] ?? null, l = PALAVRAS.filter(([, r]) => { const m = r.exec(x); return m && !NEGA.test(x.slice(Math.max(0, m.index - 18), m.index)); }).map(([k]) => k);
    if (sozinho) return { tipo: 'outro', sozinho, tambem: [] }; if (l.length) return { tipo: l[0], sozinho: null, tambem: l.slice(1).filter((k) => !(l[0] === 'landing' && k === 'site')) };
  }
  return { tipo: 'outro', sozinho: null, tambem: [] };
}
const URGENTE = /urgente|para hoje|ate hoje|amanha|o quanto antes/;
export function planejarPorRegras(textos: string[], tipo?: TipoPedido): Item[] {
  const c = classificar(textos), tudo = simples(textos.join(' ')), t = c.sozinho ? 'outro' : tipo ?? c.tipo; let l = c.sozinho ? [c.sozinho] : PLANOS[t];
  if (t === 'site' && PEDE_SERVIDOR.test(tudo)) l = l.flatMap((y) => (y.id === 'codigo' ? [SERVIDOR, { ...y, depende: [...y.depende, 'servidor'] }] : [y]));
  const pedido = textos[0].trim(), curto = pedido.length > 600 ? `${pedido.slice(0, 599)}…` : pedido, resto = textos.slice(1).map((r) => `\nVocê completou: ${r.slice(0, 600)}`).join('');
  return l.map((y) => ({ ...y, prioridade: URGENTE.test(tudo) && y.prioridade === 'alta' ? 'urgente' : y.prioridade, depende: [...y.depende], instrucao: `${y.instrucao}\nPedido: ${curto}${resto}` }));
}
export function entenderPorRegras(textos: string[], cliente: string) {
  const { tipo, sozinho, tambem } = classificar(textos), perdido = tipo === 'outro' && !sozinho;
  return {
    resumo: sozinho ? `Trabalho para uma pessoa só: ${sozinho.titulo.toLowerCase()}.` : perdido ? 'Não reconheci o tipo de trabalho.' : `Pedido reconhecido pelas palavras como: ${TIPOS[tipo].toLowerCase()}.`, tipo, complexo: false,
    perguntas: perdido ? ['O que você quer receber no final? Por exemplo: um site, um carrossel, uma proposta.'] : [],
    suposicoes: [...(cliente ? [] : ['Nenhum cliente informado. O trabalho seria para a própria VYRA.']), ...(tambem.length ? [`O pedido também fala em ${tambem.map((k) => TIPOS[k].toLowerCase()).join(' e ')}. Este plano cobre só o primeiro trabalho.`] : [])],
  };
}
