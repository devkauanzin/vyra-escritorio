import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import vyra from '../../public/marca/vyra.svg?raw';
import simbolo from '../../public/marca/simbolo.svg?raw';
import { Escritorio, type Alvo } from '../cena/escritorio';
import { Central } from '../dominio/central';
import { fonteDemonstracao } from '../dominio/demonstracao';
import { AGENTES, agentePorId, agentesDa, ESTADOS, SALAS, salaPorId } from '../dominio/equipe';
import { encaminhar } from '../dominio/encaminhar';
import type { Estado, SalaId, Situacao } from '../dominio/tipos';

const central = new Central(fonteDemonstracao());
const Svg = ({ s, className }: { s: string; className?: string }) => <span className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: s }} />;

/** Estados por forma, não por cor: a marca é preta e branca. */
function Sinal({ e }: { e: Estado }) {
  return (
    <svg className={`sinal ${e}`} viewBox="0 0 16 16" aria-hidden="true">
      {e === 'trabalhando' && <circle cx="8" cy="8" r="5.5" fill="currentColor" />}
      {e === 'livre' && <circle cx="8" cy="8" r="4.75" />}
      {e === 'na-fila' && <><circle cx="8" cy="8" r="4.75" /><path d="M8 3.2a4.8 4.8 0 0 1 0 9.6z" fill="currentColor" stroke="none" /></>}
      {e === 'aguardando' && <path d="M8 2.2 13.8 8 8 13.8 2.2 8z" fill="currentColor" stroke="none" />}
      {e === 'bloqueado' && <path d="m4 4 8 8m0-8-8 8" />}
      {e === 'desconectado' && <path d="M3.5 8h9" />}
    </svg>
  );
}
const lerEndereco = (): Alvo => {
  const h = decodeURIComponent(location.hash.slice(1)); if (SALAS.some((s) => s.id === h)) return { sala: h, pessoa: null };
  const a = AGENTES.find((x) => x.id === h); return a ? { sala: a.sala, pessoa: a.id } : { sala: null, pessoa: null };
};
const ha = (desde: number, agora: number) => { const m = Math.floor((agora - desde) / 60000); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : `há ${Math.floor(m / 60)} h`; };

export function App() {
  const r = useSyncExternalStore(central.assinar, central.ler);
  const [alvo, setAlvo] = useState<Alvo>(lerEndereco); const [passando, setPassando] = useState<string | null>(null);
  const [carga, setCarga] = useState<number | 'pronto' | 'erro'>(0); const [tentativa, setTentativa] = useState(0);
  const palco = useRef<HTMLDivElement>(null), painel = useRef<HTMLElement>(null), motor = useRef<Escritorio | null>(null), titulo = useRef<HTMLHeadingElement>(null), primeiro = useRef(true);

  const ir = useCallback((a: Alvo) => {
    const h = a.pessoa ?? a.sala ?? ''; if (h === decodeURIComponent(location.hash.slice(1))) return;
    if (h) location.hash = h; else { history.pushState(null, '', location.pathname + location.search); setAlvo({ sala: null, pessoa: null }); }
  }, []);
  useEffect(() => { const f = () => setAlvo(lerEndereco()); addEventListener('hashchange', f); addEventListener('popstate', f); return () => { removeEventListener('hashchange', f); removeEventListener('popstate', f); }; }, []);
  useEffect(() => {
    const ver = () => (document.hidden ? central.desligar() : central.ligar()); ver(); document.addEventListener('visibilitychange', ver);
    return () => { document.removeEventListener('visibilitychange', ver); central.desligar(); };
  }, []);

  useEffect(() => {
    let vivo = true, e: Escritorio | null = null; setCarga(0);
    try {
      e = new Escritorio(palco.current!, { aoTocar: ir, aoPassar: setPassando, simbolo: simbolo.match(/ d="([^"]+)"/)![1] }); motor.current = e; margens();
      e.carregar((p) => vivo && setCarga(p)).then(() => { if (!vivo || !e) return; e.situacoes(central.ler().situacoes); const a = lerEndereco(); if (a.sala) e.focar(a); setCarga('pronto'); }).catch((x) => { if (vivo) { console.error(x); setCarga('erro'); } });
    } catch (x) { console.error(x); setCarga('erro'); }
    return () => { vivo = false; motor.current = null; e?.fechar(); };
  }, [ir, tentativa]);
  useEffect(() => central.escutar((e) => motor.current?.evento(e)), []);
  useEffect(() => { motor.current?.situacoes(r.situacoes); }, [r.situacoes]);
  useEffect(() => { motor.current?.focar(alvo); if (primeiro.current) { primeiro.current = false; return; } painel.current?.querySelector('.rolagem')?.scrollTo(0, 0); titulo.current?.focus({ preventScroll: true }); }, [alvo]);

  function margens() {
    const p = painel.current?.getBoundingClientRect(), c = palco.current?.getBoundingClientRect(); if (!p || !c) return;
    motor.current?.definirMargens(p.width < c.width * 0.9 ? { esq: 0, dir: p.width, topo: 64, base: 0 } : { esq: 0, dir: 0, topo: 76, base: p.height - 16 });
  }
  useLayoutEffect(() => { const o = new ResizeObserver(margens); o.observe(painel.current!); o.observe(palco.current!); return () => o.disconnect(); }, []);
  const rotulo = (k: string) => (el: HTMLElement | null) => { if (el) motor.current?.rotulos.set(k, el); else motor.current?.rotulos.delete(k); };
  const pronto = carga === 'pronto';

  return (
    <div className="app">
      <div className="palco" ref={palco} />
      {pronto && (
        <div className="rotulos">
          {!alvo.sala && SALAS.map((s) => <button key={s.id} ref={rotulo(`sala:${s.id}`)} className={`rotulo ${passando === s.id ? 'ativo' : ''}`} tabIndex={-1} onClick={() => ir({ sala: s.id, pessoa: null })}>{s.curto}</button>)}
          {alvo.sala && AGENTES.filter((a) => a.sala === alvo.sala && (!alvo.pessoa || a.id === alvo.pessoa)).map((a) => (
            <button key={a.id} ref={rotulo(`pessoa:${a.id}`)} className="rotulo pessoa" tabIndex={-1} onClick={() => ir({ sala: a.sala, pessoa: a.id })}><Sinal e={r.situacoes[a.id].estado} />{a.funcao}</button>))}
        </div>
      )}
      <header>
        <button className="logo" onClick={() => ir({ sala: null, pessoa: null })} aria-label="VYRA, ver o escritório inteiro"><Svg s={vyra} /></button>
        {r.demonstracao && <span className="aviso">Demonstração</span>}
      </header>
      <aside className="painel" ref={painel} aria-label="Departamentos e pessoas">
        <div className="rolagem">
          {alvo.pessoa ? <VerPessoa id={alvo.pessoa} s={r.situacoes[alvo.pessoa]} titulo={titulo} ir={ir} demo={r.demonstracao} /> : alvo.sala ? <VerSala id={alvo.sala as SalaId} r={r} titulo={titulo} ir={ir} /> : <VerTudo r={r} titulo={titulo} ir={ir} />}
        </div>
      </aside>
      {!pronto && (
        <div className="abertura" role="status">
          <Svg s={simbolo} className="simbolo" />
          {carga === 'erro' ? <div><p>O escritório 3D não abriu. Verifique a conexão e tente de novo.</p><button className="botao" onClick={() => setTentativa((t) => t + 1)}>Tentar de novo</button></div>
            : <><div className="barra"><i style={{ transform: `scaleX(${typeof carga === 'number' ? carga : 1})` }} /></div><span className="oculto">Abrindo o escritório</span></>}
        </div>
      )}
    </div>
  );
}

type R = ReturnType<typeof central.ler>; type Ir = (a: Alvo) => void; type T = React.RefObject<HTMLHeadingElement | null>;
const Voltar = ({ para, texto, ir }: { para: Alvo; texto: string; ir: Ir }) => <button className="voltar" onClick={() => ir(para)}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" /></svg>{texto}</button>;

function VerTudo({ r, titulo, ir }: { r: R; titulo: T; ir: Ir }) {
  const emUso = matchMedia('(display-mode: standalone)').matches, ios = /iPhone|iPad/.test(navigator.userAgent) && !emUso && self === top;
  return (
    <>
      <h1 ref={titulo} tabIndex={-1}>Escritório</h1>
      <button className="botao largo" onClick={() => ir({ sala: 'diretoria', pessoa: null })}>Falar com o gerente-geral</button>
      <ul className="lista">
        {SALAS.map((s) => (
          <li key={s.id}><button onClick={() => ir({ sala: s.id, pessoa: null })}>
            <span><b>{s.nome}</b><small>{s.id === 'diretoria' ? 'Gerente-geral' : s.descricao}</small></span>
            <span className="sinais">{agentesDa(s.id).map((a) => <span key={a.id}><Sinal e={r.situacoes[a.id].estado} /><i className="oculto">{a.funcao}: {ESTADOS[r.situacoes[a.id].estado]}</i></span>)}</span>
          </button></li>))}
      </ul>
      <label className="chave"><span><b>Demonstração</b><small>As atividades são exemplos. Nenhum agente está conectado ainda.</small></span><input type="checkbox" role="switch" checked={r.demonstracao} onChange={(e) => central.usarDemonstracao(e.target.checked)} /></label>
      {ios && <p className="nota">Para instalar no iPhone, toque em Compartilhar e depois em Adicionar à Tela de Início.</p>}
    </>
  );
}
function VerSala({ id, r, titulo, ir }: { id: SalaId; r: R; titulo: T; ir: Ir }) {
  const s = salaPorId(id), direcao = id === 'diretoria', pedidos = direcao ? r.pedidos : r.pedidos.filter((p) => p.sala === id);
  return (
    <>
      <Voltar para={{ sala: null, pessoa: null }} texto="Escritório" ir={ir} />
      <h1 ref={titulo} tabIndex={-1}>{s.nome}</h1><p className="descricao">{s.descricao}</p>
      {direcao && <Pedir />}
      <ul className="lista pessoas">{agentesDa(id).map((a) => { const x = r.situacoes[a.id]; return <li key={a.id}><button onClick={() => ir({ sala: id, pessoa: a.id })}><Sinal e={x.estado} /><span><b>{a.funcao}</b><small>{x.atividade ?? ESTADOS[x.estado]}</small></span></button></li>; })}</ul>
      {pedidos.length > 0 && <section><h2>Pedidos guardados</h2><ul className="pedidos">{pedidos.map((p) => <li key={p.id}><span>{p.texto}{direcao && <small>{salaPorId(p.sala)?.nome}</small>}</span><button onClick={() => central.apagarPedido(p.id)} aria-label={`Apagar o pedido: ${p.texto}`}>Apagar</button></li>)}</ul></section>}
    </>
  );
}
function VerPessoa({ id, s, titulo, ir, demo }: { id: string; s: Situacao; titulo: T; ir: Ir; demo: boolean }) {
  const a = agentePorId(id), [agora, setAgora] = useState(Date.now); useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 20000); return () => clearInterval(t); }, []);
  return (
    <>
      <Voltar para={{ sala: a.sala, pessoa: null }} texto={salaPorId(a.sala).nome} ir={ir} />
      <h1 ref={titulo} tabIndex={-1}>{a.funcao}</h1><p className="descricao">{a.descricao}</p>
      <div className="agora"><Sinal e={s.estado} /><div><b>{ESTADOS[s.estado]}</b><p>{s.atividade ?? (s.estado === 'desconectado' ? 'Este agente ainda não foi ativado.' : 'Sem tarefa no momento.')}</p>{s.estado !== 'desconectado' && <small>{ha(s.desde, Math.max(agora, s.desde))}{demo && ', atividade de exemplo'}</small>}</div></div>
      {id === 'gerente-geral' && <Pedir />}
    </>
  );
}
let rascunho = '';
function Pedir() {
  const [texto, setTexto] = useState(rascunho), [escolher, setEscolher] = useState(false), [aviso, setAviso] = useState('');
  useEffect(() => { rascunho = texto; }, [texto]);
  const enviar = (sala: SalaId | null) => {
    if (!texto.trim()) { setAviso('Escreva o pedido antes de enviar.'); return; } const x = central.pedir(texto, sala); if (!x) { setAviso(''); setEscolher(true); return; }
    setTexto(''); setEscolher(false); setAviso(`Encaminhado para ${salaPorId(x.pedido.sala).nome}. ${x.salvo ? 'O pedido fica guardado neste aparelho até os agentes serem ativados.' : 'Este navegador não permite guardar o pedido, então ele some ao fechar a página.'}`);
  };
  return (
    <form className="pedir" onSubmit={(e) => { e.preventDefault(); enviar(encaminhar(texto)); }}>
      <label htmlFor="pedido">Seu pedido</label>
      <textarea id="pedido" rows={2} maxLength={600} value={texto} placeholder="Ex.: criar um site para um cliente novo" onChange={(e) => { setTexto(e.target.value); setEscolher(false); setAviso(''); }} />
      {escolher ? <div className="escolher"><p>Qual departamento cuida disso?</p>{SALAS.filter((s) => s.id !== 'diretoria').map((s) => <button type="button" className="botao vazado" key={s.id} onClick={() => enviar(s.id)}>{s.nome}</button>)}</div> : <button className="botao">Enviar pedido</button>}
      <p className="retorno" role="status">{aviso}</p>
    </form>
  );
}
