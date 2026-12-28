import { beforeEach, describe, expect, it } from 'vitest';
import { chaveCliente, relevantes, type Lembranca } from '../src/dominio/memoria';
import { bancada } from './apoio';

let b: ReturnType<typeof bancada>; beforeEach(async () => { b = bancada(); await b.entra(); });
const d = (x: object = {}) => ({ camada: 'global', dono: null, donoNome: '', titulo: 'Título', conteudo: 'Conteúdo', etiquetas: [], sempre: false, ...x }), m = (acao: string, x: object = {}) => b.chama('memoria', { acao, ...x }), cria = async (x: object) => (await m('criar', { dados: d(x) })).item as Lembranca, itens = async () => (await m('listar')).itens as Lembranca[];

describe('guardar e recuperar', () => {
  it('começa com o que a VYRA já definiu, sem gastar gravação', async () => { expect((await itens()).map((x) => x.id)).toContain('vyraidentidade'); expect(b.arquivo('memoria.json')).toBe(''); });
  it('continua lá em outra execução do servidor e em outro aparelho', async () => { const x = await cria({ titulo: 'Horário' }); b.troca({}); await b.entra(); expect((await itens()).find((y) => y.id === x.id)).toEqual(x); expect((await itens()).length).toBe(8); });
  it('editar cria versão e guarda a anterior', async () => { const x = await cria({}); const r = (await m('editar', { id: x.id, dados: d({ conteudo: 'Novo' }) })).item; expect(r).toMatchObject({ versao: 2, conteudo: 'Novo', anteriores: [{ versao: 1, conteudo: 'Conteúdo' }] }); expect((await m('editar', { id: x.id, dados: d({ camada: 'cliente', donoNome: 'Outro' }) })).status).toBe(400); });
  it('decisão registrada não se reescreve', async () => { const x = await cria({ camada: 'historico' }); expect((await m('editar', { id: x.id, dados: d({ camada: 'historico', conteudo: 'x' }) })).status).toBe(400); });
  it('duas gravações ao mesmo tempo não se perdem', async () => { await Promise.all([cria({ titulo: 'A' }), cria({ titulo: 'B' }), cria({ titulo: 'C' })]); expect((await itens()).slice(-3).map((x) => x.titulo).sort()).toEqual(['A', 'B', 'C']); });
  it('arquivo ilegível não é gravado por cima', async () => { b.dep.m.set('memoria.json', { texto: '{ruim', marca: 'k' }); expect((await m('criar', { dados: d() })).status).toBe(500); expect(b.arquivo('memoria.json')).toBe('{ruim'); });
  it('recusa dados ruins', async () => { for (const x of [{ camada: 'x' }, { titulo: '' }, { conteudo: '' }, { conteudo: 'a'.repeat(20001) }, { camada: 'cliente', donoNome: ' ' }, { camada: 'projeto', dono: '../x' }, { etiquetas: [1] }]) expect((await m('criar', { dados: d(x) })).status).toBe(400); });
});
describe('separação', () => {
  it('um cliente nunca aparece no trabalho de outro, nem um projeto', async () => {
    await cria({ camada: 'cliente', donoNome: 'Padaria Fictícia', titulo: 'Tom', conteudo: 'segredo da padaria', sempre: true }); await cria({ camada: 'cliente', donoNome: 'Oficina Inventada', titulo: 'Tom', conteudo: 'segredo da oficina', sempre: true }); await cria({ camada: 'projeto', dono: 'projetoum1', donoNome: 'P1', conteudo: 'segredo do projeto', sempre: true }); await cria({ camada: 'modelo', donoNome: 'Oficina Inventada', titulo: 'Modelo carrossel', conteudo: 'modelo da oficina', etiquetas: ['carrossel'] });
    const l = await itens(), ve = (cliente: string, projeto: string | null = null) => relevantes(l, { texto: 'carrossel com tom certo', tipo: 'carrossel', cliente, projeto }).map((x) => x.conteudo).join(' ');
    expect(ve('PADARIA ficticia')).toContain('da padaria'); expect(ve('padaria fictícia')).not.toMatch(/oficina|do projeto/); expect(ve('Oficina Inventada')).toMatch(/segredo da oficina.*|modelo da oficina/); expect(ve('')).not.toMatch(/padaria|oficina|do projeto/); expect(ve('', 'projetoum1')).toContain('do projeto'); expect(ve('', 'projetodois')).not.toContain('do projeto');
  });
  it('o MANAGER recebe só o que cabe ao pedido, e registra o que usou', async () => {
    const mel = await cria({ camada: 'cliente', donoNome: 'Padaria Fictícia', titulo: 'Tom da padaria', sempre: true }); await cria({ camada: 'cliente', donoNome: 'Oficina Inventada', titulo: 'Tom da oficina', sempre: true }); const p = (await b.executar((await b.segue((await b.criar('carrossel', { cliente: 'Padaria Fictícia' })).id)).id)).at(-1).pedido;
    expect(p.memoria).toContainEqual({ id: mel.id, titulo: 'Tom da padaria', versao: 1 }); expect(JSON.stringify(p)).not.toContain('oficina'); expect(p.passos[0].resultado.conteudo).toContain('Tom da padaria'); expect(p.passos[0].resultado.conteudo).toContain('Medidas de carrossel');
  });
  it('fora do que vale: proposta, arquivada e histórico; e respeita o espaço', () => { const x = (y: Partial<Lembranca>): Lembranca => ({ id: 'a', camada: 'global', dono: null, donoNome: '', titulo: 'T', conteudo: 'c'.repeat(100), etiquetas: [], sempre: true, situacao: 'valendo', versao: 1, anteriores: [], origem: '', arquivo: null, criadaEm: 0, mudouEm: 0, ...y }), q = { texto: '', cliente: '', projeto: null }; expect(relevantes([x({ situacao: 'proposta' }), x({ situacao: 'arquivada' }), x({ camada: 'historico' })], q)).toEqual([]); expect(relevantes([x({}), x({}), x({})], q, 210)).toHaveLength(2); expect(chaveCliente('  Café & Cia. ')).toBe('cafe-cia'); });
});
describe('propostas do MANAGER', () => {
  it('só valem depois do sim, e não se repetem', async () => {
    const pede = async () => b.executar((await b.segue((await b.criar('Faça um carrossel. Nunca use foto de banco de imagem.', { cliente: 'Padaria Fictícia' })).id)).id); await pede(); await pede(); const l = (await itens()).filter((x) => x.situacao === 'proposta'); expect(l).toHaveLength(1); expect(l[0]).toMatchObject({ camada: 'cliente', dono: 'padaria-ficticia', conteudo: 'Nunca use foto de banco de imagem.', origem: expect.stringMatching(/^pedido:p202601/) });
    const usou = async () => (await b.executar((await b.segue((await b.criar('outro carrossel sobre preferência', { cliente: 'Padaria Fictícia' })).id)).id)).at(-1).pedido.memoria.some((x: { id: string }) => x.id === l[0].id); expect(await usou()).toBe(false); await m('situar', { id: l[0].id, para: 'valendo' }); expect(await usou()).toBe(true);
  });
});
describe('biblioteca', () => {
  const base64 = Buffer.from('conteúdo inventado').toString('base64');
  it('guarda, devolve igual e apaga o conteúdo junto', async () => {
    const { item } = await m('guardar', { dados: d({ conteudo: '' }), nome: 'referência.txt', base64 }); expect(item.arquivo).toEqual({ nome: 'referência.txt', tipo: 'text/plain', tamanho: 19 }); expect((await m('baixar', { id: item.id })).arquivo).toEqual({ nome: 'referência.txt', tipo: 'text/plain', base64 }); expect(b.arquivo('memoria.json')).not.toContain(base64);
    expect((await m('apagar', { id: item.id })).status).toBe(400); await m('situar', { id: item.id, para: 'arquivada' }); expect((await m('apagar', { id: item.id })).status).toBe(200); expect(b.arquivo(`arquivo-${item.id}.json`)).toBe('{}'); expect((await m('baixar', { id: item.id })).status).toBe(400);
  });
  it('recusa tipo, nome, tamanho e conteúdo que não valem', async () => { for (const x of [{ nome: 'a.exe', base64 }, { nome: '../a.txt', base64 }, { nome: 'semponto', base64 }, { nome: 'a.txt', base64: 'não é' }, { nome: 'a.txt', base64: '' }, { nome: 'a.txt', base64: 'A'.repeat(3_400_000) }]) expect((await m('guardar', { dados: d({ conteudo: '' }), ...x })).status).toBe(400); expect([...b.dep.m.keys()]).toEqual(['acesso.json']); });
});
