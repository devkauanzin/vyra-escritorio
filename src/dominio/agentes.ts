/** Equipe oficial. A lista é fixa: agentes novos entram por código, com revisão. */
export type AgenteId = 'manager' | 'strategist' | 'creative' | 'copywriter' | 'frontend' | 'backend' | 'seo' | 'qa' | 'ops' | 'research' | 'vyra-prospect' | 'vyra-studio-prospect';
export type SetorId = 'direcao' | 'estrategia' | 'criacao' | 'engenharia' | 'operacoes' | 'comercial' | 'comercial-studio';
export type StatusAgente = 'IDLE' | 'WORKING' | 'WAITING_APPROVAL' | 'COMPLETED' | 'ERROR';
export type Disponibilidade = 'disponivel' | 'ocupado' | 'indisponivel';

export interface Agente { id: AgenteId; nome: string; setor: SetorId; especialidade: string; descricao: string; ficha?: Ficha }
/** Detalhes do perfil, quando o agente tem missão e público definidos. */
export interface Ficha { missao: string; regiao?: string; publico: string[]; responsabilidades: string[] }
export interface Setor { id: SetorId; nome: string; descricao: string }
/** O que o executor informou por último. Só o sistema muda isto, nunca a tela. */
export interface SituacaoAgente { status: StatusAgente; desde: number; tarefa: string | null; erro?: string }

export const SETORES: Setor[] = [
  { id: 'direcao', nome: 'Direção', descricao: 'Recebe as solicitações e coordena a equipe.' },
  { id: 'estrategia', nome: 'Estratégia', descricao: 'Planejamento e inteligência de mercado.' },
  { id: 'criacao', nome: 'Criação', descricao: 'Identidade visual, textos e posicionamento.' },
  { id: 'engenharia', nome: 'Engenharia', descricao: 'Desenvolvimento de sites e sistemas.' },
  { id: 'operacoes', nome: 'Operações', descricao: 'Qualidade, infraestrutura e publicação.' },
  { id: 'comercial', nome: 'Comercial VYRA', descricao: 'Novos clientes para a agência.' },
  { id: 'comercial-studio', nome: 'Comercial VYRA Studio', descricao: 'Novos assinantes para o software de barbearias.' },
];

export const AGENTES: Agente[] = [
  { id: 'manager', nome: 'MANAGER', setor: 'direcao', especialidade: 'Coordenação central', descricao: 'Recebe as solicitações, divide em tarefas, escolhe os responsáveis e reúne as entregas.' },
  { id: 'strategist', nome: 'STRATEGIST', setor: 'estrategia', especialidade: 'Planejamento estratégico', descricao: 'Define objetivos, público, prioridades e o caminho de cada projeto.' },
  { id: 'research', nome: 'RESEARCH', setor: 'estrategia', especialidade: 'Pesquisa e inteligência de mercado', descricao: 'Levanta mercado, concorrentes e referências, sempre com a fonte.' },
  { id: 'creative', nome: 'CREATIVE', setor: 'criacao', especialidade: 'Direção de arte e identidade visual', descricao: 'Define a direção visual e cuida da consistência da marca.' },
  { id: 'copywriter', nome: 'COPYWRITER', setor: 'criacao', especialidade: 'Redação e conteúdo', descricao: 'Escreve textos de páginas, posts, anúncios e propostas.' },
  { id: 'seo', nome: 'SEO', setor: 'criacao', especialidade: 'Otimização e posicionamento', descricao: 'Trabalha palavras-chave, estrutura das páginas e presença nas buscas.' },
  { id: 'frontend', nome: 'FRONTEND', setor: 'engenharia', especialidade: 'Desenvolvimento frontend', descricao: 'Constrói as telas e a experiência em cada aparelho.' },
  { id: 'backend', nome: 'BACKEND', setor: 'engenharia', especialidade: 'Desenvolvimento backend', descricao: 'Constrói dados, regras e integrações no servidor.' },
  { id: 'qa', nome: 'QA', setor: 'operacoes', especialidade: 'Testes e controle de qualidade', descricao: 'Confere cada entrega antes de ela seguir.' },
  { id: 'ops', nome: 'OPS', setor: 'operacoes', especialidade: 'Infraestrutura e publicação', descricao: 'Cuida de hospedagem, publicação e monitoramento.' },
  { id: 'vyra-prospect', nome: 'VYRA PROSPECT', setor: 'comercial', especialidade: 'Prospecção para a agência', descricao: 'Procura clientes para a agência VYRA.', ficha: {
    missao: 'Prospectar clientes para a agência VYRA.', regiao: 'Todo o Brasil, uma cidade por vez, passando por todos os estados.',
    publico: ['Empresas sem site', 'Empresas com sites desatualizados', 'Negócios que precisam de landing pages', 'Empresas que precisam de identidade visual', 'Negócios que precisam melhorar sua presença digital'],
    responsabilidades: ['Pesquisar potenciais clientes', 'Identificar oportunidades comerciais', 'Analisar presença digital dos negócios', 'Qualificar leads', 'Registrar informações dos potenciais clientes', 'Identificar necessidades comerciais', 'Preparar abordagens personalizadas', 'Organizar oportunidades de venda', 'Preparar relatórios de prospecção'] } },
  { id: 'vyra-studio-prospect', nome: 'VYRA STUDIO PROSPECT', setor: 'comercial-studio', especialidade: 'Prospecção de barbearias', descricao: 'Procura barbearias para assinar o VYRA Studio.', ficha: {
    missao: 'Prospectar barbearias para conquistar assinantes do software VYRA Studio.', regiao: 'Minas Gerais. Primeiro Belo Horizonte, depois as cidades próximas e o resto do estado.',
    publico: ['Barbearias independentes', 'Barbearias com múltiplos profissionais', 'Barbearias sem sistema de agendamento', 'Barbearias que utilizam processos manuais', 'Barbearias que precisam organizar financeiro e agendamentos'],
    responsabilidades: ['Pesquisar barbearias', 'Identificar potenciais assinantes', 'Analisar presença digital', 'Identificar oportunidades comerciais', 'Qualificar leads', 'Registrar contatos e informações', 'Preparar abordagens personalizadas', 'Acompanhar oportunidades', 'Produzir relatórios comerciais'] } },
];

export const STATUS_AGENTE: Record<StatusAgente, string> = { IDLE: 'Parado', WORKING: 'Trabalhando', WAITING_APPROVAL: 'Aguarda aprovação', COMPLETED: 'Concluiu', ERROR: 'Erro' };
export const DISPONIBILIDADE: Record<Disponibilidade, string> = { disponivel: 'Disponível', ocupado: 'Ocupado', indisponivel: 'Indisponível' };

export const ehAgente = (x: unknown): x is AgenteId => AGENTES.some((a) => a.id === x);
export const agente = (id: AgenteId) => AGENTES.find((a) => a.id === id)!;
export const setor = (id: SetorId) => SETORES.find((s) => s.id === id)!;
export const agentesDo = (id: SetorId) => AGENTES.filter((a) => a.setor === id);

/** Sem modelo de IA conectado, ninguém está disponível, qualquer que seja o status. */
export function disponibilidade(s: SituacaoAgente, conectado: boolean): Disponibilidade {
  if (!conectado || s.status === 'ERROR') return 'indisponivel';
  return s.status === 'WORKING' || s.status === 'WAITING_APPROVAL' ? 'ocupado' : 'disponivel';
}
