import { useState } from 'react';
import { COMERCIAIS, FORMATOS, nomeComercial, type EntregaMissao, type Lead } from '../../dominio/comercial';
import type { Operacao } from '../../dominio/operacao';
import type { Contagem, Execucao } from '../../dominio/rotina';
import { PESQUISADORES } from '../../servicos/rotina-diaria';
import { Campo, conta, data, Erro, Links, nomeAtor, Vazio, Voltar } from '../comum';
import { armazem } from '../dados';
import { ir } from '../rotas';
import { LinhaEntrega, totais } from './Comercial';
import type { T } from '../App';

type C = { o: Operacao; titulo: T };
const dia = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', timeZone: 'UTC' });
const CONTAGEM: [keyof Contagem, string][] = [['pesquisados', 'Pesquisados'], ['qualificados', 'Qualificados'], ['descartados', 'Descartados'], ['novos', 'Novos'], ['atualizados', 'Atualizados'], ['repetidos', 'Já conhecidos'], ['semTelefone', 'Novos sem telefone']];
const situacao = (e: Execucao | undefined) => (!e ? 'Não rodou' : e.situacao === 'rodando' ? 'Em andamento' : e.situacao === 'falha' ? `Falhou: ${e.erro}` : [conta(e.contagem!.pesquisados, 'pesquisado', 'pesquisados'), conta(e.contagem!.qualificados, 'qualificado', 'qualificados'), conta(e.contagem!.descartados, 'descartado', 'descartados')].join(', '));

export function Entregas({ o, titulo }: C) {
  const dias = [...new Set(o.execucoes.map((e) => e.dia))].sort().reverse(), novas = o.entregas.filter((e) => !e.consolidacao), [n, setN] = useState(7);
  return (
    <><Voltar para="" texto="Escritório" /><h1 ref={titulo} tabIndex={-1}>Caixa de Entregas</h1><p className="descricao">Resultados do {nomeComercial('vyra-prospect')} e do {nomeComercial('vyra-studio-prospect')}, sempre separados.</p>
      <h2>Resumo diário</h2>
      {dias.length ? dias.slice(0, n).map((d) => <section key={d} aria-label={`Resumo de ${dia(d)}`}><p className="nota curta">{dia(d)}</p><ul className="lista">{COMERCIAIS.map((id) => { const e = o.execucoes.find((x) => x.dia === d && x.agente === id); return <li key={id}><button disabled={!e} onClick={() => ir(`entrega-${e!.id}`)}><span className="cresce"><b>{nomeComercial(id)}</b><small>{situacao(e)}</small></span></button></li>; })}</ul></section>)
        : <Vazio>{PESQUISADORES.size ? 'A primeira pesquisa ainda não rodou.' : 'A pesquisa diária das 8h ainda não está ativa: faltam o servidor, a busca e a IA. Nada é pesquisado sozinho por enquanto.'}</Vazio>}
      {dias.length > n && <button className="botao vazado largo" onClick={() => setN(n + 14)}>Ver dias anteriores</button>}
      <h2>Entregas de missões</h2>
      {COMERCIAIS.map((id) => { const l = o.entregas.filter((e) => e.agente === id); return <section key={id} aria-label={nomeComercial(id)}><p className="nota curta">{nomeComercial(id)}</p>{l.length ? <ul className="lista">{l.map((e) => <LinhaEntrega key={e.id} id={e.id} titulo={e.missao} texto={`${FORMATOS[e.formato]}, ${totais(e)}${e.consolidacao ? '. Consolidada' : ''}`} em={e.em} />)}</ul> : <Vazio>Nenhuma entrega.</Vazio>}</section>; })}
      {novas.length > 0 && <Consolidar novas={novas} />}
      {o.consolidacoes.length > 0 && <><h2>Consolidações</h2><ul className="entregas">{o.consolidacoes.map((c) => <li key={c.id}><b>{c.titulo}</b><p>{c.texto}</p>{COMERCIAIS.map((id) => { const l = o.entregas.filter((e) => e.agente === id && c.entregas.includes(e.id)); return l.length > 0 && <small key={id}>{nomeComercial(id)}: {l.map((e) => `${e.missao} (${totais(e)})`).join('; ')}</small>; })}<small>{nomeAtor(c.autor)}, {data(c.em)}</small></li>)}</ul></>}</>
  );
}
function Consolidar({ novas }: { novas: EntregaMissao[] }) {
  const [aberto, setAberto] = useState(false), [ids, setIds] = useState<string[]>([]), [titulo, setTitulo] = useState(''), [texto, setTexto] = useState(''), [erro, setErro] = useState('');
  if (!aberto) return <><button className="botao largo" onClick={() => { setIds(novas.map((e) => e.id)); setAberto(true); }}>Consolidar entregas</button><p className="nota">Enquanto o MANAGER não tem IA, é você quem escreve o resumo.</p></>;
  return (
    <form className="formulario" onSubmit={(e) => { e.preventDefault(); const r = armazem.executar({ tipo: 'consolidar', entregas: ids.filter((i) => novas.some((n) => n.id === i)), titulo, texto }); if (r.ok) { setAberto(false); setTitulo(''); setTexto(''); setErro(''); } else setErro(r.erro); }}>
      <fieldset className="uma"><legend>Entregas</legend>{novas.map((e) => <label key={e.id}><input type="checkbox" checked={ids.includes(e.id)} onChange={(x) => setIds(x.target.checked ? [...ids, e.id] : ids.filter((i) => i !== e.id))} />{nomeComercial(e.agente)}: {e.missao}</label>)}</fieldset>
      <Campo nome="Título">{(id) => <input id={id} maxLength={140} value={titulo} onChange={(e) => setTitulo(e.target.value)} />}</Campo><Campo nome="Resumo">{(id) => <textarea id={id} rows={3} maxLength={20000} value={texto} onChange={(e) => setTexto(e.target.value)} />}</Campo>
      {erro && <Erro>{erro}</Erro>}<div className="acoes"><button className="botao">Guardar consolidação</button><button type="button" className="botao vazado" onClick={() => setAberto(false)}>Cancelar</button></div>
    </form>
  );
}
export function VerEntrega({ o, e, titulo }: C & { e: EntregaMissao }) {
  const c = o.consolidacoes.find((x) => x.id === e.consolidacao), blocos: [string, string][] = [['Informações coletadas', e.informacoes], ['Observações', e.observacoes], ['Pendências', e.pendencias]];
  return (
    <><Voltar para="entregas" texto="Caixa de Entregas" /><h1 ref={titulo} tabIndex={-1}>{e.missao}</h1><p className="descricao">{FORMATOS[e.formato]} do {nomeComercial(e.agente)}</p>
      <dl className="ficha"><div><dt>Data</dt><dd>{data(e.em)}</dd></div><div><dt>Registrado por</dt><dd>{nomeAtor(e.autor)}</dd></div><div><dt>Missão</dt><dd><button className="elo" onClick={() => ir(`tarefa-${e.tarefa}`)}>{e.missao}</button></dd></div><div><dt>Leads encontrados</dt><dd>{e.encontrados}</dd></div><div><dt>Leads qualificados</dt><dd>{e.qualificados}</dd></div><div><dt>Consolidada em</dt><dd>{c?.titulo ?? 'Ainda não'}</dd></div></dl>
      {blocos.map(([k, v]) => <div key={k}><h2>{k}</h2><p className="livre">{v || 'Nenhuma.'}</p></div>)}{e.anexos.length > 0 && <><h2>Arquivos</h2><Links itens={e.anexos} /></>}</>
  );
}
export function VerExecucao({ o, e, titulo }: C & { e: Execucao }) {
  const leads = e.leads.map((i) => o.leads.find((l) => l.id === i)).filter((l): l is Lead => !!l);
  return (
    <><Voltar para="entregas" texto="Caixa de Entregas" /><h1 ref={titulo} tabIndex={-1}>Pesquisa de {dia(e.dia)}</h1><p className="descricao">{nomeComercial(e.agente)}</p>
      {e.situacao === 'falha' && <Erro>{`A pesquisa falhou: ${e.erro}`}</Erro>}
      <dl className="ficha"><div><dt>Situação</dt><dd>{e.situacao === 'concluida' ? 'Concluída' : e.situacao === 'falha' ? 'Falhou' : 'Em andamento'}</dd></div><div><dt>Terminou</dt><dd>{e.fim ? data(e.fim) : 'Ainda não'}</dd></div><div><dt>Tentativas</dt><dd>{e.tentativas}</dd></div>{e.contagem && CONTAGEM.map(([k, t]) => <div key={k}><dt>{t}</dt><dd>{e.contagem![k]}</dd></div>)}</dl>
      {leads.length > 0 && <><h2>Leads</h2><ul className="lista">{leads.map((l) => <li key={l.id}><button onClick={() => ir(`lead-${l.id}`)}><span className="cresce"><b>{l.nome}</b><small>{l.situacao === 'qualificado' ? l.mensagem : l.justificativa || 'Descartado'}</small></span></button></li>)}</ul></>}
      {e.recusados.length > 0 && <><h2>Recusados por falta de prova</h2><Links itens={e.recusados} /></>}{e.fontes.length > 0 && <><h2>Fontes</h2><Links itens={e.fontes} /></>}</>
  );
}
