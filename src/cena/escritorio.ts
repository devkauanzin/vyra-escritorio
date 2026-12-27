import * as THREE from 'three';
import { MapControls } from 'three/examples/jsm/controls/MapControls.js';
import { baixar, geometria, geometriaMalha, geometriaQuadro, cor16, type Modelo } from './carregar';
import { criarMateriais, foco } from './materiais';
import { arrumar } from './lugares';
import { Pessoa, type Gestual } from './pessoas';
import { Telas } from './telas';

export interface Margens { esq: number; dir: number; topo: number; base: number }
export interface Alvo { sala: string | null; pessoa: string | null }
interface Opcoes { aoTocar(a: Alvo): void; aoPassar(sala: string | null): void; simbolo: string }
interface Vista { alvo: THREE.Vector3; dist: number; az: number; pol: number }

const suave = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
/** Onde cada rótulo de setor flutua (x, z). */
/** x, z e, se preciso, altura: a etiqueta fica ao lado das pessoas, nunca em cima. */
const ANCORAS: Record<string, [number, number, number?]> = { engenharia: [-5.1, -0.1, 0.8], comercial: [-0.6, -3.5], 'comercial-studio': [0.7, -2.1, 0.3], criacao: [-1.6, 2.3], estrategia: [-7.6, 2.2], operacoes: [-3.6, 6.2], direcao: [5, -4.6] };
/** No celular as etiquetas são grandes para o desenho: estas saem de cima das mesas. */
const ESTREITO: typeof ANCORAS = { engenharia: [-6.2, -1.6, 1.2], comercial: [-3.8, -8.2], 'comercial-studio': [1.25, -5.9, 0.3] };
const GERAL = new THREE.Box3(new THREE.Vector3(-9.1, -0.3, -7.5), new THREE.Vector3(9.1, 2.9, 7.5));

export class Escritorio {
  readonly rotulos = new Map<string, HTMLElement>();
  private r: THREE.WebGLRenderer; private cena = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(24, 1, 1, 160); private ctl: MapControls;
  private modelo!: Modelo; private pessoas = new Map<string, Pessoa>(); private telas!: Telas;
  private alvosSala: THREE.Mesh[] = []; private alvosPessoa: THREE.Mesh[] = [];
  private pulsos: { m: THREE.ShaderMaterial; malha: THREE.Mesh; t: number }[] = []; private contorno = new THREE.Mesh(); private anel!: THREE.Mesh;
  private margens: Margens = { esq: 0, dir: 0, topo: 0, base: 0 }; private atual: Alvo = { sala: null, pessoa: null };
  private viagem: { de: Vista; para: Vista; t: number; dur: number } | null = null; private mexeu = false;
  private ultimo = 0; private desenhado = 0; private tempo = 0; private forca = 0; private lentos = 0; private dpr = 1; private ultimaTela = 0; private larguras = new WeakMap<HTMLElement, number>();
  private aborta = new AbortController(); private quieto = matchMedia('(prefers-reduced-motion: reduce)'); private obs: ResizeObserver; private pronto = false; private env?: THREE.WebGLRenderTarget;

  constructor(private no: HTMLElement, private op: Opcoes) {
    this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.r.toneMapping = THREE.AgXToneMapping; this.r.toneMappingExposure = 1.12; this.dpr = Math.min(devicePixelRatio, 2);
    const c = this.r.domElement; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Escritório da VYRA em 3D. Os mesmos setores e agentes estão na lista do painel.'); no.append(c);
    this.ctl = new MapControls(this.cam, c); Object.assign(this.ctl, { enableDamping: true, dampingFactor: 0.12, minAzimuthAngle: 0.25, maxAzimuthAngle: 1.32, minPolarAngle: 0.45, maxPolarAngle: 1.2, minDistance: 11, maxDistance: 110, screenSpacePanning: false, zoomToCursor: true });
    this.ctl.addEventListener('start', () => { this.viagem = null; this.mexeu = true; });
    this.ouvirToques(c);
    c.addEventListener('webglcontextrestored', () => this.pronto && this.refletir());
    this.obs = new ResizeObserver(() => this.medir()); this.obs.observe(no); this.medir();
  }

  async carregar(progresso: (p: number) => void) {
    const celular = Math.min(screen.width, screen.height) < 700 || this.r.capabilities.maxTextureSize < 4096;
    const { m, b } = await baixar(progresso, this.aborta.signal); this.modelo = m; arrumar(m);
    const mt = await criarMateriais(m, celular ? 'luz-m.webp' : 'luz.webp', Math.min(8, this.r.capabilities.getMaxAnisotropy()));
    if (this.aborta.signal.aborted) return;
    for (const d of m.malhas) {
      const mat = d.nome === 'vidro' ? mt.vidro : d.nome === 'luz' ? mt.brilho(3) : d.nome === 'logo' ? mt.brilho(6) : mt.estatico(d.nome);
      const x = new THREE.Mesh(geometriaMalha(b, d), mat); if (d.nome === 'vidro') x.renderOrder = 5; this.cena.add(x);
    }
    const f = geometria(b, m.folhas); f.setAttribute('color', cor16(b, m.folhas.cor, m.folhas.n)); this.cena.add(new THREE.Mesh(f, mt.porVertice()));
    for (const q of m.janelas) this.cena.add(new THREE.Mesh(geometriaQuadro(q), mt.cidade));
    const chao = new THREE.Mesh(new THREE.CircleGeometry(26, 72).rotateX(-Math.PI / 2), mt.chao); chao.position.y = -0.345; chao.renderOrder = -1; this.cena.add(chao);
    const comFoco = mt.brilho(1).onBeforeCompile;
    this.telas = new Telas(m.telas.map((q) => ({ nome: q.nome, g: geometriaQuadro(q) })), this.op.simbolo, (x) => { x.onBeforeCompile = comFoco; }); this.cena.add(this.telas.grupo);
    const pele = mt.porVertice();
    m.pessoas.forEach((d, i) => {
      const p = new Pessoa(d, b, pele, i * 1.37); this.pessoas.set(d.id, p); this.cena.add(p.malha);
      const h = p.cabeca.y + 0.1, a = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, Math.max(0.2, h - 0.84), 3, 10)); a.position.set(p.base.x, h / 2, p.base.z); a.name = d.id; a.userData.sala = d.sala; a.updateMatrixWorld(); this.alvosPessoa.push(a);
    });
    for (const [id, [x0, z0, x1, z1]] of Object.entries(m.zonas)) { const a = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 1.2, z1 - z0)); a.position.set((x0 + x1) / 2, 0.6, (z0 + z1) / 2); a.name = id; a.updateMatrixWorld(); this.alvosSala.push(a); }
    this.contorno.material = new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false }); this.contorno.visible = false; this.cena.add(this.contorno);
    this.anel = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.58, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false })); this.anel.visible = false; this.cena.add(this.anel);
    this.refletir(); this.vista(this.enquadrar()); this.pronto = true;
    await this.r.compileAsync(this.cena, this.cam); this.ultimo = performance.now(); this.r.setAnimationLoop(this.passo);
  }
  /** Reflexos nos vidros e metais vêm do próprio escritório. */
  private refletir() { this.env?.dispose(); this.cena.environment = null; foco.forca.value = 0.75; foco.zona.value.set(99, 99, 100, 100); const p = new THREE.PMREMGenerator(this.r); this.env = p.fromScene(this.cena, 0, 0.1, 60, { position: new THREE.Vector3(0.4, 1.7, 0.6) }); this.cena.environment = this.env.texture; p.dispose(); }

  private medir() {
    const w = this.no.clientWidth, h = this.no.clientHeight; if (!w || !h) return;
    this.r.setPixelRatio(this.dpr); this.r.setSize(w, h); this.cam.aspect = w / h; const m = this.margens;
    this.cam.setViewOffset(w, h, (m.dir - m.esq) / 2, (m.base - m.topo) / 2, w, h); this.cam.updateProjectionMatrix();
    if (this.pronto && !this.mexeu) { this.viagem = null; this.vista(this.enquadrar()); }
  }
  definirMargens(m: Margens) { if (JSON.stringify(m) !== JSON.stringify(this.margens)) { this.margens = m; this.medir(); } }

  private enquadrar(): Vista {
    const { sala, pessoa } = this.atual, m = this.margens, w = this.no.clientWidth, h = this.no.clientHeight, L = Math.max(80, w - m.esq - m.dir), A = Math.max(80, h - m.topo - m.base);
    let caixa = GERAL.clone(), az = Math.PI / 4, pol = L / A < 1.1 ? 0.88 : 0.96, folga = 1.05;
    if (pessoa && this.pessoas.has(pessoa)) { const p = this.pessoas.get(pessoa)!; caixa = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(p.base.x, 0.95, p.base.z), new THREE.Vector3(2.5, 1.7, 2.5)); pol = 1.02; const frente = new THREE.Vector3(0, 0, 1).applyQuaternion(p.malha.quaternion); az = frente.z > 0.2 ? 0.55 : az; }
    else if (sala && this.modelo?.zonas[sala]) { const [x0, z0, x1, z1] = this.modelo.zonas[sala]; caixa = new THREE.Box3(new THREE.Vector3(x0, 0, z0), new THREE.Vector3(x1, 1.6, z1)); folga = 1.1; pol = 0.92; az = 0.66; }
    const dir = new THREE.Vector3().setFromSphericalCoords(1, pol, az), lado = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az)), cima = new THREE.Vector3().crossVectors(dir, lado);
    const tg = Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2)), tx = (tg * L) / h / folga, ty = (tg * A) / h / folga, alvo = caixa.getCenter(new THREE.Vector3()); let dist = 20;
    const pts = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new THREE.Vector3(i & 1 ? caixa.max.x : caixa.min.x, i & 2 ? caixa.max.y : caixa.min.y, i & 4 ? caixa.max.z : caixa.min.z));
    for (let k = 0; k < 6; k++) {
      dist = Math.max(...pts.map((p) => { const d = p.clone().sub(alvo); return Math.max(Math.abs(d.dot(lado)) / tx, Math.abs(d.dot(cima)) / ty) + d.dot(dir); }));
      const px = pts.map((p) => { const d = p.clone().sub(alvo); return d.dot(lado) / (dist - d.dot(dir)); }), py = pts.map((p) => { const d = p.clone().sub(alvo); return d.dot(cima) / (dist - d.dot(dir)); });
      alvo.addScaledVector(lado, ((Math.max(...px) + Math.min(...px)) / 2) * dist).addScaledVector(cima, ((Math.max(...py) + Math.min(...py)) / 2) * dist);
    }
    // o controle gira em torno de um ponto no piso
    alvo.addScaledVector(dir, -(alvo.y - 0.4) / dir.y); return { alvo, dist, az, pol };
  }
  private vista(v: Vista) { this.ctl.target.copy(v.alvo); this.cam.position.setFromSphericalCoords(v.dist, v.pol, v.az).add(v.alvo); this.ctl.update(); }
  private lerVista(): Vista { const s = new THREE.Spherical().setFromVector3(this.cam.position.clone().sub(this.ctl.target)); return { alvo: this.ctl.target.clone(), dist: s.radius, az: s.theta, pol: s.phi }; }

  focar(a: Alvo) {
    this.atual = a; if (!this.pronto) return; this.mexeu = false;
    const z = a.sala ? this.modelo.zonas[a.sala] : null; if (z) foco.zona.value.fromArray(z);
    this.destacar(a.sala); this.anel.visible = !!a.pessoa; if (a.pessoa) { const p = this.pessoas.get(a.pessoa)!.base; this.anel.position.set(p.x, 0.045, p.z); }
    const para = this.enquadrar(); if (this.quieto.matches) { this.viagem = null; this.vista(para); } else this.viagem = { de: this.lerVista(), para, t: 0, dur: 1.05 };
  }
  private destacar(sala: string | null) {
    this.contorno.visible = !!sala; if (!sala) return; const [x0, z0, x1, z1] = this.modelo.zonas[sala], e = 0.035;
    const s = new THREE.Shape([[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => new THREE.Vector2(x, -z))); s.holes.push(new THREE.Path([[x0 + e, z0 + e], [x0 + e, z1 - e], [x1 - e, z1 - e], [x1 - e, z0 + e]].map(([x, z]) => new THREE.Vector2(x, -z))));
    this.contorno.geometry.dispose(); this.contorno.geometry = new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2); this.contorno.position.y = 0.036;
  }

  gestos(g: Record<string, Gestual>) { for (const [id, x] of Object.entries(g)) { const p = this.pessoas.get(id); if (p) p.estado = x; } }
  /** Uma tarefa nova percorre o piso, da Direção até o setor do responsável. */
  entregar(pessoa: string) {
    if (!this.pronto || this.quieto.matches) return;
    const sala = this.pessoas.get(pessoa)?.dados.sala, rota = sala && this.modelo.rotas[sala]; if (!rota) return;
    const P: number[] = [], S: number[] = [], I: number[] = []; let s = 0;
    for (let i = 0; i < rota.length - 1; i++) { const [ax, az] = rota[i], [bx, bz] = rota[i + 1], l = Math.hypot(bx - ax, bz - az), nx = (-(bz - az) / l) * 0.055, nz = ((bx - ax) / l) * 0.055, k = P.length / 3; P.push(ax + nx, 0.04, az + nz, ax - nx, 0.04, az - nz, bx + nx, 0.04, bz + nz, bx - nx, 0.04, bz - nz); S.push(s, s, s + l, s + l); s += l; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('s', new THREE.Float32BufferAttribute(S, 1)); g.setIndex(I);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: 0 } }, vertexShader: 'attribute float s;varying float v;void main(){v=s;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float c;varying float v;void main(){float d=c-v;gl_FragColor=vec4(1.,1.,1.,d<0.?0.:exp(-d*.9));}' });
    const malha = new THREE.Mesh(g, m); this.cena.add(malha); this.pulsos.push({ m, malha, t: 0 });
  }

  private ouvirToques(c: HTMLCanvasElement) {
    const raio = new THREE.Raycaster(), p = new THREE.Vector2(); let ini: { x: number; y: number; id: number; t: number } | null = null, dedos = 0;
    const acha = (e: PointerEvent): Alvo => {
      const b = c.getBoundingClientRect(); p.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); raio.setFromCamera(p, this.cam);
      const x = raio.intersectObjects(this.alvosPessoa, false)[0]; if (x) return { sala: x.object.userData.sala, pessoa: x.object.name };
      return { sala: raio.intersectObjects(this.alvosSala, false)[0]?.object.name ?? null, pessoa: null };
    };
    c.addEventListener('pointerdown', (e) => { dedos++; ini = dedos === 1 ? { x: e.clientX, y: e.clientY, id: e.pointerId, t: e.timeStamp } : null; });
    c.addEventListener('pointercancel', () => { dedos = Math.max(0, dedos - 1); ini = null; });
    c.addEventListener('pointerup', (e) => { dedos = Math.max(0, dedos - 1); if (this.pronto && ini?.id === e.pointerId && Math.hypot(e.clientX - ini.x, e.clientY - ini.y) < 9 && e.timeStamp - ini.t < 600) this.op.aoTocar(acha(e)); ini = null; });
    let sobre: string | null = null;
    c.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || e.buttons || !this.pronto) return; const a = acha(e); c.style.cursor = a.sala ? 'pointer' : 'grab'; if (a.sala !== sobre) { sobre = a.sala; this.op.aoPassar(sobre); if (!this.atual.sala) this.destacar(sobre); } });
    c.addEventListener('pointerleave', () => { sobre = null; this.op.aoPassar(null); if (this.pronto && !this.atual.sala) this.destacar(null); });
  }

  private passo = (agora: number) => {
    const real = agora - this.ultimo, ocupado = !!this.viagem || this.pulsos.length > 0 || agora - this.desenhado > 1000;
    if (!ocupado && !this.mexeu && real < 30) return; // parado: 30 quadros por segundo bastam
    const dt = Math.min(real / 1000, 0.1); this.ultimo = agora; this.desenhado = agora; this.tempo += dt;
    if (this.viagem) {
      const v = this.viagem; v.t = Math.min(1, v.t + dt / v.dur); const k = suave(v.t), l = THREE.MathUtils.lerp;
      this.vista({ alvo: v.de.alvo.clone().lerp(v.para.alvo, k), dist: Math.exp(l(Math.log(v.de.dist), Math.log(v.para.dist), k)), az: l(v.de.az, v.para.az, k), pol: l(v.de.pol, v.para.pol, k) }); if (v.t === 1) this.viagem = null;
    } else { const a = this.ctl.target; a.set(THREE.MathUtils.clamp(a.x, -10, 10), 0.4, THREE.MathUtils.clamp(a.z, -9, 9)); this.ctl.update(); }
    this.forca += ((this.atual.sala ? 1 : 0) - this.forca) * (1 - Math.exp(-dt * 5)); foco.forca.value = this.forca;
    if (!this.quieto.matches) { for (const p of this.pessoas.values()) p.animar(this.tempo, dt); if (agora - this.ultimaTela > 90 && [...this.pessoas.values()].some((p) => p.estado === 'WORKING')) { this.ultimaTela = agora; this.telas.atualizar(this.tempo); } }
    this.pulsos = this.pulsos.filter((p) => { p.t += dt; p.m.uniforms.c.value = p.t * 7; if (p.t < 4) return true; this.cena.remove(p.malha); p.malha.geometry.dispose(); p.m.dispose(); return false; });
    this.r.render(this.cena, this.cam); this.posicionar();
    // aparelho lento: baixa a resolução aos poucos
    this.lentos = real > 45 && real < 500 ? this.lentos + 1 : Math.max(0, this.lentos - 0.5); if (this.lentos > 40 && this.dpr > 1) { this.dpr = Math.max(1, this.dpr - 0.35); this.lentos = 0; this.r.setPixelRatio(this.dpr); }
  };
  private posicionar() {
    const v = new THREE.Vector3(), w = this.no.clientWidth, h = this.no.clientHeight, util = w - this.margens.dir, postos: { el: HTMLElement; x: number; y: number; l: number }[] = [];
    for (const [k, el] of this.rotulos) {
      const [tipo, id] = k.split(':'); if (tipo === 'pessoa') { const p = this.pessoas.get(id); if (!p) continue; v.copy(p.cabeca); v.y += 0.17; } else { if (!ANCORAS[id]) continue; const a = (util < 600 && ESTREITO[id]) || ANCORAS[id]; v.set(a[0], a[2] ?? (util < 600 && id !== 'direcao' ? 0.75 : 1.75), a[1]); }
      v.project(this.cam); let l = this.larguras.get(el); if (!l) this.larguras.set(el, (l = el.offsetWidth || 90));
      postos.push({ el, x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, l });
    }
    // rótulos que se tocam são afastados pelo lado mais curto
    for (let k = 0; k < 10; k++) for (let i = 0; i < postos.length; i++) for (let j = i + 1; j < postos.length; j++) {
      const a = postos[i], c = postos[j], sx = (a.l + c.l) / 2 + 6 - Math.abs(a.x - c.x), sy = (util < 600 ? 31 : 36) - Math.abs(a.y - c.y); if (sx <= 0 || sy <= 0) continue;
      if (sx < sy) { const d = (sx / 2) * (a.x < c.x ? -1 : 1); a.x += d; c.x -= d; } else { const d = (sy / 2) * (a.y < c.y ? -1 : 1); a.y += d; c.y -= d; }
    }
    for (const p of postos) { const m = p.l / 2 + 8; p.x = p.x > -m && p.x < w - this.margens.dir + m ? Math.min(Math.max(p.x, m), w - this.margens.dir - m) : p.x; p.el.style.transform = `translate(-50%,-100%) translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`; }
  }
  fechar() {
    this.aborta.abort(); this.r.setAnimationLoop(null); this.obs.disconnect(); this.ctl.dispose(); this.env?.dispose();
    this.cena.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); for (const m of [o.material].flat() as THREE.Material[]) { for (const x of Object.values(m)) if (x instanceof THREE.Texture) x.dispose(); m.dispose(); } } }); this.r.dispose(); this.r.domElement.remove();
  }
}
