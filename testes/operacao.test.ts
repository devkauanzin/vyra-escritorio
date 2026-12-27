import { beforeEach, describe, expect, it } from 'vitest';
import { Armazem, CHAVE, solicitacao, type Resultado } from '../src/armazenamento/armazem';
import { validar } from '../src/armazenamento/validar';
import { SISTEMA, VOCE, type Ator } from '../src/dominio/acesso';
import { AGENTES, disponibilidade, SETORES } from '../src/dominio/agentes';
import { resumo, type Comando } from '../src/dominio/operacao';
import { executarExterna, INTEGRACOES } from '../src/integracoes/portao';
import { CONEXOES, type ProvedorIA } from '../src/servicos/ia';
import { conferirPlano, Orquestrador } from '../src/servicos/orquestrador';

const disco = (ini: Record<string, string> = {}) => { const m = new Map(Object.entries(ini)); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };
const T: Extract<Comando, { tipo: 'criarTarefa' }> = { tipo: 'criarTarefa', titulo: 'Página inicial', descricao: 'x', agente: 'frontend', projeto: null, prioridade: 'media', acao: null };
const P: Extract<Comando, { tipo: 'criarProjeto' }> = { tipo: 'criarProjeto', nome: 'Site', cliente: 'Cliente', descricao: '', briefing: 'b', status: 'ativo', equipe: ['frontend', 'qa', 'qa'] };
const FRONT: Ator = { tipo: 'agente', id: 'frontend' };
let d: ReturnType<typeof disco>, a: Armazem;
beforeEach(() => { d = disco(); a = new Armazem(d); });
const id = (r: Resultado) => { if (!r.ok) throw new Error(r.erro); return r.id; };
const faz = (c: Comando, q: Ator = VOCE) => id(a.executar(c, q)), nega = (c: Comando, q: Ator = VOCE) => { const antes = a.ler(), r = a.executar(c, q); expect(r.ok).toBe(false); expect(a.ler()).toBe(antes); return r.ok ? '' : r.erro; };
const tarefa = (i: string) => a.ler().tarefas.find((t) => t.id === i)!, aprov = (i: string) => a.ler().aprovacoes.filter((p) => p.tarefa === i);

describe('equipe', () => {
  it('tem os doze agentes oficiais, com id único e setor existente', () => {
    expect(AGENTES.map((x) => x.nome).sort()).toEqual(['BACKEND', 'COPYWRITER', 'CREATIVE', 'FRONTEND', 'MANAGER', 'OPS', 'QA', 'RESEARCH', 'SEO', 'STRATEGIST', 'VYRA PROSPECT', 'VYRA STUDIO PROSPECT']);
    expect(new Set(AGENTES.map((x) => x.id)).size).toBe(12); expect(AGENTES.every((x) => SETORES.some((s) => s.id === x.setor))).toBe(true);
  });
  it('na fase 1 ninguém está conectado, disponível ou trabalhando', () => {
    expect(CONEXOES.size).toBe(0); expect(INTEGRACOES.size).toBe(0); expect(resumo(a.ler()).trabalhando).toBe(0);
    for (const x of AGENTES) { expect(a.ler().agentes[x.id].status).toBe('IDLE'); expect(disponibilidade(a.ler().agentes[x.id], CONEXOES.has(x.id))).toBe('indisponivel'); }
  });
});
describe('tarefas e projetos', () => {
  it('cria, edita, entrega e conclui, com tudo no histórico', () => {
    const p = faz(P); expect(a.ler().projetos[0].equipe).toEqual(['frontend', 'qa']);
    const t = faz({ ...T, projeto: p }); faz({ ...T, tipo: 'editarTarefa', tarefa: t, projeto: p, prioridade: 'urgente' } as Comando); expect(tarefa(t).prioridade).toBe('urgente');
    faz({ tipo: 'moverTarefa', tarefa: t, para: 'andamento' }); faz({ tipo: 'registrarEntrega', tarefa: t, titulo: 'Link', conteudo: 'y' }); faz({ tipo: 'moverTarefa', tarefa: t, para: 'concluida' });
    expect(tarefa(t)).toMatchObject({ status: 'concluida', entregas: [{ titulo: 'Link', autor: VOCE }] }); expect(resumo(a.ler())).toMatchObject({ pendentes: 0, concluidas: 1, projetos: 1 });
    expect(a.ler().registros.map((r) => r.n)).toEqual([1, 2, 3, 4, 5, 6]); expect(a.ler().registros.slice(1).every((r) => r.tarefa === t && r.projeto === p && r.agente === 'frontend')).toBe(true);
    expect(nega({ ...T, tipo: 'editarTarefa', tarefa: t } as Comando)).toMatch('Reabra');
  });
  it('recusa dados inválidos e saltos de etapa', () => {
    nega({ ...T, titulo: '  ' }); nega({ ...T, titulo: 'x'.repeat(141) }); nega({ ...T, projeto: 'nada' }); nega({ ...T, agente: 'hacker' as never }); nega({ ...T, prioridade: 'toString' as never }); nega({ ...P, cliente: '' });
    const t = faz(T); nega({ tipo: 'moverTarefa', tarefa: t, para: 'concluida' }); nega({ tipo: 'moverTarefa', tarefa: t, para: 'aprovacao' });
  });
  it('mudança que não muda nada não suja o histórico', () => { const t = faz(T); faz({ ...T, tipo: 'editarTarefa', tarefa: t } as Comando); expect(a.ler().registros).toHaveLength(1); });
});
describe('aprovações', () => {
  const S = { ...T, acao: 'publicar' as const };
  it('ação sensível espera a pessoa e só então segue', () => {
    const t = faz(S); expect(tarefa(t).status).toBe('aprovacao'); nega({ tipo: 'moverTarefa', tarefa: t, para: 'andamento' });
    const p = aprov(t)[0].id; faz({ tipo: 'decidirAprovacao', aprovacao: p, aprovar: true, nota: '' }); expect(tarefa(t).status).toBe('pendente'); nega({ tipo: 'decidirAprovacao', aprovacao: p, aprovar: false, nota: '' });
    faz({ tipo: 'moverTarefa', tarefa: t, para: 'andamento' }); faz({ tipo: 'moverTarefa', tarefa: t, para: 'concluida' }); expect(aprov(t)[0].situacao).toBe('usada');
    faz({ tipo: 'moverTarefa', tarefa: t, para: 'pendente' }); expect(tarefa(t).status).toBe('aprovacao'); expect(aprov(t).map((x) => x.situacao)).toEqual(['pendente', 'usada']);
  });
  it('mudar o conteúdo aprovado derruba a aprovação', () => {
    const t = faz(S), p = aprov(t)[0].id; faz({ tipo: 'decidirAprovacao', aprovacao: p, aprovar: true, nota: '' }); faz({ ...T, tipo: 'editarTarefa', tarefa: t, descricao: 'outra coisa' } as Comando);
    expect(tarefa(t).status).toBe('aprovacao'); expect(aprov(t).map((x) => x.situacao)).toEqual(['pendente', 'cancelada']);
  });
  it('recusa cancela a tarefa; cancelar a tarefa encerra o pedido', () => {
    const t = faz(S); faz({ tipo: 'decidirAprovacao', aprovacao: aprov(t)[0].id, aprovar: false, nota: 'Ainda não' }); expect(tarefa(t).status).toBe('cancelada');
    const u = faz(S); faz({ tipo: 'moverTarefa', tarefa: u, para: 'cancelada' }); expect(aprov(u)[0].situacao).toBe('cancelada'); expect(resumo(a.ler()).aprovacoes).toBe(0);
  });
  it('agente e sistema nunca aprovam, nem mexem no que não é deles', () => {
    const t = faz(S), c: Comando = { tipo: 'decidirAprovacao', aprovacao: aprov(t)[0].id, aprovar: true, nota: '' }; for (const q of [FRONT, { tipo: 'agente', id: 'manager' } as Ator, SISTEMA]) expect(nega(c, q)).toMatch('permissão');
    const u = faz({ ...T, agente: 'seo' }); nega({ tipo: 'moverTarefa', tarefa: u, para: 'andamento' }, FRONT); nega({ tipo: 'statusAgente', agente: 'seo', status: 'WORKING', tarefa: null }); nega(T, FRONT);
  });
  it('ação externa exige aprovação, roda uma vez e recebe o conteúdo aprovado', async () => {
    const feitas: unknown[] = [], m = new Map([['publicar' as const, { acao: 'publicar' as const, executar: async (x: unknown) => { feitas.push(x); } }]]);
    const p = faz({ tipo: 'pedirAprovacao', tarefa: null, acao: 'publicar', titulo: 'Site', detalhe: '', dados: { versao: '1' } });
    expect((await executarExterna(a, p, m)).ok).toBe(false); expect((await executarExterna(a, p)).ok).toBe(false); faz({ tipo: 'decidirAprovacao', aprovacao: p, aprovar: true, nota: '' });
    expect((await executarExterna(a, p, m)).ok).toBe(true); expect((await executarExterna(a, p, m)).ok).toBe(false); expect(feitas).toEqual([{ versao: '1' }]);
  });
});
describe('orquestrador (com provedor falso, só no teste)', () => {
  const ia = (x: Partial<ProvedorIA>): ProvedorIA => ({ id: 'falso', executar: async () => ({ tipo: 'entrega', titulo: 'Feito', conteudo: 'c' }), ...x });
  it('sem conexão, recusa e nada muda', async () => { const t = faz(T), antes = a.ler(); const r = await new Orquestrador(a, CONEXOES).executar(t); expect(r).toMatchObject({ ok: false, erro: expect.stringMatching('não está conectado') }); expect(a.ler()).toBe(antes); });
  it('com conexão, trabalha, entrega e conclui', async () => {
    const t = faz(T), visto: string[] = []; await new Orquestrador(a, new Map([['frontend', ia({ executar: async () => { visto.push(a.ler().agentes.frontend.status); return { tipo: 'entrega', titulo: 'Feito', conteudo: 'c' }; } })]])).executar(t);
    expect(visto).toEqual(['WORKING']); expect(a.ler().agentes.frontend.status).toBe('COMPLETED'); expect(tarefa(t)).toMatchObject({ status: 'concluida', entregas: [{ autor: FRONT }] });
  });
  it('falha vira erro visível', async () => { const t = faz(T); await new Orquestrador(a, new Map([['frontend', ia({ executar: async () => { throw new Error('sem cota'); } })]])).executar(t); expect(a.ler().agentes.frontend).toMatchObject({ status: 'ERROR', erro: 'sem cota' }); expect(tarefa(t).status).toBe('erro'); });
  it('pedido de aprovação para o agente', async () => { const t = faz(T); await new Orquestrador(a, new Map([['frontend', ia({ executar: async () => ({ tipo: 'aprovacao', acao: 'gastar', titulo: 'Fonte', detalhe: '', dados: {} }) })]])).executar(t); expect(a.ler().agentes.frontend.status).toBe('WAITING_APPROVAL'); expect(resumo(a.ler()).aprovacoes).toBe(1); });
  it('o MANAGER divide a solicitação e o plano é conferido', async () => {
    const s = faz(solicitacao('Site novo')); const plano = [{ titulo: 'Textos', descricao: '', agente: 'copywriter', prioridade: 'alta', acao: null }, { titulo: 'No ar', descricao: '', agente: 'ops', prioridade: 'media', acao: 'publicar' }];
    await new Orquestrador(a, new Map([['manager', ia({ planejar: async () => plano })]])).executar(s); const f = a.ler().tarefas.filter((t) => t.origem === s); expect(f.map((t) => t.status).sort()).toEqual(['aprovacao', 'pendente']);
    for (const ruim of [null, [], [{ ...plano[0], agente: 'root' }], [{ ...plano[0], acao: 'rm -rf' }], Array(21).fill(plano[0])]) expect(() => conferirPlano(ruim)).toThrow();
  });
});
describe('armazenamento', () => {
  it('guarda, reabre e acompanha outra aba', () => { const b = new Armazem(d); faz(T); b.sincronizar(); expect(b.ler().tarefas).toHaveLength(1); id(b.executar({ ...T, titulo: 'Segunda' })); faz({ ...T, titulo: 'Terceira' }); expect(new Armazem(d).ler().tarefas.map((t) => t.titulo)).toEqual(['Terceira', 'Segunda', 'Página inicial']); });
  it('traz os pedidos da versão anterior uma vez, sem apagar os originais', () => { const v = disco({ 'vyra:pedidos:v1': JSON.stringify([{ id: '1', texto: 'Criar um site', sala: 'desenvolvimento', em: 1 }]) }); expect(new Armazem(v).ler().tarefas[0]).toMatchObject({ titulo: 'Criar um site', agente: 'manager' }); expect(new Armazem(v).ler().tarefas).toHaveLength(1); expect(v.m.has('vyra:pedidos:v1')).toBe(true); });
  it('dados ilegíveis são separados, não apagados', () => { const v = disco({ [CHAVE]: '{ruim' }), x = new Armazem(v); expect(x.aviso).toBe('dados-invalidos'); expect([...v.m.entries()].some(([k, y]) => k.includes('ilegivel') && y === '{ruim')).toBe(true); });
  it('avisa quando o navegador não deixa guardar', () => { const x = new Armazem({ getItem: () => null, setItem: () => { throw new Error(); } }); expect(x.executar(T).ok).toBe(true); expect(x.aviso).toBe('nao-guarda'); expect(x.ler().tarefas).toHaveLength(1); });
  it('copia e restaura; cópia adulterada não entra', () => {
    faz({ ...T, acao: 'gastar' }); const c = a.copia(), b = new Armazem(disco()); expect(b.restaurar(c).ok).toBe(true); expect(b.ler().tarefas).toEqual(a.ler().tarefas); expect(validar(JSON.parse(b.copia()))).not.toBeNull();
    const x = JSON.parse(c); x.tarefas[0].status = 'qualquer'; expect(b.restaurar(JSON.stringify(x)).ok).toBe(false); expect(b.restaurar('oi').ok).toBe(false); expect(b.ler().tarefas).toHaveLength(1);
  });
});
