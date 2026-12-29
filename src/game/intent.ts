// Intent de la plantada del dia: el que cal desar a cada llançament per reprendre'l on era.
// Pur: sense DOM, sense emmagatzematge ni three.js. `main.ts` decideix quan i on es desa.
//
// Es desa en deixar anar el bitllot, abans de saber-ne el resultat: recarregar no el deixa repetir.
// En reprendre, els llançaments de la tirada en curs es tornen a simular amb la mateixa física.
import { dailyPlan, type TiradaEnviada } from './diaria';
import { Field, type ThrowInput } from './physics';
import {
  ALL_BITLLOTS, BITLLOTS, newPartida, pushResult, scoreTirada, tiradaOver, TOTAL_TIRADES, type BitllotKind, type Partida,
} from './rules';
import { BITLLOTS_PER_TIRADA, TIRADES_PER_RONDA } from './constants';

export type Intent = {
  v: 1;
  date: string;
  /** Tirades acabades. */
  log: TiradaEnviada[];
  /** Bitllots triats per a la ronda; `null` mentre no s'ha triat la banqueta. */
  hand: BitllotKind[] | null;
  /** Tirada en curs: posició a la mà i gest de cada bitllot ja llançat. */
  used: number[];
  inputs: ThrowInput[];
};

export const intentKey = (date: string) => `diaria-curs:${date}`;

export const nouIntent = (date: string): Intent => ({ v: 1, date, log: [], hand: null, used: [], inputs: [] });

export const ambMa = (i: Intent, hand: BitllotKind[]): Intent => ({ ...i, hand: [...hand] });

export const ambLlancament = (i: Intent, sel: number, input: ThrowInput): Intent => ({
  ...i,
  used: [...i.used, sel],
  inputs: [...i.inputs, { aim: input.aim, power: input.power, spin: input.spin }],
});

/** Tanca la tirada en curs. En acabar la ronda, caldrà tornar a triar la banqueta. */
export function ambTirada(i: Intent, t: TiradaEnviada): Intent {
  const log = [...i.log, { down: [...t.down], used: t.used }];
  return { ...i, log, hand: log.length % TIRADES_PER_RONDA ? i.hand : null, used: [], inputs: [] };
}

/** Marcador de les tirades ja acabades, amb la pubilla del dia. */
export function partidaDe(date: string, log: TiradaEnviada[]): Partida {
  const { pubilles } = dailyPlan(date);
  return log.reduce((p, t, n) => pushResult(p, scoreTirada(t.down, pubilles[n], t.used, p.nextMultiplier)), newPartida());
}

/** Torna a simular els llançaments de la tirada en curs en un camp acabat de plantar (amb el vent posat). */
export function repeteix(field: Field, i: Intent) {
  i.inputs.forEach((input, n) => {
    field.throwClub(input, BITLLOTS[i.hand![i.used[n]]]);
    while (!field.settled()) field.step();
  });
}

// ---------- Lectura de dades desades (poden estar malmeses) ----------
const objecte = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const llista = (x: unknown, max: number, ok: (e: unknown) => boolean): x is unknown[] => Array.isArray(x) && x.length <= max && x.every(ok);

function parse(raw: string | null): unknown {
  try { return JSON.parse(raw ?? 'null'); } catch { return null; }
}

const esTirada = (t: unknown) =>
  objecte(t) && Array.isArray(t.down) && t.down.length === 6 && t.down.every((d) => typeof d === 'boolean') &&
  Number.isInteger(t.used) && (t.used as number) >= 1 && (t.used as number) <= BITLLOTS_PER_TIRADA &&
  tiradaOver(t.down as boolean[], t.used as number);

const esGest = (g: unknown) => objecte(g) && ['aim', 'power', 'spin'].every((k) => Number.isFinite(g[k]));

/** Intent en curs d'aquesta data, o `null` si no n'hi ha o no es pot fer servir. */
export function llegeixIntent(raw: string | null, date: string): Intent | null {
  const i = parse(raw);
  if (!objecte(i) || i.v !== 1 || i.date !== date) return null;
  const { log, hand, used, inputs } = i;
  if (!llista(log, TOTAL_TIRADES, esTirada)) return null;
  if (hand !== null && !(llista(hand, BITLLOTS_PER_TIRADA, (k) => ALL_BITLLOTS.includes(k as BitllotKind)) &&
    new Set(hand).size === BITLLOTS_PER_TIRADA)) return null;
  if (!llista(used, BITLLOTS_PER_TIRADA, (n) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < BITLLOTS_PER_TIRADA)) return null;
  if (!llista(inputs, BITLLOTS_PER_TIRADA, esGest) || inputs.length !== used.length || new Set(used).size !== used.length) return null;
  if (inputs.length && (!hand || log.length === TOTAL_TIRADES)) return null;
  return i as Intent;
}

/** Partida del dia ja acabada (`diaria:<data>`). */
export type EstatDiaria = 'enviant' | 'enviada' | 'ajornada' | 'error' | 'caducada';
export type DiariaGuardada = { partida: Partida; log: TiradaEnviada[]; enviada?: boolean; estat?: EstatDiaria; rank?: number; count?: number };

export function llegeixAcabada(raw: string | null): DiariaGuardada | null {
  const g = parse(raw);
  if (!objecte(g) || !objecte(g.partida) || !Array.isArray(g.log)) return null;
  const r = g.partida.results;
  if (!Array.isArray(r) || r.length !== TOTAL_TIRADES || !r.every((t) => objecte(t) && Number.isFinite(t.total))) return null;
  return g as DiariaGuardada;
}
