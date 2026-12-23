import * as T from 'three';
import { relleuDeFoto } from './materials-pbr';

type Textures = { bark: T.Texture; leaves: T.Texture; twig: T.Texture };
/** Llum ambiental de les fulles a `?q=baixa`, on el material (Lambert) no llegeix la sonda. */
export const llumFulles = { value: new T.Color() };

type Llista = { matrius: T.Matrix4[]; colors: T.Color[] };

// Cada instància representa un manyoc de fulles i té orientació pròpia.
function manyoc(tex: T.Texture, pi: boolean) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const p = c.getContext('2d')!;
  let seed = 127;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let j = 0; j < 20; j++) {
    const a = 2 * Math.PI * r(),
      dist = 136 * Math.sqrt(r());
    const x = 256 + Math.cos(a) * dist,
      y = 256 + Math.sin(a) * dist;
    for (let i = 0; i < (pi ? 13 : 7); i++) {
      p.save();
      p.translate(x + 60 * r() - 30, y + 60 * r() - 30);
      p.rotate(r() * 6.28);
      const h = 43 + r() * 55;
      p.drawImage(tex.image, -h * 0.34, -h * 0.68, h * 0.68, h);
      p.restore();
    }
    p.globalCompositeOperation = 'source-atop';
    p.fillStyle = 'rgba(6,15,3,.035)';
    p.fillRect(0, 0, 512, 512);
    p.globalCompositeOperation = 'source-over';
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

// Agrupa cada material en un sol lot, incloent les branques de tots els arbres.
export function arbres(root: T.Object3D, r: () => number, tex: Textures, baixa: boolean) {
  const lot = (): Llista => ({ matrius: [], colors: [] });
  const fusta = lot(),
    agulles = lot(),
    fulles = lot();
  const o = new T.Object3D(),
    amunt = new T.Vector3(0, 1, 0);
  const volta = Math.PI * 2;
  const desa = (grup: Llista, color: T.Color) => {
    o.updateMatrix();
    grup.matrius.push(o.matrix.clone());
    grup.colors.push(color);
  };
  function tram(a: T.Vector3, b: T.Vector3, radi: number) {
    const dir = b.clone().sub(a);
    o.position.lerpVectors(a, b, 0.5);
    o.scale.set(radi, dir.length() * 1.08, radi);
    o.quaternion.setFromUnitVectors(amunt, dir.normalize());
    desa(fusta, new T.Color(0xefe8dc).multiplyScalar(1.5 + r() * 0.9));
  }
  function brot(grup: Llista, p: T.Vector3, mida: number, to: number) {
    o.position.copy(p);
    o.rotation.set(r() * 2.6 - 1.3, volta * r(), r() * Math.PI);
    o.scale.set(mida * (0.88 + r() * 0.38), mida, 1);
    desa(grup, new T.Color().setRGB(0.83 * to, to, 0.63 * to));
  }
  // Volums irregulars amb una capa exterior de branquetes que trenca la silueta.
  function massa(p: T.Vector3, ample: number, alt: number, pi: boolean, grup = pi ? agulles : fulles) {
    const n = baixa ? 24 : 36;
    const to = 0.62 + 0.52 * r();
    for (let i = 0; i < n; i++) {
      const a = (i * volta) / n + r() * 0.14,
        y = r() * 1.7 - 0.7,
        radi = ample * Math.sqrt(1 - y * y) * (0.36 + 0.6 * r());
      const q = p.clone().add(new T.Vector3(radi * Math.cos(a), y * alt, radi * Math.sin(a)));
      brot(grup, q, (0.82 + r() * 0.59) * ample, (1.38 + y * 0.68) * (0.82 + r() * 0.45) * to);
    }
  }
  // Plàtans de la filera. Les forques principals surten de la mateixa creu de poda.
  const ramells = lot();
  function plata(x: number, z: number) {
    const base = new T.Vector3(x, 0, z),
      creu = new T.Vector3(x + r() * 0.2 - 0.1, 1.63 + r() * 0.48, z + r() * 0.19);
    tram(base, creu, 0.16 + r() * 0.055);
    function branca(a: T.Vector3, az: number, inclinacio: number, llarg: number, d: number) {
      const b = a
        .clone()
        .add(
          new T.Vector3(
            Math.cos(az) * Math.cos(inclinacio),
            Math.sin(inclinacio),
            Math.sin(az) * Math.cos(inclinacio),
          ).multiplyScalar(llarg),
        );
      tram(a, b, 0.006 * 1.86 ** d);
      if (d > 0) {
        for (const s of [-1, 1])
          branca(b, az + s * (0.25 + r() * 0.68), 0.16 + r() * 1.31, llarg * (0.6 + r() * 0.22), d - 1);
      } else if (r() < 0.68) brot(ramells, b, 0.53 + r() * 0.54, 1.3);
    }
    for (let j = 0; j < 6; j++) branca(creu, (j * volta) / 6 + r() * 0.48, 0.45 + r() * 0.76, 0.78 + r() * 0.47, 4);
  }
  for (let i = 0; i < 8; i++) {
    plata(8.65 + r() * 0.35, i * 3.35 - 6);
    plata(i * 3.8 - 13.4, -12 - r() * 0.4);
  }
  // Pins amb capçada de para-sol i sotabosc.
  for (let i = 0; i < 47; i++) {
    const a = (volta * i) / 47,
      radi = 17 + r() * 5,
      h = 3.1 + r() * 4.6;
    const peu = new T.Vector3(Math.cos(a) * radi, 0, 4 + Math.sin(a) * radi);
    const cim = peu.clone().add(new T.Vector3(r() - 0.5, h * 0.6, r() - 0.5));
    tram(peu, cim, 0.22);
    for (let j = 0; j < 6; j++) {
      const angle = (j * volta) / 6 + r() * 0.35;
      const p = cim.clone().add(new T.Vector3(Math.cos(angle) * 1.25, h * (0.18 + r() * 0.23), Math.sin(angle) * 1.25));
      tram(cim, p, 0.095);
      massa(p, 1.2 + r() * 0.85, 0.83 + r() * 0.78, true);
    }
  }
  for (let i = 0; i < 150; i++) {
    const a = (volta * i) / 150;
    massa(new T.Vector3(14 * Math.sin(a), 0.73, 4 + 17 * Math.cos(a)), 0.86 + r() * 0.45, 0.78 + r() * 0.43, false);
  }
  // Els pins de ponent projecten ombra sobre els carrils amb el sol de tarda.
  // Només les capçades properes entren al mapa d'ombres.
  const properes = lot();
  for (const [x, z, h] of [[-8.45, 4.65, 6.95], [-8.7, 8.6, 6.8], [-8, 13.3, 7.6]]) {
    const creu = new T.Vector3(x + .24, h * .61, z);
    tram(new T.Vector3(x, 0, z), creu, .19);
    for (let j = 0; j < 7; j++) {
      const a = volta * (j + r() * .32) / 7;
      const p = new T.Vector3(x + 1.53 * Math.cos(a), h + r() * .7, z + 1.53 * Math.sin(a));
      tram(creu, p, .079);
      massa(p, 1.22 + r() * .65, 1.04, true, properes);
    }
  }
  function afegeix(grup: Llista, geo: T.BufferGeometry, mat: T.Material, ombra: boolean) {
    const inst = new T.InstancedMesh(geo, mat, grup.matrius.length);
    grup.matrius.forEach((m, i) => {
      inst.setMatrixAt(i, m);
      inst.setColorAt(i, grup.colors[i]);
    });
    inst.castShadow = ombra;
    inst.receiveShadow = true;
    root.add(inst);
  }
  const escorca = relleuDeFoto(tex.bark, 2.6);
  afegeix(
    fusta,
    new T.CylinderGeometry(0.68, 1, 1, baixa ? 5 : 7, 1, true),
    new T.MeshStandardMaterial({ map: tex.bark, normalMap: escorca.normal, roughnessMap: escorca.arm }),
    true,
  );
  const branquillons = document.createElement('canvas');
  branquillons.width = branquillons.height = 256;
  const p = branquillons.getContext('2d')!;
  function forca(x: number, y: number, a: number, d: number) {
    const l = 10 + d * 3 + r() * 8;
    const xx = x + Math.sin(a) * l,
      yy = y - Math.cos(a) * l;
    p.strokeStyle = d > 2 ? '#73604c' : '#937451';
    p.lineWidth = 1 + d * 0.5;
    p.beginPath();
    p.moveTo(x, y);
    p.lineTo(xx, yy);
    p.stroke();
    if (d > 0) for (const signe of [-1, 1]) forca(xx, yy, a * 0.76 + signe * (0.15 + r() * 0.85), d - 1);
  }
  for (let n = 0; n < 6; n++) forca(128, 203, r() * 2 - 1, 5);
  const brots = new T.CanvasTexture(branquillons);
  brots.colorSpace = T.SRGBColorSpace;
  const mata = manyoc(tex.leaves, false);
  const pi = manyoc(tex.twig, true);
  for (const [grup, map, tint] of [
    [fulles, mata, 0x707f50],
    [agulles, pi, 0x7a8a5c],
    [properes, pi, 0x7a8a5c],
    [ramells, brots, 0xcdb592],
  ] as const) {
    const opcions = { map, color: tint, side: T.DoubleSide, alphaTest: 0.42 };
    const material = baixa ? new T.MeshLambertMaterial(opcions) : new T.MeshStandardMaterial({ ...opcions, roughness: .85 });
    // Cada manyoc rep llum de tot el cel. Evita que el revers de les fulles quedi negre.
    material.onBeforeCompile = (shader) => {
      shader.uniforms.llumFulles = llumFulles;
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 llumFulles;');
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        `
        #include <normal_fragment_begin>
        normal=normalize(normal*.41+mat3(viewMatrix)*vec3(0.,.77,0.));
      `,
      ).replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        // Un manyoc de fulles no és una làmina llisa: sense brillantor rasant.
        material.specularColor *= .4;
        material.specularF90 = .1;`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #ifdef LAMBERT
          reflectedLight.indirectDiffuse += llumFulles * diffuseColor.rgb;
        #endif
        #if NUM_DIR_LIGHTS > 0
          // Translucidesa: a contrallum, el sol travessa la fulla i en surt més groga.
          float darrere = pow(saturate(dot(geometryViewDir, -directionalLights[0].direction)), 3.) * .5 + .05;
          reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(.3, .38, .06) * darrere * RECIPROCAL_PI * 1.6;
        #endif
      `);
    };
    afegeix(grup, new T.PlaneGeometry(1, 1), material, grup === ramells || grup === properes);
  }
}
