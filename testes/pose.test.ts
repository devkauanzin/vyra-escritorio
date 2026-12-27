import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Pessoa } from '../src/cena/pessoas';

const pasta = new URL('../public/modelos/', import.meta.url);
const h = JSON.parse(readFileSync(new URL('escritorio.json', pasta), 'utf8'));
const bin = readFileSync(new URL('escritorio.bin', pasta));
const b = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength) as ArrayBuffer;

describe('pose das pessoas', () => {
  it.each(h.pessoas.map((p: any) => [p.id, p]))('%s', (_id, p: any) => {
    const x = new Pessoa(p, b, new THREE.MeshBasicMaterial(), 0); x.malha.updateMatrixWorld(true); x.malha.skeleton.update();
    const v = new THREE.Vector3(); let alto = -9, baixo = 9;
    for (let i = 0; i < p.n; i += 3) { x.malha.getVertexPosition(i, v); v.applyMatrix4(x.malha.matrixWorld); alto = Math.max(alto, v.y); baixo = Math.min(baixo, v.y); }
    // o topo do corpo precisa bater com a cabeça calculada no Blender e os pés com o chão
    expect(Math.abs(alto - p.cabeca[1])).toBeLessThan(0.12); expect(Math.abs(baixo)).toBeLessThan(0.12);
    if (p.pose === 'sentado') expect(alto).toBeLessThan(1.5); else expect(alto).toBeGreaterThan(1.55);
  });
});
