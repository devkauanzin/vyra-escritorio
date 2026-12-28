import type { Consumo } from '../../src/dominio/pedidos';
import { FalhaPassageira, type Cerebro, type RetornoIA } from '../../src/servicos/ia';
import { entenderPorRegras, planejarPorRegras } from './regras';

/**
 * O que funciona sem IA e sem custo. O plano sai de regras fixas (regras.ts) e vale como rascunho para uma pessoa aprovar.
 * A execução é simulada: devolve textos que dizem, em cada passo, que nada foi feito.
 */
const UM: Consumo = { chamadas: 1, entrada: 0, saida: 0, custo: 0 };
const AVISO = 'SIMULAÇÃO. Nenhuma IA participou e nenhum trabalho foi feito.';

export interface OpcoesSimulado { /** Espera em cada passo, para o andamento aparecer na tela. */ pausa?: number; /** Só para teste: decide se um passo falha, e como. */ falha?: (passo: string) => 'passageira' | 'definitiva' | null }
export function criarSimulado({ pausa = 0, falha }: OpcoesSimulado = {}): Cerebro {
  const devolve = async (valor: unknown): Promise<RetornoIA> => { if (pausa) await new Promise((ok) => setTimeout(ok, pausa)); return { valor, consumo: { ...UM } }; };
  return {
    id: 'simulado', simulado: true, custoMaximo: 0,
    entender: (c) => devolve(entenderPorRegras([c.pedido, ...c.respostas], c.cliente)),
    planejar: (c) => devolve(planejarPorRegras([c.pedido, ...c.respostas], c.entendimento?.tipo)),
    trabalhar: async (c, a, p, anteriores) => {
      const f = falha?.(p.id); if (f === 'passageira') throw new FalhaPassageira('Falha passageira simulada.'); if (f) throw new Error('Falha definitiva simulada.');
      return devolve({ titulo: p.titulo, conteudo: `${AVISO}\n\nCom uma IA ligada, ${a.nome} faria aqui: ${p.instrucao}\nReceberia: ${anteriores.length ? anteriores.map((y) => y.titulo.toLowerCase()).join(', ') : 'só o pedido'}.\nMemória que usaria: ${c.memoria.map((m) => m.titulo).join(', ') || 'nenhuma'}.${p.correcao ? `\nCorreção pedida: ${p.correcao}` : ''}`, fontes: [], arquivos: [] });
    },
    revisar: () => devolve({ problemas: [] }),
    juntar: (c, passos) => {
      // só repete a frase da própria pessoa: a simulação não cria conhecimento
      const frase = c.pedido.split(/(?<=[.!?\n])\s+/).map((f) => f.trim()).find((f) => /\b(sempre|nunca|lembre)\b/i.test(f) && f.length <= 400), feitos = passos.filter((p) => p.situacao === 'feito');
      return devolve({ titulo: 'Simulação concluída', texto: `${AVISO}\n\nO caminho foi percorrido em ${feitos.length} ${feitos.length === 1 ? 'passo' : 'passos'}. As tarefas do plano continuam pendentes no escritório, para uma pessoa fazer.`, pendencias: ['Ligar uma IA real para produzir o trabalho.'],
        lembrar: frase ? [{ camada: c.projeto ? 'projeto' : c.cliente ? 'cliente' : 'global', titulo: 'Preferência citada em um pedido', conteudo: frase }] : [] });
    },
  };
}
