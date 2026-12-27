import { BlobNotFoundError, BlobPreconditionFailedError, del, get, list, put } from '@vercel/blob';
import { Conflito, type Deposito } from './cofre';

/** Arquivo que passa de certo tamanho chega compactado, com a marca "fraca" (W/). A gravação só aceita a forte: sem isto, toda mudança seria recusada. */
export const marcaForte = (m: string) => m.replace(/^W\//, '');
/** Vercel Blob privado. Produção e testes ficam em pastas separadas: dado de teste nunca chega aos leads reais. */
/** Listas que podem ser refeitas: gravar por cima não perde nada. */
interface ComTroca extends Deposito { trocar(nome: string, texto: string): Promise<void> }
export function depositoBlob(pasta: string): ComTroca {
  return {
    async ler(nome) {
      try { const r = await get(`${pasta}/${nome}`, { access: 'private', useCache: false }); return r?.statusCode === 200 ? { texto: await new Response(r.stream).text(), marca: marcaForte(r.blob.etag) } : null; }
      catch (e) { if (e instanceof BlobNotFoundError) return null; throw e; }
    },
    async trocar(nome, texto) { await put(`${pasta}/${nome}`, texto, { access: 'private', contentType: 'application/json', cacheControlMaxAge: 60, allowOverwrite: true }); },
    async gravar(nome, texto, marca) {
      try { return (await put(`${pasta}/${nome}`, texto, { access: 'private', contentType: 'application/json', cacheControlMaxAge: 60, ...(marca ? { allowOverwrite: true, ifMatch: marca } : { allowOverwrite: false }) })).etag; }
      catch (e) { if (e instanceof BlobPreconditionFailedError || (!marca && e instanceof Error && /already exists/i.test(e.message))) throw new Conflito(); throw e; }
    },
  };
}
export function depositoMemoria(m = new Map<string, { texto: string; marca: string }>()): Deposito & { m: typeof m } {
  let n = 0;
  return { m, ler: async (k) => m.get(k) ?? null, gravar: async (k, texto, marca) => { if ((m.get(k)?.marca ?? null) !== marca) throw new Conflito(); m.set(k, { texto, marca: `m${++n}` }); return `m${n}`; } };
}
/** Só nas versões de teste: apaga o que sobrou das anteriores, porque a pesquisa usa contatos de negócios reais. */
export async function limparTestes(atual: string) {
  if (!atual.startsWith('teste-')) return; const { blobs } = await list({ prefix: 'teste', limit: 200 }), velhos = blobs.map((b) => b.pathname).filter((p) => /^teste(-[a-z0-9]+)?\//.test(p) && !p.startsWith(`${atual}/`)); if (velhos.length) await del(velhos);
}
