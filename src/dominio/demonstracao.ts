import type { Evento, Fonte } from './tipos';

/** Atividades de exemplo. Descrevem tarefas, nunca resultados, clientes ou números. */
const ROTEIRO: Record<string, string[]> = {
  'gerente-geral': ['Organizando a fila de pedidos', 'Conferindo o andamento dos departamentos', 'Escrevendo o resumo do dia'],
  'dev-sites': ['Montando a página inicial de um site', 'Ajustando um site para celular', 'Revisando textos e imagens do site'],
  'dev-landing': ['Montando uma landing page', 'Ajustando o formulário da página', 'Revisando a página no celular'],
  'dev-sistemas': ['Criando a tela de cadastro', 'Testando o sistema antes de publicar', 'Organizando o banco de dados'],
  'mkt-motion': ['Animando a abertura de um vídeo', 'Criando a animação de uma marca', 'Sincronizando o motion com a trilha'],
  'mkt-video': ['Editando um vídeo curto', 'Escolhendo os melhores trechos', 'Colocando legendas em um vídeo'],
  'mkt-conteudo': ['Escrevendo a capa de um carrossel', 'Montando os quadros de um carrossel', 'Revisando a legenda de um post'],
  'pro-contato': ['Pesquisando empresas sem site', 'Preparando a primeira mensagem', 'Organizando a lista de contatos'],
  'pro-propostas': ['Escrevendo uma proposta de site', 'Revisando o escopo de um serviço', 'Preparando uma apresentação'],
  'bar-contato': ['Pesquisando barbearias da região', 'Preparando a primeira mensagem', 'Organizando a lista de barbearias'],
  'bar-demonstracao': ['Preparando a demonstração da agenda', 'Ensaiando a apresentação do sistema', 'Separando dúvidas comuns de barbeiros'],
};

export const fonteDemonstracao = (passo = 4200, sorteio: () => number = Math.random): Fonte => ({
  iniciar(emitir) {
    const ids = Object.keys(ROTEIRO), posicao: Record<string, number> = {};
    const escolhe = <T,>(l: T[]) => l[Math.floor(sorteio() * l.length)];
    const trabalha = (id: string) => {
      const l = ROTEIRO[id]; posicao[id] = ((posicao[id] ?? Math.floor(sorteio() * l.length)) + 1) % l.length;
      emitir({ tipo: 'estado', em: Date.now(), agente: id, estado: 'trabalhando', atividade: l[posicao[id]] });
    };
    ids.forEach((id, i) => (i % 4 === 3 ? emitir({ tipo: 'estado', em: Date.now(), agente: id, estado: 'livre' }) : trabalha(id)));
    const espera = new Set<ReturnType<typeof setTimeout>>();
    const relogio = setInterval(() => {
      const id = escolhe(ids.filter((x) => x !== 'gerente-geral')), agora = Date.now();
      if (sorteio() < 0.35) {
        const evento: Evento = sorteio() < 0.5 ? { tipo: 'estado', em: agora, agente: id, estado: 'livre' } : { tipo: 'estado', em: agora, agente: id, estado: 'aguardando', atividade: 'Precisa da sua aprovação para continuar' };
        emitir(evento); return;
      }
      emitir({ tipo: 'mensagem', em: agora, de: 'gerente-geral', para: id, texto: 'Nova tarefa' });
      emitir({ tipo: 'estado', em: agora, agente: id, estado: 'na-fila', atividade: 'Recebendo a tarefa do gerente-geral' });
      const t = setTimeout(() => { espera.delete(t); trabalha(id); }, 2200); espera.add(t);
    }, passo);
    return () => { clearInterval(relogio); espera.forEach(clearTimeout); };
  },
});
