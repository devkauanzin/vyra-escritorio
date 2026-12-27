import type { Pagina } from '../../src/servicos/rotina-diaria';
import { CODIGOS, nomeDaCidade, type Cidade } from './cidades';
import { telefone, type Negocio } from './mapa';
import type { Rede } from './rede';

/**
 * Cadastro público de empresas (CNPJ) da Receita Federal, pela busca aberta do projeto Minha Receita.
 * Só empresas limitadas: MEI e empresário individual são pessoas físicas, e a fonte já esconde os contatos deles.
 */
export const RECEITA = 'https://minhareceita.org/', LTDA = '2062', CABELEIREIROS = '9602501';
export interface Arquivos { ler(nome: string): Promise<string | null>; gravar(nome: string, texto: string): Promise<void> }
interface Empresa { cnpj?: string; nome_fantasia?: string; razao_social?: string; situacao_cadastral?: number; natureza_juridica?: string; codigo_natureza_juridica?: number; ddd_telefone_1?: string; ddd_telefone_2?: string; descricao_tipo_de_logradouro?: string; logradouro?: string; numero?: string; bairro?: string; data_inicio_atividade?: string; codigo_municipio_ibge?: number }
interface Lista { versao: 1; mes: string; itens: Negocio[] }

const titulo = (t: string) => t.toLowerCase().replace(/(^|[\s(&./-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/\s(De|Da|Do|Das|Dos|E)(?=\s)/g, (x) => x.toLowerCase()).replace(/\s+/g, ' ').trim();
/** O cadastro antigo guarda celular com 8 números. Todo celular do Brasil ganhou o 9 na frente. */
export const celularAtual = (t: string) => { const d = t.replace(/\D/g, ''); return /^[1-9][1-9][6-9]\d{7}$/.test(d) ? `${d.slice(0, 2)}9${d.slice(2)}` : d; };
const falso = (d: string) => /^(\d)\1+$/.test(d.slice(-8)) || d.length < 10;

/** Só o que interessa e é da empresa. Sócios, CPF, capital e e-mail do cadastro nem saem daqui. */
export function lerEmpresas(l: Empresa[], [cidade, estado]: Cidade): Negocio[] {
  const ativas = l.filter((e) => e.situacao_cadastral === 2 && e.codigo_natureza_juridica === Number(LTDA)), fones = new Map<string, number>(); for (const e of ativas) for (const f of new Set([e.ddd_telefone_1, e.ddd_telefone_2].filter(Boolean).map((x) => celularAtual(x!)))) fones.set(f, (fones.get(f) ?? 0) + 1);
  const b = ativas.filter((e) => /^\d{8}0001\d\d$/.test(e.cnpj ?? '') // filial é rede, não barbearia independente
     && /BARB(E[AI]|ER)/i.test(`${e.nome_fantasia} ${e.razao_social}`)), nomes = new Map<string, number>(), nomeDe = (e: Empresa) => titulo((/\p{L}{3}/u.test(e.nome_fantasia ?? '') ? e.nome_fantasia! : (e.razao_social ?? '').replace(/^[\d.\s-]+/, '').replace(/\s*\b(LTDA|LIMITADA|ME|EPP|EIRELI|UNIPESSOAL)\b\.?/gi, ''))).slice(0, 140);
  for (const e of b) nomes.set(nomeDe(e), (nomes.get(nomeDe(e)) ?? 0) + 1);
  return b.flatMap((e): Negocio[] => {
    const nome = nomeDe(e); if (nome.length < 4 || nomes.get(nome)! > 2) return [];
    // telefone que aparece em mais de uma empresa costuma ser do contador
    const cru = [e.ddd_telefone_1, e.ddd_telefone_2].find((x) => x && !falso(x) && fones.get(celularAtual(x)) === 1 && telefone(celularAtual(x))), fone = cru ? telefone(celularAtual(cru)) : ''; if (!cru) return [];
    const rua = [`${e.descricao_tipo_de_logradouro ?? ''} ${e.logradouro ?? ''}`.trim(), e.numero, e.bairro].filter((x): x is string => !!x && x !== '0').map(titulo), endereco = rua.join(', ').slice(0, 300), abriu = /^\d{4}-\d\d-\d\d$/.test(e.data_inicio_atividade ?? '') ? e.data_inicio_atividade! : '';
    return [{ nome, segmento: 'Barbearia', cidade, estado, url: `${RECEITA}${e.cnpj}`, site: '', instagram: '', whatsapp: '', email: '', telefone: fone, endereco, atualizado: 0, cadastro: { abriu },
      texto: `nome: ${nome}\ncidade: ${cidade}, ${estado}\ntelefone no cadastro: ${cru}\ntelefone com o nono número: ${fone}\nendereço: ${endereco}\nsituação: ativa\ninício: ${abriu}` }];
  });
}
/** Uma consulta por cidade por mês, porque o cadastro muda uma vez por mês. O resto do tempo usa a lista guardada. */
export async function barbeariasDoCadastro(cidade: Cidade, rede: Rede, arq: Arquivos | null, usados: (n: Negocio) => boolean, em: number, sinal: AbortSignal): Promise<{ negocios: Negocio[]; pagina: Pagina }> {
  const ibge = CODIGOS[nomeDaCidade(cidade)]; if (!ibge) throw new Error('cidade sem código do IBGE'); const nome = `cadastro-${ibge}`, mes = new Date(em).toISOString().slice(0, 7), pagina = { url: `${RECEITA}?cnae_fiscal=${CABELEIREIROS}&natureza_juridica=${LTDA}&municipio=${ibge}`, texto: nomeDaCidade(cidade) };
  let lista: Lista | null = null; try { const x = JSON.parse((await arq?.ler(nome)) ?? 'null'); if (x?.versao === 1 && Array.isArray(x.itens)) lista = x; } catch { /* lista ilegível: busca de novo */ }
  const guardada = lista?.mes === mes, itens = guardada ? lista!.itens : lerEmpresas(await rede.empresas(pagina.url, sinal) as Empresa[], cidade), negocios = itens.filter((n) => !usados(n));
  // tira da lista quem já virou lead: assim um pedido de exclusão não deixa cópia para trás
  if (!guardada || negocios.length !== itens.length) await arq?.gravar(nome, JSON.stringify({ versao: 1, mes, itens: negocios } satisfies Lista));
  return { negocios, pagina };
}
