import type { Negocio } from './mapa';
import { telefone, usuario } from './mapa';
import type { Resposta } from './rede';

export type Sinal = 'fora' | 'certificado' | 'inseguro' | 'celular' | 'antigo' | 'construcao' | 'contato';
export interface Leitura { confirma: boolean; texto: string; sinais: Sinal[]; ano?: number; agenda: string; whatsapp: string; telefone: string; instagram: string; email: string }

/** Sistemas de agendamento conhecidos. Barbearia que já usa um deles não é oportunidade. */
const AGENDAS: [RegExp, string][] = [[/booksy\.com/, 'Booksy'], [/trinks\.com/, 'Trinks'], [/appbarber/, 'AppBarber'], [/avec\.(app|beauty)|salaovip/, 'Avec'], [/cashbarber/, 'CashBarber'], [/bestbarbers/, 'BestBarbers'], [/simplesagenda/, 'Simples Agenda'], [/belasis|belezasoft/, 'sistema de salão'], [/gendo\.(app|com)/, 'Gendo'], [/frizzar/, 'Frizzar'], [/inbarber/, 'InBarber'], [/zylo\.|agendapro|salon(soft|iza)|graces\.com|tuaagenda|meuagendamento|agendei|squire|barberlink|barbersoft|prosalao/, 'sistema de agenda online'], [/minhaagendavirtual|agendaonline|agendor\.com|agendaai|starapp\.com\.br|onebeleza|barberapp|sites?\.appbeleza/, 'sistema de agenda online'], [/calendly\.com|setmore\.com|squareup\.com\/appointments|fresha\.com|goodbarber|reservio\.com|simplybook/, 'sistema de agenda online']];
export const agendaEm = (t: string) => AGENDAS.find(([r]) => r.test(t.toLowerCase()))?.[1] ?? '';

const entidades: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©' };
const claro = (t: string) => t.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (x, d, h, n) => { const c = d ? Number(d) : h ? parseInt(h, 16) : 0; return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : entidades[n?.toLowerCase()] ?? x; });
const plano = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const COMUNS = new Set('barbearia barbeiro barber barbershop shop salao cabeleireiro clinica consultorio odontologia odontologica dentista dental medica veterinaria advocacia advogados advogado associados contabilidade contabil arquitetura imobiliaria imoveis hotel pousada academia fitness oficina mecanica moveis otica oticas floricultura escola idiomas autoescola estetica beleza studio estudio espaco centro casa loja corretora seguros engenharia restaurante servicos solucoes grupo'.split(' '));

/** Lê uma página já aberta. Só afirma o que dá para provar no próprio código dela. */
export function lerPagina(r: Resposta, n: Negocio, ano: number): Leitura {
  const h = r.corpo, sem = h.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, ' '), visivel = claro(sem.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim(), titulo = claro(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(h)?.[1] ?? '');
  const elos = [...h.matchAll(/\b(?:href|src|action)\s*=\s*["']([^"']+)/gi)].map((m) => claro(m[1])), p = ` ${plano(`${titulo} ${visivel}`)} `, palavras = plano(n.nome).split(' ').filter((x) => x.length >= 4 && !COMUNS.has(x));
  const fones = (visivel.match(/\+?[\d(][\d\s().-]{8,}\d/g) ?? []).map(telefone).filter(Boolean), dele = [n.telefone, n.whatsapp].filter(Boolean);
  const confirma = r.status < 400 && ((palavras.length ? palavras.every((x) => p.includes(` ${x} `)) : p.includes(` ${plano(n.nome)} `)) || fones.some((f) => dele.includes(f)));
  const zap = elos.map((e) => /(?:wa\.me\/|whatsapp\.com\/send\/?\?(?:.*&)?phone=)\+?(\d{10,13})/i.exec(e)?.[1]).filter((x): x is string => !!x).map(telefone).find(Boolean) ?? '', tel = elos.filter((e) => /^tel:/i.test(e)).map((e) => telefone(e)).find(Boolean) ?? '';
  const redes = [...new Set(elos.filter((e) => /instagram\.com\//i.test(e)).map(usuario).filter(Boolean))], email = elos.map((e) => /^mailto:([^?]+)/i.exec(e)?.[1]?.trim().toLowerCase()).find((e) => e && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) ?? '';
  const sinais: Sinal[] = [], anos = [...`${visivel}`.matchAll(/(?:©|\(c\)|copyright|direitos reservados)[^©]{0,40}?((?:20)\d\d)(?:\s*[-–/]\s*((?:20)\d\d))?/gi)].flatMap((m) => [m[1], m[2]]).filter(Boolean).map(Number).filter((a) => a >= 2005 && a <= ano + 1), rodape = anos.length ? Math.max(...anos) : undefined;
  if (r.url.startsWith('http:')) sinais.push('inseguro'); if (/<(html|body|div)/i.test(h) && !/<meta[^>]+name\s*=\s*["']?viewport/i.test(h)) sinais.push('celular');
  if (rodape && rodape <= ano - 5) sinais.push('antigo'); if (visivel.length < 1500 && /em constru[çc][ãa]o|em breve|under construction|coming soon/i.test(visivel)) sinais.push('construcao');
  // página montada por script quase não tem texto no código: aí não dá para afirmar que falta contato
  if (visivel.length > 600 && !zap && !tel && !/<form\b/i.test(h) && !/whats/i.test(h)) sinais.push('contato');
  return { confirma, texto: `${titulo} ${visivel} ${elos.filter((e) => /^(tel:|mailto:)|wa\.me|whatsapp\.com|instagram\.com/i.test(e)).join(' ')}`.slice(0, 60_000), sinais, ano: rodape, agenda: agendaEm(elos.join(' ')) || agendaEm(h), whatsapp: zap, telefone: tel || fones[0] || '', instagram: redes.length === 1 ? redes[0] : '', email };
}
