import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import vyra from '../../public/marca/vyra.svg?raw';
import simbolo from '../../public/marca/simbolo.svg?raw';
import { Escritorio, type Alvo } from '../cena/escritorio';
import { AGENTES, SETORES } from '../dominio/agentes';
import type { Operacao } from '../dominio/operacao';
import { Sinal, Vazio, Voltar } from './comum';
import { armazem, gestos, gestual, useOperacao } from './dados';
import { Agentes, VerAgente, VerSetor } from './paginas/Agentes';
import { ligarNuvem, useConta } from './nuvem';
import { Aprovacoes } from './paginas/Aprovacoes';
import { Conversa, Conversas, Leads, NovoLead, VerLead } from './paginas/Comercial';
import { Fechado } from './paginas/Acesso';
import { VerConta } from './paginas/Conta';
import { Entregas, VerEntrega, VerExecucao } from './paginas/Entregas';
import { Historico } from './paginas/Historico';
import { Inicio } from './paginas/Inicio';
import { Central, VerPedido } from './paginas/Manager';
import { Memoria, NovaLembranca, VerLembranca } from './paginas/Memoria';
import { NovoProjeto, Projetos, VerProjeto } from './paginas/Projetos';
import { NovaTarefa, Tarefas, VerTarefa } from './paginas/Tarefas';
import { esquecer } from './manager';
import { alvoDoAgente, ir, lerRota, useEndereco, type Rota } from './rotas';

export type T = React.RefObject<HTMLHeadingElement | null>;
const Svg = ({ s, className }: { s: string; className?: string }) => <span className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: s }} />;
const ABAS: [string, string, Rota['p'][]][] = [['', 'Escritório', ['inicio', 'setor', 'historico', 'conta', 'conversas', 'conversa', 'entregas', 'entrega', 'leads', 'lead', 'novo-lead', 'central', 'pedido', 'memoria', 'lembranca', 'nova-lembranca']], ['agentes', 'Agentes', ['agentes', 'agente']], ['tarefas', 'Tarefas', ['tarefas', 'tarefa', 'nova-tarefa']], ['projetos', 'Projetos', ['projetos', 'projeto', 'novo-projeto']], ['aprovacoes', 'Aprovações', ['aprovacoes']]];

function alvoDa(r: Rota, o: Operacao): Alvo {
  if (r.p === 'setor') return { sala: r.id, pessoa: null }; if (r.p === 'agente') return alvoDoAgente(r.id);
  if (r.p === 'conversa' || r.p === 'leads' || r.p === 'novo-lead') return alvoDoAgente(r.id); if (r.p === 'lead') { const l = o.leads.find((x) => x.id === r.id); return l ? alvoDoAgente(l.agente) : { sala: null, pessoa: null }; }
  if (r.p === 'central' || r.p === 'pedido') return alvoDoAgente('manager');
  const a = r.p === 'tarefa' ? o.tarefas.find((t) => t.id === r.id)?.agente : null; return a ? alvoDoAgente(a) : { sala: null, pessoa: null };
}
function Pagina({ r, o, titulo }: { r: Rota; o: Operacao; titulo: T }) {
  const c = { o, titulo };
  switch (r.p) {
    case 'inicio': return <Inicio {...c} />; case 'agentes': return <Agentes {...c} />; case 'setor': return <VerSetor {...c} id={r.id} />; case 'agente': return <VerAgente {...c} id={r.id} />;
    case 'tarefas': return <Tarefas {...c} />; case 'nova-tarefa': return <NovaTarefa {...c} />; case 'projetos': return <Projetos {...c} />; case 'novo-projeto': return <NovoProjeto titulo={titulo} />;
    case 'aprovacoes': return <Aprovacoes {...c} />; case 'historico': return <Historico {...c} />; case 'conta': return <VerConta {...c} />;
    case 'conversas': return <Conversas {...c} />; case 'conversa': return <Conversa {...c} id={r.id} />; case 'leads': return <Leads {...c} id={r.id} />; case 'novo-lead': return <NovoLead {...c} id={r.id} />; case 'entregas': return <Entregas {...c} />;
    case 'central': return <Central {...c} />; case 'pedido': return <VerPedido {...c} id={r.id} />; case 'memoria': return <Memoria {...c} />; case 'nova-lembranca': return <NovaLembranca {...c} />; case 'lembranca': return <VerLembranca {...c} id={r.id} />;
    case 'lead': { const l = o.leads.find((x) => x.id === r.id); if (l) return <VerLead {...c} l={l} />; break; }
    case 'entrega': { const e = o.entregas.find((x) => x.id === r.id), x = o.execucoes.find((y) => y.id === r.id); if (e) return <VerEntrega {...c} e={e} />; if (x) return <VerExecucao {...c} e={x} />; break; }
    case 'tarefa': { const t = o.tarefas.find((x) => x.id === r.id); if (t) return <VerTarefa {...c} t={t} />; break; }
    case 'projeto': { const p = o.projetos.find((x) => x.id === r.id); if (p) return <VerProjeto {...c} p={p} />; break; }
  }
  return <><Voltar para="" texto="Escritório" /><h1 ref={titulo} tabIndex={-1}>Não encontrado</h1><Vazio>Este item não existe neste aparelho.</Vazio></>;
}

export function App() {
  const o = useOperacao(), endereco = useEndereco(), rota = useMemo(() => lerRota(endereco), [endereco]), a = alvoDa(rota, o), alvo = useMemo(() => a, [a.sala, a.pessoa]);
  const [passando, setPassando] = useState<string | null>(null), [carga, setCarga] = useState<number | 'pronto' | 'erro'>(0), [tentativa, setTentativa] = useState(0);
  const palco = useRef<HTMLDivElement>(null), painel = useRef<HTMLElement>(null), motor = useRef<Escritorio | null>(null), titulo = useRef<HTMLHeadingElement>(null), primeiro = useRef(true), ultimoAlvo = useRef(alvo); ultimoAlvo.current = alvo;

  useEffect(() => {
    let vivo = true, e: Escritorio | null = null; setCarga(0);
    try {
      e = new Escritorio(palco.current!, { aoTocar: (x) => ir(x.pessoa ?? x.sala ?? ''), aoPassar: setPassando, simbolo: simbolo.match(/ d="([^"]+)"/)![1] }); motor.current = e; margens();
      e.carregar((p) => vivo && setCarga(p)).then(() => { if (!vivo || !e) return; e.gestos(gestos(armazem.ler())); if (ultimoAlvo.current.sala) e.focar(ultimoAlvo.current); setCarga('pronto'); }).catch((x) => { if (vivo) { console.error(x); setCarga('erro'); } });
    } catch (x) { console.error(x); setCarga('erro'); }
    return () => { vivo = false; motor.current = null; e?.fechar(); };
  }, [tentativa]);
  useEffect(ligarNuvem, []); const conta = useConta(), fechada = conta.estado === 'fechada'; useEffect(() => { if (fechada) esquecer(); }, [fechada]);
  useEffect(() => armazem.escutar((c) => { if (c.tipo === 'criarTarefa' && c.agente && c.agente !== 'manager') motor.current?.entregar(c.agente); }), []);
  useEffect(() => { motor.current?.gestos(gestos(o)); }, [o]);
  useEffect(() => { motor.current?.focar(alvo); }, [alvo]);
  useEffect(() => { if (primeiro.current) { primeiro.current = false; return; } painel.current?.querySelector('.rolagem')?.scrollTo(0, 0); titulo.current?.focus({ preventScroll: true }); }, [endereco]);

  function margens() {
    const p = painel.current?.getBoundingClientRect(), c = palco.current?.getBoundingClientRect(); if (!p || !c) return;
    motor.current?.definirMargens(p.width < c.width * 0.9 ? { esq: 0, dir: p.width, topo: 64, base: 0 } : { esq: 0, dir: 0, topo: 76, base: p.height - 16 });
  }
  useLayoutEffect(() => { const x = new ResizeObserver(margens); x.observe(painel.current!); x.observe(palco.current!); return () => x.disconnect(); }, []);
  const rotulo = (k: string) => (el: HTMLElement | null) => { if (el) motor.current?.rotulos.set(k, el); else motor.current?.rotulos.delete(k); };
  const aberto = carga === 'pronto', esperando = fechada ? 0 : o.aprovacoes.filter((x) => x.situacao === 'pendente').length, curto = ['inicio', 'setor'].includes(rota.p);

  return (
    <div className={`app ${curto ? '' : 'trabalho'}`}>
      <div className="palco" ref={palco} />
      {aberto && (
        <div className="rotulos">
          {!alvo.sala && SETORES.map((s) => <button key={s.id} ref={rotulo(`sala:${s.id}`)} className={`rotulo ${passando === s.id ? 'ativo' : ''}`} tabIndex={-1} onClick={() => ir(s.id)}>{s.nome}</button>)}
          {alvo.sala && AGENTES.filter((x) => x.setor === alvo.sala && (!alvo.pessoa || x.id === alvo.pessoa)).map((x) => <button key={x.id} ref={rotulo(`pessoa:${x.id}`)} className="rotulo pessoa" tabIndex={-1} onClick={() => ir(x.id)}><Sinal e={gestual(o, x.id)} />{x.nome}</button>)}
        </div>
      )}
      <header><button className="logo" onClick={() => ir('')} aria-label="VYRA, ver o escritório inteiro"><Svg s={vyra} /></button></header>
      <aside className="painel" ref={painel}>
        {!fechada && <nav aria-label="Seções">{ABAS.map(([h, t, ps]) => <button key={t} aria-current={ps.includes(rota.p) ? 'page' : undefined} onClick={() => ir(h)}>{t}{h === 'aprovacoes' && esperando > 0 && <i>{esperando}<span className="oculto"> pendentes</span></i>}</button>)}</nav>}
        <main className="rolagem">
          {armazem.aviso && <p className="falha" role="alert">{armazem.aviso === 'nao-guarda' ? 'Este navegador não está deixando guardar os dados. O que você fizer some ao fechar a página.' : 'Os dados guardados aqui não puderam ser lidos. Separamos uma cópia deles e começamos do zero.'}</p>}
          {conta.erro && !fechada && rota.p !== 'conta' && <div className="falha" role="alert">{conta.erro} <button className="elo" onClick={() => ir('conta')}>Ver conta</button></div>}
          {fechada ? <Fechado titulo={titulo} /> : <Pagina key={endereco} r={rota} o={o} titulo={titulo} />}
        </main>
      </aside>
      {!aberto && carga !== 'erro' && <div className="abertura" role="status"><Svg s={simbolo} className="simbolo" /><div className="barra"><i style={{ transform: `scaleX(${carga})` }} /></div><span className="oculto">Abrindo o escritório</span></div>}
      {carga === 'erro' && <div className="sem3d" role="alert"><p>O escritório 3D não abriu. O painel continua funcionando.</p><button className="botao" onClick={() => setTentativa((t) => t + 1)}>Tentar de novo</button></div>}
    </div>
  );
}
