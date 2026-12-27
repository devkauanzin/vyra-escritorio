import { COMERCIAIS, ehComercial, type ComercialId } from '../dominio/comercial';
import { operacaoVazia, type Operacao } from '../dominio/operacao';
import type { Aprovacao } from '../dominio/aprovacoes';

/** No servidor, cada agente comercial tem o próprio arquivo. O resto do escritório fica na central. */
export type BaseId = 'central' | ComercialId;
export const BASES: BaseId[] = ['central', ...COMERCIAIS];
const LISTAS = ['leads', 'mensagens', 'entregas', 'consolidacoes', 'execucoes', 'tarefas', 'projetos', 'aprovacoes', 'registros'] as const;
export type Parte = Pick<Operacao, (typeof LISTAS)[number]> & { agentes?: Operacao['agentes'] };
export type Partes = Partial<Record<BaseId, Parte>>;

type Dona = (lista: (typeof LISTAS)[number], x: never) => BaseId;
const de = (id: unknown): BaseId => (ehComercial(id) ? id : 'central');
function dona(o: Pick<Operacao, 'leads' | 'tarefas'>): Dona {
  const lead = new Map(o.leads.map((l) => [l.id, l.agente])), tarefa = new Map(o.tarefas.map((t) => [t.id, t.agente]));
  return (lista, x: { agente?: unknown } & Partial<Aprovacao>) => (lista === 'consolidacoes' || lista === 'projetos' ? 'central' : lista === 'aprovacoes' ? de(x.lead ? lead.get(x.lead) : tarefa.get(x.tarefa ?? '')) : de(x.agente));
}
export function separar(o: Operacao): Record<BaseId, Parte> {
  const d = dona(o), parte = (b: BaseId) => Object.fromEntries(LISTAS.map((k) => [k, (o[k] as never[]).filter((x) => d(k, x) === b)])) as unknown as Parte;
  return { central: { ...parte('central'), agentes: o.agentes }, 'vyra-prospect': parte('vyra-prospect'), 'vyra-studio-prospect': parte('vyra-studio-prospect') };
}
/**
 * Junta os arquivos numa operação só, para a tela e para as regras. Uma gravação que mexe em dois arquivos
 * pode parar no meio: por isso a cópia mais nova vence e a marca de consolidação é refeita aqui.
 */
export function juntar(p: Partes): Operacao {
  const o = operacaoVazia(0), partes = BASES.flatMap((b) => (p[b] ? [[b, p[b]] as const] : []));
  const unir = <T extends { id: string }>(k: 'tarefas' | 'leads' | 'mensagens' | 'entregas' | 'consolidacoes' | 'execucoes' | 'projetos', idade: (x: T) => number) => { const m = new Map<string, T>(); for (const [, x] of partes) for (const y of x[k] as unknown as T[]) { const z = m.get(y.id); if (!z || idade(y) > idade(z)) m.set(y.id, y); } return [...m.values()].sort((a, b) => idade(b) - idade(a)); };
  const nasceu = (k: string) => (x: object) => (x as Record<string, number>)[k];
  // primeiro escolhe a cópia mais nova, depois volta à ordem de criação
  o.tarefas = unir<Operacao['tarefas'][number]>('tarefas', nasceu('mudouEm')).sort((a, b) => b.criadaEm - a.criadaEm); o.leads = unir<Operacao['leads'][number]>('leads', nasceu('mudouEm')).sort((a, b) => b.criadoEm - a.criadoEm); o.projetos = unir<Operacao['projetos'][number]>('projetos', nasceu('mudouEm')).sort((a, b) => b.criadoEm - a.criadoEm);
  o.mensagens = unir<Operacao['mensagens'][number]>('mensagens', nasceu('em')).reverse(); o.consolidacoes = unir<Operacao['consolidacoes'][number]>('consolidacoes', nasceu('em')); o.execucoes = unir<Operacao['execucoes'][number]>('execucoes', nasceu('inicio'));
  o.entregas = unir<Operacao['entregas'][number]>('entregas', nasceu('em')).map((e) => ({ ...e, consolidacao: o.consolidacoes.find((c) => c.entregas.includes(e.id))?.id ?? null }));
  const d = dona(o), ap = new Map<string, Aprovacao>(); for (const [b, x] of partes) for (const a of x.aprovacoes) if (!ap.has(a.id) || d('aprovacoes', a as never) === b) ap.set(a.id, a); o.aprovacoes = [...ap.values()].sort((a, b) => b.pedidaEm - a.pedidaEm);
  o.registros = partes.flatMap(([, x]) => x.registros).sort((a, b) => a.em - b.em || a.n - b.n).map((r, i) => ({ ...r, n: i + 1 }));
  if (p.central?.agentes) o.agentes = p.central.agentes; return o;
}
/** Soma os dados de um aparelho aos do servidor. Nada é apagado: no mesmo item, vale o do servidor. */
export function somar(base: Operacao, x: Operacao): Operacao {
  const falta = <T extends { id: string }>(a: T[], b: T[]) => [...a, ...b.filter((y) => !a.some((z) => z.id === y.id))], chave = (r: Operacao['registros'][number]) => `${r.em}|${r.tipo}|${r.texto}|${r.lead ?? ''}`, tem = new Set(base.registros.map(chave)), apagados = new Set(base.leads.filter((l) => l.apagado).map((l) => l.id));
  const execucoes = [...base.execucoes, ...x.execucoes.filter((e) => !base.execucoes.some((y) => y.id === e.id || (y.agente === e.agente && y.dia === e.dia)))];
  const novo: Operacao = { ...base, execucoes, tarefas: falta(base.tarefas, x.tarefas), projetos: falta(base.projetos, x.projetos), leads: falta(base.leads, x.leads), aprovacoes: falta(base.aprovacoes, x.aprovacoes), mensagens: falta(base.mensagens, x.mensagens), entregas: falta(base.entregas, x.entregas), consolidacoes: falta(base.consolidacoes, x.consolidacoes),
    registros: [...base.registros, ...x.registros.filter((r) => !tem.has(chave(r)) && !apagados.has(r.lead ?? ''))] };
  return juntar(separar(novo));
}
