import { AGENTES, ehAgente, STATUS_AGENTE } from '../dominio/agentes';
import { ehAcao, SITUACAO_APROVACAO } from '../dominio/aprovacoes';
import { operacaoVazia, type Operacao } from '../dominio/operacao';
import { STATUS_PROJETO } from '../dominio/projetos';
import { PRIORIDADES, STATUS_TAREFA } from '../dominio/tarefas';

type O = Record<string, unknown>;
const obj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);
const txt = (o: O, ...k: string[]) => k.every((y) => typeof o[y] === 'string'), num = (o: O, ...k: string[]) => k.every((y) => Number.isFinite(o[y]));
const de = (m: object, x: unknown) => typeof x === 'string' && Object.hasOwn(m, x), nuloOu = (x: unknown, f: (y: unknown) => boolean) => x === null || f(x), str = (x: unknown) => typeof x === 'string';
const opc = (x: unknown, f: (y: unknown) => boolean) => x === undefined || f(x);
const ator = (x: unknown) => obj(x) && ((x.tipo === 'agente' && ehAgente(x.id)) || ((x.tipo === 'humano' || x.tipo === 'sistema') && str(x.id)));
const lista = (x: unknown, f: (y: O) => boolean) => Array.isArray(x) && x.every((y) => obj(y) && f(y));
const unicos = (x: unknown, k: string) => new Set((x as O[]).map((y) => y[k])).size === (x as O[]).length;

/** Confere dados vindos do aparelho ou de uma cópia de segurança. Devolve null se algo não bate. */
export function validar(x: unknown): Operacao | null {
  if (!obj(x) || x.versao !== 1 || !obj(x.agentes)) return null;
  const ok = lista(x.tarefas, (t) => txt(t, 'id', 'titulo', 'descricao') && num(t, 'criadaEm', 'mudouEm') && nuloOu(t.agente, ehAgente) && nuloOu(t.projeto, str) && nuloOu(t.origem, str) && nuloOu(t.acao, ehAcao) && de(STATUS_TAREFA, t.status) && de(PRIORIDADES, t.prioridade) && lista(t.entregas, (e) => txt(e, 'id', 'titulo', 'conteudo') && num(e, 'em') && ator(e.autor)))
    && lista(x.projetos, (p) => txt(p, 'id', 'nome', 'cliente', 'descricao', 'briefing') && num(p, 'criadoEm', 'mudouEm') && de(STATUS_PROJETO, p.status) && Array.isArray(p.equipe) && p.equipe.every(ehAgente))
    && lista(x.aprovacoes, (a) => txt(a, 'id', 'titulo', 'detalhe') && num(a, 'pedidaEm') && ehAcao(a.acao) && nuloOu(a.tarefa, str) && de(SITUACAO_APROVACAO, a.situacao) && ator(a.pedidaPor) && obj(a.dados) && Object.values(a.dados).every(str) && opc(a.decisao, (d) => obj(d) && ator(d.por) && num(d, 'em') && txt(d, 'nota')))
    && lista(x.registros, (r) => num(r, 'n', 'em') && txt(r, 'tipo', 'texto') && ator(r.ator) && [r.tarefa, r.projeto, r.aprovacao].every((y) => opc(y, str)) && opc(r.agente, ehAgente))
    && unicos(x.tarefas, 'id') && unicos(x.projetos, 'id') && unicos(x.aprovacoes, 'id') && unicos(x.registros, 'n');
  if (!ok) return null;
  const agentes = operacaoVazia(0).agentes;
  for (const a of AGENTES) { const s = x.agentes[a.id]; if (obj(s) && de(STATUS_AGENTE, s.status) && num(s, 'desde') && nuloOu(s.tarefa, str) && opc(s.erro, str)) agentes[a.id] = s as unknown as Operacao['agentes'][typeof a.id]; }
  const { versao, tarefas, projetos, aprovacoes, registros } = x as unknown as Operacao; return { versao, tarefas, projetos, aprovacoes, registros, agentes };
}
