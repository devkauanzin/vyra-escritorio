import { useEffect, useState } from 'react';
import { ARQUIVOS_ACEITOS, CAMADAS, SITUACAO_MEMORIA, type Camada, type DadosLembranca, type Lembranca } from '../../dominio/memoria';
import type { Operacao } from '../../dominio/operacao';
import { Campo, data, Erro, Opcoes, Vazio, Voltar } from '../comum';
import { apagar, baixarArquivo, emBase64, lembrar, lerMemoria, salvarNoAparelho, situar, tamanho, useCentral } from '../manager';
import { useConta } from '../nuvem';
import { ir } from '../rotas';
import type { T } from '../App';

const MAX = 2_500_000, normal = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const EXPLICA: Record<Camada, string> = { global: 'Vale para todo pedido da VYRA.', cliente: 'Só aparece nos pedidos deste cliente.', projeto: 'Só aparece nos pedidos deste projeto.', modelo: 'Medidas, formatos e exemplos para reaproveitar.', historico: 'Decisões importantes, com data. Não mudam depois de registradas.' };
const donoDe = (o: Operacao, m: Lembranca) => (m.camada === 'projeto' ? o.projetos.find((p) => p.id === m.dono)?.nome ?? m.donoNome ?? '' : m.donoNome);
function useMemoria() { const c = useCentral(), aberta = useConta().estado === 'aberta', [erro, setErro] = useState(''); useEffect(() => { if (aberta) void lerMemoria().then(setErro); }, [aberta]); return { itens: c.memoria, erro, aberta }; }
const Espera = ({ erro, aberta }: { erro: string; aberta: boolean }) => (erro ? <Erro>{erro}</Erro> : <Vazio>{aberta ? 'Carregando.' : 'A memória fica no servidor, e este aparelho está sem contato com ele.'}</Vazio>);

let filtro: Camada = 'global';
export function Memoria({ o, titulo }: { o: Operacao; titulo: T }) {
  const { itens, erro, aberta } = useMemoria(), [camada, setCamada] = useState(filtro), [busca, setBusca] = useState(''), [aviso, setAviso] = useState('');
  const propostas = itens?.filter((m) => m.situacao === 'proposta') ?? [], q = normal(busca.trim()), l = (itens ?? []).filter((m) => m.situacao !== 'proposta' && (q ? normal(`${m.titulo} ${m.conteudo} ${donoDe(o, m)} ${m.etiquetas.join(' ')} ${m.arquivo?.nome ?? ''}`).includes(q) : m.camada === camada && m.situacao === 'valendo'));
  const arquivadas = q ? [] : (itens ?? []).filter((m) => m.situacao === 'arquivada' && m.camada === camada);
  const Linhas = ({ l }: { l: Lembranca[] }) => <ul className="lista">{l.toSorted((a, b) => donoDe(o, a).localeCompare(donoDe(o, b)) || b.mudouEm - a.mudouEm).map((m) => <li key={m.id}><button onClick={() => ir(`lembranca-${m.id}`)}><span className="cresce"><b>{m.titulo}</b><small>{[donoDe(o, m), q && CAMADAS[m.camada], m.arquivo && `Arquivo, ${tamanho(m.arquivo.tamanho)}`, m.sempre && 'Entra em todo pedido', m.situacao === 'arquivada' && 'Arquivada'].filter(Boolean).join(', ') || m.conteudo.split('\n')[0]}</small></span></button></li>)}</ul>;
  return (
    <><Voltar para="central" texto="Central de Comando" /><h1 ref={titulo} tabIndex={-1}>Memória e arquivos</h1><p className="descricao">O que o MANAGER consulta antes de trabalhar. Ele pode sugerir, mas só você confirma.</p>
      {!itens ? <Espera erro={erro} aberta={aberta} /> : <>
        <button className="botao largo" onClick={() => ir('nova-lembranca')}>Guardar algo novo</button>
        {propostas.length > 0 && <section aria-label="Sugestões do MANAGER"><h2>Sugestões do MANAGER</h2>{propostas.map((m) => <div key={m.id} className="decisao"><div><b>{m.titulo}</b><small>{[CAMADAS[m.camada], donoDe(o, m)].filter(Boolean).join(', ')}</small></div><p className="livre">{m.conteudo}</p><div className="acoes"><button className="botao" onClick={async () => setAviso(await situar(m.id, 'valendo') || 'Guardado.')}>Guardar</button><button className="botao vazado" onClick={async () => setAviso(await situar(m.id, 'arquivada') || 'Descartado.')}>Descartar</button></div></div>)}</section>}
        <p className="retorno" role="status">{aviso}</p>
        <Campo nome="Procurar">{(id) => <input id={id} type="search" value={busca} maxLength={80} onChange={(e) => setBusca(e.target.value)} />}</Campo>
        {!q && <><div className="filtros quebra" role="group" aria-label="Onde está guardado">{(Object.keys(CAMADAS) as Camada[]).map((k) => <button key={k} aria-pressed={k === camada} onClick={() => { filtro = k; setCamada(k); }}>{CAMADAS[k]} <span>{itens.filter((m) => m.camada === k && m.situacao === 'valendo').length}</span></button>)}</div><p className="nota curta">{EXPLICA[camada]}</p></>}
        {l.length ? <Linhas l={l} /> : <Vazio>{q ? 'Nada encontrado.' : 'Nada guardado aqui ainda.'}</Vazio>}
        {arquivadas.length > 0 && <details><summary>Arquivadas ({arquivadas.length})</summary><Linhas l={arquivadas} /></details>}
        <div className="acoes topo"><button className="botao vazado" onClick={() => salvarNoAparelho(`memoria-vyra-${new Date().toLocaleDateString('sv')}.json`, 'application/json', JSON.stringify(itens, null, 1))}>Baixar cópia da memória</button></div><p className="nota curta">A cópia leva os textos. Os arquivos são baixados um a um.</p></>}</>
  );
}

function Formulario({ o, m, fim }: { o: Operacao; m?: Lembranca; fim?(): void }) {
  const [d, setD] = useState<DadosLembranca>(m ?? { camada: filtro, dono: null, donoNome: '', titulo: '', conteudo: '', etiquetas: [], sempre: false }), [marcas, setMarcas] = useState(m?.etiquetas.join(', ') ?? ''), [arq, setArq] = useState<File | null>(null), [erro, setErro] = useState(''), [indo, setIndo] = useState(false), u = (x: Partial<DadosLembranca>) => { setD({ ...d, ...x }); setErro(''); };
  const enviar = async () => {
    if (arq && arq.size > MAX) { setErro('O arquivo passa de 2,5 MB.'); return; } if (arq && !(arq.name.split('.').at(-1)!.toLowerCase() in ARQUIVOS_ACEITOS)) { setErro(`Tipo de arquivo não aceito. Use: ${Object.keys(ARQUIVOS_ACEITOS).join(', ')}.`); return; }
    setIndo(true); let a: { nome: string; base64: string } | undefined; try { if (arq) a = { nome: arq.name, base64: await emBase64(arq) }; } catch (e) { setErro((e as Error).message); setIndo(false); return; }
    const { camada, dono, donoNome, conteudo, sempre } = d, r = await lembrar({ camada, dono, donoNome, conteudo, sempre, titulo: d.titulo.trim() || arq?.name.slice(0, 140) || '', etiquetas: marcas.split(',').map((x) => x.trim()).filter(Boolean) }, a, m?.id); setIndo(false); if ('erro' in r) setErro(r.erro); else if (fim) fim(); else { filtro = d.camada; ir(`lembranca-${r.id}`, true); }
  };
  return (
    <form className="formulario" onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
      {!m && <Campo nome="Onde guardar">{(id) => <Opcoes id={id} valor={d.camada} muda={(v) => u({ camada: v as Camada, dono: null, donoNome: '' })} itens={Object.entries(CAMADAS)} />}</Campo>}{!m && <p className="nota">{EXPLICA[d.camada]}</p>}
      {!m && d.camada === 'projeto' && <Campo nome="Projeto">{(id) => <Opcoes id={id} valor={d.dono ?? ''} muda={(v) => u({ dono: v || null, donoNome: o.projetos.find((p) => p.id === v)?.nome ?? '' })} itens={[['', 'Escolha'], ...o.projetos.map((p): [string, string] => [p.id, p.nome])]} />}</Campo>}
      {!m && (d.camada === 'cliente' || d.camada === 'modelo') && <Campo nome={d.camada === 'cliente' ? 'Cliente' : 'Cliente, se for só de um'}>{(id) => <input id={id} value={d.donoNome} maxLength={140} autoComplete="off" onChange={(e) => u({ donoNome: e.target.value })} />}</Campo>}
      <Campo nome="Título">{(id) => <input id={id} value={d.titulo} maxLength={140} autoComplete="off" onChange={(e) => u({ titulo: e.target.value })} />}</Campo>
      <Campo nome={m?.arquivo || arq ? 'Sobre o arquivo' : 'O que lembrar'}>{(id) => <textarea id={id} rows={4} maxLength={20000} value={d.conteudo} onChange={(e) => u({ conteudo: e.target.value })} />}</Campo>
      {!m && <Campo nome="Arquivo, se houver">{(id) => <input id={id} type="file" accept={Object.keys(ARQUIVOS_ACEITOS).map((x) => `.${x}`).join(',')} onChange={(e) => { setArq(e.target.files?.[0] ?? null); setErro(''); }} />}</Campo>}
      <Campo nome="Etiquetas, separadas por vírgula">{(id) => <input id={id} value={marcas} maxLength={400} autoComplete="off" placeholder="Ex.: carrossel, clínica" onChange={(e) => setMarcas(e.target.value)} />}</Campo>
      {d.camada !== 'historico' && <fieldset className="uma"><label><input type="checkbox" checked={d.sempre} onChange={(e) => u({ sempre: e.target.checked })} />Entra em todo pedido {d.camada === 'cliente' ? 'deste cliente' : d.camada === 'projeto' ? 'deste projeto' : ''}</label></fieldset>}
      <p className="nota">Não guarde senhas, documentos ou dados pessoais de terceiros.</p>
      {erro && <Erro>{erro}</Erro>}<button className="botao" disabled={indo}>{indo ? 'Guardando' : m ? 'Salvar nova versão' : 'Guardar'}</button>
    </form>
  );
}
export function NovaLembranca({ o, titulo }: { o: Operacao; titulo: T }) { return <><Voltar para="memoria" texto="Cancelar" /><h1 ref={titulo} tabIndex={-1}>Guardar na memória</h1><Formulario o={o} /></>; }

export function VerLembranca({ o, id, titulo }: { o: Operacao; id: string; titulo: T }) {
  const { itens, erro, aberta } = useMemoria(), m = itens?.find((x) => x.id === id), [edita, setEdita] = useState(false), [falha, setFalha] = useState(''), [confirma, setConfirma] = useState(false);
  if (!m) return <><Voltar para="memoria" texto="Memória e arquivos" /><h1 ref={titulo} tabIndex={-1}>{itens ? 'Não encontrado' : 'Memória'}</h1>{itens ? <Vazio>Este item foi apagado.</Vazio> : <Espera erro={erro} aberta={aberta} />}</>;
  if (edita) return <><button className="voltar" onClick={() => setEdita(false)}>Cancelar edição</button><h1 ref={titulo} tabIndex={-1}>Editar</h1><Formulario o={o} m={m} fim={() => setEdita(false)} /></>;
  return (
    <><Voltar para="memoria" texto="Memória e arquivos" /><h1 ref={titulo} tabIndex={-1}>{m.titulo}</h1>
      {m.conteudo && <p className="livre">{m.conteudo}</p>}{falha && <Erro>{falha}</Erro>}
      <dl className="ficha topo"><div><dt>Guardado em</dt><dd>{[CAMADAS[m.camada], donoDe(o, m)].filter(Boolean).join(', ')}</dd></div><div><dt>Situação</dt><dd>{SITUACAO_MEMORIA[m.situacao]}</dd></div>{m.arquivo && <div><dt>Arquivo</dt><dd>{m.arquivo.nome}, {tamanho(m.arquivo.tamanho)}</dd></div>}{m.etiquetas.length > 0 && <div><dt>Etiquetas</dt><dd>{m.etiquetas.join(', ')}</dd></div>}<div><dt>Uso</dt><dd>{m.camada === 'historico' ? 'Só consulta' : m.sempre ? 'Entra em todo pedido' : 'Quando combina com o pedido'}</dd></div>
        <div><dt>Origem</dt><dd>{m.origem.startsWith('pedido:') ? <button className="elo" onClick={() => ir(`pedido-${m.origem.slice(7)}`)}>Sugestão do MANAGER</button> : m.origem === 'inicial' ? 'Regras da VYRA' : `Você, ${data(m.criadaEm)}`}</dd></div><div><dt>Versão</dt><dd>{m.versao}</dd></div></dl>
      <div className="acoes">{m.arquivo && <button className="botao" onClick={async () => setFalha(await baixarArquivo(m.id))}>Baixar arquivo</button>}{m.situacao === 'valendo' && m.camada !== 'historico' && <button className={`botao ${m.arquivo ? 'vazado' : ''}`} onClick={() => setEdita(true)}>Editar</button>}
        {m.situacao === 'valendo' ? <button className="botao vazado" onClick={async () => setFalha(await situar(m.id, 'arquivada'))}>Arquivar</button> : <button className="botao" onClick={async () => setFalha(await situar(m.id, 'valendo'))}>{m.situacao === 'proposta' ? 'Guardar' : 'Restaurar'}</button>}
        {m.situacao === 'arquivada' && (confirma ? <button className="botao vazado" autoFocus onBlur={() => setConfirma(false)} onClick={async () => { const e = await apagar(m.id); if (e) setFalha(e); else ir('memoria', true); }}>Apagar para sempre</button> : <button className="botao vazado" onClick={() => setConfirma(true)}>Apagar</button>)}</div>
      {m.anteriores.length > 0 && <details><summary>Versões anteriores</summary><ol className="registros">{m.anteriores.toReversed().map((v) => <li key={v.versao}><b>{v.titulo}</b><p className="livre">{v.conteudo}</p><small>Versão {v.versao}, {data(v.em)}</small></li>)}</ol></details>}</>
  );
}
