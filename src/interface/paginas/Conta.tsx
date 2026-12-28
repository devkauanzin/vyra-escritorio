import { useState } from 'react';
import { COMERCIAIS, nomeComercial, type ComercialId } from '../../dominio/comercial';
import type { Operacao } from '../../dominio/operacao';
import { proximaExecucao, situacaoReal } from '../../dominio/rotina';
import { data, Erro, Voltar } from '../comum';
import { Aparelhos } from './Acesso';
import { armazem } from '../dados';
import { pesquisar, sincronizar, useConta } from '../nuvem';
import { ir } from '../rotas';
import type { T } from '../App';

const SITUACAO = { rodando: 'Pesquisando agora', concluida: 'Concluída', falha: 'Falhou', interrompida: 'Interrompida antes de terminar' };
export const ultimaDe = (o: Operacao, id: ComercialId) => o.execucoes.filter((e) => e.agente === id).sort((a, b) => b.inicio - a.inicio)[0];

/** Última execução, próxima e o botão de pesquisar. Nada aqui é estimado: vem do registro do servidor. */
export function Pesquisa({ o, id }: { o: Operacao; id: ComercialId }) {
  const c = useConta(), [aviso, setAviso] = useState(''), e = ultimaDe(o, id), s = e && situacaoReal(e, Date.now()), rodando = s === 'rodando' || c.pesquisando === id;
  return (
    <section aria-label="Pesquisa diária"><h2>Pesquisa diária</h2>
      <dl className="ficha">
        <div><dt>Última</dt><dd>{e ? <button className="elo" onClick={() => ir(`entrega-${e.id}`)}>{SITUACAO[s!]}, {data(e.fim ?? e.inicio)}</button> : 'Nenhuma ainda'}</dd></div>
        <div><dt>Próxima</dt><dd>{c.estado === 'aberta' && c.relogio ? data(proximaExecucao(o.execucoes, id, Date.now())) : 'Automática desligada'}</dd></div>
      </dl>
      {s === 'falha' && <Erro>{`A última pesquisa falhou: ${e!.erro}`}</Erro>}
      {c.estado === 'aberta' ? <><button className="botao largo" disabled={rodando} onClick={async () => { setAviso('Pesquisando no servidor. Pode levar alguns minutos, e você pode fechar o aplicativo.'); setAviso(await pesquisar(id)); }}>{rodando ? 'Pesquisando' : 'Pesquisar agora'}</button><p className="nota">Uma pesquisa por dia para cada agente. Se você pesquisar agora, a automática de hoje não repete.</p></>
        : <p className="nota">A pesquisa roda no servidor, e este aparelho está sem contato com ele.</p>}
      <p className="retorno" role="status">{aviso}</p>
    </section>
  );
}

export function VerConta({ o, titulo }: { o: Operacao; titulo: T }) {
  const c = useConta(), n = armazem.pendentes().length;
  return (
    <><Voltar para="" texto="Escritório" /><h1 ref={titulo} tabIndex={-1}>Sincronização e acesso</h1>
      {c.estado === 'verificando' && <p className="descricao">Procurando o servidor.</p>}
      {c.estado === 'local' && <><p className="descricao">Os dados ficam só neste aparelho.</p><p className="nota">Este aparelho está sem contato com o servidor. Abra de novo com internet: o que existe aqui será somado, sem apagar nada. Sem o servidor não há pesquisa automática nem sincronização entre aparelhos.</p></>}
      {c.estado === 'aberta' && <><p className="descricao">Você está usando os mesmos dados em todos os aparelhos. Só entra quem abriu o seu link pessoal.</p>
        <dl className="ficha"><div><dt>Última troca</dt><dd>{c.ultima ? data(c.ultima) : 'Ainda não'}</dd></div><div><dt>Esperando envio</dt><dd>{n || 'Nada'}</dd></div><div><dt>Pesquisa automática</dt><dd>{c.relogio ? 'Ligada, a partir das 7h' : 'Desligada'}</dd></div></dl>
        {c.erro && <Erro>{c.erro}</Erro>}<div className="acoes"><button className="botao" disabled={c.ocupada} onClick={() => void sincronizar()}>{c.ocupada ? 'Atualizando' : 'Atualizar agora'}</button></div><Aparelhos />
        {COMERCIAIS.map((id) => <div key={id}><h2>{nomeComercial(id)}</h2><Pesquisa o={o} id={id} /></div>)}</>}</>
  );
}
