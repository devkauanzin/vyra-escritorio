import { useState } from 'react';
import { COMERCIAIS, nomeComercial, type ComercialId } from '../../dominio/comercial';
import type { Operacao } from '../../dominio/operacao';
import { proximaExecucao, situacaoReal } from '../../dominio/rotina';
import { Campo, data, Erro, Voltar } from '../comum';
import { armazem } from '../dados';
import { entrar, pesquisar, sair, sincronizar, useConta } from '../nuvem';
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
        : <p className="nota">{c.estado === 'fechada' ? 'A pesquisa roda no servidor. Entre para acompanhar.' : 'A pesquisa ainda não está ativa: o servidor não foi configurado.'}</p>}
      {c.estado === 'fechada' && <button className="botao vazado largo" onClick={() => ir('conta')}>Entrar</button>}<p className="retorno" role="status">{aviso}</p>
    </section>
  );
}

export function VerConta({ o, titulo }: { o: Operacao; titulo: T }) {
  const c = useConta(), [senha, setSenha] = useState(''), [erro, setErro] = useState(''), [espera, setEspera] = useState(false), n = armazem.pendentes().length;
  const faz = async (f: () => Promise<string>) => { setEspera(true); setErro(await f()); setEspera(false); };
  return (
    <><Voltar para="" texto="Escritório" /><h1 ref={titulo} tabIndex={-1}>Conta e sincronização</h1>
      {c.estado === 'verificando' && <p className="descricao">Procurando o servidor.</p>}
      {c.estado === 'local' && <><p className="descricao">Os dados ficam só neste aparelho.</p><p className="nota">O servidor ainda não foi configurado. Sem ele não há pesquisa automática nem sincronização entre aparelhos.</p></>}
      {c.estado === 'fechada' && <><p className="descricao">Entre para ver os leads pesquisados e usar os mesmos dados em todos os seus aparelhos.</p>
        <form className="formulario" onSubmit={(e) => { e.preventDefault(); void faz(async () => { const r = await entrar(senha); if (!r) setSenha(''); return r; }); }}>
          <input type="text" name="username" autoComplete="username" value="VYRA" readOnly hidden /><Campo nome="Senha">{(id) => <input id={id} type="password" autoComplete="current-password" value={senha} onChange={(e) => { setSenha(e.target.value); setErro(''); }} />}</Campo>
          {(erro || c.erro) && <Erro>{erro || c.erro}</Erro>}<button className="botao" disabled={espera || !senha}>{espera ? 'Entrando' : 'Entrar'}</button></form>
        <p className="nota">O que já existe neste aparelho é somado ao servidor. Nada é apagado.</p></>}
      {c.estado === 'aberta' && <><p className="descricao">Você está usando os mesmos dados em todos os aparelhos em que entrar.</p>
        <dl className="ficha"><div><dt>Última troca</dt><dd>{c.ultima ? data(c.ultima) : 'Ainda não'}</dd></div><div><dt>Esperando envio</dt><dd>{n || 'Nada'}</dd></div><div><dt>Pesquisa automática</dt><dd>{c.relogio ? 'Ligada, a partir das 7h' : 'Desligada'}</dd></div></dl>
        {(erro || c.erro) && <Erro>{erro || c.erro}</Erro>}<div className="acoes"><button className="botao" disabled={c.ocupada} onClick={() => void sincronizar()}>{c.ocupada ? 'Atualizando' : 'Atualizar agora'}</button><button className="botao vazado" disabled={espera} onClick={() => void faz(sair)}>Sair neste aparelho</button></div>
        {COMERCIAIS.map((id) => <div key={id}><h2>{nomeComercial(id)}</h2><Pesquisa o={o} id={id} /></div>)}</>}</>
  );
}
