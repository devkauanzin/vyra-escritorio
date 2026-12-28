import { useEffect, useState } from 'react';
import { agente } from '../../dominio/agentes';
import { ACOES } from '../../dominio/aprovacoes';
import { ehComercial } from '../../dominio/comercial';
import type { Operacao } from '../../dominio/operacao';
import { ESTAGIO, estagioDo, FEITO_POR, idDaTarefa, pedemSim, SITUACAO_PASSO, SITUACAO_PEDIDO, terminou, TIPOS, type ArquivoGerado, type Passo, type Pedido, type ResumoPedido, type SituacaoPasso, type SituacaoPedido } from '../../dominio/pedidos';
import { PRIORIDADES, STATUS_TAREFA, type Tarefa } from '../../dominio/tarefas';
import { Campo, data, Erro, Forma, Links, Opcoes, Vazio, Voltar } from '../comum';
import { abrir, agir, carregar, criar, emBase64, lembrar, salvarNoAparelho, useCentral } from '../manager';
import { useConta } from '../nuvem';
import { ir } from '../rotas';
import { DecidirPlano } from './Plano';
import type { T } from '../App';

const DO_PEDIDO: Record<SituacaoPedido, string> = { recebido: 'vazio', pergunta: 'losango', plano: 'losango', distribuindo: 'metade', distribuido: 'vazio', executando: 'metade', aprovacao: 'losango', revisando: 'metade', pausado: 'traco', falha: 'xis', entregue: 'certo', cancelado: 'traco' };
const DO_PASSO: Record<SituacaoPasso, string> = { espera: 'vazio', rodando: 'metade', feito: 'certo', falhou: 'xis', bloqueado: 'traco', cancelado: 'traco' };
const primeira = (t: string) => { const l = t.split('\n')[0]; return l.length > 90 ? `${l.slice(0, 89).trimEnd()}…` : l; }, plural = (n: number, a: string, b: string) => `${n} ${n === 1 ? a : b}`;
const dolar = (n: number) => `US$ ${n.toFixed(2).replace('.', ',')}`;
const feitoPor = (p: Pedido, s: Passo) => FEITO_POR[s.resultado!.feitoPor ?? (p.simulado ? 'simulacao' : 'ia')];

const Lista = ({ l }: { l: ResumoPedido[] }) => <ul className="lista">{l.map((p) => <li key={p.id}><button onClick={() => ir(`pedido-${p.id}`)}><Forma f={DO_PEDIDO[p.situacao]} /><span className="cresce"><b>{primeira(p.texto)}</b><small>{[SITUACAO_PEDIDO[p.situacao], p.total > 0 && plural(p.total, 'tarefa', 'tarefas'), p.simulado && 'sem IA', p.cliente].filter(Boolean).join(', ')}</small></span></button></li>)}</ul>;

let rascunho = { texto: '', cliente: '', projeto: '' };
export function Central({ o, titulo }: { o: Operacao; titulo: T }) {
  const c = useCentral(), conta = useConta(), [d, setD] = useState(rascunho), [erro, setErro] = useState(''), [indo, setIndo] = useState(false), aberta = conta.estado === 'aberta';
  useEffect(() => { if (aberta) void carregar(); }, [aberta]); const m = (x: Partial<typeof d>) => { rascunho = { ...d, ...x }; setD(rascunho); setErro(''); };
  const clientes = [...new Set([...o.projetos.map((p) => p.cliente), ...c.lista.map((p) => p.cliente)].filter(Boolean))].sort();
  const enviar = async () => { if (!d.texto.trim()) { setErro('Escreva o que você precisa.'); return; } setIndo(true); const r = await criar(d.texto, d.cliente, d.projeto); setIndo(false); if ('erro' in r) { setErro(r.erro); return; } rascunho = { texto: '', cliente: '', projeto: '' }; ir(`pedido-${r.id}`); };
  const grupos: [string, ResumoPedido[]][] = [['Esperando você', c.lista.filter((p) => ['pergunta', 'plano', 'aprovacao', 'falha', 'pausado'].includes(p.situacao))], ['Em andamento', c.lista.filter((p) => ['recebido', 'distribuindo', 'executando', 'revisando'].includes(p.situacao))], ['Tarefas criadas', c.lista.filter((p) => p.situacao === 'distribuido')], ['Terminados', c.lista.filter(terminou)]];
  return (
    <><Voltar para="" texto="Escritório" /><h1 ref={titulo} tabIndex={-1}>Central de Comando</h1><p className="descricao">Diga o que precisa. O MANAGER monta o plano e divide entre a equipe. Você aprova, e as tarefas são criadas.</p>
      {!aberta && <><p className="nota">{conta.estado === 'verificando' ? 'Procurando o servidor.' : 'A Central funciona no servidor, e este aparelho está sem contato com ele.'}</p>{conta.estado === 'local' && <button className="botao vazado" onClick={() => ir('manager')}>Guardar uma solicitação neste aparelho</button>}</>}
      {aberta && <>
        {c.carregada && c.simulado && <p className="simulacao"><b>Nenhuma IA ligada.</b> O plano é montado por regras fixas, que reconhecem palavras do pedido. Confira antes de aprovar.</p>}{c.erro && <Erro>{c.erro}</Erro>}
        <form className="formulario" onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
          <Campo nome="O que você precisa?">{(id) => <textarea id={id} rows={4} maxLength={8000} value={d.texto} placeholder="Ex.: uma landing page para uma clínica" onChange={(e) => m({ texto: e.target.value })} />}</Campo>
          <div className="dupla"><Campo nome="Cliente">{(id) => <><input id={id} list="clientes" value={d.cliente} maxLength={140} autoComplete="off" placeholder="Opcional" onChange={(e) => m({ cliente: e.target.value })} /><datalist id="clientes">{clientes.map((x) => <option key={x} value={x} />)}</datalist></>}</Campo>
            <Campo nome="Projeto">{(id) => <Opcoes id={id} valor={d.projeto} muda={(v) => m({ projeto: v, cliente: o.projetos.find((p) => p.id === v)?.cliente || d.cliente })} itens={[['', 'Nenhum'], ...o.projetos.filter((p) => p.status !== 'arquivado').map((p): [string, string] => [p.id, p.nome])]} />}</Campo></div>
          {erro && <Erro>{erro}</Erro>}<button className="botao" disabled={indo}>{indo ? 'Enviando' : 'Enviar ao MANAGER'}</button>
        </form>
        {grupos.map(([t, l]) => l.length > 0 && <section key={t} aria-label={t}><h2>{t}</h2><Lista l={l} /></section>)}
        {c.carregada && !c.lista.length && <Vazio>Nenhum pedido neste mês.</Vazio>}{!c.carregada && <Vazio>Carregando.</Vazio>}
        {c.carregada && <div className="acoes topo"><button className="botao vazado" onClick={() => ir('memoria')}>Memória e arquivos</button>{c.anterior && <button className="botao vazado" onClick={() => void carregar(c.anterior)}>Ver {new Date(`${c.anterior}-15`).toLocaleDateString('pt-BR', { month: 'long' })}</button>}</div>}
        {c.carregada && !c.simulado && c.tetos && <p className="nota">Gasto com IA em {c.mes.split('-').reverse().join('/')}: {dolar(c.gastoMes)}. Teto do mês: {dolar(c.tetos.mes)}.</p>}
      </>}</>
  );
}

export function VerPedido({ o, id, titulo }: { o: Operacao; id: string; titulo: T }) {
  const c = useCentral(), conta = useConta(), p = c.pedidos[id], [erro, setErro] = useState(''), [resposta, setResposta] = useState(''), [confirma, setConfirma] = useState(false), [ocupado, setOcupado] = useState(false), [edita, setEdita] = useState(false), aberta = conta.estado === 'aberta';
  useEffect(() => { if (aberta) void abrir(id).then(setErro); }, [aberta, id]);
  if (!p) return <><Voltar para="central" texto="Central de Comando" /><h1 ref={titulo} tabIndex={-1}>Pedido</h1>{erro ? <Erro>{erro}</Erro> : <Vazio>{aberta ? 'Carregando.' : 'Este pedido está no servidor, e o aparelho está sem contato com ele.'}</Vazio>}</>;
  const faz = async (acao: Parameters<typeof agir>[1], x?: object) => { setOcupado(true); setConfirma(false); const e = await agir(id, acao, x); setErro(e); setOcupado(false); return !e; };
  const tarefaDe = (n: number) => o.tarefas.find((t) => t.id === idDaTarefa(p.id, n)), mae = o.tarefas.find((t) => t.id === p.tarefa), jaTinha = mae && !p.distribuido ? o.tarefas.filter((t) => t.origem === mae.id && !t.pedido && t.status !== 'cancelada').length : 0, sim = pedemSim(p), projeto = o.projetos.find((x) => x.id === p.projeto), feitos = p.passos.filter((s) => s.situacao === 'feito').length;
  return (
    <><Voltar para="central" texto="Central de Comando" /><h1 ref={titulo} tabIndex={-1}>{primeira(p.texto)}</h1>
      {p.simulado && (p.passos.some((s) => s.resultado) ? <p className="simulacao"><b>Execução simulada.</b> Nenhuma IA participou, e nenhum trabalho foi feito.</p> : <p className="simulacao"><b>Sem IA.</b> Este plano foi montado por regras fixas, que reconhecem palavras do pedido.</p>)}
      {p.texto !== primeira(p.texto) && <p className="descricao livre">{p.texto}</p>}
      <dl className="ficha"><div><dt>Situação</dt><dd role="status"><Forma f={DO_PEDIDO[p.situacao]} />{SITUACAO_PEDIDO[p.situacao]}</dd></div>{p.passos.length > 0 && <div><dt>{p.simulado ? 'Plano' : 'Plano gerado por IA'}</dt><dd>{plural(p.passos.length, 'tarefa', 'tarefas')}</dd></div>}{feitos > 0 && <div><dt>{p.simulado ? 'Passos simulados' : 'Passos feitos'}</dt><dd>{feitos} de {p.passos.length}</dd></div>}
        {mae && <div><dt>Solicitação</dt><dd><button className="elo" onClick={() => ir(`tarefa-${mae.id}`)}>{mae.titulo}</button></dd></div>}
        {p.cliente && <div><dt>Cliente</dt><dd>{p.cliente}</dd></div>}{projeto && <div><dt>Projeto</dt><dd><button className="elo" onClick={() => ir(`projeto-${projeto.id}`)}>{projeto.nome}</button></dd></div>}{!p.simulado && <div><dt>Gasto</dt><dd>{dolar(p.consumo.custo)}</dd></div>}</dl>
      {(erro || c.erro) && <Erro>{erro || c.erro}</Erro>}{p.erro && <Erro>{p.erro}</Erro>}
      {(p.situacao === 'falha' || p.situacao === 'pausado') && <div className="acoes"><button className="botao" disabled={ocupado} onClick={() => void faz('retomar')}>Continuar de onde parou</button></div>}
      {p.situacao === 'pergunta' && <form className="decisao" onSubmit={async (e) => { e.preventDefault(); if (await faz('responder', { texto: resposta })) setResposta(''); }}><ul className="topicos">{p.entendimento!.perguntas.map((q) => <li key={q}>{q}</li>)}</ul><Campo nome="Sua resposta">{(k) => <input id={k} value={resposta} maxLength={4000} autoComplete="off" onChange={(e) => setResposta(e.target.value)} />}</Campo><div className="acoes"><button className="botao" disabled={ocupado}>Responder</button></div></form>}
      {p.situacao === 'plano' && jaTinha > 0 && <p className="nota">Esta solicitação já tem {plural(jaTinha, 'tarefa criada', 'tarefas criadas')} por você. Confira se o plano não repete.</p>}
      {p.situacao === 'plano' && <DecidirPlano key={p.versao} p={p} edita={edita} setEdita={setEdita} />}
      {p.situacao === 'distribuido' && <section className="decisao" aria-label="Tarefas criadas"><p>{plural(p.passos.length, 'tarefa foi criada', 'tarefas foram criadas')} no escritório, e nenhum trabalho foi feito ainda. {p.simulado ? 'Quem faz é uma pessoa, por enquanto.' : 'Você decide quem faz: uma pessoa ou a IA.'}</p><div className="acoes"><button className="botao" onClick={() => ir(`tarefa-${p.tarefa}`)}>Ver as tarefas</button><button className="botao vazado" disabled={ocupado} onClick={() => void faz('iniciar')}>{p.simulado ? 'Simular a execução' : 'Pedir à IA que escreva as entregas'}</button></div></section>}
      {p.situacao === 'aprovacao' && sim.map((s) => <section key={s.id} className="decisao" aria-label={`Decidir: ${s.titulo}`}><div><b>{s.titulo}</b><small>{agente(s.agente).nome}. {ACOES[s.acao!]}.</small></div><p>O sim libera só a preparação. O MANAGER não publica, não envia e não gasta: essa parte continua com você.</p><div className="acoes"><button className="botao" disabled={ocupado} onClick={() => void faz('autorizar', { passo: s.id, sim: true })}>Autorizar</button><button className="botao vazado" disabled={ocupado} onClick={() => void faz('autorizar', { passo: s.id, sim: false })}>Não fazer</button></div></section>)}

      {p.final && <section aria-label="Entrega"><h2>{p.final.titulo}</h2><p className="livre">{p.final.texto}</p>{p.final.pendencias.length > 0 && <><h2>Pendências</h2><ul className="topicos">{p.final.pendencias.map((x, i) => <li key={i}>{x}</li>)}</ul></>}</section>}
      {p.entendimento && <section aria-label="Entendimento"><h2>O que o MANAGER entendeu</h2><p className="livre">{p.entendimento.resumo}</p><small>Tipo: {TIPOS[p.entendimento.tipo].toLowerCase()}</small>{p.entendimento.suposicoes.length > 0 && <ul className="topicos suposto">{p.entendimento.suposicoes.map((x, i) => <li key={i}>{x}</li>)}</ul>}{p.respostas.map((r, i) => <p key={i} className="nota">Você respondeu: {r}</p>)}</section>}
      {p.passos.length > 0 && !(edita && p.situacao === 'plano') && <section aria-label="Plano"><h2>Plano de execução</h2><p className="nota">{p.simulado ? ESTAGIO['plano-regras'] : ESTAGIO['plano-ia']}</p><ol className="passos">{p.passos.map((s, n) => <VerPasso key={s.id} p={p} s={s} n={n + 1} t={tarefaDe(n)} ocupado={ocupado} corrigir={(texto) => faz('corrigir', { passo: s.id, texto })} />)}</ol></section>}
      {p.distribuido && p.situacao !== 'distribuido' && <button className="botao vazado largo" onClick={() => ir(`tarefa-${p.tarefa}`)}>Ver as tarefas desta solicitação</button>}
      {p.memoria.length > 0 && <details><summary>Memória usada</summary><ul className="links">{p.memoria.map((m) => <li key={m.id}><button className="elo" onClick={() => ir(`lembranca-${m.id}`)}>{m.titulo}</button></li>)}</ul></details>}
      <details><summary>Histórico do pedido</summary><ol className="registros">{p.eventos.toReversed().map((e, i) => <li key={i}><p>{e.texto}</p><small>{data(e.em)}</small></li>)}</ol></details>
      {!terminou(p) && !['distribuindo', 'distribuido'].includes(p.situacao) && !edita && <div className="acoes topo">{confirma ? <button className="botao vazado" autoFocus onBlur={() => setConfirma(false)} onClick={() => void faz('cancelar')}>{p.distribuido ? 'Confirmar parada' : 'Confirmar cancelamento'}</button> : <button className="botao vazado" onClick={() => setConfirma(true)}>{p.distribuido ? 'Parar a execução' : 'Cancelar pedido'}</button>}</div>}</>
  );
}

function VerPasso({ p, s, n, t, ocupado, corrigir }: { p: Pedido; s: Passo; n: number; /** A tarefa do escritório, depois da aprovação. */ t?: Tarefa; ocupado: boolean; corrigir(t: string): Promise<boolean> }) {
  const executa = !['plano', 'distribuindo', 'distribuido', 'cancelado'].includes(p.situacao) && s.situacao !== 'feito', estagio = estagioDo(p, s, t), [pede, setPede] = useState<string | null>(null), r = s.situacao === 'feito' ? s.resultado : null, antes = s.depende.map((d) => p.passos.findIndex((y) => y.id === d) + 1).sort((a, b) => a - b);
  return (
    <li>{executa ? <Forma f={DO_PASSO[s.situacao]} /> : <span className="ordem">{n}</span>}<div className="cresce"><b>{s.titulo}</b><small>{agente(s.agente).nome}, prioridade {PRIORIDADES[s.prioridade].toLowerCase()}</small>
      {antes.length > 0 && <small>Depende {antes.length === 1 ? 'da tarefa' : 'das tarefas'} {antes.join(' e ')}</small>}{s.acao && <small>Exige sua aprovação: {ACOES[s.acao].toLowerCase()}</small>}
      <small className="estagio">{executa ? `${p.simulado ? 'Simulação: ' : ''}${SITUACAO_PASSO[s.situacao].toLowerCase()}${s.tentativas > 1 ? `, tentativa ${s.tentativas}` : ''}` : estagio.startsWith('plano') ? '' : ESTAGIO[estagio]}</small>{t && t.status !== 'pendente' && <small>Situação da tarefa: {STATUS_TAREFA[t.status].toLowerCase()}</small>}
      {!r && <details><summary>O que fazer</summary><p className="livre">{s.instrucao}</p></details>}{s.erro && s.situacao !== 'feito' && <small>{s.erro}</small>}
      {r && <details><summary>Ver resultado</summary><small className="origem">{feitoPor(p, s)}</small><p className="livre">{r.conteudo}</p>{r.fontes.length > 0 && <Links itens={r.fontes} />}{r.arquivos.map((a) => <Gerado key={a.nome} p={p} a={a} />)}
        {['entregue', 'falha', 'pausado'].includes(p.situacao) && !ehComercial(s.agente) && (pede === null ? <button className="elo" onClick={() => setPede('')}>Pedir correção</button> : <form className="formulario" onSubmit={async (e) => { e.preventDefault(); if (await corrigir(pede)) setPede(null); }}><Campo nome="O que precisa mudar?">{(id) => <textarea id={id} rows={2} autoFocus maxLength={1000} value={pede} onChange={(e) => setPede(e.target.value)} />}</Campo><div className="acoes"><button className="botao" disabled={ocupado}>Refazer este passo</button><button type="button" className="botao vazado" onClick={() => setPede(null)}>Cancelar</button></div></form>)}</details>}</div></li>
  );
}
function Gerado({ p, a }: { p: Pedido; a: ArquivoGerado }) {
  const [aviso, setAviso] = useState(''), guardar = async () => { setAviso('Guardando.'); const r = await lembrar({ camada: p.projeto ? 'projeto' : p.cliente ? 'cliente' : 'modelo', dono: p.projeto, donoNome: p.projeto ? '' : p.cliente, titulo: a.nome, conteudo: `Do pedido: ${primeira(p.texto)}`, etiquetas: [], sempre: false }, { nome: a.nome, base64: await emBase64(new Blob([a.conteudo])) }); setAviso('erro' in r ? r.erro : 'Guardado na biblioteca.'); };
  return <div className="acoes"><button className="botao vazado" onClick={() => salvarNoAparelho(a.nome, a.tipo, a.conteudo)}>Baixar {a.nome}</button><button className="botao vazado" onClick={() => void guardar()}>Guardar na biblioteca</button><p className="retorno" role="status">{aviso}</p></div>;
}
