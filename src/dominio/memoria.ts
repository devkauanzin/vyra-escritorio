import { exige } from './regras';

/** Cinco camadas separadas. Cliente e projeto têm dono, e um nunca aparece no trabalho do outro. */
export type Camada = 'global' | 'cliente' | 'projeto' | 'modelo' | 'historico';
export type SituacaoMemoria = 'proposta' | 'valendo' | 'arquivada';
export interface ArquivoGuardado { nome: string; tipo: string; tamanho: number }
export interface Lembranca {
  id: string; camada: Camada; /** Cliente (nome normalizado) ou projeto (id). Em "modelo" é opcional: vazio serve para todos. */ dono: string | null; donoNome: string; titulo: string; conteudo: string; etiquetas: string[];
  /** Entra em todo pedido da mesma camada e do mesmo dono. */ sempre: boolean; situacao: SituacaoMemoria; versao: number; anteriores: { versao: number; titulo: string; conteudo: string; em: number }[];
  origem: string; arquivo: ArquivoGuardado | null; criadaEm: number; mudouEm: number;
}
export interface DadosLembranca { camada: Camada; dono: string | null; donoNome: string; titulo: string; conteudo: string; etiquetas: string[]; sempre: boolean }
export const CAMADAS: Record<Camada, string> = { global: 'VYRA', cliente: 'Clientes', projeto: 'Projetos', modelo: 'Modelos', historico: 'Decisões' };
export const SITUACAO_MEMORIA: Record<SituacaoMemoria, string> = { proposta: 'Espera sua decisão', valendo: 'Valendo', arquivada: 'Arquivada' };
export const MAX_ITENS = 500, ESPACO = 24_000;
export const ARQUIVOS_ACEITOS: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', html: 'text/html', json: 'application/json' };

const simples = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const chaveCliente = (nome: string) => simples(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const palavras = (t: string) => new Set(simples(t).split(/[^a-z0-9]+/).filter((p) => p.length > 3));

export function conferirLembranca(x: unknown): DadosLembranca {
  exige(!!x && typeof x === 'object', 'Lembrança inválida.'); const d = x as Partial<DadosLembranca>;
  exige(typeof d.camada === 'string' && Object.hasOwn(CAMADAS, d.camada), 'Escolha onde guardar.');
  exige(typeof d.titulo === 'string' && d.titulo.trim() && d.titulo.length <= 140, 'Preencha o título, com até 140 caracteres.'); exige(typeof d.conteudo === 'string' && d.conteudo.length <= 20000, 'O texto está longo demais.');
  exige(Array.isArray(d.etiquetas) && d.etiquetas.length <= 12 && d.etiquetas.every((e) => typeof e === 'string' && e.trim() && e.length <= 40), 'Use até 12 etiquetas curtas.');
  const nome = typeof d.donoNome === 'string' ? d.donoNome.trim().slice(0, 140) : ''; let dono: string | null = null;
  if (d.camada === 'cliente' || (d.camada === 'modelo' && nome)) { dono = chaveCliente(nome); exige(dono, 'Informe o cliente.'); }
  if (d.camada === 'projeto') { exige(typeof d.dono === 'string' && /^[a-z0-9]{6,40}$/.test(d.dono), 'Escolha o projeto.'); dono = d.dono; }
  return { camada: d.camada, dono, donoNome: dono ? nome : '', titulo: d.titulo.trim(), conteudo: d.conteudo.trim(), etiquetas: [...new Set(d.etiquetas.map((e) => simples(e.trim())))], sempre: d.sempre === true };
}

export interface Busca { texto: string; tipo?: string; cliente: string; projeto: string | null }
/** Escolha previsível: primeiro o que vale sempre, depois o que combina com o pedido. Nada de outro cliente ou projeto. */
export function relevantes(itens: Lembranca[], b: Busca, espaco = ESPACO): Lembranca[] {
  const cliente = chaveCliente(b.cliente), alvo = palavras(`${b.texto} ${b.tipo ?? ''}`);
  const cabe = (m: Lembranca) => m.situacao === 'valendo' && (m.camada === 'global' || (m.camada === 'cliente' && !!cliente && m.dono === cliente) || (m.camada === 'projeto' && !!b.projeto && m.dono === b.projeto) || (m.camada === 'modelo' && (m.dono === null || (!!cliente && m.dono === cliente))));
  const nota = (m: Lembranca) => { let n = m.sempre ? 100 : 0; if (m.camada === 'cliente' || m.camada === 'projeto') n += 20; if (b.tipo && m.etiquetas.includes(b.tipo)) n += 30; for (const e of m.etiquetas) if (alvo.has(e)) n += 10; for (const p of palavras(m.titulo)) if (alvo.has(p)) n += 3; return n; };
  let usado = 0; return itens.filter(cabe).map((m) => [nota(m), m] as const).filter(([n]) => n > 0).sort((x, y) => y[0] - x[0] || y[1].mudouEm - x[1].mudouEm).filter(([, m]) => { const t = m.titulo.length + m.conteudo.length; if (usado + t > espaco) return false; usado += t; return true; }).map(([, m]) => m);
}
