import { agente, AGENTES } from '../src/dominio/agentes';
import { ehComercial, type ComercialId } from '../src/dominio/comercial';
import type { Projeto } from '../src/dominio/projetos';
import { ErroOperacao, exige } from '../src/dominio/regras';
import { relevantes, type Lembranca } from '../src/dominio/memoria';
import { anda, conferirEntendimento, conferirFinal, conferirPassos, conferirResultado, conferirRevisao, consumoZero, dependentes, livres, MAX_TENTATIVAS, mesDoPedido, pedemSim, resumir, terminou, type Consumo, type Lembrete, type Passo, type Pedido, type Resultado, type ResumoPedido } from '../src/dominio/pedidos';
import { FalhaPassageira, type Cerebro, type ContextoIA, type RetornoIA } from '../src/servicos/ia';
import type { Deposito } from './cofre';
import { Documento, mesDe, TETOS, type Uso } from './guarda';

/** Dólares. Só entram em jogo com uma IA real: a simulação custa zero. */
export interface Tetos { pedido: number; dia: number; mes: number }
interface Livro { versao: 1; uso: Uso; /** Por dia. O valor é somado antes de chamar a IA e corrigido depois: uma queda conta como gasto. */ gasto: Record<string, number>; pedidos: Pedido[] }
export interface Pecas {
  deposito: Deposito; cerebro: Cerebro; tetos: Tetos; memoria(): Promise<Lembranca[]>; propor(l: Lembrete[], p: Pedido): Promise<void>;
  projeto(id: string): Promise<Projeto | null>; /** Lê o que o agente comercial já registrou. Não pesquisa e não muda nada. */ consultar(id: ComercialId): Promise<Resultado>; agora: () => number; pausa?: number;
}
const TRAVA = 4 * 60_000, FASE = 100_000, FATIA = 170_000, MAX_CHAMADAS = 60, MAX_LIVRO = 3_000_000, MAX_EVENTOS = 200;
class Perdeu extends Error {}
const letras = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => (b % 36).toString(36)).join('');
const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const soma = (a: Consumo, b: Consumo) => { a.chamadas += b.chamadas; a.entrada += b.entrada; a.saida += b.saida; a.custo += b.custo; };
const mesAnterior = (mes: string) => { const [a, m] = mes.split('-').map(Number); return new Date(Date.UTC(a, m - 2, 1)).toISOString().slice(0, 7); };
/** Em que ponto o pedido está, sem depender de como ele parou. */
const fase = (p: Pedido) => (p.passos.length ? 'executando' as const : 'recebido' as const);

/**
 * O orquestrador. Cada mudança de estado é uma gravação só, e tudo o que falta fazer está no que foi gravado:
 * se a execução cair, a próxima continua do último ponto, sem refazer o que ficou pronto.
 */
export class Manager {
  constructor(private x: Pecas) {}
  private livro = (mes: string) => new Documento<Livro>(this.x.deposito, `manager-${mes}.json`, () => ({ versao: 1, uso: { mes: '', gravacoes: 0 }, gasto: {}, pedidos: [] }), (l) => Array.isArray(l.pedidos) && !!l.gasto, mes === mesDe(this.x.agora()) ? TETOS.pedidos : TETOS.pedidosAntigos, this.x.agora);
  private livroDe(id: unknown) { const m = typeof id === 'string' ? mesDoPedido(id) : null; exige(m, 'Pedido inválido.'); return this.livro(`${m.slice(0, 4)}-${m.slice(4)}`); }
  private evento(p: Pedido, texto: string) { p.eventos = [...p.eventos, { em: this.x.agora(), texto }].slice(-MAX_EVENTOS); p.mudouEm = this.x.agora(); }
  private mexe = (id: unknown, f: (p: Pedido, l: Livro) => void) => this.livroDe(id).mudar((l) => { const p = l.pedidos.find((y) => y.id === id); exige(p, 'Este pedido não existe.'); f(p, l); return structuredClone(p); });

  async listar(mes?: unknown): Promise<{ mes: string; anterior: string; pedidos: ResumoPedido[]; gastoMes: number }> {
    const m = typeof mes === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ? mes : mesDe(this.x.agora()), l = await this.livro(m).ler();
    return { mes: m, anterior: mesAnterior(m), pedidos: l.pedidos.map(resumir).reverse(), gastoMes: Object.values(l.gasto).reduce((a, b) => a + b, 0) };
  }
  async ver(id: unknown) { const p = (await this.livroDe(id).ler()).pedidos.find((y) => y.id === id); exige(p, 'Este pedido não existe.'); return p; }
  async criar(d: { chave?: unknown; texto?: unknown; cliente?: unknown; projeto?: unknown }) {
    exige(typeof d.chave === 'string' && /^[a-z0-9]{8,40}$/.test(d.chave), 'Pedido inválido.'); exige(typeof d.texto === 'string' && d.texto.trim(), 'Escreva o que você precisa.'); exige(d.texto.length <= 8000, 'O pedido está longo demais.');
    const { chave, texto } = d as { chave: string; texto: string }, projeto = typeof d.projeto === 'string' && d.projeto ? await this.x.projeto(d.projeto) : null; exige(!d.projeto || projeto, 'Este projeto não existe.');
    const agora = this.x.agora(), mes = mesDe(agora), novo: Pedido = { id: `p${mes.replace('-', '')}${letras(10)}`, chave, texto: texto.trim(), cliente: ((typeof d.cliente === 'string' && d.cliente.trim()) || projeto?.cliente || '').slice(0, 140), projeto: projeto?.id ?? null, simulado: this.x.cerebro.simulado, provedor: this.x.cerebro.id, situacao: 'recebido', entendimento: null, respostas: [], passos: [], memoria: [], final: null, revisoes: 0, tentativas: 0, erro: '', consumo: consumoZero(), eventos: [], trava: null, criadoEm: agora, mudouEm: agora };
    return this.livro(mes).mudar((l) => { const ja = l.pedidos.find((p) => p.chave === chave); if (ja) return ja; exige(JSON.stringify(l).length < MAX_LIVRO, 'O arquivo de pedidos deste mês está cheio. Novos pedidos voltam no mês que vem.'); const p = structuredClone(novo); this.evento(p, 'Pedido recebido.'); l.pedidos.push(p); return structuredClone(p); });
  }
  responder = (id: unknown, texto: unknown) => this.mexe(id, (p) => { exige(p.situacao === 'pergunta', 'Este pedido não está esperando resposta.'); exige(typeof texto === 'string' && texto.trim() && texto.length <= 4000, 'Escreva a resposta.'); p.respostas.push(texto.trim()); p.situacao = 'recebido'; this.evento(p, 'Você respondeu.'); });
  cancelar = (id: unknown) => this.mexe(id, (p) => { exige(!terminou(p), 'Este pedido já terminou.'); p.situacao = 'cancelado'; p.trava = null; for (const s of p.passos) if (s.situacao !== 'feito') s.situacao = 'cancelado'; this.evento(p, 'Você cancelou o pedido.'); });
  /** Tenta de novo só o que falhou. O que ficou pronto não é refeito. */
  retomar = (id: unknown) => this.mexe(id, (p) => { exige(p.situacao === 'falha' || p.situacao === 'pausado', 'Este pedido não está parado.'); for (const s of p.passos) if (s.situacao === 'falhou' || s.situacao === 'bloqueado') Object.assign(s, { situacao: 'espera', tentativas: 0, erro: '' }); p.situacao = fase(p); p.tentativas = 0; p.erro = ''; this.evento(p, 'Você mandou continuar.'); });
  autorizar = (id: unknown, passo: unknown, sim: unknown) => this.mexe(id, (p) => {
    const s = pedemSim(p).find((y) => y.id === passo); exige(s && p.situacao === 'aprovacao', 'Este passo não está esperando o seu sim.'); exige(typeof sim === 'boolean', 'Pedido inválido.');
    if (sim) s.autorizado = true; else { const d = dependentes(p.passos, [s.id]); for (const y of p.passos) if (y === s || d.has(y.id)) y.situacao = 'cancelado'; }
    this.evento(p, `Você ${sim ? 'autorizou' : 'recusou'}: ${s.titulo}.`); if (sim || !pedemSim(p).length) p.situacao = 'executando';
  });
  /** Refaz um passo pronto, com a correção pedida, e tudo que dependia dele. */
  corrigir = (id: unknown, passo: unknown, motivo: unknown) => this.mexe(id, (p) => {
    const s = p.passos.find((y) => y.id === passo); exige(s?.situacao === 'feito' && ['entregue', 'falha', 'pausado'].includes(p.situacao), 'Este passo não pode ser refeito agora.'); exige(typeof motivo === 'string' && motivo.trim() && motivo.length <= 1000, 'Diga o que precisa mudar.');
    this.refazer(p, [{ passo: s.id, motivo: motivo.trim() }]); p.final = null; p.revisoes = 0; p.situacao = 'executando'; p.erro = ''; this.evento(p, `Você pediu uma correção em: ${s.titulo}.`);
  });
  private refazer(p: Pedido, l: { passo: string; motivo: string }[]) { const d = dependentes(p.passos, l.map((y) => y.passo)); for (const s of p.passos) { const m = l.filter((y) => y.passo === s.id).map((y) => y.motivo).join('\n'); if ((m || d.has(s.id)) && s.situacao !== 'cancelado') Object.assign(s, { situacao: 'espera', tentativas: 0, erro: '', correcao: m || s.correcao }); } }

  /**
   * Decide o que vem agora e já deixa gravado: passos iniciados, espera por uma pessoa ou fim.
   * Reserva o maior custo possível das próximas chamadas. Se não couber no teto, para antes de gastar.
   */
  private preparar(p: Pedido, l: Livro): { custo: number; dia: string } {
    let n = 0;
    if (p.situacao === 'recebido') n = 2;
    if (p.situacao === 'executando') {
      const v = livres(p); n = v.filter((s) => !ehComercial(s.agente)).length;
      if (!v.length) {
        if (pedemSim(p).length) { p.situacao = 'aprovacao'; this.evento(p, 'Esperando o seu sim para continuar.'); }
        else if (p.passos.some((s) => s.situacao === 'falhou')) { p.situacao = 'falha'; p.erro = 'Alguns passos não deram certo. O que ficou pronto está guardado.'; this.evento(p, 'Parou por erro.'); }
        else if (!p.passos.some((s) => s.situacao === 'feito')) { p.situacao = 'cancelado'; this.evento(p, 'Nenhum passo sobrou para fazer.'); }
        else { p.situacao = 'revisando'; this.evento(p, 'Revisão das entregas.'); }
      } else for (const s of v) { s.situacao = 'rodando'; s.tentativas++; s.em = this.x.agora(); this.evento(p, `${agente(s.agente).nome} começou: ${s.titulo}.`); }
    }
    if (p.situacao === 'revisando') n = 2;
    if (!anda(p)) { p.trava = null; return { custo: 0, dia: '' }; }
    const c = this.x.cerebro, custo = n * c.custoMaximo, dia = new Date(this.x.agora()).toISOString().slice(0, 10), mes = Object.values(l.gasto).reduce((a, b) => a + b, 0), t = this.x.tetos;
    const motivo = p.consumo.chamadas + n > MAX_CHAMADAS ? 'Este pedido chegou ao limite de chamadas.' : !custo ? '' : mesDoPedido(p.id) !== mesDe(this.x.agora()).replace('-', '') ? 'Este pedido é de outro mês. Faça um novo para o gasto entrar no mês certo.' : p.consumo.custo + custo > t.pedido ? 'O próximo passo passaria do teto de gasto deste pedido.' : (l.gasto[dia] ?? 0) + custo > t.dia ? 'O próximo passo passaria do teto de gasto de hoje.' : mes + custo > t.mes ? 'O próximo passo passaria do teto de gasto do mês.' : '';
    if (motivo) { for (const s of p.passos) if (s.situacao === 'rodando') { s.situacao = 'espera'; s.tentativas--; } p.situacao = 'pausado'; p.erro = motivo; p.trava = null; this.evento(p, motivo); return { custo: 0, dia }; }
    if (custo) l.gasto[dia] = (l.gasto[dia] ?? 0) + custo; return { custo, dia };
  }

  /** Leva o pedido até terminar, até precisar de uma pessoa ou até o tempo desta chamada acabar. */
  async executar(id: unknown, mostra: (p: Pedido) => void = () => {}): Promise<Pedido> {
    const dono = letras(12), inicio = this.x.agora(); let reserva = { custo: 0, dia: '' };
    const salvar = async (f: (p: Pedido) => void, gasto: Consumo = consumoZero()) => {
      const anterior = reserva, p = await this.mexe(id, (y, l) => {
        if (y.trava?.dono !== dono || terminou(y)) throw new Perdeu(); soma(y.consumo, gasto);
        if (anterior.custo) l.gasto[anterior.dia] = Math.max(0, (l.gasto[anterior.dia] ?? 0) + gasto.custo - anterior.custo);
        f(y); y.trava = { dono, ate: this.x.agora() + TRAVA }; reserva = this.preparar(y, l);
      }); mostra(p); return p;
    };
    let p = await this.mexe(id, (y, l) => {
      if (!anda(y)) return; if (y.trava && y.trava.ate > this.x.agora()) return;
      exige(y.provedor === this.x.cerebro.id, 'Este pedido começou com outra IA. Faça um pedido novo.');
      // a execução anterior caiu: o que estava no meio volta para a fila, até o limite de tentativas
      for (const s of y.passos) if (s.situacao === 'rodando') { if (s.tentativas >= MAX_TENTATIVAS) this.falha(y, s, 'A execução foi interrompida vezes demais.'); else s.situacao = 'espera'; }
      if (y.trava) this.evento(y, 'Retomado de onde parou.'); y.trava = { dono, ate: this.x.agora() + TRAVA }; reserva = this.preparar(y, l);
    }); mostra(p); if (p.trava?.dono !== dono) return p;
    try {
      const itens = await this.x.memoria(), projeto = p.projeto ? await this.x.projeto(p.projeto) : null;
      while (anda(p) && p.trava?.dono === dono) {
        if (this.x.agora() - inicio > FATIA) { return await this.mexe(id, (y, l) => { if (y.trava?.dono !== dono) return; if (reserva.custo) l.gasto[reserva.dia] = Math.max(0, (l.gasto[reserva.dia] ?? 0) - reserva.custo); for (const s of y.passos) if (s.situacao === 'rodando') { s.situacao = 'espera'; s.tentativas--; } y.trava = null; }); }
        const usadas = relevantes(itens, { texto: p.texto, tipo: p.entendimento?.tipo, cliente: p.cliente, projeto: p.projeto });
        const c: ContextoIA = { pedido: p.texto, respostas: p.respostas, cliente: p.cliente, projeto: projeto && { nome: projeto.nome, descricao: projeto.descricao, briefing: projeto.briefing }, entendimento: p.entendimento, memoria: usadas.map(({ titulo, conteudo, camada }) => ({ titulo, conteudo, camada })) };
        const gasto = consumoZero(), chama = async (f: (s: AbortSignal) => Promise<RetornoIA>) => { const r = await comTempo(f); soma(gasto, r.consumo); return r.valor; };
        p = p.situacao === 'recebido' ? await this.comecar(p, c, usadas, salvar, chama, gasto) : p.situacao === 'revisando' ? await this.fechar(p, c, salvar, chama, gasto) : await this.trabalhar(p, c, salvar, chama, gasto);
      }
      return p;
    } catch (e) { if (e instanceof Perdeu) return this.ver(id); throw e; }
  }
  private falha(p: Pedido, s: Passo, erro: string) { s.situacao = 'falhou'; s.erro = erro.slice(0, 300); const d = dependentes(p.passos, [s.id]); for (const y of p.passos) if (d.has(y.id) && y.situacao === 'espera') y.situacao = 'bloqueado'; this.evento(p, `${agente(s.agente).nome} não conseguiu: ${s.titulo}. ${s.erro}`); }
  /** Erro ao entender, planejar ou fechar: tenta de novo se puder passar sozinho. */
  private async tropeco(p: Pedido, e: unknown, salvar: Salvar, gasto: Consumo) {
    const erro = mensagem(e), denovo = passa(e) && p.tentativas + 1 < MAX_TENTATIVAS; if (denovo) await espera((this.x.pausa ?? 1000) * (p.tentativas + 1));
    return salvar((y) => { y.tentativas++; this.evento(y, denovo ? `Tentando de novo: ${erro}` : `Parou: ${erro}`); if (!denovo) { y.situacao = 'falha'; y.erro = erro; } }, gasto);
  }
  private async comecar(p: Pedido, c: ContextoIA, usadas: Lembranca[], salvar: Salvar, chama: Chama, gasto: Consumo) {
    try {
      const e = conferirEntendimento(await chama((s) => this.x.cerebro.entender(c, s)));
      // só uma rodada de perguntas: depois dela, a dúvida vira suposição escrita
      if (e.perguntas.length && !p.respostas.length) return await salvar((y) => { y.entendimento = e; y.situacao = 'pergunta'; this.evento(y, 'O MANAGER precisa de uma resposta.'); }, gasto);
      if (e.perguntas.length) { e.suposicoes = [...e.suposicoes, ...e.perguntas.map((q) => `Ficou em aberto: ${q}`)]; e.perguntas = []; }
      const passos = conferirPassos(await chama((s) => this.x.cerebro.planejar({ ...c, entendimento: e }, AGENTES, s)), this.x.agora());
      return await salvar((y) => { y.entendimento = e; y.passos = passos; y.situacao = 'executando'; y.tentativas = 0; y.memoria = usadas.map(({ id, titulo, versao }) => ({ id, titulo, versao })); this.evento(y, `Plano com ${passos.length} ${passos.length === 1 ? 'passo' : 'passos'}.`); }, gasto);
    } catch (e) { if (e instanceof Perdeu) throw e; return this.tropeco(p, e, salvar, gasto); }
  }
  private async trabalhar(p: Pedido, c: ContextoIA, salvar: Salvar, chama: Chama, gasto: Consumo) {
    const l = p.passos.filter((s) => s.situacao === 'rodando');
    const r = await Promise.all(l.map(async (s) => {
      try { return { s, ok: ehComercial(s.agente) ? { ...(await this.x.consultar(s.agente)), feitoPor: 'registro' as const } : { ...conferirResultado(await chama((q) => this.x.cerebro.trabalhar(c, agente(s.agente), s, p.passos.filter((y) => s.depende.includes(y.id)), q))), feitoPor: this.x.cerebro.simulado ? 'simulacao' as const : 'ia' as const } }; } catch (e) { return { s, e }; }
    }));
    if (r.some((y) => 'e' in y && passa(y.e))) await espera(this.x.pausa ?? 1000);
    return salvar((y) => { for (const z of r) { const s = y.passos.find((q) => q.id === z.s.id)!; if ('ok' in z && z.ok) { s.situacao = 'feito'; s.resultado = z.ok; s.erro = ''; s.em = this.x.agora(); this.evento(y, `${agente(s.agente).nome} ${y.simulado && z.ok.feitoPor === 'simulacao' ? 'simulou' : 'entregou'}: ${s.titulo}.`); } else if (passa(z.e) && s.tentativas < MAX_TENTATIVAS) { s.situacao = 'espera'; s.erro = mensagem(z.e); this.evento(y, `${agente(s.agente).nome} vai tentar de novo: ${s.titulo}.`); } else this.falha(y, s, mensagem(z.e)); } }, gasto);
  }
  private async fechar(p: Pedido, c: ContextoIA, salvar: Salvar, chama: Chama, gasto: Consumo) {
    try {
      const problemas = conferirRevisao(await chama((s) => this.x.cerebro.revisar(c, p.passos, s)), p.passos);
      if (problemas.length && p.revisoes < 1) return await salvar((y) => { y.revisoes++; y.situacao = 'executando'; this.refazer(y, problemas); this.evento(y, `A revisão devolveu ${problemas.length} ${problemas.length === 1 ? 'passo' : 'passos'} para correção.`); }, gasto);
      const { final, lembrar } = conferirFinal(await chama((s) => this.x.cerebro.juntar(c, p.passos, s)));
      final.pendencias = [...final.pendencias, ...problemas.map((y) => y.motivo), ...p.passos.filter((s) => s.situacao === 'cancelado').map((s) => `Não foi feito: ${s.titulo}`)];
      const y = await salvar((z) => { z.final = final; z.situacao = 'entregue'; z.tentativas = 0; this.evento(z, z.simulado ? 'Simulação concluída.' : 'Entregue.'); }, gasto);
      if (lembrar.length) await this.x.propor(lembrar, y).catch((e) => console.error('vyra memória', e)); // a entrega já está guardada: uma lembrança perdida não pode desfazê-la
      return y;
    } catch (e) { if (e instanceof Perdeu) throw e; return this.tropeco(p, e, salvar, gasto); }
  }
}
type Salvar = (f: (p: Pedido) => void, gasto?: Consumo) => Promise<Pedido>; type Chama = (f: (s: AbortSignal) => Promise<RetornoIA>) => Promise<unknown>;
/** Resposta fora do formato também vale nova tentativa: um modelo pode acertar na segunda. */
const passa = (e: unknown) => e instanceof FalhaPassageira || e instanceof ErroOperacao;
/** O motivo só aparece quando foi escrito para uma pessoa. O resto vai para o registro do servidor. */
const mensagem = (e: unknown) => { if (passa(e)) return (e as Error).message; console.error('vyra manager', e); return 'Falha inesperada neste passo.'; };
async function comTempo<R>(f: (s: AbortSignal) => Promise<R>): Promise<R> { const a = new AbortController(); let t: ReturnType<typeof setTimeout> | undefined; try { return await Promise.race([f(a.signal), new Promise<never>((_, nao) => { t = setTimeout(() => { nao(new FalhaPassageira('A IA demorou demais.')); a.abort(); }, FASE / 2); })]); } finally { clearTimeout(t); } }
