import { useState } from 'react';
import { agente, type AgenteId } from '../../dominio/agentes';
import { ACOES, type AcaoSensivel } from '../../dominio/aprovacoes';
import { ehComercial } from '../../dominio/comercial';
import type { DadosTarefa, Operacao } from '../../dominio/operacao';
import { encerrada, esperaPor, porPrioridade, PRIORIDADES, PROXIMOS, STATUS_TAREFA, type Prioridade, type StatusTarefa, type Tarefa } from '../../dominio/tarefas';
import { Campo, data, Erro, itensAgentes, ListaTarefas, nomeAtor, Opcoes, Registros, SinalTarefa, Vazio, Voltar } from '../comum';
import { armazem } from '../dados';
import { criar, useCentral } from '../manager';
import { useConta } from '../nuvem';
import { ir } from '../rotas';
import { Decidir } from './Aprovacoes';
import { EntregasDaMissao } from './Comercial';
import type { T } from '../App';

type Semente = Partial<Pick<Tarefa, 'agente' | 'projeto' | 'origem'>>; let semente: Semente = {};
/** Preenche a próxima tarefa com o contexto de onde a pessoa veio. */
export const semear = (s: Semente) => { semente = s; };

const FILTROS: [string, string, (t: Tarefa) => boolean][] = [['abertas', 'Abertas', (t) => !encerrada(t)], ['concluidas', 'Concluídas', (t) => t.status === 'concluida'], ['canceladas', 'Canceladas', (t) => t.status === 'cancelada']];
export function Tarefas({ o, titulo }: { o: Operacao; titulo: T }) {
  const [f, setF] = useState('abertas'), l = o.tarefas.filter(FILTROS.find((x) => x[0] === f)![2]).sort(f === 'abertas' ? porPrioridade : (a, b) => b.mudouEm - a.mudouEm);
  return (
    <><h1 ref={titulo} tabIndex={-1}>Tarefas</h1><button className="botao largo" onClick={() => { semear({}); ir('nova-tarefa'); }}>Nova tarefa</button>
      <div className="filtros" role="group" aria-label="Filtrar tarefas">{FILTROS.map(([k, t, q]) => <button key={k} aria-pressed={k === f} onClick={() => setF(k)}>{t} <span>{o.tarefas.filter(q).length}</span></button>)}</div>
      {l.length ? <ListaTarefas tarefas={l} /> : <Vazio>{f === 'abertas' ? 'Nenhuma tarefa aberta. Crie a primeira e escolha o responsável.' : 'Nada aqui ainda.'}</Vazio>}</>
  );
}

function Formulario({ o, t, fim }: { o: Operacao; t?: Tarefa; fim(id: string): void }) {
  const [d, setD] = useState<DadosTarefa>(() => (t ? { titulo: t.titulo, descricao: t.descricao, agente: t.agente, projeto: t.projeto, prioridade: t.prioridade } : { titulo: '', descricao: '', agente: semente.agente ?? null, projeto: semente.projeto ?? null, prioridade: 'media' }));
  const [origem] = useState(t ? null : semente.origem ?? null), [acao, setAcao] = useState<AcaoSensivel | ''>(''), [erro, setErro] = useState(''), m = (x: Partial<DadosTarefa>) => { setD({ ...d, ...x }); setErro(''); };
  const enviar = () => { const r = armazem.executar(t ? { tipo: 'editarTarefa', tarefa: t.id, ...d } : { tipo: 'criarTarefa', ...d, acao: acao || null, origem }); if (r.ok) fim(r.id); else setErro(r.erro); };
  return (
    <form className="formulario" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
      {origem && <p className="nota">Parte da solicitação: {o.tarefas.find((x) => x.id === origem)?.titulo}</p>}
      <Campo nome="Título">{(id) => <input id={id} value={d.titulo} maxLength={140} autoComplete="off" onChange={(e) => m({ titulo: e.target.value })} />}</Campo>
      <Campo nome="Descrição">{(id) => <textarea id={id} rows={3} maxLength={20000} value={d.descricao} onChange={(e) => m({ descricao: e.target.value })} />}</Campo>
      <Campo nome="Responsável">{(id) => <Opcoes id={id} valor={d.agente ?? ''} muda={(v) => m({ agente: (v || null) as AgenteId | null })} itens={[['', 'Definir depois'], ...itensAgentes]} />}</Campo>
      <div className="dupla">
        <Campo nome="Prioridade">{(id) => <Opcoes id={id} valor={d.prioridade} muda={(v) => m({ prioridade: v as Prioridade })} itens={Object.entries(PRIORIDADES)} />}</Campo>
        <Campo nome="Projeto">{(id) => <Opcoes id={id} valor={d.projeto ?? ''} muda={(v) => m({ projeto: v || null })} itens={[['', 'Nenhum'], ...o.projetos.filter((p) => p.status !== 'arquivado' || p.id === d.projeto).map((p): [string, string] => [p.id, p.nome])]} />}</Campo>
      </div>
      {!t && <Campo nome="Exige sua aprovação?">{(id) => <Opcoes id={id} valor={acao} muda={(v) => setAcao(v as AcaoSensivel | '')} itens={[['', 'Não, é trabalho interno'], ...Object.entries(ACOES).map(([k, v]): [string, string] => [k, `Sim: ${v.toLowerCase()}`])]} />}</Campo>}
      {t?.acao && <p className="nota">Mudar o título ou a descrição pede uma nova aprovação.</p>}
      {erro && <Erro>{erro}</Erro>}<button className="botao">{t ? 'Salvar alterações' : 'Criar tarefa'}</button>
    </form>
  );
}
export const NovaTarefa = ({ o, titulo }: { o: Operacao; titulo: T }) => <><Voltar para={semente.origem ? `tarefa-${semente.origem}` : semente.projeto ? `projeto-${semente.projeto}` : semente.agente ?? 'tarefas'} texto="Cancelar" /><h1 ref={titulo} tabIndex={-1}>Nova tarefa</h1><Formulario o={o} fim={(id) => ir(`tarefa-${id}`, true)} /></>;

const BOTAO: Record<StatusTarefa, string> = { andamento: 'Começar', concluida: 'Concluir', pendente: 'Voltar para pendente', erro: 'Marcar com erro', cancelada: 'Cancelar tarefa', aprovacao: '' };
export function VerTarefa({ o, t, titulo }: { o: Operacao; t: Tarefa; titulo: T }) {
  const [edita, setEdita] = useState(false), [erro, setErro] = useState(''), [entrega, setEntrega] = useState<{ titulo: string; conteudo: string } | null>(null), [confirma, setConfirma] = useState(false);
  const p = o.projetos.find((x) => x.id === t.projeto), ordem = (x: Tarefa) => Number(/s(\d+)$/.exec(x.pedido ? x.id : '')?.[1] ?? 0), partes = o.tarefas.filter((x) => x.origem === t.id).sort((a, b) => ordem(a) - ordem(b)), depois = esperaPor(t, o.tarefas), mae = o.tarefas.find((x) => x.id === t.origem), aprovacao = o.aprovacoes.find((a) => a.tarefa === t.id && a.situacao === 'pendente');
  const mover = (para: StatusTarefa) => { setConfirma(false); const r = armazem.executar({ tipo: 'moverTarefa', tarefa: t.id, para }); setErro(r.ok ? '' : r.erro); };
  if (edita) return <><button className="voltar" onClick={() => setEdita(false)}>Cancelar edição</button><h1 ref={titulo} tabIndex={-1}>Editar tarefa</h1><Formulario o={o} t={t} fim={() => setEdita(false)} /></>;
  const [principal, ...outros] = PROXIMOS[t.status].filter((s) => s !== 'cancelada');
  return (
    <>
      <Voltar para="tarefas" texto="Tarefas" />
      <h1 ref={titulo} tabIndex={-1}>{t.titulo}</h1>{t.descricao && <p className="descricao livre">{t.descricao}</p>}
      <dl className="ficha">
        <div><dt>Andamento</dt><dd><SinalTarefa s={t.status} />{STATUS_TAREFA[t.status]}</dd></div>
        <div><dt>Responsável</dt><dd>{t.agente ? <button className="elo" onClick={() => ir(t.agente!)}>{agente(t.agente).nome}</button> : 'A definir'}</dd></div>
        <div><dt>Prioridade</dt><dd>{PRIORIDADES[t.prioridade]}</dd></div>
        {p && <div><dt>Projeto</dt><dd><button className="elo" onClick={() => ir(`projeto-${p.id}`)}>{p.nome}</button></dd></div>}
        {mae && <div><dt>Solicitação</dt><dd><button className="elo" onClick={() => ir(`tarefa-${mae.id}`)}>{mae.titulo}</button></dd></div>}
        {t.acao && <div><dt>Ação sensível</dt><dd>{ACOES[t.acao]}</dd></div>}
        {(t.depende?.length ?? 0) > 0 && !encerrada(t) && <div><dt>Depende de</dt><dd>{depois.length ? <span>{depois.map((x) => <button key={x.id} className="elo bloco" onClick={() => ir(`tarefa-${x.id}`)}>{x.titulo}</button>)}</span> : 'Tudo pronto para começar'}</dd></div>}
      </dl>
      {aprovacao && <Decidir a={aprovacao} />}
      {erro && <Erro>{erro}</Erro>}
      <div className="acoes">
        {principal && <button className="botao" onClick={() => mover(principal)}>{encerrada(t) ? 'Reabrir' : t.status === 'erro' ? 'Tentar de novo' : BOTAO[principal]}</button>}
        {outros.map((s) => <button key={s} className="botao vazado" onClick={() => mover(s)}>{BOTAO[s]}</button>)}
        {!encerrada(t) && <button className="botao vazado" onClick={() => setEdita(true)}>Editar</button>}
        {!encerrada(t) && (confirma ? <button className="botao vazado" autoFocus onBlur={() => setConfirma(false)} onClick={() => mover('cancelada')}>Confirmar cancelamento</button> : <button className="botao vazado" onClick={() => setConfirma(true)}>{BOTAO.cancelada}</button>)}
      </div>
      {t.agente === 'manager' && <><h2>Tarefas desta solicitação</h2>{partes.length ? <ListaTarefas tarefas={partes} /> : <Vazio>Ainda não foi dividida.</Vazio>}<PedirPlano t={t} />{!encerrada(t) && <button className="botao vazado largo" onClick={() => { semear({ origem: t.id, projeto: t.projeto }); ir('nova-tarefa'); }}>Criar uma tarefa à mão</button>}</>}
      {ehComercial(t.agente) ? <EntregasDaMissao o={o} t={t} /> : <>
      <h2>Entregas</h2>
      {t.entregas.length ? <ul className="entregas">{t.entregas.map((e) => <li key={e.id}><b>{e.titulo}</b>{e.conteudo && <p>{e.conteudo}</p>}<small>{nomeAtor(e.autor)}, {data(e.em)}</small></li>)}</ul> : <Vazio>Nenhuma entrega registrada.</Vazio>}
      {t.status !== 'cancelada' && (entrega ? (
        <form className="formulario" onSubmit={(e) => { e.preventDefault(); const r = armazem.executar({ tipo: 'registrarEntrega', tarefa: t.id, ...entrega }); if (r.ok) { setEntrega(null); setErro(''); } else setErro(r.erro); }}>
          <Campo nome="Nome da entrega">{(id) => <input id={id} autoFocus maxLength={140} value={entrega.titulo} onChange={(e) => setEntrega({ ...entrega, titulo: e.target.value })} />}</Campo>
          <Campo nome="Texto ou link">{(id) => <textarea id={id} rows={3} maxLength={20000} value={entrega.conteudo} onChange={(e) => setEntrega({ ...entrega, conteudo: e.target.value })} />}</Campo>
          {erro && <Erro>{erro}</Erro>}<div className="acoes"><button className="botao">Guardar entrega</button><button type="button" className="botao vazado" onClick={() => setEntrega(null)}>Cancelar</button></div>
        </form>) : <button className="botao vazado largo" onClick={() => setEntrega({ titulo: '', conteudo: '' })}>Registrar entrega</button>)}</>}
      <h2>Histórico</h2><Registros itens={o.registros.filter((r) => r.tarefa === t.id)} />
    </>
  );
}
/** Leva a solicitação ao planejamento do MANAGER. Pedir de novo abre o mesmo plano. */
function PedirPlano({ t }: { t: Tarefa }) {
  const aberta = useConta().estado === 'aberta', c = useCentral(), [erro, setErro] = useState(''), [indo, setIndo] = useState(false), pedido = t.pedido ?? c.lista.find((p) => p.tarefa === t.id && p.situacao !== 'cancelado')?.id;
  if (!aberta) return encerrada(t) ? null : <p className="nota">Para o MANAGER montar o plano, este aparelho precisa estar em contato com o servidor.</p>;
  if (pedido) return <button className="botao vazado largo" onClick={() => ir(`pedido-${pedido}`)}>Abrir o plano do MANAGER</button>; if (encerrada(t)) return null;
  const pede = async () => { setIndo(true); const r = await criar('', '', '', t.id); setIndo(false); if ('erro' in r) setErro(r.erro); else ir(`pedido-${r.id}`); };
  return <>{erro && <Erro>{erro}</Erro>}<button className="botao largo" disabled={indo} onClick={() => void pede()}>{indo ? 'Enviando' : 'Pedir o plano ao MANAGER'}</button></>;
}
