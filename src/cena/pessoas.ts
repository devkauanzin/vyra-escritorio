import * as THREE from 'three';
import type { StatusAgente } from '../dominio/agentes';
import { cor16, geometria, type DadosPessoa } from './carregar';

/** Sem IA conectada, a pessoa só respira: não parece trabalhar. */
export type Gestual = StatusAgente | 'desconectado';
interface Gesto { digitar: number; olhar: number; recuo: number; aceno: number }
const GESTOS: Record<Gestual, Gesto> = {
  WORKING: { digitar: 1, olhar: 0.25, recuo: 0, aceno: 0 },
  WAITING_APPROVAL: { digitar: 0, olhar: 1, recuo: -5, aceno: 0.35 },
  IDLE: { digitar: 0, olhar: 0.8, recuo: -6, aceno: 0 },
  COMPLETED: { digitar: 0, olhar: 0.8, recuo: -5, aceno: 0.6 },
  ERROR: { digitar: 0, olhar: 0.4, recuo: 4, aceno: 0 },
  desconectado: { digitar: 0, olhar: 0, recuo: 0, aceno: 0 },
};
interface Junta { osso: THREE.Bone; base: THREE.Quaternion; pai: THREE.Quaternion; paiInv: THREE.Quaternion }

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), acumulada = new THREE.Quaternion();

/** Uma pessoa com esqueleto. O movimento é calculado a partir do estado do agente. */
export class Pessoa {
  readonly malha: THREE.SkinnedMesh;
  readonly cabeca: THREE.Vector3;
  readonly base = new THREE.Vector3();
  private j: Record<string, Junta> = {};
  private atual: Gesto = { ...GESTOS.desconectado };
  estado: Gestual = 'desconectado';

  constructor(readonly dados: DadosPessoa, b: ArrayBuffer, material: THREE.Material, private fase: number) {
    const g = geometria(b, dados);
    g.setAttribute('color', cor16(b, dados.cor, dados.n));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(b, dados.ji, dados.n * 4), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(b, dados.jw, dados.n * 4), 4, true));
    const ossos = dados.ossos.map((o) => { const x = new THREE.Bone(); x.name = o.nome; new THREE.Matrix4().fromArray(o.local).decompose(x.position, x.quaternion, x.scale); return x; });
    this.malha = new THREE.SkinnedMesh(g, material); this.malha.name = dados.id;
    dados.ossos.forEach((o, i) => (o.pai < 0 ? this.malha : ossos[o.pai]).add(ossos[i]));
    this.malha.updateMatrixWorld(true);
    // rotação de cada pai no espaço da pessoa, para girar em eixos "humanos"
    dados.ossos.forEach((o, i) => { const pai = new THREE.Quaternion(); if (o.pai >= 0) ossos[o.pai].getWorldQuaternion(pai); this.j[o.nome] = { osso: ossos[i], base: ossos[i].quaternion.clone(), pai, paiInv: pai.clone().invert() }; });
    new THREE.Matrix4().fromArray(dados.mundo).decompose(this.malha.position, this.malha.quaternion, this.malha.scale); this.malha.updateMatrixWorld(true);
    // a matriz de ligação é obrigatória: sem ela o Three.js recalcula as inversas e a pessoa volta à pose de repouso
    this.malha.bind(new THREE.Skeleton(ossos, dados.ossos.map((o) => new THREE.Matrix4().fromArray(o.inv))), new THREE.Matrix4());
    this.malha.frustumCulled = false;
    this.cabeca = new THREE.Vector3().fromArray(dados.cabeca); this.base.copy(this.malha.position);
  }
  private gira(nome: string, x: number, y = 0, z = 0) {
    const j = this.j[nome]; if (!j) return;
    acumulada.identity();
    if (y) acumulada.multiply(qa.setFromAxisAngle(Y, y)); if (x) acumulada.multiply(qa.setFromAxisAngle(X, x)); if (z) acumulada.multiply(qa.setFromAxisAngle(Z, z));
    j.osso.quaternion.copy(qb.copy(j.paiInv).multiply(acumulada).multiply(j.pai).multiply(j.base));
  }
  animar(t: number, dt: number) {
    const a = this.atual, d = GESTOS[this.estado], k = 1 - Math.exp(-dt * 2.2), g = Math.PI / 180, s = Math.sin, f = this.fase;
    for (const c of ['digitar', 'olhar', 'recuo', 'aceno'] as const) a[c] += (d[c] - a[c]) * k;
    const tempo = t + f * 7, senta = this.dados.pose === 'sentado', ritmo = a.digitar * (0.55 + 0.45 * Math.max(0, s(tempo * 0.7 + f)));
    this.gira('spine_02', (s(tempo * 1.5) * 0.7 + (senta ? a.recuo * 0.6 : 0)) * g, s(tempo * 0.31) * 1.2 * a.olhar * g);
    this.gira('neck_01', (s(tempo * 0.53) * 1.5 - (senta ? a.recuo * 0.4 : 0)) * g, s(tempo * 0.37 + f) * 7 * a.olhar * g);
    this.gira('head', (s(tempo * 0.41) * 2 + a.aceno * s(tempo * 3.4) * 4) * g, (s(tempo * 0.37 + f) * 11 * a.olhar + s(tempo * 0.9) * 2.5 * a.digitar) * g, s(tempo * 0.29) * 2 * a.olhar * g);
    if (senta) for (const [l, p] of [['l', 0], ['r', 1.7]] as const) {
      this.gira('lowerarm_' + l, s(tempo * 5.1 + p) * 0.6 * ritmo * g, s(tempo * 1.3 + p) * 1.6 * ritmo * g);
      this.gira('hand_' + l, s(tempo * 9 + p) * 2.4 * ritmo * g);
      ['index_01_', 'middle_01_', 'ring_01_'].forEach((n, i) => this.gira(n + l, Math.max(0, s(tempo * 12.5 + p * 2 + i * 2.1)) * 15 * ritmo * g));
    } else { this.gira('hand_r', s(tempo * 1.9) * 5 * a.digitar * g, s(tempo * 1.1) * 6 * a.digitar * g); this.gira('index_01_r', Math.max(0, s(tempo * 3.8)) * 14 * a.digitar * g); }
  }
}
