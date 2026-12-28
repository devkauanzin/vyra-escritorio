import { agentesDo, SETORES } from '../../dominio/agentes';
import { resumo, type Operacao } from '../../dominio/operacao';
import { CONEXOES } from '../../servicos/ia';
import { Sinal, textoGestual } from '../comum';
import { gestual } from '../dados';
import { useConta } from '../nuvem';
import { ir } from '../rotas';
import type { T } from '../App';

export function Inicio({ o, titulo }: { o: Operacao; titulo: T }) {
  const conta = useConta(), r = resumo(o), app = matchMedia('(display-mode: standalone)').matches, ios = /iPhone|iPad/.test(navigator.userAgent) && !app && self === top;
  const numeros: [number, string, string][] = [[r.agentes, 'Agentes', 'agentes'], [r.trabalhando, 'Trabalhando agora', 'agentes'], [r.projetos, r.projetos === 1 ? 'Projeto ativo' : 'Projetos ativos', 'projetos'], [r.pendentes, r.pendentes === 1 ? 'Tarefa aberta' : 'Tarefas abertas', 'tarefas'], [r.concluidas, r.concluidas === 1 ? 'Tarefa concluída' : 'Tarefas concluídas', 'tarefas'], [r.aprovacoes, r.aprovacoes === 1 ? 'Aprovação pendente' : 'Aprovações pendentes', 'aprovacoes']];
  return (
    <>
      <h1 ref={titulo} tabIndex={-1}>Escritório</h1>
      <ul className="numeros">{numeros.map(([n, t, p]) => <li key={t}><button onClick={() => ir(p)}><strong>{n}</strong><span>{t}</span></button></li>)}</ul>
      <button className="botao largo" onClick={() => ir(conta.estado === 'aberta' ? 'central' : 'manager')}>Fazer uma solicitação</button>
      {CONEXOES.size === 0 && <p className="nota">Nenhum agente está ligado a uma IA. Você já pode organizar projetos, tarefas e aprovações, mas ainda é você quem executa e registra o trabalho.{conta.estado === 'aberta' && conta.relogio && ' Só a pesquisa de leads é automática, e ela segue regras fixas, sem IA.'}</p>}
      <h2>Setores</h2>
      <ul className="lista">{SETORES.map((s) => (
        <li key={s.id}><button onClick={() => ir(s.id)}><span className="cresce"><b>{s.nome}</b><small>{agentesDo(s.id).map((a) => a.nome).join(', ')}</small></span>
          <span className="sinais">{agentesDo(s.id).map((a) => <span key={a.id}><Sinal e={gestual(o, a.id)} /><i className="oculto">{a.nome}: {textoGestual(gestual(o, a.id))}</i></span>)}</span></button></li>))}
        <li><button onClick={() => ir('central')}><span className="cresce"><b>Central de Comando</b><small>Pedidos ao MANAGER, do plano à entrega.</small></span></button></li>
        <li><button onClick={() => ir('memoria')}><span className="cresce"><b>Memória e arquivos</b><small>O que a VYRA já decidiu, por cliente e projeto.</small></span></button></li>
        <li><button onClick={() => ir('conversas')}><span className="cresce"><b>Central de Conversas</b><small>Mensagens e missões dos agentes comerciais.</small></span></button></li>
        <li><button onClick={() => ir('entregas')}><span className="cresce"><b>Caixa de Entregas</b><small>Resultados e relatórios comerciais.</small></span></button></li>
        <li><button onClick={() => ir('historico')}><span className="cresce"><b>Histórico</b><small>Tudo que foi feito, e a cópia de segurança.</small></span></button></li>
        <li><button onClick={() => ir('conta')}><span className="cresce"><b>Sincronização e acesso</b><small>{conta.estado === 'aberta' ? 'Os mesmos dados em todos os aparelhos.' : 'Os dados ficam só neste aparelho.'}</small></span></button></li>
      </ul>
      {ios && <p className="nota">Para instalar no iPhone, toque em Compartilhar e depois em Adicionar à Tela de Início.</p>}
    </>
  );
}
