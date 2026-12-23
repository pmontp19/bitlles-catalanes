// Ombres dels arbres i del decorat que queden fora del mapa d'ombres del sol. Amb el sol baix, un arbre de 6 m
// fa 20 m d'ombra: es projecta una sola vegada sobre el terra (y = 0) i tots els materials la llegeixen.
import * as THREE from 'three';

/** Centre i mig costat (m) del quadrat de terra que cobreix. */
const CENTRE = [2, 0] as const, MIG = 30;
/** Alçada màxima que desa el mapa. R = cobertura, G = alçada del que fa l'ombra. */
const ALT_MAX = 12;

const uniforms = {
  llunyMapa: { value: null as THREE.Texture | null },
  /** Desplaçament de l'ombra per metre d'alçada (xz) i força (0 = sense ombra). */
  llunySol: { value: new THREE.Vector3() },
};

/** Fa que un material estàndard rebi les ombres llunyanes. Es pot cridar després de qualsevol altre pedaç. */
export function rebOmbraLlunyana<M extends THREE.Material>(m: M): M {
  if (!(m instanceof THREE.MeshStandardMaterial) || m.userData.llunyana) return m;
  m.userData.llunyana = true;
  const abans = m.onBeforeCompile, clau = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    abans.call(m, s, r);
    Object.assign(s.uniforms, uniforms);
    s.fragmentShader = s.fragmentShader
      .replace('#include <lights_pars_begin>', `uniform sampler2D llunyMapa; uniform vec3 llunySol; float llumLlunyana = 1.;
        ${THREE.ShaderChunk.lights_pars_begin.replace('light.color = directionalLight.color;', 'light.color = directionalLight.color * llumLlunyana;')}`)
      .replace('#include <lights_fragment_begin>', /* glsl */ `
        vec3 llP = cameraPosition - vViewPosition * mat3( viewMatrix );
        vec2 llUv = ( llP.xz - llunySol.xy * max( llP.y, 0. ) - vec2( ${CENTRE[0].toFixed(1)}, ${CENTRE[1].toFixed(1)} ) ) / ${(MIG * 2).toFixed(1)} + .5;
        vec2 llMida = vec2( textureSize( llunyMapa, 0 ) );
        // Penombra: a 20 m, el disc solar esborra tot el que fa menys d'un pam.
        float llNivell = max( log2( llMida.x / 1024. ) + .35, log2( length( fwidth( llUv ) ) * llMida.x ) );
        vec2 llP2 = 1.1 / llMida;
        vec2 llT = ( textureLod( llunyMapa, llUv + llP2, llNivell ).rg + textureLod( llunyMapa, llUv - llP2, llNivell ).rg
          + textureLod( llunyMapa, llUv + vec2( llP2.x, - llP2.y ), llNivell ).rg + textureLod( llunyMapa, llUv + vec2( - llP2.x, llP2.y ), llNivell ).rg ) * .25;
        // Només tapa el sol el que és més amunt: així cap objecte no es fa ombra a si mateix.
        float llAlt = llT.g / max( llT.r, .004 ) * ${ALT_MAX.toFixed(1)};
        float llS = llT.r * smoothstep( .12, .45, llAlt - llP.y );
        vec2 llV = smoothstep( vec2( .5 ), vec2( .47 ), abs( llUv - .5 ) );
        llumLlunyana = 1. - llS * llunySol.z * llV.x * llV.y;
        #include <lights_fragment_begin>`);
  };
  m.customProgramCacheKey = () => clau + '|llunyana';
  m.needsUpdate = true;
  return m;
}

/** Aplica el pedaç a tota una escena. */
export function totRepOmbraLlunyana(root: THREE.Object3D) {
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) for (const m of [o.material].flat()) rebOmbraLlunyana(m);
  });
}

export function creaOmbraLlunyana(renderer: THREE.WebGLRenderer, objectes: THREE.Object3D[], baixa: boolean) {
  const mida = baixa ? 1024 : 2048;
  const rt = new THREE.WebGLRenderTarget(mida, mida, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
  uniforms.llunyMapa.value = rt.texture;
  const mat = new THREE.ShaderMaterial({
    uniforms: { sol: { value: new THREE.Vector2() } },
    side: THREE.DoubleSide, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: `uniform vec2 sol; varying float alt;
      void main() {
        vec4 p = vec4( position, 1. );
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        p = modelMatrix * p;
        alt = p.y;
        vec2 q = ( p.xz - sol * max( p.y, 0. ) - vec2( ${CENTRE[0].toFixed(1)}, ${CENTRE[1].toFixed(1)} ) ) / ${MIG.toFixed(1)};
        gl_Position = vec4( q, 0., 1. );
      }`,
    fragmentShader: `varying float alt; void main() { gl_FragColor = vec4( 1., alt / ${ALT_MAX.toFixed(1)}, 0., 1. ); }`,
  });
  const escena = new THREE.Scene();
  escena.background = new THREE.Color(0, 0, 0);
  // Còpies que comparteixen geometria: l'escena bona no es toca.
  for (const o of objectes) o.updateWorldMatrix(true, true);
  for (const arrel of objectes) arrel.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.userData.senseOmbra) return;
    let c: THREE.Mesh;
    if (o instanceof THREE.InstancedMesh) {
      const i = new THREE.InstancedMesh(o.geometry, mat, o.count);
      i.instanceMatrix = o.instanceMatrix;
      c = i;
    } else c = new THREE.Mesh(o.geometry, mat);
    c.matrixAutoUpdate = false;
    c.matrix.copy(o.matrixWorld);
    c.frustumCulled = false;
    escena.add(c);
  });
  const cam = new THREE.Camera();
  /** `sol`: direcció cap al sol. `forca`: 1 amb cel serè, gairebé 0 si és núvol. */
  return (sol: THREE.Vector3, forca: number) => {
    const { value: v } = uniforms.llunySol;
    v.set(sol.x / sol.y, sol.z / sol.y, forca);
    mat.uniforms.sol.value.set(v.x, v.y);
    const abans = renderer.getRenderTarget(), to = renderer.toneMapping, ombres = renderer.shadowMap.needsUpdate;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(escena, cam);
    renderer.setRenderTarget(abans);
    renderer.toneMapping = to;
    renderer.shadowMap.needsUpdate = ombres;
  };
}
