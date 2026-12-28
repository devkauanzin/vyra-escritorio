import type { AgenteId } from './agentes';
import { ehComercial } from './comercial';
import type { Comando } from './operacao';

/** Quem pede uma mudança. O servidor, quando existir, preenche isto a partir do login. */
export type Ator = { tipo: 'humano'; id: string } | { tipo: 'agente'; id: AgenteId } | { tipo: 'sistema'; id: string };
export const VOCE: Ator = { tipo: 'humano', id: 'dono' };
export const SISTEMA: Ator = { tipo: 'sistema', id: 'executor' };

type Tipo = Comando['tipo'];
const HUMANO: Tipo[] = ['criarTarefa', 'editarTarefa', 'moverTarefa', 'registrarEntrega', 'criarProjeto', 'editarProjeto', 'pedirAprovacao', 'decidirAprovacao',
  'enviarMensagem', 'criarLead', 'editarLead', 'conferirLead', 'apagarLead', 'avaliarLead', 'criarOportunidade', 'moverOportunidade', 'prepararAbordagem', 'registrarEnvio', 'registrarResposta', 'entregarMissao', 'consolidar'];
const AGENTE: Tipo[] = ['moverTarefa', 'registrarEntrega', 'pedirAprovacao'];
const COMERCIAL: Tipo[] = [...AGENTE, 'enviarMensagem', 'criarLead', 'editarLead', 'avaliarLead', 'criarOportunidade', 'moverOportunidade', 'prepararAbordagem', 'entregarMissao'];
const MANAGER: Tipo[] = [...AGENTE, 'criarTarefa', 'distribuirPlano', 'enviarMensagem', 'consolidar'];
const EXECUTOR: Tipo[] = ['iniciarRotina', 'concluirRotina', 'falharRotina', 'moverTarefa', 'statusAgente', 'usarAprovacao'];

/** Só uma pessoa decide aprovações. Agentes e sistema nunca aprovam a si mesmos. */
export const pode = (a: Ator, t: Tipo) => (a.tipo === 'humano' ? HUMANO : a.tipo === 'sistema' ? EXECUTOR : a.id === 'manager' ? MANAGER : ehComercial(a.id) ? COMERCIAL : AGENTE).includes(t);
