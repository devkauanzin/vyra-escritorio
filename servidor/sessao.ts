import { createHash, timingSafeEqual } from 'node:crypto';

/** A rotina do relógio se identifica com segredo próprio. Os aparelhos usam a sessão do porteiro (porteiro.ts). */
const iguais = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
export const portador = (r: Request, segredo: string | undefined) => !!segredo && segredo.length >= 16 && iguais(r.headers.get('authorization') ?? '', `Bearer ${segredo}`);
/** Outro site não consegue usar o navegador de quem está com o aplicativo aberto. */
export const mesmaOrigem = (r: Request) => { const o = r.headers.get('origin'); try { return !!o && new URL(o).host === (r.headers.get('x-forwarded-host') ?? r.headers.get('host') ?? new URL(r.url).host); } catch { return false; } };
