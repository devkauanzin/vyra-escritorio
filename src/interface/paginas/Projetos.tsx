import { useState } from 'react';
import { agente, AGENTES } from '../../dominio/agentes';
import type { DadosProjeto, Operacao } from '../../dominio/operacao';
import { STATUS_PROJETO, type Projeto, type StatusProjeto } from '../../dominio/projetos';
import { encerrada, porPrioridade } from '../../dominio/tarefas';
import { Campo, data, Erro, ListaTarefas, nomeAtor, Opcoes, Registros, Vazio, Voltar } from '../comum';
import { armazem } from '../dados';
import { ir } from '../rotas';
import { semear } from './Tarefas';
import type { T } from '../App';

export function Projetos({ o, titulo }: { o: Operacao; titulo: T }) {
  const ordem = Object.keys(STATUS_PROJETO), l = [...o.projetos].sort((a, b) => ordem.indexOf(a.status) - ordem.indexOf(b.status) || b.mudouEm - a.mudouEm);
  return (
    <><h1 ref={titulo} tabIndex={-1}>Projetos</h1><button className="botao largo" onClick={() => ir('novo-projeto')}>Novo projeto</button>
      {l.length ? <ul className="lista">{l.map((p) => { const n = o.tarefas.filter((t) => t.projeto === p.id && !encerrada(t)).length; return <li key={p.id}><button onClick={() => ir(`projeto-${p.id}`)}><span className="cresce"><b>{p.nome}</b><small>{p.cliente}</small></span><small className="lado">{STATUS_PROJETO[p.status]}<br />{n} {n === 1 ? 'aberta' : 'abertas'}</small></button></li>; })}</ul> : <Vazio>Nenhum projeto ainda. Crie um para juntar briefing, tarefas e entregas de um cliente.</Vazio>}</>
  );
}
function Formulario({ p, fim }: { p?: Projeto; fim(id: string): void }) {
  const [d, setD] = useState<DadosProjeto>(() => (p ? { nome: p.nome, cliente: p.cliente, descricao: p.descricao, briefing: p.briefing, status: p.status, equipe: p.equipe } : { nome: '', cliente: '', descricao: '', briefing: '', status: 'ativo', equipe: [] })), [erro, setErro] = useState('');
  const m = (x: Partial<DadosProjeto>) => { setD({ ...d, ...x }); setErro(''); };
  return (
    <form className="formulario" onSubmit={(e) => { e.preventDefault(); const r = armazem.executar(p ? { tipo: 'editarProjeto', projeto: p.id, ...d } : { tipo: 'criarProjeto', ...d }); if (r.ok) fim(r.id); else setErro(r.erro); }}>
      <Campo nome="Nome do projeto">{(id) => <input id={id} maxLength={140} autoComplete="off" value={d.nome} onChange={(e) => m({ nome: e.target.value })} />}</Campo>
      <Campo nome="Cliente">{(id) => <input id={id} maxLength={140} autoComplete="off" value={d.cliente} onChange={(e) => m({ cliente: e.target.value })} />}</Campo>
      <Campo nome="Descrição">{(id) => <textarea id={id} rows={2} maxLength={20000} value={d.descricao} onChange={(e) => m({ descricao: e.target.value })} />}</Campo>
      <Campo nome="Briefing">{(id) => <textarea id={id} rows={4} maxLength={20000} value={d.briefing} onChange={(e) => m({ briefing: e.target.value })} />}</Campo>
      <Campo nome="Status">{(id) => <Opcoes id={id} valor={d.status} muda={(v) => m({ status: v as StatusProjeto })} itens={Object.entries(STATUS_PROJETO)} />}</Campo>
      <fieldset><legend>Agentes envolvidos</legend>{AGENTES.map((a) => <label key={a.id}><input type="checkbox" checked={d.equipe.includes(a.id)} onChange={(e) => m({ equipe: e.target.checked ? [...d.equipe, a.id] : d.equipe.filter((x) => x !== a.id) })} />{a.nome}</label>)}</fieldset>
      {erro && <Erro>{erro}</Erro>}<button className="botao">{p ? 'Salvar alterações' : 'Criar projeto'}</button>
    </form>
  );
}
export const NovoProjeto = ({ titulo }: { titulo: T }) => <><Voltar para="projetos" texto="Cancelar" /><h1 ref={titulo} tabIndex={-1}>Novo projeto</h1><Formulario fim={(id) => ir(`projeto-${id}`, true)} /></>;

export function VerProjeto({ o, p, titulo }: { o: Operacao; p: Projeto; titulo: T }) {
  const [edita, setEdita] = useState(false), tarefas = o.tarefas.filter((t) => t.projeto === p.id).sort((a, b) => Number(encerrada(a)) - Number(encerrada(b)) || porPrioridade(a, b));
  const equipe = AGENTES.filter((a) => p.equipe.includes(a.id) || tarefas.some((t) => t.agente === a.id)), entregas = tarefas.flatMap((t) => t.entregas.map((e) => ({ ...e, t }))).sort((a, b) => b.em - a.em);
  if (edita) return <><button className="voltar" onClick={() => setEdita(false)}>Cancelar edição</button><h1 ref={titulo} tabIndex={-1}>Editar projeto</h1><Formulario p={p} fim={() => setEdita(false)} /></>;
  return (
    <>
      <Voltar para="projetos" texto="Projetos" /><h1 ref={titulo} tabIndex={-1}>{p.nome}</h1>{p.descricao && <p className="descricao livre">{p.descricao}</p>}
      <dl className="ficha"><div><dt>Cliente</dt><dd>{p.cliente}</dd></div><div><dt>Status</dt><dd>{STATUS_PROJETO[p.status]}</dd></div><div><dt>Agentes</dt><dd>{equipe.length ? equipe.map((a) => agente(a.id).nome).join(', ') : 'A definir'}</dd></div></dl>
      <div className="acoes"><button className="botao" onClick={() => { semear({ projeto: p.id }); ir('nova-tarefa'); }}>Nova tarefa</button><button className="botao vazado" onClick={() => setEdita(true)}>Editar</button></div>
      <h2>Briefing</h2>{p.briefing ? <p className="livre">{p.briefing}</p> : <Vazio>Sem briefing.</Vazio>}
      <h2>Tarefas</h2>{tarefas.length ? <ListaTarefas tarefas={tarefas} /> : <Vazio>Nenhuma tarefa neste projeto.</Vazio>}
      <h2>Entregáveis</h2>{entregas.length ? <ul className="entregas">{entregas.map((e) => <li key={e.id}><button className="elo" onClick={() => ir(`tarefa-${e.t.id}`)}>{e.titulo}</button>{e.conteudo && <p>{e.conteudo}</p>}<small>{nomeAtor(e.autor)}, {data(e.em)}</small></li>)}</ul> : <Vazio>As entregas registradas nas tarefas aparecem aqui.</Vazio>}
      <h2>Histórico</h2><Registros itens={o.registros.filter((r) => r.projeto === p.id)} />
    </>
  );
}
