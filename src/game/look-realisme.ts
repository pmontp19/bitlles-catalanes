// Estètica "realisme": il·luminació d'una foto HDR real, materials PBR (fusta, terra, ferro),
// fons fotogràfic projectat a terra, còdols, pols i postprocessat de càmera (profunditat de camp, gra, vinyeta).
// Recursos CC0 de Poly Haven a `public/realisme/` (vegeu LLICENCIES.md).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import saulo from '../../models/saulo.jpg';
import sauloNormal from '../../models/saulo-normal.jpg';
import sauloArm from '../../models/saulo-arm.jpg';
import materialUrl from '../../models/material.glb?url';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { GroundedSkybox } from 'three/examples/jsm/objects/GroundedSkybox.js';
import { BITLLOTS_PER_TIRADA, LANE_WIDTH } from './constants';
import { BITLLOTS } from './rules';
import type { CameraMode, GameScene, PostFX } from './scene';

export type Quality = 'alta' | 'baixa';
const BASE = '/realisme/';

export type EscenariId = 'vilanova' | 'parc';

/** Un escenari: foto 360° (llum i fons), terra, i com es marquen pista i bitlles. */
type Escenari = {
  hdr: string;
  /** Foto de fons projectada. Vilanova no en té: es construeix al joc. */
  pano?: string;
  /** Direcció del sol dins la foto (calculada del píxel més brillant). */
  sunInPhoto: THREE.Vector3;
  /** Gir de la foto perquè la càmera miri cap a la part bonica i el sol il·lumini bé. */
  rotY: number;
  /** Alçada aproximada de la càmera que va fer la foto: fixa l'escala del terra projectat. */
  photoHeight: number;
  groundDiffuse: string;
  /** Mida del terra texturat (amplada, llargada) i el seu centre en z. */
  ground: [number, number, number];
  sun: number;
  env: number;
  exposure: number;
  /** Línies de la pista: calç (parc) o cordill amb barres blanques (Vilanova). */
  lines: 'calc' | 'cordill';
  /** Pintura de les bitlles: anelles al coll o cap pintat. */
  paint: 'anelles' | 'cap';
  pebbles: number;
};

const ESCENARIS: Record<EscenariId, Escenari> = {
  // Palermo Park (Poly Haven): terra i plàtans, llum suau de tarda.
  parc: {
    hdr: 'entorn_1k.hdr', pano: 'entorn_4k.jpg', sunInPhoto: new THREE.Vector3(0.578, 0.625, 0.524), rotY: -2.04, photoHeight: 1.7,
    groundDiffuse: 'terra_diffuse_2k.jpg', ground: [12, 24, 3], sun: 3.6, env: 0.75, exposure: 1.05, lines: 'calc', paint: 'anelles', pebbles: 900,
  },
  // Pista de Vilanova i la Geltrú (fotos de referència): sauló clar, cel blau, sol alt i blocs de pisos.
  // Wide Street només aporta la il·luminació indirecta.
  vilanova: {
    hdr: 'vilanova_entorn_1k.hdr', sunInPhoto: new THREE.Vector3(0.477, 0.796, 0.373), rotY: 0, photoHeight: 1.7,
    groundDiffuse: saulo, ground: [30, 44, 4], sun: 3.4, env: 0.85, exposure: 0.91, lines: 'cordill', paint: 'cap', pebbles: 500,
  },
};

function loadTex(loader: THREE.TextureLoader, file: string, srgb: boolean, repeat = 1) {
  return loader.loadAsync(file.startsWith('/') ? file : BASE + file).then((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

// Les textures del joc són CanvasTexture i TextureLoader, amb l'eix V invers al glTF.
function peça(model: THREE.Group, nom: string): THREE.BufferGeometry {
  const mesh = model.getObjectByName(nom);
  if (!(mesh instanceof THREE.Mesh)) throw new Error('Falta la peça ' + nom);
  const geo: THREE.BufferGeometry = mesh.geometry;
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  return geo;
}

// El pigment conserva la veta i les marques de torn del model, sense una segona malla.
function pintaBitlla(geo: THREE.BufferGeometry, cap: boolean) {
  const { position, color } = geo.attributes;
  const tint = new THREE.Float32BufferAttribute(new Float32Array(position.count * 3), 3);
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const groc = cap ? y > .427 : y > .399 && y < .403;
    const vermell = !cap && y > .381 && y < .385;
    tint.setXYZ(i, color.getX(i) * (groc ? 1.8 : 1),
      color.getY(i) * (groc ? 1.75 : vermell ? .12 : 1),
      color.getZ(i) * (groc ? .24 : vermell ? .1 : 1));
  }
  geo.setAttribute('color', tint);
}

/** Decoració sobre la veta de la fusta. El dibuix va del mànec (0) al cul (280 mm). */
function clubTexture(wood: THREE.Texture, color: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(1, canvas.height / 280);
  ctx.drawImage(wood.image, 0, 0, 256, 280);

  // El boix és més clar que l'alzina. Les puntes es despinten amb els cops.
  const patina = ctx.createLinearGradient(0, 0, 0, 280);
  patina.addColorStop(0, '#f2d8af66');
  patina.addColorStop(.09, '#52270e47');
  patina.addColorStop(.49, '#72320d15');
  patina.addColorStop(.84, '#833c111a');
  patina.addColorStop(.97, '#ffe2b65c');
  patina.addColorStop(1, '#bea17b7a');
  ctx.fillStyle = patina;
  ctx.fillRect(0, 0, 256, 280);
  if (color === BITLLOTS.cinta.color) {
    ctx.fillStyle = '#22477b';
    ctx.fillRect(0, 32, 256, 82);
    ctx.fillStyle = '#427dc8';
    ctx.fillRect(0, 34, 256, 78);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 34, 256, 78);
    ctx.clip();
    for (let y = 16; y < 112; y += 14) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y + 14);
      ctx.strokeStyle = '#193867';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.translate(0, 1);
      ctx.strokeStyle = '#a4cdf2';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.translate(0, -1);
    }
    ctx.restore();
  } else if (color === BITLLOTS.torcat.color) {
    ctx.strokeStyle = '#688434e8';
    ctx.lineWidth = 13;
    for (const y of [145, 172]) {
      ctx.beginPath();
      for (let x = 0; x <= 256; x += 4) ctx.lineTo(x, y + 18 * Math.sin(x * Math.PI / 128));
      ctx.stroke();
    }
  }
  for (const y of [18, 188, 196]) {
    ctx.fillStyle = '#48270cbe';
    ctx.fillRect(0, y - 1, 256, 2);
    ctx.fillStyle = '#ffeac477';
    ctx.fillRect(0, y + 1, 256, 1);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

/** Línia de calç: textura d'alfa amb vores irregulars i esquitxos. */
function chalkAlpha(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 512;
  const x = c.getContext('2d')!;
  x.fillStyle = '#000';
  x.fillRect(0, 0, 64, 512);
  for (let i = 0; i < 2600; i++) {
    const v = 120 + Math.random() * 135;
    x.fillStyle = `rgb(${v},${v},${v})`;
    const y = Math.random() * 512;
    const w = 40 + Math.random() * 20;
    x.globalAlpha = 0.25;
    x.fillRect(32 - w / 2 + (Math.random() - 0.5) * 6, y, w, 2 + Math.random() * 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Pista de Vilanova: cordill fosc als límits i barres blanques estirades a les distàncies de tir. */
function laneCordill(d: number): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  const string = new THREE.MeshStandardMaterial({ color: 0x3b3a36, roughness: 0.9 });
  const mk = (w: number, l: number, x: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.004, l), string);
    m.position.set(x, 0.002, z);
    m.receiveShadow = true;
    return m;
  };
  out.push(mk(LANE_WIDTH, 0.006, 0, 0), mk(0.006, 16.5, -LANE_WIDTH / 2, 16.5 / 2 - 3), mk(0.006, 16.5, LANE_WIDTH / 2, 16.5 / 2 - 3));
  const bar = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.7 });
  const barGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.5, 12);
  barGeo.rotateZ(Math.PI / 2);
  // Una barra a cada límit per a cada distància de categoria; la de la distància actual, al mig de la pista.
  for (const z of [6.5, 8, 9.5, 11.5]) for (const x of [-LANE_WIDTH / 2, LANE_WIDTH / 2]) {
    const b = new THREE.Mesh(barGeo, bar);
    b.position.set(x, 0.025, z);
    b.rotation.y = (Math.random() - 0.5) * 0.2;
    b.castShadow = b.receiveShadow = true;
    out.push(b);
  }
  out.push(mk(LANE_WIDTH, 0.006, 0, d));
  return out;
}

/** Alfa radial perquè el terra texturat es fongui amb el terra de la foto. */
function fadeAlpha(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(128, 128, 60, 128, 128, 128);
  g.addColorStop(0, '#fff');
  g.addColorStop(1, '#000');
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

function ombraSprite(contact = false): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  if (contact) g.addColorStop(.54, 'rgba(255,255,255,0.72)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Pols fina de sauló. Diverses clapes difuses formen una sola bafarada, arran de terra. */
function polsSaulo(gs: GameScene) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  for (const [x, y, radi] of [[35, 40, 23], [54, 29, 27], [83, 34, 24], [99, 44, 18], [63, 45, 18]]) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, radi);
    g.addColorStop(0, 'rgba(207,155,91,.76)');
    g.addColorStop(.55, 'rgba(221,177,116,.36)');
    g.addColorStop(1, 'rgba(233,195,139,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - radi, y - radi, radi * 2, radi * 2);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;

  // Sis bitlles, una sola textura. No creem geometries ni materials en ple xoc.
  const pols = Array.from({ length: 6 }, (_, i) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false }));
    sprite.visible = false;
    sprite.renderOrder = 2;
    sprite.material.rotation = .12 * Math.sin(i * 4);
    gs.scene.add(sprite);
    return { sprite, edat: 0, x: 0, deriva: .045 * Math.cos(i * 4) };
  });
  let seguent = 0;
  gs.onKnockDown = (x, z) => {
    const p = pols[seguent];
    seguent = (seguent + 1) % pols.length;
    p.edat = 0;
    p.x = x;
    p.sprite.position.set(x, .02, z);
    p.sprite.visible = true;
    p.sprite.material.color.copy(gs.sun.color).multiplyScalar(.55 + .45 * gs.sun.shadow.intensity);
  };
  gs.tickers.push((dt) => {
    for (const p of pols) {
      const { sprite } = p;
      if (!sprite.visible) continue;
      // L'expansió es frena de pressa. Calculem la posició directament a partir del temps.
      p.edat += dt;
      const t = p.edat / .48;
      if (t >= 1) { sprite.visible = false; continue; }
      const expansio = 1 - (1 - t) ** 3;
      sprite.position.x = p.x + p.deriva * expansio;
      sprite.position.y = .02 + .057 * expansio;
      sprite.scale.set(.12 + .25 * expansio, .055 + .12 * expansio, 1);
      sprite.material.opacity = .68 * Math.min(1, t * 10) * (1 - t) ** 2;
    }
  });
}

/** Postprocessat: profunditat de camp segons la distància a les bitlles, vinyeta, gra i corba de color. */
class CameraPost implements PostFX {
  private rt: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh;
  private pscene = new THREE.Scene();
  private ocam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mat: THREE.ShaderMaterial;
  private aperture = 0.6;
  private time = 0;

  constructor(private vilanova: boolean) {
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.rt.depthTexture = new THREE.DepthTexture(4, 4);
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tCol: { value: this.rt.texture }, tDep: { value: this.rt.depthTexture }, res: { value: new THREE.Vector2(4, 4) },
        nf: { value: new THREE.Vector2(0.05, 100) }, focus: { value: 2 }, aperture: { value: 0.6 }, time: { value: 0 },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D tCol; uniform sampler2D tDep; uniform vec2 res; uniform vec2 nf; uniform float focus; uniform float aperture; uniform float time;
        varying vec2 vUv;
        float viewZ(vec2 uv){ float d = texture2D(tDep, uv).x * 2. - 1.; return 2. * nf.x * nf.y / (nf.y + nf.x - d * (nf.y - nf.x)); }
        float coc(float z){ return clamp(abs(z - focus) / z * aperture, 0., 1.) * 14.; }
        float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){
          float z = viewZ(vUv); float c = coc(z);
          vec3 acc = texture2D(tCol, vUv).rgb; float wsum = 1.;
          for (int i = 0; i < 20; i++) {
            float a = float(i) * 2.39996; float r = sqrt((float(i) + .5) / 20.);
            vec2 o = vec2(cos(a), sin(a)) * r * c / res;
            float zs = viewZ(vUv + o);
            // Evita que el fons desenfocat s'escampi per sobre d'objectes enfocats.
            float w = zs < z ? 1. : clamp(coc(zs) / max(c, .5), 0., 1.);
            acc += texture2D(tCol, vUv + o).rgb * w; wsum += w;
          }
          vec3 col = acc / max(wsum, 1e-3);
          col = toneMapping(col);
          col = linearToOutputTexel(vec4(col, 1.)).rgb;
          vec2 q = vUv - .5;
          col *= 1. - .35 * pow(length(q * vec2(1., .8)) * 1.35, 2.4);
          col = mix(col, col * vec3(1.04, 1., .93), .5);
          col += (hash(vUv * res + time) - .5) * ${vilanova ? '.009' : '.035'};
          gl_FragColor = vec4(col, 1.);
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.pscene.add(this.quad);
  }

  resize(w: number, h: number, dpr: number) {
    const W = Math.max(4, Math.round(w * dpr)), H = Math.max(4, Math.round(h * dpr));
    this.rt.setSize(W, H);
    (this.mat.uniforms.res.value as THREE.Vector2).set(W, H);
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, focus: number, mode: CameraMode) {
    const target = mode === 'aim' ? 0.35 : mode === 'follow' ? 0.8 : 1.6;
    this.aperture += (target - this.aperture) * 0.08;
    this.time = (this.time + 1) % 1000;
    const u = this.mat.uniforms;
    u.focus.value = focus;
    // Els plans curts desenfoquen la tanca, però mantenen les dues files llegibles.
    const proximitat = 1 - THREE.MathUtils.smoothstep(focus, 2.2, 6);
    u.aperture.value = this.aperture * (this.vilanova ? .28 + .24 * proximitat : 1);
    u.time.value = this.time;
    (u.nf.value as THREE.Vector2).set(camera.near, camera.far);
    renderer.setRenderTarget(this.rt);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(this.pscene, this.ocam);
  }
}

/** Aplica l'estètica realista a una escena ja creada. Torna quan tot està carregat. */
export async function applyRealisme(gs: GameScene, quality: Quality = 'alta', escenari: EscenariId = 'vilanova') {
  const { renderer, scene } = gs;
  const E = ESCENARIS[escenari];
  const ROT_Y = E.rotY, PHOTO_HEIGHT = E.photoHeight, SUN_IN_PHOTO = E.sunInPhoto;
  const tl = new THREE.TextureLoader();
  const pmrem = new THREE.PMREMGenerator(renderer);

  const vilanova = escenari === 'vilanova';
  const texturesVilanova = vilanova
    ? Promise.all(['cel-vilanova.jpg', 'bark.jpg', 'leaves.webp', 'twig.webp'].map((file) => loadTex(tl, file, true)))
    : null;
  const [hdr, pano, tD, tN, tA, wD, wN, wA, fD, fN, fA, entorn, model] = await Promise.all([
    new RGBELoader().loadAsync(BASE + E.hdr),
    E.pano ? loadTex(tl, E.pano, true) : null,
    loadTex(tl, E.groundDiffuse, true, 6),
    loadTex(tl, vilanova ? sauloNormal : 'terra_nor_2k.jpg', false, 6),
    loadTex(tl, vilanova ? sauloArm : 'terra_arm_2k.jpg', false, 6),
    loadTex(tl, 'fusta_diffuse_1k.jpg', true),
    loadTex(tl, 'fusta_nor_1k.jpg', false),
    loadTex(tl, 'fusta_arm_1k.jpg', false),
    loadTex(tl, 'ferro_diffuse_512.jpg', true),
    loadTex(tl, 'ferro_nor_512.jpg', false),
    loadTex(tl, 'ferro_arm_512.jpg', false),
    texturesVilanova,
    new GLTFLoader().loadAsync(materialUrl),
  ]);

  // ---- Llum: la foto il·lumina l'escena; el sol directe fa les ombres ----
  renderer.toneMapping = vilanova ? THREE.ACESFilmicToneMapping : THREE.AgXToneMapping;
  renderer.toneMappingExposure = E.exposure;
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentRotation.set(0, ROT_Y, 0);
  scene.environmentIntensity = E.env;
  hdr.dispose();
  pmrem.dispose();
  gs.hemi.intensity = 0;
  const sunDir = SUN_IN_PHOTO.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ROT_Y).normalize();
  gs.sun.position.copy(sunDir.multiplyScalar(14)).add(new THREE.Vector3(0, 0, 2));
  gs.sun.target.position.set(0, 0, 2);
  gs.sun.color.set(0xfff0d8);
  gs.sun.intensity = E.sun;
  gs.sun.shadow.mapSize.set(quality === 'alta' ? 4096 : 1024, quality === 'alta' ? 4096 : 1024);
  Object.assign(gs.sun.shadow.camera, { left: -4, right: 4, top: 8, bottom: -8, near: 1, far: 40 });
  gs.sun.shadow.camera.updateProjectionMatrix();
  gs.sun.shadow.bias = -0.0002;
  gs.sun.shadow.normalBias = vilanova ? 0.005 : 0.02;

  // ---- Fons: la foto projectada sobre un terra pla ----
  scene.background = null;
  scene.fog = null;
  if (pano) {
    pano.mapping = THREE.EquirectangularReflectionMapping;
    const sky = new GroundedSkybox(pano, PHOTO_HEIGHT, 70);
    sky.position.y = PHOTO_HEIGHT - 0.01;
    sky.rotation.y = ROT_Y;
    scene.add(sky);
  } else {
    Object.assign(gs.sun.shadow.camera, {left:-9,right:9,top:11,bottom:-11});
    gs.sun.shadow.camera.updateProjectionMatrix();
  }

  // ---- Terra compactat que es fon amb el terra de la foto ----
  const relleu = vilanova ? 0.94 : 0.8;
  const groundMat = new THREE.MeshStandardMaterial({
    color: vilanova ? 0xcac5be : 0xffffff, map: tD, normalMap: tN, roughnessMap: tA, aoMap: tA, roughness: 1, metalness: 0,
    normalScale: new THREE.Vector2(relleu, relleu), alphaMap: fadeAlpha(), transparent: true, depthWrite: true,
  });
  // Un texel per mil·límetre al sauló. L’alfa es manté en coordenades de pista.
  const [gw, gl, gz] = E.ground;
  const costat = vilanova ? 2.048 : 2;
  for (const t of [tD, tN, tA]) t.repeat.set(gw / costat, gl / costat);
  gs.ground.geometry.dispose();
  const superficie = new THREE.PlaneGeometry(gw, gl, vilanova ? 130 : 1, vilanova ? 180 : 1);
  gs.ground.geometry = superficie;
  if (vilanova) {
    // Sauló més trepitjat al centre, marges terrosos i irregulars.
    const pos = superficie.attributes.position;
    const colors = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
    for (let i=0; i<pos.count; i++) {
      const x=pos.getX(i), z=gz-pos.getY(i);
      const gra = .055*Math.sin(x*5+z*2)*Math.cos(z*4)+.038*Math.sin(z*12+x*9);
      const centre = x - Math.round(x / 2.2) * 2.2;
      const trepitjat = Math.exp(-(centre**2) / .32) * (.5 + .5*Math.cos(z*.8 + gra*7));
      const vora=THREE.MathUtils.smoothstep(Math.max(Math.abs(x)-5.4, -z-4.2, z-14)+gra*2,0,1.8);
      const to = .98 + gra - .12*trepitjat - .36*vora;
      colors.setXYZ(i,to-.24*vora,to,to-.13*vora);
    }
    superficie.setAttribute('color',colors);
    groundMat.vertexColors = true;
  }
  gs.ground.position.set(0, 0.001, gz);
  gs.ground.material = groundMat;

  // ---- Pista: línies de calç ----
  const chalk = chalkAlpha();
  if (E.lines === 'cordill') gs.laneFor = (d) => laneCordill(d);
  else gs.laneFor = (d) => {
    const mk = (w: number, l: number, x: number, z: number, along: boolean) => {
      const a = chalk.clone();
      a.repeat.set(1, along ? l / 2 : 1);
      if (!along) { a.rotation = Math.PI / 2; a.repeat.set(1, w / 2); }
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, l),
        new THREE.MeshStandardMaterial({ color: 0xf1ede4, roughness: 1, alphaMap: a, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }),
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.003, z);
      m.receiveShadow = true;
      return m;
    };
    return [
      mk(LANE_WIDTH, 0.05, 0, 0, false), mk(LANE_WIDTH, 0.06, 0, d, false),
      mk(0.05, 16.5, -LANE_WIDTH / 2, 16.5 / 2 - 3, true), mk(0.05, 16.5, LANE_WIDTH / 2, 16.5 / 2 - 3, true),
    ];
  };
  gs.setDistance(gs.distance);

  // ---- Bitlles d'alzina: cada una amb la veta desplaçada i un to lleugerament diferent ----
  // To mel envernissat, com els jocs nous de les fotos; cada bitlla una mica diferent.
  const tones = [0xf2c896, 0xe8bb88, 0xf5cf9f, 0xe3b27c, 0xf0c48e, 0xe9bf8c];
  const pinMats = tones.map((tone, i) => {
    const off = (t: THREE.Texture) => { const c = t.clone(); c.offset.set(i * 0.17, i * 0.31); c.repeat.set(0.6, 1.2); return c; };
    return new THREE.MeshPhysicalMaterial({
      map: off(wD), normalMap: off(wN), roughnessMap: off(wA), aoMap: off(wA), color: new THREE.Color(tone).multiplyScalar(1.38), vertexColors: true,
      roughness: 0.8, metalness: 0, clearcoat: vilanova ? .12 : .35, clearcoatRoughness: 0.45,
    });
  });
  gs.pinMatFor = (i) => pinMats[i % pinMats.length];
  gs.pinGeo = peça(model.scene, 'Bitlla');
  gs.clubGeo = peça(model.scene, 'Bitllot');
  gs.ringGeo = peça(model.scene, 'Anella');
  pintaBitlla(gs.pinGeo, E.paint === 'cap');
  const ombraCurta = quality === 'baixa' && !vilanova;
  gs.decoratePin = (g, i) => {
    // Orientacions diferents perquè les osques no es repeteixin en fila.
    g.children[0].rotation.y = i * 2.4;
    // A Vilanova la direcció i la llargada de les ombres depenen de l’hora.
    for (const peça of g.children) peça.castShadow = !ombraCurta;
  };
  gs.ringMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: fD, normalMap: fN, roughnessMap: fA, metalnessMap: fA, roughness: 1, metalness: 1 });

  // ---- Bitllots: vernís setinat, amb la mateixa veta a la mà i en vol ----
  gs.clubMatFor = (color) => {
    const tint = color === BITLLOTS.boix.color ? new THREE.Color(1.65, 1.47, 1.15)
      : color === BITLLOTS.alzina.color ? new THREE.Color(.85, .62, .48) : new THREE.Color(1.16, .97, .81);
    return new THREE.MeshStandardMaterial({
      vertexColors: true, map: clubTexture(wD, color), normalMap: wN, normalScale: new THREE.Vector2(.75, .75),
      roughnessMap: wA, roughness: .93, color: tint,
    });
  };

  // ---- Còdols ----
  const pebbleGeo = new THREE.DodecahedronGeometry(1, 0);
  const pebbles = new THREE.InstancedMesh(pebbleGeo, new THREE.MeshStandardMaterial({ roughness: 0.9 }), quality === 'alta' ? E.pebbles : Math.round(E.pebbles / 3));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
  const palette = vilanova ? [0xa18a6c, 0x94775e, 0xbca888, 0x806c58, 0xd1bb9c] : [0x9a8f84, 0x7d7268, 0xb5aa9c, 0x6b5f55, 0xc4b8a8];
  let seed = 1979;
  const rand = vilanova ? () => (seed = seed * 16807 % 2147483647) / 2147483647 : Math.random;
  let cx = 0, cz = 0;
  for (let i = 0; i < pebbles.count; i++) {
    if (vilanova && i % 7 === 0) {
      cx = (rand() - .5) * 4;
      cz = i < 70 ? rand() * 2 - .8 : rand() * 15 - 2;
    }
    const group = vilanova && i % 7 < 5;
    const x = group ? cx + (rand() - .5) * .32 : (rand() - .5) * 4.2;
    const z = group ? cz + (rand() - .5) * .48 : -2 + rand() * 15;
    if (Math.abs(x) < 0.35 && z > -0.35 && z < 0.12) { cx = .5; i--; continue; } // ni sota les bitlles
    const s = 0.003 + Math.pow(rand(), 4) * (vilanova ? 0.006 : 0.02);
    e.set(rand() * 3, rand() * 3, rand() * 3);
    m4.compose(new THREE.Vector3(x, s * 0.2, z), q.setFromEuler(e), new THREE.Vector3(s * (1 + rand() * 0.6), s * 0.55, s));
    pebbles.setMatrixAt(i, m4);
    pebbles.setColorAt(i, col.setHex(palette[i % palette.length]));
  }
  pebbles.castShadow = pebbles.receiveShadow = true;
  scene.add(pebbles);

  // Grans de quars i mica a la zona que es veu de prop. Un sol lot, sense
  // mapa d'ombres propi: els grans fan entre 2 i 7 mm de diàmetre.
  if (vilanova) {
    const grans = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),
      new THREE.MeshLambertMaterial(), quality === 'alta' ? 3500 : 1500);
    const minerals = [0x948a7d, 0xab9b88, 0x857b70, 0xc2b39e, 0xafa79d];
    const pos = new THREE.Vector3(), escala = new THREE.Vector3();
    for (let i = 0; i < grans.count; i++) {
      const radi = .001 + .0025 * rand() ** 2;
      pos.set((rand() - .5) * 3.8, .0011, rand() * 2.7 - 1.3);
      escala.set(radi, radi * .46, radi * (.6 + .6 * rand()));
      e.set(.35 * rand(), Math.PI * rand(), .24 * rand());
      grans.setMatrixAt(i, m4.compose(pos, q.setFromEuler(e), escala));
      grans.setColorAt(i, col.setHex(minerals[i % minerals.length]));
    }
    grans.receiveShadow = true;
    scene.add(grans);
  }

  // ---- Ombres de contacte ----
  const blob = new THREE.MeshBasicMaterial({ map: ombraSprite(ombraCurta), color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  const plaOmbra = new THREE.PlaneGeometry(0.17, 0.17);
  const ombra = () => {
    const m = new THREE.Mesh(plaOmbra, blob.clone());
    m.visible = false;
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 1;
    scene.add(m);
    return m;
  };
  const blobs = Array.from({ length: 6 }, ombra);
  const sotaBitllots = Array.from({ length: BITLLOTS_PER_TIRADA }, ombra);
  const direccio = new THREE.Vector2();
  gs.afterSync = (pins, clubs) => {
    sotaBitllots.forEach((m, i) => {
      const club = clubs[i];
      m.visible = !!club && club.y < .24;
      if (!m.visible) return;
      const { x, y, z, w } = club.q;
      const dx = 2 * (x * y - z * w), dz = 2 * (y * z + x * w);
      const up = 1 - 2 * (x * x + z * z);
      const h = Math.min(club.y - .08 * up - .04, club.y + .14 * up - .02);
      m.material.opacity = .68 * (1 - THREE.MathUtils.smoothstep(h, 0, .09));
      m.visible = m.material.opacity > 0;
      m.position.set(club.x, .004, club.z);
      m.rotation.set(-Math.PI / 2, 0, -Math.atan2(dz, dx), 'YXZ');
      m.scale.set(.62 + 1.57 * Math.hypot(dx, dz), .68, 1);
    });
    if (ombraCurta) {
      const { position: sol, target } = gs.sun;
      direccio.set(target.position.x - sol.x, target.position.z - sol.z).setLength(.27);
    }
    pins.forEach((p, i) => {
      const m = blobs[i];
      m.visible = !!p;
      if (!p) return;
      const up = 1 - 2 * (p.q.x * p.q.x + p.q.z * p.q.z);
      if (ombraCurta || vilanova) {
        const { x, y, z, w } = p.q;
        const dx = 2 * (x * y - z * w),
          dz = 2 * (y * z + x * w);
        if (ombraCurta) {
          // Projectem la base i el centre del cap. En tombar-se, l'ombra segueix tot el cos.
          const sx = .4775 * (dx + up * direccio.x), sz = .4775 * (dz + up * direccio.y);
          const aire = Math.max(0, p.y + Math.min(0, .4775 * up) - .045);
          m.position.set(p.x + p.y * direccio.x + sx / 2, .004, p.z + p.y * direccio.y + sz / 2);
          m.rotation.set(-Math.PI / 2, 0, -Math.atan2(sz, sx), 'YXZ');
          m.scale.set((.14 + Math.hypot(sx, sz)) / .17, .87, 1);
          m.material.opacity = (.26 + .43 * gs.sun.shadow.intensity) * Math.max(0, 1 - aire * 4);
          m.visible = m.material.opacity > 0;
          return;
        }
        const length = Math.hypot(dx, dz);
        m.position.set(p.x + dx * 0.23, 0.004, p.z + dz * 0.23);
        m.rotation.set(-Math.PI / 2, 0, -Math.atan2(dz, dx), 'YXZ');
        m.scale.set(1 + length * 3.1, 1, 1);
        m.material.opacity = 0.8 * Math.max(0, 1 - Math.max(0, p.y + 0.23 * up - 0.045) * length * 7);
        return;
      }
      m.position.set(p.x, 0.004, p.z);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.55 * Math.max(0, up) * Math.max(0, 1 - p.y * 8);
    });
  };

  polsSaulo(gs);

  // ---- Entorn modelat de l'escenari ----
  let actualitza;
  if (entorn) {
    const [panorama, bark, leaves, twig] = entorn;
    const { arbres } = await import('./arbres');
    let llavor = 431;
    arbres(
      scene,
      () => (llavor = (llavor * 16807) % 2147483647) / 2147483647,
      { bark, leaves, twig },
      quality === 'baixa',
    );
    const { atmosfera } = await import('./cel-vilanova');
    const { buildVilanova } = await import('./escenari-vilanova');
    const focus = await buildVilanova(scene, {
      fusta: wD,
      pinGeo: gs.pinGeo,
      pinMat: pinMats[2],
      ringMat: gs.ringMat,
      ringGeo: gs.ringGeo,
      quality,
    });
    actualitza = atmosfera(gs, groundMat, focus, quality === 'baixa', panorama);
  }

  // ---- Postprocessat de càmera ----
  if (quality === 'alta') {
    gs.post = new CameraPost(vilanova);
    const size = renderer.getSize(new THREE.Vector2());
    gs.post.resize(size.x, size.y, renderer.getPixelRatio());
  }
  return actualitza;
}
