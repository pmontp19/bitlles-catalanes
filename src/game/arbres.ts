// Vegetació de Vilanova: mèlies despullades i palmeres modelades (fan ombra al camp) i, més enllà, arbres
// retallats de les fotos del lloc. Vegeu scripts/vilanova_fotos.py.
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { relleuDeFoto } from './materials-pbr';

export type TexturesArbres = { bark: T.Texture; pins: T.Texture; arbreda: T.Texture; alzines: T.Texture; bardissa: T.Texture };
/** Llum que reben els arbres de foto, que ja porten les ombres pintades. L'escriu l'atmosfera. */
export const llumFons = { value: new T.Color(1, 1, 1) };

export function atzar(llavor: number) { return () => (llavor = (llavor * 16807) % 2147483647) / 2147483647; }

type Dades = { pos: number[]; nor: number[]; uv: number[]; col: number[]; ind: number[] };

/** Tub que segueix una polilínia, amb el radi de cada punt. */
function tub(d: Dades, pts: T.Vector3[], radis: number[], costats: number, color: T.Color, v0: number) {
  const base = d.pos.length / 3, dir = new T.Vector3(), u = new T.Vector3(), v = new T.Vector3(), n = new T.Vector3();
  let llarg = v0;
  pts.forEach((p, i) => {
    dir.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize();
    u.set(Math.abs(dir.y) > .9 ? 1 : 0, Math.abs(dir.y) > .9 ? 0 : 1, 0).cross(dir).normalize();
    v.crossVectors(dir, u);
    if (i) llarg += p.distanceTo(pts[i - 1]);
    for (let k = 0; k <= costats; k++) {
      const a = (k / costats) * Math.PI * 2;
      n.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
      d.pos.push(p.x + n.x * radis[i], p.y + n.y * radis[i], p.z + n.z * radis[i]);
      d.nor.push(n.x, n.y, n.z);
      d.uv.push((k / costats) * Math.max(1, Math.round(radis[0] * 14)), llarg * 1.4);
      d.col.push(color.r, color.g, color.b);
    }
  });
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < costats; k++) {
    const a = base + i * (costats + 1) + k, b = a + costats + 1;
    d.ind.push(a, b, a + 1, a + 1, b, b + 1);
  }
}

function geometria(d: Dades) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(d.pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(d.nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(d.uv, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(d.col, 3));
  g.setIndex(d.ind);
  return g;
}

/** Mèlia a l'hivern: tronc curt i clivellat, forques tortes, brancatge espès i algun penjoll sec. */
function melia(llavor: number, nivells: number) {
  const r = atzar(llavor), d: Dades = { pos: [], nor: [], uv: [], col: [], ind: [] };
  const amunt = new T.Vector3(0, 1, 0), eix = new T.Vector3();
  const escorca = new T.Color(.95, .84, .72), brot = new T.Color(1.75, 1.52, 1.25);
  const fulla = [new T.Color(.62, .16, .09), new T.Color(.85, .36, .12), new T.Color(.42, .16, .10)];
  const desvia = (dir: T.Vector3, angle: number) => {
    eix.set(r() - .5, r() - .5, r() - .5).cross(dir).normalize();
    return dir.clone().applyAxisAngle(eix, angle);
  };
  function branca(p: T.Vector3, dir: T.Vector3, llarg: number, radi: number, n: number) {
    const trams = n > 1 ? 4 : 3, pts = [p.clone()], radis = [radi];
    const cur = dir.clone();
    for (let i = 1; i <= trams; i++) {
      // Creixen tortes i, cap a fora, tornen a pujar.
      cur.copy(desvia(cur, (r() - .3) * .5)).addScaledVector(amunt, .10 + .05 * (nivells - n)).normalize();
      pts.push(pts[i - 1].clone().addScaledVector(cur, llarg / trams));
      radis.push(radi * (1 - .42 * i / trams));
    }
    tub(d, pts, radis, n >= nivells - 1 ? 7 : n > 1 ? 4 : 3, escorca.clone().lerp(brot, Math.min(1, (nivells - n) / (nivells - 1.5))).multiplyScalar(.85 + r() * .3), r());
    const fi = pts[trams];
    if (n > 0) {
      const fills = n >= nivells - 1 ? 3 : n > 1 ? 2 + (r() < .7 ? 1 : 0) : 3;
      for (let k = 0; k < fills; k++) branca(fi, desvia(cur, .32 + r() * .62), llarg * (.62 + r() * .24), radi * .56, n - 1);
      // Brot lateral a mitja branca.
      if (n < nivells && r() < .85) branca(pts[2], desvia(cur, .7 + r() * .5), llarg * .55, radi * .38, n - 1);
    } else if (r() < .10) {
      // Penjoll de fulles seques.
      for (let k = 0; k < 4; k++) {
        const b = d.pos.length / 3, c = fulla[Math.floor(r() * 3)], x = fi.x + (r() - .5) * .03, y = fi.y - k * .035, z = fi.z + (r() - .5) * .03, a = r() * 6.28, s = .035 + r() * .03;
        d.pos.push(x, y, z, x + Math.cos(a) * s, y - s * 1.1, z + Math.sin(a) * s, x - Math.cos(a) * s * .5, y - s * 2, z);
        for (let q = 0; q < 3; q++) { d.nor.push(Math.sin(a), .4, -Math.cos(a)); d.uv.push(.5, .5); d.col.push(c.r * 3, c.g * 3, c.b * 3); }
        d.ind.push(b, b + 1, b + 2, b, b + 2, b + 1);
      }
    }
  }
  const alt = 1.55 + r() * .35;
  const creu = new T.Vector3((r() - .5) * .22, alt, (r() - .5) * .22);
  // Tronc amb el peu eixamplat.
  tub(d, [new T.Vector3(0, -.05, 0), new T.Vector3(0, .12, 0), new T.Vector3(creu.x * .3, alt * .5, creu.z * .3), creu, creu.clone().add(new T.Vector3(0, .14, 0))],
    [.215, .16, .132, .14, .09], 11, escorca, 0);
  const n = 4 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const a = (i + r() * .5) / n * Math.PI * 2, puja = .55 + r() * .5;
    branca(creu, new T.Vector3(Math.cos(a), puja, Math.sin(a)).normalize(), .95 + r() * .35, .085 + r() * .02, nivells);
  }
  return geometria(d);
}

/** Washingtònia: tronc anellat, faldilla de fulles seques i plomall de ventalls. */
function palmera(llavor: number, alt: number) {
  const r = atzar(llavor), d: Dades = { pos: [], nor: [], uv: [], col: [], ind: [] };
  const gris = new T.Color(1.25, 1.08, .9);
  tub(d, [0, .25, .5, .8, 1].map((t) => new T.Vector3(Math.sin(t * 2) * .1, t * alt, 0)), [.3, .2, .17, .16, .17], 10, gris, 0);
  const fulla = (y: number, el: number, llarg: number, color: T.Color) => {
    const az = r() * 6.283, cx = Math.cos(az), cz = Math.sin(az);
    const peu = new T.Vector3(.1, y, 0), pec = new T.Vector3(peu.x + cx * Math.cos(el) * llarg, y + Math.sin(el) * llarg, cz * Math.cos(el) * llarg);
    tub(d, [peu, pec], [.016, .01], 3, color, 0);
    for (let k = 0; k < 13; k++) {
      const a = (k / 12 - .5) * 3.5, l = .72 * (1 - .28 * Math.abs(a) / 1.75);
      // Eix de la làmina: gira al voltant del pecíol i cau per la punta.
      const f = Math.cos(a), g = Math.sin(a), dx = cx * Math.cos(el) * f - cz * g, dz = cz * Math.cos(el) * f + cx * g, dy = Math.sin(el) * f;
      const b = d.pos.length / 3, px = -dz * .035, pz = dx * .035;
      const mig = [pec.x + dx * l * .6, pec.y + dy * l * .6 - .03, pec.z + dz * l * .6];
      d.pos.push(pec.x, pec.y, pec.z, mig[0] + px, mig[1], mig[2] + pz, mig[0] - px, mig[1], mig[2] - pz, pec.x + dx * l, pec.y + dy * l - .2, pec.z + dz * l);
      for (let q = 0; q < 4; q++) { d.nor.push(dx * .3, .9, dz * .3); d.uv.push(.5, .5); d.col.push(color.r, color.g, color.b); }
      d.ind.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  };
  const sec = new T.Color(1.5, 1.05, .62);
  for (let i = 0; i < 60; i++) fulla(alt - .1 - r() * 1.5, -1.25 - r() * .25, .35, sec.clone().multiplyScalar(.6 + r() * .6));
  for (let i = 0; i < 34; i++) fulla(alt + r() * .1, -.45 + r() * 1.75, .75 + r() * .35, new T.Color(.42, .62, .2).multiplyScalar(.7 + r() * .7));
  return geometria(d);
}

/** Posicions [x, z, escala] de les mèlies: darrere la plaça, a llevant i a ponent del camp. */
const MELIES: [number, number, number][] = [
  [-7.6, -24, 1], [-3.2, -23.6, 1.1], [1.1, -24.4, .98], [5.1, -23.4, 1.06], [9.2, -24.2, .94], [13.6, -23.5, 1.12], [18.4, -24.3, 1.05],
  [-1, -28.2, 1.05], [7.4, -28.4, 1], [15.8, -28, 1.1],
  [22, -5, 1.25], [21.6, .6, 1.35], [22.2, 5.6, 1.3], [21.7, 10.8, 1.38], [22.3, 16, 1.2],
  [27, -2, 1.3], [26.6, 3.4, 1.35], [27.2, 8.6, 1.3], [26.8, 14, 1.3],
  [-23, -5.5, 1.3], [-24.5, 3, 1.35],
];
const PALMERES: [number, number, number][] = [[24.4, -2.6, 0], [24.1, 3, 1], [24.6, 8.2, 0], [24.2, 13.4, 1], [29.5, .5, 1], [29.7, 6, 0], [29.3, 11.4, 1]];

type Lloc = [x: number, z: number, amplada: number, alçada: number, mirall?: boolean, y?: number];

/** Un anell d'arbres de foto encarats al camp. Totes les còpies d'una textura van en una sola malla. */
function decorat(root: T.Object3D, map: T.Texture, llocs: Lloc[], ordre: number) {
  const geos = llocs.map(([x, z, w, h, mirall, y = -.3]) => {
    const g = new T.PlaneGeometry(w, h).translate(0, h / 2 + y, 0);
    if (mirall) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); }
    // Cada còpia té un to propi.
    const to = .72 + .4 * Math.abs(Math.sin(x * 12.9 + z * 7.3)), calid = .94 + .1 * Math.abs(Math.sin(x * 5.1 - z * 3.7));
    g.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: 4 }, () => [to * calid * .94, to, to * .92]).flat(), 3));
    return g.rotateY(Math.atan2(1 - x, 2 - z)).translate(x, 0, z);
  });
  // Sense repetir: la base opaca de la foto treia una ratlla per dalt de cada arbre.
  map.wrapS = map.wrapT = T.ClampToEdgeWrapping;
  const m = new T.Mesh(mergeGeometries(geos), materialFoto(map, true));
  m.renderOrder = ordre;
  root.add(m);
}

function materialFoto(map: T.Texture, varia = false) {
  map.anisotropy = 4;
  const m = new T.MeshBasicMaterial({ map, alphaTest: .45, side: T.DoubleSide, vertexColors: varia });
  m.onBeforeCompile = (s) => {
    s.uniforms.llumFons = llumFons;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 llumFons;')
      // La foto ja té contrast de càmera: l'obrim una mica perquè la corba final no el dobli.
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = pow( diffuseColor.rgb, vec3( .86 ) ) * llumFons;')
      // Vora d'un píxel també quan els mipmaps aprimen les branques.
      .replace('#include <alphatest_fragment>', 'diffuseColor.a = ( diffuseColor.a - .45 ) / max( fwidth( diffuseColor.a ), .0001 ) + .5;\nif ( diffuseColor.a < .5 ) discard;');
  };
  return m;
}

/** Retorna els objectes que fan ombra llarga sobre el camp. */
export function arbres(root: T.Object3D, tex: TexturesArbres, baixa: boolean): T.Object3D[] {
  const escorca = relleuDeFoto(tex.bark, 2.6);
  const mat = new T.MeshStandardMaterial({ map: tex.bark, normalMap: baixa ? null : escorca.normal, roughness: .95, vertexColors: true, color: 0xf2eee6 });
  const fulles = new T.MeshStandardMaterial({ map: tex.bark, roughness: .7, vertexColors: true, side: T.DoubleSide });
  const ombra: T.Object3D[] = [];
  const models = [11, 47, 83, 129].slice(0, baixa ? 2 : 4).map((s) => melia(s, baixa ? 3 : 4));
  MELIES.forEach(([x, z, s], i) => {
    const m = new T.Mesh(models[i % models.length], mat);
    m.position.set(x, 0, z);
    m.rotation.y = i * 2.1;
    m.scale.set(s, s * (.95 + (i % 3) * .05), s);
    root.add(m);
    ombra.push(m);
  });
  const palmeres = [palmera(5, 7.2), palmera(19, 8.4)];
  for (const [x, z, k] of PALMERES) {
    const m = new T.Mesh(palmeres[k], fulles);
    m.position.set(x, 0, z);
    m.rotation.y = x * 7 + z;
    root.add(m);
    ombra.push(m);
  }

  // ---- Bardissa de llorer darrere la plaça: gruix de debò amb la foto a sobre ----
  const bard = tex.bardissa;
  const tanca = (x0: number, z0: number, x1: number, z1: number, h: number, llavor: number) => {
    const llarg = Math.hypot(x1 - x0, z1 - z0), nx = Math.ceil(llarg / .35), r = atzar(llavor);
    const g = new T.PlaneGeometry(llarg, 1, nx, 6), p = g.attributes.position, uv = g.attributes.uv;
    const bony = Array.from({ length: nx + 1 }, () => r());
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i) + .5, k = i % (nx + 1), b = bony[k];
      p.setXYZ(i, p.getX(i) + (r() - .5) * .1, t * h * (.88 + .16 * b) - .05, -1.1 * t ** 5 + .3 * Math.sin(k * .9) * t + (r() - .5) * .22);
      uv.setXY(i, uv.getX(i) * llarg / 9, t * .98 + .01);
    }
    g.computeVertexNormals();
    return g.rotateY(Math.atan2(-(z1 - z0), x1 - x0)).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  };
  // Perfil de fulles a la cresta: la textura es retalla amb un soroll fi perquè no acabi en línia recta.
  const matBard = materialFoto(bard);
  const abans = matBard.onBeforeCompile;
  matBard.onBeforeCompile = (s, r) => {
    abans.call(matBard, s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float llumFulla = dot( diffuseColor.rgb, vec3( 6. ) );
      diffuseColor.a = smoothstep( .0, .1, ( 1. - vMapUv.y ) * 1.3 - .02 + ( llumFulla - .75 ) * .16 );
      diffuseColor.rgb *= .55 + .55 * vMapUv.y;`);
  };
  matBard.customProgramCacheKey = () => 'bardissa';
  const llargues = [tanca(-9, -30, 24, -30.4, 2.5, 7), tanca(24, -31, 40, -12, 2.8, 9), tanca(34, -14, 35, 26, 2.6, 13), tanca(-34, -30, -9, -34, 2.2, 21), tanca(-33, 14, -32, -30, 2.3, 33)];
  root.add(new T.Mesh(mergeGeometries(llargues), matBard));

  // ---- Arbres de foto ----
  const P = 1.4, A = .606, Z = .906; // Proporcions (alçada / amplada) dels retalls.
  // Tres fondàries que se superposen: de lluny no es veu cap arbre sencer ni dos d'iguals de costat.
  const r = atzar(977), pinar: Lloc[] = [], alzinar: Lloc[] = [];
  const perimetre: [number, number][] = [[-39, 6], [-38, -30], [-8, -39], [27, -39], [42, -22], [41, 22]];
  perimetre.slice(1).forEach(([x1, z1], i) => {
    const [x0, z0] = perimetre[i], n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 2.6);
    for (let k = 0; k < n; k++) {
      const t = (k + r() * .7) / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, fons = 1 + (k % 3) * .06, w = 5 + r() * 3.6;
      // Darrere la plaça hi dominen les alzines; als costats, els pins.
      const pi = r() < (i === 2 ? .3 : .6);
      (pi ? pinar : alzinar).push([x * fons, z * fons, pi ? w : w * 1.35, pi ? w * P * (.85 + r() * .3) : w * 1.35 * Z * (.8 + r() * .3), r() < .5]);
    }
  });
  decorat(root, tex.pins, pinar, 0);
  decorat(root, tex.alzines, alzinar, 0);
  decorat(root, tex.arbreda, [
    [-38, 11, 15, 15 * A], [-33, 23, 15, 15 * A, true], [-20, 31, 15, 15 * A], [-6, 33, 15, 15 * A, true], [9, 33, 15.5, 15.5 * A], [23, 31, 15, 15 * A, true], [35, 25, 14, 14 * A],
  ], 0);
  return ombra;
}
