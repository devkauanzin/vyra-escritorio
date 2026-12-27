import { BlobNotFoundError, BlobPreconditionFailedError, get, put } from '@vercel/blob';
import { Conflito, type Deposito } from './cofre';

/** Vercel Blob privado. Produção e testes ficam em pastas separadas: dado de teste nunca chega aos leads reais. */
export function depositoBlob(pasta: string): Deposito {
  return {
    async ler(nome) {
      try { const r = await get(`${pasta}/${nome}`, { access: 'private', useCache: false }); return r?.statusCode === 200 ? { texto: await new Response(r.stream).text(), marca: r.blob.etag } : null; }
      catch (e) { if (e instanceof BlobNotFoundError) return null; throw e; }
    },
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
