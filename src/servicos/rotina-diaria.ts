import type { Resultado } from '../armazenamento/armazem';
import { SISTEMA, type Ator } from '../dominio/acesso';
import { COMERCIAIS, digitos, dominio, NIVEIS, nomeComercial, ORIGENS, perfil, type ComercialId, type Lead, type Prova } from '../dominio/comercial';
import type { Comando, Operacao } from '../dominio/operacao';
import { situacaoReal, TENTATIVAS, type Achado, type Execucao, type Local } from '../dominio/rotina';

/** Página realmente aberta na pesquisa. É a prova de cada informação. */
export interface Pagina { url: string; texto: string }
/** O que o agente já sabe: só os próprios leads e as próprias pesquisas. */
export interface Memoria { leads: Lead[]; execucoes: Execucao[] }
/** A pesquisa de verdade roda no servidor (servidor/pesquisa). */
export interface Pesquisador { pesquisar(agente: ComercialId, memoria: Memoria, sinal: AbortSignal): Promise<{ paginas: Pagina[]; achados: unknown; recusados?: string[]; locais?: Local[]; vistos?: string[] }> }
/** Aviso ao dono quando o relatório fica pronto. Nenhum canal está ligado. */
export interface Avisador { avisar(titulo: string, texto: string): Promise<void> }
export const AVISADORES: readonly Avisador[] = [];

const CAMPOS = ['nome', 'segmento', 'cidade', 'estado', 'site', 'instagram', 'telefone', 'necessidade', 'justificativa', 'mensagem', 'fonte'] as const;
const simples = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ');
/**
 * Confere o que a pesquisa devolveu contra as páginas abertas. Negócio que não aparece na fonte é recusado;
 * telefone, site ou Instagram que não aparece em página nenhuma vira "não encontrado".
 */
export function conferirAchados(x: unknown, paginas: Pagina[]): { achados: Achado[]; recusados: string[] } {
  if (!Array.isArray(x) || x.length > 60) throw new Error('O resultado da pesquisa veio em formato inválido.');
  const achados: Achado[] = [], recusados: string[] = [];
  for (const y of x) {
    const nome = typeof y?.nome === 'string' ? y.nome.trim().slice(0, 140) : ''; if (!nome || typeof y.qualificado !== 'boolean' || CAMPOS.some((k) => typeof y[k] !== 'string')) { recusados.push(`${nome || 'Sem nome'}: dados incompletos`); continue; }
    const a = Object.fromEntries(CAMPOS.map((k) => [k, y[k].trim()])) as unknown as Achado; a.qualificado = y.qualificado; const p = paginas.find((z) => z.url === a.fonte);
    Object.assign(a, { whatsapp: '', email: '', endereco: '', observacoes: '' }, Object.fromEntries((['whatsapp', 'email', 'endereco', 'observacoes'] as const).filter((k) => typeof y[k] === 'string').map((k) => [k, y[k].trim()])));
    if (Object.hasOwn(NIVEIS, y.nivel)) a.nivel = y.nivel; if (Object.hasOwn(ORIGENS, y.origem)) a.origem = y.origem;
    if (Array.isArray(y.provas)) a.provas = y.provas.filter((q: Prova) => [q?.campo, q?.valor, q?.url].every((t) => typeof t === 'string') && paginas.some((z) => z.url === q.url));
    if (!p || !/^https?:\/\//.test(a.fonte)) { recusados.push(`${nome}: a fonte não foi aberta na pesquisa`); continue; } if (!simples(p.texto).includes(simples(nome))) { recusados.push(`${nome}: não aparece na fonte`); continue; }
    if (!a.cidade || !/^[A-Z]{2}$/i.test(a.estado)) { recusados.push(`${nome}: sem cidade ou estado`); continue; } if (a.qualificado && !(a.necessidade && a.justificativa && a.mensagem)) { recusados.push(`${nome}: qualificação sem justificativa ou mensagem`); continue; }
    // cada contato precisa estar na página apontada como prova dele, ou na própria fonte do negócio
    const pagina = (campo: string) => paginas.find((z) => z.url === a.provas?.find((q) => q.campo === campo)?.url) ?? p, textoDe = (campo: string) => `${pagina(campo).url} ${pagina(campo).texto}`.toLowerCase();
    const temNumero = (campo: string, v: string) => /^\d{10,11}$/.test(digitos(v)) && (textoDe(campo).match(/\+?[\d(][\d\s().-]{8,}\d/g) ?? []).map(digitos).includes(digitos(v)), palavra = (campo: string, t: string) => new RegExp(`(^|[^a-z0-9._-])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9_-])`).test(textoDe(campo));
    if (!temNumero('telefone', a.telefone)) a.telefone = ''; if (!temNumero('whatsapp', a.whatsapp!)) a.whatsapp = '';
    if (!dominio(a.site) || !palavra('site', dominio(a.site)) && !palavra('site', `www.${dominio(a.site)}`)) a.site = ''; if (!perfil(a.instagram) || !(palavra('instagram', `@${perfil(a.instagram)}`) || textoDe('instagram').includes(`instagram.com/${perfil(a.instagram)}`))) a.instagram = '';
    if (!palavra('email', a.email!.toLowerCase()) || !a.email!.includes('@')) a.email = ''; if (!a.endereco!.split(', ').every((t) => simples(textoDe('endereco')).includes(simples(t)))) a.endereco = '';
    a.provas = a.provas?.filter((q) => !(q.campo in a) || a[q.campo as keyof Achado] !== '');
    achados.push(a);
  }
  return { achados, recusados };
}

/** Onde a rotina lê e grava: o banco, no servidor. */
export interface Cofre { ler(): Operacao | Promise<Operacao>; executar(c: Comando, ator: Ator): Resultado | Promise<Resultado> }

/** Uma rodada de um agente. Só devolve "concluida" depois de o resultado estar gravado. */
export async function rodarAgente(a: Cofre, id: ComercialId, p: Pesquisador, { avisadores = AVISADORES, prazo = 240_000, manual = false } = {}): Promise<string> {
  const i = await a.executar({ tipo: 'iniciarRotina', agente: id, ...(manual ? { manual } : {}) }, SISTEMA); if (!i.ok) return i.erro; let r: string;
  try {
    const o = await a.ler(), sinal = AbortSignal.timeout(prazo), estourou = new Promise<never>((_, nao) => sinal.addEventListener('abort', () => nao(new Error('A pesquisa passou do tempo.'))));
    const { paginas, achados, recusados = [], locais, vistos } = await Promise.race([p.pesquisar(id, { leads: o.leads.filter((l) => l.agente === id), execucoes: o.execucoes.filter((e) => e.agente === id) }, sinal), estourou]); if (!paginas.length) throw new Error('A pesquisa não abriu nenhuma página.');
    const c = conferirAchados(achados, paginas), f = await a.executar({ tipo: 'concluirRotina', execucao: i.id, achados: c.achados, recusados: [...recusados, ...c.recusados], fontes: paginas.map((y) => y.url), locais, vistos }, SISTEMA); if (!f.ok) throw new Error(f.erro); r = 'concluida';
  } catch (e) { r = e instanceof Error ? e.message : 'Falha desconhecida.'; const f = await a.executar({ tipo: 'falharRotina', execucao: i.id, erro: r }, SISTEMA); if (!f.ok) throw new Error(`${r} E não foi possível registrar a falha: ${f.erro}`); }
  // avisa quando há relatório novo, ou quando as tentativas do dia acabaram sem resultado
  const l = (await a.ler()).execucoes, e = l.find((y) => y.id === i.id);
  if (e && (e.situacao === 'concluida' || e.tentativas >= TENTATIVAS)) await Promise.allSettled(avisadores.map((v) => v.avisar(e.situacao === 'concluida' ? 'Relatório diário pronto' : 'A pesquisa diária falhou', linhaDoDia(l, id, e.dia))));
  return r;
}
/** O resumo do MANAGER: números dos registros, um agente por linha, sem somar as duas operações. */
export const linhaDoDia = (l: Execucao[], id: ComercialId, dia: string, agora = Date.now()) => { const e = l.find((y) => y.agente === id && y.dia === dia), s = e && situacaoReal(e, agora); return `${nomeComercial(id)}: ${!e ? 'não rodou' : s === 'falha' ? `falhou. ${e.erro}` : s === 'rodando' ? 'em andamento' : s === 'interrompida' ? 'interrompida antes de terminar' : `${e.contagem!.pesquisados} pesquisados, ${e.contagem!.novos} novos, ${e.contagem!.qualificados} qualificados, ${e.contagem!.descartados} descartados`}`; };
export const resumoDoDia = (l: Execucao[], dia: string, agora?: number) => COMERCIAIS.map((id) => linhaDoDia(l, id, dia, agora)).join('\n');

/** Relatório do MANAGER em texto, com uma seção por departamento. Só usa o que está registrado. */
export function relatorioDoDia(o: Operacao, dia: string, agora = Date.now()) {
  return COMERCIAIS.map((id) => {
    const e = o.execucoes.find((y) => y.agente === id && y.dia === dia), leads = (e?.leads ?? []).map((i) => o.leads.find((l) => l.id === i && l.agente === id)).filter((l): l is Lead => !!l && !l.apagado);
    return [linhaDoDia(o.execucoes, id, dia, agora), ...(e?.locais?.length ? [`Cidades: ${e.locais.map((y) => y.nome).join(', ')}`] : []), ...leads.map((l) => `- ${l.nome}, ${l.cidade}, ${l.estado}. ${l.necessidade} Contato: ${l.whatsapp || l.telefone || l.instagram || l.email || 'não encontrado'}. Fonte: ${l.fonte.split('\n')[0]}`)].join('\n');
  }).join('\n\n');
}
