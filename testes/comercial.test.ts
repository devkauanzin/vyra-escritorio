import { beforeEach, describe, expect, it } from 'vitest';
import { Armazem, CHAVE_V1, type Resultado } from '../src/armazenamento/armazem';
import { validar } from '../src/armazenamento/validar';
import { SISTEMA, VOCE, type Ator } from '../src/dominio/acesso';
import { AGENTES, agentesDo, SETORES } from '../src/dominio/agentes';
import { COMERCIAIS, indicadores, type ComercialId, type DadosLead } from '../src/dominio/comercial';
import type { Comando } from '../src/dominio/operacao';
import { agoraNoBrasil } from '../src/dominio/rotina';
import { INTEGRACOES } from '../src/integracoes/portao';
import { CONEXOES } from '../src/servicos/ia';
import { carteiras, Orquestrador } from '../src/servicos/orquestrador';
import { AVISADORES, conferirAchados, resumoDoDia, rodarAgente, type Avisador, type Pesquisador } from '../src/servicos/rotina-diaria';

const VP: Ator = { tipo: 'agente', id: 'vyra-prospect' }, SP: Ator = { tipo: 'agente', id: 'vyra-studio-prospect' }, MANAGER: Ator = { tipo: 'agente', id: 'manager' };
const L: DadosLead = { nome: 'Negócio de teste', segmento: 'Clínica', cidade: 'Santos', estado: 'sp', site: '', instagram: '@negocio.teste', telefone: '(13) 3000-0000', email: '', necessidade: 'Sem site', justificativa: 'Atende no bairro e só tem Instagram', mensagem: 'Olá', observacoes: '', origem: 'indicacao', fonte: 'Pessoa de teste', missao: null };
const HORA = 3600_000, OITO = Date.UTC(2026, 0, 5, 11), SEIS = OITO - 2 * HORA;
let mapa: Map<string, string>, agora: number, a: Armazem;
beforeEach(() => { mapa = new Map(); agora = OITO; a = abre(); });
const abre = () => new Armazem({ getItem: (k) => mapa.get(k) ?? null, setItem: (k, v) => { mapa.set(k, v); } }, () => agora);
const id = (r: Resultado) => { if (!r.ok) throw new Error(r.erro); return r.id; };
const faz = (c: Comando, q: Ator = VOCE) => id(a.executar(c, q)), nega = (c: Comando, q: Ator = VOCE) => { const antes = a.ler(), r = a.executar(c, q); expect(r.ok).toBe(false); expect(a.ler()).toBe(antes); return r.ok ? '' : r.erro; };
const lead = (de: ComercialId = 'vyra-prospect', d: Partial<DadosLead> = {}, q?: Ator) => faz({ tipo: 'criarLead', agente: de, ...L, ...d }, q), ver = (i: string) => a.ler().leads.find((l) => l.id === i)!;
const missao = (de: ComercialId = 'vyra-prospect') => faz({ tipo: 'criarTarefa', titulo: 'Clínicas de Santos', descricao: '', agente: de, projeto: null, prioridade: 'media', acao: null });

describe('equipe comercial', () => {
  it('os dez originais continuam iguais e só entram os dois novos', () => {
    expect(AGENTES.slice(0, 10).map(({ id, nome, setor, especialidade, descricao }) => [id, nome, setor, especialidade, descricao])).toMatchSnapshot(); expect(AGENTES.slice(0, 10).every((x) => !x.ficha)).toBe(true);
    expect(AGENTES.slice(10).map((x) => x.nome)).toEqual(['VYRA PROSPECT', 'VYRA STUDIO PROSPECT']); expect(SETORES.slice(5).map((s) => [s.nome, agentesDo(s.id).length])).toEqual([['Comercial VYRA', 1], ['Comercial VYRA Studio', 1]]);
    expect(AGENTES.slice(10).map((x) => [x.ficha!.publico.length, x.ficha!.responsabilidades.length])).toEqual([[5, 9], [5, 9]]);
  });
  it('nada está ligado: IA, aviso ou envio', () => { expect([CONEXOES.size, AVISADORES.length, INTEGRACOES.size]).toEqual([0, 0, 0]); });
});
describe('leads', () => {
  it('as duas listas nunca se misturam', () => {
    const v = lead(), s = lead('vyra-studio-prospect'); expect(indicadores(a.ler().leads, 'vyra-prospect').leads).toBe(1); // o mesmo negócio pode existir nas duas, sem ligação
    expect(nega({ tipo: 'avaliarLead', lead: s, situacao: 'qualificado' }, VP)).toMatch('próprios leads'); nega({ tipo: 'editarLead', lead: v, ...L, nome: 'Outro' }, SP); nega({ tipo: 'criarLead', agente: 'vyra-prospect', ...L, nome: 'X', telefone: '', instagram: '' }, SP); nega({ tipo: 'criarLead', agente: 'vyra-prospect', ...L }, MANAGER);
    nega({ tipo: 'criarLead', agente: 'vyra-prospect', ...L, nome: 'Y', telefone: '', instagram: '', missao: missao('vyra-studio-prospect') }); nega({ tipo: 'criarLead', agente: 'seo' as never, ...L });
    expect(carteiras(a.ler(), 'vyra-prospect').map((c) => c.agente)).toEqual(['vyra-prospect']); expect(carteiras(a.ler(), 'manager').map((c) => [c.agente, c.leads.length])).toEqual([['vyra-prospect', 1], ['vyra-studio-prospect', 1]]); expect(carteiras(a.ler(), 'seo')).toEqual([]);
  });
  it('exige a origem e não repete o mesmo negócio', () => {
    nega({ tipo: 'criarLead', agente: 'vyra-prospect', ...L, fonte: ' ' }); nega({ tipo: 'criarLead', agente: 'vyra-prospect', ...L, origem: 'x' as never }); nega({ tipo: 'criarLead', agente: 'vyra-prospect', ...L, estado: 'São Paulo' }); lead('vyra-prospect', { site: 'https://www.negocioteste.com.br/a' });
    const sem = { telefone: '', site: '', instagram: '', nome: 'Outro nome' }; for (const d of [{ telefone: '+55 13 30000000' }, { site: 'negocioteste.com.br' }, { instagram: 'https://instagram.com/Negocio.Teste/' }, { nome: 'NEGOCIO de Teste' }]) expect(nega({ tipo: 'criarLead', agente: 'vyra-prospect', ...L, ...sem, ...d })).toMatch('já está na lista');
    lead('vyra-prospect', { ...sem, site: 'https://instagram.com/x' }); lead('vyra-prospect', { ...sem, nome: 'Terceiro', site: 'https://instagram.com/y' });
  });
  it('o que o agente registra nasce sem conferência; a pessoa confere', () => { const i = lead('vyra-prospect', {}, VP); expect(ver(i).conferidoEm).toBeNull(); nega({ tipo: 'conferirLead', lead: i }, VP); faz({ tipo: 'conferirLead', lead: i }); expect(ver(i).conferidoEm).toBe(agora); });
  it('oportunidade só de lead qualificado, e qualificar pede justificativa', () => {
    const i = lead(), o = { tipo: 'criarOportunidade', lead: i, titulo: 'Site', proximoPasso: '' } as const; nega(o); faz({ tipo: 'avaliarLead', lead: i, situacao: 'qualificado' }); const p = faz(o); faz({ tipo: 'moverOportunidade', lead: i, oportunidade: p, etapa: 'ganha' }); expect(indicadores(a.ler().leads, 'vyra-prospect')).toMatchObject({ qualificados: 1, abertas: 0, ganhas: 1 });
    nega({ tipo: 'avaliarLead', lead: lead('vyra-studio-prospect', { justificativa: '' }), situacao: 'qualificado' });
  });
});
describe('abordagens', () => {
  const prepara = (i: string) => { faz({ tipo: 'prepararAbordagem', lead: i, canal: 'whatsapp', mensagem: 'Olá' }, VP); return { b: ver(i).abordagens[0], p: a.ler().aprovacoes[0] }; };
  it('só saem com o sim da pessoa, uma vez, e quem marca o envio é ela', () => {
    const i = lead(), { b, p } = prepara(i), envio = { tipo: 'registrarEnvio', lead: i, abordagem: b.id } as const; expect(p).toMatchObject({ acao: 'mensagem-externa', situacao: 'pendente', lead: i, dados: { destino: L.telefone, mensagem: 'Olá' } });
    nega(envio); for (const q of [VP, MANAGER, SISTEMA]) nega({ tipo: 'decidirAprovacao', aprovacao: p.id, aprovar: true, nota: '' }, q); faz({ tipo: 'decidirAprovacao', aprovacao: p.id, aprovar: true, nota: '' }); nega(envio, VP); nega(envio, SISTEMA);
    faz(envio); nega(envio); faz({ tipo: 'registrarResposta', lead: i, abordagem: b.id, resposta: 'Quero saber mais' }); expect(indicadores(a.ler().leads, 'vyra-prospect')).toMatchObject({ enviadas: 1, respostas: 1 }); expect(a.ler().registros.filter((r) => r.lead === i).map((r) => r.tipo)).toEqual(['lead.criado', 'aprovacao.pedida', 'aprovacao.aprovada', 'abordagem.enviada', 'abordagem.respondida']);
  });
  it('trocar o destino ou descartar o lead derruba a aprovação', () => {
    const i = lead(), { p, b } = prepara(i); faz({ tipo: 'decidirAprovacao', aprovacao: p.id, aprovar: true, nota: '' }); faz({ tipo: 'editarLead', lead: i, ...L, telefone: '13 3111-1111' }); expect(a.ler().aprovacoes[0].situacao).toBe('cancelada'); nega({ tipo: 'registrarEnvio', lead: i, abordagem: b.id });
    const y = prepara(i); faz({ tipo: 'editarLead', lead: i, ...L, telefone: '13 3111-1111', observacoes: 'nota' }); expect(a.ler().aprovacoes[0].situacao).toBe('pendente'); faz({ tipo: 'avaliarLead', lead: i, situacao: 'descartado' }); expect(a.ler().aprovacoes.find((z) => z.id === y.p.id)!.situacao).toBe('cancelada'); nega({ tipo: 'prepararAbordagem', lead: i, canal: 'whatsapp', mensagem: 'x' });
  });
  it('sem contato registrado não há abordagem', () => { expect(nega({ tipo: 'prepararAbordagem', lead: lead('vyra-prospect', { telefone: '' }), canal: 'whatsapp', mensagem: 'x' })).toMatch('não tem telefone'); });
});
describe('conversas e entregas', () => {
  it('cada conversa é separada e persiste', () => {
    faz({ tipo: 'enviarMensagem', agente: 'vyra-prospect', texto: 'Comece por clínicas' }); faz({ tipo: 'enviarMensagem', agente: 'vyra-studio-prospect', texto: 'Barbearias' }, MANAGER); nega({ tipo: 'enviarMensagem', agente: 'vyra-prospect', texto: 'oi' }, SP); nega({ tipo: 'enviarMensagem', agente: 'vyra-prospect', texto: ' ' }); nega({ tipo: 'enviarMensagem', agente: 'seo' as never, texto: 'oi' });
    expect(abre().ler().mensagens.map((m) => [m.agente, m.texto])).toEqual([['vyra-prospect', 'Comece por clínicas'], ['vyra-studio-prospect', 'Barbearias']]);
  });
  it('a entrega conta os leads da missão e o MANAGER consolida uma vez', () => {
    const t = missao(), E = { tipo: 'entregarMissao', tarefa: t, formato: 'relatorio', informacoes: 'i', observacoes: '', pendencias: 'p', anexos: ['https://exemplo.com', ' '] } as const; faz({ tipo: 'avaliarLead', lead: lead('vyra-prospect', { missao: t }), situacao: 'qualificado' }); lead('vyra-prospect', { missao: t, nome: 'Outro', telefone: '', instagram: '' }); lead('vyra-prospect', { nome: 'Fora', telefone: '', instagram: '' });
    nega(E, SP); nega({ tipo: 'registrarEntrega', tarefa: t, titulo: 'x', conteudo: '' }); const e = faz(E, VP); expect(a.ler().entregas[0]).toMatchObject({ encontrados: 2, qualificados: 1, agente: 'vyra-prospect', missao: 'Clínicas de Santos', anexos: ['https://exemplo.com'] });
    const c = { tipo: 'consolidar', entregas: [e], titulo: 'Semana', texto: 'ok' } as const; nega(c, VP); faz(c, MANAGER); nega(c); expect(a.ler().entregas[0].consolidacao).toBe(a.ler().consolidacoes[0].id);
  });
  it('com IA, o agente comercial entregaria na caixa (provedor falso, só no teste)', async () => { const t = missao(); await new Orquestrador(a, new Map([['vyra-prospect', { id: 'falso', executar: async () => ({ tipo: 'entrega', titulo: 'x', conteudo: 'texto' }) }]])).executar(t); expect(a.ler().entregas[0]).toMatchObject({ tarefa: t, autor: VP, encontrados: 0 }); });
});
describe('rotina diária (com pesquisador falso, só no teste)', () => {
  const url = 'https://exemplo.com/a', achado = (x: object = {}) => ({ nome: 'Barbearia Teste', segmento: 'Barbearia', cidade: 'Santos', estado: 'SP', site: '', instagram: '@barbeariateste', telefone: '(13) 99999-0000', necessidade: 'Agenda por mensagem', justificativa: 'Perfil pede horário por mensagem', mensagem: 'Olá', fonte: url, qualificado: true, ...x });
  const pagina = (texto = 'BARBEARIA  TESTE em Santos. Ligue +55 13 99999-0000. @barbeariateste') => ({ url, texto }), P = (f: Pesquisador['pesquisar']): Pesquisador => ({ pesquisar: f }), bom = P(async () => ({ paginas: [pagina()], achados: [achado()] })), roda = async (v = bom, s = bom, avisadores: Avisador[] = [], prazo = 1000) => { const r: Record<string, string> = {}; await Promise.all(COMERCIAIS.map(async (id) => { r[id] = await rodarAgente(a, id, id === 'vyra-prospect' ? v : s, { avisadores, prazo }); })); return r; };
  it('usa o horário de São Paulo', () => { expect(agoraNoBrasil(Date.UTC(2026, 0, 5, 2, 59))).toEqual({ dia: '2026-01-04', hora: 23 }); expect(agoraNoBrasil(OITO)).toEqual({ dia: '2026-01-05', hora: 8 }); });
  it('a pessoa pode adiantar a pesquisa, mas só uma por dia', async () => { agora = SEIS; expect(await rodarAgente(a, 'vyra-prospect', bom)).toBe('Ainda não é hora.'); expect(await rodarAgente(a, 'vyra-prospect', bom, { manual: true })).toBe('concluida'); agora = OITO; expect((await roda())['vyra-prospect']).toMatch('já foi concluída'); });
  it('entrega uma vez por dia, em listas separadas, sem repetir lead no dia seguinte', async () => {
    const avisos: string[] = [], av = [{ avisar: async (_: string, t: string) => { avisos.push(t); } }]; agora = SEIS; expect(Object.values(await roda())).toEqual(['Ainda não é hora.', 'Ainda não é hora.']); agora = OITO; await roda(bom, bom, av); const antes = a.ler(); expect(Object.values(await roda(bom, bom, av))[0]).toMatch('já foi concluída'); expect(a.ler()).toBe(antes); expect(avisos).toHaveLength(2);
    expect(a.ler().leads.map((l) => [l.agente, l.situacao, l.conferidoEm, l.fonte])).toEqual([['vyra-studio-prospect', 'qualificado', null, url], ['vyra-prospect', 'qualificado', null, url]]); expect(a.ler().execucoes[0].contagem).toEqual({ pesquisados: 1, qualificados: 1, descartados: 0, novos: 1, atualizados: 0, repetidos: 0, semTelefone: 0, analisar: 0 });
    agora += 24 * HORA; await roda(); expect(a.ler().leads).toHaveLength(2); expect(a.ler().execucoes).toHaveLength(4); expect(a.ler().execucoes[0].contagem).toMatchObject({ repetidos: 1, novos: 0 }); expect(validar(JSON.parse(a.copia()))).not.toBeNull();
  });
  it('duas chamadas ao mesmo tempo não duplicam', async () => { await Promise.all([roda(), roda()]); expect(a.ler().execucoes).toHaveLength(2); expect(a.ler().leads).toHaveLength(2); });
  it('falha aparece com o motivo, não inventa entrega, não para o outro e tenta até três vezes', async () => {
    const ruim = P(async () => { throw new Error('busca fora do ar'); }), avisos: string[] = [], av = [{ avisar: async (t: string) => { avisos.push(t); } }]; await roda(ruim, bom); expect(a.ler().execucoes.find((e) => e.agente === 'vyra-prospect')).toMatchObject({ situacao: 'falha', erro: 'busca fora do ar', contagem: null, leads: [] }); expect(a.ler().leads).toHaveLength(1); expect(resumoDoDia(a.ler().execucoes, '2026-01-05')).toMatch('falhou. busca fora do ar');
    await roda(ruim, bom, av); await roda(ruim, bom, av); expect((await roda(ruim, bom, av))['vyra-prospect']).toMatch('tentativas de hoje acabaram'); expect(a.ler().execucoes).toHaveLength(2); expect(avisos).toEqual(expect.arrayContaining(['A pesquisa diária falhou']));
  });
  it('execução presa é retomada depois da trava, e demora vira falha', async () => {
    faz({ tipo: 'iniciarRotina', agente: 'vyra-prospect' }, SISTEMA); nega({ tipo: 'iniciarRotina', agente: 'vyra-prospect' }, SISTEMA); agora += HORA; expect((await roda())['vyra-prospect']).toBe('concluida'); expect(a.ler().execucoes.find((e) => e.agente === 'vyra-prospect')!.tentativas).toBe(2);
    agora += 24 * HORA; expect((await roda(P(() => new Promise(() => {})), bom, [], 20))['vyra-prospect']).toMatch('passou do tempo');
  });
  it('só o executor mexe na rotina', () => { for (const q of [VOCE, VP, MANAGER]) nega({ tipo: 'iniciarRotina', agente: 'vyra-prospect' }, q); });
  it('contato que não está na fonte some; negócio sem prova é recusado', () => {
    const r = conferirAchados([achado({ telefone: '(13) 98888-7777', instagram: '@barbeariateste2', site: 'https://inventado.com.br' }), achado({ nome: 'Não existe' }), achado({ fonte: 'https://outro.com' }), achado({ justificativa: '' }), achado({ cidade: '' }), null], [pagina()]);
    expect(r.achados).toHaveLength(1); expect(r.achados[0]).toMatchObject({ telefone: '', instagram: '', site: '' }); expect(r.recusados).toHaveLength(5); expect(conferirAchados([achado()], [pagina()]).achados[0]).toMatchObject({ telefone: '(13) 99999-0000', instagram: '@barbeariateste' }); expect(() => conferirAchados('x', [])).toThrow();
  });
  it('completa o que faltava num lead conhecido, sem trocar o que a pessoa escreveu', async () => { const i = lead('vyra-prospect', { nome: 'Barbearia Teste', telefone: '', instagram: '@barbeariateste', necessidade: 'minha nota' }); await roda(); expect(ver(i)).toMatchObject({ telefone: '(13) 99999-0000', necessidade: 'minha nota', conferidoEm: null }); expect(a.ler().leads.filter((l) => l.agente === 'vyra-prospect')).toHaveLength(1); });
});
describe('dados', () => {
  it('converte os dados da versão publicada sem perder nada e sem tocar na chave antiga', () => {
    faz({ tipo: 'criarTarefa', titulo: 'Antiga', descricao: '', agente: 'seo', projeto: null, prioridade: 'alta', acao: 'gastar' }); const { leads: _l, mensagens: _m, entregas: _e, consolidacoes: _c, execucoes: _x, ...v1 } = JSON.parse(a.copia()); v1.versao = 1; delete v1.agentes['vyra-prospect']; delete v1.agentes['vyra-studio-prospect']; const t = JSON.stringify(v1);
    mapa = new Map([[CHAVE_V1, t]]); const b = abre(); expect(b.aviso).toBeNull(); expect(b.ler()).toMatchObject({ versao: 2, leads: [], tarefas: v1.tarefas, aprovacoes: v1.aprovacoes, registros: v1.registros }); expect(b.ler().agentes['vyra-prospect'].status).toBe('IDLE'); expect(mapa.get(CHAVE_V1)).toBe(t); expect(abre().ler().tarefas).toHaveLength(1); expect(b.restaurar(t).ok).toBe(true);
  });
  it('cópia adulterada não entra', () => { lead(); for (const f of [(x: any) => { x.leads[0].agente = 'seo'; }, (x: any) => { x.leads[0].fonte = 1; }, (x: any) => { x.mensagens = {}; }, (x: any) => { x.leads.push(x.leads[0]); }]) { const x = JSON.parse(a.copia()); f(x); expect(validar(x)).toBeNull(); } });
});
