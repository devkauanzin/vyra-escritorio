import { useId, useState, type ReactNode } from 'react';
import type { Gestual } from '../cena/pessoas';
import type { Ator } from '../dominio/acesso';
import { agente, AGENTES, STATUS_AGENTE, type AgenteId } from '../dominio/agentes';
import type { Registro } from '../dominio/auditoria';
import { PRIORIDADES, STATUS_TAREFA, type StatusTarefa, type Tarefa } from '../dominio/tarefas';
import { ir } from './rotas';

const FORMAS: Record<string, ReactNode> = {
  cheio: <circle cx="8" cy="8" r="5.5" fill="currentColor" />, vazio: <circle cx="8" cy="8" r="4.75" />,
  metade: <><circle cx="8" cy="8" r="4.75" /><path d="M8 3.2a4.8 4.8 0 0 1 0 9.6z" fill="currentColor" stroke="none" /></>,
  losango: <path d="M8 2.2 13.8 8 8 13.8 2.2 8z" fill="currentColor" stroke="none" />, xis: <path d="m4 4 8 8m0-8-8 8" />, certo: <path d="m3 8.5 3.4 3.4L13 4.8" />, traco: <path d="M3.5 8h9" />,
};
/** Estados por forma, não por cor: a marca é preta e branca. */
export const Forma = ({ f }: { f: string }) => <svg className={`sinal ${f === 'traco' ? 'apagado' : ''}`} viewBox="0 0 16 16" aria-hidden="true">{FORMAS[f]}</svg>;
const DO_AGENTE: Record<Gestual, string> = { desconectado: 'traco', IDLE: 'vazio', WORKING: 'cheio', WAITING_APPROVAL: 'losango', COMPLETED: 'certo', ERROR: 'xis' };
const DA_TAREFA: Record<StatusTarefa, string> = { pendente: 'vazio', andamento: 'metade', aprovacao: 'losango', concluida: 'certo', erro: 'xis', cancelada: 'traco' };
export const Sinal = ({ e }: { e: Gestual }) => <Forma f={DO_AGENTE[e]} />;
export const SinalTarefa = ({ s }: { s: StatusTarefa }) => <Forma f={DA_TAREFA[s]} />;
export const textoGestual = (g: Gestual) => (g === 'desconectado' ? 'Sem IA conectada' : STATUS_AGENTE[g]);

export const Voltar = ({ para, texto }: { para: string; texto: string }) => <button className="voltar" onClick={() => ir(para)}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" /></svg>{texto}</button>;
export const Vazio = ({ children }: { children: ReactNode }) => <p className="vazio">{children}</p>;
export const data = (em: number) => new Date(em).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
export const nomeAtor = (a: Ator) => (a.tipo === 'humano' ? 'Você' : a.tipo === 'agente' ? agente(a.id).nome : 'Sistema');
/** Só http e https viram link. O resto fica como texto. */
export const Links = ({ itens }: { itens: string[] }) => <ul className="links">{itens.map((x, i) => <li key={i}>{/^https?:\/\/\S+$/.test(x) ? <a className="elo" href={x} target="_blank" rel="noreferrer noopener">{x}</a> : x}</li>)}</ul>;
export const conta = (n: number, um: string, muitos: string) => `${n} ${n === 1 ? um : muitos}`;
export const Erro = ({ children }: { children: string }) => <p className="falha" role="alert">{children}</p>;

export function Campo({ nome, children }: { nome: string; children: (id: string) => ReactNode }) { const id = useId(); return <div className="campo"><label htmlFor={id}>{nome}</label>{children(id)}</div>; }
export const Opcoes = ({ id, valor, muda, itens }: { id: string; valor: string; muda(v: string): void; itens: [string, string][] }) => <select id={id} value={valor} onChange={(e) => muda(e.target.value)}>{itens.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>;
export const itensAgentes: [string, string][] = AGENTES.map((a) => [a.id, `${a.nome}, ${a.especialidade.toLowerCase()}`]);

export function ListaTarefas({ tarefas, semAgente }: { tarefas: Tarefa[]; semAgente?: boolean }) {
  return <ul className="lista">{tarefas.map((t) => (
    <li key={t.id}><button onClick={() => ir(`tarefa-${t.id}`)}><SinalTarefa s={t.status} /><span className="cresce"><b>{t.titulo}</b><small>{[STATUS_TAREFA[t.status], !semAgente && (t.agente ? agente(t.agente as AgenteId).nome : 'Sem responsável'), `Prioridade ${PRIORIDADES[t.prioridade].toLowerCase()}`].filter(Boolean).join(', ')}</small></span></button></li>))}</ul>;
}
/** Mais recentes primeiro, em partes, para a lista não pesar com o tempo. */
export function Registros({ itens }: { itens: Registro[] }) {
  const [n, setN] = useState(30), l = itens.toReversed();
  if (!l.length) return <Vazio>Nada registrado ainda.</Vazio>;
  return <><ol className="registros">{l.slice(0, n).map((r) => <li key={r.n}><p>{r.texto}</p><small>{nomeAtor(r.ator)}, <time dateTime={new Date(r.em).toISOString()}>{data(r.em)}</time></small></li>)}</ol>{l.length > n && <button className="botao vazado largo" onClick={() => setN(n + 50)}>Ver mais antigos</button>}</>;
}
