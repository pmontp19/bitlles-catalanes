// Postprocessat del realisme (només `alta`). Tot en HDR lineal fins a l'última passada:
//
//   escena (jitter) → oclusió + contacte + llum volumètrica (½) → composició i reflexos del terra xop
//   → TAA amb reescalat → desenfocament de moviment → profunditat de camp (½) → resplendor → corba de càmera
//
// L'escena es renderitza a la resolució interna que decideix `Resolucio`; el TAA la porta a la de la pantalla.
import * as THREE from 'three';
import { BASSES, CICLE, radiOmbra, SOROLL } from './materials-pbr';
import { NIVELLS, Resolucio } from './resolucio';
import type { CameraMode, PostFX } from './scene';

/** Estat del temps que el postprocessat necessita. L'escriu l'atmosfera quan canvia l'hora o el cel. */
export type Clima = {
  /** 0 sec, 1 pluja: basses i reflexos. Uniform compartit amb el material del terra. */
  mullat: { value: number };
  /** Densitat de la calitja que el sol il·lumina (per metre). */
  calitja: number;
  /** Densitat de la boira dels materials (exp²): l'oclusió s'esvaeix amb ella. */
  boira: number;
  /** Mida aparent del sol en radiants: com més gran, més suaus les ombres. */
  sol: number;
};

export type OpcionsPost = { dofVilanova: boolean; clima: Clima; escalaFixa?: number; sentMoviment: () => boolean };

const HALTON = Array.from({ length: CICLE }, (_, i) => [2, 3].map((base) => {
  let f = 1, r = 0;
  for (let k = i + 1; k > 0; k = Math.floor(k / base)) { f /= base; r += f * (k % base); }
  return r - 0.5;
}));

/** Temps d'exposició simulat (s). El rastre depèn del rellotge, no dels fotogrames per segon. */
const OBTURADOR = 1 / 95;

const VERTEX = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0., 1. ); }';

/** Reconstrucció de la posició de vista des del mapa de profunditat. `proj` = (1/P00, 1/P11, P02, P12). */
const FONS = /* glsl */ `
uniform highp sampler2D tDep; uniform vec2 nf; uniform vec4 proj;
float linZ( float d ) { return nf.x * nf.y / ( nf.y - d * ( nf.y - nf.x ) ); }
vec3 vista( vec2 uv, float z ) { return vec3( ( uv * 2. - 1. + proj.zw ) * proj.xy * z, - z ); }
vec3 vistaA( vec2 uv ) { return vista( uv, linZ( textureLod( tDep, uv, 0. ).x ) ); }
vec2 pantalla( vec3 p ) { return ( ( p.xy / proj.xy ) / - p.z - proj.zw ) * .5 + .5; }`;

/** Velocitat en UV: la dels objectes que es mouen, o la de la càmera a partir de la profunditat. */
const VELOCITAT = /* glsl */ `
uniform sampler2D tVel; uniform mat4 reproj; uniform float mobils;
vec2 velocitat( vec2 uv, float d ) {
  if ( mobils > .5 ) { vec4 v = textureLod( tVel, uv, 0. ); if ( v.a > .5 ) return v.xy; }
  vec4 p = reproj * vec4( uv * 2. - 1., d * 2. - 1., 1. );
  return uv - ( p.xy / p.w * .5 + .5 );
}`;

const PASSA_AO = /* glsl */ `
${FONS} ${SOROLL}
#include <packing>
uniform vec2 px; uniform float fase; uniform vec3 solV; uniform float solForca; uniform float calitja;
uniform sampler2D tOmbra; uniform mat4 vistaAOmbra; uniform float hiHaOmbra;
varying vec2 vUv;
const int PASSOS = 3;
float arc( float h, float n, float cosN ) { return .25 * ( cosN + 2. * h * sin( n ) - cos( 2. * h - n ) ); }
void main() {
  float d = textureLod( tDep, vUv, 0. ).x, z = linZ( d );
  float r1 = soroll( gl_FragCoord.xy, fase ), r2 = soroll( gl_FragCoord.yx + 37.7, fase );
  vec3 P = vista( vUv, z );
  float ao = 1., contacte = 0.;

  if ( d < 1. && z < 26. ) {
    // Normal a partir dels veïns més propers en profunditat: respecta les arestes.
    vec3 e = vistaA( vUv + vec2( px.x, 0. ) ) - P, w = P - vistaA( vUv - vec2( px.x, 0. ) );
    vec3 n = vistaA( vUv + vec2( 0., px.y ) ) - P, s = P - vistaA( vUv - vec2( 0., px.y ) );
    vec3 N = normalize( cross( abs( e.z ) < abs( w.z ) ? e : w, abs( n.z ) < abs( s.z ) ? n : s ) );
    vec3 V = normalize( - P );

    // Oclusió ambiental per horitzons (GTAO): dues direccions, que giren a cada fotograma.
    float radi = .28 + .035 * z;
    vec2 radiUv = min( vec2( .5 * radi / z ) / proj.xy, vec2( .16 ) );
    ao = 0.;
    for ( int k = 0; k < 2; k ++ ) {
      float phi = 1.5707963 * ( float( k ) + r1 );
      vec3 dir = vec3( cos( phi ), sin( phi ), 0. );
      vec3 orto = dir - dot( dir, V ) * V, eix = normalize( cross( orto, V ) );
      vec3 pn = N - eix * dot( N, eix );
      float pl = max( length( pn ), 1e-4 ), cosN = clamp( dot( pn, V ) / pl, 0., 1. );
      float ang = sign( dot( orto, pn ) ) * acos( cosN );
      float b0 = cos( ang + 1.5707963 ), b1 = cos( ang - 1.5707963 ), h0 = b0, h1 = b1;
      for ( int j = 0; j < PASSOS; j ++ ) {
        float t = ( float( j ) + r2 ) / float( PASSOS );
        vec2 o = dir.xy * ( radiUv * t * t + px * 1.2 );
        vec3 a = vistaA( vUv + o ) - P, b = vistaA( vUv - o ) - P;
        float la = length( a ), lb = length( b );
        h0 = max( h0, mix( b0, dot( a, V ) / la, clamp( 1.4 - 1.4 * la / radi, 0., 1. ) ) );
        h1 = max( h1, mix( b1, dot( b, V ) / lb, clamp( 1.4 - 1.4 * lb / radi, 0., 1. ) ) );
      }
      ao += .5 * pl * ( arc( - acos( clamp( h1, - 1., 1. ) ), ang, cosN ) + arc( acos( clamp( h0, - 1., 1. ) ), ang, cosN ) );
    }
    ao = mix( clamp( ao, 0., 1. ), 1., smoothstep( 14., 26., z ) );

    // Ombra de contacte: un raig curt cap al sol troba el que el mapa d'ombres no resol.
    float nl = dot( N, solV );
    if ( solForca > .05 && z < 14. && nl > .02 ) {
      float llarg = .05 + .014 * z;
      vec3 inici = P + N * ( .0015 + .0012 * z );
      for ( int i = 0; i < 7; i ++ ) {
        float t = ( float( i ) + r2 ) / 7.;
        vec3 q = inici + solV * llarg * t;
        float dz = - q.z - linZ( textureLod( tDep, pantalla( q ), 0. ).x );
        if ( dz > .0012 * z && dz < .03 + .006 * z ) { contacte = 1. - t * t; break; }
      }
      contacte *= solForca * smoothstep( .02, .15, nl ) * ( 1. - smoothstep( 9., 14., z ) );
    }
  }

  // Sol dins la calitja: recorrem el raig de la càmera mirant quins trams toca el sol.
  float vol = 0.;
  if ( calitja > 0. && hiHaOmbra > .5 ) {
    float fins = min( z, 24. );
    vec3 a = ( vistaAOmbra * vec4( 0., 0., 0., 1. ) ).xyz, b = ( vistaAOmbra * vec4( P * fins / z, 1. ) ).xyz;
    for ( int i = 0; i < 7; i ++ ) {
      vec3 q = mix( a, b, ( float( i ) + r1 ) / 7. );
      bool dins = all( greaterThan( q.xy, vec2( 0. ) ) ) && all( lessThan( q.xy, vec2( 1. ) ) );
      vol += dins ? step( q.z, unpackRGBAToDepth( textureLod( tOmbra, q.xy, 0. ) ) ) : 1.;
    }
    // Dispersió cap endavant (Henyey-Greenstein, g = 0,6): la calitja brilla mirant cap al sol.
    float mu = dot( normalize( P ), solV );
    vol *= ( 1. - exp( - calitja * fins ) ) / 7. * .0509 / pow( 1.36 - 1.2 * mu, 1.5 );
  }
  gl_FragColor = vec4( ao, contacte, vol, z );
}`;

const PASSA_COMPOSICIO = /* glsl */ `
${FONS} ${SOROLL} ${BASSES}
uniform sampler2D tCol; uniform sampler2D tAo; uniform vec2 midaAo; uniform float ambAo; uniform vec3 solColor;
uniform float mullat; uniform mat4 cam; uniform mat4 camInv; uniform float fase; uniform float temps; uniform float boira;
varying vec2 vUv;
vec4 llegeixAo( float z ) {
  // Reescalat que respecta les vores de profunditat.
  vec2 p = vUv * midaAo - .5, f = fract( p ); ivec2 i = ivec2( floor( p ) ), lim = ivec2( midaAo ) - 1;
  vec4 s = vec4( 0. ); float w = 0.;
  for ( int y = - 1; y <= 2; y ++ ) for ( int x = - 1; x <= 2; x ++ ) {
    vec4 a = texelFetch( tAo, clamp( i + ivec2( x, y ), ivec2( 0 ), lim ), 0 );
    vec2 o = vec2( x, y ) - f;
    float k = exp( - dot( o, o ) * .45 - 26. * abs( a.a - z ) / z ) + 1e-5;
    s += a * k; w += k;
  }
  return s / w;
}
void main() {
  vec4 c = textureLod( tCol, vUv, 0. );
  float d = textureLod( tDep, vUv, 0. ).x, z = linZ( d );
  if ( ambAo > .5 ) {
    vec4 a = llegeixAo( z );
    if ( d < 1. ) {
      a.rg = mix( vec2( 1., 0. ), a.rg, exp( - boira * boira * z * z * 1.6 ) );
      // L'oclusió només treu llum ambiental: on hi toca el sol de ple l'efecte és menor.
      float l = dot( c.rgb, vec3( .2126, .7152, .0722 ) );
      float ao = mix( pow( a.r, 1.15 ), 1., .45 * smoothstep( .25, 1.1, l ) );
      // Rebot: les superfícies clares es tornen part de la llum que l'oclusió treu.
      vec3 to = clamp( c.rgb / max( l, .02 ) * .09, 0., .25 );
      c.rgb *= mix( vec3( ao ), vec3( 1. ), to * ( 1. - ao ) );
      c.rgb *= 1. - .35 * a.g;
    }
    c.rgb += solColor * a.b;
  }
  if ( mullat > .01 && d < 1. && z < 22. ) {
    vec3 P = vista( vUv, z ); vec4 M = cam * vec4( P, 1. );
    if ( abs( M.y ) < .012 ) {
      // Terra xop: reflexos a l'espai de pantalla. A les basses, nets; a la resta, una pel·lícula trencada.
      float bassa = basses( M.xz );
      vec3 V = normalize( mat3( cam ) * P );
      // Cada gota inicia un cercle en un instant diferent i es dissipa abans de la vora.
      vec2 cell = M.xz * 2.3;
      vec2 rGota = fract( cell ) - .5;
      float edat = fract( temps * 1.6 + bSoroll( floor( cell ) ) );
      float radi = length( rGota );
      float front = radi - .43 * edat;
      float onaGota = sin( 70. * front ) * exp( -150. * front * front ) * ( 1. - edat )
        * smoothstep( 0., .1, edat ) * ( 1. - smoothstep( .42, .5, radi ) );
      vec2 ona = ( vec2( bSoroll( M.xz * 34. + temps * 2.2 ), bSoroll( M.zx * 34. - temps * 1.9 ) ) - .5 ) * .028
        + onaGota * .024 * rGota / max( radi, .001 );
      vec2 gra = ( vec2( bSoroll( M.xz * 160. ), bSoroll( M.zx * 160. ) ) - .5 ) * .22;
      vec3 N = normalize( vec3( 0., 1., 0. ) + vec3( mix( gra, ona, bassa ), 0. ).xzy );
      vec3 R = mat3( camInv ) * reflect( V, N );
      float t = .02, pas = .05 + .012 * z, salt = soroll( gl_FragCoord.xy, fase );
      t += pas * salt;
      vec2 uv = vUv; float toca = 0.;
      for ( int i = 0; i < 22; i ++ ) {
        vec3 q = P + R * t;
        if ( q.z > - nf.x ) break;
        uv = pantalla( q );
        if ( uv.x < 0. || uv.x > 1. || uv.y > 1. || uv.y < 0. ) break;
        float dz = - q.z - linZ( textureLod( tDep, uv, 0. ).x );
        if ( dz > 0. && dz < pas * 2.4 + .05 ) { toca = 1.; break; }
        t += pas; pas *= 1.24;
      }
      vec2 vora = smoothstep( vec2( 0. ), vec2( .08 ), uv ) * smoothstep( vec2( 0. ), vec2( .08 ), 1. - uv );
      float fresnel = .02 + .98 * pow( 1. - clamp( - dot( V, N ), 0., 1. ), 5. );
      float k = toca * vora.x * vora.y * fresnel * mix( .38, 1., bassa ) * mullat * ( 1. - smoothstep( 15., 22., z ) );
      c.rgb = mix( c.rgb, min( textureLod( tCol, uv, 0. ).rgb, vec3( 6. ) ), k );
    }
  }
  gl_FragColor = c;
}`;

const PASSA_VELOCITAT = {
  vertex: /* glsl */ `
uniform mat4 ara; uniform mat4 abans; uniform mat4 vp; uniform mat4 vpAbans; uniform mat4 vpJitter;
varying vec4 vAra; varying vec4 vAbans;
void main() {
  vAra = vp * ara * vec4( position, 1. ); vAbans = vpAbans * abans * vec4( position, 1. );
  gl_Position = vpJitter * ara * vec4( position, 1. );
}`,
  fragment: /* glsl */ `
uniform highp sampler2D tDep; uniform vec2 nf;
varying vec4 vAra; varying vec4 vAbans;
float linZ( float d ) { return nf.x * nf.y / ( nf.y - d * ( nf.y - nf.x ) ); }
void main() {
  // Només la superfície visible. Sense compartir el mapa de profunditat entre framebuffers.
  float z = linZ( gl_FragCoord.z );
  if ( z > linZ( texelFetch( tDep, ivec2( gl_FragCoord.xy ), 0 ).x ) * 1.003 + .002 ) discard;
  gl_FragColor = vec4( ( vAra.xy / vAra.w - vAbans.xy / vAbans.w ) * .5, 0., 1. );
}`,
};

const PASSA_TAA = /* glsl */ `
uniform sampler2D tCol; uniform sampler2D tHist; uniform highp sampler2D tDep;
uniform vec2 midaIn; uniform vec2 midaOut; uniform vec2 jitter; uniform float reinicia;
${VELOCITAT}
varying vec2 vUv;
// Espai comprimit i YCoCg: els punts molt brillants no parpellegen i el retall de la història és ajustat.
vec3 cap( vec3 c ) { c /= 1. + dot( c, vec3( .25, .5, .25 ) ); return vec3( dot( c, vec3( .25, .5, .25 ) ), .5 * ( c.r - c.b ), dot( c, vec3( - .25, .5, - .25 ) ) ); }
vec3 torna( vec3 c ) { vec3 r = vec3( c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z ); return max( r, 0. ) / max( 1. - c.x, 1e-3 ); }
vec3 historia( vec2 uv ) {
  // Catmull-Rom amb 5 lectures: manté la nitidesa després de moltes reprojeccions.
  vec2 p = uv * midaOut, c = floor( p - .5 ) + .5, f = p - c;
  vec2 w0 = f * ( - .5 + f * ( 1. - .5 * f ) ), w1 = 1. + f * f * ( 1.5 * f - 2.5 ), w3 = f * f * ( - .5 + .5 * f );
  vec2 w2 = 1. - w0 - w1 - w3, w12 = w1 + w2;
  vec2 u0 = ( c - 1. ) / midaOut, u12 = ( c + w2 / w12 ) / midaOut, u3 = ( c + 2. ) / midaOut;
  float a = w12.x * w0.y, b = w0.x * w12.y, m = w12.x * w12.y, e = w3.x * w12.y, g = w12.x * w3.y;
  vec3 s = textureLod( tHist, vec2( u12.x, u0.y ), 0. ).rgb * a + textureLod( tHist, vec2( u0.x, u12.y ), 0. ).rgb * b
    + textureLod( tHist, u12, 0. ).rgb * m + textureLod( tHist, vec2( u3.x, u12.y ), 0. ).rgb * e
    + textureLod( tHist, vec2( u12.x, u3.y ), 0. ).rgb * g;
  return max( s / ( a + b + m + e + g ), 0. );
}
void main() {
  // Cada texel d'entrada mostra el punt (centre - jitter). Reconstruïm el píxel de sortida ponderant els 9 més propers.
  vec2 p = vUv * midaIn; ivec2 base = ivec2( floor( p + jitter ) ), lim = ivec2( midaIn ) - 1;
  vec3 suma = vec3( 0. ), m1 = vec3( 0. ), m2 = vec3( 0. ); float pes = 0., reacciona = 1.;
  for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) {
    ivec2 t = clamp( base + ivec2( x, y ), ivec2( 0 ), lim );
    vec4 c = texelFetch( tCol, t, 0 );
    vec3 k = cap( c.rgb ); vec2 o = vec2( base + ivec2( x, y ) ) + .5 - jitter - p;
    float w = exp( - 2.2 * dot( o, o ) );
    suma += k * w; pes += w; m1 += k; m2 += k * k; reacciona = min( reacciona, c.a );
  }
  vec3 ara = suma / pes;
  // Velocitat del veí més proper a la càmera: la vora dels objectes es mou amb l'objecte.
  float d = 1.; ivec2 prop = base;
  for ( int i = 0; i < 5; i ++ ) {
    ivec2 t = clamp( base + ( i == 4 ? ivec2( 0 ) : ivec2( i / 2 * 2 - 1, i % 2 * 2 - 1 ) ), ivec2( 0 ), lim );
    float e = texelFetch( tDep, t, 0 ).x; if ( e < d ) { d = e; prop = t; }
  }
  vec2 v = velocitat( ( vec2( prop ) + .5 ) / midaIn, d ), abans = vUv - v;
  float alfa = 1.;
  vec3 h = ara;
  if ( reinicia < .5 && all( greaterThan( abans, vec2( 0. ) ) ) && all( lessThan( abans, vec2( 1. ) ) ) ) {
    float moviment = clamp( length( v * midaOut ) * .25, 0., 1. );
    m1 /= 9.; vec3 sigma = sqrt( max( m2 / 9. - m1 * m1, 0. ) ) * mix( 1.7, 1., moviment ) + .0015;
    h = cap( historia( abans ) );
    vec3 q = ( h - m1 ) / sigma; float fora = max( abs( q.x ), max( abs( q.y ), abs( q.z ) ) );
    if ( fora > 1. ) h = m1 + ( h - m1 ) / fora;
    // Amb resolució interna reduïda, les mostres llunyanes compten menys.
    alfa = mix( .07, .16, moviment ) * mix( .55, 1., clamp( pes / 1.6, 0., 1. ) );
    alfa = max( alfa, ( 1. - reacciona ) * .75 );
  }
  gl_FragColor = vec4( torna( mix( h, ara, alfa ) ), 1. );
}`;

const PASSA_RAJOLES = /* glsl */ `
uniform highp sampler2D tDep; uniform vec2 px; ${VELOCITAT}
varying vec2 vUv;
void main() {
  vec2 m = vec2( 0. );
  for ( int y = 0; y < 5; y ++ ) for ( int x = 0; x < 5; x ++ ) {
    vec2 uv = vUv + ( ( vec2( x, y ) + .5 ) / 5. - .5 ) * px;
    vec2 v = velocitat( uv, textureLod( tDep, uv, 0. ).x );
    if ( dot( v, v ) > dot( m, m ) ) m = v;
  }
  gl_FragColor = vec4( m, 0., 1. );
}`;

const PASSA_MOVIMENT = /* glsl */ `
${FONS} ${SOROLL} ${VELOCITAT}
uniform sampler2D tCol; uniform sampler2D tRaj; uniform vec2 pxRaj; uniform vec2 mida; uniform float exposicio; uniform float fase;
varying vec2 vUv;
vec2 limita( vec2 v ) { v *= exposicio; float l = length( v * mida ), m = .022 * mida.y; return l > m ? v * m / l : v; }
void main() {
  vec3 c = textureLod( tCol, vUv, 0. ).rgb;
  float r = soroll( gl_FragCoord.xy, fase );
  // El rastre surt de la silueta: mirem la velocitat màxima de les rajoles veïnes.
  vec2 m = vec2( 0. ), desviat = vUv + ( vec2( r, fract( r * 7.3 ) ) - .5 ) * pxRaj * .6;
  for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) {
    vec2 v = textureLod( tRaj, desviat + vec2( x, y ) * pxRaj, 0. ).xy;
    if ( dot( v, v ) > dot( m, m ) ) m = v;
  }
  m = limita( m );
  float lm = length( m * mida );
  if ( lm < 1.2 ) { gl_FragColor = vec4( c, 1. ); return; }
  float d = textureLod( tDep, vUv, 0. ).x, z = linZ( d ), propi = length( limita( velocitat( vUv, d ) ) * mida );
  vec3 suma = c; float pes = 1.;
  for ( int i = 0; i < 9; i ++ ) {
    float t = ( float( i ) + r ) / 9. - .5;
    vec2 uv = vUv + m * t; float e = textureLod( tDep, uv, 0. ).x, ze = linZ( e ), dist = abs( t ) * lm;
    float seu = length( limita( velocitat( uv, e ) ) * mida );
    // Davant: compta si el seu rastre arriba aquí. Darrere: compta si som nosaltres qui ens movem.
    float davant = clamp( 1. + ( z - ze ) / ( .02 * z ), 0., 1. ), darrere = clamp( 1. + ( ze - z ) / ( .02 * z ), 0., 1. );
    float w = davant * step( dist, seu * .5 + .5 ) + darrere * step( dist, propi * .5 + .5 );
    suma += textureLod( tCol, uv, 0. ).rgb * w; pes += w;
  }
  gl_FragColor = vec4( suma / pes, 1. );
}`;

const COC = /* glsl */ `
uniform float focus; uniform float obertura;
float coc( float z ) { return clamp( abs( z - focus ) / z * obertura, 0., 1. ); }`;

const PASSA_MEITAT = /* glsl */ `
${FONS} ${COC} uniform sampler2D tCol; uniform vec2 px; varying vec2 vUv;
void main() {
  vec3 c = vec3( 0. );
  for ( int i = 0; i < 4; i ++ ) c += textureLod( tCol, vUv + ( vec2( i % 2, i / 2 ) - .5 ) * px, 0. ).rgb;
  gl_FragColor = vec4( min( c * .25, vec3( 40. ) ), linZ( textureLod( tDep, vUv, 0. ).x ) );
}`;

const PASSA_DOF = /* glsl */ `
${COC} ${SOROLL} uniform sampler2D tCol; uniform vec2 px; uniform float radi; varying vec2 vUv;
void main() {
  vec4 c = textureLod( tCol, vUv, 0. ); float k = coc( c.a );
  vec3 s = c.rgb; float p = 1.;
  if ( k * radi > .4 ) for ( int i = 0; i < 18; i ++ ) {
    float a = float( i ) * 2.39996323;
    vec4 m = textureLod( tCol, vUv + vec2( cos( a ), sin( a ) ) * sqrt( ( float( i ) + .5 ) / 18. ) * k * radi * px, 0. );
    // El fons desenfocat no s'escampa per sobre d'objectes enfocats. Els punts brillants fan bokeh.
    float w = ( m.a < c.a ? 1. : clamp( coc( m.a ) / max( k, .04 ), 0., 1. ) ) * ( 1. + .35 * min( m.g, 6. ) );
    s += m.rgb * w; p += w;
  }
  gl_FragColor = vec4( s / p, k );
}`;

const PASSA_BAIXA = /* glsl */ `
uniform sampler2D tCol; uniform vec2 px; uniform float karis; varying vec2 vUv;
vec3 l( float x, float y ) { return textureLod( tCol, vUv + vec2( x, y ) * px, 0. ).rgb; }
vec4 p( vec3 c, float w ) { w *= karis > .5 ? 1. / ( 1. + max( c.r, max( c.g, c.b ) ) ) : 1.; return vec4( c * w, w ); }
void main() {
  // Filtre de 13 lectures; la mitjana de Karis de la primera passada apaga les espurnes.
  vec3 a = l( -1., -1. ), b = l( 1., -1. ), c = l( -1., 1. ), d = l( 1., 1. ), o = l( 0., 0. );
  vec3 e = l( -2., -2. ), f = l( 0., -2. ), g = l( 2., -2. ), h = l( -2., 0. ), i = l( 2., 0. ), j = l( -2., 2. ), k = l( 0., 2. ), m = l( 2., 2. );
  vec4 s = p( ( a + b + c + d ) * .25, .5 ) + p( ( e + f + h + o ) * .25, .125 ) + p( ( f + g + o + i ) * .25, .125 )
    + p( ( h + o + j + k ) * .25, .125 ) + p( ( o + i + k + m ) * .25, .125 );
  gl_FragColor = vec4( s.rgb / s.a, 1. );
}`;

const PASSA_PUJA = /* glsl */ `
uniform sampler2D tCol; uniform vec2 px; varying vec2 vUv;
void main() {
  vec3 s = vec3( 0. );
  for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ )
    s += textureLod( tCol, vUv + vec2( x, y ) * px, 0. ).rgb * float( ( 2 - abs( x ) ) * ( 2 - abs( y ) ) ) / 16.;
  gl_FragColor = vec4( s, 1. );
}`;

const PASSA_FINAL = /* glsl */ `
${SOROLL} uniform sampler2D tCol; uniform sampler2D tDof; uniform sampler2D tBloom;
uniform vec2 mida; uniform float bloom; uniform float radi; uniform float fase; uniform float nitidesa;
varying vec2 vUv;
void main() {
  vec2 px = 1. / mida;
  vec3 c = textureLod( tCol, vUv, 0. ).rgb;
  vec3 n = textureLod( tCol, vUv + vec2( 0., px.y ), 0. ).rgb, s = textureLod( tCol, vUv - vec2( 0., px.y ), 0. ).rgb;
  vec3 e = textureLod( tCol, vUv + vec2( px.x, 0. ), 0. ).rgb, w = textureLod( tCol, vUv - vec2( px.x, 0. ), 0. ).rgb;
  // Recupera la nitidesa que el TAA suavitza, sense sortir del rang dels veïns (sense halos).
  vec3 baix = min( c, min( min( n, s ), min( e, w ) ) ), dalt = max( c, max( max( n, s ), max( e, w ) ) );
  c = clamp( c + ( c - ( n + s + e + w ) * .25 ) * nitidesa, baix, dalt );
  vec4 b = textureLod( tDof, vUv, 0. );
  c = mix( c, b.rgb, smoothstep( .35, 1.5, b.a * radi * 2. ) );
  // Resplendor per conservació d'energia: una part petita de la llum es dispersa a la lent.
  c = mix( c, textureLod( tBloom, vUv, 0. ).rgb / 5., bloom );
  vec2 q = ( vUv - .5 ) * vec2( min( mida.x / mida.y, 1. ), 1. );
  float cau = 1. + dot( q, q ) * .62; c /= cau * cau;
  c = toneMapping( c );
  c = linearToOutputTexel( vec4( c, 1. ) ).rgb;
  // Gra de pel·lícula, més visible als mitjos tons. També trenca les bandes del cel.
  float g = soroll( gl_FragCoord.xy, fase ) + soroll( gl_FragCoord.yx + 71.3, fase ) - 1.;
  c += g * ( .003 + .012 * ( 1. - abs( 2. * dot( c, vec3( .333 ) ) - 1. ) ) );
  gl_FragColor = vec4( c, 1. );
}`;

type U = Record<string, THREE.IUniform>;

/** Una bitlla o un bitllot que es mou: la malla que en dibuixa la velocitat i on era al fotograma anterior. */
type Rastre = { malla: THREE.Mesh; u: U; abans: THREE.Matrix4 };

export class Postproces implements PostFX {
  /** Nivell de `NIVELLS` en ús (el mostra `?fps`). */
  readonly resolucio = new Resolucio();
  private tri = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private pscene = new THREE.Scene();
  private ocam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private velScene = new THREE.Scene();
  private rastres = new Map<THREE.Mesh, Rastre>();

  private rtEscena: THREE.WebGLRenderTarget;
  private rtCompost = this.rt(THREE.NearestFilter);
  private rtAo = this.rt(THREE.NearestFilter);
  private rtVel = this.rt(THREE.NearestFilter);
  private rtRaj = this.rt(THREE.NearestFilter);
  private historia = [this.rt(), this.rt()];
  private rtMoviment = this.rt();
  private rtMeitat = this.rt();
  private rtDof = this.rt();
  private rtBloom = Array.from({ length: 5 }, () => this.rt());

  // Uniforms compartits per més d'una passada.
  private comu = {
    tDep: { value: null as THREE.Texture | null }, nf: { value: new THREE.Vector2() }, proj: { value: new THREE.Vector4() },
    fase: { value: 0 }, tVel: { value: this.rtVel.texture }, reproj: { value: new THREE.Matrix4() }, mobils: { value: 0 },
    focus: { value: 2 }, obertura: { value: 0.1 }, radi: { value: 7 },
  };
  private ao: THREE.ShaderMaterial;
  private compon: THREE.ShaderMaterial;
  private taa: THREE.ShaderMaterial;
  private rajoles: THREE.ShaderMaterial;
  private moviment: THREE.ShaderMaterial;
  private meitat: THREE.ShaderMaterial;
  private dof: THREE.ShaderMaterial;
  private baixa: THREE.ShaderMaterial;
  private puja: THREE.ShaderMaterial;
  private final: THREE.ShaderMaterial;

  private W = 4;
  private H = 4;
  private fotograma = 0;
  private reinicia = true;
  private apertura = 0.6;
  private temps = 0;
  private ultim = 0;
  private vp = new THREE.Matrix4();
  private vpAbans = new THREE.Matrix4();
  private vpJitter = new THREE.Matrix4();
  private posAbans = new THREE.Vector3();
  private fovAbans = 0;
  private v = new THREE.Vector3();

  /** `llumsOmbra`: el sol i, de nit, els focus que projecten ombra. */
  constructor(private sol: THREE.DirectionalLight, private llumsOmbra: (THREE.DirectionalLight | THREE.SpotLight)[], private opcions: OpcionsPost) {
    this.rtEscena = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.rtEscena.depthTexture = new THREE.DepthTexture(4, 4);
    const c = this.comu;
    c.tDep.value = this.rtEscena.depthTexture;
    const fons = { tDep: c.tDep, nf: c.nf, proj: c.proj }, vel = { tVel: c.tVel, reproj: c.reproj, mobils: c.mobils };
    const coc = { focus: c.focus, obertura: c.obertura };
    this.ao = this.passa(PASSA_AO, {
      ...fons, fase: c.fase, px: { value: new THREE.Vector2() }, solV: { value: new THREE.Vector3() }, solForca: { value: 0 }, calitja: { value: 0 },
      tOmbra: { value: null }, vistaAOmbra: { value: new THREE.Matrix4() }, hiHaOmbra: { value: 0 },
    });
    this.compon = this.passa(PASSA_COMPOSICIO, {
      ...fons, fase: c.fase, tCol: { value: this.rtEscena.texture }, tAo: { value: this.rtAo.texture }, midaAo: { value: new THREE.Vector2() }, ambAo: { value: 1 },
      solColor: { value: new THREE.Color() }, mullat: opcions.clima.mullat, cam: { value: new THREE.Matrix4() }, camInv: { value: new THREE.Matrix4() }, temps: { value: 0 }, boira: { value: 0 },
    });
    this.taa = this.passa(PASSA_TAA, {
      ...vel, tDep: c.tDep, tCol: { value: this.rtCompost.texture }, tHist: { value: null }, midaIn: { value: new THREE.Vector2() },
      midaOut: { value: new THREE.Vector2() }, jitter: { value: new THREE.Vector2() }, reinicia: { value: 1 },
    });
    this.rajoles = this.passa(PASSA_RAJOLES, { ...vel, tDep: c.tDep, px: { value: new THREE.Vector2() } });
    this.moviment = this.passa(PASSA_MOVIMENT, {
      ...fons, ...vel, fase: c.fase, tCol: { value: null }, tRaj: { value: this.rtRaj.texture }, pxRaj: { value: new THREE.Vector2() },
      mida: { value: new THREE.Vector2() }, exposicio: { value: 1 },
    });
    this.meitat = this.passa(PASSA_MEITAT, { ...fons, ...coc, tCol: { value: null }, px: { value: new THREE.Vector2() } });
    this.dof = this.passa(PASSA_DOF, { ...coc, radi: c.radi, tCol: { value: this.rtMeitat.texture }, px: { value: new THREE.Vector2() } });
    this.baixa = this.passa(PASSA_BAIXA, { tCol: { value: null }, px: { value: new THREE.Vector2() }, karis: { value: 0 } });
    this.puja = this.passa(PASSA_PUJA, { tCol: { value: null }, px: { value: new THREE.Vector2() } }, true);
    this.final = this.passa(PASSA_FINAL, {
      fase: c.fase, radi: c.radi, tCol: { value: null }, tDof: { value: this.rtDof.texture }, tBloom: { value: this.rtBloom[0].texture },
      mida: { value: new THREE.Vector2() }, bloom: { value: 0.03 }, nitidesa: { value: 0.32 },
    });
    this.final.toneMapped = true;
    this.tri.frustumCulled = false;
    this.pscene.add(this.tri);
    this.pscene.matrixWorldAutoUpdate = this.velScene.matrixWorldAutoUpdate = false;
  }

  private rt(filtre: THREE.MagnificationTextureFilter = THREE.LinearFilter) {
    return new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: filtre, magFilter: filtre, depthBuffer: false });
  }

  private passa(fragmentShader: string, uniforms: U, suma = false) {
    return new THREE.ShaderMaterial({
      uniforms, vertexShader: VERTEX, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false,
      ...(suma ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } : { blending: THREE.NoBlending }),
    });
  }

  /** Encarrega la compilació de totes les passades abans del primer fotograma. */
  prepara(r: THREE.WebGLRenderer) {
    for (const m of [this.ao, this.compon, this.taa, this.rajoles, this.moviment, this.meitat, this.dof, this.baixa, this.puja, this.final]) {
      this.tri.material = m;
      r.setRenderTarget(m === this.final ? null : this.rtMoviment);
      r.compile(this.pscene, this.ocam);
    }
    r.setRenderTarget(null);
  }

  get escala() { return this.opcions.escalaFixa ?? NIVELLS[this.resolucio.nivell]; }
  /** Al nivell més baix prescindim de l'oclusió i la llum volumètrica. */
  private get ambAo() { return this.opcions.escalaFixa !== undefined || this.resolucio.nivell < NIVELLS.length - 1; }

  resize(w: number, h: number, dpr: number) {
    this.W = Math.max(8, Math.round(w * dpr));
    this.H = Math.max(8, Math.round(h * dpr));
    const { W, H } = this, mig = (n: number, k: number) => Math.max(1, Math.round(n / k));
    for (const r of [...this.historia, this.rtMoviment]) r.setSize(W, H);
    this.rtMeitat.setSize(mig(W, 2), mig(H, 2));
    this.rtDof.setSize(mig(W, 2), mig(H, 2));
    this.rtBloom.forEach((r, i) => r.setSize(mig(W, 4 << i), mig(H, 4 << i)));
    this.rtRaj.setSize(mig(W, 20), mig(H, 20));
    this.midaInterna();
    this.reinicia = true;
  }

  private midaInterna() {
    const w = Math.max(8, Math.round(this.W * this.escala)), h = Math.max(8, Math.round(this.H * this.escala));
    for (const r of [this.rtEscena, this.rtCompost, this.rtVel]) r.setSize(w, h);
    this.rtAo.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
  }

  /** Oblida la història: la càmera ha saltat o l'escena ha canviat de cop. */
  talla() { this.reinicia = true; }

  private pinta(r: THREE.WebGLRenderer, mat: THREE.Material, desti: THREE.WebGLRenderTarget | null) {
    this.tri.material = mat;
    r.setRenderTarget(desti);
    r.render(this.pscene, this.ocam);
  }

  /** Velocitat de les bitlles i bitllots que s'han mogut des de l'últim fotograma. Torna si n'hi ha cap. */
  private velocitats(r: THREE.WebGLRenderer, mobils: THREE.Mesh[]) {
    let algun = false;
    for (const [m, x] of this.rastres) if (!mobils.includes(m)) { this.velScene.remove(x.malla); this.rastres.delete(m); }
    for (const m of mobils) {
      let x = this.rastres.get(m);
      if (!x) {
        const c = this.comu;
        const u: U = {
          tDep: c.tDep, nf: c.nf, ara: { value: m.matrixWorld }, abans: { value: m.matrixWorld.clone() },
          vp: { value: this.vp }, vpAbans: { value: this.vpAbans }, vpJitter: { value: this.vpJitter },
        };
        const malla = new THREE.Mesh(m.geometry, new THREE.ShaderMaterial({
          uniforms: u, vertexShader: PASSA_VELOCITAT.vertex, fragmentShader: PASSA_VELOCITAT.fragment, blending: THREE.NoBlending, depthTest: false, depthWrite: false,
        }));
        malla.frustumCulled = false;
        malla.visible = false;
        x = { malla, u, abans: m.matrixWorld.clone() };
        this.rastres.set(m, x);
        this.velScene.add(malla);
      }
      const a = x.abans.elements, b = m.matrixWorld.elements;
      const salt = Math.hypot(a[12] - b[12], a[13] - b[13], a[14] - b[14]);
      let canvi = salt;
      for (let i = 0; i < 11; i++) canvi = Math.max(canvi, Math.abs(a[i] - b[i]));
      // Un metre en un fotograma és una recol·locació, no un moviment.
      x.malla.visible = canvi > 1e-4 && salt < 1 && !!m.parent?.visible && m.visible;
      (x.u.abans.value as THREE.Matrix4).copy(x.abans);
      x.abans.copy(m.matrixWorld);
      algun ||= x.malla.visible;
    }
    if (algun) {
      const color = r.getClearColor(new THREE.Color()), alfa = r.getClearAlpha();
      r.setClearColor(0, 0);
      r.setRenderTarget(this.rtVel);
      r.render(this.velScene, this.ocam);
      r.setClearColor(color, alfa);
    }
    this.comu.mobils.value = algun ? 1 : 0;
    return algun;
  }

  render(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, focus: number, mode: CameraMode, mobils: THREE.Mesh[]) {
    const ara = performance.now(), dt = Math.min(0.1, Math.max(0.001, (ara - this.ultim) / 1000));
    if (this.opcions.escalaFixa === undefined && this.ultim && this.resolucio.mesura(ara - this.ultim)) this.midaInterna();
    this.ultim = ara;
    this.temps = (this.temps + dt) % 600;
    this.fotograma = (this.fotograma + 1) % (CICLE * 64);
    const { comu, sol, W, H } = this, { clima } = this.opcions;
    const w = this.rtEscena.width, h = this.rtEscena.height, k = this.fotograma % CICLE;

    // ---- Càmera: matrius sense i amb jitter ----
    camera.updateMatrixWorld();
    this.vpAbans.copy(this.vp);
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.v.setFromMatrixPosition(camera.matrixWorld);
    const salt = this.v.distanceTo(this.posAbans);
    if (salt > 1.2 || Math.abs(camera.fov - this.fovAbans) > 6) this.reinicia = true;
    this.posAbans.copy(this.v);
    this.fovAbans = camera.fov;
    if (this.reinicia) this.vpAbans.copy(this.vp);
    // uv i profunditat sense jitter d'ara → clip del fotograma anterior.
    comu.reproj.value.copy(this.vp).invert().premultiply(this.vpAbans);
    const P = camera.projectionMatrix.elements, jx = HALTON[k][0], jy = HALTON[k][1];
    const p8 = P[8], p9 = P[9];
    // A la projecció, x_clip/w = P00·x/-z - P8: restar 2j/w desplaça la imatge +j píxels.
    P[8] -= 2 * jx / w;
    P[9] -= 2 * jy / h;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    this.vpJitter.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    comu.proj.value.set(1 / P[0], 1 / P[5], P[8], P[9]);
    comu.nf.value.set(camera.near, camera.far);
    comu.fase.value = k;
    for (const l of this.llumsOmbra) l.shadow.radius = radiOmbra(clima.sol, k);

    // ---- Escena ----
    r.setRenderTarget(this.rtEscena);
    r.render(scene, camera);
    P[8] = p8;
    P[9] = p9;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    const enMoviment = this.velocitats(r, mobils);

    // ---- Oclusió, contacte i calitja ----
    if (this.ambAo) {
      const u = this.ao.uniforms;
      u.px.value.set(1 / w, 1 / h);
      u.solV.value.copy(sol.position).sub(sol.target.position).transformDirection(camera.matrixWorldInverse);
      u.solForca.value = Math.min(1, sol.intensity) * sol.shadow.intensity;
      u.calitja.value = clima.calitja;
      u.tOmbra.value = sol.shadow.map?.texture ?? null;
      u.hiHaOmbra.value = sol.shadow.map ? 1 : 0;
      u.vistaAOmbra.value.multiplyMatrices(sol.shadow.matrix, camera.matrixWorld);
      this.pinta(r, this.ao, this.rtAo);
    }
    {
      const u = this.compon.uniforms;
      u.ambAo.value = this.ambAo ? 1 : 0;
      u.midaAo.value.set(this.rtAo.width, this.rtAo.height);
      u.solColor.value.copy(sol.color).multiplyScalar(sol.intensity);
      u.cam.value.copy(camera.matrixWorld);
      u.camInv.value.copy(camera.matrixWorldInverse);
      u.temps.value = this.temps;
      u.boira.value = clima.boira;
      this.pinta(r, this.compon, this.rtCompost);
    }

    // ---- TAA ----
    const [vella, nova] = this.historia;
    {
      const u = this.taa.uniforms;
      u.tHist.value = vella.texture;
      u.midaIn.value.set(w, h);
      u.midaOut.value.set(W, H);
      u.jitter.value.set(jx, jy);
      u.reinicia.value = this.reinicia ? 1 : 0;
      this.pinta(r, this.taa, nova);
      this.historia.reverse();
    }
    let imatge = nova;

    // ---- Desenfocament de moviment: només si alguna cosa es mou ----
    const camMou = !this.reinicia && (salt > 2e-3 || this.girCamera() > 6e-4);
    if ((enMoviment || camMou) && !this.opcions.sentMoviment()) {
      this.rajoles.uniforms.px.value.set(1 / this.rtRaj.width, 1 / this.rtRaj.height);
      this.pinta(r, this.rajoles, this.rtRaj);
      const u = this.moviment.uniforms;
      u.tCol.value = imatge.texture;
      u.pxRaj.value.set(1 / this.rtRaj.width, 1 / this.rtRaj.height);
      u.mida.value.set(W, H);
      u.exposicio.value = Math.min(1.2, OBTURADOR / dt);
      this.pinta(r, this.moviment, this.rtMoviment);
      imatge = this.rtMoviment;
    }

    // ---- Profunditat de camp ----
    const objectiu = mode === 'aim' ? 0.35 : mode === 'follow' ? 0.8 : 1.6;
    this.apertura += (objectiu - this.apertura) * (1 - Math.exp(-5 * dt));
    // Els plans curts desenfoquen la tanca, però mantenen les dues files llegibles.
    const proximitat = 1 - THREE.MathUtils.smoothstep(focus, 2.2, 6);
    comu.focus.value = focus;
    comu.obertura.value = this.apertura * (this.opcions.dofVilanova ? 0.28 + 0.24 * proximitat : 1);
    comu.radi.value = 7 * Math.min(1.4, H / 1600);
    this.meitat.uniforms.tCol.value = imatge.texture;
    this.meitat.uniforms.px.value.set(1 / W, 1 / H);
    this.pinta(r, this.meitat, this.rtMeitat);
    this.dof.uniforms.px.value.set(1 / this.rtMeitat.width, 1 / this.rtMeitat.height);
    this.pinta(r, this.dof, this.rtDof);

    // ---- Resplendor: piràmide de baixada i pujada ----
    let font = this.rtMeitat;
    for (const [i, b] of this.rtBloom.entries()) {
      const u = this.baixa.uniforms;
      u.tCol.value = font.texture;
      u.px.value.set(1 / font.width, 1 / font.height);
      u.karis.value = i ? 0 : 1;
      this.pinta(r, this.baixa, b);
      font = b;
    }
    const neteja = r.autoClear;
    r.autoClear = false;
    for (let i = this.rtBloom.length - 1; i > 0; i--) {
      const b = this.rtBloom[i], u = this.puja.uniforms;
      u.tCol.value = b.texture;
      u.px.value.set(1 / b.width, 1 / b.height);
      this.pinta(r, this.puja, this.rtBloom[i - 1]);
    }
    r.autoClear = neteja;

    // ---- Corba de càmera i sortida ----
    this.final.uniforms.tCol.value = imatge.texture;
    this.final.uniforms.mida.value.set(W, H);
    this.pinta(r, this.final, null);
    this.reinicia = false;
  }

  /** Desplaçament (fracció de pantalla) d'un punt llunyà del centre des del fotograma anterior. */
  private girCamera() {
    const abans = this.v.set(0, 0, 0.9).applyMatrix4(this.comu.reproj.value);
    return Math.hypot(abans.x, abans.y);
  }
}
