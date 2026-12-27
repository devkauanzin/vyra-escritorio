import type { ComercialId, Nivel, Prova } from '../../src/dominio/comercial';
import type { Achado } from '../../src/dominio/rotina';
import type { Negocio } from './mapa';
import type { Leitura, Sinal } from './pagina';

/** O que aconteceu ao visitar o site: lido, fora do ar com prova, ou sem conclusão. */
export type Visita = { tipo: 'lida'; url: string; leitura: Leitura } | { tipo: 'fora'; url: string; motivo: string } | { tipo: 'sem-conclusao'; url: string; motivo: string } | { tipo: 'rede-social'; url: string } | { tipo: 'nenhuma' };
export type Decisao = { achado: Achado } | { recusa: string };

const host = (u: string) => new URL(u).hostname.replace(/^www\./, ''), VELHO = 4 * 365 * 86400_000;
const FRASES: Record<Exclude<Sinal, 'fora'>, (l: Leitura) => [fato: string, conversa: string]> = {
  construcao: () => ['O site mostra um aviso de página em construção.', 'ele ainda mostra um aviso de página em construção'],
  certificado: () => ['O site está sem um certificado de segurança válido.', 'ele está sem um certificado de segurança válido'],
  celular: () => ['O site não tem o ajuste para telas de celular.', 'ele não se ajusta à tela do celular'],
  inseguro: () => ['O site abre sem conexão segura (http).', 'ele abre sem o cadeado de conexão segura'],
  antigo: (l) => [`O rodapé do site mostra o ano ${l.ano}.`, `o rodapé ainda mostra o ano ${l.ano}`],
  contato: () => ['A página inicial não tem formulário, telefone clicável nem WhatsApp.', 'a página inicial não tem um botão para falar com vocês'],
};
const FORTES: Sinal[] = ['construcao', 'certificado', 'celular', 'inseguro', 'antigo'];
const dataBR = (em: number) => new Date(em).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });

/** Junta o mapa e o site, com a prova de cada campo. */
function base(n: Negocio, v: Visita): Omit<Achado, 'necessidade' | 'justificativa' | 'mensagem' | 'qualificado'> & { provas: Prova[] } {
  const l = v.tipo === 'lida' && v.leitura.confirma ? v.leitura : null, url = v.tipo === 'lida' ? v.url : '', provas: Prova[] = [{ campo: 'nome', valor: n.nome, url: n.url }];
  const pega = (campo: 'telefone' | 'whatsapp' | 'instagram' | 'email') => { const valor = n[campo] || l?.[campo] || ''; if (valor) provas.push({ campo, valor, url: n[campo] ? n.url : url }); return valor; };
  const x = { telefone: pega('telefone'), whatsapp: pega('whatsapp'), instagram: pega('instagram'), email: pega('email') }; if (n.endereco) provas.push({ campo: 'endereco', valor: n.endereco, url: n.url }); if (n.site) provas.push({ campo: 'site', valor: n.site, url: n.url });
  return { nome: n.nome, segmento: n.segmento, cidade: n.cidade, estado: n.estado, site: v.tipo === 'rede-social' ? '' : n.site, endereco: n.endereco, ...x, fonte: n.url, origem: n.cadastro ? 'cadastro' : 'mapa', provas };
}
const idade = (n: Negocio, agora: number) => (n.atualizado ? `Registro no mapa atualizado em ${dataBR(n.atualizado)}.` : 'O mapa não informa quando o registro foi atualizado.') + (agora - n.atualizado > VELHO ? ' É antigo: confirme se o negócio ainda funciona.' : '');
const contato = (a: { telefone: string; whatsapp?: string; instagram: string; email?: string }) => !!(a.telefone || a.whatsapp || a.instagram || a.email);

/** VYRA PROSPECT: só chama de problema o que foi visto no site. "Sem site no mapa" não prova que a empresa não tem site. */
export function decidirAgencia(n: Negocio, v: Visita, agora: number): Decisao {
  const b = base(n, v), velho = agora - n.atualizado > VELHO, oi = 'Olá, tudo bem? Aqui é da VYRA, agência de criação digital.'; if (!contato(b)) return { recusa: `${n.nome}: nenhum contato público encontrado` };
  let nivel: Nivel, fatos: string[], mensagem: string, url = n.url;
  if (v.tipo === 'fora') { nivel = velho ? 'baixa' : 'alta'; url = v.url; fatos = [`O site informado, ${host(v.url)}, não abriu em ${dataBR(agora)}: ${v.motivo}.`, 'Confirme se a empresa ainda funciona.']; mensagem = `${oi} Tentei abrir o site de vocês, ${host(v.url)}, e não consegui: ${v.motivo}. Nós criamos sites e landing pages. Posso mostrar como resolver isso?`; }
  else if (v.tipo === 'lida') {
    const l = v.leitura; if (!l.confirma) return { recusa: `${n.nome}: o site informado não parece ser do negócio` };
    const s = (['construcao', 'certificado', 'celular', 'inseguro', 'antigo', 'contato'] as const).filter((x) => l.sinais.includes(x)), fortes = s.filter((x) => FORTES.includes(x)).length; if (!s.length) return { recusa: `${n.nome}: o site não mostrou problema visível` };
    nivel = fortes >= 2 ? 'alta' : fortes ? 'media' : 'baixa'; url = v.url; fatos = s.map((x) => FRASES[x](l)[0]); mensagem = `${oi} Visitei o site de vocês, ${host(v.url)}, e vi que ${FRASES[s[0]](l)[1]}. Nós reformulamos sites e criamos landing pages. Posso mandar uma ideia de como o de vocês ficaria?`;
  } else if (v.tipo === 'rede-social') { nivel = 'media'; fatos = [`O endereço que a empresa informa como site é uma rede social (${host(v.url)}).`, 'Confirme se ela tem um site próprio.']; mensagem = `${oi} Procurei o site de vocês, ${n.nome}, e só encontrei a rede social. Vocês já têm um site próprio? Nós criamos sites e landing pages, e posso mostrar um exemplo para o seu segmento.`; }
  else if (v.tipo === 'nenhuma') { nivel = 'baixa'; fatos = ['O registro público da empresa não informa um site. Isso não prova que ela não tem: confirme antes de abordar.']; mensagem = `${oi} Encontrei ${n.nome} no mapa e não achei o site de vocês. Já têm um? Nós criamos sites, landing pages e identidade visual, e posso mostrar um exemplo para o seu segmento.`; }
  else return { recusa: `${n.nome}: não deu para ler o site (${v.motivo})` };
  const qualificado = nivel !== 'baixa'; b.provas.push({ campo: 'oportunidade', valor: fatos[0], url });
  return { achado: { ...b, nivel, qualificado, necessidade: fatos.join(' '), justificativa: `${n.segmento} em ${n.cidade}, com contato público. ${fatos[0]}`, mensagem, observacoes: idade(n, agora) } };
}
/** Barbearia do cadastro da Receita: sabemos que existe e está ativa. Como ela marca horário, só perguntando. */
function doCadastro(n: Negocio, v: Visita, agora: number): Decisao {
  const b = base(n, v), celular = /^\(\d\d\) 9/.test(n.telefone), nivel: Nivel = celular ? 'media' : 'baixa', abriu = Date.parse(n.cadastro!.abriu), nova = agora - abriu < 730 * 86400_000, desde = n.cadastro!.abriu.split('-').reverse().join('/');
  const fato = nova ? `Barbearia aberta há menos de dois anos (${desde}).` : 'Barbearia limitada e ativa, com telefone comercial no cadastro da Receita.'; b.provas.push({ campo: 'oportunidade', valor: fato, url: n.url });
  return { achado: { ...b, nivel, qualificado: celular, necessidade: `${fato} O cadastro não diz como ela marca horário hoje: pergunte na conversa.`, justificativa: `Barbearia limitada em ${n.cidade}, ativa na Receita Federal${desde ? ` desde ${desde}` : ''}.`, mensagem: abordagem(n), observacoes: `O telefone é o do cadastro da empresa e pode ser do contador. Confirme se fala com ${n.nome} antes de apresentar o produto.` } };
}
const abordagem = (n: Negocio) => `Olá, tudo bem? É da ${n.nome}, em ${n.cidade}? Trabalho com o VYRA Studio, um software de agendamento e gestão para barbearias. Hoje vocês marcam os horários pelo WhatsApp ou já usam um sistema? Se fizer sentido, mostro como funciona.`;
/** VYRA STUDIO PROSPECT: barbearia independente, com contato, sem sistema de agenda à vista. */
export function decidirStudio(n: Negocio, v: Visita, agora: number): Decisao {
  if (n.cadastro) return doCadastro(n, v, agora);
  const b = base(n, v), l = v.tipo === 'lida' && v.leitura.confirma ? v.leitura : null; if (l?.agenda) return { recusa: `${n.nome}: já usa ${l.agenda}` }; if (!contato(b)) return { recusa: `${n.nome}: nenhum contato público encontrado` };
  const zap = !!b.whatsapp, celular = zap || /^\(\d\d\) 9/.test(b.telefone), velho = agora - n.atualizado > VELHO, nivel: Nivel = v.tipo !== 'nenhuma' && v.tipo !== 'rede-social' && !l ? 'baixa' : l && zap && !velho ? 'alta' : (celular || b.instagram) && !velho ? 'media' : 'baixa';
  const fatos = [v.tipo !== 'nenhuma' && v.tipo !== 'rede-social' && !l ? 'Não deu para conferir o site informado, então pode haver um sistema de agendamento.' : l && l.whatsapp ? 'O site leva o cliente para o WhatsApp e não mostra um sistema de agendamento.' : l ? 'O site não mostra um sistema de agendamento.' : zap ? 'O contato público é o WhatsApp, e não encontramos um sistema de agendamento na fonte.' : 'Não encontramos um sistema de agendamento na fonte.', 'Confirme na conversa como eles marcam horário hoje.']; b.provas.push({ campo: 'oportunidade', valor: fatos[0], url: l && v.tipo === 'lida' ? v.url : n.url });
  return { achado: { ...b, nivel, qualificado: nivel !== 'baixa', necessidade: fatos.join(' '), justificativa: `Barbearia em ${n.cidade}, sem marca de rede na fonte e com contato público. ${fatos[0]}`, mensagem: `Olá, tudo bem? Encontrei a ${n.nome} pesquisando barbearias em ${n.cidade}. Trabalho com o VYRA Studio, um software de agendamento e gestão para barbearias. Hoje vocês marcam os horários pelo WhatsApp ou já usam um sistema? Se fizer sentido, mostro como funciona.`, observacoes: idade(n, agora) } };
}
export const decidir = (id: ComercialId, n: Negocio, v: Visita, agora: number) => (id === 'vyra-prospect' ? decidirAgencia : decidirStudio)(n, v, agora);
