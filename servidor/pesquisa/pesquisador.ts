import { repetido, type ComercialId } from '../../src/dominio/comercial';
import type { Achado, Execucao, Local } from '../../src/dominio/rotina';
import type { Memoria, Pagina, Pesquisador } from '../../src/servicos/rotina-diaria';
import { BRASIL, MINAS, nomeDaCidade, type Cidade } from './cidades';
import { consulta, ler, type Negocio } from './mapa';
import { agendaEm, lerPagina, type Sinal } from './pagina';
import { decidir, type Visita } from './regras';
import { FalhaRede, type Rede } from './rede';

/** Tamanho de um dia de trabalho: pouco e bom, sem pesar em servidores públicos. */
export const META = 10, VISITAS = 45, CIDADES = { 'vyra-prospect': 3, 'vyra-studio-prospect': 8 } as const, SEM_SITE = 4, JUNTAS = 6;
const DIAS = 86400_000, SOCIAL = /(^|\.)(instagram|facebook|fb|linktr|linktree|wa|whatsapp|tiktok|youtube|bio|beacons|google|goo|linkedin)\.(com|ee|me|site|gl|link|page|ai|app)(\.br)?$/;

/** Quais cidades pesquisar hoje, pelo que já foi pesquisado. */
export function ordemDasCidades(id: ComercialId, execucoes: Execucao[], agora: number): Cidade[] {
  const ultima = new Map<string, { em: number; restam: number }>(); for (const e of execucoes) if (e.situacao === 'concluida') for (const l of e.locais ?? []) if (!l.erro && e.inicio > (ultima.get(l.nome)?.em ?? 0)) ultima.set(l.nome, { em: e.inicio, restam: l.restam });
  const em = (c: Cidade) => ultima.get(nomeDaCidade(c))?.em ?? 0;
  if (id === 'vyra-prospect') return [...BRASIL].sort((a, b) => em(a) - em(b)); // todo o Brasil, em rodízio
  // Minas: segue a prioridade e só pula cidade esgotada, que volta a ser olhada em 30 dias
  const esgotada = (c: Cidade) => { const u = ultima.get(nomeDaCidade(c)); return !!u && u.restam === 0 && agora - u.em < 30 * DIAS; }; return [...MINAS.filter((c) => !esgotada(c)), ...MINAS.filter(esgotada).sort((a, b) => em(a) - em(b))];
}
async function visitar(n: Negocio, rede: Rede, sinal: AbortSignal, ano: number): Promise<{ visita: Visita; pagina?: Pagina }> {
  if (!n.site) return { visita: { tipo: 'nenhuma' } }; if (SOCIAL.test(new URL(n.site).hostname)) return { visita: { tipo: 'rede-social', url: n.site } };
  const abre = async (url: string) => { try { return { r: await rede.pagina(url, sinal) }; } catch (e) { if (sinal.aborted) throw e; return { f: e instanceof FalhaRede ? e : new FalhaRede('erro', 'sem resposta') }; } };
  const seguro = n.site.replace(/^http:/, 'https:'), comum = n.site.replace(/^https:/, 'http:'); let a = await abre(seguro), extra: Sinal | null = null;
  if (a.f && ['certificado', 'erro'].includes(a.f.motivo)) { const motivo = a.f.motivo, b = await abre(comum); if (b.r) { a = b; if (motivo === 'certificado') extra = 'certificado'; } }
  if (a.f) return { visita: a.f.motivo === 'dns' ? { tipo: 'fora', url: n.site, motivo: a.f.message } : { tipo: 'sem-conclusao', url: n.site, motivo: a.f.message } };
  const r = a.r!; if (r.status === 404 || r.status === 410) return { visita: { tipo: 'fora', url: n.site, motivo: 'a página não existe' }, pagina: { url: r.url, texto: `Resposta ${r.status}` } }; if (r.status >= 400) return { visita: { tipo: 'sem-conclusao', url: n.site, motivo: `resposta ${r.status}` } };
  if (SOCIAL.test(new URL(r.url).hostname)) return { visita: { tipo: 'rede-social', url: r.url } };
  const leitura = lerPagina(r, n, ano); if (extra) leitura.sinais = [extra, ...leitura.sinais.filter((s) => s !== 'inseguro')]; return { visita: { tipo: 'lida', url: r.url, leitura }, pagina: { url: r.url, texto: leitura.texto } };
}

/** Pesquisa real: mapa público, depois o site de cada negócio. Sem IA: as conclusões vêm de regras que dá para conferir. */
export function criarPesquisador(rede: Rede, { agora = Date.now, pausa = 1000 } = {}): Pesquisador {
  return { async pesquisar(id: ComercialId, m: Memoria, sinal: AbortSignal) {
    const em = agora(), ano = new Date(em).getUTCFullYear(), paginas: Pagina[] = [], achados: Achado[] = [], recusados: string[] = [], locais: Local[] = [], vistos: string[] = [];
    const jaVistos = new Set(m.execucoes.filter((e) => em - e.inicio < 90 * DIAS).flatMap((e) => e.vistos ?? [])), fontes = new Set(m.leads.flatMap((l) => l.fonte.split('\n'))), conhecidos = m.leads.filter((l) => !l.apagado); let visitas = 0, semSite = 0;
    for (const cidade of ordemDasCidades(id, m.execucoes, em).slice(0, CIDADES[id])) {
      if (achados.length >= META || visitas >= VISITAS) break; const nome = nomeDaCidade(cidade); if (locais.length) await new Promise((ok) => setTimeout(ok, pausa)); let lido: ReturnType<typeof ler>;
      try { lido = ler(await rede.mapa(consulta(id, cidade), sinal), id, cidade); } catch (e) { if (sinal.aborted) throw e; locais.push({ nome, novos: 0, restam: 0, erro: e instanceof Error ? e.message : 'falha' }); if (locais.filter((l) => l.erro).length >= 2 && locais.every((l) => l.erro)) break; continue; }
      paginas.push(lido.pagina); const curto = (n: Negocio) => n.url.replace('https://www.openstreetmap.org/', '');
      const comContato = (n: Negocio) => n.telefone || n.whatsapp || n.instagram || n.email || n.site, novos = lido.negocios.filter((n) => comContato(n) && !jaVistos.has(curto(n)) && !fontes.has(n.url) && !repetido(conhecidos, n));
      const peso = (n: Negocio) => (n.site && !SOCIAL.test(new URL(n.site).hostname) ? 4 : n.site ? 3 : 0) + (n.whatsapp ? 2 : n.telefone ? 1 : 0) + (em - n.atualizado < 3 * 365 * DIAS ? 1 : 0), fila = novos.sort((a, b) => peso(b) - peso(a) || b.atualizado - a.atualizado); let restam = fila.length;
      while (fila.length && achados.length < META && visitas < VISITAS) {
        const grupo = fila.splice(0, Math.min(JUNTAS, META - achados.length + 2)).filter((n) => { if (id === 'vyra-prospect' && !n.site && semSite >= SEM_SITE) return false; if (id === 'vyra-prospect' && !n.site) semSite++; return true; }); visitas += grupo.filter((n) => n.site).length;
        const lidos = await Promise.all(grupo.map(async (n) => ({ n, ...(await visitar(n, rede, sinal, ano)) })));
        for (const { n, visita, pagina } of lidos) {
          if (achados.length >= META) break; vistos.push(curto(n)); restam--; const marcado = id === 'vyra-studio-prospect' && agendaEm(`${n.site} ${n.texto}`), d = marcado ? { recusa: `${n.nome}: já usa ${marcado}` } : decidir(id, n, visita, em); paginas.push({ url: n.url, texto: n.texto }); if (pagina) paginas.push(pagina);
          if ('recusa' in d) recusados.push(d.recusa); else { if (visita.tipo === 'fora' && !pagina) d.achado.provas = d.achado.provas!.map((p) => (p.campo === 'oportunidade' ? { ...p, url: n.url } : p)); if (repetido(achados, d.achado)) recusados.push(`${n.nome}: repetido na mesma pesquisa`); else achados.push(d.achado); }
        }
      }
      locais.push({ nome, novos: novos.length, restam });
    }
    if (!locais.some((l) => !l.erro)) throw new Error(`A pesquisa não conseguiu consultar o mapa: ${locais[0]?.erro ?? 'sem resposta'}.`);
    return { paginas, achados, recusados, locais, vistos };
  } };
}
