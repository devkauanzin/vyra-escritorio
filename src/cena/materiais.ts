import * as THREE from 'three';
import { caminho, type Modelo } from './carregar';

/** Zona em destaque: fora dela a cena fica em preto e branco, como a marca. */
export const foco = { zona: { value: new THREE.Vector4(-99, -99, 99, 99) }, forca: { value: 0 } };

function comFoco(sh: THREE.WebGLProgramParametersWithUniforms) {
  sh.uniforms.uZona = foco.zona; sh.uniforms.uForca = foco.forca;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvMundo=(modelMatrix*vec4(transformed,1.)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo;uniform vec4 uZona;uniform float uForca;')
    .replace('#include <tonemapping_fragment>', `#include <tonemapping_fragment>
{vec3 k=clamp(gl_FragColor.rgb,0.,1.);k=mix(k,k*k*(3.-2.*k),.38);float g=dot(k,vec3(.2126,.7152,.0722));gl_FragColor.rgb=mix(vec3(g),k,1.16);vec2 d=max(uZona.xy-vMundo.xz,vMundo.xz-uZona.zw);float fora=smoothstep(-.05,.25,max(d.x,d.y))*uForca;float c=dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722));gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(mix(c,.62,.32)),fora);}`);
}
/** O ambiente só contribui com reflexos: a luz difusa já está no mapa gravado. */
function soReflexo(sh: THREE.WebGLProgramParametersWithUniforms) {
  const original = THREE.ShaderChunk.lights_fragment_maps, trecho = original.replace(/\w+ \+= getIBLIrradiance\([^;]*;/g, '');
  if (trecho === original) throw new Error('Three.js mudou: revise a separação entre luz e reflexo');
  sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_maps>', trecho);
}

export async function criarMateriais(m: Modelo, luz: string, anis: number) {
  const carregador = new THREE.TextureLoader();
  const textura = async (n: string, repete = true) => {
    const t = await carregador.loadAsync(caminho(n)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = anis;
    if (repete) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  };
  const nomes = [...new Set(Object.values(m.texturas).map((t) => t.tex).filter((t): t is string => !!t))];
  const [mapaLuz, solo, ...ts] = await Promise.all([textura(luz, false), textura('solo.webp', false), ...nomes.map((n) => textura(n))]);
  mapaLuz.channel = 1; mapaLuz.anisotropy = 4;
  const tex = Object.fromEntries(nomes.map((n, i) => [n, ts[i]]));

  const estatico = (nome: string) => {
    const d = m.texturas[nome];
    const mt = new THREE.MeshStandardMaterial({ color: d.cor, roughness: d.rug, metalness: nome === 'metal_preto' ? 0 : d.met, map: d.tex ? tex[d.tex] : null, lightMap: mapaLuz, lightMapIntensity: m.escala * Math.PI, envMapIntensity: nome === 'metal_preto' ? 0.25 : 0.8, side: THREE.DoubleSide });
    mt.onBeforeCompile = (s) => { comFoco(s); soReflexo(s); }; return mt;
  };
  const brilho = (valor: number) => { const mt = new THREE.MeshBasicMaterial({ color: new THREE.Color(valor, valor, valor) }); mt.onBeforeCompile = comFoco; return mt; };
  const porVertice = () => { const mt = new THREE.MeshBasicMaterial({ color: new THREE.Color(m.escala, m.escala, m.escala), vertexColors: true, side: THREE.DoubleSide }); mt.onBeforeCompile = comFoco; return mt; };
  const vidro = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.04, metalness: 0, transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.DoubleSide, envMapIntensity: 1.1 });
  vidro.onBeforeCompile = (s) => { comFoco(s); s.fragmentShader = s.fragmentShader.replace('#include <premultiplied_alpha_fragment>', 'gl_FragColor=vec4(gl_FragColor.rgb*.28+vec3(.030,.034,.034),.05);'); };
  const cidade = new THREE.MeshBasicMaterial({ map: tex['cidade.webp'], color: new THREE.Color(1.75, 1.75, 1.75), side: THREE.DoubleSide }); cidade.onBeforeCompile = comFoco;
  const chao = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { t: { value: solo } },
    vertexShader: 'varying vec2 u;void main(){u=vec2(position.x/52.+.5,-position.z/52.+.5);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform sampler2D t;varying vec2 u;void main(){vec3 c=texture2D(t,u).rgb;float s=1.-dot(c,vec3(.333));s=max(0.,s-.02);float r=distance(u,vec2(.5))*2.;gl_FragColor=vec4(.03,.035,.045,s*.72*(1.-smoothstep(.6,.95,r)));}',
  });
  return { estatico, brilho, porVertice, vidro, cidade, chao };
}
export type Materiais = Awaited<ReturnType<typeof criarMateriais>>;
