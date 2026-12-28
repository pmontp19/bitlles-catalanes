import * as T from 'three';
import dia from '../../models/llum.json';
import { llumFons } from './arbres';
import { projectors } from './escenari-vilanova';
import { reactiu } from './materials-pbr';
import type { Clima } from './postproces';
import { creaSonda } from './sonda';
import type { Ambient } from './temps';
import type { GameScene } from './scene';

// Referència de Blender del 15 de juliol (scripts/llum.py), girada segons les fotos del camp: a la tarda el sol
// ve de la dreta de qui tira. La tarda és la de les fotos, un dia de desembre: sol a 17 graus i ombres de 20 m.
const gira = <L extends { dir: number[] }>(l: L): L => ({ ...l, dir: [-l.dir[0], l.dir[1], l.dir[2]] });
const llum = {
  mati: gira(dia.mati), migdia: gira(dia.migdia), vespre: gira(dia.vespre),
  tarda: { ...dia.tarda, dir: [.93, .306, .2], sol: '#ffdfad', baix: '#dbe6ea', alt: '#4478b4', intensitat: 3.5 },
  nit: { baix: 0x293855, alt: 0x040d22, sol: 0xe0ecff, dir: [-0.42, 0.89, 0.16], intensitat: 0.38, difusa: .32 },
};

export function atmosfera(
  gs: GameScene,
  terra: T.MeshStandardMaterial,
  focus: T.MeshStandardMaterial,
  baixa: boolean,
  panorama: T.Texture,
  clima: Clima,
  ombraLlunyana: (sol: T.Vector3, forca: number) => void,
  flux: { value: T.Color },
) {
  const { scene, sun, hemi } = gs;
  const fotografia = creaSonda(gs, baixa);
  const u = {
    mapa: { value: panorama },
    baix: { value: new T.Color() },
    alt: { value: new T.Color() },
    sol: { value: new T.Vector3() },
    tint: { value: new T.Color() },
    cobertura: { value: 0 },
    sere: { value: 0 },
    rellotge: { value: 0 },
    llumDia: { value: 1 },
    sonda: { value: 0 },
    vel: { value: 0 },
  };
  const cel = new T.Mesh(
    new T.SphereGeometry(65, 32, 16),
    new T.ShaderMaterial({
      uniforms: u,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 direccio;
      void main(){ direccio = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        // Sempre al fons de tot: si no, l'esfera talla els arbres que queden a més de 65 m.
        gl_Position.z = gl_Position.w * .999999; }`,
      fragmentShader: `varying vec3 direccio;
      uniform vec3 baix, alt, sol, tint;
      uniform float sere, cobertura, rellotge, llumDia, sonda, vel;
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
        // Cel serè d'hivern, com el de les fotos: els núvols només hi queden insinuats.
        dia=mix(mix(baix*vec3(.62,.80,.97),alt,smoothstep(0.,.55,h)),dia,max(cobertura,sere));
        float calitja=llumDia*(1.-cobertura)*(.10+.20*exp(-5.*h));
        dia=mix(dia*mix(vec3(1.),baix,max(cobertura,sere)),color,.14+.55*cobertura+calitja);
        color=mix(dia,color,1.-smoothstep(.0,.06,h));
        color=mix(color,baix*(.56+.52*gris),cobertura*nuvol);
        // Disc solar de 0,53 graus. El vel lluminós s'acosta al blanc sense cremar els núvols.
        float llum=clamp(dot(d,sol),0.,1.);
        float radi=length(d-sol);
        float marge=max(fwidth(radi)*.5,.0001);
        float disc=1.-smoothstep(.00463-marge,.00463+marge,radi);
        // Rang alt: les crestes dels núvols i el voltant del sol superen el blanc i la corba de càmera els comprimeix.
        color*=1.+1.1*nuvol*(1.-.75*cobertura)*llumDia;
        float obert=(1.-cobertura)*llumDia;
        color=mix(color,mix(tint,vec3(.98),.5)*1.7,min(.96,.28*pow(llum,18.)+.31*pow(llum,160.))*obert);
        // La sonda no veu el disc: el sol directe ja és una llum pròpia.
        color+=tint*disc*(1.-sonda)*60.*obert;
        // Amb boira o pluja el cel es fon amb el vel que tapa els arbres.
        color=mix(color,baix,vel*(1.-.45*h));
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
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
    reactiu(new T.LineBasicMaterial({ color: 0xc9dff0, transparent: true, opacity: 0.42, depthWrite: false })),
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
  const fanals = projectors.map(([x, z, desti], i) => {
    const llum = new T.SpotLight(0xffebc9, 0, 19, 0.73, 0.68, 2);
    llum.position.set(x, 8.4, z);
    llum.target.position.set(x * 0.55, 0, desti);
    // De nit, els dos focus de la plantada fan l'ombra de les bitlles. Amb tot quiet el mapa es reaprofita.
    if (!baixa && i < 2) {
      llum.castShadow = true;
      llum.shadow.autoUpdate = false;
      gs.llumsOmbra.push(llum);
      llum.shadow.mapSize.setScalar(1024);
      llum.shadow.camera.near = 3;
      llum.shadow.bias = -.0006;
      llum.shadow.normalBias = .012;
      llum.shadow.intensity = .85;
    }
    scene.add(llum, llum.target);
    return llum;
  });
  return ({ hora, temps, rebot: actiu = true }: Ambient) => {
    const l = llum[hora],
      nit = hora === 'nit',
      vespre = hora === 'vespre',
      plou = temps === 'pluja';
    const nuvol = { sol: 0, nuvol: 0.79, pluja: 1, boira: 0.9 }[temps];
    u.cobertura.value = nuvol;
    u.sere.value = nit ? 1 : hora === 'tarda' ? .05 : .4;
    u.llumDia.value = nit ? 0 : 1;
    const gris = new T.Color(nit ? 0x273651 : plou ? 0x8e979d : 0xc4cdd3);
    u.baix.value.set(l.baix).lerp(gris, nuvol);
    u.alt.value.set(l.alt).lerp(gris, nuvol * 0.73);
    u.sol.value.fromArray(l.dir).normalize();
    sun.position.copy(u.sol.value).multiplyScalar(18).add(sun.target.position);
    sun.color.set(l.sol).lerp(new T.Color(0xffffff), vespre ? .25 : 0).lerp(new T.Color(0xe4eeff), nuvol);
    u.tint.value.copy(sun.color);
    sun.intensity = l.intensitat * (nit ? 1 : 1.75 * (1 - 0.95 * nuvol));
    sun.shadow.intensity = nit ? 0.55 : 1 - 0.8 * nuvol;
    hemi.color.set(nit ? 0x7094d7 : vespre ? 0xb9c0df : 0xc3dcf4);
    hemi.groundColor.set(nit ? 0x4c5569 : 0xead6bb);
    // Amb el sol baix, el vel de calitja al fons conserva el relleu dels arbres a contrallum.
    const clar = vespre ? .015 : hora === 'mati' ? .012 : .009;
    const boira = (scene.fog = new T.FogExp2(u.baix.value, { sol: clar * .5, nuvol: 0.016, pluja: 0.031, boira: 0.063 }[temps]));
    terra.color.set(plou ? 0xa39a90 : 0xffffff);
    terra.roughness = plou ? 0.62 : 1;
    clima.boira = boira.density;
    u.vel.value = { sol: 0, nuvol: .08, pluja: .5, boira: .97 }[temps];
    clima.mullat.value = plou ? 1 : 0;
    clima.calitja = nit ? 0 : { sol: clar * (hora === 'tarda' ? .12 : .3), nuvol: .004, pluja: 0, boira: .02 }[temps];
    // Mig grau de disc solar, una mica exagerat. Els núvols el fan molt més gran.
    clima.sol = .012 + .05 * nuvol;
    gotes.visible = plou;
    focus.emissive.set(0xffefcd);
    focus.emissiveIntensity = nit ? 14 : vespre ? 5 : 0;
    for (const f of fanals) {
      f.visible = nit || vespre;
      f.intensity = nit ? 235 : vespre ? 60 : 0;
    }

    ombraLlunyana(u.sol.value, nit ? .4 : 1 - .9 * nuvol);

    // Llum indirecta: primer l'HDRI i el cel fan visible l'entorn, després la sonda el fotografia.
    hemi.intensity = l.difusa + (nit ? 0 : .91 * nuvol);
    scene.environmentRotation.set(0, 0, 0);
    scene.environmentIntensity = nit ? 0.12 : vespre ? 0.42 : 0.43 + nuvol * 0.12;
    u.sonda.value = 1;
    // Llum que torna el sauló: albedo (~0,4) per la suma del cel i el sol segons la seva alçada.
    const rebot = new T.Color(.42, .33, .25).multiply(sun.color.clone()
      .multiplyScalar(sun.intensity * u.sol.value.y / Math.PI).add(u.baix.value.clone().multiplyScalar(.45)));
    // Complement local de la sonda per a la fusta que passa a prop del terra.
    flux.value.copy(rebot)
      .add(new T.Color(0xffebc9).multiplyScalar(nit ? .38 : vespre ? .09 : 0))
      .multiplyScalar(actiu ? (plou ? .45 : 1) : 0);
    fotografia(cel, [gotes, ...gs.efimers()], rebot);
    u.sonda.value = 0;
    hemi.intensity = nit ? .16 : .1;
    scene.environmentIntensity = nit ? 1.15 : vespre ? 1.05 : .95 + .1 * nuvol;
    // Els arbres de foto duen el sol de tarda pintat: només en canviem la quantitat i el color.
    llumFons.value.copy(sun.color).lerp(new T.Color(0xffffff), .45).multiplyScalar(nit ? .035 : { mati: .72, migdia: .8, tarda: .74, vespre: .5 }[hora] * (1 - .42 * nuvol) * (plou ? .7 : 1));
    gs.renderer.toneMappingExposure = nit ? 1.25 : vespre ? 1.55 : (hora === 'migdia' ? .82 : 1.12) + { sol: 0, nuvol: .25, pluja: .6, boira: .15 }[temps];
    gs.ombresBrutes = true;
    gs.post?.talla();
  };
}
