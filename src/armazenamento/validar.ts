import { AGENTES, ehAgente, STATUS_AGENTE } from '../dominio/agentes';
import { CANAIS, ehComercial, ETAPAS, FORMATOS, NIVEIS, ORIGENS, SITUACOES_LEAD } from '../dominio/comercial';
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
export function validar(bruto: unknown): Operacao | null {
  if (!obj(bruto)) return null; const x: O = bruto.versao === 1 ? { ...bruto, versao: 2, leads: [], mensagens: [], entregas: [], consolidacoes: [], execucoes: [] } : bruto;
  if (x.versao !== 2 || !obj(x.agentes)) return null;
  const ok = lista(x.tarefas, (t) => txt(t, 'id', 'titulo', 'descricao') && num(t, 'criadaEm', 'mudouEm') && nuloOu(t.agente, ehAgente) && nuloOu(t.projeto, str) && nuloOu(t.origem, str) && nuloOu(t.acao, ehAcao) && opc(t.pedido, str) && opc(t.depende, (y) => Array.isArray(y) && y.every(str)) && de(STATUS_TAREFA, t.status) && de(PRIORIDADES, t.prioridade) && lista(t.entregas, (e) => txt(e, 'id', 'titulo', 'conteudo') && num(e, 'em') && ator(e.autor)))
    && lista(x.projetos, (p) => txt(p, 'id', 'nome', 'cliente', 'descricao', 'briefing') && num(p, 'criadoEm', 'mudouEm') && de(STATUS_PROJETO, p.status) && Array.isArray(p.equipe) && p.equipe.every(ehAgente))
    && lista(x.aprovacoes, (a) => txt(a, 'id', 'titulo', 'detalhe') && num(a, 'pedidaEm') && ehAcao(a.acao) && nuloOu(a.tarefa, str) && de(SITUACAO_APROVACAO, a.situacao) && ator(a.pedidaPor) && opc(a.lead, str) && obj(a.dados) && Object.values(a.dados).every(str) && opc(a.decisao, (d) => obj(d) && ator(d.por) && num(d, 'em') && txt(d, 'nota')))
    && lista(x.registros, (r) => num(r, 'n', 'em') && txt(r, 'tipo', 'texto') && ator(r.ator) && [r.tarefa, r.projeto, r.aprovacao, r.lead].every((y) => opc(y, str)) && opc(r.agente, ehAgente))
    && lista(x.leads, (l) => ehComercial(l.agente) && txt(l, 'id', 'nome', 'segmento', 'cidade', 'estado', 'site', 'instagram', 'telefone', 'email', 'necessidade', 'justificativa', 'mensagem', 'observacoes', 'fonte') && de(ORIGENS, l.origem) && de(SITUACOES_LEAD, l.situacao) && nuloOu(l.missao, str) && ator(l.autor) && num(l, 'criadoEm', 'mudouEm', 'pesquisadoEm') && nuloOu(l.conferidoEm, Number.isFinite) && opc(l.whatsapp, str) && opc(l.endereco, str) && opc(l.nivel, (y) => de(NIVEIS, y)) && opc(l.apagado, (y) => y === true) && opc(l.provas, (y) => lista(y, (p) => txt(p, 'campo', 'valor', 'url')))
      && lista(l.oportunidades, (o) => txt(o, 'id', 'titulo', 'proximoPasso') && de(ETAPAS, o.etapa) && num(o, 'em', 'mudouEm'))
      && lista(l.abordagens, (a) => txt(a, 'id', 'destino', 'mensagem', 'aprovacao') && de(CANAIS, a.canal) && num(a, 'em') && ator(a.autor) && opc(a.enviadaEm, Number.isFinite) && opc(a.resposta, (r) => obj(r) && txt(r, 'texto') && num(r, 'em'))))
    && lista(x.mensagens, (m) => ehComercial(m.agente) && txt(m, 'id', 'texto') && num(m, 'em') && ator(m.autor))
    && lista(x.entregas, (e) => ehComercial(e.agente) && txt(e, 'id', 'tarefa', 'missao', 'informacoes', 'observacoes', 'pendencias') && de(FORMATOS, e.formato) && num(e, 'em', 'encontrados', 'qualificados') && ator(e.autor) && nuloOu(e.consolidacao, str) && Array.isArray(e.anexos) && e.anexos.every(str))
    && lista(x.consolidacoes, (c) => txt(c, 'id', 'titulo', 'texto') && num(c, 'em') && ator(c.autor) && Array.isArray(c.entregas) && c.entregas.every(str))
    && lista(x.execucoes, (e) => ehComercial(e.agente) && txt(e, 'id', 'dia') && ['rodando', 'concluida', 'falha'].includes(e.situacao as string) && num(e, 'tentativas', 'inicio') && nuloOu(e.fim, Number.isFinite) && nuloOu(e.erro, str) && [e.leads, e.fontes, e.recusados].every((l) => Array.isArray(l) && l.every(str)) && opc(e.vistos, (l) => Array.isArray(l) && l.every(str)) && opc(e.locais, (l) => lista(l, (y) => txt(y, 'nome') && num(y, 'novos', 'restam') && opc(y.erro, str)))
      && (e.situacao === 'concluida' ? obj(e.contagem) && num(e.contagem, 'pesquisados', 'qualificados', 'descartados', 'novos', 'atualizados', 'repetidos', 'semTelefone') && opc(e.contagem.analisar, Number.isFinite) : e.contagem === null))
    && [x.leads, x.mensagens, x.entregas, x.consolidacoes, x.execucoes].every((l) => unicos(l, 'id')) && unicos(x.tarefas, 'id') && unicos(x.projetos, 'id') && unicos(x.aprovacoes, 'id') && unicos(x.registros, 'n');
  if (!ok) return null;
  const agentes = operacaoVazia(0).agentes;
  for (const a of AGENTES) { const s = x.agentes[a.id]; if (obj(s) && de(STATUS_AGENTE, s.status) && num(s, 'desde') && nuloOu(s.tarefa, str) && opc(s.erro, str)) agentes[a.id] = s as unknown as Operacao['agentes'][typeof a.id]; }
  const { versao, leads, mensagens, entregas, consolidacoes, execucoes, tarefas, projetos, aprovacoes, registros } = x as unknown as Operacao; return { versao, leads, mensagens, entregas, consolidacoes, execucoes, tarefas, projetos, aprovacoes, registros, agentes };
}
