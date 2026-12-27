import type { Armazem } from '../armazenamento/armazem';
import { SISTEMA } from '../dominio/acesso';
import { COMERCIAIS, digitos, dominio, nomeComercial, perfil, type ComercialId, type Lead } from '../dominio/comercial';
import { TENTATIVAS, type Achado, type Execucao } from '../dominio/rotina';

/** Página realmente aberta na pesquisa. É a prova de cada informação. */
export interface Pagina { url: string; texto: string }
/** Pesquisa e IA, no servidor. Nenhum está ligado: por isso a rotina não roda. */
export interface Pesquisador { pesquisar(agente: ComercialId, conhecidos: Pick<Lead, 'nome' | 'cidade' | 'site'>[], sinal: AbortSignal): Promise<{ paginas: Pagina[]; achados: unknown }> }
/** Aviso ao dono quando o relatório fica pronto. Nenhum canal está ligado. */
export interface Avisador { avisar(titulo: string, texto: string): Promise<void> }
export const PESQUISADORES: ReadonlyMap<ComercialId, Pesquisador> = new Map();
export const AVISADORES: readonly Avisador[] = [];

const CAMPOS = ['nome', 'segmento', 'cidade', 'estado', 'site', 'instagram', 'telefone', 'necessidade', 'justificativa', 'mensagem', 'fonte'] as const;
const simples = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ');
/**
 * Confere o que a IA devolveu contra as páginas abertas. Negócio que não aparece na fonte é recusado;
 * telefone, site ou Instagram que não aparece em página nenhuma vira "não encontrado".
 */
export function conferirAchados(x: unknown, paginas: Pagina[]): { achados: Achado[]; recusados: string[] } {
  if (!Array.isArray(x) || x.length > 60) throw new Error('O resultado da pesquisa veio em formato inválido.');
  const achados: Achado[] = [], recusados: string[] = [];
  for (const y of x) {
    const nome = typeof y?.nome === 'string' ? y.nome.trim().slice(0, 140) : ''; if (!nome || typeof y.qualificado !== 'boolean' || CAMPOS.some((k) => typeof y[k] !== 'string')) { recusados.push(`${nome || 'Sem nome'}: dados incompletos`); continue; }
    const a = Object.fromEntries(CAMPOS.map((k) => [k, y[k].trim()])) as unknown as Achado; a.qualificado = y.qualificado; const p = paginas.find((z) => z.url === a.fonte);
    if (!p || !/^https?:\/\//.test(a.fonte)) { recusados.push(`${nome}: a fonte não foi aberta na pesquisa`); continue; } if (!simples(p.texto).includes(simples(nome))) { recusados.push(`${nome}: não aparece na fonte`); continue; }
    if (!a.cidade || !/^[A-Z]{2}$/i.test(a.estado)) { recusados.push(`${nome}: sem cidade ou estado`); continue; } if (a.qualificado && !(a.necessidade && a.justificativa && a.mensagem)) { recusados.push(`${nome}: qualificação sem justificativa ou mensagem`); continue; }
    // o contato precisa estar na própria fonte do negócio: em outra página, poderia ser de outra empresa
    const texto = `${p.url} ${p.texto}`.toLowerCase(), numeros = (p.texto.match(/\+?[\d(][\d\s().-]{8,}\d/g) ?? []).map(digitos), palavra = (t: string) => new RegExp(`(^|[^a-z0-9._-])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9_-])`).test(texto);
    if (!/^\d{10,11}$/.test(digitos(a.telefone)) || !numeros.includes(digitos(a.telefone))) a.telefone = '';
    if (!dominio(a.site) || !palavra(dominio(a.site)) && !palavra(`www.${dominio(a.site)}`)) a.site = ''; if (!perfil(a.instagram) || !(palavra(`@${perfil(a.instagram)}`) || texto.includes(`instagram.com/${perfil(a.instagram)}`))) a.instagram = '';
    achados.push(a);
  }
  return { achados, recusados };
}

/** Uma rodada, chamada pelo relógio do servidor. Os dois agentes são independentes: a falha de um não para o outro. */
export async function rodarRotina(a: Armazem, pesquisadores = PESQUISADORES, avisadores = AVISADORES, prazo = 10 * 60_000): Promise<Partial<Record<ComercialId, string>>> {
  const r: Partial<Record<ComercialId, string>> = {}, rodou: string[] = [];
  await Promise.all(COMERCIAIS.map(async (id) => {
    const p = pesquisadores.get(id); if (!p) { r[id] = 'Sem pesquisador ligado.'; return; }
    const i = a.executar({ tipo: 'iniciarRotina', agente: id }, SISTEMA); if (!i.ok) { r[id] = i.erro; return; } rodou.push(i.id);
    try {
      const sinal = AbortSignal.timeout(prazo), estourou = new Promise<never>((_, nao) => sinal.addEventListener('abort', () => nao(new Error('A pesquisa passou do tempo.'))));
      const { paginas, achados } = await Promise.race([p.pesquisar(id, a.ler().leads.filter((l) => l.agente === id).map(({ nome, cidade, site }) => ({ nome, cidade, site })), sinal), estourou]); if (!paginas.length) throw new Error('A pesquisa não abriu nenhuma página.');
      const f = a.executar({ tipo: 'concluirRotina', execucao: i.id, ...conferirAchados(achados, paginas), fontes: paginas.map((y) => y.url) }, SISTEMA); if (!f.ok) throw new Error(f.erro); r[id] = 'concluida';
    } catch (e) { const erro = e instanceof Error ? e.message : 'Falha desconhecida.'; a.executar({ tipo: 'falharRotina', execucao: i.id, erro }, SISTEMA); r[id] = erro; }
  }));
  // avisa quando há relatório novo, ou quando as tentativas do dia acabaram sem resultado
  const deHoje = a.ler().execucoes.filter((e) => rodou.includes(e.id)), pronto = deHoje.some((e) => e.situacao === 'concluida'), esgotou = deHoje.some((e) => e.situacao === 'falha' && e.tentativas >= TENTATIVAS);
  if (pronto || esgotou) { const s = resumoDoDia(a.ler().execucoes, deHoje[0].dia); await Promise.allSettled(avisadores.map((v) => v.avisar(pronto ? 'Relatório diário pronto' : 'A pesquisa diária falhou', s))); }
  return r;
}
/** O resumo do MANAGER: números dos registros, um agente por linha, sem somar as duas operações. */
export const resumoDoDia = (l: Execucao[], dia: string) => COMERCIAIS.map((id) => { const e = l.find((y) => y.agente === id && y.dia === dia); return `${nomeComercial(id)}: ${!e ? 'não rodou' : e.situacao === 'falha' ? `falhou. ${e.erro}` : e.situacao === 'rodando' ? 'em andamento' : `${e.contagem!.pesquisados} pesquisados, ${e.contagem!.qualificados} qualificados, ${e.contagem!.descartados} descartados`}`; }).join('\n');
