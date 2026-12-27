import { beforeEach, describe, expect, it } from 'vitest';
import { Armazem, CHAVE, CHAVE_NUVEM } from '../src/armazenamento/armazem';
import { juntar, separar } from '../src/armazenamento/bases';
import { VOCE } from '../src/dominio/acesso';
import { proximaExecucao, situacaoReal } from '../src/dominio/rotina';
import { relatorioDoDia, rodarAgente, type Pesquisador } from '../src/servicos/rotina-diaria';
import { criarApi } from '../servidor/api';
import { CofreServidor, Conflito, LIMITE } from '../servidor/cofre';
import { depositoMemoria, marcaForte } from '../servidor/deposito';
import { criarPesquisador } from '../servidor/pesquisa/pesquisador';
import { DIA, OITO, redeFalsa } from './falsos';

const SENHA = 'senha-so-de-teste', CRON = 'segredo-so-de-teste', VP = 'vyra-prospect', SP = 'vyra-studio-prospect';
let agora: number, dep: ReturnType<typeof depositoMemoria>, pesquisador: Pesquisador, api: ReturnType<typeof criarApi>, ip = 0;
beforeEach(() => { agora = OITO; dep = depositoMemoria(); pesquisador = criarPesquisador(redeFalsa(), { agora: () => agora, pausa: 0 }); api = nova(); ip++; });
const nova = (x: object = {}) => criarApi({ senha: SENHA, segredoDoRelogio: CRON, producao: true, deposito: dep, pesquisador: { pesquisar: (...a) => pesquisador.pesquisar(...a) }, agora: () => agora, ...x });
const pede = (corpo: unknown, cookie = '', h: Record<string, string> = {}) => new Request('https://vyra.teste/api/x', { method: 'POST', body: JSON.stringify(corpo), headers: { origin: 'https://vyra.teste', cookie, 'x-forwarded-for': `10.0.0.${ip}`, ...h } });
const entra = async () => (await api.entrar(pede({ senha: SENHA }))).headers.get('set-cookie')!.split(';')[0];
const relogio = (id: typeof VP | typeof SP, chave = CRON) => api.rotina(id)(new Request('https://vyra.teste/api/r', { headers: { authorization: `Bearer ${chave}` } }));
const tudo = () => new CofreServidor(dep, () => agora).ler(), arquivo = (n: string) => dep.m.get(`${n}.json`)?.texto ?? '';

/** Um aparelho: o mesmo Armazem do aplicativo, falando com a mesma API, sem navegador. */
function aparelho(cookie: string) {
  const m = new Map<string, string>(), a = new Armazem({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } }, () => agora);
  const chama = async (x: object) => { const r = await (await api.estado(pede(x, cookie))).json(); return r; };
  return { a, m, async troca() { const l = a.pendentes(), r = await chama(l.length ? { acao: 'enviar', pedidos: l, revisao: a.revisao() } : { acao: 'ler', revisao: a.revisao() }); a.receber(r.revisao, r.operacao, l.map((p) => p.chave)); return r; }, async traz() { const r = await chama({ acao: 'trazer', operacao: a.ler() }); a.receber(r.revisao, r.operacao); return r; } };
}
const LEAD = { nome: 'Negócio de teste', segmento: '', cidade: 'Santos', estado: 'SP', site: '', instagram: '', telefone: '(13) 3000-0000', email: '', necessidade: '', justificativa: 'j', mensagem: 'Olá', observacoes: '', origem: 'indicacao', fonte: 'Pessoa de teste', missao: null } as const;

describe('acesso', () => {
  it('sem senha certa não lê, não grava e não pesquisa', async () => {
    let leituras = 0; const ler = dep.ler; dep.ler = (n) => { leituras++; return ler(n); };
    for (const c of ['', '__Host-vyra=9999999999.falsa']) { expect(await (await api.estado(pede({ acao: 'ler' }, c))).json()).toEqual({ configurada: true, entrar: true }); expect(await (await api.pesquisar(pede({ agente: VP }, c))).json()).toEqual({ configurada: true, entrar: true }); }
    expect(await (await api.entrar(pede({ senha: 'errada' }))).json()).toMatchObject({ ok: false }); expect(leituras).toBe(0);
    const c = await entra(); expect((await (await api.estado(pede({ acao: 'ler' }, c))).json()).operacao).toBeTruthy(); agora += 181 * DIA; expect((await (await api.estado(pede({ acao: 'ler' }, c))).json()).entrar).toBe(true);
  });
  it('trocar a senha derruba as entradas antigas', async () => { const c = await entra(); api = nova({ senha: 'outra-senha-de-teste' }); expect((await (await api.estado(pede({ acao: 'ler' }, c))).json()).entrar).toBe(true); });
  it('freia tentativas, recusa outra origem e só o relógio chama a rotina', async () => {
    for (let i = 0; i < 8; i++) await api.entrar(pede({ senha: 'x' })); expect((await api.entrar(pede({ senha: SENHA }))).status).toBe(429);
    expect((await api.estado(pede({}, '', { origin: 'https://outro.site' }))).status).toBe(403); expect((await relogio(VP, 'errado')).status).toBe(401); expect(dep.m.size).toBe(0);
  }, 15000);
  it('sem banco ou com senha curta, responde que não está configurada', async () => { for (const x of [{ deposito: null }, { senha: 'curta' }, { senha: undefined }]) expect(await (await nova(x).estado(pede({ acao: 'ler' }))).json()).toEqual({ configurada: false }); expect((await nova({ segredoDoRelogio: undefined }).rotina(VP)(new Request('https://a.b', { headers: { authorization: 'Bearer undefined' } }))).status).toBe(401); });
});
describe('rotina no servidor', () => {
  it('pesquisa, grava, separa as bases e não vaza dado na resposta', async () => {
    const r = await (await relogio(VP)).json(); expect(r).toEqual({ agente: VP, resultado: 'concluida' }); expect([...dep.m.keys()]).toEqual([`${VP}.json`]); await relogio(SP);
    expect(arquivo(VP)).toContain('Belmonte'); expect(arquivo(VP)).not.toContain('Tesoura Fina'); expect(arquivo(SP)).toContain('Tesoura Fina'); expect(arquivo(SP)).not.toContain('Belmonte');
    const o = await tudo(); expect(o.execucoes).toHaveLength(2); expect(o.leads.every((l) => (l.agente === SP) === (l.segmento === 'Barbearia'))).toBe(true); expect(o.leads.every((l) => /^https:\/\/(www\.openstreetmap\.org|minhareceita\.org)\//.test(l.fonte) && l.abordagens.length === 0 && l.provas!.length > 0)).toBe(true); expect(o.leads.find((l) => l.nome === 'Pet Sem Site')!.situacao).toBe('novo');
  });
  it('uma por dia, sem duplicar no dia seguinte, nem com duas chamadas juntas', async () => {
    const [x, y] = await Promise.all([relogio(VP), relogio(VP)]), r = [await x.json(), await y.json()].map((z) => z.resultado); expect(r.filter((z) => z === 'concluida')).toHaveLength(1); const n = (await tudo()).leads.length; expect((await (await relogio(VP)).json()).resultado).toMatch('já foi concluída'); expect((await tudo()).leads).toHaveLength(n);
    agora += DIA; expect((await (await relogio(VP)).json()).resultado).toBe('concluida'); const o = await tudo(); expect(o.leads).toHaveLength(n); expect(o.execucoes).toHaveLength(2); expect(new Set(o.leads.map((l) => l.fonte)).size).toBe(n);
  });
  it('antes das 7h não roda', async () => { agora = OITO - 2 * 3600_000; expect((await (await relogio(VP)).json()).resultado).toBe('Ainda não é hora.'); expect(dep.m.size).toBe(0); });
  it('falha, aparece como falha e se recupera no próximo horário', async () => {
    const boa = pesquisador; pesquisador = { pesquisar: async () => { throw new Error('o mapa não respondeu'); } }; await relogio(VP); let e = (await tudo()).execucoes[0]; expect(e).toMatchObject({ situacao: 'falha', erro: 'o mapa não respondeu', tentativas: 1, leads: [] }); expect(relatorioDoDia(await tudo(), '2026-01-05', agora)).toContain('falhou. o mapa não respondeu');
    pesquisador = boa; agora += 20 * 60_000; expect((await (await relogio(VP)).json()).resultado).toBe('concluida'); e = (await tudo()).execucoes[0]; expect(e).toMatchObject({ situacao: 'concluida', tentativas: 2, erro: null });
  });
  it('banco fora do ar na hora de gravar nunca vira "concluída"', async () => {
    const gravar = dep.gravar; let n = 0; dep.gravar = (...a) => { if (n++) throw new Error('banco fora do ar'); return gravar(...a); }; const r = await relogio(VP); expect(r.status).toBe(500); const e = (await tudo()).execucoes[0]; expect(e.situacao).toBe('rodando'); expect(situacaoReal(e, agora + 16 * 60_000)).toBe('interrompida'); expect(relatorioDoDia(await tudo(), '2026-01-05', agora + 16 * 60_000)).toContain('interrompida antes de terminar');
    dep.gravar = gravar; agora += 20 * 60_000; expect((await (await relogio(VP)).json()).resultado).toBe('concluida');
  });
  it('base ilegível não é gravada por cima', async () => { dep.m.set(`${VP}.json`, { texto: '{ruim', marca: 'z' }); expect((await relogio(VP)).status).toBe(500); expect(arquivo(VP)).toBe('{ruim'); expect((await (await relogio(SP)).json()).resultado).toBe('concluida'); });
  it('a pessoa pesquisa pela tela, com a conta aberta', async () => { const c = await entra(); agora = OITO - 5 * 3600_000; expect(await (await api.pesquisar(pede({ agente: SP }, c))).json()).toMatchObject({ resultado: 'concluida' }); expect((await api.pesquisar(pede({ agente: 'seo' }, c))).status).toBe(400); });
  it('próxima execução', () => {
    const e = (x: object) => [{ agente: VP, dia: '2026-01-05', ...x }] as never, h = (l: never[], em: number) => new Date(proximaExecucao(l, VP, em)).toISOString(), SEIS = OITO - 2 * 3600_000;
    expect(h([], SEIS)).toBe('2026-01-05T10:00:00.000Z'); expect(h(e({ situacao: 'falha', tentativas: 1 }), Date.UTC(2026, 0, 5, 10, 2))).toBe('2026-01-05T10:20:00.000Z'); expect(h(e({ situacao: 'concluida', tentativas: 1 }), Date.UTC(2026, 0, 5, 10, 2))).toBe('2026-01-06T10:00:00.000Z'); expect(h([], OITO)).toBe('2026-01-06T10:00:00.000Z');
  });
});
describe('aparelhos', () => {
  it('o que um faz aparece no outro, com o mesmo id', async () => {
    const c = await entra(), a = aparelho(c), b = aparelho(c); await a.troca(); await b.troca(); const r = a.a.executar({ tipo: 'criarLead', agente: VP, ...LEAD }); expect(a.a.pendentes()).toHaveLength(1); await a.troca(); expect(a.a.pendentes()).toHaveLength(0); await b.troca(); expect(b.a.ler().leads[0].id).toBe((r as { id: string }).id); expect(b.a.ler()).toEqual(a.a.ler());
    expect((await b.troca()).operacao).toBeUndefined(); // nada novo: não baixa tudo de novo
  });
  it('aprovação humana vale nos dois, e nada é enviado', async () => {
    const c = await entra(), a = aparelho(c), b = aparelho(c); await a.troca(); const l = (a.a.executar({ tipo: 'criarLead', agente: SP, ...LEAD }) as { id: string }).id, ab = (a.a.executar({ tipo: 'prepararAbordagem', lead: l, canal: 'whatsapp', mensagem: 'Olá' }) as { id: string }).id; expect(a.a.executar({ tipo: 'registrarEnvio', lead: l, abordagem: ab }).ok).toBe(false);
    await a.troca(); await b.troca(); b.a.executar({ tipo: 'decidirAprovacao', aprovacao: b.a.ler().aprovacoes[0].id, aprovar: true, nota: '' }); expect(b.a.executar({ tipo: 'registrarEnvio', lead: l, abordagem: ab }).ok).toBe(true); await b.troca(); await a.troca(); expect(a.a.ler().leads[0].abordagens[0].enviadaEm).toBe(agora); expect(arquivo(SP)).toContain(ab); expect(arquivo(VP)).not.toContain(ab); expect(arquivo('central')).not.toContain(ab);
  });
  it('os dois mudam ao mesmo tempo e nada se perde; reenviar não repete', async () => {
    const c = await entra(), a = aparelho(c), b = aparelho(c); await a.troca(); await b.troca(); a.a.executar({ tipo: 'enviarMensagem', agente: VP, texto: 'do iPhone' }); b.a.executar({ tipo: 'enviarMensagem', agente: VP, texto: 'do iPad' }); const l = a.a.pendentes();
    await Promise.all([a.troca(), b.troca()]); await api.estado(pede({ acao: 'enviar', pedidos: l }, c)); await a.troca(); await b.troca(); expect(a.a.ler().mensagens.map((m) => m.texto).sort()).toEqual(['do iPad', 'do iPhone']); expect(b.a.ler()).toEqual(a.a.ler());
  });
  it('sem internet guarda na fila; recusa volta com o motivo', async () => {
    const c = await entra(), a = aparelho(c), b = aparelho(c); await a.troca(); const l = (a.a.executar({ tipo: 'criarLead', agente: VP, ...LEAD }) as { id: string }).id; await a.troca(); await b.troca(); b.a.executar({ tipo: 'apagarLead', lead: l }); await b.troca(); a.a.executar({ tipo: 'avaliarLead', lead: l, situacao: 'qualificado' });
    const reaberto = new Armazem({ getItem: (k) => a.m.get(k) ?? null, setItem: () => {} }, () => agora); expect(reaberto.pendentes()).toHaveLength(1); const r = await a.troca(); expect(r.recusados[0].erro).toMatch('foram apagados'); expect(a.a.ler().leads[0].apagado).toBe(true);
  });
  it('a primeira entrada soma o que estava no aparelho, sem apagar nem repetir', async () => {
    const c = await entra(), a = aparelho(c), b = aparelho(c); a.a.executar({ tipo: 'enviarMensagem', agente: VP, texto: 'antiga' }); a.a.executar({ tipo: 'criarProjeto', nome: 'P', cliente: '', objetivo: '', briefing: '', equipe: [], tarefas: [] } as never); const antes = a.m.get(CHAVE); await relogio(VP); await a.traz(); await a.traz(); await b.troca();
    expect(b.a.ler().mensagens.map((m) => m.texto)).toEqual(['antiga']); expect(b.a.ler().leads.length).toBeGreaterThan(0); expect(a.m.get(CHAVE)).toBe(antes); a.a.sairDaNuvem(); expect(a.m.has(CHAVE_NUVEM)).toBe(false); expect(a.a.ler().leads).toEqual([]); expect(a.a.ler().mensagens).toHaveLength(1);
  });
  it('o aparelho não consegue agir como sistema nem mandar lixo', async () => {
    const c = await entra(), p = (comando: object) => api.estado(pede({ acao: 'enviar', pedidos: [{ chave: 'chave12345', em: agora, ids: [], comando }] }, c)); expect((await (await p({ tipo: 'iniciarRotina', agente: VP })).json()).recusados).toHaveLength(1); expect((await (await p({ tipo: 'criarLead', agente: VP })).json()).recusados).toHaveLength(1); expect((await (await p({ tipo: 'naoexiste' })).json()).recusados).toHaveLength(1); expect((await api.estado(pede({ acao: 'enviar', pedidos: [{}] }, c))).status).toBe(400); expect(dep.m.size).toBe(0);
  });
});
describe('guarda', () => {
  it('grava com a marca forte, mesmo quando a base chega compactada', () => { expect([marcaForte('W/"a1"'), marcaForte('"a1"')]).toEqual(['"a1"', '"a1"']); });
  it('separar e juntar devolve a mesma operação', async () => { await relogio(VP); await relogio(SP); const c = new CofreServidor(dep, () => agora); await c.executar({ tipo: 'criarTarefa', titulo: 'T', descricao: '', agente: 'ops', projeto: null, prioridade: 'alta', acao: 'publicar' }, VOCE); await c.executar({ tipo: 'criarTarefa', titulo: 'M', descricao: '', agente: VP, projeto: null, prioridade: 'alta', acao: null }, VOCE); const o = await c.ler(); expect(juntar(separar(o))).toEqual(o); });
  it('tarefa que muda de responsável muda de base sem se duplicar', async () => { const c = new CofreServidor(dep, () => agora), t = await c.executar({ tipo: 'criarTarefa', titulo: 'T', descricao: '', agente: VP, projeto: null, prioridade: 'alta', acao: 'publicar' }, VOCE); await c.executar({ tipo: 'editarTarefa', tarefa: (t as { id: string }).id, titulo: 'T', descricao: '', agente: 'ops', projeto: null, prioridade: 'alta', acao: 'publicar' }, VOCE); const o = await c.ler(); expect(o.tarefas).toHaveLength(1); expect(JSON.parse(arquivo(VP)).parte.tarefas).toEqual([]); });
  it('para antes do limite gratuito, e a rotina tem folga', async () => { const c = new CofreServidor(dep, () => agora), M = { tipo: 'enviarMensagem', agente: VP, texto: 'x' } as const; await c.executar(M, VOCE); const x = JSON.parse(arquivo(VP)); x.uso.gravacoes = LIMITE.pessoa; dep.m.set(`${VP}.json`, { texto: JSON.stringify(x), marca: 'k' }); const k = await entra(), r = await api.estado(pede({ acao: 'enviar', pedidos: [{ chave: 'chave12345', em: agora, ids: ['abcdefgh1'], comando: M }] }, k)); expect(r.status).toBe(429); expect((await (await relogio(VP)).json()).resultado).toBe('concluida'); agora += 31 * DIA; expect((await c.executar(M, VOCE)).ok).toBe(true); });
  it('conflito sem fim vira erro, não perda', async () => { dep.gravar = async () => { throw new Conflito(); }; await expect(new CofreServidor(dep, () => agora).executar({ tipo: 'enviarMensagem', agente: VP, texto: 'x' }, VOCE)).rejects.toThrow(); }, 15000);
  it('exclusão some de tudo e o negócio não volta', async () => { await relogio(VP); const c = new CofreServidor(dep, () => agora), l = (await c.ler()).leads.find((x) => x.nome === 'Clínica Belmonte')!; await c.executar({ tipo: 'apagarLead', lead: l.id }, VOCE); expect(arquivo(VP)).not.toMatch(/Belmonte|3333-1111|98765-4321|clinicaantiga/); agora += 100 * DIA; await relogio(VP); expect(arquivo(VP)).not.toContain('Belmonte'); });
  it('o relatório do MANAGER mostra os dois em blocos separados', async () => { await relogio(VP); await relogio(SP); const [a, b] = relatorioDoDia(await tudo(), '2026-01-05', agora).split('\n\n'); expect(a).toMatch(/^VYRA PROSPECT: /); expect(a).toContain('Belmonte'); expect(a).not.toContain('Tesoura'); expect(b).toMatch(/^VYRA STUDIO PROSPECT: /); expect(b).toContain('Tesoura Fina'); expect(b).not.toContain('Belmonte'); });
  it('o executor é o único que roda a rotina', async () => { expect(await rodarAgente({ ler: tudo, executar: (x) => new CofreServidor(dep, () => agora).executar(x, VOCE) }, VP, pesquisador)).toMatch(/não pode|permiss/i); });
});
