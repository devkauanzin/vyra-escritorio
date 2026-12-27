import type { Agente, Estado, Sala, SalaId } from './tipos';

export const SALAS: Sala[] = [
  { id: 'diretoria', nome: 'Diretoria', curto: 'Diretoria', descricao: 'O gerente-geral recebe seus pedidos e encaminha cada um ao departamento certo.', palavras: [] },
  { id: 'desenvolvimento', nome: 'Desenvolvimento', curto: 'Desenvolvimento', descricao: 'Sites, landing pages e sistemas.', palavras: ['site', 'sites', 'landing', 'pagina', 'sistema', 'app', 'aplicativo', 'codigo', 'bug', 'erro', 'dominio', 'formulario', 'integracao', 'layout', 'hospedagem'] },
  { id: 'marketing', nome: 'Marketing', curto: 'Marketing', descricao: 'Motions, vídeos, carrosséis e conteúdo.', palavras: ['motion', 'video', 'videos', 'carrossel', 'carrosseis', 'post', 'posts', 'conteudo', 'instagram', 'reels', 'legenda', 'arte', 'roteiro', 'campanha', 'animacao'] },
  { id: 'prospeccao', nome: 'Prospecção VYRA', curto: 'Prospecção', descricao: 'Venda de sites e serviços digitais.', palavras: ['cliente', 'clientes', 'proposta', 'orcamento', 'vender', 'venda', 'vendas', 'prospectar', 'prospeccao', 'lead', 'leads', 'empresa', 'empresas', 'contato'] },
  { id: 'barber', nome: 'Prospecção VYRA Studio Barber', curto: 'Studio Barber', descricao: 'Venda do SaaS para barbearias.', palavras: ['barber', 'barbearia', 'barbearias', 'barbeiro', 'barbeiros', 'saas', 'assinatura', 'agenda', 'agendamento', 'demonstracao'] },
];

export const AGENTES: Agente[] = [
  { id: 'gerente-geral', sala: 'diretoria', funcao: 'Gerente-geral', descricao: 'Recebe seus pedidos, distribui o trabalho e acompanha os quatro departamentos.' },
  { id: 'dev-sites', sala: 'desenvolvimento', funcao: 'Sites', descricao: 'Monta e ajusta os sites dos clientes.' },
  { id: 'dev-landing', sala: 'desenvolvimento', funcao: 'Landing pages', descricao: 'Cria páginas de venda e de captação.' },
  { id: 'dev-sistemas', sala: 'desenvolvimento', funcao: 'Sistemas', descricao: 'Constrói e mantém os sistemas da VYRA.' },
  { id: 'mkt-motion', sala: 'marketing', funcao: 'Motions', descricao: 'Anima marcas, textos e telas.' },
  { id: 'mkt-video', sala: 'marketing', funcao: 'Vídeos', descricao: 'Edita e finaliza os vídeos.' },
  { id: 'mkt-conteudo', sala: 'marketing', funcao: 'Carrosséis e conteúdo', descricao: 'Escreve e monta posts e carrosséis.' },
  { id: 'pro-contato', sala: 'prospeccao', funcao: 'Primeiro contato', descricao: 'Encontra empresas e prepara a primeira conversa.' },
  { id: 'pro-propostas', sala: 'prospeccao', funcao: 'Propostas', descricao: 'Prepara propostas de sites e serviços digitais.' },
  { id: 'bar-contato', sala: 'barber', funcao: 'Contato com barbearias', descricao: 'Encontra barbearias e prepara a primeira conversa.' },
  { id: 'bar-demonstracao', sala: 'barber', funcao: 'Demonstração do SaaS', descricao: 'Mostra o VYRA Studio Barber em funcionamento.' },
];

export const ESTADOS: Record<Estado, string> = {
  desconectado: 'Não conectado', livre: 'Livre', 'na-fila': 'Na fila', trabalhando: 'Trabalhando', aguardando: 'Aguarda você', bloqueado: 'Bloqueado',
};

export const salaPorId = (id: SalaId) => SALAS.find((s) => s.id === id)!;
export const agentePorId = (id: string) => AGENTES.find((a) => a.id === id)!;
export const agentesDa = (id: SalaId) => AGENTES.filter((a) => a.sala === id);
