import { lookup, resolve4 } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { setTimeout as espera } from 'node:timers/promises';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { brotliDecompressSync, gunzipSync, inflateSync } from 'node:zlib';

export interface Resposta { url: string; status: number; corpo: string }
export type Motivo = 'dns' | 'certificado' | 'tempo' | 'proibido' | 'robos' | 'erro';
export class FalhaRede extends Error { constructor(readonly motivo: Motivo, m: string) { super(m); } }
export interface Rede { /** Todas as empresas da busca, juntando as páginas. */ empresas(url: string, sinal: AbortSignal): Promise<unknown[]>; mapa(consulta: string, sinal: AbortSignal): Promise<unknown>; pagina(url: string, sinal: AbortSignal): Promise<Resposta> }

/** Servidor público do OpenStreetMap que aceita qualquer projeto, sem conta e sem chave. */
export const MAPA = 'https://overpass.private.coffee/api/interpreter', QUEM = 'PesquisaDeNegocios/1.0', LIMITE = 1_500_000, TENTATIVAS_MAPA = 6, ESPERA_MAPA = 11_000;

const internos = new BlockList();
for (const [r, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]] as const) internos.addSubnet(r, n, 'ipv4');
const publico6 = new BlockList(); publico6.addSubnet('2000::', 3, 'ipv6'); internos.addSubnet('2002::', 16, 'ipv6'); internos.addSubnet('2001::', 23, 'ipv6'); internos.addSubnet('2001:db8::', 32, 'ipv6');
export const enderecoInterno = (ip: string) => (isIP(ip) === 4 ? internos.check(ip, 'ipv4') : !publico6.check(ip, 'ipv6') || internos.check(ip, 'ipv6'));
/** O endereço vem de um mapa que qualquer um edita. A conferência é feita no IP em que a conexão é aberta de fato. */
const buscaSegura: LookupFunction = (host, o, volta) => lookup(host, { ...o, all: true }, (e, l) => {
  // o serviço de nomes do servidor às vezes recusa por estar ocupado: pergunta direto por outro caminho
  if (e?.code === 'EBUSY' || e?.code === 'EAI_AGAIN') return resolve4(host, (e2, ips) => conclui(e2 && Object.assign(new Error('nome não consultado'), { code: e2.code === 'ENOTFOUND' ? 'ENOTFOUND' : 'NOMES' }), (ips ?? []).map((address) => ({ address, family: 4 }))));
  conclui(e, l);
  function conclui(e: NodeJS.ErrnoException | null, l: { address: string; family: number }[]) {
    if (e) return volta(e, '', 4); if (!l.length || l.some((x) => enderecoInterno(x.address))) return volta(Object.assign(new Error('endereço interno'), { code: 'INTERNO' }), '', 4);
    if (o.all) return (volta as unknown as (e: null, l: { address: string; family: number }[]) => void)(null, l); volta(null, l[0].address, l[0].family);
  }
});

function pede(url: URL, sinal: AbortSignal): Promise<{ status: number; vai?: string; corpo: Buffer; tipo: string }> {
  return new Promise((ok, nao) => {
    const r = (url.protocol === 'https:' ? https : http).get(url, { lookup: buscaSegura, signal: sinal, agent: false, headers: { 'user-agent': QUEM, accept: 'text/html,text/plain;q=0.8', 'accept-language': 'pt-BR', 'accept-encoding': 'gzip, deflate, br' } }, (x) => {
      const p: Buffer[] = []; let n = 0; const fim = () => { let c: Buffer = Buffer.concat(p); const z = x.headers['content-encoding'], o = { maxOutputLength: 8_000_000 }; try { c = z === 'gzip' ? gunzipSync(c, o) : z === 'br' ? brotliDecompressSync(c, o) : z === 'deflate' ? inflateSync(c, o) : c; } catch { return nao(new FalhaRede('erro', 'resposta ilegível')); } ok({ status: x.statusCode ?? 0, vai: x.headers.location, corpo: c, tipo: x.headers['content-type'] ?? '' }); };
      x.on('data', (b: Buffer) => { n += b.length; if (n > LIMITE) { r.destroy(); nao(new FalhaRede('erro', 'página grande demais')); } else p.push(b); }); x.on('end', fim); x.on('error', nao);
    });
    r.on('error', (e: NodeJS.ErrnoException) => { const c = e.code ?? ''; nao(e instanceof FalhaRede ? e : c === 'INTERNO' ? new FalhaRede('proibido', 'endereço interno') : c === 'ENOTFOUND' ? new FalhaRede('dns', 'o endereço não existe') : /^(CERT_HAS_EXPIRED|ERR_TLS_CERT_ALTNAME_INVALID|DEPTH_ZERO_SELF_SIGNED_CERT)$/.test(c) ? new FalhaRede('certificado', c === 'CERT_HAS_EXPIRED' ? 'o certificado de segurança venceu' : 'o certificado de segurança não é deste endereço') : e.name === 'AbortError' || c === 'ABORT_ERR' ? new FalhaRede('tempo', 'demorou demais') : new FalhaRede('erro', c === 'NOMES' ? 'o endereço do site não respondeu' : c.startsWith('CERT') || c.startsWith('UNABLE') ? 'certificado de segurança incompleto' : 'o site não respondeu')); });
  });
}
async function segue(url: string, sinal: AbortSignal): Promise<Resposta> {
  let u = new URL(url);
  for (let i = 0; i < 5; i++) {
    if (!/^https?:$/.test(u.protocol) || u.port || u.username || isIP(u.hostname.replace(/^\[|\]$/g, ''))) throw new FalhaRede('proibido', 'endereço não permitido');
    const r = await pede(u, sinal).catch(async (e) => { if (e instanceof FalhaRede && e.motivo === 'dns' && !(await naoExiste(u.hostname, sinal))) throw new FalhaRede('erro', 'não deu para confirmar o endereço do site'); throw e; }); if (r.status >= 300 && r.status < 400 && r.vai) { try { u = new URL(r.vai, u); } catch { throw new FalhaRede('erro', 'redirecionamento inválido'); } continue; }
    const cs = /charset=["']?([\w-]+)/i.exec(r.tipo)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(r.corpo.subarray(0, 2048).toString('latin1'))?.[1] ?? 'utf-8'; let t: string; try { t = new TextDecoder(cs).decode(r.corpo); } catch { t = r.corpo.toString('utf8'); }
    return { url: u.href, status: r.status, corpo: t };
  }
  throw new FalhaRede('erro', 'redirecionamentos demais');
}
/** Dizer a um negócio que o endereço do site não existe exige certeza: um segundo serviço de nomes precisa concordar. */
export async function naoExiste(host: string, sinal: AbortSignal, busca: typeof fetch = fetch): Promise<boolean> {
  try { const r = await busca(`https://dns.google/resolve?name=${encodeURIComponent(host)}&type=A`, { signal: AbortSignal.any([sinal, AbortSignal.timeout(5000)]) }); return r.ok && (await r.json() as { Status?: number }).Status === 3; } catch { return false; }
}
/** robots.txt: respeita quem pede para não ser visitado por robôs. */
export function permitido(robos: string, caminho: string) {
  let vale = false, regras = false; const l: [boolean, string][] = [];
  for (const x of robos.split(/\r?\n/)) { const m = /^\s*(user-agent|disallow|allow)\s*:\s*([^#]*)/i.exec(x); if (!m) continue; const v = m[2].trim(); if (/^user/i.test(m[1])) { if (regras) { vale = false; regras = false; } if (v === '*') vale = true; } else { regras = true; if (vale && v) l.push([/^allow/i.test(m[1]), v.replace(/\*.*$|\$$/g, '')]); } }
  const m = l.filter(([, p]) => caminho.startsWith(p)).sort((a, b) => b[1].length - a[1].length || Number(b[0]) - Number(a[0]))[0]; return !m || m[0];
}
/** Busca aberta de empresas. As amplas entram numa fila: a fonte diz quanto esperar, e nós esperamos. */
async function empresas(url: string, sinal: AbortSignal): Promise<unknown[]> {
  const l: unknown[] = [], pede = async (u: URL) => {
    for (let vez = 1; ; vez++) {
      const r = await fetch(u, { headers: { accept: 'application/json', 'user-agent': QUEM }, signal: AbortSignal.any([sinal, AbortSignal.timeout(60_000)]) }).catch(() => { throw new Error('o cadastro de empresas não respondeu'); }), x = await r.json().catch(() => null) as { job?: string; data?: unknown[]; cursor?: string | null } | null, pausa = Math.min(30, Math.max(5, Number(r.headers.get('retry-after')) || 15)) * 1000;
      if (r.status === 200 && Array.isArray(x?.data)) return x; if (vez >= 10 || ![202, 429, 503].includes(r.status)) throw new Error(`o cadastro de empresas recusou a busca (${r.status})`);
      if (r.status === 202 && x?.job) { u = new URL('/', u); u.searchParams.set('job', x.job); } await espera(pausa, undefined, { signal: sinal });
    }
  };
  for (let cursor = '', i = 0; i < 8; i++) { const u = new URL(url); u.searchParams.set('limit', '1024'); if (cursor) u.searchParams.set('cursor', cursor); const x = await pede(u); l.push(...x.data!); if (!x.cursor || x.data!.length < 1024) return l; cursor = x.cursor; }
  return l;
}
export const redeReal: Rede = {
  empresas,
  /** O servidor do mapa é gratuito e às vezes está cheio. Ele pede 10 segundos de espera, e nós esperamos. */
  async mapa(consulta, sinal) {
    for (let vez = 1; ; vez++) {
      const r = await fetch(MAPA, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': QUEM }, body: new URLSearchParams({ data: consulta }), signal: AbortSignal.any([sinal, AbortSignal.timeout(75_000)]) }).catch((e) => { throw new Error(e?.name === 'TimeoutError' ? 'o mapa demorou demais para responder' : 'o mapa não respondeu'); });
      if ([429, 502, 503, 504].includes(r.status) && vez < TENTATIVAS_MAPA) { await r.body?.cancel(); await espera(ESPERA_MAPA + Math.random() * 3000, undefined, { signal: sinal }); continue; }
      if (!r.ok) throw new Error([429, 502, 503, 504].includes(r.status) ? 'o mapa está cheio agora' : `o mapa recusou a consulta (${r.status})`); try { return await r.json(); } catch { throw new Error('o mapa devolveu uma resposta ilegível'); }
    }
  },
  async pagina(url, sinal) {
    const s = AbortSignal.any([sinal, AbortSignal.timeout(12_000)]), u = new URL(url);
    const robos = await segue(new URL('/robots.txt', u).href, s).catch((e) => { if (e instanceof FalhaRede && ['dns', 'proibido', 'tempo'].includes(e.motivo)) throw e; return null; });
    if (robos?.status === 200 && !/<html/i.test(robos.corpo) && !permitido(robos.corpo, u.pathname + u.search)) throw new FalhaRede('robos', 'o site pede para não ser visitado por robôs');
    return segue(url, s);
  },
};
