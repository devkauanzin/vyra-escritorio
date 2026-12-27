import * as THREE from 'three';

/** Conteúdo abstrato das telas: sugere a tarefa sem inventar dados, clientes ou números. */
type Desenho = (c: CanvasRenderingContext2D, w: number, h: number, t: number) => void;
const bloco = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cor: string, r = 4) => { c.fillStyle = cor; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const sorte = (s: number) => { let a = s * 7919 + 13; return () => ((a = (a * 16807) % 2147483647) / 2147483647); };

const codigo: Desenho = (c, w, h, t) => {
  bloco(c, 0, 0, w, h, '#101214', 0); bloco(c, 0, 0, w * 0.2, h, '#17191c', 0); const r = sorte(3), n = 13, visiveis = 4 + (Math.floor(t) % 10);
  for (let i = 0; i < 8; i++) bloco(c, 10, 16 + i * 18, w * (0.07 + r() * 0.07), 5, '#4b5057', 2);
  for (let i = 0; i < n; i++) { let x = w * 0.25 + (i % 4) * 14; const y = 16 + i * (h - 26) / n; for (let k = 0; k < 2 + r() * 3; k++) { const l = 18 + r() * 62; if (i < visiveis && x + l < w - 10) bloco(c, x, y, l, 6, ['#e8eaec', '#8f969d', '#b9d3c0', '#8fb0cf'][Math.floor(r() * 4)], 3); x += l + 8; } }
};
const pagina: Desenho = (c, w, h) => {
  bloco(c, 0, 0, w, h, '#f4f4f2', 0); bloco(c, 0, 0, w, h * 0.55, '#141414', 0); bloco(c, 18, 14, 34, 7, '#fff'); for (let i = 0; i < 3; i++) bloco(c, w - 40 - i * 36, 15, 24, 4, '#8d8d8d', 2);
  bloco(c, 18, h * 0.21, w * 0.42, 13, '#fff'); bloco(c, 18, h * 0.31, w * 0.3, 13, '#fff'); bloco(c, 18, h * 0.42, 54, 14, '#fff', 7); bloco(c, w * 0.6, h * 0.17, w * 0.33, h * 0.32, '#5c5c5a', 6);
  for (let i = 0; i < 3; i++) { bloco(c, 18 + i * (w - 26) / 3, h * 0.63, (w - 60) / 3, h * 0.2, '#d8d6d0', 6); bloco(c, 18 + i * (w - 26) / 3, h * 0.87, (w - 60) / 4, 5, '#9a9893', 2); }
};
const video: Desenho = (c, w, h, t) => {
  bloco(c, 0, 0, w, h, '#17181a', 0); bloco(c, w * 0.22, 10, w * 0.56, h * 0.56, '#000'); const k = (t * 0.12) % 1, x = w * 0.5, y = 10 + h * 0.28; c.save(); c.translate(x, y); c.rotate(k * Math.PI); bloco(c, -5, -30, 10, 24, '#fff', 5); bloco(c, -5, 6, 10, 24, '#fff', 5); bloco(c, -30, -5, 24, 10, '#fff', 5); bloco(c, 6, -5, 24, 10, '#fff', 5); c.restore();
  const r = sorte(9); for (let l = 0; l < 4; l++) { let a = 12 + r() * 20; while (a < w - 20) { const q = 24 + r() * 70; bloco(c, a, h * 0.67 + l * h * 0.075, Math.min(q, w - 12 - a), h * 0.055, ['#e4e4e2', '#7e8a7f', '#5f656b', '#a9a49a'][l], 3); a += q + 4; } } bloco(c, 12 + k * (w - 24), h * 0.63, 2, h * 0.34, '#fff', 0);
};
const quadro: Desenho = (c, w, h, t) => {
  bloco(c, 0, 0, w, h, '#f6f6f4', 0); bloco(c, 0, 0, w, 24, '#111', 0); bloco(c, 12, 9, 44, 6, '#fff', 3); const r = sorte(5), l = (w - 24) / 4;
  for (let i = 0; i < 4; i++) { bloco(c, 12 + i * l, 34, l * 0.5, 6, '#111', 3); for (let k = 0; k < [3, 4, 2, 3][i]; k++) { const y = 48 + k * 38; if (y + 32 > h) break; const at = Math.floor(t * 0.25) % 4 === i && k === 0; bloco(c, 12 + i * l, y, l - 8, 32, at ? '#111' : '#e2e0db', 5); bloco(c, 19 + i * l, y + 8, (l - 24) * (0.5 + r() * 0.5), 5, at ? '#fff' : '#77756f', 2); bloco(c, 19 + i * l, y + 18, (l - 24) * 0.4, 5, at ? '#8f8f8f' : '#b5b2aa', 2); } }
};
const lista: Desenho = (c, w, h, t) => {
  bloco(c, 0, 0, w, h, '#fafaf8', 0); bloco(c, 0, 0, w * 0.24, h, '#111', 0); for (let i = 0; i < 5; i++) bloco(c, 12, 18 + i * 20, w * 0.13, 5, i === 1 ? '#fff' : '#666', 2); const r = sorte(8), s = Math.floor(t * 0.4) % 6;
  for (let i = 0; i < 6; i++) { const y = 14 + i * (h - 20) / 6; if (i === s) bloco(c, w * 0.27, y - 5, w * 0.7, (h - 20) / 6 - 4, '#e6e4df', 5); c.fillStyle = '#b8b5ad'; c.beginPath(); c.arc(w * 0.32, y + 8, 8, 0, 7); c.fill(); bloco(c, w * 0.38, y + 2, w * (0.18 + r() * 0.2), 5, '#222', 2); bloco(c, w * 0.38, y + 12, w * (0.25 + r() * 0.25), 4, '#aaa7a0', 2); }
};
const agenda: Desenho = (c, w, h, t) => {
  bloco(c, 0, 0, w, h, '#fff', 0); bloco(c, 0, 0, w, 26, '#111', 0); bloco(c, 12, 10, 50, 6, '#fff', 3); const l = (w - 20) / 5, r = sorte(4), s = Math.floor(t * 0.3) % 5;
  for (let i = 0; i < 5; i++) { bloco(c, 12 + i * l, 36, l * 0.4, 5, '#333', 2); let y = 50; while (y < h - 24) { const a = 18 + r() * 34; if (r() > 0.3) bloco(c, 12 + i * l, y, l - 7, a, i === s && y < 90 ? '#111' : '#dcdad4', 5); y += a + 6; } }
};
const repouso: Desenho = (c, w, h) => bloco(c, 0, 0, w, h, '#0b0c0d', 0);

const marca = (simbolo: Path2D, fundo = '#000', cor = '#fff'): Desenho => (c, w, h) => {
  bloco(c, 0, 0, w, h, fundo, 0); const e = (h * 0.5) / 100; c.save(); c.translate(w / 2 - 50 * e, h / 2 - 50 * e); c.scale(e, e); c.fillStyle = cor; c.fill(simbolo); c.restore();
};
const escolher = (n: string, s: Path2D): Desenho => {
  if (n === 'gerente_tv' || n === 'recepcao') return marca(s);
  if (n === 'gerente') return quadro;
  const [d, i] = n.split('_'), impar = parseInt(i, 10) % 2 === 1;
  if (d === 'dev') return n.endsWith('b') ? pagina : codigo;
  if (d === 'devx') return n.endsWith('b') ? quadro : codigo;
  if (d === 'mkt') return n.endsWith('b') ? pagina : impar ? video : marca(s, '#fff', '#000');
  if (d === 'pro') return n.endsWith('b') ? quadro : lista;
  if (d.startsWith('bar')) return n.endsWith('b') ? lista : agenda;
  return repouso;
};

export class Telas {
  readonly grupo = new THREE.Group();
  private itens: { c: CanvasRenderingContext2D; tex: THREE.CanvasTexture; d: Desenho }[] = [];
  private vez = 0;
  constructor(quadros: { nome: string; g: THREE.BufferGeometry }[], simbolo: string, comFoco: (m: THREE.MeshBasicMaterial) => void) {
    const s = new Path2D(simbolo);
    for (const q of quadros) {
      const c = document.createElement('canvas'); c.width = 384; c.height = 216; const x = c.getContext('2d')!; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const m = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: 0xe6e6e6 }); comFoco(m); const d = escolher(q.nome, s); d(x, 384, 216, 0); this.itens.push({ c: x, tex, d }); this.grupo.add(new THREE.Mesh(q.g, m));
    }
  }
  /** Redesenha uma tela por vez, para não pesar no celular. */
  atualizar(t: number) { const i = this.itens[this.vez = (this.vez + 1) % this.itens.length]; i.d(i.c, 384, 216, t); i.tex.needsUpdate = true; }
}
