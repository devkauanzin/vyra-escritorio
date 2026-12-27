import type { ComercialId } from '../../src/dominio/comercial';
import type { Pagina } from '../../src/servicos/rotina-diaria';
import type { Cidade } from './cidades';

/** Um estabelecimento do mapa, com os contatos que o próprio registro traz. */
export interface Negocio { nome: string; segmento: string; cidade: string; estado: string; url: string; texto: string; site: string; instagram: string; telefone: string; whatsapp: string; email: string; endereco: string; atualizado: number; /** Veio do cadastro de empresas, não do mapa. */ cadastro?: { /** AAAA-MM-DD */ abriu: string } }

const SEGMENTOS: [string, string, string][] = [
  ['amenity', 'dentist', 'Dentista'], ['amenity', 'clinic', 'Clínica'], ['amenity', 'doctors', 'Consultório médico'], ['amenity', 'veterinary', 'Clínica veterinária'], ['amenity', 'driving_school', 'Autoescola'], ['amenity', 'language_school', 'Escola de idiomas'],
  ['office', 'lawyer', 'Escritório de advocacia'], ['office', 'accountant', 'Contabilidade'], ['office', 'architect', 'Arquitetura'], ['office', 'estate_agent', 'Imobiliária'], ['office', 'insurance', 'Corretora de seguros'], ['office', 'engineer', 'Engenharia'],
  ['shop', 'furniture', 'Móveis'], ['shop', 'optician', 'Ótica'], ['shop', 'florist', 'Floricultura'], ['shop', 'pet', 'Pet shop'], ['shop', 'beauty', 'Estética'], ['shop', 'car_repair', 'Oficina mecânica'], ['shop', 'interior_decoration', 'Decoração'], ['shop', 'jewelry', 'Joalheria'],
  ['leisure', 'fitness_centre', 'Academia'], ['tourism', 'hotel', 'Hotel'], ['tourism', 'guest_house', 'Pousada'],
];
const texto = (t: string) => t.replace(/[\\"]/g, '\\$&');
export function consulta(agente: ComercialId, [cidade, uf]: Cidade) {
  const area = uf === 'DF' ? 'area["ISO3166-2"="BR-DF"]["admin_level"="4"]->.c;' : `area["ISO3166-2"="BR-${uf}"]["admin_level"="4"]->.uf;rel(area.uf)["boundary"="administrative"]["admin_level"="8"]["name"="${texto(cidade)}"];map_to_area->.c;`;
  const chaves = [...new Set(SEGMENTOS.map(([k]) => k))].map((k) => `nwr(area.c)["name"][!"brand"]["${k}"~"^(${SEGMENTOS.filter(([c]) => c === k).map(([, v]) => v).join('|')})$"][~"^(contact:)?(phone|mobile|whatsapp)$"~"."];`).join('');
  // pedido pequeno: o servidor é gratuito e recusa os grandes quando está cheio
  const studio = agente === 'vyra-studio-prospect';
  // ".c out tags" devolve a própria cidade: sem ela, a consulta não valeu
  return `[out:json][timeout:${studio ? 25 : 60}][maxsize:${studio ? 33554432 : 67108864}];${area}.c out tags;(${studio ? 'nwr(area.c)["name"][!"brand"]["shop"~"^(hairdresser|barber)$"];' : chaves});out meta center 3000;`;
}

const DDD = /^[1-9][1-9]/;
/** Telefone brasileiro com DDD, no formato de leitura. O que não couber na regra fica de fora. */
export function telefone(t: string): string { const d = t.replace(/\D/g, '').replace(/^0+/, '').replace(/^55(?=\d{10,11}$)/, ''); return !DDD.test(d) ? '' : d.length === 11 && d[2] === '9' ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 && /[2-5]/.test(d[2]) ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : ''; }
export const usuario = (t: string) => { const m = /^(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com\/([\w.]{2,30})/i.exec(t.trim())?.[1] ?? /^@?([\w.]{2,30})$/.exec(t.trim())?.[1] ?? ''; return m && !/^(p|reel|reels|explore|stories|accounts|tv)$/i.test(m) ? `@${m.toLowerCase()}` : ''; };
const site = (t: string) => { const l = t.split(/[;\s]/).find(Boolean) ?? ''; try { const u = new URL(/^https?:\/\//i.test(l) ? l : `https://${l}`); return u.hostname.includes('.') ? u.href : ''; } catch { return ''; } };

interface Elemento { type?: string; id?: number; timestamp?: string; tags?: Record<string, string> }
export function ler(resposta: unknown, agente: ComercialId, [cidade, estado]: Cidade): { negocios: Negocio[]; pagina: Pagina } {
  const r = resposta as { elements?: Elemento[]; remark?: string }; if (!Array.isArray(r?.elements)) throw new Error('o mapa devolveu uma resposta ilegível'); if (r.remark && /error|timed out|out of memory/i.test(r.remark)) throw new Error('o mapa não terminou a consulta');
  const area = r.elements.find((e) => e.type === 'area'); if (!area?.id) throw new Error('cidade não encontrada no mapa');
  const vistos = new Map<string, number>(), l: Negocio[] = [];
  for (const e of r.elements) {
    const t = e.tags; if (!t?.name || !e.id || !['node', 'way', 'relation'].includes(e.type ?? '')) continue; if (/^(public|government)$/.test(t['operator:type'] ?? '') || t.disused === 'yes' || t.abandoned === 'yes' || t['brand:wikidata'] || t.opening_hours === 'closed') continue;
    const barbearia = t.shop === 'barber' || t.hairdresser === 'barber' || /\bbarb(er|ea|e?iro)/i.test(t.name) || (t.shop === 'hairdresser' && t.male === 'yes' && t.female === 'no');
    if (agente === 'vyra-studio-prospect' && !barbearia) continue; const seg = agente === 'vyra-studio-prospect' ? 'Barbearia' : SEGMENTOS.find(([k, v]) => t[k] === v)?.[2]; if (!seg || (agente === 'vyra-prospect' && barbearia)) continue;
    const c = (...k: string[]) => k.flatMap((x) => [t[x], t[`contact:${x}`]]).filter((x): x is string => !!x), primeiro = <T extends string>(v: string[], f: (x: string) => T) => v.flatMap((x) => x.split(/[;,/]|\s+ou\s+/)).map(f).find(Boolean) ?? '';
    const paginas = c('website', 'url').map(site).filter(Boolean), insta = [...c('instagram'), ...paginas.filter((x) => /instagram\.com/.test(x))].map(usuario).find(Boolean) ?? '';
    const numero = `${t.name.trim().toLowerCase()}`; vistos.set(numero, (vistos.get(numero) ?? 0) + 1);
    l.push({ nome: t.name.trim().slice(0, 140), segmento: seg, cidade, estado, url: `https://www.openstreetmap.org/${e.type}/${e.id}`,
      texto: Object.entries(t).map(([k, v]) => `${k}: ${v}`).join('\n'), // sem o nome de quem editou o mapa: é dado pessoal e não interessa
      site: paginas.find((x) => !/instagram\.com/.test(x)) ?? '', instagram: insta, telefone: primeiro(c('phone', 'mobile'), telefone), whatsapp: c('whatsapp').map((x) => telefone(x.replace(/^.*(?:wa\.me\/|phone=)/, ''))).find(Boolean) ?? '',
      email: primeiro(c('email'), (x) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.trim()) ? x.trim().toLowerCase() : '')), endereco: [t['addr:street'], t['addr:housenumber'], t['addr:suburb']].filter(Boolean).join(', ').slice(0, 300), atualizado: Date.parse(e.timestamp ?? '') || 0 });
  }
  // três ou mais com o mesmo nome na cidade é rede, não negócio independente
  return { negocios: l.filter((n) => vistos.get(n.nome.toLowerCase())! < 3), pagina: { url: area.id > 3_600_000_000 ? `https://www.openstreetmap.org/relation/${area.id - 3_600_000_000}` : 'https://www.openstreetmap.org', texto: `${cidade}, ${estado}` } };
}
