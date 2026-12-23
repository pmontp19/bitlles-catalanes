// Voltants de la pista: pèrgola, plaça de formigó, jocs infantils, bancs, xurreria i el carrer del darrere.
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { detall } from './materials-pbr';
import { CAMP } from './terra-vilanova';

export type MapesPbr = { map: T.Texture; normalMap: T.Texture; roughnessMap: T.Texture; aoMap: T.Texture };

export function parcVilanova(root: T.Group, fusta: MapesPbr, taulons: T.Texture, galvanitzat: T.Material, baixa: boolean) {
  const { zf: ZF } = CAMP;
  // Una malla per material: peces pintades (color de vèrtex), metall, formigó i taulons.
  const pintades: T.BufferGeometry[] = [], metall: T.BufferGeometry[] = [], formigo: T.BufferGeometry[] = [], fustes: T.BufferGeometry[] = [], llates: T.BufferGeometry[] = [];
  const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
  const pinta = (g: T.BufferGeometry, color: number) => {
    const c = new T.Color(color), n = g.attributes.position.count;
    g.setAttribute('color', new T.Float32BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
    pintades.push(g);
  };
  const caixa = (x: number, y: number, z: number, w: number, h: number, d: number) => new T.BoxGeometry(w, h, d).translate(x, y, z);
  const tub = (a: T.Vector3, b: T.Vector3, radi: number, costats = 10) => new T.CylinderGeometry(radi, radi, a.distanceTo(b), costats)
    .applyQuaternion(new T.Quaternion().setFromUnitVectors(v(0, 1, 0), b.clone().sub(a).normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  /** Paret de taulons amb la foto a escala: 2,6 m × 1,3 m per repetició. */
  const paret = (x: number, y: number, z: number, w: number, h: number, d: number) => {
    const g = caixa(x, y, z, w, h, d), { uv, normal } = g.attributes, p = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (Math.abs(normal.getX(i)) > .5 ? p.getZ(i) : p.getX(i)) / 2.6, (Math.abs(normal.getY(i)) > .5 ? .02 : p.getY(i)) / 1.3);
    fustes.push(g);
  };

  // ---- Pèrgola arran de la tanca ----
  const pz0 = ZF - .55, pz1 = ZF - 4, ph = 3.25;
  const pergola = (x0: number, x1: number, z0: number, z1: number, h: number, pas: number, alLlarg: boolean) => {
    for (let x = x0 + .15; x <= x1; x += pas) for (const z of [z0, z1]) {
      metall.push(tub(v(x, 0, z), v(x, h + .06, z), .055, 18));
      metall.push(caixa(x, h - .03, z + (z === z0 ? -.1 : .1), .1, .14, .14));
    }
    for (const z of [z0 - .16, z1 + .16]) { pinta(caixa((x0 + x1) / 2, h, z, x1 - x0, .2, .012), 0x3e4246); for (const y of [-.095, .095]) pinta(caixa((x0 + x1) / 2, h + y, z, x1 - x0, .012, .08), 0x4a4e52); }
    for (const x of [x0, x1]) pinta(caixa(x, h, (z0 + z1) / 2, .012, .2, z0 - z1 - .3), 0x3e4246);
    const n = alLlarg ? Math.round((z0 - z1) / .085) : Math.round((x1 - x0) / .085);
    for (let i = 1; i < n; i++) llates.push(alLlarg ? caixa((x0 + x1) / 2, h + .02, z0 - .16 - i * .085 * .93, x1 - x0, .035, .042) : caixa(x0 + i * .085, h + .02, (z0 + z1) / 2, .042, .035, z0 - z1 - .3));
  };
  pergola(-8.9, 9.7, pz0, pz1, ph, 3.1, true);
  // Pantalles estanques sota la coberta.
  for (let x = -6.5; x < 9; x += 3.1) { pinta(caixa(x, ph - .09, -7.7, 1.25, .07, .16), 0x9a9c98); pinta(caixa(x, ph - .13, -7.7, 1.2, .03, .12), 0xc9ccc6); }
  // Bancs baixos de llates sota la pèrgola i paperera negra.
  for (const x of [-5.2, -.4, 5.8]) {
    for (let j = 0; j < 7; j++) pinta(caixa(x, .43, -7.05 - j * .115, 2.3, .045, .095), 0x3c3029);
    for (const d of [-.85, .85]) formigo.push(caixa(x + d, .2, -7.4, .14, .4, .55));
  }
  for (const [x, z] of [[4.05, ZF - .75], [-12.4, -8]]) {
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2; pinta(new T.BoxGeometry(.035, .72, .012).rotateY(-a + Math.PI / 2).translate(x + .22 * Math.cos(a), .46, z + .22 * Math.sin(a)), 0x17191a); }
    pinta(new T.CylinderGeometry(.19, .19, .66, 14).translate(x, .44, z), 0x0c0d0e);
    pinta(new T.TorusGeometry(.225, .014, 6, 20).rotateX(Math.PI / 2).translate(x, .82, z), 0x17191a);
  }
  // Contenidors blaus i armari elèctric vora la cantonada de ponent.
  for (const x of [-13.2, -12.55]) pinta(new T.CylinderGeometry(.29, .27, .92, 18).translate(x, .46, -6.6), 0x1d4d86);
  pinta(caixa(-11, .95, -9, 1.5, 1.9, .85), 0x8d9288);
  pinta(caixa(-11, 1.92, -9, 1.6, .06, .95), 0x777c74);

  // ---- Plaça de formigó remolinat, amb vorada i juntes ----
  const px0 = -15, px1 = 25, z0 = -10.2, z1 = -21.6;
  formigo.push(caixa((px0 + px1) / 2, .02, (z0 + z1) / 2, px1 - px0, .12, z0 - z1));
  formigo.push(caixa((px0 + px1) / 2, .06, z0 + .1, px1 - px0, .16, .2), caixa((px0 + px1) / 2, .06, z1 - .1, px1 - px0, .16, .2));
  for (let x = px0 + 5; x < px1; x += 5) pinta(caixa(x, .081, (z0 + z1) / 2, .012, .008, z0 - z1), 0x55565a);
  for (let z = z1 + 3.8; z < z0 - 1; z += 3.8) pinta(caixa((px0 + px1) / 2, .081, z, px1 - px0, .008, .012), 0x55565a);
  // Voreres i bancs d'obra de la zona de jocs.
  for (const [x, z, g] of [[2.8, -25.8, .06], [10.9, -26, -.05], [17.2, -26.2, .1], [22.5, -25, -.1]]) {
    const b = mergeGeometries([caixa(0, .42, 0, 2, .11, .5), caixa(0, .2, 0, 1.15, .36, .42), caixa(-.35, .62, -.2, 1.2, .42, .1)])!;
    formigo.push(b.rotateY(g).translate(x, 0, z));
  }

  // ---- Jocs: gronxador d'acer i piràmide de cordes ----
  const gronxador = (cx: number, cz: number, l: number) => {
    for (const s of [-1, 1]) for (const d of [-1, 1]) metall.push(tub(v(cx + s * l, 0, cz + d * 1.05), v(cx + s * l * .94, 2.65, cz), .05));
    metall.push(tub(v(cx - l, 2.65, cz), v(cx + l, 2.65, cz), .055));
    for (const s of [-.5, .5]) {
      for (const x of [-.24, .24]) pinta(tub(v(cx + s * l + x, .5, cz), v(cx + s * l + x * .9, 2.62, cz), .008, 4), 0x3a3b3c);
      pinta(caixa(cx + s * l, .48, cz, .52, .04, .2), 0x1b1c1d);
    }
  };
  gronxador(7, -25.2, 1.7);
  gronxador(21.5, -23.6, 1.7);
  const cp = [13.6, -25.6], R = 3.4, HP = 4.1, vermell = 0xb0372f;
  metall.push(tub(v(cp[0], 0, cp[1]), v(cp[0], HP + .25, cp[1]), .06, 12));
  const node = (i: number, j: number) => { const a = i / 12 * Math.PI * 2, t = j / 6; return v(cp[0] + Math.cos(a) * R * t * (.86 + .14 * Math.cos(a * 4)), HP * (1 - t) ** 1.12 + .12, cp[1] + Math.sin(a) * R * t * .86); };
  for (let j = 1; j <= 6; j++) for (let i = 0; i < 12; i++) {
    if (j < 6) pinta(tub(node(i, j), node(i + 1, j), .011, 5), vermell);
    if (j > 1 || i % 2 === 0) pinta(tub(node(i, j), node(i, j - 1), .012, 5), vermell);
    if (j > 1 && j < 6) pinta(tub(node(i, j), node(i + 1, j - 1), .008, 4), vermell);
  }

  // ---- Pals de línia i fil, darrere la bardissa ----
  const pals: [number, number][] = [[-9.5, -34], [4.6, -35.5], [22, -36.5]];
  for (const [x, z] of pals) {
    pinta(tub(v(x, 0, z), v(x + .06, 7.6, z), .11, 9), 0x5d4c3c);
    for (const y of [7.1, 6.75]) { pinta(caixa(x, y, z, 1.15, .08, .08), 0x554638); for (const d of [-.5, 0, .5]) pinta(new T.CylinderGeometry(.03, .045, .13, 8).translate(x + d, y + .1, z), 0x2f3532); }
  }
  for (let i = 0; i < pals.length - 1; i++) for (const d of [-.5, .5]) {
    const [a, b] = [pals[i], pals[i + 1]];
    pinta(new T.TubeGeometry(new T.QuadraticBezierCurve3(v(a[0] + d, 7.28, a[1]), v((a[0] + b[0]) / 2 + d, 6.5, (a[1] + b[1]) / 2), v(b[0] + d, 7.28, b[1])), 12, .012, 3), 0x26282a);
  }

  // ---- Xurreria i terrassa, a ponent ----
  const xx = -19.4, xz = -1.6;
  paret(xx, 1.32, xz, 2.5, 2.4, 5.2);
  pinta(caixa(xx, .06, xz, 2.4, .14, 5.1), 0x1c1b1b);
  pinta(caixa(xx, 2.6, xz, 2.72, .1, 5.42), 0x232324);
  for (const z of [xz - 2.61, xz + 2.61]) pinta(caixa(xx + 1.25, 1.32, z, .05, 2.5, .05), 0x262423);
  // Extractor de la cuina: caixa de xapa sobre dos perfils, reixa de lamel·les i colze cap a la coberta.
  const ex = xx + .05, ez = xz - .15, ey = 2.98;
  metall.push(caixa(ex, ey, ez, .56, .5, .62));
  for (const z of [-.24, .24]) pinta(caixa(ex, 2.69, ez + z, .7, .08, .05), 0x3a3d3f);
  for (const y of [-.25, .25]) metall.push(caixa(ex, ey + y, ez, .6, .025, .66));
  for (const x of [-.28, .28]) for (const z of [-.31, .31]) metall.push(caixa(ex + x, ey, ez + z, .035, .5, .035));
  for (const s of [-1, 1]) {
    pinta(caixa(ex, ey, ez + s * .311, .44, .38, .004), 0x17191a);
    for (let k = 0; k < 8; k++) metall.push(new T.BoxGeometry(.44, .042, .006).rotateX(s * .7).translate(ex, ey - .165 + k * .047, ez + s * .324));
  }
  metall.push(new T.TorusGeometry(.2, .125, 14, 14, Math.PI / 2).translate(ex + .36, ey - .13, ez));
  metall.push(new T.CylinderGeometry(.125, .125, .1, 20).rotateZ(Math.PI / 2).translate(ex + .32, ey + .07, ez));
  metall.push(new T.CylinderGeometry(.125, .125, .2, 20).translate(ex + .56, ey - .22, ez));
  for (const [x, y, gir] of [[.29, .07, 1], [.365, .07, 1], [.56, -.13, 0], [.56, -.31, 0]]) metall.push(new T.CylinderGeometry(.145, .145, .018, 20).rotateZ(gir * Math.PI / 2).translate(ex + x, ey + y, ez));
  // Porta i finestra fosques, amb la pintura menjada pel sol.
  pinta(caixa(xx + 1.262, 1.22, xz - 1.95, .02, 2.05, 1), 0x4a3029);
  pinta(caixa(xx + 1.262, 1.5, xz - .75, .02, 1.45, 1), 0x33251f);
  for (const z of [xz - 1.38, xz - .22]) pinta(caixa(xx + 1.27, 1.25, z, .03, 2.1, .04), 0xa77c3a);
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 160;
  const x2 = c.getContext('2d')!;
  x2.fillStyle = '#1b1816';
  x2.fillRect(0, 0, 1024, 160);
  x2.font = 'bold 118px Georgia, serif';
  x2.textAlign = 'center';
  x2.textBaseline = 'middle';
  x2.lineWidth = 7;
  x2.strokeStyle = '#6f4215';
  x2.strokeText('XURRERIA', 512, 86, 860);
  const or = x2.createLinearGradient(0, 30, 0, 135);
  or.addColorStop(0, '#f0cf85');
  or.addColorStop(1, '#c98f34');
  x2.fillStyle = or;
  x2.fillText('XURRERIA', 512, 86, 860);
  const rotol = new T.CanvasTexture(c);
  rotol.colorSpace = T.SRGBColorSpace;
  rotol.anisotropy = 8;
  const signe = new T.Mesh(new T.PlaneGeometry(2.9, .45), detall(new T.MeshStandardMaterial({ map: rotol, roughness: .55 }), 'pintura', 1.3, .2, .45, .3));
  signe.rotation.y = Math.PI / 2;
  signe.position.set(xx + 1.275, 2.27, xz + 1.1);
  signe.receiveShadow = true;
  root.add(signe);
  pergola(-22.4, -17.1, 8.4, 1.6, 3.3, 5, false);
  // Tancat de taulons de la terrassa.
  for (const [z, w] of [[3.1, 2.95], [6.15, 2.95]]) paret(-16.7, .62, z, .05, 1.1, w);
  paret(-19.6, .62, 7.68, 5.8, 1.1, .05);
  for (const z of [1.6, 4.62, 7.66]) pinta(caixa(-16.7, .58, z, .08, 1.18, .08), 0x9a6233);
  for (const [x, z, y] of [[-18.2, 3.2, 2.5], [-18.6, 3.5, 2.25], [-18.1, 6.2, 2.55], [-20, 4.8, 2.35]]) {
    pinta(tub(v(x, y + .12, z), v(x, 3.3, z), .006, 4), 0x1a1a1a);
    pinta(new T.CylinderGeometry(.06, .21, .27, 16, 3, true).translate(x, y, z), 0x7d6340);
  }

  // ---- Carrer i pisos de maó, darrere de qui tira ----
  formigo.push(caixa(2, .03, 19.6, 60, .1, 2.4));
  pinta(caixa(2, .012, 24, 70, .03, 6.4), 0x3d3f41);
  pinta(caixa(2, .029, 21.4, 70, .004, .12), 0xc4c4bc);
  formigo.push(caixa(2, .05, 28.4, 70, .12, 2.4));
  const pisos = document.createElement('canvas');
  pisos.width = pisos.height = 512;
  const q = pisos.getContext('2d')!;
  q.fillStyle = '#9a5a40';
  q.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 6) for (let x = (y / 6 % 2) * 7; x < 512; x += 14) { q.fillStyle = `rgba(${90 + (x * 7 + y * 13) % 90},${50 + (x + y * 3) % 40},38,.35)`; q.fillRect(x, y, 13, 5); }
  for (const y of [40, 296]) {
    q.fillStyle = '#cfc8ba';
    q.fillRect(0, y + 176, 512, 18);
    for (const x of [50, 300]) {
      q.fillStyle = '#d8d3c7'; q.fillRect(x - 8, y - 8, 156, 156);
      q.fillStyle = '#222a30'; q.fillRect(x, y, 140, 140);
      q.fillStyle = '#c9c4b6'; for (let k = 0; k < 9 + (x + y) % 7; k++) q.fillRect(x, y + k * 6, 140, 4);
    }
  }
  const facana = new T.CanvasTexture(pisos);
  facana.colorSpace = T.SRGBColorSpace;
  facana.wrapS = facana.wrapT = T.RepeatWrapping;
  facana.repeat.set(10, 1.7);
  const bloc = new T.Mesh(new T.BoxGeometry(64, 10.5, 9), new T.MeshStandardMaterial({ map: facana, roughness: .9 }));
  bloc.position.set(3, 5.2, 42);
  root.add(bloc);

  // ---- Malles ----
  const net = (gs: T.BufferGeometry[]) => mergeGeometries(gs.map((g) => { const n = g.index ? g.toNonIndexed() : g; return n; }));
  taulons.wrapS = taulons.wrapT = T.RepeatWrapping;
  const uvFusta = llates.map((g, i) => { const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getY(k) * .1 + i * .137, uv.getX(k) * 4); return g; });
  const malles: [T.BufferGeometry[], T.Material][] = [
    [pintades, detall(new T.MeshStandardMaterial({ vertexColors: true, roughness: .62 }), 'pintura', 2.3, .3, .5, .35)],
    [metall, galvanitzat],
    [formigo, detall(new T.MeshStandardMaterial({ color: 0x9c9b97, roughness: .82 }), 'pintura', .42, .1, .35, .34)],
    [fustes, new T.MeshStandardMaterial({ map: taulons, color: new T.Color(1.25, 1.12, 1.02), roughness: .72 })],
    [uvFusta, new T.MeshStandardMaterial({ map: fusta.map, color: 0x3c4044, roughness: .9 })],
  ];
  for (const [gs, mat] of malles) {
    const m = new T.Mesh(net(gs), mat);
    m.castShadow = !baixa || mat === galvanitzat;
    m.receiveShadow = true;
    root.add(m);
  }
}
