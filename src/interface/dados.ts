import { useSyncExternalStore } from 'react';
import { Armazem } from '../armazenamento/armazem';
import type { AgenteId } from '../dominio/agentes';
import { situacaoReal } from '../dominio/rotina';
import type { Gestual } from '../cena/pessoas';
import { AGENTES } from '../dominio/agentes';
import type { Operacao } from '../dominio/operacao';
import { CONEXOES } from '../servicos/ia';

const disco = (() => { try { return localStorage; } catch { return null; } })();
export const armazem = new Armazem(disco);
addEventListener('storage', armazem.sincronizar);
export const useOperacao = () => useSyncExternalStore(armazem.assinar, armazem.ler);
export const conectado = (id: AgenteId) => CONEXOES.has(id);
/** O corpo de cada pessoa segue o estado real, nunca um exemplo. */
export const gestual = (o: Operacao, id: AgenteId): Gestual => (conectado(id) ? o.agentes[id].status : pesquisando(o, id) ? 'WORKING' : 'desconectado');
export const pesquisando = (o: Operacao, id: AgenteId) => o.execucoes.some((e) => e.agente === id && situacaoReal(e, Date.now()) === 'rodando');
export const gestos = (o: Operacao) => Object.fromEntries(AGENTES.map((a) => [a.id, gestual(o, a.id)]));
