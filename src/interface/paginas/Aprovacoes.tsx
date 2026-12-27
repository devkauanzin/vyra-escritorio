import { useState } from 'react';
import { ACOES, SITUACAO_APROVACAO, type Aprovacao } from '../../dominio/aprovacoes';
import type { Operacao } from '../../dominio/operacao';
import { Campo, data, Erro, nomeAtor, Vazio } from '../comum';
import { armazem } from '../dados';
import { ir } from '../rotas';
import type { T } from '../App';

const onde = (a: Aprovacao) => (a.tarefa ? `tarefa-${a.tarefa}` : a.lead ? `lead-${a.lead}` : '');
/** O único lugar em que uma ação sensível é liberada. */
export function Decidir({ a, elo }: { a: Aprovacao; elo?: boolean }) {
  const [nota, setNota] = useState(''), [erro, setErro] = useState('');
  const decidir = (aprovar: boolean) => { const r = armazem.executar({ tipo: 'decidirAprovacao', aprovacao: a.id, aprovar, nota }); setErro(r.ok ? '' : r.erro); };
  return (
    <section className="decisao" aria-label={`Aprovação: ${a.titulo}`}>
      <b>{ACOES[a.acao]}</b>{elo && (onde(a) ? <button className="elo" onClick={() => ir(onde(a))}>{a.titulo}</button> : <p>{a.titulo}</p>)}{elo && a.detalhe && <p className="livre">{a.detalhe}</p>}
      <small>Pedido por {nomeAtor(a.pedidaPor).toLowerCase() === 'você' ? 'você' : nomeAtor(a.pedidaPor)}, {data(a.pedidaEm)}</small>
      <Campo nome="Observação (opcional)">{(id) => <input id={id} maxLength={500} value={nota} onChange={(e) => setNota(e.target.value)} />}</Campo>
      {erro && <Erro>{erro}</Erro>}<div className="acoes"><button className="botao" onClick={() => decidir(true)}>Aprovar</button><button className="botao vazado" onClick={() => decidir(false)}>Recusar</button></div>
    </section>
  );
}
export function Aprovacoes({ o, titulo }: { o: Operacao; titulo: T }) {
  const abertas = o.aprovacoes.filter((a) => a.situacao === 'pendente'), outras = o.aprovacoes.filter((a) => a.situacao !== 'pendente');
  return (
    <><h1 ref={titulo} tabIndex={-1}>Aprovações</h1><p className="descricao">Publicar, contratar, gastar, enviar mensagens para fora e fazer algo irreversível só acontecem com o seu sim.</p>
      {abertas.length ? abertas.map((a) => <Decidir key={a.id} a={a} elo />) : <Vazio>Nada espera a sua decisão.</Vazio>}
      {outras.length > 0 && <><h2>Decididas</h2><ul className="lista">{outras.map((a) => <li key={a.id}><button disabled={!onde(a)} onClick={() => ir(onde(a))}><span className="cresce"><b>{a.titulo}</b><small>{ACOES[a.acao]}{a.decisao?.nota ? `. ${a.decisao.nota}` : ''}</small></span><small className="lado">{SITUACAO_APROVACAO[a.situacao]}</small></button></li>)}</ul></>}</>
  );
}
