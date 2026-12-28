import Anthropic from '@anthropic-ai/sdk';
import type { Consumo } from '../../src/dominio/pedidos';
import { FalhaDefinitiva, FalhaPassageira, type Cerebro } from '../../src/servicos/ia';
import { criarDeModelo, type Chamada, type Nivel } from './modelo';

/** Dólares por milhão de tokens, conferidos em 28/12/2026 na página oficial de preços. "longo" vale quando a entrada passa de 100 mil tokens. */
interface Preco { entrada: number; saida: number; longo?: { entrada: number; saida: number } }
export const PRECOS: Record<string, Preco> = {
  'claude-haiku-5-5': { entrada: 0.1, saida: 0.5, longo: { entrada: 0.5, saida: 2.5 } },
  'claude-sonnet-5-6': { entrada: 2, saida: 10 }, 'claude-opus-5-6': { entrada: 4, saida: 20 },
};
export const MODELO_PADRAO = 'claude-haiku-5-5';
/** O gateway da Vercel fala a mesma língua e cobra o mesmo preço. Só mudam o endereço e a escrita do nome do modelo. */
export const CAMINHOS = {
  anthropic: { endereco: 'https://api.anthropic.com', nome: (m: string) => m },
  vercel: { endereco: 'https://ai-gateway.vercel.sh', nome: (m: string) => `anthropic/${m.replace(/-(\d+)-(\d+)$/, '-$1.$2')}` },
} as const;
export type Caminho = keyof typeof CAMINHOS;

/** Entrada maior que isto não é enviada. Com o limite de saída, fecha o maior custo possível de uma chamada. */
const MAX_LETRAS = 120_000, MAX_SAIDA = 16_000, LETRAS_POR_TOKEN = 2;
export const custoDe = (modelo: string, entrada: number, saida: number) => { const p = PRECOS[modelo], q = entrada > 100_000 && p.longo ? p.longo : p; return (entrada * q.entrada + saida * q.saida) / 1e6; };
const maximo = (modelo: string) => custoDe(modelo, MAX_LETRAS / LETRAS_POR_TOKEN, MAX_SAIDA);

export interface Ligacao { caminho: Caminho; chave: string; modelo: string; /** Só para planejar pedidos complexos. */ avancado?: string; /** Só para teste: troca a internet por respostas inventadas. */ fetch?: typeof fetch }
export function criarAnthropic({ caminho, chave, modelo, avancado, fetch }: Ligacao): Cerebro {
  const c = CAMINHOS[caminho];
  // tudo explícito: a biblioteca leria variáveis de ambiente que não foram postas para isto. Quem repete é o MANAGER, que controla o gasto
  const cliente = new Anthropic({ apiKey: chave, authToken: null, baseURL: c.endereco, maxRetries: 0, ...(fetch ? { fetch } : {}) }), modelos: Record<Nivel, string> = { economico: modelo, avancado: avancado || modelo };
  const chamar: Chamada = async (p) => {
    if (p.sistema.length + p.mensagem.length > MAX_LETRAS) throw new FalhaDefinitiva('O material deste passo é grande demais para a IA. Divida o pedido.');
    const m = modelos[p.nivel]; let r: Anthropic.Message;
    try {
      r = await cliente.messages.create({ model: c.nome(m), max_tokens: MAX_SAIDA, system: p.sistema, messages: [{ role: 'user', content: p.mensagem }], output_config: { effort: p.esforco, format: { type: 'json_schema', schema: p.esquema as Record<string, unknown> } } }, { signal: p.sinal });
    } catch (e) { throw traduz(e); }
    const u = r.usage, entrada = u.input_tokens + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0), consumo: Consumo = { chamadas: 1, entrada, saida: u.output_tokens, custo: custoDe(m, entrada, u.output_tokens) };
    if (r.stop_reason === 'refusal') throw new FalhaDefinitiva('A IA se recusou a fazer este passo. Mude o texto e tente de novo.', consumo);
    if (r.stop_reason === 'max_tokens') throw new FalhaDefinitiva('A resposta da IA ficou grande demais e foi cortada. Divida o pedido.', consumo);
    if (r.stop_reason !== 'end_turn') throw new FalhaPassageira('A IA não terminou a resposta.', consumo);
    return { texto: r.content.findLast((b) => b.type === 'text')?.text ?? '', consumo };
  };
  return criarDeModelo(`${caminho}:${modelo}${avancado ? `+${avancado}` : ''}`, maximo(modelo), chamar, maximo(modelos.avancado));
}
/** O texto do provedor vai só para o registro do servidor: pode trazer detalhes que não são para a tela. */
function traduz(e: unknown): Error {
  if (!(e instanceof Anthropic.APIError)) return e as Error;
  console.error('vyra ia', e.status ?? 'sem contato', e.type ?? '');
  if (e instanceof Anthropic.APIConnectionError || e instanceof Anthropic.APIUserAbortError) return new FalhaPassageira('Sem contato com a IA.');
  if (e instanceof Anthropic.RateLimitError) return new FalhaPassageira('A IA atingiu o limite por minuto.');
  if ((e.status ?? 0) >= 500) return new FalhaPassageira('A IA está fora do ar ou ocupada.');
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return new FalhaDefinitiva('A chave da IA não foi aceita. Confira a configuração no servidor.');
  return new FalhaDefinitiva('A IA recusou o pedido. Confira o saldo e a configuração no servidor.');
}
