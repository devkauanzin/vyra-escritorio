import { useEffect, useState } from 'react';
import { armazem } from '../dados';
import { Campo, conta as contar, data, Erro, Vazio } from '../comum';
import { aparelhos, entrar, sincronizar, useConta, type Aparelho } from '../nuvem';
import type { T } from '../App';

/** Aparelho sem acesso. A trava de verdade está no servidor: aqui só não há o que mostrar. */
export function Fechado({ titulo }: { titulo: T }) {
  const c = useConta(), [link, setLink] = useState(''), [erro, setErro] = useState(''), [indo, setIndo] = useState(false), n = armazem.pendentes().length;
  if (c.semChave) return <><h1 ref={titulo} tabIndex={-1}>Escritório fechado</h1><p className="descricao">Falta configurar a chave de acesso no servidor. Até lá, os dados ficam protegidos e ninguém entra.</p><button className="botao" disabled={c.ocupada} onClick={() => void sincronizar()}>Tentar de novo</button></>;
  return (
    <><h1 ref={titulo} tabIndex={-1}>Este aparelho não tem acesso</h1><p className="descricao">Abra o seu link pessoal neste aparelho, ou cole o link aqui.</p>
      <form className="formulario" onSubmit={async (e) => { e.preventDefault(); setIndo(true); setErro(await entrar(link)); setIndo(false); }}>
        <Campo nome="Link pessoal">{(id) => <input id={id} value={link} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={600} onChange={(e) => { setLink(e.target.value); setErro(''); }} />}</Campo>
        {(erro || c.erro) && <Erro>{erro || c.erro}</Erro>}<button className="botao" disabled={indo}>{indo ? 'Entrando' : 'Entrar'}</button>
      </form>
      <p className="nota">No aplicativo instalado no iPhone, cole o link uma vez. Ele não aproveita a entrada feita no navegador.</p>
      {n > 0 && <p className="nota">{contar(n, 'mudança feita', 'mudanças feitas')} aqui ainda {n === 1 ? 'espera' : 'esperam'} envio, e {n === 1 ? 'segue' : 'seguem'} para o servidor quando você entrar.</p>}</>
  );
}

export function Aparelhos() {
  const [l, setL] = useState<{ atual: string; aparelhos: Aparelho[] } | null>(null), [erro, setErro] = useState(''), [confirma, setConfirma] = useState('');
  const faz = async (x?: object) => { setConfirma(''); try { setL(await aparelhos(x)); setErro(''); } catch (e) { setErro((e as Error).message); } }; useEffect(() => { void faz(); }, []);
  const pede = (k: string, texto: string, x: object) => (confirma === k ? <button className="elo lado" autoFocus onBlur={() => setConfirma('')} onClick={() => void faz(x)}>Confirmar</button> : <button className="elo lado" onClick={() => setConfirma(k)}>{texto}</button>);
  return (
    <section aria-label="Aparelhos com acesso"><h2>Aparelhos com acesso</h2>
      {erro && <Erro>{erro}</Erro>}{!l && !erro && <Vazio>Carregando.</Vazio>}
      {l && <ul className="lista fixa">{l.aparelhos.map((a) => <li key={a.id}><span className="cresce"><b>{a.nome}{a.id === l.atual ? ', este aparelho' : ''}</b><small>Entrou em {data(a.criadaEm)}. Vale até {new Date(a.expira).toLocaleDateString('pt-BR')}.</small></span>{pede(a.id, a.id === l.atual ? 'Sair' : 'Remover', { acao: 'remover', id: a.id })}</li>)}</ul>}
      {l && l.aparelhos.length > 1 && <div className="acoes">{pede('outros', 'Remover todos os outros', { acao: 'remover-outros' })}</div>}
      <p className="nota">Quem tiver o seu link pessoal entra. Se ele vazar, troque a chave no servidor: todos os aparelhos perdem o acesso na hora.</p>
    </section>
  );
}
