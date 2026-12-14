import * as T from 'three';
import dia from '../../models/llum.json';
import { projectors } from './escenari-vilanova';
import type { Ambient } from './temps';
import type { GameScene } from './scene';

// Referència de Blender del 15 de juliol (scripts/llum.py). El tir apunta al nord
// de l'escena. A les 22 h el sol ja és sota l'horitzó i hi deixem llum de farciment.
const llum = {
  ...dia,
  nit: { baix: 0x293855, alt: 0x040d22, sol: 0xe0ecff, dir: [-0.42, 0.89, 0.16], intensitat: 0.38, difusa: .32 },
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
    tint: { value: new T.Color() },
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
      uniform vec3 baix, alt, sol, tint;
      uniform float cobertura, rellotge, llumDia;
      uniform sampler2D mapa;
      void main(){
        vec3 d=normalize(direccio);
        float h=clamp(d.y,0.,1.);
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
        // La calitja il·lumina l'horitzó i rebaixa el blau del panorama.
        vec3 dia=mix(foto,vec3(.15+.80*gris),cobertura);
        float calitja=llumDia*(1.-cobertura)*(.10+.20*exp(-5.*h));
        dia=mix(dia*baix,color,.14+.55*cobertura+calitja);
        color=mix(dia,color,1.-smoothstep(.0,.06,h));
        color=mix(color,baix*(.56+.52*gris),cobertura*nuvol);
        // Disc solar de 0,53 graus. El vel lluminós s'acosta al blanc sense cremar els núvols.
        float llum=clamp(dot(d,sol),0.,1.);
        float radi=length(d-sol);
        float marge=max(fwidth(radi)*.5,.0001);
        float disc=1.-smoothstep(.00463-marge,.00463+marge,radi);
        float resplendor=.28*pow(llum,18.)+.31*pow(llum,160.)+disc;
        color=mix(color,mix(tint,vec3(.98),.5),min(.96,resplendor)*(1.-cobertura)*llumDia);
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
    u.tint.value.copy(sun.color);
    sun.intensity = l.intensitat * (nit ? 1 : 1 - 0.93 * nuvol);
    sun.shadow.intensity = nit ? 0.55 : 1 - 0.8 * nuvol;
    hemi.color.set(nit ? 0x7094d7 : vespre ? 0xb9c0df : 0xc3dcf4);
    hemi.groundColor.set(nit ? 0x4c5569 : 0xead6bb);
    hemi.intensity = l.difusa + (nit ? 0 : .91 * nuvol);
    scene.environmentIntensity = nit ? 0.12 : vespre ? 0.42 : 0.43 + nuvol * 0.12;
    // Amb el sol baix, el vel de calitja al fons conserva el relleu dels arbres a contrallum.
    const clar = vespre ? .015 : hora === 'mati' ? .012 : .009;
    scene.fog = new T.FogExp2(u.baix.value, { sol: clar, nuvol: 0.016, pluja: 0.031, boira: 0.063 }[temps]);
    terra.color.set(plou ? 0x837668 : 0xd3c6b8);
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
