import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

/** Acesso de uma pessoa só: a senha fica na Vercel e nunca chega ao navegador. */
export const SENHA_MINIMA = 12, DURACAO = 180 * 86400;
const COOKIE = '__Host-vyra', iguais = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
const assina = (senha: string, t: string) => createHmac('sha256', createHmac('sha256', senha).update('vyra-sessao-v1').digest()).update(t).digest('base64url');

export const cookieDeEntrada = (senha: string, agora: number) => { const fim = String(Math.floor(agora / 1000) + DURACAO); return `${COOKIE}=${fim}.${assina(senha, fim)}; Path=/; Max-Age=${DURACAO}; HttpOnly; Secure; SameSite=Strict`; };
export const cookieDeSaida = `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;
export function dentro(r: Request, senha: string, agora: number) {
  const [fim, a] = (r.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1).split('.') ?? [];
  return !!fim && !!a && /^\d+$/.test(fim) && Number(fim) * 1000 > agora && iguais(a, assina(senha, fim));
}
export const senhaCerta = (dada: unknown, senha: string) => typeof dada === 'string' && dada.length <= 200 && iguais(dada, senha);
export const portador = (r: Request, segredo: string | undefined) => !!segredo && segredo.length >= 16 && iguais(r.headers.get('authorization') ?? '', `Bearer ${segredo}`);
/** Só o próprio aplicativo chama o servidor. */
export const mesmaOrigem = (r: Request) => { const o = r.headers.get('origin'); try { return !!o && new URL(o).host === (r.headers.get('x-forwarded-host') ?? r.headers.get('host') ?? new URL(r.url).host); } catch { return false; } };

/** Freio contra tentativa de senha, por endereço. Vale por instância do servidor. */
const erros = new Map<string, { n: number; ate: number }>();
export const freado = (ip: string, agora: number) => { const e = erros.get(ip); return !!e && e.ate > agora && e.n >= 8; };
export const errou = (ip: string, agora: number) => { const e = erros.get(ip); if (erros.size > 5000) erros.clear(); erros.set(ip, { n: e && e.ate > agora ? e.n + 1 : 1, ate: agora + 15 * 60_000 }); };
