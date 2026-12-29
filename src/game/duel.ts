// Partida local per a dos jugadors, passant-se el mòbil: ordre dels torns, estat de cadascú i resultat.
// Pur: sense DOM, física ni desat. Els dos juguen la tirada i amb les mateixes condicions (pubilla i vent).
import { ALL_BITLLOTS, newPartida, partidaScore, pushResult, scoreTirada, TOTAL_TIRADES, type BitllotKind, type Partida, type TiradaResult } from './rules';
import { TIRADES_PER_RONDA } from './constants';

export type Index = 0 | 1;
export type Jugador = {
  nom: string;
  /** Tirades, puntuació i multiplicador de bitllots estalviats propis. */
  partida: Partida;
  /** Bitllot que deixa a la banqueta aquesta ronda. */
  banqueta: BitllotKind | null;
};
export type Duel = { jugadors: [Jugador, Jugador] };

const nou = (nom: string): Jugador => ({ nom, partida: newPartida(), banqueta: null });
export const nouDuel = (noms: readonly [string, string]): Duel => ({ jugadors: [nou(noms[0]), nou(noms[1])] });

/** Torns jugats entre tots dos. */
const tornsJugats = (d: Duel) => d.jugadors[0].partida.results.length + d.jugadors[1].partida.results.length;
export const acabat = (d: Duel) => tornsJugats(d) >= 2 * TOTAL_TIRADES;
/** A qui li toca: s'alternen tirada a tirada i comença el primer. */
export const jugadorDelTorn = (d: Duel) => (tornsJugats(d) % 2) as Index;
/** Tirada (0-8) del torn actual: la mateixa per a tots dos, i per tant la mateixa pubilla i vent. */
export const tiradaDelTorn = (d: Duel) => Math.floor(tornsJugats(d) / 2);
/** A l'inici de cada ronda, cada jugador tria el seu bitllot de banqueta. */
export const calTriar = (d: Duel) => !acabat(d) && tiradaDelTorn(d) % TIRADES_PER_RONDA === 0;

export const ma = (j: Jugador): BitllotKind[] => ALL_BITLLOTS.filter((k) => k !== j.banqueta);

function canvia(d: Duel, f: (j: Jugador) => Jugador): Duel {
  const i = jugadorDelTorn(d);
  return { jugadors: d.jugadors.map((j, k) => (k === i ? f(j) : j)) as [Jugador, Jugador] };
}
export const triaBanqueta = (d: Duel, banqueta: BitllotKind) => canvia(d, (j) => ({ ...j, banqueta }));
/** Anota la tirada al jugador del torn i passa al següent. */
export const anotaTirada = (d: Duel, r: TiradaResult) => (acabat(d) ? d : canvia(d, (j) => ({ ...j, partida: pushResult(j.partida, r) })));

export const totals = (d: Duel): [number, number] => [partidaScore(d.jugadors[0].partida), partidaScore(d.jugadors[1].partida)];

/** Puntuacions possibles en una tirada amb el multiplicador donat, derivades de `scoreTirada`. */
function puntuacionsPossibles(multiplier: number): number[] {
  const mk = (n: number) => Array.from({ length: 6 }, (_, k) => k < n);
  const base = [0, 1, 2, 3, 4, 6].map((n) => scoreTirada(mk(n), null, 3, multiplier).total);
  const bitlla = scoreTirada(mk(5), null, 3, multiplier).total;
  const or = scoreTirada(mk(5), 5, 3, multiplier).total;
  return [...new Set([...base, bitlla, or])].sort((a, b) => a - b);
}

export function estatRelleu(d: Duel) {
  const i = jugadorDelTorn(d);
  const { nextMultiplier } = d.jugadors[i].partida;
  const finalResponse = tiradaDelTorn(d) === TOTAL_TIRADES - 1 && i === 1;
  const [a, b] = totals(d);
  const gap = a - b;
  if (!finalResponse || gap <= 0) return { nextMultiplier, finalResponse, gapToTie: null as number | null, minToWin: null as number | null };
  const possibles = puntuacionsPossibles(nextMultiplier);
  if (possibles.includes(gap)) return { nextMultiplier, finalResponse, gapToTie: gap, minToWin: null as number | null };
  const minToWin = possibles.find((p) => p > gap) ?? null;
  return { nextMultiplier, finalResponse, gapToTie: null as number | null, minToWin };
}

/** Índex del guanyador, o `null` si hi ha empat. */
export function guanyador(d: Duel): Index | null {
  const [a, b] = totals(d);
  return a === b ? null : a > b ? 0 : 1;
}
