// Peces de shader comunes a tot el realisme: corba de càmera, ombres amb penombra i detall PBR
// projectat (normal + rugositat) per al decorat, que no té UV pensades per a textures.
import * as THREE from 'three';

const chunks = THREE.ShaderChunk as Record<string, string>;

function substitueix(chunk: string, abans: string, despres: string) {
  if (!chunks[chunk].includes(abans)) throw new Error(`three.js ha canviat: ${chunk}`);
  chunks[chunk] = chunks[chunk].replace(abans, despres);
}

/**
 * Corba de càmera única (`CustomToneMapping`): AgX amb més contrast, color i ombres lleugerament fredes.
 * La fan servir el postprocessat, el render directe (`?q=baixa`) i el bitllot a la mà, així tot surt de la mateixa càmera.
 */
function corbaDeCamera() {
  substitueix('tonemapping_pars_fragment', 'vec3 CustomToneMapping( vec3 color ) { return color; }', /* glsl */ `
vec3 CustomToneMapping( vec3 color ) {
  color = pow( AgXToneMapping( color ), vec3( 1. / 2.2 ) );
  color = mix( color, color * color * ( 3. - 2. * color ), .62 );
  float l = dot( color, vec3( .2126, .7152, .0722 ) );
  color = max( l + ( color - l ) * 1.13, 0. );
  color *= mix( vec3( .975, .995, 1.03 ), vec3( 1.018, 1., .972 ), smoothstep( .05, .8, l ) );
  return clamp( pow( color, vec3( 2.2 ) ), 0., 1. );
}`);
}

/** Soroll de gradient entrellaçat: el TAA el promitja al llarg dels fotogrames. */
export const SOROLL = /* glsl */ `
float soroll( vec2 p, float f ) { p += 5.588238 * f; return fract( 52.9829189 * fract( dot( p, vec2( .06711056, .00583715 ) ) ) ); }`;

/** Fotogrames abans de repetir el patró de soroll i de jitter. */
export const CICLE = 16;

/** Codifica mida del sol (mil·lèsimes de radiant) i fotograma a `shadow.radius`, l'únic uniform que arriba a tots els materials. */
export const radiOmbra = (sol: number, fotograma: number) => Math.round(sol * 1000) + (fotograma % CICLE + 0.5) / CICLE;

/**
 * Ombres amb penombra física (PCSS): nítides on la bitlla toca el terra i més suaus com més lluny és
 * l'objecte que les fa. Substitueix el PCF de three; el soroll l'elimina el TAA, per això només va a `alta`.
 */
function ombresAmbPenombra(cam: { left: number; right: number; top: number; bottom: number; near: number; far: number }) {
  const f = (n: number) => n.toFixed(4);
  const mida = `vec3( ${f(cam.right - cam.left)}, ${f(cam.top - cam.bottom)}, ${f(cam.far - cam.near)} )`;
  const inici = chunks.shadowmap_pars_fragment.indexOf('vec2 texelSize = vec2( 1.0 ) / shadowMapSize;');
  const final = chunks.shadowmap_pars_fragment.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )');
  if (inici < 0 || final < inici) throw new Error('three.js ha canviat: shadowmap_pars_fragment');
  chunks.shadowmap_pars_fragment = chunks.shadowmap_pars_fragment.slice(0, inici)
    + 'shadow = shadowMapSize.x < 2048. ? ombraFocus( shadowMap, shadowCoord.xyz, pla, shadowRadius ) : penombra( shadowMap, shadowCoord.xyz, pla, shadowRadius );\n' + chunks.shadowmap_pars_fragment.slice(final);
  // Les derivades s'han de calcular fora de la branca.
  substitueix('shadowmap_pars_fragment', 'shadowCoord.z += shadowBias;', `shadowCoord.z += shadowBias;
    #if defined( SHADOWMAP_TYPE_PCF )
      vec2 pla = pendent( shadowCoord.xyz );
    #endif`);
  substitueix('shadowmap_pars_fragment', 'float getShadow(', /* glsl */ `
  #if defined( SHADOWMAP_TYPE_PCF )
  ${SOROLL}
  const vec3 MIDA_OMBRA = ${mida};
  // Profunditat del receptor per unitat d'UV: evita que una superfície es faci ombra a si mateixa.
  vec2 pendent( vec3 c ) {
    vec3 a = dFdx( c ), b = dFdy( c );
    float det = a.x * b.y - a.y * b.x;
    return abs( det ) < 1e-14 ? vec2( 0. ) : vec2( b.y * a.z - a.y * b.z, a.x * b.z - b.x * a.z ) / det;
  }
  vec2 mostra( int i, float n, float gir ) {
    float a = float( i ) * 2.39996323 + gir;
    return sqrt( ( float( i ) + .5 ) / n ) * vec2( cos( a ), sin( a ) ) / MIDA_OMBRA.xy;
  }
  // Els focus de nit tenen projecció pròpia i un mapa més petit: penombra de mida fixa.
  float ombraFocus( sampler2D mapa, vec3 c, vec2 pla, float codi ) {
    float gir = 6.2831853 * soroll( gl_FragCoord.xy, floor( fract( codi ) * ${CICLE}. ) ), llum = 0.;
    for ( int i = 0; i < 6; i ++ ) {
      vec2 o = mostra( i, 6., gir ) * MIDA_OMBRA.xy * .0012;
      llum += step( c.z + clamp( dot( pla, o ), - .004, .004 ), unpackRGBAToDepth( texture2D( mapa, c.xy + o ) ) );
    }
    return llum / 6.;
  }
  float penombra( sampler2D mapa, vec3 c, vec2 pla, float codi ) {
    float sol = floor( codi ) * .001;
    float gir = 6.2831853 * soroll( gl_FragCoord.xy, floor( fract( codi ) * ${CICLE}. ) );
    float cerca = clamp( sol * 7., .012, .11 ), marge = .16 / MIDA_OMBRA.z;
    float suma = 0., n = 0.;
    for ( int i = 0; i < 6; i ++ ) {
      vec2 o = mostra( i, 6., gir ) * cerca;
      float d = unpackRGBAToDepth( texture2D( mapa, c.xy + o ) );
      if ( d < c.z + clamp( dot( pla, o ), - marge, marge ) - .0002 ) { suma += d; n ++; }
    }
    if ( n < .5 ) return 1.;
    float radi = clamp( ( c.z - suma / n ) * MIDA_OMBRA.z * sol, .006, cerca );
    float llum = 0.;
    for ( int i = 0; i < 12; i ++ ) {
      vec2 o = mostra( i, 12., gir ) * radi;
      llum += step( c.z + clamp( dot( pla, o ), - marge, marge ) - .0001, unpackRGBAToDepth( texture2D( mapa, c.xy + o ) ) );
    }
    // El mapa s'acaba: esvaïm l'ombra abans del límit perquè no es vegi el tall.
    vec2 vora = smoothstep( vec2( 0. ), vec2( .07 ), c.xy ) * smoothstep( vec2( 0. ), vec2( .07 ), 1. - c.xy );
    return mix( 1., llum / 12., vora.x * vora.y );
  }
  #endif

  float getShadow(`);
}

/** El mapa d'ombres ha de desar la cara que mira al sol: la de darrere d'una bitlla a terra toca el sauló i no faria ombra. */
export function ombraFrontal<M extends THREE.Material>(m: M): M {
  if (m.side === THREE.FrontSide) m.shadowSide = THREE.FrontSide;
  return m;
}

let preparat = false;
/** Cal cridar-la abans de compilar cap material. */
export function preparaShaders(penombra: Parameters<typeof ombresAmbPenombra>[0] | null) {
  if (preparat) return;
  preparat = true;
  corbaDeCamera();
  if (penombra) ombresAmbPenombra(penombra);
}

/**
 * Marca un material que es mou sense velocitat coneguda (pluja, pols, guia): escriu a l'alfa de la imatge
 * quant tapa el fons i el TAA hi confia més en el fotograma actual que en la història.
 */
export function reactiu<M extends THREE.Material>(m: M): M {
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.SrcAlphaFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.ZeroFactor;
  m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  return m;
}

// ---------- Mapes de detall: RG = pendent, B = rugositat, A = to ----------

/** Converteix una alçada (0..1, que es repeteix) en un mapa de detall. */
function mapaDetall(mida: number, alcada: Float32Array, forca: number, rugositat: (i: number) => number, to: (i: number) => number,
  inclinacio: (i: number) => readonly [number, number] = () => [0, 0]) {
  const dades = new Uint8Array(mida * mida * 4);
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < mida; y++) for (let x = 0; x < mida; x++) {
    const i = y * mida + x, h = (dx: number, dy: number) => alcada[((y + dy + mida) % mida) * mida + (x + dx + mida) % mida];
    const [ix, iy] = inclinacio(i);
    dades[i * 4] = byte(.5 + ix + (h(-1, 0) - h(1, 0)) * forca);
    dades[i * 4 + 1] = byte(.5 + iy + (h(0, -1) - h(0, 1)) * forca);
    dades[i * 4 + 2] = byte(rugositat(i));
    dades[i * 4 + 3] = byte(to(i));
  }
  const t = new THREE.DataTexture(dades, mida, mida);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

const MIDA = 256;
function atzar(llavor: number) { return () => (llavor = llavor * 16807 % 2147483647) / 2147483647; }

/** Soroll suau que es repeteix, amb `octaves` capes a partir de `cel·les` per costat. */
function fbm(celles: number, octaves: number, r: () => number) {
  const out = new Float32Array(MIDA * MIDA);
  let pes = .5;
  for (let o = 0; o < octaves; o++, celles *= 2, pes /= 2) {
    const g = Float32Array.from({ length: celles * celles }, r);
    for (let y = 0; y < MIDA; y++) for (let x = 0; x < MIDA; x++) {
      const u = x / MIDA * celles, v = y / MIDA * celles, i = Math.floor(u), j = Math.floor(v);
      const s = (t: number) => t * t * (3 - 2 * t), a = s(u - i), b = s(v - j);
      const q = (di: number, dj: number) => g[(j + dj) % celles * celles + (i + di) % celles];
      out[y * MIDA + x] += pes * ((q(0, 0) * (1 - a) + q(1, 0) * a) * (1 - b) + (q(0, 1) * (1 - a) + q(1, 1) * a) * b);
    }
  }
  return out;
}

/** Zenc galvanitzat: flors de cristall, cadascuna amb inclinació, brillantor i to propis. */
function galvanitzat() {
  const r = atzar(71), n = 90;
  const llavors = Array.from({ length: n }, () => [r() * MIDA, r() * MIDA, r() - .5, r() - .5, r()]);
  const cristall = new Float32Array(MIDA * MIDA), brut = fbm(4, 5, r), pendents: [number, number][] = [];
  for (let y = 0; y < MIDA; y++) for (let x = 0; x < MIDA; x++) {
    let millor = Infinity, s = llavors[0];
    for (const l of llavors) {
      const dx = Math.abs(x - l[0]), dy = Math.abs(y - l[1]);
      const d = Math.min(dx, MIDA - dx) ** 2 + Math.min(dy, MIDA - dy) ** 2;
      if (d < millor) { millor = d; s = l; }
    }
    const i = y * MIDA + x;
    // El pendent és constant dins de cada cristall: sense junta marcada entre veïns.
    pendents[i] = [s[2] * .5, s[3] * .5];
    cristall[i] = s[4];
  }
  return mapaDetall(MIDA, brut, .5, (i) => .3 + .34 * cristall[i] + .3 * (brut[i] - .5), (i) => .34 + .22 * cristall[i] + .3 * brut[i], (i) => pendents[i]);
}

/** Pintura a l'aire lliure: pell de taronja, ratllades fines i pols clapada. */
function pintura() {
  const r = atzar(193), gra = fbm(32, 3, r), pols = fbm(3, 5, r), alcada = gra.map((g) => g * .5);
  const ratlla = new Float32Array(MIDA * MIDA);
  for (let k = 0; k < 46; k++) {
    let x = r() * MIDA, y = r() * MIDA;
    const a = r() * 6.28, llarg = 12 + r() * 60;
    for (let t = 0; t < llarg; t++, x += Math.cos(a), y += Math.sin(a)) {
      const i = (Math.floor(y + MIDA * 4) % MIDA) * MIDA + Math.floor(x + MIDA * 4) % MIDA;
      ratlla[i] = 1;
      alcada[i] -= .22;
    }
  }
  return mapaDetall(MIDA, alcada, .8, (i) => .32 + .5 * pols[i] + .22 * ratlla[i], (i) => .27 + .46 * pols[i] + .1 * ratlla[i]);
}

type Mapes = { galvanitzat: THREE.DataTexture; pintura: THREE.DataTexture };
let mapes: Mapes | null = null;
let relleu = true;
/** `?q=baixa`: el decorat llunyà es queda sense detall projectat (tres lectures de textura menys per píxel). */
export function senseRelleu() { relleu = false; }
type Detall = keyof Mapes;

/** Posició i normal del món cap al fragment, també amb instàncies. */
const MON_VERTEX = /* glsl */ `#include <project_vertex>
  vec4 monP = vec4( transformed, 1. );
  vec3 monN = objectNormal;
  #ifdef USE_INSTANCING
    monP = instanceMatrix * monP;
    monN = mat3( instanceMatrix ) * monN;
  #endif
  vMonP = ( modelMatrix * monP ).xyz;
  vMonN = mat3( modelMatrix ) * monN;`;

/**
 * Afegeix normal, rugositat i to projectats des dels tres eixos del món. Serveix per a qualsevol
 * geometria fixa del decorat, sense UV. `escala`: repeticions per metre.
 */
export function detall<M extends THREE.MeshStandardMaterial>(m: M, tipus: Detall, escala: number, forca = .35, rugositat = .4, to = .35): M {
  if (!relleu) return m;
  mapes ??= { galvanitzat: galvanitzat(), pintura: pintura() };
  const uniforms = { detMapa: { value: mapes[tipus] }, detParams: { value: new THREE.Vector4(escala, forca, rugositat, to) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMonP; varying vec3 vMonN;')
      .replace('#include <project_vertex>', MON_VERTEX);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMonP; varying vec3 vMonN; uniform sampler2D detMapa; uniform vec4 detParams;')
      .replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
        vec3 detW = pow( abs( normalize( vMonN ) ), vec3( 4. ) );
        detW /= detW.x + detW.y + detW.z;
        vec3 detQ = vMonP * detParams.x;
        vec4 detX = texture2D( detMapa, detQ.zy ), detY = texture2D( detMapa, detQ.xz ), detZ = texture2D( detMapa, detQ.xy );
        vec4 det = detX * detW.x + detY * detW.y + detZ * detW.z;
        diffuseColor.rgb *= 1. + ( det.a - .5 ) * 2. * detParams.w;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp( roughnessFactor + ( det.b - .5 ) * detParams.z, .05, 1. );`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        vec2 detA = detX.xy - .5, detB = detY.xy - .5, detC = detZ.xy - .5;
        vec3 detN = detW.x * vec3( 0., detA.y, detA.x ) + detW.y * vec3( detB.x, 0., detB.y ) + detW.z * vec3( detC.xy, 0. );
        normal = normalize( normal + mat3( viewMatrix ) * detN * detParams.y * 2. );`);
  };
  return m;
}

/** Normal i ARM (rugositat a G) a partir d'una foto de color que es repeteix: el fosc és fons. */
export function relleuDeFoto(foto: THREE.Texture, forca: number) {
  const img = foto.image as HTMLImageElement;
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(img, 0, 0, 512, 512);
  const src = x.getImageData(0, 0, 512, 512).data;
  const alt = new Float32Array(512 * 512);
  for (let i = 0; i < alt.length; i++) alt[i] = (src[i * 4] + src[i * 4 + 1] + src[i * 4 + 2]) / 765;
  const pinta = (f: (i: number, h: (dx: number, dy: number) => number) => [number, number, number]) => {
    const d = document.createElement('canvas');
    d.width = d.height = 512;
    const ctx = d.getContext('2d')!, img = ctx.createImageData(512, 512);
    for (let yy = 0; yy < 512; yy++) for (let xx = 0; xx < 512; xx++) {
      const i = yy * 512 + xx;
      img.data.set([...f(i, (dx, dy) => alt[((yy + dy + 512) % 512) * 512 + (xx + dx + 512) % 512]), 255], i * 4);
    }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(d);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.copy(foto.repeat);
    t.anisotropy = 4;
    return t;
  };
  return {
    // El canvas té l'eix Y cap avall i la textura cap amunt.
    normal: pinta((_, h) => {
      const nx = (h(-1, 0) - h(1, 0)) * forca, ny = (h(0, 1) - h(0, -1)) * forca, l = Math.hypot(nx, ny, 1);
      return [127.5 + 127.5 * nx / l, 127.5 + 127.5 * ny / l, 127.5 + 127.5 / l];
    }),
    arm: pinta((i) => [255, 255 * Math.min(1, .72 + .4 * (1 - alt[i])), 0]),
  };
}

/** Terreny xop: on s'acumula l'aigua. El comparteixen el material del sauló i els reflexos del postprocessat. */
export const BASSES = /* glsl */ `
// Enter exacte (floor) i desplaçat: si el producte caigués just sobre un enter, cada GPU arrodoniria diferent a banda i banda
// de la cel·la i les basses es tallarien en quadrats.
float bHash( vec2 i ) { vec3 q = fract( ( floor( i + .5 ) + 411.37 ).xyx * vec3( .1031, .1030, .0973 ) ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float bSoroll( vec2 p ) {
  vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f );
  return mix( mix( bHash( i ), bHash( i + vec2( 1., 0. ) ), f.x ), mix( bHash( i + vec2( 0., 1. ) ), bHash( i + 1. ), f.x ), f.y );
}
float basses( vec2 p ) {
  p += ( vec2( bSoroll( p * 1.3 + 3.1 ), bSoroll( p * 1.3 + 17.7 ) ) - .5 ) * 1.5; // Trenca la quadrícula.
  return smoothstep( .54, .66, bSoroll( p * vec2( .85, .6 ) + 7.3 ) * .7 + bSoroll( p * 2.6 ) * .22 + bSoroll( p * 9. ) * .08 );
}`;

/** Sauló que es mulla: `mullat` va de 0 (sec) a 1 (pluja). */
export function terraMullat(m: THREE.MeshStandardMaterial, mullat: { value: number }) {
  m.onBeforeCompile = (s) => {
    s.uniforms.mullat = mullat;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vTerra;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvTerra = ( modelMatrix * vec4( transformed, 1. ) ).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vTerra; uniform float mullat; ${BASSES}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float bassa = mullat > 0. ? basses( vTerra ) * mullat : 0.;
        diffuseColor.rgb *= 1. - .5 * bassa;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, .05, bassa );')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize( mix( normal, mat3( viewMatrix ) * vec3( 0., 1., 0. ), bassa * .97 ) );');
  };
}
