import { ehAgente, type AgenteId } from './agentes';
import { ehAcao, type AcaoSensivel } from './aprovacoes';
import { exige } from './regras';

/** Um pedido feito ao MANAGER, do texto até a entrega. */
export type SituacaoPedido = 'recebido' | 'pergunta' | 'executando' | 'aprovacao' | 'revisando' | 'pausado' | 'falha' | 'entregue' | 'cancelado';
export type SituacaoPasso = 'espera' | 'rodando' | 'feito' | 'falhou' | 'bloqueado' | 'cancelado';
export type TipoPedido = 'site' | 'landing' | 'carrossel' | 'leads' | 'analise' | 'proposta' | 'campanha' | 'organizar' | 'outro';
export interface ArquivoGerado { nome: string; tipo: 'text/html' | 'text/markdown' | 'text/plain' | 'text/csv'; conteudo: string }
/** "registro": veio dos dados do escritório, sem IA. */
export type FeitoPor = 'simulacao' | 'ia' | 'registro';
export interface Resultado { titulo: string; conteudo: string; fontes: string[]; arquivos: ArquivoGerado[]; feitoPor?: FeitoPor }
export interface Consumo { chamadas: number; entrada: number; saida: number; /** Em dólares. */ custo: number }
export interface Passo {
  id: string; agente: AgenteId; titulo: string; instrucao: string; depende: string[]; situacao: SituacaoPasso; tentativas: number;
  /** Ação externa prevista. O passo só anda com o sim de uma pessoa, e a ação em si continua fora do alcance do MANAGER. */
  acao: AcaoSensivel | null; autorizado: boolean; correcao: string; resultado: Resultado | null; erro: string; em: number;
}
export interface Entendimento { resumo: string; tipo: TipoPedido; perguntas: string[]; suposicoes: string[] }
export interface Final { titulo: string; texto: string; pendencias: string[] }
export interface MemoriaUsada { id: string; titulo: string; versao: number }
export interface Pedido {
  id: string; /** Evita criar dois pedidos quando o aparelho reenvia. */ chave: string; texto: string; cliente: string; projeto: string | null;
  /** Verdadeiro quando nenhuma IA real participou. Fica gravado no pedido para sempre. */
  simulado: boolean; provedor: string; situacao: SituacaoPedido; entendimento: Entendimento | null; respostas: string[]; passos: Passo[]; memoria: MemoriaUsada[];
  final: Final | null; revisoes: number; tentativas: number; erro: string; consumo: Consumo; eventos: { em: number; texto: string }[];
  /** Quem está executando e até quando. Vencida, outra execução assume. */
  trava: { dono: string; ate: number } | null; criadoEm: number; mudouEm: number;
}
export type ResumoPedido = Pick<Pedido, 'id' | 'texto' | 'cliente' | 'simulado' | 'situacao' | 'criadoEm' | 'mudouEm'> & { feitos: number; total: number };

export const SITUACAO_PEDIDO: Record<SituacaoPedido, string> = { recebido: 'Recebido', pergunta: 'Esperando sua resposta', executando: 'Em andamento', aprovacao: 'Esperando seu sim', revisando: 'Em revisão', pausado: 'Pausado', falha: 'Parou com erro', entregue: 'Entregue', cancelado: 'Cancelado' };
export const SITUACAO_PASSO: Record<SituacaoPasso, string> = { espera: 'Na fila', rodando: 'Fazendo agora', feito: 'Pronto', falhou: 'Com erro', bloqueado: 'Parado por outro erro', cancelado: 'Cancelado' };
export const FEITO_POR: Record<FeitoPor, string> = { simulacao: 'Simulação. Nenhum trabalho foi feito', ia: 'Feito com IA', registro: 'Dados do escritório, sem IA' };
export const TIPOS: Record<TipoPedido, string> = { site: 'Site', landing: 'Landing page', carrossel: 'Carrossel', leads: 'Pesquisa de leads', analise: 'Análise de site', proposta: 'Proposta comercial', campanha: 'Campanha', organizar: 'Organização', outro: 'Outro trabalho' };
export const MAX_PASSOS = 12, MAX_JUNTOS = 3, MAX_TENTATIVAS = 3, MAX_ARQUIVO = 100_000;
export const consumoZero = (): Consumo => ({ chamadas: 0, entrada: 0, saida: 0, custo: 0 });
export const terminou = (p: Pick<Pedido, 'situacao'>) => p.situacao === 'entregue' || p.situacao === 'cancelado';
/** Só estes continuam sozinhos. Os outros esperam uma pessoa. */
export const anda = (p: Pick<Pedido, 'situacao'>) => ['recebido', 'executando', 'revisando'].includes(p.situacao);
export const mesDoPedido = (id: string) => /^p(\d{6})[a-z0-9]{6,30}$/.exec(id)?.[1] ?? null;
export const resumir = (p: Pedido): ResumoPedido => ({ id: p.id, texto: p.texto.slice(0, 200), cliente: p.cliente, simulado: p.simulado, situacao: p.situacao, criadoEm: p.criadoEm, mudouEm: p.mudouEm, feitos: p.passos.filter((x) => x.situacao === 'feito').length, total: p.passos.length });

const obj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const texto = (x: unknown, max: number, campo: string): string => { exige(typeof x === 'string' && x.trim() && x.length <= max, `A IA devolveu "${campo}" vazio ou grande demais.`); return x.trim(); };
const textos = (x: unknown, n: number, max: number, campo: string): string[] => { exige(Array.isArray(x) && x.length <= n, `A IA devolveu "${campo}" fora do formato.`); return x.map((y) => texto(y, max, campo)); };

/** Tudo que vem de um modelo é dado não confiável. Só passa o que o sistema conhece. */
export function conferirEntendimento(x: unknown): Entendimento {
  exige(obj(x), 'A IA não devolveu um entendimento válido.'); exige(typeof x.tipo === 'string' && Object.hasOwn(TIPOS, x.tipo), 'A IA devolveu um tipo de trabalho desconhecido.');
  return { resumo: texto(x.resumo, 2000, 'resumo'), tipo: x.tipo as TipoPedido, perguntas: textos(x.perguntas, 2, 300, 'perguntas'), suposicoes: textos(x.suposicoes, 8, 400, 'suposições') };
}
export function conferirPassos(x: unknown, agora: number): Passo[] {
  exige(Array.isArray(x) && x.length > 0 && x.length <= MAX_PASSOS, 'O plano veio vazio ou grande demais.');
  const l = x.map((y): Passo => {
    exige(obj(y) && typeof y.id === 'string' && /^[a-z0-9-]{1,30}$/.test(y.id), 'O plano tem um passo sem identificação.');
    exige(ehAgente(y.agente) && y.agente !== 'manager', 'O plano cita um agente que não existe.'); exige(y.acao === null || y.acao === undefined || ehAcao(y.acao), 'O plano cita uma ação desconhecida.');
    exige(Array.isArray(y.depende) && y.depende.every((d) => typeof d === 'string'), 'O plano tem uma dependência inválida.');
    return { id: y.id, agente: y.agente, titulo: texto(y.titulo, 140, 'título'), instrucao: texto(y.instrucao, 4000, 'instrução'), depende: [...new Set(y.depende as string[])], situacao: 'espera', tentativas: 0, acao: y.acao ?? null, autorizado: false, correcao: '', resultado: null, erro: '', em: agora };
  });
  const ids = new Set(l.map((p) => p.id)); exige(ids.size === l.length, 'O plano repete um passo.'); exige(l.every((p) => p.depende.every((d) => ids.has(d))), 'O plano depende de um passo que não existe.');
  const vistos = new Set<string>(); for (let n = -1; n !== vistos.size;) { n = vistos.size; for (const p of l) if (p.depende.every((d) => vistos.has(d))) vistos.add(p.id); }
  exige(vistos.size === l.length, 'O plano anda em círculo.'); return l;
}
const TIPOS_ARQUIVO = ['text/html', 'text/markdown', 'text/plain', 'text/csv'];
export function conferirResultado(x: unknown): Resultado {
  exige(obj(x), 'O agente não devolveu um resultado válido.'); const a = x.arquivos ?? []; exige(Array.isArray(a) && a.length <= 3, 'O agente devolveu arquivos demais.');
  return { titulo: texto(x.titulo, 140, 'título'), conteudo: texto(x.conteudo, 20000, 'resultado'), fontes: textos(x.fontes ?? [], 30, 500, 'fontes').filter((f) => /^https?:\/\/\S+$/.test(f)),
    arquivos: a.map((y): ArquivoGerado => { exige(obj(y) && TIPOS_ARQUIVO.includes(y.tipo as string) && typeof y.nome === 'string' && /^[\w-]{1,60}\.(html|md|txt|csv)$/.test(y.nome), 'O agente devolveu um arquivo não permitido.'); return { nome: y.nome, tipo: y.tipo as ArquivoGerado['tipo'], conteudo: texto(y.conteudo, MAX_ARQUIVO, 'arquivo') }; }) };
}
export function conferirRevisao(x: unknown, passos: Passo[]): { passo: string; motivo: string }[] {
  exige(obj(x) && Array.isArray(x.problemas) && x.problemas.length <= MAX_PASSOS, 'A revisão veio fora do formato.'); const ok = new Set(passos.filter((p) => p.situacao === 'feito').map((p) => p.id));
  return x.problemas.map((y) => { exige(obj(y) && typeof y.passo === 'string' && ok.has(y.passo), 'A revisão cita um passo que não existe.'); return { passo: y.passo, motivo: texto(y.motivo, 1000, 'motivo') }; });
}
export interface Lembrete { camada: 'global' | 'cliente' | 'projeto'; titulo: string; conteudo: string }
export function conferirFinal(x: unknown): { final: Final; lembrar: Lembrete[] } {
  exige(obj(x), 'O MANAGER não devolveu uma entrega válida.'); const l = x.lembrar ?? []; exige(Array.isArray(l) && l.length <= 5, 'O MANAGER propôs lembranças demais.');
  return { final: { titulo: texto(x.titulo, 140, 'título'), texto: texto(x.texto, 20000, 'entrega'), pendencias: textos(x.pendencias ?? [], 20, 500, 'pendências') },
    lembrar: l.map((y): Lembrete => { exige(obj(y) && ['global', 'cliente', 'projeto'].includes(y.camada as string), 'O MANAGER propôs uma lembrança inválida.'); return { camada: y.camada as Lembrete['camada'], titulo: texto(y.titulo, 140, 'lembrança'), conteudo: texto(y.conteudo, 4000, 'lembrança') }; }) };
}

/** Passos que dependem dos citados, direta ou indiretamente. */
export function dependentes(passos: Passo[], de: string[]): Set<string> {
  const s = new Set<string>(); for (let n = -1; n !== s.size;) { n = s.size; for (const p of passos) if (p.depende.some((d) => de.includes(d) || s.has(d))) s.add(p.id); } return s;
}
const prontoPara = (p: Pedido, x: Passo) => x.situacao === 'espera' && x.depende.every((d) => p.passos.find((y) => y.id === d)?.situacao === 'feito');
export const livres = (p: Pedido) => p.passos.filter((x) => prontoPara(p, x) && (!x.acao || x.autorizado)).slice(0, MAX_JUNTOS);
export const pedemSim = (p: Pedido) => p.passos.filter((x) => prontoPara(p, x) && x.acao && !x.autorizado);
