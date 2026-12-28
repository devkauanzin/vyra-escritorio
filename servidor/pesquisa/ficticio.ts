import type { ComercialId } from '../../src/dominio/comercial';
import type { Pesquisador } from '../../src/servicos/rotina-diaria';

/** Usado só nos endereços de teste. Nenhuma página é aberta e nenhum negócio existe. Sem telefone, porque um número inventado poderia ser de alguém. */
const NEGOCIOS: Record<ComercialId, { segmento: string; nomes: string[]; cidade: string; estado: string; necessidade: string }> = {
  'vyra-prospect': { segmento: 'Clínica', nomes: ['Clínica Aurora', 'Contábil Horizonte', 'Pet Girassol'], cidade: 'São Paulo', estado: 'SP', necessidade: 'Precisa de um site novo.' },
  'vyra-studio-prospect': { segmento: 'Barbearia', nomes: ['Barbearia Navalha', 'Barbearia Central', 'Barbearia Bigode'], cidade: 'Belo Horizonte', estado: 'MG', necessidade: 'Precisa de agendamento.' },
};
export const criarPesquisadorFicticio = (): Pesquisador => ({
  async pesquisar(id, m) {
    const x = NEGOCIOS[id], rodada = m.execucoes.length, l = x.nomes.map((n, i) => { const slug = `${id}-${rodada}-${i + 1}`, nome = `${n} ${rodada} (fictícia)`; return { nome, email: `contato@${slug}.example`, url: `https://${slug}.example/` }; });
    return {
      paginas: l.map((n) => ({ url: n.url, texto: `${n.nome} ${n.email}` })),
      achados: l.map((n, i) => ({ nome: n.nome, segmento: x.segmento, cidade: x.cidade, estado: x.estado, site: n.url, instagram: '', telefone: '', email: n.email, necessidade: x.necessidade, justificativa: 'Negócio inventado para o teste.', mensagem: `Olá! Texto de teste para ${n.nome}. Não envie.`, fonte: n.url, qualificado: i < 2, observacoes: 'Dado fictício. Este negócio não existe.' })),
    };
  },
});
