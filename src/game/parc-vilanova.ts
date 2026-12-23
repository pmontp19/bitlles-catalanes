import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { detall } from './materials-pbr';

export type MapesPbr = { map: T.Texture; normalMap: T.Texture; roughnessMap: T.Texture; aoMap: T.Texture };

/** Peces de tub i xapa: van a la malla de metall galvanitzat. */
const METALL = new Set([0x969b99, 0x999999, 0xa7a8a4, 0x93928d, 0x828580, 0x585854]);

export function parcVilanova(root: T.Group, cartell: T.Texture, fusta: MapesPbr, herba: MapesPbr, galvanitzat: T.Material, baixa: boolean) {
  for (const t of Object.values(herba)) t.repeat.set(90 / 2.5, 90 / 2.5);
  // Sense el relleu, `?q=baixa` s'estalvia tres lectures de textura en mitja pantalla.
  const base = new T.Mesh(new T.PlaneGeometry(90, 90), baixa ? new T.MeshStandardMaterial({ map: herba.map, color: 0xe6e0c4 })
    : new T.MeshStandardMaterial({ ...herba, color: 0xe6e0c4, normalScale: new T.Vector2(1.3, 1.3) }));
  base.receiveShadow = !baixa;
  base.rotation.x = -Math.PI / 2;
  base.position.y = -0.018;
  root.add(base);
  // Agrupem les peces opaques estàtiques en una sola malla.
  const parts: T.BufferGeometry[] = [], metalls: T.BufferGeometry[] = [];
  function afegeix(g: T.BufferGeometry, color: number) {
    if (METALL.has(color)) { metalls.push(g); return; }
    const rgb = new T.Color(color);
    const attr = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
    for (let i = 0; i < attr.count; i++) attr.setXYZ(i, rgb.r, rgb.g, rgb.b);
    g.setAttribute('color', attr);
    parts.push(g);
  }
  const taulons: T.BufferGeometry[] = [];
  function caixa(x: number, y: number, z: number, w: number, h: number, d: number, color: number) {
    const g = new T.BoxGeometry(w, h, d).translate(x, y, z);
    if ((x === -10.58 || x === -9) && h < 0.13) {
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 0.08 + y * 0.67, uv.getX(i) * 1.5 + y * 0.47);
      taulons.push(g);
    } else afegeix(g, color);
  }
  function tub(a: T.Vector3, b: T.Vector3, radi: number, color: number) {
    const g = new T.CylinderGeometry(radi, radi, a.distanceTo(b), 10);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
    const m = a.clone().lerp(b, 0.5);
    afegeix(g.translate(m.x, m.y, m.z), color);
  }
  // Piràmide de cordes del parc infantil i gronxador.
  const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
  tub(v(0.5, 0, -10), v(0.5, 2.5, -10), 0.047, 0x65625a);
  const node = (i: number, j: number) =>
    v(0.5 + Math.cos((i * Math.PI) / 6) * j * 0.44, 2.45 - j * 0.46, -10 + Math.sin((i * Math.PI) / 6) * j * 0.35);
  for (let j = 1; j <= 5; j++)
    for (let i = 0; i < 12; i++) {
      tub(node(i, j), node(i + 1, j), 0.016, 0x8e5144);
      tub(node(i, j), node(i + (j % 2), j - 1), 0.017, 0x9f5847);
    }
  for (const x of [-4, -2]) for (const d of [-1, 1]) tub(v(x, 0, -10 + d), v(x, 2.4, -10), 0.036, 0x969b99);
  tub(v(-4, 2.4, -10), v(-2, 2.4, -10), 0.045, 0x999999);
  for (const x of [-3.28, -2.72]) tub(v(x, 0.48, -10), v(x, 2.4, -10), 0.009, 0x585854);
  caixa(-3, 0.47, -10, 0.6, 0.05, 0.28, 0x222522);

  // Xurreria de fusta a l'esquerra de les pistes.
  caixa(-10.6, 1.31, -2, 2.9, 2.62, 4.7, 0x39211b);
  for (let j = 0; j < 21; j++)
    caixa(-10.58, 0.066 + j * 0.125, -2, 2.94, 0.118, 4.74, [0xa65a34, 0x985032, 0xbf7648][j % 3]);
  caixa(-10.6, 2.68, -2, 3.15, 0.135, 4.96, 0x282425);
  caixa(-10.6, 2.94, -2, 0.48, 0.42, 0.52, 0x828580);
  caixa(-9.07, 1.42, -2, 0.11, 1.44, 3.58, 0x302725);
  for (let i = 0; i < 11; i++) caixa(-9, 0.88 + i * 0.11, -2, 0.085, 0.097, 3.43, 0x94583c);
  caixa(-8.98, 0.77, -2, 0.42, 0.084, 3.73, 0x30271e);
  const finestres = new T.Mesh(
    mergeGeometries(taulons),
    new T.MeshStandardMaterial({ ...fusta, color: 0xc98a64, roughness: 0.85 }),
  );
  finestres.castShadow = finestres.receiveShadow = true;
  root.add(finestres);
  const signe = new T.Mesh(new T.PlaneGeometry(4.5, 0.48), detall(new T.MeshStandardMaterial({ map: cartell, roughness: .5 }), 'pintura', 1.3, .2, .45, .25));
  signe.rotation.y = Math.PI / 2;
  signe.position.set(-9.03, 2.36, -2);
  root.add(signe);
  const lateral = signe.clone();
  lateral.rotation.y = 0;
  lateral.scale.x = 0.62;
  lateral.position.set(-10.58, 2.36, 0.39);
  root.add(lateral);
  // Cobert lateral de la cafeteria i llums penjants.
  for (const z of [-5, 0.85]) {
    for (const x of [-12.5, -8.4]) tub(v(x, 0, z), v(x, 3.52, z), 0.052, 0xa7a8a4);
    caixa(-10.45, 3.52, z, 4.2, 0.12, 0.1, 0x93928d);
  }
  for (const x of [-12.5, -8.4]) caixa(x, 3.52, -2.08, 0.1, 0.12, 6, 0x93928d);
  for (let j = 0; j < 36; j++) caixa(-10.45, 3.51, -5 + j / 6, 4.12, 0.06, 0.12, 0x51483c);
  for (const z of [-3.6, -0.6]) {
    tub(v(-8.66, 2.77, z), v(-8.66, 3.5, z), 0.012, 0x171719);
    afegeix(new T.CylinderGeometry(0.065, 0.19, 0.18, 12).translate(-8.66, 2.76, z), 0x43332a);
  }
  for (const x of [-4, 3]) {
    for (let j = 0; j < 5; j++) caixa(x, 0.44, -6.45 + j * 0.084, 2.7, 0.056, 0.073, 0x756050);
    for (const d of [-1, 1]) caixa(x + d, 0.22, -6.3, 0.09, 0.44, 0.38, 0x333733);
  }
  const parc = new T.Mesh(mergeGeometries(parts), detall(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }), 'pintura', 2.3, .4, .5, .4));
  const tubs = new T.Mesh(mergeGeometries(metalls), galvanitzat);
  for (const m of [parc, tubs]) {
    m.castShadow = m.receiveShadow = true;
    root.add(m);
  }
}
