import { Conflito, ehTeste, LimiteDoMes, type Deposito } from './cofre';

export interface Uso { mes: string; gravacoes: number }
export const mesDe = (em: number) => new Date(em).toISOString().slice(0, 7);
/** Gravações por mês reservadas a cada parte nova. Com as bases atuais (até 1.400) e a lista da pesquisa, o total fica abaixo das 2.000 gratuitas. */
export const TETOS = ehTeste ? { pedidos: 100, pedidosAntigos: 10, memoria: 40, acesso: 20 } : { pedidos: 300, pedidosAntigos: 30, memoria: 100, acesso: 50 };

/** Um arquivo com controle de conflito: lê, muda e grava. Se alguém gravou no meio, refaz com os dados novos. */
export class Documento<T extends { versao: 1; uso: Uso }> {
  constructor(private deposito: Deposito, readonly nome: string, private vazio: () => T, private confere: (x: T) => boolean, private teto: number, private agora = Date.now) {}
  private async abrir(): Promise<{ doc: T; marca: string | null }> {
    const x = await this.deposito.ler(this.nome); if (!x) return { doc: this.vazio(), marca: null };
    let doc: T; try { doc = JSON.parse(x.texto); if (doc?.versao !== 1 || typeof doc.uso?.gravacoes !== 'number' || !this.confere(doc)) throw 0; } catch { throw new Error(`O arquivo ${this.nome} está ilegível. Nada foi gravado por cima.`); }
    return { doc, marca: x.marca };
  }
  ler = async () => (await this.abrir()).doc;
  /** "f" altera o rascunho e pode rodar mais de uma vez. "custa" conta gravações extras feitas junto; zero passa por cima do limite. */
  async mudar<R>(f: (d: T) => R, custa = 1): Promise<R> {
    for (let volta = 0; ; volta++) {
      const { doc, marca } = await this.abrir(), antes = JSON.stringify(doc), r = f(doc); if (JSON.stringify(doc) === antes) return r;
      const mes = mesDe(this.agora()), n = doc.uso.mes === mes ? doc.uso.gravacoes : 0; if (custa && n + custa > this.teto) throw new LimiteDoMes('O limite gratuito de gravações desta área acabou neste mês. Nada foi perdido, e ela volta no mês que vem.');
      doc.uso = { mes, gravacoes: n + custa };
      try { await this.deposito.gravar(this.nome, JSON.stringify(doc), marca); return r; } catch (e) { if (!(e instanceof Conflito) || volta >= 5) throw e; await new Promise((ok) => setTimeout(ok, 40 + Math.random() * 150 * (volta + 1))); }
    }
  }
}
