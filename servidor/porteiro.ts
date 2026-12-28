import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { exige } from '../src/dominio/regras';
import type { Deposito } from './cofre';
import { Documento, TETOS, type Uso } from './guarda';

/**
 * Acesso sem login: uma chave longa, recebida num link pessoal, é trocada por uma sessão deste aparelho.
 * A sessão fica num cookie que a página não consegue ler. O servidor guarda só o resumo dela, nunca o valor.
 */
export interface Sessao { id: string; nome: string; criadaEm: number; expira: number }
interface Guardada extends Sessao { resumo: string; /** Muda quando a chave muda: trocar a chave derruba todos. */ chave: string }
interface Livro { versao: 1; uso: Uso; sessoes: Guardada[] }
export interface Porteiro { /** Falso: falta configurar a chave, e tudo fica fechado. */ configurado: boolean; autorizar(r: Request): Promise<Sessao | null> }

const resumo = (t: string) => createHash('sha256').update(t).digest('hex');
const iguais = (a: string, b: string) => timingSafeEqual(Buffer.from(resumo(a)), Buffer.from(resumo(b)));
export const COOKIE = '__Host-vyra', MIN_CHAVE = 32, DURACAO = 180 * 86400_000, MAX_APARELHOS = 20;
const TENTATIVAS = 10, JANELA = 15 * 60_000;
const biscoito = (valor: string, segundos: number) => `${COOKIE}=${valor}; Path=/; Max-Age=${segundos}; HttpOnly; Secure; SameSite=Strict`;
export const APAGA = biscoito('', 0);
const lerCookie = (r: Request) => { for (const p of (r.headers.get('cookie') ?? '').split(';')) { const [k, v] = p.trim().split('='); if (k === COOKIE && /^[a-f0-9]{64}$/.test(v ?? '')) return v; } return null; };
export class MuitasTentativas extends Error {}

export class PorteiroReal implements Porteiro {
  private livro: Documento<Livro> | null; private marca: string; private erros = new Map<string, { n: number; ate: number }>(); readonly configurado: boolean;
  constructor(deposito: Deposito | null, private chave: string | undefined, private agora = Date.now) {
    this.configurado = (chave ?? '').length >= MIN_CHAVE; this.marca = resumo(`marca:${chave}`).slice(0, 16);
    this.livro = deposito && new Documento<Livro>(deposito, 'acesso.json', () => ({ versao: 1, uso: { mes: '', gravacoes: 0 }, sessoes: [] }), (x) => Array.isArray(x.sessoes), TETOS.acesso, agora);
  }
  private vale = (s: Guardada) => s.chave === this.marca && s.expira > this.agora();
  async autorizar(r: Request): Promise<Sessao | null> {
    if (!this.configurado || !this.livro) return null; const t = lerCookie(r); if (!t) return null; const h = resumo(t);
    const s = (await this.livro.ler()).sessoes.find((x) => x.resumo === h && this.vale(x)); return s ? { id: s.id, nome: s.nome, criadaEm: s.criadaEm, expira: s.expira } : null;
  }
  /** Tentativas erradas ficam só na memória: um estranho não consegue gastar as gravações gratuitas. */
  async entrar(r: Request, chave: unknown, nome: unknown): Promise<{ sessao: Sessao; cookie: string }> {
    const de = (r.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'desconhecido', e = this.erros.get(de), agora = this.agora();
    if (e && e.ate > agora && e.n >= TENTATIVAS) throw new MuitasTentativas('Muitas tentativas. Espere 15 minutos.');
    if (!this.configurado || typeof chave !== 'string' || !iguais(chave.trim(), this.chave!)) {
      if (this.erros.size > 5000) this.erros.clear(); this.erros.set(de, e && e.ate > agora ? { n: e.n + 1, ate: e.ate } : { n: 1, ate: agora + JANELA }); exige(false, 'Este link não vale. Confira se ele foi copiado inteiro.');
    }
    const t = randomBytes(32).toString('hex'), sessao: Sessao = { id: randomBytes(6).toString('hex'), nome: (typeof nome === 'string' ? nome.trim().slice(0, 40) : '') || 'Aparelho', criadaEm: agora, expira: agora + DURACAO }, antiga = lerCookie(r), h = antiga && resumo(antiga);
    await this.livro!.mudar((l) => { l.sessoes = l.sessoes.filter((x) => this.vale(x) && x.resumo !== h); exige(l.sessoes.length < MAX_APARELHOS, 'Há aparelhos demais autorizados. Remova um antes.'); l.sessoes.push({ ...sessao, resumo: resumo(t), chave: this.marca }); });
    this.erros.delete(de); return { sessao, cookie: biscoito(t, DURACAO / 1000) };
  }
  listar = async (): Promise<Sessao[]> => (await this.livro!.ler()).sessoes.filter(this.vale).map(({ id, nome, criadaEm, expira }) => ({ id, nome, criadaEm, expira }));
  /** Vale já no próximo pedido do aparelho removido. Não esbarra no limite de gravações: tirar um acesso precisa funcionar sempre. */
  revogar = (quais: (s: Sessao) => boolean) => this.livro!.mudar((l) => { const n = l.sessoes.length; l.sessoes = l.sessoes.filter((s) => !quais(s)); return n - l.sessoes.length; }, 0);
}
