/** Contrato entre o escritório e quem executa os agentes. A tela só conhece estes tipos. */
export type SalaId = 'diretoria' | 'desenvolvimento' | 'marketing' | 'prospeccao' | 'barber';

export type Estado =
  | 'desconectado'   // nenhum agente ligado a esta pessoa
  | 'livre'          // ligado, sem tarefa
  | 'na-fila'        // recebeu tarefa e ainda não começou
  | 'trabalhando'
  | 'aguardando'     // depende de uma decisão sua
  | 'bloqueado';     // parou por erro ou falta de acesso

export interface Agente { id: string; sala: SalaId; funcao: string; descricao: string }
export interface Sala { id: SalaId; nome: string; curto: string; descricao: string; palavras: string[] }

export interface EventoEstado { tipo: 'estado'; em: number; agente: string; estado: Estado; atividade?: string }
export interface EventoMensagem { tipo: 'mensagem'; em: number; de: string; para: string; texto: string }
export type Evento = EventoEstado | EventoMensagem;

export interface Situacao { estado: Estado; atividade?: string; desde: number }

/** De onde vêm os eventos: demonstração hoje, servidor da VYRA depois. */
export interface Fonte { iniciar(emitir: (e: Evento) => void): () => void }

export interface Pedido { id: string; texto: string; sala: SalaId; em: number }
