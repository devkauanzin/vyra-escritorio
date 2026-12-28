import { readFileSync, readdirSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { DURACAO } from '../servidor/porteiro';
import { bancada } from './apoio';
import { CHAVE_TESTE, entrar } from './falsos';

const PORTAS = [['estado', { acao: 'ler' }], ['estado', { acao: 'enviar', pedidos: [] }], ['estado', { acao: 'trazer', operacao: {} }], ['pesquisar', { agente: 'vyra-prospect' }], ['manager', { acao: 'listar' }], ['manager', { acao: 'criar', chave: 'abcdefgh1', texto: 'x' }], ['manager', { acao: 'executar', pedido: 'p202601abcdefghij' }], ['memoria', { acao: 'listar' }], ['memoria', { acao: 'baixar', id: 'vyratextos' }], ['chave', { acao: 'listar' }], ['chave', { acao: 'remover-outros' }]] as const;
let b: ReturnType<typeof bancada>; beforeEach(() => { b = bancada(); });

describe('portas fechadas', () => {
  it('sem sessão, nenhuma porta mostra ou grava dado', async () => { for (const [p, c] of PORTAS) { const r = await b.chama(p, c); expect(r, p).toEqual({ status: 401, acesso: 'pedir', erro: expect.any(String) }); } expect(b.dep.m.size).toBe(0); });
  it('toda função publicada passa por uma dessas portas', () => {
    const nomes = readdirSync('api').map((f) => /export \{ (\w+) as/.exec(readFileSync(`api/${f}`, 'utf8'))![1]).sort(); expect(nomes).toEqual([...new Set(PORTAS.map(([p]) => p)), 'rotinaStudio', 'rotinaVyra'].sort());
  });
  it('sessão inventada, de outro formato ou de outra origem não entra', async () => {
    const c = await b.entra(); for (const x of ['', `__Host-vyra=${'a'.repeat(64)}`, '__Host-vyra=1', c.toUpperCase(), `outro=${c.split('=')[1]}`]) expect((await b.chama('estado', { acao: 'ler' }, { cookie: x })).status, x).toBe(401);
    expect((await b.chama('estado', { acao: 'ler' })).status).toBe(200); expect((await b.chama('estado', { acao: 'ler' }, { origin: 'https://outro.site' })).status).toBe(403);
  });
  it('sem a chave configurada, ou com uma curta, fica tudo fechado', async () => { for (const chave of [undefined, '', 'curta']) { b.troca({ chave }); expect(await b.chama('estado', { acao: 'ler' })).toMatchObject({ status: 503, acesso: 'configurar' }); expect((await b.chama('chave', { acao: 'entrar', chave: chave ?? 'undefined' })).status).toBe(503); } expect(b.dep.m.size).toBe(0); });
  it('a rotina das 7h não depende da sessão, e a sessão não abre a rotina', async () => {
    const c = await b.entra(), r = (h: Record<string, string>) => b.api.rotina('vyra-prospect')(new Request('https://vyra.teste/api/r', { headers: h })); expect((await r({ cookie: c })).status).toBe(401); b.troca({ chave: undefined }); expect(await (await r({ authorization: 'Bearer segredo-so-de-teste' })).json()).toEqual({ agente: 'vyra-prospect', resultado: 'concluida' });
  });
});
describe('entrada', () => {
  it('troca a chave por um cookie que a página não lê, e não guarda nem devolve os valores', async () => {
    const r = await b.cru('chave', { acao: 'entrar', chave: CHAVE_TESTE, nome: 'iPhone' }), c = r.headers.get('set-cookie')!; expect(c).toMatch(/^__Host-vyra=[a-f0-9]{64}; Path=\/; Max-Age=\d+; HttpOnly; Secure; SameSite=Strict$/); const valor = c.slice(12, 76), t = await r.text(); expect(t).not.toContain(valor); expect(t).not.toContain(CHAVE_TESTE); expect(b.arquivo('acesso.json')).not.toContain(valor); expect(b.arquivo('acesso.json')).not.toContain(CHAVE_TESTE);
  });
  it('chave errada não entra, trava depois de 10 e não gasta gravação', async () => {
    for (let i = 0; i < 10; i++) expect((await b.chama('chave', { acao: 'entrar', chave: `errada${i}` })).status).toBe(400); expect((await b.chama('chave', { acao: 'entrar', chave: CHAVE_TESTE })).status).toBe(429); expect(b.dep.m.size).toBe(0);
    expect(await entrar(b.api.chave, '10.2.2.2')).toContain('__Host-vyra='); b.t.agora += 16 * 60_000; expect((await b.chama('chave', { acao: 'entrar', chave: CHAVE_TESTE })).status).toBe(200);
  });
  it('abrir o link de novo no mesmo aparelho não cria outro', async () => { await b.entra('A'); await b.cru('chave', { acao: 'entrar', chave: CHAVE_TESTE, nome: 'A' }); expect(JSON.parse(b.arquivo('acesso.json')).sessoes).toHaveLength(1); });
  it('a sessão vence', async () => { await b.entra(); b.t.agora += DURACAO - 1000; expect((await b.chama('estado', { acao: 'ler' })).status).toBe(200); b.t.agora += 1000; expect((await b.chama('estado', { acao: 'ler' })).status).toBe(401); });
});
describe('revogação', () => {
  it('tira um aparelho na hora, e os outros continuam', async () => {
    const y = await b.entra('iPad'), z = await entrar(b.api.chave, '10.1.1.1', 'Mac');
    b.usa(y); const l = await b.chama('chave', { acao: 'listar' }); expect(l.aparelhos.map((s: { nome: string }) => s.nome)).toEqual(['iPad', 'Mac']); expect(JSON.stringify(l)).not.toMatch(/resumo|"chave"/);
    await b.chama('chave', { acao: 'remover', id: l.aparelhos[1].id }); for (const [p, c] of PORTAS) expect((await b.chama(p, c, { cookie: z })).status).toBe(401); expect((await b.chama('estado', { acao: 'ler' })).status).toBe(200);
  });
  it('tira todos os outros, e sair apaga o próprio cookie', async () => { const y = await entrar(b.api.chave, '1', 'Y'), x = await b.entra('X'); await b.chama('chave', { acao: 'remover-outros' }); expect((await b.chama('estado', { acao: 'ler' }, { cookie: y })).status).toBe(401); const { atual } = await b.chama('chave', { acao: 'listar' }), r = await b.cru('chave', { acao: 'remover', id: atual }); expect(r.headers.get('set-cookie')).toContain('Max-Age=0'); expect((await b.chama('estado', { acao: 'ler' }, { cookie: x })).status).toBe(401); });
  it('trocar a chave no servidor derruba todos', async () => { await b.entra(); b.troca({ chave: 'outra-chave-inventada-com-tamanho-suficiente' }); expect((await b.chama('estado', { acao: 'ler' })).status).toBe(401); });
  it('funciona mesmo sem gravações no mês', async () => { const x = await b.entra(), a = JSON.parse(b.arquivo('acesso.json')); a.uso.gravacoes = 999; b.dep.m.set('acesso.json', { texto: JSON.stringify(a), marca: 'k' }); await b.chama('chave', { acao: 'remover', id: a.sessoes[0].id }); expect((await b.chama('estado', { acao: 'ler' }, { cookie: x })).status).toBe(401); });
  it('registro de aparelhos ilegível fecha, não abre', async () => { await b.entra(); b.dep.m.set('acesso.json', { texto: '{ruim', marca: 'k' }); expect((await b.chama('estado', { acao: 'ler' })).status).toBe(500); });
});
