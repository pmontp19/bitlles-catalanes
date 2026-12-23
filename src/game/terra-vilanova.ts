// Sauló de la pista de Vilanova. El gra surt d'una foto del camp; aquí hi afegim el que passa a escala de metres:
// clapes seques i humides, sorra remoguda on es planta i es tira, molsa a les barres i herba fora del camp.
import * as THREE from 'three';
import { BASSES } from './materials-pbr';

/** Límits del camp: 15 pistes de 2 m. La nostra (x = 0) és la 7. */
export const CAMP = { x0: -14.5, x1: 18.5, zf: -5.5, zb: 15.5 } as const;
export const PISTES = 15, PISTA_NOSTRA = 7;
/** Trams (z inicial, z final) de les barres de formigó que separen pistes. */
export const BARRES = [[-.02, .8], [7.1, 8], [10.6, 11.5]] as const;
const COSTAT = 2.1;

export function terraVilanova(mapes: { map: THREE.Texture; normalMap: THREE.Texture; arm: THREE.Texture; trepig: THREE.Texture },
  mullat: { value: number }, baixa: boolean) {
  const mida = 150;
  for (const t of [mapes.map, mapes.normalMap, mapes.arm]) { t.repeat.set(mida / COSTAT, mida / COSTAT); t.anisotropy = baixa ? 4 : 16; }
  mapes.trepig.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({
    map: mapes.map, normalMap: mapes.normalMap, roughnessMap: mapes.arm, aoMap: mapes.arm, roughness: 1, metalness: 0,
    normalScale: new THREE.Vector2(1.15, 1.15),
  });
  const f = (n: number) => n.toFixed(3);
  m.onBeforeCompile = (s) => {
    s.uniforms.mullat = mullat;
    s.uniforms.trepig = { value: mapes.trepig };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vTerra;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvTerra = ( modelMatrix * vec4( transformed, 1. ) ).xz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vTerra; uniform float mullat; uniform sampler2D trepig; ${BASSES}
        vec3 petja; float remogut;`)
      .replace('#include <map_fragment>', /* glsl */ `
        vec2 w = vTerra;
        float n1 = bSoroll( w * .31 + 5. ), n2 = bSoroll( w * 1.45 + 21. ), n3 = bSoroll( w * 6.3 );
        vec4 gra = texture2D( map, vMapUv );
        ${baixa ? '' : `// Segona lectura girada: la rajola de 2 m no es reconeix.
        vec2 g2 = mat2( .8, .6, - .6, .8 ) * vMapUv * .83 + .37;
        gra = mix( gra, texture2D( map, g2 ), smoothstep( .38, .62, bSoroll( w * .9 + 40. ) ) );`}
        // Zones: dins del camp, a tocar de la tanca i a fora.
        float dins = min( min( w.x - ${f(CAMP.x0)}, ${f(CAMP.x1)} - w.x ), min( w.y - ${f(CAMP.zf)}, ${f(CAMP.zb)} - w.y ) );
        // On es trepitja: la plantada, on cauen els bitllots i les dues línies de tir.
        float usat = max( exp( - pow( ( w.y - .1 ) / 1.7, 2. ) ), .75 * exp( - pow( ( w.y - 11.9 ) / 1.3, 2. ) ) );
        usat = max( usat, .5 * exp( - pow( ( w.y - 8.4 ) / 1.1, 2. ) ) );
        remogut = clamp( usat * ( .45 + .9 * n2 ) + .22 * n1, 0., 1. ) * ( dins > 0. ? 1. : .55 );
        petja = texture2D( trepig, vec2( w.x, - w.y ) / 2.6 + vec2( .1, .45 ) ).rgb;
        vec3 to = mix( vec3( .86, .94, 1.02 ), vec3( 1.02, 1.0, .90 ), smoothstep( .25, .8, n2 * .55 + n1 * .5 ) );
        to = mix( to, vec3( 1.06, 1.02, .88 ), usat * .5 );            // Sorra nova, més rossa.
        to *= .87 + .22 * n1 + .12 * n3;
        to *= 1. - .3 * smoothstep( .58, .8, bSoroll( w * .55 + 71. ) * .75 + n2 * .3 ) * ( 1. - usat ); // Clapes d'humitat.
        to *= mix( 1., .72 + .56 * petja.b, remogut );
        gra.rgb *= to;
        // Herba curta: arran de la tanca i a clapes a fora.
        float h = bSoroll( w * .8 + 13. ) * .55 + n2 * .25 + bSoroll( w * 17. ) * .3;
        float vora = 1. - smoothstep( .0, .55, abs( dins + .12 ) );
        float fora = dins < 0. ? .5 * smoothstep( .0, - 1.4, dins ) : 0.;
        float verd = smoothstep( .62, .86, h + .34 * vora + fora * .42 - ( dins > .6 ? .12 : 0. ) );
        // Molsa al peu de les barres.
        float bx = abs( w.x - ( floor( w.x * .5 ) * 2. + 1. ) );
        float bz = min( abs( w.y - .39 ) - .41, min( abs( w.y - 7.55 ) - .45, abs( w.y - 11.05 ) - .45 ) );
        float peu = dins > 0. ? 1. - smoothstep( .035, .035 + .10 * n3 + .02, length( vec2( bx, max( bz, 0. ) ) ) ) : 0.;
        gra.rgb *= 1. - .42 * peu;
        verd = max( verd, peu * smoothstep( .45, .7, bSoroll( w * 11. + 3. ) ) * .75 * ( w.y > 3. ? 1. : .25 ) );
        gra.rgb = mix( gra.rgb, mix( vec3( .085, .10, .028 ), vec3( .20, .20, .07 ), n3 ) * ( .45 + 1.5 * gra.g ), verd * .8 );
        diffuseColor *= gra;
        float bassa = mullat > 0. ? basses( w ) * mullat : 0.;
        diffuseColor.rgb *= 1. - .5 * bassa;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, .05, bassa );')
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        vec2 pp = ( petja.rg - .5 ) * 2. * remogut * 1.25;
        // Ondulació suau de tot el camp: amb el sol ras fa llums i ombres llargues.
        vec2 on = vec2( bSoroll( w * 1.1 + vec2( .06, 0. ) ) - bSoroll( w * 1.1 - vec2( .06, 0. ) ), bSoroll( w * 1.1 + vec2( 0., .06 ) ) - bSoroll( w * 1.1 - vec2( 0., .06 ) ) );
        normal = normalize( normal + mat3( viewMatrix ) * vec3( pp.x - on.x * .5, 0., - pp.y - on.y * .5 ) );
        normal = normalize( mix( normal, mat3( viewMatrix ) * vec3( 0., 1., 0. ), bassa * .97 ) );`);
  };
  const g = new THREE.PlaneGeometry(mida, mida);
  return { geometria: g, material: m };
}
