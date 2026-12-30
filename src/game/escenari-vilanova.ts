// Pista de Vilanova i la Geltrú, modelada a partir de les fotos del camp: 15 pistes de 2 m, tanca verda de tub
// quadrat amb plaques de plantilla, xarxa de nusos, barres de formigó, cordills i fanals amb el plafó municipal.
// Tot és decorat: no té física.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { atzar } from './arbres';
import { detall } from './materials-pbr';
import { parcVilanova, type MapesPbr } from './parc-vilanova';
import { PIN_LAYOUT, PIN_SPACING } from './constants';
import { BARRES, CAMP, PISTA_NOSTRA, PISTES } from './terra-vilanova';

export type Fotos = { barra: THREE.Texture; plafo: THREE.Texture; pancarta: THREE.Texture; plaques: THREE.Texture; taulons: THREE.Texture };
type Ctx = {
  fusta: MapesPbr;
  fotos: Fotos;
  clubGeo: THREE.BufferGeometry;
  pinGeo: THREE.BufferGeometry;
  pinMat: THREE.Material;
  ringMat: THREE.Material;
  ringGeo: THREE.BufferGeometry;
  quality: 'alta' | 'baixa';
};

// Els projectors del model i els cons de llum comparteixen posició i punt de mira: [x, z, z on miren].
// Els dos primers il·luminen la plantada.
export const projectors = [
  [-5, 3.3, .4], [5, 3.3, .4],
  [-5, 9.4, 7.5], [5, 9.4, 7.5],
] as const;

const VERD = 0x0d5a3c, GALV = 0x9fa3a5;
const { x0: X0, x1: X1, zf: ZF, zb: ZB } = CAMP;
const PANELL = 3, PORTA = X0 + 5 * PANELL, ALT = 1.24, BAIX = .24;

type Caixa = [w: number, h: number, d: number, x: number, y: number, z: number];

function llenç(w: number, h: number, pinta: (x: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  pinta(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 16;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Dos barrots verticals per repetició: alfa i relleu cilíndric. */
function texturaBarrots() {
  const perfil = (f: (d: number) => string) => (x: CanvasRenderingContext2D) => {
    for (let i = 0; i < 128; i++) { x.fillStyle = f(((i % 64) - 31.5) / 3.6); x.fillRect(i, 0, 1, 4); }
  };
  return {
    alfa: llenç(128, 4, perfil((d) => { const a = Math.round(255 * Math.min(1, Math.max(0, 1.45 - Math.abs(d)))); return `rgb(${a},${a},${a})`; }), false),
    normal: llenç(128, 4, perfil((d) => { const n = Math.max(-1, Math.min(1, d)) * .92; return `rgb(${127.5 + 127.5 * n},128,${127.5 + 127.5 * Math.sqrt(1 - n * n)})`; }), false),
  };
}

/** Xarxa de nusos: malla quadrada de corda trenada, una mica estirada. */
function texturaXarxa() {
  const N = 4, C = 64, r = atzar(61);
  const nus = Array.from({ length: N * N }, () => [(r() - .5) * 11, (r() - .5) * 11]);
  const p = (i: number, j: number) => { const n = nus[((j + N) % N) * N + (i + N) % N]; return [i * C + C / 2 + n[0], j * C + C / 2 + n[1]]; };
  const dibuixa = (corda: string, clar: string | null, node: string) => (x: CanvasRenderingContext2D) => {
    x.fillStyle = '#000';
    x.fillRect(0, 0, N * C, N * C);
    x.lineCap = 'round';
    for (const [ample, color] of [[8.5, corda], [3.4, clar]] as const) {
      if (!color) continue;
      x.strokeStyle = color;
      x.lineWidth = ample;
      for (let j = -1; j <= N; j++) for (let i = -1; i <= N; i++) {
        const [a, b] = p(i, j);
        // Els punts envolten la rajola: calculem el veí amb el seu desplaçament real.
        for (const [di, dj] of [[1, 0], [0, 1]]) {
          const [c, d] = p(i + di, j + dj);
          x.beginPath();
          x.moveTo(a, b);
          x.quadraticCurveTo((a + c) / 2 + dj * 2, (b + d) / 2 + di * 3, c, d);
          x.stroke();
        }
      }
    }
    x.fillStyle = node;
    for (let j = -1; j <= N; j++) for (let i = -1; i <= N; i++) { const [a, b] = p(i, j); x.beginPath(); x.ellipse(a, b, 8, 6, .6, 0, 7); x.fill(); }
  };
  return { alfa: llenç(N * C, N * C, dibuixa('#fff', null, '#fff'), false), color: llenç(N * C, N * C, dibuixa('#8fa39a', '#fff', '#d8e6df')) };
}

/** Mata d'herba: fulles corbades que surten d'un sol peu. */
export function mata(llavor: number, fulles: number) {
  const r = atzar(llavor), pos: number[] = [], nor: number[] = [], col: number[] = [], ind: number[] = [];
  for (let i = 0; i < fulles; i++) {
    const a = i * 2.4 + r(), cx = Math.cos(a), cz = Math.sin(a), alt = .45 + .55 * r(), obre = .15 + r() * .75, ample = .022 + r() * .02;
    const k = pos.length / 3, sec = r() < .18;
    for (let j = 0; j <= 3; j++) {
      const t = j / 3, d = .05 + obre * t * t, h = alt * (t - .32 * t * t * obre), w = ample * (1 - t) ** .7;
      for (const s of [-1, 1]) {
        pos.push(cx * d - cz * w * s, h, cz * d + cx * w * s);
        nor.push(cx * -.35, .9, cz * -.35);
        const l = .35 + .75 * t;
        col.push(l * (sec ? 1.5 : 1), l * (sec ? 1.05 : 1), l * (sec ? .8 : 1));
      }
      if (j) ind.push(k + j * 2 - 2, k + j * 2 - 1, k + j * 2, k + j * 2 - 1, k + j * 2 + 1, k + j * 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(ind);
  return g;
}

/** Uneix geometries que no comparteixen tots els atributs. */
export const uneix = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs.map((g) => {
  const n = g.index ? g.toNonIndexed() : g;
  for (const nom of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(nom)) n.deleteAttribute(nom);
  return n;
}));

/** Construeix el decorat i retorna el material dels focus i els objectes que fan ombra llarga. */
export function buildVilanova(scene: THREE.Scene, ctx: Ctx) {
  const alta = ctx.quality === 'alta';
  const root = new THREE.Group();
  root.name = 'vilanova';
  scene.add(root);
  const r = atzar(1435);
  const pintat = (color: number, roughness = .5, to = .3) => detall(new THREE.MeshStandardMaterial({ color, roughness }), 'pintura', 1.7, .3, .45, to);
  const verd = detall(new THREE.MeshStandardMaterial({ color: VERD, roughness: .42 }), 'pintura', 2.1, .16, .4, .22);
  const galv = detall(new THREE.MeshStandardMaterial({ color: GALV, roughness: .5, metalness: .75 }), 'galvanitzat', 2.4, .08, .3, .3);
  const ombreja = <T extends THREE.Object3D>(o: T) => { o.castShadow = true; o.receiveShadow = true; return o; };
  const caixa = ([w, h, d, x, y, z]: Caixa, radi = .004) =>
    (alta && Math.min(w, h, d) > radi * 2.5 ? new RoundedBoxGeometry(w, h, d, 1, radi) : new THREE.BoxGeometry(w, h, d)).translate(x, y, z);

  // ---- Tanca: panells de 3 m amb bastidor de tub quadrat, dos filferros i barrots cada 5 cm ----
  const marc: THREE.BufferGeometry[] = [], barrots: THREE.BufferGeometry[] = [];
  const costats: [x: number, z: number, gir: number, n: number][] = [
    [X0, ZF, 0, (X1 - X0) / PANELL], [X0, ZB, 0, (X1 - X0) / PANELL],
    [X0, ZB, Math.PI / 2, (ZB - ZF) / PANELL], [X1, ZB, Math.PI / 2, (ZB - ZF) / PANELL],
  ];
  const { alfa, normal } = texturaBarrots();
  const varetes: THREE.Matrix4[] = [];
  costats.forEach(([x, z, gir, n], costat) => {
    const m = new THREE.Matrix4().makeRotationY(gir).setPosition(x, 0, z);
    const posa = (c: Caixa) => marc.push(caixa(c).applyMatrix4(m));
    // El costat girat ja té el muntant de la cantonada.
    for (let i = costat > 1 ? 1 : 0; i <= n - (costat > 1 ? 1 : 0); i++) posa([.06, ALT + .05, .06, i * PANELL, (ALT + .05) / 2, 0]);
    for (let i = 0; i < n; i++) {
      const a = i * PANELL + .045, b = (i + 1) * PANELL - .045, mig = (a + b) / 2, l = b - a;
      const y = ALT - .03 + (r() - .5) * .012;
      posa([l, .06, .045, mig, y, 0]);
      posa([l, .05, .045, mig, BAIX, 0]);
      for (const p of [a + .022, b - .022]) posa([.04, y - BAIX - .05, .045, p, (y + BAIX) / 2, 0]);
      for (const t of [.36, .69]) posa([l - .08, .006, .006, mig, BAIX + (y - BAIX) * t, .004]);
      const h = y - BAIX - .05, g = new THREE.PlaneGeometry(l - .08, h).translate(mig, (y + BAIX) / 2, 0);
      const uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * (l - .08) / .1);
      barrots.push(g.applyMatrix4(m));
      // Només fan ombra els barrots que cauen dins del mapa del sol.
      if (alta) for (let k = 0; k < (l - .08) / .05; k++) {
        const v = new THREE.Matrix4().makeScale(1, h, 1).setPosition(a + .065 + k * .05, (y + BAIX) / 2, 0).premultiply(m);
        if (Math.abs(v.elements[12]) < 13) varetes.push(v);
      }
    }
  });
  // Porta del costat de tir. El panell fa de fulla, amb tirant, frontisses i passador.
  marc.push(caixa([Math.hypot(2.8, .88), .04, .025, 0, 0, 0])
    .rotateZ(Math.atan2(.88, 2.8)).translate(PORTA + PANELL / 2, .72, ZB - .036));
  const ferratges = [.32, 1.12].map(y => new THREE.CylinderGeometry(.026, .026, .15, 10).translate(PORTA + .04, y, ZB - .034));
  root.add(ombreja(new THREE.Mesh(uneix([...ferratges,
    caixa([.28, .026, .034, PORTA + PANELL - .07, .88, ZB - .05]),
    caixa([.09, .16, .025, PORTA + PANELL - .1, .88, ZB - .03]),
  ]), galv)));
  const bastidor = ombreja(new THREE.Mesh(uneix(marc), verd));
  root.add(bastidor);
  const matBarrots = new THREE.MeshStandardMaterial({
    color: VERD, roughness: .4, alphaMap: alfa, normalMap: normal, transparent: true, side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true,
  });
  const reixa = new THREE.Mesh(uneix(barrots), matBarrots);
  reixa.renderOrder = 1;
  reixa.userData.senseOmbra = true;
  root.add(reixa);
  if (varetes.length) {
    // Invisibles: només existeixen per al mapa d'ombres.
    const v = new THREE.InstancedMesh(new THREE.BoxGeometry(.006, 1, .006), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), varetes.length);
    varetes.forEach((m, i) => v.setMatrixAt(i, m));
    v.castShadow = true;
    root.add(v);
  }

  // Sòcol de formigó a tres costats i travesses de fusta al fons.
  const formigo = pintat(0xa39480, .92, .5);
  const socol: THREE.BufferGeometry[] = [];
  for (let x = X0; x < X1; x += PANELL) if (x !== PORTA) socol.push(caixa([PANELL - .012, .21, .17, x + PANELL / 2, .09, ZB], .01));
  for (let z = ZF; z < ZB; z += PANELL) for (const x of [X0, X1]) socol.push(caixa([.17, .21, PANELL - .012, x, .09, z + PANELL / 2], .01));
  root.add(ombreja(new THREE.Mesh(uneix(socol), formigo)));
  const travesses: THREE.BufferGeometry[] = [];
  for (let x = X0 + .1; x < X1 - .3; x += 2.45) {
    const g = new THREE.BoxGeometry(2.4, .17, .21, 1, 1, 1), uv = g.attributes.uv, d = r();
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * .16 + d, uv.getX(i) * 1.6 + d * 3);
    travesses.push(g.rotateY((r() - .5) * .012).rotateX((r() - .5) * .08).translate(x + 1.2, .055 + r() * .02, ZF - .02));
  }
  const fusta = new THREE.MeshStandardMaterial({ ...ctx.fusta, color: 0x6f7f86, roughness: 1, normalScale: new THREE.Vector2(1.6, 1.6) });
  root.add(ombreja(new THREE.Mesh(uneix(travesses), fusta)));

  // ---- Plaques numerades, lligades amb filferro a la part alta de cada pista ----
  const plaques: THREE.BufferGeometry[] = [], lligams: THREE.BufferGeometry[] = [];
  const forma = new THREE.Shape(), W = .15, H = .165, R = .022;
  forma.moveTo(-W + R, -H).lineTo(W - R, -H).quadraticCurveTo(W, -H, W, -H + R).lineTo(W, H - R).quadraticCurveTo(W, H, W - R, H)
    .lineTo(-W + R, H).quadraticCurveTo(-W, H, -W, H - R).lineTo(-W, -H + R).quadraticCurveTo(-W, -H, -W + R, -H);
  for (let n = 1; n <= PISTES; n++) {
    const g = new THREE.ExtrudeGeometry(forma, { depth: .003, bevelEnabled: false, curveSegments: 5 });
    const { position: p, uv } = g.attributes, c = (n - 1) % 4, f = Math.floor((n - 1) / 4);
    for (let i = 0; i < p.count; i++) uv.setXY(i, (c + .5 + p.getX(i) / (H * 2.04)) / 4, 1 - (f + .5 - p.getY(i) / (H * 2.04)) / 4);
    const x = (n - PISTA_NOSTRA) * 2 + (r() - .5) * .16, y = ALT - .245 + (r() - .5) * .03, gir = (r() - .5) * .035;
    plaques.push(g.rotateZ(gir).rotateX(-.03).translate(x, y, ZF + .03));
    for (const [dx, dy] of [[-.1, .17], [.1, .17], [-.155, -.03], [.155, -.03]]) lligams.push(new THREE.TorusGeometry(.011, .0014, 4, 8).rotateY(1.2).translate(x + dx, y + dy, ZF + .032));
  }
  const matPlaques = detall(new THREE.MeshStandardMaterial({ map: ctx.fotos.plaques, roughness: .38 }), 'pintura', 3.4, .12, .4, .1);
  root.add(ombreja(new THREE.Mesh(uneix(plaques), matPlaques)));
  root.add(new THREE.Mesh(uneix(lligams), galv));

  // ---- Xarxa de protecció: penja de la tanca i, a trams, de pals plantats una mica endavant ----
  const F = ZF + .06, E = ZF + 1.05;
  const recorregut: [x: number, z: number, pal: boolean][] = [[X0 + .3, F, false], [-9.3, F, false], [-8.1, E, true], [-4.6, E + .1, true], [-3.5, F, false], [4.3, F, false], [5.2, E, true], [8.9, E - .1, true], [9.9, F, false], [X1 - .3, F, false]];
  const xPos: number[] = [], xUv: number[] = [], xInd: number[] = [], corda: THREE.Vector3[] = [], FILES = 9;
  let s = 0, col = 0;
  recorregut.slice(0, -1).forEach(([ax, az, ap], i) => {
    const [bx, bz, bp] = recorregut[i + 1], llarg = Math.hypot(bx - ax, bz - az);
    // Contra la tanca hi ha un lligam cada metre escàs; entre pals, només als extrems.
    const trams = ap || bp ? 1 : Math.round(llarg / .98), passos = Math.max(4, Math.round(llarg / .09));
    const nx = -(bz - az) / llarg, nz = (bx - ax) / llarg;
    for (let k = i ? 1 : 0; k <= passos; k++) {
      const t = k / passos, u = (t * trams) % 1, penja = Math.sin(Math.PI * u) ** .8 * (trams === 1 ? .13 : .075);
      const altPal = .84, a = ap ? altPal : .73, b = bp ? altPal : .73;
      const dalt = a + (b - a) * t - penja + .012 * Math.sin(s * 5.1);
      for (let j = 0; j <= FILES; j++) {
        const v = j / FILES, cau = (1 - v) ** 2;
        const surt = cau * (.17 + .09 * Math.sin(s * 2.3) + .05 * Math.sin(s * 6.7 + 1)) + .035 * Math.sin(s * 9 + v * 4) * (1 - v) * v * 3 + .02;
        xPos.push(ax + (bx - ax) * t + nx * surt, Math.max(.006, dalt * v), az + (bz - az) * t + nz * surt);
        xUv.push(s / .22 + .06 * Math.sin(v * 5 + s), v * 3.7 + .1 * Math.sin(s * 3));
      }
      corda.push(new THREE.Vector3(ax + (bx - ax) * t + nx * .02, dalt, az + (bz - az) * t + nz * .02));
      if (col) for (let j = 0; j < FILES; j++) { const q = (col - 1) * (FILES + 1) + j, w = q + FILES + 1; xInd.push(q, w, q + 1, q + 1, w, w + 1); }
      col++;
      s += llarg / passos;
    }
  });
  const gx = new THREE.BufferGeometry();
  gx.setAttribute('position', new THREE.Float32BufferAttribute(xPos, 3));
  gx.setAttribute('uv', new THREE.Float32BufferAttribute(xUv, 2));
  gx.setIndex(xInd);
  gx.computeVertexNormals();
  const tx = texturaXarxa();
  const matXarxa = new THREE.MeshStandardMaterial({
    color: 0x2bb087, map: tx.color, alphaMap: tx.alfa, transparent: true, side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true, roughness: .6,
  });
  const xarxa = new THREE.Mesh(gx, matXarxa);
  xarxa.renderOrder = 3;
  xarxa.receiveShadow = true;
  root.add(xarxa);
  const plastic = new THREE.MeshStandardMaterial({ color: 0x177457, roughness: .55 });
  const cord = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(corda), corda.length * 2, .0055, 4), plastic);
  cord.castShadow = true;
  root.add(cord);
  // Pals de fusta pintats de groc verdós, escrostonats, amb brides negres.
  const pals: THREE.BufferGeometry[] = [], brides: THREE.BufferGeometry[] = [];
  for (const [x, z, pal] of recorregut) if (pal) {
    const g = new THREE.CylinderGeometry(.041, .046, .98, 14, 6), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + .006 * Math.sin(p.getY(i) * 9 + x));
    g.computeVertexNormals();
    pals.push(g.rotateZ((r() - .5) * .05).translate(x, .47, z - .05));
    for (const y of [.2, .52, .83]) brides.push(new THREE.TorusGeometry(.047, .005, 5, 14).rotateX(Math.PI / 2 + (r() - .5) * .3).translate(x, y, z - .05));
  }
  root.add(ombreja(new THREE.Mesh(uneix(pals), pintat(0xb7bd62, .8, .7))));
  root.add(new THREE.Mesh(uneix(brides), new THREE.MeshStandardMaterial({ color: 0x141414, roughness: .5 })));

  // ---- Pancarta del club, amb la panxa entre ullets ----
  const lona = new THREE.PlaneGeometry(3.25, .3, 90, 5), lp = lona.attributes.position;
  for (let i = 0; i < lp.count; i++) {
    const x = lp.getX(i), y = lp.getY(i), u = ((x + 1.625) / 3.25 * 7) % 1, cau = Math.sin(Math.PI * u) * .02;
    lp.setXYZ(i, x, y - cau * (.6 + y) - .02 * Math.cos(x * .95), .02 * Math.sin(x * 5.2) + .012 * Math.sin(x * 13 + y * 9) - .06 * y);
  }
  lona.computeVertexNormals();
  const pancarta = ombreja(new THREE.Mesh(lona, new THREE.MeshStandardMaterial({ map: ctx.fotos.pancarta, roughness: .55, side: THREE.DoubleSide })));
  pancarta.position.set(2.35, .775, ZF + .115);
  root.add(pancarta);

  // ---- Barres de formigó blanc entre pistes, mig enterrades, i cordills ----
  const barres: THREE.BufferGeometry[] = [];
  const barra = (x: number, z0: number, z1: number, gir = 0) => {
    const l = z1 - z0, g = new THREE.CylinderGeometry(.037, .037, l, alta ? 14 : 8, 1), uv = g.attributes.uv;
    const d = r();
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * l * 1.2 + d, uv.getX(i) * .9 + d);
    barres.push(g.rotateX(Math.PI / 2).rotateY(gir + (r() - .5) * .035).translate(x + (r() - .5) * .02, -.010 - r() * .008, (z0 + z1) / 2 + (r() - .5) * .04));
  };
  for (let k = 0; k <= PISTES; k++) {
    const x = (k - PISTA_NOSTRA) * 2 + 1;
    for (const [a, b] of BARRES) barra(x, a, b);
    // Al peu de la plantada, un tros travessat tanca la barra.
    barra(x + .02, -.23, .05, Math.PI / 2);
  }
  const matBarra = new THREE.MeshStandardMaterial({ map: ctx.fotos.barra, roughness: .85, color: 0xf4f0e8 });
  root.add(ombreja(new THREE.Mesh(uneix(barres), matBarra)));
  const cordills: THREE.BufferGeometry[] = [];
  for (let k = 0; k <= PISTES; k++) {
    const x = (k - PISTA_NOSTRA) * 2 + 1;
    cordills.push(new THREE.BoxGeometry(.0045, .004, 13.4).rotateY((r() - .5) * .002).translate(x, .003, 5.4));
  }
  root.add(new THREE.Mesh(uneix(cordills), new THREE.MeshStandardMaterial({ color: 0x9c8f78, roughness: .9 })));

  // ---- Fanals galvanitzats ----
  const tubs: THREE.BufferGeometry[] = [], caixes: THREE.BufferGeometry[] = [], vidres: THREE.BufferGeometry[] = [], negres: THREE.BufferGeometry[] = [];
  const fanal = (x: number, z: number, miraX: number, miraZ: number) => {
    tubs.push(new THREE.CylinderGeometry(.085, .095, 1.28, 28).translate(x, .62, z), new THREE.CylinderGeometry(.052, .082, 7.2, 28).translate(x, 4.86, z),
      new THREE.CylinderGeometry(.092, .097, .035, 28).translate(x, 1.27, z), new THREE.BoxGeometry(.98, .05, .09).translate(x, 8.45, z));
    negres.push(new THREE.TorusGeometry(.091, .006, 5, 24).rotateX(Math.PI / 2 + .1).translate(x, .86, z));
    for (const dx of [-.27, .27]) {
      const o = new THREE.Object3D();
      o.position.set(x + dx, 8.68, z);
      o.lookAt(miraX + dx, 0, miraZ);
      o.updateMatrix();
      const posa = (llista: THREE.BufferGeometry[], c: Caixa) => llista.push(caixa(c, .012).applyMatrix4(o.matrix));
      posa(caixes, [.44, .34, .15, 0, 0, 0]);
      for (const sx of [-.2, .2]) posa(caixes, [.05, .4, .11, sx, .01, 0]);
      for (let k = -4; k <= 4; k++) posa(caixes, [.012, .26, .07, k * .042, 0, -.1]);
      posa(caixes, [.47, .02, .1, 0, -.21, -.02]);
      posa(vidres, [.36, .27, .008, 0, 0, .077]);
    }
  };
  for (const [x, z, desti] of projectors) fanal(x, z, x * .55, desti);
  fanal(-15.6, -9.6, -13, -14);
  fanal(15.5, 3.3, 13, 1);
  fanal(15.5, 9.4, 13, 8);
  const focus = new THREE.MeshStandardMaterial({ color: 0x5d6266, roughness: .1, metalness: .2 });
  root.add(ombreja(new THREE.Mesh(uneix(tubs), galv)), ombreja(new THREE.Mesh(uneix(caixes), pintat(0x24272a, .55))), new THREE.Mesh(uneix(vidres), focus),
    new THREE.Mesh(uneix(negres), new THREE.MeshStandardMaterial({ color: 0x101112, roughness: .6 })));

  // Plafó municipal a cada fanal del camp: per darrere, alumini amb els dos perfils que el subjecten.
  const cara = new THREE.MeshStandardMaterial({ map: ctx.fotos.plafo, roughness: .33, transparent: false });
  const alumini = detall(new THREE.MeshStandardMaterial({ color: 0xaeb4b8, roughness: .5, metalness: .55 }), 'pintura', 2, .1, .3, .2);
  const PW = .56, PH = .63, pr = .035, placa = new THREE.Shape();
  placa.moveTo(-PW / 2 + pr, -PH / 2).lineTo(PW / 2 - pr, -PH / 2).quadraticCurveTo(PW / 2, -PH / 2, PW / 2, -PH / 2 + pr).lineTo(PW / 2, PH / 2 - pr)
    .quadraticCurveTo(PW / 2, PH / 2, PW / 2 - pr, PH / 2).lineTo(-PW / 2 + pr, PH / 2).quadraticCurveTo(-PW / 2, PH / 2, -PW / 2, PH / 2 - pr)
    .lineTo(-PW / 2, -PH / 2 + pr).quadraticCurveTo(-PW / 2, -PH / 2, -PW / 2 + pr, -PH / 2);
  const gCara = new THREE.ShapeGeometry(placa, 6), up = gCara.attributes;
  for (let i = 0; i < up.uv.count; i++) up.uv.setXY(i, .5 + up.position.getX(i) / PW * .992, .5 + up.position.getY(i) / PH * .99);
  const gDors = uneix([new THREE.ExtrudeGeometry(placa, { depth: .022, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -.028), // 6 mm darrere la cara: més a prop, de lluny es barallen.
   
    ...[-.13, .13].map((x) => new THREE.BoxGeometry(.03, .42, .02).translate(x, 0, -.032)), new THREE.BoxGeometry(.28, .028, .02).translate(0, .02, -.04)]);
  projectors.forEach(([x, z], i) => {
    const g = new THREE.Group();
    g.add(ombreja(new THREE.Mesh(gCara, cara)), ombreja(new THREE.Mesh(gDors, alumini)));
    // Com al camp: uns plafons encarats a qui tira i d'altres d'esquena.
    const gir = [.35, -.3, Math.PI + .2, .15][i];
    g.position.set(x + Math.sin(gir) * .115, 2.62, z + Math.cos(gir) * .115);
    g.rotation.set(0, gir, (r() - .5) * .03);
    root.add(g);
  });

  parcVilanova(root, ctx.fusta, ctx.fotos.taulons, galv, !alta);

  // ---- Herba: al peu de la tanca, a les barres, a les franges de fora i alguna mata perduda al camp ----
  const mates: [x: number, z: number, h: number][] = [];
  const cent = (n: number, f: () => [number, number, number]) => { for (let i = 0; i < n; i++) mates.push(f()); };
  const k = alta ? 1 : .35;
  let cx = 0;
  const clapa = (i0: number, i1: number) => { if (r() < .16) cx = i0 + r() * (i1 - i0); return Math.min(i1, Math.max(i0, cx + (r() - .5) * .9)); };
  cent(620 * k, () => [clapa(X0, X1), ZF + (r() < .45 ? .13 + r() * .16 : -.16 - r() * .5), .05 + .15 * r() ** 2]);
  cent(260 * k, () => [X0 + (r() < .4 ? .12 + r() * .15 : -.12 - r() * .7), clapa(ZF, ZB), .05 + .16 * r() ** 2]);
  cent(260 * k, () => [X1 - (r() < .4 ? .12 + r() * .15 : -.12 - r() * .7), clapa(ZF, ZB), .05 + .16 * r() ** 2]);
  cent(420 * k, () => [clapa(X0, X1), ZB + (r() < .2 ? -.12 - r() * .1 : .12 + r() * 1.7), .06 + .17 * r() ** 2]);
  // Molsa i herba arran de les barres, sobretot a la línia de tir.
  cent(230 * k, () => [(Math.floor(r() * 16) - PISTA_NOSTRA) * 2 + 1 + (r() < .5 ? -1 : 1) * (.03 + r() * .05), r() < .6 ? 10.6 + r() * .95 : 7.1 + r() * .95, .02 + .055 * r() ** 2]);
  cent(110 * k, () => [X0 + 1 + r() * (X1 - X0 - 2), 1.8 + r() * 12, .015 + .035 * r() ** 2]);
  const herbes = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .75 });
  const to = new THREE.Color(), o = new THREE.Object3D();
  [mata(3, 16), mata(8, 11), mata(17, 22)].forEach((geo, tipus) => {
    const meves = mates.filter((_, i) => i % 3 === tipus);
    const inst = new THREE.InstancedMesh(geo, herbes, meves.length);
    meves.forEach(([x, z, h], i) => {
      o.position.set(x, -.004, z);
      o.rotation.set(0, r() * 6.28, 0);
      o.scale.set(h * (.9 + r() * .5), h, h * (.9 + r() * .5));
      o.updateMatrix();
      inst.setMatrixAt(i, o.matrix);
      inst.setColorAt(i, to.setHex(0x6f8a2c).lerp(new THREE.Color(r() < .3 ? 0xb9a557 : 0x4f7024), r()));
    });
    inst.castShadow = alta;
    inst.receiveShadow = true;
    inst.userData.senseOmbra = true;
    root.add(inst);
  });
  // Fulles seques arrossegades pel vent contra la tanca.
  const seques = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 5).scale(1, .55, 1), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .8 }), alta ? 240 : 80);
  for (let i = 0; i < seques.count; i++) {
    const fora = r() < .7;
    o.position.set(X0 + r() * (X1 - X0), .008, fora ? (r() < .5 ? ZF - .1 - r() * .8 : ZF + .15 + r() * .5) : ZF + r() * 20);
    o.rotation.set(-Math.PI / 2 + (r() - .5) * .7, (r() - .5) * .6, r() * 6.28);
    o.scale.setScalar(.014 + r() * .02);
    o.updateMatrix();
    seques.setMatrixAt(i, o.matrix);
    seques.setColorAt(i, to.setHex([0x6b4023, 0x8a5a2c, 0x4e3220, 0x9c7440][i % 4]));
  }
  seques.receiveShadow = true;
  seques.userData.senseOmbra = true;
  root.add(seques);

  // ---- Jocs de bitlles (groc i blau) i material de plantada repartit per la pista ----
  const groc = ctx.pinGeo, blau = groc.clone();
  const { position, color } = blau.attributes;
  for (let i = 0; i < position.count; i++) if (position.getY(i) > .427) color.setXYZ(i, .15, .55, 2.4);

  const equip = new THREE.Group();
  equip.name = 'material-de-plantada';
  equip.position.y = .001;
  root.add(equip);
  const taulo = (c: Caixa) => caixa(c, .002);
  // Forats passants. La plantilla solta conserva les dues fileres reglamentàries.
  const perforada = (ample: number, fons: number, forats: number[][]) => {
    const a = ample / 2, b = fons / 2;
    const forma = new THREE.Shape();
    forma.moveTo(-a, -b).lineTo(-a, b).lineTo(a, b).lineTo(a, -b).closePath();
    for (const [x, z, radi] of forats) {
      const forat = new THREE.Path();
      forat.absarc(x, -z, radi, 0, Math.PI * 2, false);
      forma.holes.push(forat);
    }
    return new THREE.ExtrudeGeometry(forma, { depth: .012, bevelEnabled: false, curveSegments: alta ? 16 : 8 })
      .rotateX(-Math.PI / 2);
  };
  // Veta contínua a través dels forats, orientada al llarg de cada tauló.
  const veta = (peces: THREE.BufferGeometry[]) => {
    peces.forEach((g, i) => {
      const { position: p, uv, normal: n } = g.attributes;
      for (let j = 0; j < p.count; j++) {
        const lateral = Math.abs(n.getX(j)) > .7;
        uv.setXY(j, (lateral ? p.getZ(j) : p.getX(j)) + i * .31,
          (Math.abs(n.getY(j)) > .7 ? p.getZ(j) : p.getY(j)) + i * .17);
      }
    });
    return uneix(peces);
  };
  const bitlles = PIN_LAYOUT.map(([x, z]) => [x, z + .15, .05]);
  const bitllots = [-.15, 0, .15].map(x => [x, -.145, .043]);
  // Caixa amb fons, testeres altes i agafadors.
  const pecesCaixa: THREE.BufferGeometry[] = [
    taulo([.51, .014, .41, 0, .007, 0]),
    perforada(.51, .41, [...bitlles, ...bitllots]).translate(0, .135, 0),
  ];
  for (const s of [-1, 1]) {
    pecesCaixa.push(taulo([.015, .225, .44, s * .2625, .1125, 0]),
      taulo([.034, .032, .18, s * .287, .187, 0]),
      taulo([.51, .16, .015, 0, .08, s * .2125]));
  }
  // Reglament FCBB, gràfic 3: forats de Ø 90 mm i suports de 100 mm.
  const geoCaixa = veta(pecesCaixa);
  const geoPlantilla = veta([
    perforada(.49, .31, PIN_LAYOUT.map(([x, z]) => [x, z + PIN_SPACING / 2, .045])).translate(0, .1, 0),
    ...[-1, 1].map(s => taulo([.012, .1, .31, s * .239, .05, 0])),
  ]);
  const pi = new THREE.MeshStandardMaterial({ ...ctx.fusta, color: new THREE.Color(1.6, 1.29, .94), roughness: .8 });

  // Caixes repartides fora de la pista central: a banda i banda de la porta, vora els fanals i al fons lateral.
  const caixesJoc: [x: number, z: number, gir: number, bitlles: 'groc' | 'blau' | null, clubs: number][] = [
    [PORTA - .55, ZB - .54, -.13, 'groc', 3],
    [4.85, ZB - .58, .22, 'blau', 3],
    [5.55, 3.45, -.64, null, 0],
    [-6.35, -1.65, .52, 'blau', 3],
    [-5.65, 9.55, -.28, null, 2],
  ];
  // Plantilles repartides: una a l'entrada i la resta darrere les plantades veïnes o en pistes lliures.
  const plantilles: [x: number, z: number, gir: number][] = [
    [PORTA - 1.199, ZB - .739, .29],
    [-1.72, -2.65, .36],
    [2.45, -3.35, -.52],
    [-10.2, -1.25, .62],
    [8.15, 6.2, -.22],
  ];
  const tons = [1, .95, 1.04, .92, 1.02];
  const instanciaFusta = (geo: THREE.BufferGeometry, llocs: readonly (readonly [number, number, number, ...unknown[]])[]) => {
    const inst = new THREE.InstancedMesh(geo, pi, llocs.length);
    llocs.forEach(([x, z, gir], i) => {
      inst.setMatrixAt(i, new THREE.Matrix4().makeRotationY(gir).setPosition(x, 0, z));
      const t = tons[i % tons.length];
      inst.setColorAt(i, to.setRGB(t, t * (i ? .99 : 1), t * (i ? .97 : 1)));
    });
    equip.add(ombreja(inst));
  };
  instanciaFusta(geoCaixa, caixesJoc);
  instanciaFusta(geoPlantilla, plantilles);

  const mGroc: THREE.Matrix4[] = [], mBlau: THREE.Matrix4[] = [], mAnelles: THREE.Matrix4[] = [], mClubs: THREE.Matrix4[] = [];
  caixesJoc.forEach(([x, z, gir, col, nClubs], c) => {
    const mCaixa = new THREE.Matrix4().makeRotationY(gir).setPosition(x, 0, z);
    if (col) {
      bitlles.forEach(([bx, bz], i) => {
        const m = new THREE.Matrix4().makeRotationY(i * 2.4 + c * 1.1).setPosition(bx, .014, bz).premultiply(mCaixa);
        (col === 'groc' ? mGroc : mBlau).push(m);
        mAnelles.push(m);
      });
    }
    bitllots.slice(0, nClubs).forEach(([bx, bz], i) => {
      mClubs.push(new THREE.Matrix4().makeRotationY(i * 2.4 + c * 1.7).setPosition(bx, .134, bz).premultiply(mCaixa));
    });
  });
  const desa = (geo: THREE.BufferGeometry, mat: THREE.Material, matrius: THREE.Matrix4[]) => {
    if (!matrius.length) return;
    const peces = new THREE.InstancedMesh(geo, mat, matrius.length);
    matrius.forEach((m, i) => peces.setMatrixAt(i, m));
    equip.add(ombreja(peces));
  };
  desa(groc, ctx.pinMat, mGroc);
  desa(blau, ctx.pinMat, mBlau);
  desa(ctx.ringGeo, ctx.ringMat, mAnelles);
  desa(ctx.clubGeo, ctx.pinMat, mClubs);

  // ---- Jocs de bitlles a les pistes del costat (decorat) ----
  const joc = (cx: number, tombades: boolean, geo: THREE.BufferGeometry, llavor: number) => {
    const rnd = atzar(llavor);
    PIN_LAYOUT.forEach(([x, z], i) => {
      const g = new THREE.Group();
      g.add(ombreja(new THREE.Mesh(geo, ctx.pinMat)), ombreja(new THREE.Mesh(ctx.ringGeo, ctx.ringMat)));
      g.position.set(cx + x, 0, z);
      if (tombades && i !== 4) {
        g.position.set(cx + x + (rnd() - .5) * .6, .045, z + (rnd() - .5) * .5 - .2);
        g.rotation.set(Math.PI / 2, 0, rnd() * Math.PI * 2, 'YXZ');
      }
      root.add(g);
    });
  };
  joc(-2, false, blau, 11);
  joc(2, true, groc, 23);
  if (alta) { joc(-4, true, blau, 37); joc(4, false, groc, 41); }
  return { focus, root };
}
