import * as T from 'three';
import { projectors } from './escenari-vilanova';
import type { Ambient } from './temps';
import type { GameScene } from './scene';

// Colors de l'horitzó i del zenit, direcció i temperatura del sol.
const llum = {
  mati: { baix: 0xffdcb3, alt: 0x538cc7, sol: 0xffdaa1, dir: [-0.85, 0.44, 0.32], intensitat: 3.2 },
  migdia: { baix: 0xd7e9ff, alt: 0x1664b1, sol: 0xfff8ec, dir: [-0.15, 0.96, 0.23], intensitat: 3.9 },
  tarda: { baix: 0xe7effd, alt: 0x1265b8, sol: 0xffedcd, dir: [0.75, 0.54, 0.42], intensitat: 4.1 },
  vespre: { baix: 0xffac69, alt: 0x454577, sol: 0xff9752, dir: [0.86, 0.18, -0.46], intensitat: 3.5 },
  nit: { baix: 0x293855, alt: 0x040d22, sol: 0xe0ecff, dir: [-0.42, 0.89, 0.16], intensitat: 0.38 },
};

export function atmosfera(
  gs: GameScene,
  terra: T.MeshStandardMaterial,
  focus: T.MeshStandardMaterial,
  baixa: boolean,
  panorama: T.Texture,
) {
  const { scene, sun, hemi } = gs;
  const u = {
    mapa: { value: panorama },
    baix: { value: new T.Color() },
    alt: { value: new T.Color() },
    sol: { value: new T.Vector3() },
    cobertura: { value: 0 },
    rellotge: { value: 0 },
    llumDia: { value: 1 },
  };
  const cel = new T.Mesh(
    new T.SphereGeometry(65, 32, 16),
    new T.ShaderMaterial({
      uniforms: u,
      side: T.BackSide,
      depthWrite: false,
      toneMapped: false,
      vertexShader: `varying vec3 direccio;
      void main(){ direccio = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: `varying vec3 direccio;
      uniform vec3 baix, alt, sol;
      uniform float cobertura, rellotge, llumDia;
      uniform sampler2D mapa;
      void main(){
        vec3 d=normalize(direccio);
        float h=max(.0,d.y);
        vec3 color=mix(baix,alt,1.-exp(-4.4*h));
        float angle=atan(d.z,d.x)-atan(sol.z,sol.x);
        // Evita que el salt 1→0 del panorama activi el mipmap més borrós.
        vec2 st=vec2(.6+angle*.15915494+rellotge*.00027,.51+asin(h)*.31831);
        vec2 dx=dFdx(st), dy=dFdy(st);
        dx.x-=floor(dx.x+.5);
        dy.x-=floor(dy.x+.5);
        vec3 foto=textureGrad(mapa,st,dx,dy).rgb;
        st.x=fract(st.x);
        // Retira la brillantor solar del panorama. El disc segueix el sol 3D.
        float halo=length((st-vec2(.6,.81))*vec2(1.2,1.));
        foto=mix(alt,foto,smoothstep(.04,.115,halo));
        float gris=dot(foto,vec3(.3,.55,.15));
        float nuvol=smoothstep(.22,.86,gris)*smoothstep(.0,.04,h);
        vec3 dia=mix(foto,vec3(.15+.80*gris),cobertura);
        dia=mix(dia*baix,color,.14+.55*cobertura);
        color=mix(dia,color,1.-smoothstep(.0,.06,h));
        color=mix(color,baix*(.56+.52*gris),cobertura*nuvol);
        float llum=max(0.,dot(d,sol));
        color+=vec3(1.,.72,.38)*(pow(llum,35.)*.48+smoothstep(.99965,.99979,llum)*3.)*(1.-cobertura)*llumDia;
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  scene.add(cel);
  const aigua = new Float32Array((baixa ? 650 : 1900) * 6);
  for (let i = 0; i < aigua.length; i += 6) {
    const x = Math.random() * 16 - 8,
      y = Math.random() * 8,
      z = Math.random() * 23 - 7;
    aigua.set([x, y, z, x + 0.018, y - 0.14, z + 0.012], i);
  }
  const pos = new T.BufferAttribute(aigua, 3);
  const gotes = new T.LineSegments(
    new T.BufferGeometry().setAttribute('position', pos),
    new T.LineBasicMaterial({ color: 0xc9dff0, transparent: true, opacity: 0.32, depthWrite: false }),
  );
  gotes.frustumCulled = false;
  scene.add(gotes);
  gs.tickers.push((dt) => {
    cel.position.copy(gs.camera.position);
    u.rellotge.value += dt;
    if (!gotes.visible) return;
    for (let i = 0; i < aigua.length; i += 6) {
      const y = (aigua[i + 1] + 8 - dt * 7) % 8;
      const x = ((aigua[i] + 8 + dt * 0.9) % 16) - 8;
      aigua[i] = x;
      aigua[i + 3] = x + 0.018;
      aigua[i + 1] = y;
      aigua[i + 4] = y - 0.14;
    }
    pos.needsUpdate = true;
  });
  const pols = gs.onKnockDown;
  gs.onKnockDown = (x, z) => {
    if (!gotes.visible) pols(x, z);
  };
  const fanals = projectors.map(([x, z, desti]) => {
    const llum = new T.SpotLight(0xffebc9, 0, 17, 0.73, 0.68, 2);
    llum.position.set(x, 7.85, z);
    llum.target.position.set(x * 0.65, 0, desti);
    scene.add(llum, llum.target);
    return llum;
  });
  return ({ hora, temps }: Ambient) => {
    const l = llum[hora],
      nit = hora === 'nit',
      vespre = hora === 'vespre',
      plou = temps === 'pluja';
    const nuvol = { sol: 0, nuvol: 0.79, pluja: 1, boira: 0.9 }[temps];
    u.cobertura.value = nuvol;
    u.llumDia.value = nit ? 0 : 1;
    const gris = new T.Color(nit ? 0x273651 : plou ? 0x8394a3 : 0xc4cdd3);
    u.baix.value.set(l.baix).lerp(gris, nuvol);
    u.alt.value.set(l.alt).lerp(gris, nuvol * 0.73);
    u.sol.value.fromArray(l.dir).normalize();
    sun.position.copy(u.sol.value).multiplyScalar(18).add(sun.target.position);
    sun.color.set(l.sol).lerp(new T.Color(0xe4eeff), nuvol);
    sun.intensity = l.intensitat * (nit ? 1 : 1 - 0.93 * nuvol);
    sun.shadow.intensity = nit ? 0.55 : 1 - 0.8 * nuvol;
    hemi.color.set(nit ? 0x7094d7 : vespre ? 0xaeacdf : 0xadcfff);
    hemi.groundColor.set(nit ? 0x4c5569 : 0xe9cca9);
    hemi.intensity = nit ? 0.32 : vespre ? 0.65 : 0.45 + nuvol * 1.15;
    scene.environmentIntensity = nit ? 0.12 : vespre ? 0.42 : 0.39 + nuvol * 0.14;
    scene.fog = new T.FogExp2(u.baix.value, { sol: 0.009, nuvol: 0.016, pluja: 0.031, boira: 0.063 }[temps]);
    terra.color.set(plou ? 0x837668 : 0xe4d2b4);
    terra.roughness = plou ? 0.34 : 0.98;
    gotes.visible = plou;
    focus.emissive.set(0xffefcd);
    focus.emissiveIntensity = nit ? 5 : vespre ? 1.5 : 0;
    for (const f of fanals) {
      f.visible = nit || vespre;
      f.intensity = nit ? 295 : vespre ? 54 : 0;
    }
  };
}
