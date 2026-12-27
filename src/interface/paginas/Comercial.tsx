import { useState } from 'react';
import { agente } from '../../dominio/agentes';
import { CANAIS, COMERCIAIS, destinoDe, digitos, ETAPAS, FORMATOS, indicadores, local, NIVEIS, nomeComercial, ORIGENS, situacaoAbordagem, SITUACOES_LEAD, type Abordagem, type Canal, type ComercialId, type DadosEntrega, type DadosLead, type EtapaOportunidade, type Formato, type Lead, type Origem, type SituacaoLead } from '../../dominio/comercial';
import type { Comando, Operacao } from '../../dominio/operacao';
import { encerrada, STATUS_TAREFA, type Tarefa } from '../../dominio/tarefas';
import { Campo, conta, data, Erro, Links, ListaTarefas, nomeAtor, Opcoes, Registros, SinalTarefa, Vazio, Voltar } from '../comum';
import { armazem, conectado } from '../dados';
import { useConta } from '../nuvem';
import { relatorioDoDia } from '../../servicos/rotina-diaria';
import { situacaoReal } from '../../dominio/rotina';
import { ir } from '../rotas';
import { Decidir } from './Aprovacoes';
import { semear } from './Tarefas';
import type { T } from '../App';

type C = { o: Operacao; titulo: T };
const linhas = (t: string) => t.split('\n').map((x) => x.trim()).filter(Boolean);
export const totais = (e: { encontrados: number; qualificados: number }) => `${conta(e.encontrados, 'lead', 'leads')}, ${conta(e.qualificados, 'qualificado', 'qualificados')}`;
/** Executa um comando e guarda a mensagem de erro para a tela. */
function useComando() { const [erro, setErro] = useState(''); return { erro, limpa: () => setErro(''), faz: (c: Comando) => { const r = armazem.executar(c); setErro(r.ok ? '' : r.erro); return r.ok ? r.id : null; } }; }

export function Numeros({ o, id }: { o: Operacao; id: ComercialId }) {
  const i = indicadores(o.leads, id), l: [number, string][] = [[i.leads, i.leads === 1 ? 'Lead' : 'Leads'], [i.qualificados, i.qualificados === 1 ? 'Qualificado' : 'Qualificados'], [i.enviadas, i.enviadas === 1 ? 'Abordagem enviada' : 'Abordagens enviadas'], [i.respostas, i.respostas === 1 ? 'Resposta' : 'Respostas'], [i.abertas, i.abertas === 1 ? 'Oportunidade aberta' : 'Oportunidades abertas'], [i.ganhas, i.ganhas === 1 ? 'Venda ganha' : 'Vendas ganhas']];
  return <ul className="numeros menor">{l.map(([n, t]) => <li key={t}><strong>{n}</strong><span>{t}</span></li>)}</ul>;
}

export const Conversas = ({ o, titulo }: C) => (
  <><Voltar para="" texto="Escritório" /><h1 ref={titulo} tabIndex={-1}>Central de Conversas</h1><p className="descricao">Uma conversa por agente comercial, com mensagens, missões e resultados.</p>
    <ul className="lista">{COMERCIAIS.map((id) => { const m = o.mensagens.filter((x) => x.agente === id).at(-1), n = o.tarefas.filter((t) => t.agente === id && !encerrada(t)).length; return <li key={id}><button onClick={() => ir(`conversa-${id}`)}><span className="cresce"><b>{nomeComercial(id)}</b><small className="umalinha">{m ? m.texto : 'Nenhuma mensagem ainda.'}</small></span><small className="lado">{n ? conta(n, 'missão', 'missões') : ''}</small></button></li>; })}</ul></>);

type Item = { k: string; em: number; no: React.ReactNode };
const rascunhos: Partial<Record<ComercialId, string>> = {};
export function Conversa({ o, id, titulo }: C & { id: ComercialId }) {
  const [texto, setTexto] = useState(rascunhos[id] ?? ''), [modo, setModo] = useState('mensagem'), { erro, limpa, faz } = useComando(), [antigas, setAntigas] = useState(40), muda = (t: string) => { rascunhos[id] = t; setTexto(t); limpa(); };
  const missoes = o.tarefas.filter((t) => t.agente === id), abertas = missoes.filter((t) => !encerrada(t));
  const itens: Item[] = [
    ...o.mensagens.filter((m) => m.agente === id).map((m) => ({ k: m.id, em: m.em, no: <div className={`balao ${m.autor.tipo === 'humano' ? 'meu' : ''}`}><p>{m.texto}</p><small>{nomeAtor(m.autor)}, {data(m.em)}</small></div> })),
    ...missoes.map((t) => ({ k: t.id, em: t.criadaEm, no: <button className="marco" onClick={() => ir(`tarefa-${t.id}`)}><SinalTarefa s={t.status} /><span className="cresce"><b>{t.titulo}</b><small>Missão, {STATUS_TAREFA[t.status].toLowerCase()}. {data(t.criadaEm)}</small></span></button> })),
    ...o.entregas.filter((e) => e.agente === id).map((e) => ({ k: e.id, em: e.em, no: <button className="marco" onClick={() => ir(`entrega-${e.id}`)}><span className="cresce"><b>{FORMATOS[e.formato]}: {e.missao}</b><small>{totais(e)}. {data(e.em)}</small></span></button> })),
    ...o.execucoes.filter((e) => e.agente === id && e.fim).map((e) => ({ k: e.id, em: e.fim!, no: <button className="marco" onClick={() => ir(`entrega-${e.id}`)}><span className="cresce"><b>Pesquisa diária {situacaoReal(e, Date.now()) === 'concluida' ? 'concluída' : 'falhou'}</b><small>{data(e.fim!)}</small></span></button> })),
  ].sort((a, b) => a.em - b.em);
  const enviar = () => {
    const t = texto.trim(), l = linhas(t)[0] ?? '', nome = l.length > 90 ? `${l.slice(0, 89).trimEnd()}…` : l;
    const r = faz(modo === 'mensagem' ? { tipo: 'enviarMensagem', agente: id, texto } : { tipo: 'criarTarefa', titulo: modo === 'relatorio' && nome ? `Relatório: ${nome}` : nome, descricao: nome === t ? '' : t, agente: id, projeto: null, prioridade: 'media', acao: null }); if (r) { muda(''); setModo('mensagem'); }
  };
  return (
    <>
      <Voltar para="conversas" texto="Central de Conversas" /><h1 ref={titulo} tabIndex={-1}>{nomeComercial(id)}</h1>
      <p className="descricao">{conectado(id) ? agente(id).descricao : 'Este agente ainda não tem IA e não responde por aqui. O que você escrever fica guardado para quando tiver.'}</p>
      {itens.length > antigas && <button className="botao vazado largo" onClick={() => setAntigas(antigas + 60)}>Ver mais antigas</button>}
      {itens.length ? <ol className="conversa">{itens.slice(-antigas).map((i) => <li key={i.k}>{i.no}</li>)}</ol> : <Vazio>Nada por aqui ainda. Escreva a primeira mensagem ou passe uma missão.</Vazio>}
      <form className="formulario" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
        <Campo nome="Enviar como">{(i) => <Opcoes id={i} valor={modo} muda={(v) => { setModo(v); limpa(); }} itens={[['mensagem', 'Mensagem'], ['missao', 'Missão, vira tarefa'], ['relatorio', 'Pedido de relatório, vira tarefa']]} />}</Campo>
        <Campo nome="Texto">{(i) => <textarea id={i} rows={2} maxLength={20000} value={texto} onChange={(e) => muda(e.target.value)} />}</Campo>
        {erro && <Erro>{erro}</Erro>}<button className="botao">{modo === 'mensagem' ? 'Guardar mensagem' : modo === 'missao' ? 'Passar missão' : 'Pedir relatório'}</button>
      </form>
      <div className="acoes"><button className="botao vazado" onClick={() => ir(`leads-${id}`)}>Ver leads</button><button className="botao vazado" onClick={() => ir('entregas')}>Caixa de Entregas</button></div>
      <h2>Missões abertas</h2>{abertas.length ? <ListaTarefas tarefas={abertas} semAgente /> : <Vazio>Nenhuma missão aberta.</Vazio>}
      <h2>Atividades</h2><Registros itens={o.registros.filter((r) => r.agente === id)} />
    </>
  );
}

const FILTROS: [SituacaoLead, string][] = [['novo', 'A analisar'], ['qualificado', 'Qualificados'], ['descartado', 'Descartados']]; const filtros: Partial<Record<ComercialId, SituacaoLead>> = {};
export function Leads({ o, id, titulo }: C & { id: ComercialId }) {
  const meus = o.leads.filter((l) => l.agente === id && !l.apagado), [f, setF] = useState<SituacaoLead>(() => filtros[id] ?? (meus.some((x) => x.situacao === 'qualificado') ? 'qualificado' : 'novo')), [busca, setBusca] = useState(''), q = busca.trim().toLowerCase(), l = meus.filter((x) => (q ? `${x.nome} ${x.cidade} ${x.segmento}`.toLowerCase().includes(q) : x.situacao === f)), [n, setN] = useState(50);
  return (
    <><Voltar para={id} texto={nomeComercial(id)} /><h1 ref={titulo} tabIndex={-1}>Leads</h1><p className="descricao">Lista exclusiva do {nomeComercial(id)}.</p><Numeros o={o} id={id} />
      <button className="botao largo" onClick={() => { missaoDoLead = null; ir(`novo-lead-${id}`); }}>Registrar lead</button>
      {meus.length > 8 && <input className="busca" type="search" aria-label="Buscar lead" placeholder="Buscar por nome ou cidade" value={busca} onChange={(e) => setBusca(e.target.value)} />}
      {!q && <div className="filtros" role="group" aria-label="Filtrar leads">{FILTROS.map(([k, t]) => <button key={k} aria-pressed={k === f} onClick={() => { filtros[id] = k; setF(k); setN(50); }}>{t} <span>{meus.filter((x) => x.situacao === k).length}</span></button>)}</div>}
      {l.length ? <ListaLeads leads={l.slice(0, n)} /> : <Vazio>{meus.length ? 'Nada aqui.' : 'Nenhum lead registrado. Registre um negócio e diga de onde veio a informação.'}</Vazio>}{l.length > n && <button className="botao vazado largo" onClick={() => setN(n + 50)}>Ver mais</button>}</>
  );
}
const ListaLeads = ({ leads }: { leads: Lead[] }) => <ul className="lista">{leads.map((x) => <li key={x.id}><button onClick={() => ir(`lead-${x.id}`)}><span className="cresce"><b>{x.nome}</b><small>{[x.segmento, local(x), x.nivel && `nível ${x.nivel === 'media' ? 'médio' : x.nivel === 'alta' ? 'alto' : 'baixo'}`, !x.telefone && !x.whatsapp && 'sem telefone'].filter(Boolean).join(', ')}</small></span><small className="lado">{x.conferidoEm ? '' : 'Não conferido'}</small></button></li>)}</ul>;

let missaoDoLead: string | null = null;
const VAZIO: DadosLead = { nome: '', segmento: '', cidade: '', estado: '', site: '', instagram: '', telefone: '', email: '', whatsapp: '', endereco: '', necessidade: '', justificativa: '', mensagem: '', observacoes: '', origem: 'busca', fonte: '', missao: null };
function FormularioLead({ o, de, l, fim }: { o: Operacao; de: ComercialId; l?: Lead; fim(id: string): void }) {
  const [d, setD] = useState<DadosLead>(() => { if (!l) return { ...VAZIO, segmento: de === 'vyra-studio-prospect' ? 'Barbearia' : '', missao: missaoDoLead }; return Object.fromEntries(Object.keys(VAZIO).map((k) => [k, l[k as keyof DadosLead] ?? VAZIO[k as keyof DadosLead]])) as unknown as DadosLead; }), { erro, limpa, faz } = useComando(), m = (x: Partial<DadosLead>) => { setD({ ...d, ...x }); limpa(); };
  const texto = (k: Exclude<keyof DadosLead, 'origem' | 'missao'>, nome: string, x: React.InputHTMLAttributes<HTMLInputElement> = {}) => <Campo nome={nome}>{(id) => <input id={id} maxLength={k === 'nome' ? 140 : 300} autoComplete="off" value={d[k]} onChange={(e) => m({ [k]: e.target.value })} {...x} />}</Campo>;
  const area = (k: 'necessidade' | 'justificativa' | 'mensagem' | 'observacoes' | 'fonte', nome: string, dica?: string) => <Campo nome={nome}>{(id) => <textarea id={id} rows={2} maxLength={k === 'fonte' ? 1000 : 20000} placeholder={dica} value={d[k]} onChange={(e) => m({ [k]: e.target.value })} />}</Campo>;
  const missoes = o.tarefas.filter((t) => t.agente === de && (!encerrada(t) || t.id === d.missao));
  return (
    <form className="formulario" onSubmit={(e) => { e.preventDefault(); const id = faz(l ? { tipo: 'editarLead', lead: l.id, ...d } : { tipo: 'criarLead', agente: de, ...d }); if (id) fim(id); }}>
      {texto('nome', 'Nome do negócio')}{texto('segmento', 'Segmento')}<div className="cidade">{texto('cidade', 'Cidade')}{texto('estado', 'Estado', { maxLength: 2, placeholder: 'SP', autoCapitalize: 'characters' })}</div>
      <Campo nome="Origem">{(id) => <Opcoes id={id} valor={d.origem} muda={(v) => m({ origem: v as Origem })} itens={Object.entries(ORIGENS)} />}</Campo>{area('fonte', 'Fonte da informação', 'Endereço da página ou quem indicou')}
      <p className="nota">Registre só contatos públicos do negócio. Se não encontrou, deixe em branco.</p>
      {texto('site', 'Site', { inputMode: 'url' })}{texto('instagram', 'Instagram')}{texto('telefone', 'Telefone', { inputMode: 'tel' })}{texto('whatsapp', 'WhatsApp', { inputMode: 'tel' })}{texto('endereco', 'Endereço')}{texto('email', 'E-mail', { inputMode: 'email' })}
      {area('necessidade', 'Necessidade identificada')}{area('justificativa', 'Justificativa da qualificação')}{area('mensagem', 'Mensagem sugerida')}{area('observacoes', 'Observações')}
      {missoes.length > 0 && <Campo nome="Encontrado na missão">{(id) => <Opcoes id={id} valor={d.missao ?? ''} muda={(v) => m({ missao: v || null })} itens={[['', 'Nenhuma'], ...missoes.map((t): [string, string] => [t.id, t.titulo])]} />}</Campo>}
      {erro && <Erro>{erro}</Erro>}<button className="botao">{l ? 'Salvar alterações' : 'Registrar lead'}</button>
    </form>
  );
}
export const NovoLead = ({ o, id, titulo }: C & { id: ComercialId }) => <><Voltar para={missaoDoLead ? `tarefa-${missaoDoLead}` : `leads-${id}`} texto="Cancelar" /><h1 ref={titulo} tabIndex={-1}>Novo lead</h1><p className="descricao">Vai para a lista do {nomeComercial(id)}.</p><FormularioLead o={o} de={id} fim={(l) => ir(`lead-${l}`, true)} /></>;

export function VerLead({ o, l, titulo }: C & { l: Lead }) {
  const [edita, setEdita] = useState(false), [novo, setNovo] = useState<'abordagem' | 'oportunidade' | null>(null), [apaga, setApaga] = useState(false), { erro, faz } = useComando(), missao = o.tarefas.find((t) => t.id === l.missao);
  if (edita) return <><button className="voltar" onClick={() => setEdita(false)}>Cancelar edição</button><h1 ref={titulo} tabIndex={-1}>Editar lead</h1><FormularioLead o={o} de={l.agente} l={l} fim={() => setEdita(false)} /></>;
  if (l.apagado) return <><Voltar para={`leads-${l.agente}`} texto="Leads" /><h1 ref={titulo} tabIndex={-1}>Dados apagados</h1><p className="descricao">Só o endereço da fonte ficou guardado, para este negócio não voltar numa próxima pesquisa.</p><Links itens={linhas(l.fonte)} /></>;
  const contato: [string, string][] = [['Site', l.site], ['Instagram', l.instagram], ['Telefone', l.telefone], ['WhatsApp', l.whatsapp ?? ''], ['E-mail', l.email], ['Endereço', l.endereco ?? '']], blocos: [string, string][] = [['Necessidade identificada', l.necessidade], ['Justificativa', l.justificativa], ['Mensagem sugerida', l.mensagem], ['Observações', l.observacoes]];
  return (
    <>
      <Voltar para={`leads-${l.agente}`} texto="Leads" /><h1 ref={titulo} tabIndex={-1}>{l.nome}</h1><p className="descricao">{[l.segmento, local(l)].filter(Boolean).join(', ') || 'Segmento e cidade não informados'}</p>
      {!l.conferidoEm && <section className="decisao"><b>Dados não conferidos</b><p>Abra a fonte e confirme antes de usar.</p><div className="acoes"><button className="botao" onClick={() => faz({ tipo: 'conferirLead', lead: l.id })}>Conferi os dados</button></div></section>}
      <dl className="ficha">
        <div><dt>Situação</dt><dd>{SITUACOES_LEAD[l.situacao]}</dd></div>{l.nivel && <div><dt>Qualificação</dt><dd>{NIVEIS[l.nivel]}</dd></div>}<div><dt>Lista</dt><dd>{nomeComercial(l.agente)}</dd></div>{contato.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || <span className="falta">Não encontrado</span>}</dd></div>)}
        <div><dt>Origem</dt><dd>{ORIGENS[l.origem]}</dd></div><div><dt>Pesquisado em</dt><dd>{data(l.pesquisadoEm)}</dd></div>{missao && <div><dt>Missão</dt><dd><button className="elo" onClick={() => ir(`tarefa-${missao.id}`)}>{missao.titulo}</button></dd></div>}
      </dl>
      <h2>Fonte</h2><Links itens={linhas(l.fonte)} />{!!l.provas?.length && <details><summary>De onde saiu cada informação</summary><ul className="links">{l.provas.map((p, i) => <li key={i}>{PROVAS[p.campo] ?? p.campo}: {p.valor}. <a className="elo" href={/^https?:\/\//.test(p.url) ? p.url : undefined} target="_blank" rel="noreferrer noopener">Ver a página</a></li>)}</ul></details>}{l.origem === 'mapa' && l.fonte.includes('openstreetmap.org') && <Creditos />}{l.origem === 'cadastro' && <p className="nota curta">Dados do CNPJ, da Receita Federal, pela busca pública Minha Receita.</p>}{blocos.filter(([, v]) => v).map(([k, v]) => <div key={k}><h2>{k}</h2><p className="livre">{v}</p></div>)}
      {erro && <Erro>{erro}</Erro>}
      <div className="acoes topo">{l.situacao !== 'qualificado' && <button className="botao" onClick={() => faz({ tipo: 'avaliarLead', lead: l.id, situacao: 'qualificado' })}>Qualificar</button>}<button className="botao vazado" onClick={() => setEdita(true)}>Editar</button>{l.situacao !== 'descartado' && <button className="botao vazado" onClick={() => faz({ tipo: 'avaliarLead', lead: l.id, situacao: 'descartado' })}>Descartar</button>}{l.situacao !== 'novo' && <button className="botao vazado" onClick={() => faz({ tipo: 'avaliarLead', lead: l.id, situacao: 'novo' })}>Voltar para análise</button>}</div>
      <h2>Oportunidades</h2>
      {l.oportunidades.length ? <ul className="entregas">{l.oportunidades.map((x) => <li key={x.id}><b>{x.titulo}</b>{x.proximoPasso && <p>{x.proximoPasso}</p>}<small>Desde {data(x.em)}</small><Campo nome="Etapa">{(id) => <Opcoes id={id} valor={x.etapa} muda={(v) => faz({ tipo: 'moverOportunidade', lead: l.id, oportunidade: x.id, etapa: v as EtapaOportunidade })} itens={Object.entries(ETAPAS)} />}</Campo></li>)}</ul> : <Vazio>{l.situacao === 'qualificado' ? 'Nenhuma oportunidade aberta.' : 'Qualifique o lead para abrir uma oportunidade.'}</Vazio>}
      {l.situacao === 'qualificado' && (novo === 'oportunidade' ? <NovaOportunidade l={l} fim={() => setNovo(null)} /> : <button className="botao vazado largo" onClick={() => setNovo('oportunidade')}>Abrir oportunidade</button>)}
      <h2>Abordagens</h2><p className="nota curta">Nada é enviado sozinho. Você aprova, envia pelo seu aplicativo e marca aqui.</p>
      {l.abordagens.map((a) => <VerAbordagem key={a.id} o={o} l={l} a={a} />)}
      {l.situacao !== 'descartado' && (novo === 'abordagem' ? <NovaAbordagem l={l} fim={() => setNovo(null)} /> : <button className="botao vazado largo" onClick={() => setNovo('abordagem')}>Preparar abordagem</button>)}
      <h2>Histórico</h2><Registros itens={o.registros.filter((r) => r.lead === l.id)} />
      <h2>Pedido de exclusão</h2>{apaga ? <div className="decisao"><p>Os contatos, as abordagens e as oportunidades deste lead serão apagados. Não dá para desfazer.</p><div className="acoes"><button className="botao" onClick={() => faz({ tipo: 'apagarLead', lead: l.id })}>Apagar os dados</button><button className="botao vazado" onClick={() => setApaga(false)}>Cancelar</button></div></div> : <><p className="nota curta">Se o negócio pedir para sair da sua lista, apague os dados dele aqui.</p><button className="botao vazado largo" onClick={() => setApaga(true)}>Apagar os dados deste lead</button></>}
    </>
  );
}
const PROVAS: Record<string, string> = { nome: 'Nome', telefone: 'Telefone', whatsapp: 'WhatsApp', instagram: 'Instagram', email: 'E-mail', endereco: 'Endereço', site: 'Site', oportunidade: 'Oportunidade' };
/** A licença do OpenStreetMap pede o crédito onde os dados aparecem. */
export const Creditos = () => <p className="nota curta">Dados do mapa: <a className="elo" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer noopener">colaboradores do OpenStreetMap</a>.</p>;
function NovaOportunidade({ l, fim }: { l: Lead; fim(): void }) {
  const [t, setT] = useState(''), [p, setP] = useState(''), { erro, faz } = useComando();
  return <form className="formulario" onSubmit={(e) => { e.preventDefault(); if (faz({ tipo: 'criarOportunidade', lead: l.id, titulo: t, proximoPasso: p })) fim(); }}><Campo nome="O que pode ser vendido">{(id) => <input id={id} autoFocus maxLength={140} value={t} onChange={(e) => setT(e.target.value)} />}</Campo><Campo nome="Próximo passo">{(id) => <input id={id} maxLength={500} value={p} onChange={(e) => setP(e.target.value)} />}</Campo>{erro && <Erro>{erro}</Erro>}<div className="acoes"><button className="botao">Guardar oportunidade</button><button type="button" className="botao vazado" onClick={fim}>Cancelar</button></div></form>;
}
function NovaAbordagem({ l, fim }: { l: Lead; fim(): void }) {
  const canais = (Object.keys(CANAIS) as Canal[]).filter((c) => destinoDe(l, c)), [canal, setCanal] = useState<Canal>(canais[0]), [t, setT] = useState(l.mensagem), { erro, faz } = useComando();
  if (!canais.length) return <div className="decisao"><p>Este lead não tem nenhum contato. Edite o lead e registre um contato público primeiro.</p><div className="acoes"><button className="botao vazado" onClick={fim}>Entendi</button></div></div>;
  return <form className="formulario" onSubmit={(e) => { e.preventDefault(); if (faz({ tipo: 'prepararAbordagem', lead: l.id, canal, mensagem: t })) fim(); }}><Campo nome="Canal">{(id) => <Opcoes id={id} valor={canal} muda={(v) => setCanal(v as Canal)} itens={canais.map((c) => [c, `${CANAIS[c]}: ${destinoDe(l, c)}`])} />}</Campo><Campo nome="Mensagem">{(id) => <textarea id={id} rows={4} maxLength={20000} value={t} onChange={(e) => setT(e.target.value)} />}</Campo>{erro && <Erro>{erro}</Erro>}<div className="acoes"><button className="botao">Pedir aprovação</button><button type="button" className="botao vazado" onClick={fim}>Cancelar</button></div></form>;
}
function VerAbordagem({ o, l, a }: { o: Operacao; l: Lead; a: Abordagem }) {
  const p = o.aprovacoes.find((x) => x.id === a.aprovacao), { erro, faz } = useComando(), [resposta, setResposta] = useState<string | null>(null), [copiado, setCopiado] = useState('');
  const copiar = async () => { try { await navigator.clipboard.writeText(a.mensagem); setCopiado('Mensagem copiada.'); } catch { setCopiado('Não deu para copiar. Selecione o texto acima.'); } };
  return (
    <section className="abordagem" aria-label={`Abordagem por ${CANAIS[a.canal]}`}>
      <b>{CANAIS[a.canal]}: {a.destino}</b><p className="livre">{a.mensagem}</p><small>{situacaoAbordagem(a, o.aprovacoes)}, {data(a.resposta?.em ?? a.enviadaEm ?? a.em)}</small>{a.resposta && <p className="livre resposta">{a.resposta.texto}</p>}
      {p?.situacao === 'pendente' && <Decidir a={p} />}{erro && <Erro>{erro}</Erro>}
      {p?.situacao === 'aprovada' && <div className="acoes"><button className="botao" onClick={copiar}>Copiar mensagem</button>{a.canal === 'whatsapp' && /^\d{10,11}$/.test(digitos(a.destino)) && <a className="botao vazado" href={`https://wa.me/55${digitos(a.destino)}?text=${encodeURIComponent(a.mensagem)}`} target="_blank" rel="noreferrer noopener">Abrir no WhatsApp</a>}<button className="botao vazado" onClick={() => faz({ tipo: 'registrarEnvio', lead: l.id, abordagem: a.id })}>Já enviei</button></div>}<p className="retorno" role="status">{copiado}</p>
      {a.enviadaEm && !a.resposta && (resposta === null ? <button className="botao vazado" onClick={() => setResposta('')}>Registrar resposta</button> : <form className="formulario" onSubmit={(e) => { e.preventDefault(); if (faz({ tipo: 'registrarResposta', lead: l.id, abordagem: a.id, resposta })) setResposta(null); }}><Campo nome="O que responderam">{(id) => <textarea id={id} rows={2} maxLength={20000} autoFocus value={resposta} onChange={(e) => setResposta(e.target.value)} />}</Campo><button className="botao">Guardar resposta</button></form>)}
    </section>
  );
}

/** Entregas de uma missão, dentro da tarefa. */
export function EntregasDaMissao({ o, t }: { o: Operacao; t: Tarefa }) {
  const de = t.agente as ComercialId, l = o.entregas.filter((e) => e.tarefa === t.id), leads = o.leads.filter((x) => x.missao === t.id), [d, setD] = useState<(DadosEntrega & { arquivos: string }) | null>(null), { erro, faz } = useComando();
  const area = (k: 'informacoes' | 'observacoes' | 'pendencias' | 'arquivos', nome: string) => <Campo nome={nome}>{(id) => <textarea id={id} rows={2} maxLength={20000} value={d![k]} onChange={(e) => setD({ ...d!, [k]: e.target.value })} />}</Campo>;
  return (
    <>
      <h2>Leads desta missão</h2>{leads.length ? <ListaLeads leads={leads} /> : <Vazio>Nenhum lead ligado a esta missão.</Vazio>}{!encerrada(t) && <button className="botao vazado largo" onClick={() => { missaoDoLead = t.id; ir(`novo-lead-${de}`); }}>Registrar lead nesta missão</button>}
      <h2>Entregas</h2>{l.length ? <ul className="lista">{l.map((e) => <LinhaEntrega key={e.id} id={e.id} titulo={FORMATOS[e.formato]} texto={totais(e)} em={e.em} />)}</ul> : <Vazio>Nenhuma entrega registrada.</Vazio>}
      {t.status !== 'cancelada' && (d ? <form className="formulario" onSubmit={(e) => { e.preventDefault(); const { arquivos, ...x } = d; if (faz({ tipo: 'entregarMissao', tarefa: t.id, ...x, anexos: linhas(arquivos) })) setD(null); }}>
        <Campo nome="Tipo">{(id) => <Opcoes id={id} valor={d.formato} muda={(v) => setD({ ...d, formato: v as Formato })} itens={Object.entries(FORMATOS)} />}</Campo>{area('informacoes', 'Informações coletadas')}{area('observacoes', 'Observações')}{area('pendencias', 'Pendências')}{area('arquivos', 'Links de arquivos, um por linha')}
        <p className="nota">A quantidade de leads é contada do que está ligado a esta missão.</p>{erro && <Erro>{erro}</Erro>}<div className="acoes"><button className="botao">Entregar</button><button type="button" className="botao vazado" onClick={() => setD(null)}>Cancelar</button></div></form>
        : <button className="botao vazado largo" onClick={() => setD({ formato: 'resultado', informacoes: '', observacoes: '', pendencias: '', anexos: [], arquivos: '' })}>Registrar entrega</button>)}
    </>
  );
}
export const LinhaEntrega = ({ id, titulo, texto, em }: { id: string; titulo: string; texto: string; em: number }) => <li><button onClick={() => ir(`entrega-${id}`)}><span className="cresce"><b>{titulo}</b><small>{texto}</small></span><small className="lado">{data(em)}</small></button></li>;

/** Na página do MANAGER: um bloco por agente, sem somar as duas operações. */
export function Coordenacao({ o }: { o: Operacao }) {
  const dia = o.execucoes.map((e) => e.dia).sort().at(-1), texto = dia ? relatorioDoDia(o, dia) : '', [copiado, setCopiado] = useState(''), nuvem = useConta();
  return <><h2>Comercial</h2><ul className="lista">{COMERCIAIS.map((id) => { const i = indicadores(o.leads, id), n = o.tarefas.filter((t) => t.agente === id && !encerrada(t)).length; return <li key={id}><button onClick={() => ir(`conversa-${id}`)}><span className="cresce"><b>{nomeComercial(id)}</b><small>{totais({ encontrados: i.leads, qualificados: i.qualificados })}</small></span><small className="lado">{n ? conta(n, 'missão', 'missões') : 'Sem missão'}</small></button></li>; })}
    <li><button onClick={() => ir('entregas')}><span className="cresce"><b>Caixa de Entregas</b><small>Resultados e relatórios dos dois agentes.</small></span></button></li></ul>
    <h2>Relatório comercial</h2>{dia ? <>{texto.split('\n\n').map((b, i) => <p key={i} className="livre">{b}</p>)}<div className="acoes"><button className="botao vazado" onClick={async () => { try { await navigator.clipboard.writeText(texto); setCopiado('Relatório copiado.'); } catch { setCopiado('Não deu para copiar.'); } }}>Copiar relatório</button></div><p className="retorno" role="status">{copiado}</p></> : <Vazio>{nuvem.estado === 'aberta' ? 'O relatório aparece depois da primeira pesquisa.' : 'O relatório aparece quando a pesquisa diária estiver ativa.'}</Vazio>}</>;
}

export function PerfilComercial({ o, id }: { o: Operacao; id: ComercialId }) {
  const f = agente(id).ficha!, lista = (l: string[]) => <ul className="topicos">{l.map((x) => <li key={x}>{x}</li>)}</ul>;
  return <><Numeros o={o} id={id} /><div className="acoes"><button className="botao" onClick={() => ir(`conversa-${id}`)}>Abrir conversa</button><button className="botao vazado" onClick={() => ir(`leads-${id}`)}>Ver leads</button><button className="botao vazado" onClick={() => { semear({ agente: id }); ir('nova-tarefa'); }}>Nova missão</button></div>
    <h2>Missão</h2><p>{f.missao}</p>{f.regiao && <><h2>Região</h2><p>{f.regiao}</p></>}<details><summary>Público e responsabilidades</summary><h2>Público</h2>{lista(f.publico)}<h2>Responsabilidades</h2>{lista(f.responsabilidades)}</details></>;
}
