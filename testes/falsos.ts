import { FalhaRede, type Rede } from '../servidor/pesquisa/rede';

/** Tudo aqui é inventado e só existe nos testes. Nunca chega ao banco real. */
export const OITO = Date.UTC(2026, 0, 5, 11), DIA = 86400_000;
const RECENTE = '2025-06-01T00:00:00Z';
const no = (id: number, tags: Record<string, string>, timestamp = RECENTE) => ({ type: 'node', id, timestamp, user: 'pessoa-que-editou', tags });
export const area = (id = 3600368782) => ({ type: 'area', id, tags: { name: 'Cidade' } });
const rodape = 'x'.repeat(700);
export const PAGINAS: Record<string, string> = {
  'https://clinicaantiga.com.br/': `<html><head><title>Clínica Antiga</title></head><body>Clínica Antiga Belmonte ${rodape} © 2014 <a href="https://wa.me/5511987654321">fale</a><a href="https://instagram.com/clinicabelmonte">x</a></body></html>`,
  'https://moderno.com.br/': `<html><head><title>Contábil Aurora</title><meta name="viewport" content="width=device-width"></head><body>Contábil Aurora ${rodape} © 2026 <a href="tel:+551133334444">ligue</a></body></html>`,
  'https://outraempresa.com.br/': '<html><body>Página de outra pessoa</body></html>',
  'https://barbeariacomagenda.com.br/': `<html><head><meta name="viewport" content="x"></head><body>Barbearia Navalha <a href="https://booksy.com/pt-br/1">Agende</a></body></html>`,
  'https://barbeariazap.com.br/': `<html><head><meta name="viewport" content="x"></head><body>Barbearia Tesoura Fina <a href="https://wa.me/5531988887777">Marque pelo WhatsApp</a></body></html>`,
};
export const EMPRESAS = [
  no(1, { name: 'Clínica Belmonte', amenity: 'clinic', website: 'clinicaantiga.com.br', phone: '+55 11 3333-1111', 'addr:street': 'Rua de Teste', 'addr:housenumber': '10' }), no(2, { name: 'Contábil Aurora', office: 'accountant', website: 'https://moderno.com.br', phone: '1133334444' }),
  no(3, { name: 'Dentista Sumido', amenity: 'dentist', website: 'https://sumiu.com.br', phone: '(11) 3333-2222' }), no(4, { name: 'Pet Sem Site', shop: 'pet', phone: '11 98765-0000' }), no(5, { name: 'Imobiliária Trocada', office: 'estate_agent', website: 'https://outraempresa.com.br', phone: '11 3333-5555' }),
  no(6, { name: 'Posto da Prefeitura', amenity: 'clinic', 'operator:type': 'public', phone: '11 3333-6666' }), no(7, { name: 'Barbearia Intrusa', shop: 'hairdresser', phone: '11 3333-7777' }), no(8, { name: 'Advocacia Lenta', office: 'lawyer', website: 'https://lento.com.br', phone: '11 3333-8888' }),
];
export const BARBEARIAS = [
  no(21, { name: 'Barbearia Navalha', shop: 'hairdresser', website: 'https://barbeariacomagenda.com.br', phone: '31 3333-1111' }), no(22, { name: 'Barbearia Tesoura Fina', shop: 'hairdresser', website: 'https://barbeariazap.com.br', phone: '31 3333-2222' }), no(23, { name: 'Barbearia do Bairro', shop: 'barber', 'contact:whatsapp': '+55 31 97777-6666' }),
  no(24, { name: 'Salão da Praça', shop: 'hairdresser', phone: '31 3333-4444' }), no(25, { name: 'Barbearia Muda', shop: 'barber' }), ...[26, 27, 28].map((i) => no(i, { name: 'Rede de Barbearias', shop: 'barber', phone: `31 3333-55${i}` })), no(29, { name: 'Barbearia Velha', shop: 'barber', phone: '31 98888-1234' }, '2015-01-01T00:00:00Z'),
];
const empresa = (n: number, x: object = {}) => ({ cnpj: `${n}`.padStart(8, '0') + '000199', nome_fantasia: `BARBEARIA NUMERO ${n}`, razao_social: `EMPRESA ${n} LTDA`, situacao_cadastral: 2, codigo_natureza_juridica: 2062, ddd_telefone_1: `31977700${n}`, ddd_telefone_2: '', descricao_tipo_de_logradouro: 'RUA', logradouro: 'DE TESTE', numero: `${n}`, bairro: 'CENTRO', data_inicio_atividade: '2025-03-01', qsa: [{ nome_socio: 'SOCIO SECRETO' }], email: 'pessoal@teste.com', ...x });
export const CADASTRO = [
  empresa(51), empresa(52, { nome_fantasia: '', razao_social: 'CORTE BOM BARBER SHOP LTDA', ddd_telefone_1: '3133330052', data_inicio_atividade: '2010-01-01' }), empresa(53, { situacao_cadastral: 8 }), empresa(54, { codigo_natureza_juridica: 2135 }), empresa(55, { nome_fantasia: 'SALAO DELA' }),
  empresa(56, { ddd_telefone_1: '3132221111' }), empresa(57, { ddd_telefone_1: '3132221111' }), empresa(58, { ddd_telefone_1: '3199999999' }), empresa(59, { ddd_telefone_1: '' }), empresa(60, { cnpj: '00000060000280' }),
];
export const redeFalsa = (x: Partial<Rede> = {}): Rede & { consultas: string[] } => {
  const consultas: string[] = [];
  return { consultas, async empresas(u) { consultas.push(u); return u.includes('3106200') ? CADASTRO : []; }, async mapa(c) { consultas.push(c); return { elements: [area(), ...(c.includes('hairdresser|barber') ? BARBEARIAS : EMPRESAS)] }; },
    async pagina(url) { if (url.includes('sumiu')) throw new FalhaRede('dns', 'o endereço não existe'); if (url.includes('lento')) throw new FalhaRede('tempo', 'demorou demais'); const c = PAGINAS[url]; return { url, status: c ? 200 : 404, corpo: c ?? '' }; }, ...x };
};

/** Entra com a chave de teste e devolve o cookie, como um navegador faria. */
export const CHAVE_TESTE = 'chave-inventada-so-para-os-testes-0123456789';
export async function entrar(chave: (r: Request) => Promise<Response>, de = '10.9.9.9', nome = 'Teste') {
  const r = await chave(new Request('https://vyra.teste/api/chave', { method: 'POST', headers: { origin: 'https://vyra.teste', 'x-forwarded-for': de }, body: JSON.stringify({ acao: 'entrar', chave: CHAVE_TESTE, nome }) })); return (r.headers.get('set-cookie') ?? '').split(';')[0];
}
