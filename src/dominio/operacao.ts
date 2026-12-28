import { AGENTES, agente, ehAgente, STATUS_AGENTE, type AgenteId, type SituacaoAgente, type StatusAgente } from './agentes';
import { ACOES, ehAcao, type AcaoSensivel, type Aprovacao } from './aprovacoes';
import { pode, type Ator } from './acesso';
import type { Registro } from './auditoria';
import { ehComercial, type Consolidacao, type EntregaMissao, type Lead, type Mensagem } from './comercial';
import { aplicarComercial, type ComandoComercial } from './operacao-comercial';
import { curto, ErroOperacao, exige, longo } from './regras';
import type { Execucao } from './rotina';
import { STATUS_PROJETO, type Projeto, type StatusProjeto } from './projetos';
import { encerrada, PRIORIDADES, PROXIMOS, STATUS_TAREFA, type Prioridade, type StatusTarefa, type Tarefa } from './tarefas';

/** Versão 2: leads, conversas e caixa de entregas. A versão 1 é convertida sem perder nada. */
export interface Operacao { versao: 2; leads: Lead[]; mensagens: Mensagem[]; entregas: EntregaMissao[]; consolidacoes: Consolidacao[]; execucoes: Execucao[]; tarefas: Tarefa[]; projetos: Projeto[]; aprovacoes: Aprovacao[]; registros: Registro[]; agentes: Record<AgenteId, SituacaoAgente> }

export interface DadosTarefa { titulo: string; descricao: string; agente: AgenteId | null; projeto: string | null; prioridade: Prioridade }
/** Uma tarefa de um plano aprovado. O id vem do plano, para a criação poder ser repetida sem duplicar. */
export type ItemDoPlano = Omit<DadosTarefa, 'projeto'> & { id: string; acao: AcaoSensivel | null; depende: string[] };
export interface DadosProjeto { nome: string; cliente: string; descricao: string; briefing: string; status: StatusProjeto; equipe: AgenteId[] }
export type Comando =
  | ComandoComercial
  | ({ tipo: 'criarTarefa'; acao: AcaoSensivel | null; origem?: string | null } & DadosTarefa)
  | { tipo: 'distribuirPlano'; pedido: string; /** Solicitação que recebe as tarefas. Se não existir, é criada com este id. */ solicitacao: string; titulo: string; descricao: string; projeto: string | null; itens: ItemDoPlano[] }
  | ({ tipo: 'editarTarefa'; tarefa: string } & DadosTarefa)
  | { tipo: 'moverTarefa'; tarefa: string; para: StatusTarefa; motivo?: string }
  | { tipo: 'registrarEntrega'; tarefa: string; titulo: string; conteudo: string }
  | ({ tipo: 'criarProjeto' } & DadosProjeto)
  | ({ tipo: 'editarProjeto'; projeto: string } & DadosProjeto)
  | { tipo: 'pedirAprovacao'; tarefa: string | null; acao: AcaoSensivel; titulo: string; detalhe: string; dados: Record<string, string> }
  | { tipo: 'decidirAprovacao'; aprovacao: string; aprovar: boolean; nota: string }
  | { tipo: 'usarAprovacao'; aprovacao: string }
  | { tipo: 'statusAgente'; agente: AgenteId; status: StatusAgente; tarefa: string | null; erro?: string };

export interface Contexto { agora: number; novoId(): string }
export { ErroOperacao };

export const operacaoVazia = (agora: number): Operacao => ({
  versao: 2, leads: [], mensagens: [], entregas: [], consolidacoes: [], execucoes: [], tarefas: [], projetos: [], aprovacoes: [], registros: [],
  agentes: Object.fromEntries(AGENTES.map((a) => [a.id, { status: 'IDLE', desde: agora, tarefa: null }])) as unknown as Operacao['agentes'],
});

/**
 * Única porta de mudança do sistema. É uma função pura: recebe o estado e um comando,
 * devolve o novo estado já com o registro de auditoria. Serve igual no navegador e no servidor.
 */
export function aplicar(o: Operacao, c: Comando, ator: Ator, x: Contexto): { operacao: Operacao; id: string } {
  exige(pode(ator, c.tipo), 'Sem permissão para esta ação.');
  const n: Operacao = { ...o };
  const registra = (tipo: string, texto: string, ref: Partial<Registro> = {}) => { n.registros = [...n.registros, { n: (n.registros.at(-1)?.n ?? 0) + 1, em: x.agora, ator, tipo, texto, ...ref }]; };
  const acharTarefa = (id: string) => { const t = n.tarefas.find((y) => y.id === id); exige(t, 'Tarefa não encontrada.'); return t; };
  const acharProjeto = (id: string) => { const p = n.projetos.find((y) => y.id === id); exige(p, 'Projeto não encontrado.'); return p; };
  const acharAprovacao = (id: string) => { const a = n.aprovacoes.find((y) => y.id === id); exige(a, 'Aprovação não encontrada.'); return a; };
  const poeTarefa = (t: Tarefa) => { n.tarefas = n.tarefas.map((y) => (y.id === t.id ? { ...t, mudouEm: x.agora } : y)); };
  const poeAprovacao = (a: Aprovacao) => { n.aprovacoes = n.aprovacoes.map((y) => (y.id === a.id ? a : y)); };
  const refs = (t: Tarefa): Partial<Registro> => ({ tarefa: t.id, projeto: t.projeto ?? undefined, agente: t.agente ?? undefined });
  const pedir = (t: Tarefa | null, acao: AcaoSensivel, titulo: string, detalhe: string, dados: Record<string, string>, lead?: Lead) => {
    const a: Aprovacao = { id: x.novoId(), acao, titulo, detalhe, tarefa: t?.id ?? null, pedidaPor: ator, pedidaEm: x.agora, situacao: 'pendente', dados, ...(lead ? { lead: lead.id } : {}) };
    n.aprovacoes = [a, ...n.aprovacoes]; registra('aprovacao.pedida', `Aprovação pedida: ${titulo} (${ACOES[acao].toLowerCase()})`, { ...(t ? refs(t) : {}), ...(lead ? { agente: lead.agente, lead: lead.id } : {}), aprovacao: a.id }); return a.id;
  };
  /** O que foi aprovado vale só para aquele conteúdo: mudou ou reabriu, pede de novo. */
  const encerraAprovacoes = (t: Tarefa) => { for (const a of n.aprovacoes) if (a.tarefa === t.id && (a.situacao === 'pendente' || a.situacao === 'aprovada')) poeAprovacao({ ...a, situacao: 'cancelada' }); };
  const pedirDaTarefa = (t: Tarefa) => { encerraAprovacoes(t); return pedir(t, t.acao!, t.titulo, t.descricao, { titulo: t.titulo, descricao: t.descricao }); };
  const donoDa = (t: Tarefa) => exige(ator.tipo !== 'agente' || t.agente === ator.id, 'Um agente só mexe nas próprias tarefas.');
  const dadosTarefa = (d: DadosTarefa): DadosTarefa => {
    exige(d.agente === null || ehAgente(d.agente), 'Responsável desconhecido.'); exige(Object.hasOwn(PRIORIDADES, d.prioridade), 'Prioridade desconhecida.'); if (d.projeto) acharProjeto(d.projeto);
    return { titulo: curto(d.titulo, 'Título'), descricao: longo(d.descricao, 'Descrição'), agente: d.agente, projeto: d.projeto || null, prioridade: d.prioridade };
  };
  const dadosProjeto = (d: DadosProjeto): DadosProjeto => {
    exige(Object.hasOwn(STATUS_PROJETO, d.status), 'Status desconhecido.'); exige(d.equipe.every(ehAgente), 'Agente desconhecido.');
    return { nome: curto(d.nome, 'Nome do projeto'), cliente: curto(d.cliente, 'Cliente'), descricao: longo(d.descricao, 'Descrição'), briefing: longo(d.briefing, 'Briefing'), status: d.status, equipe: [...new Set(d.equipe)] };
  };

  const nasce = (id: string, d: DadosTarefa, acao: AcaoSensivel | null, resto: Partial<Tarefa>) => {
    exige(acao === null || ehAcao(acao), 'Ação desconhecida.');
    const t: Tarefa = { id, ...dadosTarefa(d), acao, origem: null, status: acao ? 'aprovacao' : 'pendente', entregas: [], criadaEm: x.agora, mudouEm: x.agora, ...resto };
    n.tarefas = [t, ...n.tarefas]; registra('tarefa.criada', `Tarefa criada: ${t.titulo}${t.agente ? `, para ${agente(t.agente).nome}` : ''}`, refs(t)); if (t.acao) pedirDaTarefa(t); return t;
  };

  switch (c.tipo) {
    case 'criarTarefa': {
      if (c.origem) acharTarefa(c.origem);
      return { id: nasce(x.novoId(), c, c.acao, { origem: c.origem ?? null }).id, operacao: n };
    }
    /** Cria de uma vez tudo o que ainda falta do plano. O que já existe fica como está, mesmo que uma pessoa tenha mudado. */
    case 'distribuirPlano': {
      const tem = (id: string) => n.tarefas.find((y) => y.id === id), mae = tem(c.solicitacao) ?? nasce(c.solicitacao, { titulo: c.titulo, descricao: c.descricao, agente: 'manager', projeto: c.projeto, prioridade: 'media' }, null, { pedido: c.pedido });
      exige(mae.agente === 'manager', 'As tarefas de um plano só entram numa solicitação ao MANAGER.'); exige(!mae.pedido || mae.pedido === c.pedido, 'Esta solicitação já tem as tarefas de outro plano.');
      const faltam = c.itens.filter((y) => !tem(y.id)); if (!faltam.length) return { operacao: mae.pedido === c.pedido && n.tarefas === o.tarefas ? o : n, id: mae.id };
      exige(!encerrada(mae), 'A solicitação foi encerrada. Reabra-a antes de criar as tarefas.'); if (!mae.pedido) poeTarefa({ ...mae, pedido: c.pedido });
      // de trás para a frente: a lista mostra as mais novas primeiro, e o plano aparece na ordem
      for (const y of faltam.toReversed()) nasce(y.id, { titulo: y.titulo, descricao: y.descricao, agente: y.agente, prioridade: y.prioridade, projeto: c.projeto }, y.acao, { origem: mae.id, pedido: c.pedido, depende: y.depende });
      registra('plano.aprovado', `Plano aprovado por você: ${faltam.length} ${faltam.length === 1 ? 'tarefa criada' : 'tarefas criadas'} em ${mae.titulo}`, refs(mae)); return { operacao: n, id: mae.id };
    }
    case 'editarTarefa': {
      const t = acharTarefa(c.tarefa); exige(!encerrada(t), 'Reabra a tarefa antes de editar.'); const d = dadosTarefa(c), y: Tarefa = { ...t, ...d };
      const mudou = (Object.keys(d) as (keyof DadosTarefa)[]).filter((k) => d[k] !== t[k]); if (!mudou.length) return { operacao: o, id: t.id };
      const refaz = t.acao && (mudou.includes('titulo') || mudou.includes('descricao')); if (refaz) y.status = 'aprovacao';
      poeTarefa(y); const nomes: Record<keyof DadosTarefa, string> = { titulo: 'título', descricao: 'descrição', agente: 'responsável', projeto: 'projeto', prioridade: 'prioridade' };
      registra('tarefa.editada', `Tarefa alterada (${mudou.map((k) => nomes[k]).join(', ')}): ${y.titulo}`, refs(y)); if (refaz) pedirDaTarefa(y);
      return { operacao: n, id: t.id };
    }
    case 'moverTarefa': {
      const t = acharTarefa(c.tarefa); donoDa(t); exige(PROXIMOS[t.status].includes(c.para), `Uma tarefa "${STATUS_TAREFA[t.status].toLowerCase()}" não pode ir para "${STATUS_TAREFA[c.para]?.toLowerCase()}".`);
      exige(ator.tipo === 'humano' || !encerrada(t), 'Só uma pessoa reabre tarefas.');
      const reabriu = encerrada(t) && c.para === 'pendente'; let para = c.para;
      if (t.acao && para === 'concluida') { const a = n.aprovacoes.find((y) => y.tarefa === t.id && y.situacao === 'aprovada'); exige(a, 'Esta tarefa precisa de uma aprovação válida para ser concluída.'); poeAprovacao({ ...a, situacao: 'usada' }); }
      if (t.acao && para === 'cancelada') encerraAprovacoes(t);
      if (t.acao && reabriu) para = 'aprovacao';
      const y = { ...t, status: para }; poeTarefa(y); registra('tarefa.movida', `${reabriu ? 'Tarefa reaberta' : STATUS_TAREFA[para]}: ${t.titulo}${c.motivo?.trim() ? `. Motivo: ${longo(c.motivo, 'Motivo')}` : ''}`, refs(t)); if (t.acao && reabriu) pedirDaTarefa(y);
      return { operacao: n, id: t.id };
    }
    case 'registrarEntrega': {
      const t = acharTarefa(c.tarefa); donoDa(t); exige(t.status !== 'cancelada', 'A tarefa está cancelada.'); exige(!ehComercial(t.agente), 'Missões comerciais são entregues pela Caixa de Entregas.');
      const e = { id: x.novoId(), titulo: curto(c.titulo, 'Título da entrega'), conteudo: longo(c.conteudo, 'Conteúdo'), em: x.agora, autor: ator };
      poeTarefa({ ...t, entregas: [e, ...t.entregas] }); registra('tarefa.entrega', `Entrega registrada: ${e.titulo}`, refs(t)); return { operacao: n, id: e.id };
    }
    case 'criarProjeto': {
      const p: Projeto = { id: x.novoId(), ...dadosProjeto(c), criadoEm: x.agora, mudouEm: x.agora };
      n.projetos = [p, ...n.projetos]; registra('projeto.criado', `Projeto criado: ${p.nome}`, { projeto: p.id }); return { operacao: n, id: p.id };
    }
    case 'editarProjeto': {
      const p = acharProjeto(c.projeto), y: Projeto = { ...p, ...dadosProjeto(c), mudouEm: x.agora }; n.projetos = n.projetos.map((z) => (z.id === p.id ? y : z));
      registra('projeto.editado', p.status === y.status ? `Projeto alterado: ${y.nome}` : `Projeto ${STATUS_PROJETO[y.status].toLowerCase()}: ${y.nome}`, { projeto: p.id }); return { operacao: n, id: p.id };
    }
    case 'pedirAprovacao': {
      exige(ehAcao(c.acao), 'Ação desconhecida.'); const t = c.tarefa ? acharTarefa(c.tarefa) : null; if (t) donoDa(t);
      return { id: pedir(t, c.acao, curto(c.titulo, 'Título'), longo(c.detalhe, 'Detalhe'), { ...c.dados }), operacao: n };
    }
    case 'decidirAprovacao': {
      const a = acharAprovacao(c.aprovacao); exige(a.situacao === 'pendente', 'Esta aprovação já foi decidida.');
      poeAprovacao({ ...a, situacao: c.aprovar ? 'aprovada' : 'recusada', decisao: { por: ator, em: x.agora, nota: longo(c.nota, 'Observação') } });
      const l = n.leads.find((y) => y.id === a.lead), t = a.tarefa ? n.tarefas.find((y) => y.id === a.tarefa) : undefined; if (t?.status === 'aprovacao') poeTarefa({ ...t, status: c.aprovar ? 'pendente' : 'cancelada' });
      registra(c.aprovar ? 'aprovacao.aprovada' : 'aprovacao.recusada', `${c.aprovar ? 'Aprovado' : 'Recusado'}: ${a.titulo}${c.nota.trim() ? `. ${c.nota.trim()}` : ''}`, { ...(t ? refs(t) : {}), ...(l ? { agente: l.agente, lead: l.id } : {}), aprovacao: a.id }); return { operacao: n, id: a.id };
    }
    case 'usarAprovacao': {
      const a = acharAprovacao(c.aprovacao); exige(a.situacao === 'aprovada', 'A ação não tem uma aprovação válida.'); poeAprovacao({ ...a, situacao: 'usada' });
      registra('aprovacao.usada', `Autorização usada: ${a.titulo}`, { aprovacao: a.id, tarefa: a.tarefa ?? undefined }); return { operacao: n, id: a.id };
    }
    case 'statusAgente': {
      exige(ehAgente(c.agente), 'Agente desconhecido.'); n.agentes = { ...n.agentes, [c.agente]: { status: c.status, desde: x.agora, tarefa: c.tarefa, ...(c.erro ? { erro: c.erro } : {}) } };
      registra('agente.status', `${agente(c.agente).nome}: ${STATUS_AGENTE[c.status].toLowerCase()}${c.erro ? `. ${c.erro}` : ''}`, { agente: c.agente, tarefa: c.tarefa ?? undefined }); return { operacao: n, id: c.agente };
    }
    default: return { id: aplicarComercial(n, c, ator, x, { registra, acharTarefa, pedir: (acao, titulo, detalhe, dados, lead) => pedir(null, acao, titulo, detalhe, dados, lead) }), operacao: n };
  }
}

export const resumo = (o: Operacao) => ({
  agentes: AGENTES.length,
  trabalhando: AGENTES.filter((a) => o.agentes[a.id].status === 'WORKING').length,
  pendentes: o.tarefas.filter((t) => !encerrada(t)).length,
  concluidas: o.tarefas.filter((t) => t.status === 'concluida').length,
  projetos: o.projetos.filter((p) => p.status === 'ativo').length,
  aprovacoes: o.aprovacoes.filter((a) => a.situacao === 'pendente').length,
});
