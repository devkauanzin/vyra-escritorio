import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Central } from '../src/dominio/central';
import { fonteDemonstracao } from '../src/dominio/demonstracao';
import { encaminhar } from '../src/dominio/encaminhar';
import { AGENTES, SALAS } from '../src/dominio/equipe';
import modelo from '../public/modelos/escritorio.json';

const memoria = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => memoria.get(k) ?? null, setItem: (k: string, v: string) => void memoria.set(k, v) });
beforeEach(() => memoria.clear());

describe('encaminhamento do gerente-geral', () => {
  it.each([['Criar um site novo', 'desenvolvimento'], ['Preciso de um vídeo e um carrossel', 'marketing'], ['Enviar proposta para clientes', 'prospeccao'], ['Falar com barbearias sobre o SaaS', 'barber']])('%s', (t, s) => expect(encaminhar(t)).toBe(s));
  it('não adivinha quando não sabe ou quando empata', () => { expect(encaminhar('Bom dia')).toBeNull(); expect(encaminhar('site e vídeo')).toBeNull(); });
});
describe('central', () => {
  it('começa desconectada e só muda com eventos', () => {
    const c = new Central(fonteDemonstracao()); expect(Object.values(c.ler().situacoes).every((s) => s.estado === 'desconectado')).toBe(true);
    c.receber({ tipo: 'estado', em: 1, agente: 'dev-sites', estado: 'trabalhando', atividade: 'x' }); expect(c.ler().situacoes['dev-sites'].estado).toBe('trabalhando');
    c.receber({ tipo: 'estado', em: 1, agente: 'intruso', estado: 'livre' }); expect(c.ler().situacoes).not.toHaveProperty('intruso');
  });
  it('guarda, recupera e apaga pedidos', () => {
    const c = new Central(fonteDemonstracao()); expect(c.pedir('oi')).toBeNull(); const r = c.pedir('Criar um site')!; expect(r.salvo).toBe(true);
    const d = new Central(fonteDemonstracao()); expect(d.ler().pedidos).toHaveLength(1); d.apagarPedido(r.pedido.id); expect(new Central(fonteDemonstracao()).ler().pedidos).toHaveLength(0);
  });
  it('sobrevive a dados corrompidos', () => { memoria.set('vyra:pedidos:v1', '{ruim'); expect(new Central(fonteDemonstracao()).ler().pedidos).toEqual([]); });
  it('para a demonstração por completo ao desligar', () => {
    vi.useFakeTimers(); const c = new Central(fonteDemonstracao(1000)); c.ligar(); vi.advanceTimersByTime(3500); c.usarDemonstracao(false); vi.advanceTimersByTime(20000);
    expect(Object.values(c.ler().situacoes).every((s) => s.estado === 'desconectado')).toBe(true); vi.useRealTimers();
  });
});
it('toda pessoa do 3D tem agente e toda sala tem caminho', () => {
  expect(modelo.pessoas.map((p) => p.id).sort()).toEqual(AGENTES.map((a) => a.id).sort());
  for (const p of modelo.pessoas) expect(AGENTES.find((a) => a.id === p.id)!.sala).toBe(p.sala);
  expect(Object.keys(modelo.rotas).sort()).toEqual(SALAS.map((s) => s.id).filter((s) => s !== 'diretoria').sort());
});
