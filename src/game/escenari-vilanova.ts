// Entorn modelat de la pista de Vilanova i la Geltrú, a partir de les fotos de referència:
// camp ample amb diverses pistes, tanca baixa verda amb xarxa i plaques numerades, fanals galvanitzats
// dins del camp, pèrgola al fons i rètol "Bitlles Catalanes". Tot és decorat: no té física.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import entornUrl from '../../models/entorn.glb?url';
import { detall } from './materials-pbr';
import { parcVilanova, type MapesPbr } from './parc-vilanova';
import { PIN_LAYOUT } from './constants';

type Ctx = {
  fusta: MapesPbr;
  herba: MapesPbr;
  pinGeo: THREE.BufferGeometry;
  pinMat: THREE.Material;
  ringMat: THREE.Material;
  ringGeo: THREE.BufferGeometry;
  quality: 'alta' | 'baixa';
};

// Els projectors del model i els cons de llum comparteixen posició i punt de mira.
export const projectors = [
  [-3.3, -1.6, 1.4], [3.3, -1.6, 1.4],
  [-3.3, 7, 4.1], [3.3, 7.5, 4.1],
] as const;

const FENCE_GREEN = 0x115439;
const GALV = 0xb9bcbd;

/** Mata baixa amb fulles corbades i més fosques al peu. L'origen toca el sauló. */
function mataHerba() {
  const pts: number[] = [], colors: number[] = [], index: number[] = [];
  for (let i = 0; i < 7; i++) {
    const angle = i * 2.4, x = Math.cos(angle), z = Math.sin(angle);
    const alt = 1 - i * .095, obertura = .2 + i * .085;
    for (const [d, h, ample, llum] of [[.06, 0, .08, .28], [obertura * .46, .74 * alt, .05, .76]]) {
      for (const s of [-1, 1]) {
        pts.push(x * d - z * ample * s, h, z * d + x * ample * s);
        colors.push(llum, llum, llum);
      }
    }
    pts.push(x * obertura, alt, z * obertura);
    colors.push(1, .95, .82);
    const k = i * 5;
    index.push(k, k + 1, k + 3, k, k + 3, k + 2, k + 2, k + 3, k + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Textura de malla per a la xarxa verda de la tanca. */
function meshAlpha(rombes = false): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = '#000';
  x.fillRect(0, 0, 128, 128);
  x.strokeStyle = '#fff';
  x.lineWidth = rombes ? 1.25 : 1.85;
  x.beginPath();
  if (rombes) {
    for (let i = -128; i <= 128; i += 32) {
      x.moveTo(i, 0); x.lineTo(i + 128, 128);
      x.moveTo(i, 128); x.lineTo(i + 128, 0);
    }
  } else {
    for (let i = 0; i <= 128; i += 32) {
      x.moveTo(i, 0); x.lineTo(i, 128);
      x.moveTo(0, i); x.lineTo(128, i);
    }
  }
  x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function textTexture(lines: { text: string; font: string; color: string }[], w: number, h: number, bg: string): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d')!;
  x.fillStyle = bg;
  x.fillRect(0, 0, w, h);
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  lines.forEach((l, i) => {
    x.font = l.font;
    x.fillStyle = l.color;
    x.fillText(l.text, w / 2, (h / (lines.length + 1)) * (i + 1));
  });
  if (lines[0].text.includes('B i t')) {
    x.fillStyle='#be1740';
    x.beginPath();
    x.moveTo(98,13); x.bezierCurveTo(68,34,10,6,52,96);
    x.bezierCurveTo(43,43,91,67,98,13); x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export async function buildVilanova(scene: THREE.Scene, ctx: Ctx) {
  const { scene: tanca } = await new GLTFLoader().loadAsync(entornUrl);
  const geometry = (name: string) => {
    const obj = tanca.getObjectByName(name);
    if (!(obj instanceof THREE.Mesh)) throw new Error(`Falta la peça ${name} a entorn.glb`);
    return obj.geometry as THREE.BufferGeometry;
  };
  const root = new THREE.Group();
  root.name = 'vilanova';
  scene.add(root);
  // Tot el decorat és PBR amb normal i rugositat. La pintura és dielèctrica i el galvanitzat, metall de debò.
  const pintat = (color: number, roughness = 0.55) => detall(new THREE.MeshStandardMaterial({ color, roughness }), 'pintura', 1.7, .3, .45, .3);
  const green = detall(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5 }), 'pintura', 2.4, .3, .5, .3);
  const galv = detall(new THREE.MeshStandardMaterial({ color: GALV, roughness: .46, metalness: .92 }), 'galvanitzat', 1.9, .1, .3, .2);
  const shadowy = <T extends THREE.Object3D>(o: T) => { o.castShadow = true; o.receiveShadow = true; return o; };

  // ---- Camp: x de -7 a 7, z de -5,5 (fons) a 16 (darrere del tirador) ----
  const X0 = -7, X1 = 7, ZF = -5.5, ZB = 16;
  // Herba seca i verda al peu exterior de la tanca. Una sola crida de dibuix.
  const brins = new THREE.InstancedMesh(
    mataHerba(), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .8 }),
    ctx.quality === 'alta' ? 195 : 85,
  );
  let llavor = 23;
  const atzar = () => (llavor = llavor * 16807 % 2147483647) / 2147483647;
  const bri = new THREE.Object3D();
  const to = new THREE.Color();
  let centre = 0;
  for (let i = 0; i < brins.count; i++) {
    if (i % 5 === 0) centre = X0 + atzar() * (X1 - X0);
    const alt = .035 + .078 * atzar() ** 2;
    bri.rotation.set(0, atzar() * Math.PI * 2, 0);
    bri.position.set(centre + atzar() * .46 - .23, -.004, ZF - .045 - atzar() * .135);
    bri.scale.set(alt * 1.24, alt, alt);
    bri.updateMatrix();
    brins.setMatrixAt(i, bri.matrix);
    brins.setColorAt(i, to.setHex(0x5e642e).lerp(new THREE.Color(0xa58b54), atzar() ** 2));
  }
  brins.receiveShadow = true;
  root.add(brins);

  // ---- Tanca de Blender: repetim els muntants i el passamà de metre amb dues crides ----
  const fenceH = 1.32;
  const posts: THREE.Vector3[] = [];
  for (let x = X0; x <= X1; x += 2) for (const z of [ZF, ZB]) posts.push(new THREE.Vector3(x, 0, z));
  for (let z = ZF + 2; z < ZB; z += 2) for (const x of [X0, X1]) posts.push(new THREE.Vector3(x, 0, z));
  const postInst = new THREE.InstancedMesh(geometry('Muntant'), green, posts.length);
  posts.forEach((p, i) => postInst.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
  root.add(shadowy(postInst));
  const rail = new THREE.InstancedMesh(geometry('Passama'), green, 4);
  const netMat = new THREE.MeshStandardMaterial({
    color: FENCE_GREEN, alphaMap: meshAlpha(true), transparent: true, side: THREE.DoubleSide,
    roughness: .83, depthWrite: false, opacity: .8, forceSinglePass: true,
  });
  const sides = [[X1 - X0, 0, ZF, 0], [X1 - X0, 0, ZB, 0],
    [ZB - ZF, X0, (ZF + ZB) / 2, Math.PI / 2], [ZB - ZF, X1, (ZF + ZB) / 2, Math.PI / 2]];
  sides.forEach(([len, x, z, angle], i) => {
    const transform = new THREE.Matrix4().makeRotationY(angle);
    rail.setMatrixAt(i, transform.scale(new THREE.Vector3(len, 1, 1)).setPosition(x, fenceH, z));
    const mesh = new THREE.PlaneGeometry(len, fenceH - .07);
    // Escala constant als quatre costats per compartir un sol material i una textura.
    const uv = mesh.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * len * 2.8, uv.getY(j) * 3.5);
    const net = new THREE.Mesh(mesh, netMat);
    net.position.set(x, fenceH / 2, z);
    net.rotation.y = angle;
    root.add(net);
  });
  root.add(shadowy(rail));

  const xarxa = new THREE.PlaneGeometry(13,.96,100,10);
  const pos=xarxa.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i), y=pos.getY(i)+.48;
    const panxa=Math.sin((x+6.5)*Math.PI/3.25)**2;
    pos.setXYZ(i,x,y*(1-.12*panxa)+.01,.32*(1-y)**2+.12*panxa);
  }
  xarxa.computeVertexNormals();
  const teixit=meshAlpha();
  teixit.repeat.set(48,3.55);
  const proteccio=new THREE.Mesh(xarxa,new THREE.MeshStandardMaterial({
    color:0x346b55,alphaMap:teixit,side:THREE.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
  }));
  proteccio.position.z=ZF+.33;
  root.add(proteccio);
  for(const x of [-6.5,-3.25,3.25,6.5]){
    const pal=shadowy(new THREE.Mesh(new THREE.CylinderGeometry(.035,.044,1,16),pintat(0xf4d45a)));
    pal.position.set(x,.5,ZF+.32);
    root.add(pal);
  }
  parcVilanova(root,textTexture([{text:'XURRERIA',font:'bold 104px Georgia, serif',color:'#e4b86e'}],1024,128,'#1b1715'),ctx.fusta,ctx.herba,galv,ctx.quality==='baixa');

  // ---- Plaques numerades a la tanca del fons, una per pista ----
  const lanes = [-4.4, -2.2, 0, 2.2, 4.4];
  const plates = new THREE.Mesh(geometry('Plaques'), detall(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42 }), 'pintura', 3.4, .2, .45, .16));
  plates.position.z = ZF;
  root.add(shadowy(plates));

  // ---- Rètol "Bitlles Catalanes" penjat a la tanca ----
  const signTex = textTexture([{ text: ' B i t l l e s   C a t a l a n e s', font: 'bold 78px Georgia, serif', color: '#304238' }], 1280, 112, '#e1d8bc');
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.34, .215), detall(new THREE.MeshStandardMaterial({ map: signTex, roughness: .7 }), 'pintura', 2.6, .3, .4, .22));
  sign.position.set(2.2, .4, ZF + .49);
  root.add(sign);

  // ---- Fanals galvanitzats dins del camp, amb dos projectors ----
  const poleGeo = new THREE.CylinderGeometry(0.07, 0.1, 8, 24);
  const lampGeo = new THREE.BoxGeometry(0.42, 0.28, 0.16);
  const lampMat = pintat(0x3c3f42, 0.45);
  const focus=new THREE.MeshStandardMaterial({color:0xd0cdc0,roughness:.12});
  for (const [x, z, desti] of projectors) {
    const pole = shadowy(new THREE.Mesh(poleGeo, galv));
    pole.position.set(x, 4, z);
    root.add(pole);
    const barra=shadowy(new THREE.Mesh(new THREE.BoxGeometry(1.02,.06,.09),galv));
    barra.position.set(x,7.92,z);
    root.add(barra);
    for (const dx of [-0.25, 0.25]) {
      const lamp = shadowy(new THREE.Mesh(lampGeo, lampMat));
      lamp.position.set(x + dx, 8.05, z);
      lamp.lookAt(x * 0.65 + dx, 0, desti);
      const vidre=new THREE.Mesh(new THREE.BoxGeometry(.37,.23,.012),focus);
      vidre.position.z=.086;
      lamp.add(vidre);
      root.add(lamp);
    }
  }

  // ---- Pèrgola al fons, darrere la tanca ----
  const pergola = new THREE.Group();
  const pz = ZF - 2.35, plen = 18, pd = 3.6, ph = 3.7;
  const dark = pintat(0x4a4d50, 0.5);
  for (let x = -plen / 2; x <= plen / 2 + 0.01; x += 4.5) for (const z of [pz - pd / 2, pz + pd / 2]) {
    const p = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(.058,.058,ph,16), galv));
    p.position.set(x, ph / 2, z);
    pergola.add(p);
  }
  const slats = new THREE.InstancedMesh(new THREE.BoxGeometry(plen, 0.04, 0.09), dark, 22);
  for (let i = 0; i < 22; i++) slats.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, ph + 0.05, pz - pd / 2 + (i / 21) * pd));
  pergola.add(shadowy(slats));
  for(const dz of [-pd/2,pd/2]){
    const biga=shadowy(new THREE.Mesh(new THREE.BoxGeometry(plen,.16,.12),galv));
    biga.position.set(0,ph,pz+dz);
    pergola.add(biga);
  }
  root.add(pergola);

  // ---- Pistes del costat amb jocs de bitlles (decorat) ----
  const yellow = ctx.pinGeo;
  const blue = yellow.clone();
  const { position, color } = blue.attributes;
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) > .427) color.setXYZ(i, .15, .55, 2.4);
  }
  const setOfPins = (cx: number, knocked: boolean, geo: THREE.BufferGeometry, seed: number) => {
    let r = seed;
    const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    PIN_LAYOUT.forEach(([x, z], i) => {
      const g = new THREE.Group();
      g.add(shadowy(new THREE.Mesh(geo, ctx.pinMat)), shadowy(new THREE.Mesh(ctx.ringGeo, ctx.ringMat)));
      g.position.set(cx + x, 0, z);
      if (knocked && i !== 4) {
        g.position.set(cx + x + (rnd() - 0.5) * 0.6, 0.045, z + (rnd() - 0.5) * 0.5 - 0.2);
        g.rotation.set(Math.PI / 2, 0, rnd() * Math.PI * 2, 'YXZ');
      }
      root.add(g);
    });
  };
  setOfPins(-2.2, false, blue, 11);
  setOfPins(2.2, true, yellow, 23);
  if (ctx.quality === 'alta') { setOfPins(-4.4, true, blue, 37); setOfPins(4.4, false, yellow, 41); }

  // Cordills i barres blanques de les pistes del costat.
  const string = pintat(0x3b3a36, 0.9);
  for (const cx of lanes) {
    if (cx === 0) continue;
    for (const ex of [-1, 1]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.004, 16.5), string);
      s.position.set(cx + ex, 0.002, 16.5 / 2 - 3);
      root.add(s);
    }
  }
  return focus;
}
