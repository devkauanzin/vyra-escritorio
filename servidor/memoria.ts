import { ARQUIVOS_ACEITOS, conferirLembranca, MAX_ITENS, SITUACAO_MEMORIA, type Camada, type DadosLembranca, type Lembranca, type SituacaoMemoria } from '../src/dominio/memoria';
import type { Lembrete, Pedido } from '../src/dominio/pedidos';
import { exige } from '../src/dominio/regras';
import type { Deposito } from './cofre';
import { Documento, TETOS, type Uso } from './guarda';
import { MEMORIA_INICIAL } from './memoria-inicial';

interface Arquivo { versao: 1; uso: Uso; itens: Lembranca[] }
const letras = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('');
/** O envio passa por uma função com limite de 4,5 MB, e o arquivo cresce um terço no caminho. */
export const MAX_ARQUIVO = 2_500_000;
const nomeArquivo = (id: string) => `arquivo-${id}.json`;

/** Memória permanente e biblioteca. O MANAGER só propõe: nada passa a valer sem uma pessoa confirmar. */
export class MemoriaServidor {
  private doc: Documento<Arquivo>;
  constructor(private deposito: Deposito, private agora = Date.now) { this.doc = new Documento<Arquivo>(deposito, 'memoria.json', () => ({ versao: 1, uso: { mes: '', gravacoes: 0 }, itens: structuredClone(MEMORIA_INICIAL) }), (x) => Array.isArray(x.itens), TETOS.memoria, agora); }
  itens = async () => (await this.doc.ler()).itens;
  private nova = (d: DadosLembranca, situacao: SituacaoMemoria, origem: string): Lembranca => ({ id: letras(), ...d, situacao, versao: 1, anteriores: [], origem, arquivo: null, criadaEm: this.agora(), mudouEm: this.agora() });
  private acha(x: Arquivo, id: unknown) { const m = x.itens.find((y) => y.id === id); exige(m, 'Esta lembrança não existe.'); return m; }
  private cabe(x: Arquivo, n = 1) { exige(x.itens.length + n <= MAX_ITENS, `A memória guarda até ${MAX_ITENS} itens. Apague algum arquivado antes.`); }

  criar(dados: unknown, origem = 'voce') { const d = conferirLembranca(dados); exige(d.conteudo, 'Escreva o que deve ser lembrado.'); const m = this.nova(d, 'valendo', origem); return this.doc.mudar((x) => { this.cabe(x); x.itens.push(m); return m; }); }
  /** A versão anterior continua guardada. Decisão registrada não se reescreve. */
  editar(id: unknown, dados: unknown) {
    const d = conferirLembranca(dados); return this.doc.mudar((x) => {
      const m = this.acha(x, id); exige(m.camada !== 'historico', 'Uma decisão registrada não muda. Registre outra.'); exige(m.situacao !== 'arquivada', 'Restaure antes de editar.'); exige(d.camada === m.camada && d.dono === m.dono, 'O lugar de uma lembrança não muda. Crie outra no lugar certo.'); exige(d.conteudo || m.arquivo, 'Escreva o que deve ser lembrado.');
      if (d.titulo !== m.titulo || d.conteudo !== m.conteudo) { m.anteriores = [...m.anteriores, { versao: m.versao, titulo: m.titulo, conteudo: m.conteudo, em: m.mudouEm }].slice(-10); m.versao++; }
      Object.assign(m, { titulo: d.titulo, conteudo: d.conteudo, etiquetas: d.etiquetas, sempre: d.sempre, donoNome: d.donoNome || m.donoNome, mudouEm: this.agora() }); return m;
    });
  }
  situar(id: unknown, para: unknown) { exige(para === 'valendo' || para === 'arquivada', 'Pedido inválido.'); return this.doc.mudar((x) => { const m = this.acha(x, id); exige(m.situacao !== para, `Já está assim: ${SITUACAO_MEMORIA[para].toLowerCase()}.`); m.situacao = para; m.mudouEm = this.agora(); return m; }); }
  /** Apaga de vez, com o arquivo junto. Só o que já foi arquivado, para nunca acontecer num toque só. */
  async apagar(id: unknown) {
    const m = (await this.itens()).find((y) => y.id === id); exige(m, 'Esta lembrança não existe.'); exige(m.situacao === 'arquivada', 'Arquive antes de apagar.');
    if (m.arquivo) { const a = await this.deposito.ler(nomeArquivo(m.id)); if (a) await this.deposito.gravar(nomeArquivo(m.id), '{}', a.marca); }
    await this.doc.mudar((x) => { x.itens = x.itens.filter((y) => y.id !== id); }, m.arquivo ? 2 : 1);
  }
  async guardarArquivo(dados: unknown, nome: unknown, base64: unknown, origem = 'voce') {
    const d = conferirLembranca(dados); exige(typeof nome === 'string' && nome.length <= 120 && !/[\\/\p{Cc}]/u.test(nome), 'O nome do arquivo não é válido.'); const tipo = ARQUIVOS_ACEITOS[nome.split('.').at(-1)!.toLowerCase()]; exige(tipo && nome.includes('.'), `Tipo de arquivo não aceito. Use: ${Object.keys(ARQUIVOS_ACEITOS).join(', ')}.`);
    exige(typeof base64 === 'string' && /^[A-Za-z0-9+/]+={0,2}$/.test(base64) && base64.length % 4 === 0, 'O arquivo chegou vazio ou danificado.'); const b = Buffer.from(base64, 'base64'); exige(b.length <= MAX_ARQUIVO, 'O arquivo passa de 2,5 MB.');
    const m = { ...this.nova(d, 'valendo', origem), arquivo: { nome, tipo, tamanho: b.length } }; this.cabe(await this.doc.ler());
    await this.deposito.gravar(nomeArquivo(m.id), JSON.stringify({ tipo, base64 }), null);
    return this.doc.mudar((x) => { this.cabe(x); x.itens.push(m); return m; }, 2);
  }
  async baixar(id: unknown) { const m = (await this.itens()).find((y) => y.id === id); exige(m?.arquivo, 'Este arquivo não existe.'); const a = await this.deposito.ler(nomeArquivo(m.id)), x = a && JSON.parse(a.texto); exige(x?.base64, 'O arquivo não foi encontrado.'); return { nome: m.arquivo.nome, tipo: m.arquivo.tipo, base64: x.base64 as string }; }

  /** O que o MANAGER acha que vale lembrar. Fica fora de todo pedido até ser confirmado. */
  propor(l: Lembrete[], p: Pedido, nomeProjeto = '') {
    const novas = l.flatMap((y) => { const camada: Camada = y.camada; if ((camada === 'cliente' && !p.cliente) || (camada === 'projeto' && !p.projeto)) return []; return [this.nova(conferirLembranca({ camada, dono: camada === 'projeto' ? p.projeto : null, donoNome: camada === 'cliente' ? p.cliente : camada === 'projeto' ? nomeProjeto : '', titulo: y.titulo, conteudo: y.conteudo, etiquetas: [], sempre: false }), 'proposta', `pedido:${p.id}`)]; });
    return this.doc.mudar((x) => { const faltam = novas.filter((n) => !x.itens.some((y) => y.camada === n.camada && y.dono === n.dono && y.conteudo === n.conteudo)); if (faltam.length) { this.cabe(x, faltam.length); x.itens.push(...faltam); } });
  }
}
