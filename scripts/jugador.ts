// Jugador simulat per a `npm run sim`: mira les bitlles que queden dretes, tria el gest amb la guia
// (la mateixa predicció que veu una persona) i després l'executa amb l'error del seu nivell.
// No consulta mai la física abans de llançar. El que sap de cada bitllot ho ha après practicant
// (`practica` + `aprèn`): quantes vegades cau una bitlla segons per on passa la guia.
import { PIN_LAYOUT } from '../src/game/constants';
import { Field, prediuTrajectoria, type ThrowInput } from '../src/game/physics';
import { baseScore, mulberry32, type BitllotSpec } from '../src/game/rules';

/** Desviació típica de l'error, en unitats del gest (aim 1 = 25° d'inclinació del traç). */
export type Nivell = { nom: string; aim: number; power: number; spin: number };
export const NIVELLS: Nivell[] = [
  { nom: 'novell', aim: 0.25, power: 0.12, spin: 0.25 },
  { nom: 'mitjà', aim: 0.12, power: 0.07, spin: 0.15 },
  { nom: 'expert', aim: 0.05, power: 0.035, spin: 0.08 },
];

export type Rnd = () => number;
export const gauss = (r: Rnd) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
/** Generador propi de cada mostra: tots els bitllots reben exactament els mateixos errors. */
export const llavor = (...n: number[]) => mulberry32(n.reduce((h, v) => Math.imul(h ^ v, 2654435761) >>> 0, 2166136261));
const limita = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// ---------- El que veu ----------
export type Bitlla = { x: number; z: number; dreta: boolean };
export const mira = (f: Field): Bitlla[] => {
  const down = f.down();
  return f.pinStates().map((p, i) => ({ x: p?.x ?? 0, z: p?.z ?? 0, dreta: !down[i] }));
};

const ZONES = { curt: 0, be: 1, llarg: 2 } as const;
const COSTAT = [0.04, 0.08, 0.12, 0.16, 0.22, 0.3, 0.45];
const FONDARIA = [-0.3, 0, 0.25, 0.5, 0.8, 1.2];
const CASELLES = 3 * (COSTAT.length + 1) * (FONDARIA.length + 1);
const tram = (v: number, talls: number[]) => { let i = 0; while (i < talls.length && v >= talls[i]) i++; return i; };

type Pred = ReturnType<typeof prediuTrajectoria>;
/** Casella d'una bitlla respecte a la guia: zona, distància lateral al camí i on cau el bitllot. */
function casella(pred: Pred, b: Bitlla): number {
  let d = Infinity;
  for (const [a, c] of [[pred.entrada, pred.caiguda], [pred.caiguda, pred.terra]]) {
    const dx = c.x - a.x, dz = c.z - a.z, len2 = dx * dx + dz * dz || 1;
    const t = limita(((b.x - a.x) * dx + (b.z - a.z) * dz) / len2, 0, 1);
    d = Math.min(d, Math.hypot(a.x + t * dx - b.x, a.z + t * dz - b.z));
  }
  return (ZONES[pred.zona] * (COSTAT.length + 1) + tram(d, COSTAT)) * (FONDARIA.length + 1) + tram(pred.caiguda.z - b.z, FONDARIA);
}

// ---------- El que ha après ----------
/** [llançaments vistos, bitlles tombades] per casella. */
export type Practica = number[];
export type Experiencia = Float64Array;

export function practica(distance: number, spec: BitllotSpec, inici: number, n: number): Practica {
  const out = new Array<number>(CASELLES * 2).fill(0);
  for (let i = inici; i < inici + n; i++) {
    const r = llavor(99, i);
    // La meitat amb totes plantades, la resta amb plantades a mitges.
    const present = PIN_LAYOUT.map(() => i % 2 === 0 || r() < 0.55);
    const input = { aim: limita(gauss(r) * 0.25, -0.8, 0.8), power: 0.4 + r() * 0.6, spin: r() < 0.6 ? 0 : r() * 1.6 - 0.8 };
    const f = new Field(distance);
    f.plant(present);
    const abans = mira(f);
    const pred = prediuTrajectoria(input, distance, spec);
    f.throwClub(input, spec);
    while (!f.settled()) f.step();
    const despres = f.down();
    abans.forEach((b, p) => {
      if (!b.dreta) return;
      const c = casella(pred, b) * 2;
      out[c]++;
      if (despres[p]) out[c + 1]++;
    });
    f.free();
  }
  return out;
}

/** Probabilitat de caiguda per casella. Les caselles poc vistes s'acosten a la mitjana del seu costat. */
export function apren(p: Practica): Experiencia {
  const exp = new Float64Array(CASELLES);
  const nf = FONDARIA.length + 1;
  for (let c = 0; c < CASELLES; c += nf) {
    let n = 0, k = 0;
    for (let j = c; j < c + nf; j++) { n += p[2 * j]; k += p[2 * j + 1]; }
    const prior = (k + 0.5) / (n + 5);
    for (let j = c; j < c + nf; j++) exp[j] = (p[2 * j + 1] + 8 * prior) / (p[2 * j] + 8);
  }
  return exp;
}

// ---------- Com tria ----------
/**
 * Valor orientatiu d'haver-ne tombat 0..6 segons els bitllots que queden després. Amb bitllots per llançar,
 * quedar-se a mitges també val, perquè encara es pot fer bitlla; amb 5 o 6 la tirada s'acaba.
 */
const VALOR = [
  [0, 1, 2, 3, 4, 10, 6],
  [3.5, 4.3, 5.2, 6.2, 7.5, 10, 6],
  [5.5, 6, 6.7, 7.5, 8.4, 10, 6],
];

/** Valor esperat d'un gest segons el que el jugador sap (bitlles independents). */
function valor(input: ThrowInput, distance: number, spec: BitllotSpec, exp: Experiencia, pins: Bitlla[], queden: number): number {
  const pred = prediuTrajectoria(input, distance, spec);
  let dist = [1];
  let tombades = 0;
  for (const b of pins) {
    if (!b.dreta) { tombades++; continue; }
    const p = exp[casella(pred, b)];
    const next = new Array<number>(dist.length + 1).fill(0);
    for (let k = 0; k < dist.length; k++) { next[k] += dist[k] * (1 - p); next[k + 1] += dist[k] * p; }
    dist = next;
  }
  return dist.reduce((s, q, k) => s + q * (queden ? VALOR[queden][tombades + k] : baseScore(tombades + k)), 0);
}

/** Punts d'integració de l'error propi: qui té el pols menys fi ha d'apuntar on li perdoni més. */
const SIGMA: [number, number][] = [[0, 1 / 2], [-1.4, 1 / 4], [1.4, 1 / 4]];

/**
 * Tria el gest. `queden` = bitllots que li quedaran després d'aquest. Primer descarta amb el gest
 * perfecte i després compara els millors tenint en compte el seu error.
 */
export function tria(distance: number, spec: BitllotSpec, exp: Experiencia, pins: Bitlla[], queden: number, nivell: Nivell) {
  const candidats: { input: ThrowInput; v: number }[] = [];
  for (let a = -12; a <= 12; a++) {
    // Es pensa en on vol anar; el bitllot amb cinta demana inclinar més el dit per arribar al mateix lloc.
    const aim = limita((a * 0.05) / spec.aimScale, -1, 1);
    for (let p = 0; p <= 11; p++) {
      for (const spin of [0, -0.5, 0.5]) {
        const input = { aim, power: 0.45 + p * 0.05, spin };
        candidats.push({ input, v: valor(input, distance, spec, exp, pins, queden) });
      }
    }
  }
  candidats.sort((a, b) => b.v - a.v);
  let millor = candidats[0];
  let max = -Infinity;
  for (const c of candidats.slice(0, 40)) {
    let v = 0;
    for (const [da, wa] of SIGMA) {
      for (const [dp, wp] of SIGMA) {
        const input = { aim: c.input.aim + da * nivell.aim, power: c.input.power + dp * nivell.power, spin: c.input.spin };
        v += wa * wp * valor(input, distance, spec, exp, pins, queden);
      }
    }
    if (v > max) { max = v; millor = c; }
  }
  return { input: millor.input, valor: max };
}

/** El gest que surt de la mà: el volgut més l'error, amb la mateixa zona morta d'efecte que `gestureToInput`. */
export function executa(input: ThrowInput, nivell: Nivell, r: Rnd): ThrowInput {
  const spin = limita(input.spin + gauss(r) * nivell.spin, -1, 1);
  return {
    aim: limita(input.aim + gauss(r) * nivell.aim, -1, 1),
    power: limita(input.power + gauss(r) * nivell.power, 0, 1),
    spin: Math.abs(spin) < 0.12 ? 0 : spin,
  };
}
