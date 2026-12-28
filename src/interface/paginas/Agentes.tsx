import { useEffect, useState } from 'react';
import { solicitacao } from '../../armazenamento/armazem';
import { agente, AGENTES, agentesDo, disponibilidade, DISPONIBILIDADE, setor, STATUS_AGENTE, type AgenteId, type SetorId } from '../../dominio/agentes';
import { ehComercial } from '../../dominio/comercial';
import type { Operacao } from '../../dominio/operacao';
import { encerrada, porPrioridade } from '../../dominio/tarefas';
import { Erro, ListaTarefas, Registros, Sinal, textoGestual, Vazio, Voltar } from '../comum';
import { armazem, conectado, gestual, pesquisando } from '../dados';
import { carregar, criar, useCentral } from '../manager';
import { useConta } from '../nuvem';
import { ir } from '../rotas';
import { Pesquisa } from './Conta';
import { Coordenacao, PerfilComercial } from './Comercial';
import { semear } from './Tarefas';
import type { T } from '../App';

const Lista = ({ o, ids }: { o: Operacao; ids: AgenteId[] }) => (
  <ul className="lista">{ids.map(agente).map((a) => { const n = o.tarefas.filter((t) => t.agente === a.id && !encerrada(t)).length, g = gestual(o, a.id); return (
    <li key={a.id}><button onClick={() => ir(a.id)}><Sinal e={g} /><span className="cresce"><b>{a.nome}</b><small>{a.especialidade}</small></span><small className="lado">{n ? `${n} ${n === 1 ? 'tarefa' : 'tarefas'}` : ''}<i className="oculto">{textoGestual(g)}</i></small></button></li>); })}</ul>);

export const Agentes = ({ o, titulo }: { o: Operacao; titulo: T }) => { const n = AGENTES.filter((a) => conectado(a.id)).length; return (
  <><h1 ref={titulo} tabIndex={-1}>Agentes</h1><p className="descricao">{n ? `${n} de ${AGENTES.length} ligados a uma IA.` : 'A equipe está definida. Nenhum agente está ligado a uma IA ainda.'}</p><Lista o={o} ids={AGENTES.map((a) => a.id)} /></>); };

export const VerSetor = ({ o, id, titulo }: { o: Operacao; id: SetorId; titulo: T }) => (
  <><Voltar para="" texto="Escritório" /><h1 ref={titulo} tabIndex={-1}>{setor(id).nome}</h1><p className="descricao">{setor(id).descricao}</p><Lista o={o} ids={agentesDo(id).map((a) => a.id)} /></>);

export function VerAgente({ o, id, titulo }: { o: Operacao; id: AgenteId; titulo: T }) {
  const central = useCentral(), aberta = useConta().estado === 'aberta'; useEffect(() => { if (id === 'manager' && aberta) void carregar(); }, [id, aberta]);
  const a = agente(id), s = o.agentes[id], liga = conectado(id) || (id === 'manager' && aberta && central.carregada && !!central.provedor && !central.simulado), minhas = o.tarefas.filter((t) => t.agente === id), abertas = minhas.filter((t) => !encerrada(t)).sort(porPrioridade), feitas = minhas.filter(encerrada), atual = liga && s.tarefa ? o.tarefas.find((t) => t.id === s.tarefa) : null;
  return (
    <>
      <Voltar para={a.setor} texto={setor(a.setor).nome} />
      <h1 ref={titulo} tabIndex={-1}>{a.nome}</h1><p className="descricao">{a.especialidade}. {a.descricao}</p>
      {id === 'manager' && <><button className="botao vazado largo" onClick={() => ir('central')}>Abrir a Central de Comando</button><Solicitar /><Coordenacao o={o} /></>}{ehComercial(id) && <><PerfilComercial o={o} id={id} /><Pesquisa o={o} id={id} /></>}
      <dl className="ficha">
        <div><dt>IA</dt><dd>{liga ? 'Conectada' : 'Não conectada'}</dd></div>
        <div><dt>Status</dt><dd><Sinal e={gestual(o, id)} />{pesquisando(o, id) ? 'Pesquisando agora' : STATUS_AGENTE[s.status]}</dd></div>
        <div><dt>Disponibilidade</dt><dd>{DISPONIBILIDADE[disponibilidade(s, liga)]}</dd></div>
        <div><dt>Identificador</dt><dd>{a.id}</dd></div>
        {atual && <div><dt>Agora</dt><dd>{atual.titulo}</dd></div>}{s.erro && <div><dt>Erro</dt><dd>{s.erro}</dd></div>}
      </dl>
      <h2>Tarefas</h2>{abertas.length ? <ListaTarefas tarefas={abertas} semAgente /> : <Vazio>Nenhuma tarefa aberta.</Vazio>}
      {id !== 'manager' && !ehComercial(id) && <button className="botao vazado largo" onClick={() => { semear({ agente: id }); ir('nova-tarefa'); }}>Nova tarefa para {a.nome}</button>}
      {feitas.length > 0 && <><h2>Encerradas</h2><ListaTarefas tarefas={feitas} semAgente /></>}
      <h2>Histórico</h2><Registros itens={o.registros.filter((r) => r.agente === id || (r.ator.tipo === 'agente' && r.ator.id === id))} />
    </>
  );
}
let rascunho = '';
function Solicitar() {
  const [texto, setTexto] = useState(rascunho), [aviso, setAviso] = useState(''), [erro, setErro] = useState('');
  const muda = (t: string) => { rascunho = t; setTexto(t); setErro(''); };
  const aberta = useConta().estado === 'aberta', [indo, setIndo] = useState(false);
  const enviar = async () => {
    if (!texto.trim()) { setErro('Escreva a solicitação antes de enviar.'); return; }
    if (aberta) { setIndo(true); const r = await criar(texto, '', ''); setIndo(false); if ('erro' in r) { setErro(r.erro); return; } rascunho = ''; ir(`pedido-${r.id}`); return; }
    const r = armazem.executar(solicitacao(texto)); if (!r.ok) { setErro(r.erro); return; } muda(''); setAviso('Solicitação guardada neste aparelho. O MANAGER monta o plano quando houver contato com o servidor.');
  };
  return (
    <form className="formulario" onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
      <div className="campo"><label htmlFor="pedido">Nova solicitação</label><textarea id="pedido" rows={2} maxLength={4000} value={texto} placeholder="Ex.: site novo para uma clínica" onChange={(e) => { muda(e.target.value); setAviso(''); }} /></div>
      {erro && <Erro>{erro}</Erro>}<button className="botao" disabled={indo}>{indo ? 'Enviando' : 'Enviar solicitação'}</button><p className="retorno" role="status">{aviso}</p>
    </form>
  );
}
