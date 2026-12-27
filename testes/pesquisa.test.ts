import { describe, expect, it } from 'vitest';
import type { Execucao } from '../src/dominio/rotina';
import type { Achado } from '../src/dominio/rotina';
import { conferirAchados, type Memoria } from '../src/servicos/rotina-diaria';
import { BRASIL, MINAS } from '../servidor/pesquisa/cidades';
import { consulta, ler, telefone, usuario } from '../servidor/pesquisa/mapa';
import { agendaEm } from '../servidor/pesquisa/pagina';
import { criarPesquisador, ordemDasCidades } from '../servidor/pesquisa/pesquisador';
import { celularAtual } from '../servidor/pesquisa/receita';
import { enderecoInterno, FalhaRede, naoExiste, permitido } from '../servidor/pesquisa/rede';
import { area, DIA, OITO, redeFalsa } from './falsos';

const VAZIA: Memoria = { leads: [], execucoes: [] }, S = new AbortController().signal, UMA = { agora: () => OITO, pausa: 0 };
const roda = (id: 'vyra-prospect' | 'vyra-studio-prospect', rede = redeFalsa(), m = VAZIA) => criarPesquisador(rede, UMA).pesquisar(id, m, S);
const por = (l: unknown, n: string) => (l as Achado[]).find((a) => a.nome.includes(n));

describe('regiões', () => {
  it('reconhece os sistemas de agenda', () => { expect(['https://www.app.frizzar.com.br/p/x', 'https://booksy.com/a', 'https://wa.me/55', 'https://barbeariax.com.br'].map(agendaEm)).toEqual(['Frizzar', 'Booksy', '', '']); });
  it('a agência passa por todos os estados; o studio só por Minas, começando por Belo Horizonte', () => {
    expect(new Set(BRASIL.map(([, uf]) => uf)).size).toBe(27); expect(new Set(BRASIL.map(String)).size).toBe(BRASIL.length); expect(new Set(MINAS.map(String)).size).toBe(MINAS.length); expect(MINAS.every(([, uf]) => uf === 'MG')).toBe(true); expect(MINAS.slice(0, 3).map(([c]) => c)).toEqual(['Belo Horizonte', 'Contagem', 'Betim']);
    expect(consulta('vyra-studio-prospect', MINAS[0])).toContain('"BR-MG"'); expect(consulta('vyra-prospect', ['Brasília', 'DF'])).toContain('"BR-DF"');
  });
  it('a agência não repete cidade antes de passar por todas; o studio fica na prioridade até esgotar', () => {
    const e = (locais: Execucao['locais'], inicio = OITO - DIA) => ({ situacao: 'concluida', inicio, locais }) as Execucao;
    expect(ordemDasCidades('vyra-prospect', [e([{ nome: 'São Paulo, SP', novos: 5, restam: 3 }])], OITO)[0][0]).toBe('Salvador'); expect(ordemDasCidades('vyra-prospect', [e([{ nome: 'São Paulo, SP', novos: 5, restam: 3 }])], OITO).at(-1)![0]).toBe('São Paulo');
    expect(ordemDasCidades('vyra-studio-prospect', [e([{ nome: 'Belo Horizonte, MG', novos: 9, restam: 4 }])], OITO)[0][0]).toBe('Belo Horizonte'); expect(ordemDasCidades('vyra-studio-prospect', [e([{ nome: 'Belo Horizonte, MG', novos: 9, restam: 0 }])], OITO)[0][0]).toBe('Contagem');
    expect(ordemDasCidades('vyra-studio-prospect', [e([{ nome: 'Belo Horizonte, MG', novos: 0, restam: 0, erro: 'x' }])], OITO)[0][0]).toBe('Belo Horizonte'); expect(ordemDasCidades('vyra-studio-prospect', [e([{ nome: 'Belo Horizonte, MG', novos: 9, restam: 0 }], OITO - 40 * DIA)], OITO)[0][0]).toBe('Belo Horizonte');
  });
});
describe('leitura', () => {
  it('telefone e Instagram só no formato certo', () => {
    expect(['+55 31 98888-7777', '03133334444', '3333-4444', '0800 123 4567', '(31) 58888-7777'].map(telefone)).toEqual(['(31) 98888-7777', '(31) 3333-4444', '', '', '']);
    expect(['https://www.instagram.com/negocio.teste/?hl=pt', '@Negocio', 'https://instagram.com/p/abc', 'um nome'].map(usuario)).toEqual(['@negocio.teste', '@negocio', '', '']);
  });
  it('resposta com erro do mapa não vira "nada encontrado"', () => {
    expect(() => ler({ elements: [area()], remark: 'runtime error: Query timed out' }, 'vyra-prospect', ['X', 'SP'])).toThrow('não terminou'); expect(() => ler({ elements: [] }, 'vyra-prospect', ['X', 'SP'])).toThrow('não encontrada'); expect(() => ler('x', 'vyra-prospect', ['X', 'SP'])).toThrow();
    expect(JSON.stringify(ler({ elements: [area(), { type: 'node', id: 1, user: 'fulano', tags: { name: 'A', shop: 'barber', phone: '31 3333-4444' } }] }, 'vyra-studio-prospect', ['X', 'MG']))).not.toContain('fulano');
  });
  it('não visita rede interna e respeita robots.txt', () => {
    expect(['127.0.0.1', '10.1.1.1', '169.254.169.254', '192.168.0.1', '100.64.0.1', '::1', '::ffff:10.0.0.1', 'fd00::1', 'fe80::1', '64:ff9b::a00:1'].every(enderecoInterno)).toBe(true); expect(['200.147.3.157', '2804:14c::1'].some(enderecoInterno)).toBe(false);
    expect([permitido('User-agent: *\nDisallow: /', '/'), permitido('User-agent: Bot\nDisallow: /\n\nUser-agent: *\nDisallow: /admin', '/'), permitido('User-agent: *\nDisallow: /\nAllow: /', '/'), permitido('User-agent: *\nDisallow:', '/')]).toEqual([false, true, true, true]);
  });
});
describe('pesquisa da agência', () => {
  it('só afirma o que viu, com a página de prova', async () => {
    const r = await roda('vyra-prospect'), c = por(r.achados, 'Belmonte')!;
    expect(c).toMatchObject({ nivel: 'alta', qualificado: true, telefone: '(11) 3333-1111', whatsapp: '(11) 98765-4321', instagram: '@clinicabelmonte', endereco: 'Rua de Teste, 10', fonte: 'https://www.openstreetmap.org/node/1' }); expect(c.necessidade).toContain('não tem o ajuste para telas de celular'); expect(c.necessidade).toContain('2014'); expect(c.provas!.find((p) => p.campo === 'whatsapp')!.url).toBe('https://clinicaantiga.com.br/');
    expect(por(r.achados, 'Sumido')).toMatchObject({ nivel: 'alta', qualificado: true }); expect(por(r.achados, 'Sumido')!.necessidade).toContain('não abriu');
    const s = por(r.achados, 'Sem Site')!; expect(s).toMatchObject({ nivel: 'baixa', qualificado: false, site: '' }); expect(s.necessidade).toContain('não prova que ela não tem'); expect(s.mensagem).toContain('Já têm um?');
    expect(['Aurora', 'Trocada', 'Prefeitura', 'Intrusa', 'Lenta'].map((n) => por(r.achados, n))).toEqual(Array(5).fill(undefined)); expect(r.recusados!.join()).toMatch(/Aurora: o site não mostrou problema.*/); expect(r.recusados!.join()).toContain('Trocada: o site informado não parece'); expect(r.recusados!.join()).toContain('Lenta: não deu para ler');
  });
  it('tudo que sai da pesquisa passa na conferência das fontes', async () => {
    for (const id of ['vyra-prospect', 'vyra-studio-prospect'] as const) { const r = await roda(id), c = conferirAchados(r.achados, r.paginas); expect(c.recusados).toEqual([]); expect(c.achados).toEqual(r.achados); }
    const r = await roda('vyra-prospect'), l = structuredClone(r.achados) as Achado[]; l[0].whatsapp = '(11) 90000-0000'; l[0].endereco = 'Rua Inventada'; expect(conferirAchados(l, r.paginas).achados[0]).toMatchObject({ whatsapp: '', endereco: '' });
  });
});
describe('pesquisa do studio', () => {
  it('só barbearia independente, com contato e sem sistema de agenda', async () => {
    const r = await roda('vyra-studio-prospect'), l = r.achados as Achado[]; expect(new Set(l.map((a) => a.nome))).toEqual(new Set(['Barbearia Tesoura Fina', 'Barbearia do Bairro', 'Barbearia Velha', 'Barbearia Numero 51', 'Corte Bom Barber Shop'])); expect(l.every((a) => a.estado === 'MG' && a.segmento === 'Barbearia')).toBe(true);
    expect(por(l, 'Tesoura')).toMatchObject({ nivel: 'alta', whatsapp: '(31) 98888-7777' }); expect(por(l, 'Velha')).toMatchObject({ nivel: 'baixa', qualificado: false }); expect(por(l, 'Velha')!.observacoes).toContain('É antigo'); expect(por(l, 'Bairro')!.mensagem).toContain('VYRA Studio'); expect(r.recusados!.join()).toContain('Navalha: já usa Booksy');
  });
  it('do cadastro da Receita, só empresa limitada, ativa e com telefone próprio, sem dados dos sócios', async () => {
    const r = await roda('vyra-studio-prospect'), l = r.achados as Achado[]; expect(por(l, 'Numero 51')).toMatchObject({ telefone: '(31) 99777-0051', nivel: 'media', qualificado: true, whatsapp: '', origem: 'cadastro', endereco: 'Rua de Teste, 51, Centro', fonte: 'https://minhareceita.org/00000051000199' }); expect(por(l, 'Corte Bom')).toMatchObject({ telefone: '(31) 3333-0052', nivel: 'baixa', qualificado: false });
    expect(por(l, 'Numero 51')!.necessidade).toContain('não diz como ela marca horário'); expect(JSON.stringify(r)).not.toMatch(/SECRETO|pessoal@teste/); expect([celularAtual('3191146538'), celularAtual('3133334444'), celularAtual('31991146538')]).toEqual(['31991146538', '3133334444', '31991146538']);
  });
  it('site que termina em erro 404 continua com prova da oportunidade', async () => {
    const f = redeFalsa(), r = await roda('vyra-prospect', { ...f, pagina: async (u) => ({ url: `${u}inicio`, status: 404, corpo: '' }) }), c = conferirAchados(r.achados, r.paginas).achados.find((a) => a.necessidade.includes('404'))!; expect(c.provas!.find((p) => p.campo === 'oportunidade')!.url).toMatch(/inicio$/);
  });
  it('só diz que o site não existe com e sem www, e com um segundo serviço de nomes', async () => {
    const f = redeFalsa(), com = (www: (u: string) => Promise<never>) => roda('vyra-prospect', { ...f, pagina: (u) => (u.includes('//www.') ? www(u) : Promise.reject(new FalhaRede('dns', 'o endereço não existe'))) }), diz = async (r: ReturnType<typeof roda>) => ((await r).achados as Achado[]).some((a) => a.necessidade.includes('não existe'));
    expect(await diz(com(async () => { throw new FalhaRede('dns', 'o endereço não existe'); }))).toBe(true); expect(await diz(com(async () => { throw new FalhaRede('erro', 'x'); }))).toBe(false);
    const nomes = (x: number | null) => naoExiste('a.com.br', S, (async () => { if (x === null) throw new Error(); return Response.json({ Status: x }); }) as typeof fetch); expect([await nomes(3), await nomes(0), await nomes(2), await nomes(null)]).toEqual([true, false, false, false]);
  });
  it('cidade que demora demais vira falha registrada e não perde as outras', async () => {
    const f = redeFalsa(); let n = 0; const r = await criarPesquisador({ ...f, mapa: (c, s) => (++n === 2 ? new Promise((_, nao) => s.addEventListener('abort', () => nao(s.reason))) : f.mapa(c, s)) }, { agora: () => OITO, pausa: 0, limite: 300 }).pesquisar('vyra-prospect', VAZIA, S);
    expect(r.achados.length).toBeGreaterThan(0); expect(r.locais!.some((l) => l.erro === 'a fonte demorou demais')).toBe(true);
  });
  it('guarda a lista do mês, não repete a consulta e tira quem já foi usado', async () => {
    const m = new Map<string, string>(), arquivos = { ler: async (n: string) => m.get(n) ?? null, gravar: async (n: string, t: string) => { m.set(n, t); } }, rede = redeFalsa(), p = (agora: number) => criarPesquisador(rede, { agora: () => agora, pausa: 0, arquivos }), pedidos = () => rede.consultas.filter((c) => c.includes('3106200')).length;
    const r = await p(OITO).pesquisar('vyra-studio-prospect', VAZIA, S); expect(m.get('cadastro-3106200')).toContain('Numero 51'); const antes = { leads: [], execucoes: [{ situacao: 'concluida', inicio: OITO, vistos: r.vistos, locais: r.locais!.map((l) => ({ ...l, restam: 1 })) } as unknown as Execucao] };
    await p(OITO + DIA).pesquisar('vyra-studio-prospect', antes, S); expect(pedidos()).toBe(1); expect(m.get('cadastro-3106200')).not.toContain('Numero 51'); await p(OITO + 31 * DIA).pesquisar('vyra-studio-prospect', antes, S); expect(pedidos()).toBe(2);
  });
  it('se o mapa ou o cadastro falhar, o outro segura e a falha fica registrada', async () => {
    const x = await roda('vyra-studio-prospect', redeFalsa({ mapa: async () => { throw new Error('o mapa está cheio agora'); } })); expect((x.achados as Achado[]).map((a) => a.nome).sort()).toEqual(['Barbearia Numero 51', 'Corte Bom Barber Shop']); expect(x.locais![0].erro).toBe('o mapa está cheio agora');
    const y = await roda('vyra-studio-prospect', redeFalsa({ empresas: async () => { throw new Error('fora'); } })); expect(por(y.achados, 'Tesoura')).toBeTruthy(); await expect(roda('vyra-studio-prospect', redeFalsa({ empresas: async () => { throw new Error('a'); }, mapa: async () => { throw new Error('b'); } }))).rejects.toThrow('fontes');
  });
  it('não volta a quem já foi analisado', async () => {
    const r = await roda('vyra-studio-prospect'), m = { leads: [], execucoes: [{ situacao: 'concluida', inicio: OITO, vistos: r.vistos, locais: r.locais } as unknown as Execucao] }; const x = await roda('vyra-studio-prospect', redeFalsa(), m); expect(x.achados).toEqual([]);
  });
});
describe('falhas', () => {
  it('sem o mapa, a pesquisa falha com o motivo', async () => { await expect(roda('vyra-prospect', redeFalsa({ mapa: async () => { throw new Error('o mapa não respondeu'); } }))).rejects.toThrow('não conseguiu consultar as fontes: o mapa não respondeu'); });
  it('uma cidade com erro fica registrada e as outras seguem', async () => { const boa = redeFalsa(); let n = 0; const r = await roda('vyra-prospect', redeFalsa({ mapa: (c, s) => { if (!n++) throw new Error('o mapa não respondeu'); return boa.mapa(c, s); } })); expect(r.locais![0]).toMatchObject({ nome: 'São Paulo, SP', erro: 'o mapa não respondeu' }); expect((r.achados as Achado[]).length).toBeGreaterThan(0); });
});
