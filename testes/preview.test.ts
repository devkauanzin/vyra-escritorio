import { afterEach, describe, expect, it, vi } from 'vitest';
import { depositoMemoria } from '../servidor/deposito';
import { criarPesquisadorFicticio } from '../servidor/pesquisa/ficticio';
import { rodarAgente } from '../src/servicos/rotina-diaria';
import { CofreServidor } from '../servidor/cofre';

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });
describe('endereço de teste', () => {
  it('a pesquisa só traz negócios marcados como fictícios, sem telefone', async () => {
    const c = new CofreServidor(depositoMemoria());
    for (const id of ['vyra-prospect', 'vyra-studio-prospect'] as const) expect(await rodarAgente(c, id, criarPesquisadorFicticio(), { manual: true })).toBe('concluida');
    const l = (await c.ler()).leads; expect(l.length).toBeGreaterThanOrEqual(4); expect(new Set(l.map((x) => x.agente)).size).toBe(2);
    for (const x of l) { expect(x.nome).toContain('(fictícia)'); expect(x.fonte).toMatch(/\.example\//); expect(x.telefone || x.whatsapp || '').toBe(''); }
  });
  it('gasta no máximo uma fração da cota, e a produção mantém a sua', async () => {
    const soma = async () => { vi.resetModules(); const { LIMITE } = await import('../servidor/cofre'), { TETOS } = await import('../servidor/guarda'); return LIMITE.rotina + Object.values(TETOS).reduce((a, b) => a + b, 0); };
    vi.stubEnv('VERCEL_ENV', 'preview'); expect(await soma()).toBeLessThanOrEqual(320); vi.stubEnv('VERCEL_ENV', 'production'); expect(await soma()).toBe(1880);
  });
});
