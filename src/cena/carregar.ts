import * as THREE from 'three';

export interface DadosMalha { nome: string; n: number; pos: number; lo: number[]; esc: number[]; nor: number; uv: number; lm?: number; idx: number; ni: number; i32: number }
export interface DadosOsso { nome: string; pai: number; local: number[]; inv: number[] }
export interface DadosPessoa { id: string; sala: string; pose: string; mundo: number[]; cabeca: number[]; n: number; pos: number; lo: number[]; esc: number[]; cor: number; ji: number; jw: number; idx: number; ni: number; i32: number; ossos: DadosOsso[] }
export interface Quadro { nome: string; p: number[][]; uv: number[][] }
export interface Modelo {
  escala: number; malhas: DadosMalha[]; pessoas: DadosPessoa[]; telas: Quadro[]; janelas: Quadro[];
  folhas: { n: number; pos: number; lo: number[]; esc: number[]; cor: number; idx: number; ni: number; i32: number };
  texturas: Record<string, { cor: string; rug: number; met: number; tex: string | null }>;
  rotas: Record<string, number[][]>; zonas: Record<string, number[]>;
}

const v = `?v=${__VERSAO__}`;
export const caminho = (n: string) => `./modelos/${n}${v}`;

export async function baixar(progresso: (p: number) => void, sinal: AbortSignal): Promise<{ m: Modelo; b: ArrayBuffer }> {
  // a versão publicada tem o modelo comprimido (metade do tamanho); aparelhos antigos usam o original
  const zip = import.meta.env.PROD && 'DecompressionStream' in window && 'body' in Response.prototype;
  const pega = async (n: string) => { const r = await fetch(caminho(n), { signal: sinal }); if (!r.ok) throw new Error(`${n}: ${r.status}`); return r; };
  const [j, r] = await Promise.all([pega('escritorio.json').then((x) => x.json() as Promise<Modelo & { bytes: number }>), pega(zip ? 'escritorio.gzip' : 'escritorio.bin')]);
  if (!r.body) return { m: j, b: await r.arrayBuffer() };
  const fluxo = zip ? r.body.pipeThrough(new DecompressionStream('gzip')) : r.body;
  const total = j.bytes, saida = new Uint8Array(total), leitor = fluxo.getReader(); let n = 0;
  for (;;) {
    const { done, value } = await leitor.read(); if (done) break;
    if (n + value.length > total) throw new Error('modelo com tamanho inesperado');
    saida.set(value, n); n += value.length; progresso(n / total);
  }
  if (n !== total) throw new Error('modelo incompleto');
  return { m: j, b: saida.buffer };
}

type Posicionado = { n: number; pos: number; lo: number[]; esc: number[]; idx: number; ni: number; i32: number };

/** Posições vêm em 16 bits; são abertas para float para simplificar limites e pesos. */
export function geometria(b: ArrayBuffer, d: Posicionado): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), q = new Uint16Array(b, d.pos, d.n * 4), p = new Float32Array(d.n * 3);
  for (let i = 0; i < d.n; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] = d.lo[k] + (q[i * 4 + k] / 65535) * d.esc[k];
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setIndex(new THREE.BufferAttribute(d.i32 ? new Uint32Array(b, d.idx, d.ni) : new Uint16Array(b, d.idx, d.ni), 1));
  return g;
}
export const cor16 = (b: ArrayBuffer, o: number, n: number) => new THREE.BufferAttribute(new Uint16Array(b, o, n * 4), 4, true);

export function geometriaMalha(b: ArrayBuffer, d: DadosMalha) {
  const g = geometria(b, d);
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b, d.nor, d.n * 4), 4, true));
  g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(new Uint16Array(b, d.uv, d.n * 2), (x) => THREE.DataUtils.fromHalfFloat(x)), 2));
  if (d.lm !== undefined) g.setAttribute('uv1', new THREE.BufferAttribute(new Uint16Array(b, d.lm, d.n * 2), 2, true));
  return g;
}
export function geometriaQuadro(q: Quadro) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(q.p.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(q.uv.flat(), 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}
