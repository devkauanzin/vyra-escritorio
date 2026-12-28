import { novoId, type Pedido, type Resultado } from '../src/armazenamento/armazem';
import { BASES, juntar, separar, somar, type BaseId, type Parte, type Partes } from '../src/armazenamento/bases';
import { validar } from '../src/armazenamento/validar';
import type { Ator } from '../src/dominio/acesso';
import { aplicar, ErroOperacao, type Comando, type Operacao } from '../src/dominio/operacao';
import { exige } from '../src/dominio/regras';

/** Lugar que guarda arquivos de texto. "marca" muda a cada gravação e impede uma cópia velha de apagar a nova. */
export interface Deposito { ler(nome: string): Promise<{ texto: string; marca: string } | null>; /** Falha com Conflito se a marca não for a atual. */ gravar(nome: string, texto: string, marca: string | null): Promise<string> }
export class Conflito extends Error {}
export class LimiteDoMes extends Error {}

interface Arquivo { versao: 1; parte: Parte; /** Pedidos já atendidos: reenviar não repete. */ feitos: string[]; uso: { mes: string; gravacoes: number } }
type Lidos = Partial<Record<BaseId, { arquivo: Arquivo; marca: string }>>;

/** O plano gratuito dá 2.000 gravações por mês e bloqueia por 30 dias se passar. Paramos antes; a rotina tem folga própria. O resto fica para o MANAGER, a memória e o acesso (TETOS, em guarda.ts). */
/** Num endereço de teste os tetos são bem menores, porque a cota da conta é a mesma da produção. */
export const ehTeste = process.env.VERCEL_ENV === 'preview';
export const LIMITE = ehTeste ? { pessoa: 120, rotina: 150 } : { pessoa: 1000, rotina: 1400 }, LOTE = 60; // o aparelho envia no máximo isto por vez
const nome = (b: BaseId) => `${b}.json`, igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export class CofreServidor {
  constructor(private deposito: Deposito, private agora = Date.now, /** Um agente em rotina só abre a própria base. */ private bases: BaseId[] = BASES) {}

  private async abrir(): Promise<Lidos> {
    const l: Lidos = {};
    await Promise.all(this.bases.map(async (b) => { const x = await this.deposito.ler(nome(b)); if (!x) return; let a: Arquivo; try { a = JSON.parse(x.texto); if (a.versao !== 1 || !Array.isArray(a.feitos)) throw 0; } catch { throw new Error(`A base ${b} está ilegível. Nada foi gravado por cima.`); } l[b] = { arquivo: a, marca: x.marca }; }));
    return l;
  }
  private junta(l: Lidos): Operacao {
    const p: Partes = {}; for (const b of this.bases) if (l[b]) p[b] = l[b]!.arquivo.parte;
    const o = validar(juntar(p)); if (!o) throw new Error('Os dados do servidor não passaram na conferência. Nada foi gravado por cima.'); return o;
  }
  private revisao = (l: Lidos) => this.bases.map((b) => l[b]?.marca ?? '-').join(' ');
  private mes = () => new Date(this.agora()).toISOString().slice(0, 7);

  async abrirTudo() { const l = await this.abrir(); return { operacao: this.junta(l), revisao: this.revisao(l) }; }
  ler = async () => (await this.abrirTudo()).operacao;

  /** Lê, muda e grava só as bases que mudaram. Se alguém gravou no meio, começa de novo com os dados novos. */
  private async mudar<R>(teto: number, f: (o: Operacao, feitos: Set<string>) => { operacao: Operacao; chaves?: string[]; r: R }): Promise<{ r: R; operacao: Operacao; revisao: string }> {
    for (let volta = 0; ; volta++) {
      const l = await this.abrir(), antes = this.junta(l), { operacao, chaves = [], r } = f(antes, new Set(this.bases.flatMap((b) => l[b]?.arquivo.feitos ?? [])));
      const novo = validar(JSON.parse(JSON.stringify(operacao))); if (!novo) throw new ErroOperacao('O pedido gerou dados inválidos. Nada foi gravado.');
      const de = separar(antes), para = separar(novo), mudou = this.bases.filter((b) => !igual(de[b], para[b])); if (!mudou.length) return { r, operacao: antes, revisao: this.revisao(l) };
      const mes = this.mes(), gravacoes = BASES.reduce((n, b) => n + (l[b]?.arquivo.uso.mes === mes ? l[b]!.arquivo.uso.gravacoes : 0), 0); if (gravacoes + mudou.length > teto) throw new LimiteDoMes('O limite gratuito de gravações deste mês está no fim. O que você fez continua guardado neste aparelho e vai para o servidor no mês que vem.');
      try {
        for (const b of mudou) { const a = l[b]?.arquivo, arquivo: Arquivo = { versao: 1, parte: para[b], feitos: [...(a?.feitos ?? []), ...chaves].slice(-500), uso: { mes, gravacoes: (a?.uso.mes === mes ? a.uso.gravacoes : 0) + 1 } }; l[b] = { arquivo, marca: await this.deposito.gravar(nome(b), JSON.stringify(arquivo), l[b]?.marca ?? null) }; }
        return { r, operacao: this.junta(l), revisao: this.revisao(l) };
      } catch (e) { if (!(e instanceof Conflito) || volta >= 5) throw e; await new Promise((ok) => setTimeout(ok, 60 + Math.random() * 200 * (volta + 1))); }
    }
  }
  /** Um comando do próprio servidor: a rotina, ou o MANAGER depois do seu sim. */
  async executar(c: Comando, ator: Ator, teto = LIMITE.rotina): Promise<Resultado> {
    try { return { ok: true, id: (await this.mudar(teto, (o) => { const x = aplicar(o, c, ator, { agora: this.agora(), novoId }); return { operacao: x.operacao, r: x.id }; })).r }; }
    catch (e) { if (e instanceof ErroOperacao) return { ok: false, erro: e.message }; throw e; }
  }
  /** Os pedidos de um aparelho, na ordem. O que não puder ser aceito volta com o motivo. */
  async atender(pedidos: Pedido[], ator: Ator) {
    const agora = this.agora();
    const { r, ...x } = await this.mudar(LIMITE.pessoa, (o, feitos) => {
      const recusados: { chave: string; erro: string }[] = [], chaves: string[] = [];
      for (const p of pedidos) {
        if (feitos.has(p.chave)) continue; const ids = [...p.ids];
        // o horário é o do aparelho, mas nunca no futuro nem antes do último registro
        const em = Math.min(agora, Math.max(p.em, o.registros.at(-1)?.em ?? 0));
        try { o = aplicar(o, p.comando, ator, { agora: em, novoId: () => ids.shift() ?? novoId() }).operacao; chaves.push(p.chave); }
        catch (e) { recusados.push({ chave: p.chave, erro: e instanceof ErroOperacao ? e.message : 'Pedido inválido.' }); }
      }
      return { operacao: o, chaves, r: recusados };
    });
    return { ...x, recusados: r };
  }
  /** Traz os dados que estavam só num aparelho. Repetir não duplica. */
  async trazer(x: Operacao) { return this.mudar(LIMITE.pessoa, (o) => ({ operacao: somar(o, x), r: null })); }
}
export function lerPedidos(x: unknown): Pedido[] {
  exige(Array.isArray(x) && x.length <= LOTE, 'Pedido inválido.');
  return (x as Pedido[]).map((p) => { exige(p && typeof p.chave === 'string' && /^[a-z0-9]{8,40}$/.test(p.chave) && Number.isFinite(p.em) && p.comando && typeof p.comando === 'object' && Array.isArray(p.ids) && p.ids.length <= 40 && p.ids.every((i) => typeof i === 'string' && /^[a-z0-9]{8,40}$/.test(i)), 'Pedido inválido.'); return p; });
}
