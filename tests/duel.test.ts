import { describe, expect, it } from 'vitest';
import { acabat, anotaTirada, calTriar, estatRelleu, guanyador, jugadorDelTorn, ma, nouDuel, tiradaDelTorn, totals, triaBanqueta, type Duel } from '../src/game/duel';
import { scoreTirada } from '../src/game/rules';

const tomba = (n: number) => Array.from({ length: 6 }, (_, i) => i < n);
/** Juga el torn actual tombant n bitlles, amb el multiplicador del jugador que tira. */
const juga = (d: Duel, n: number, usats = 3) =>
  anotaTirada(d, scoreTirada(tomba(n), null, usats, d.jugadors[jugadorDelTorn(d)].partida.nextMultiplier));

describe('dos jugadors', () => {
  it('s\'alternen i comparteixen la tirada (pubilla i vent)', () => {
    let d = nouDuel(['Anna', 'Biel']);
    const ordre: [number, number][] = [];
    while (!acabat(d)) { ordre.push([jugadorDelTorn(d), tiradaDelTorn(d)]); d = juga(d, 1); }
    expect(ordre).toEqual(Array.from({ length: 18 }, (_, i) => [i % 2, Math.floor(i / 2)]));
    expect(d.jugadors.map((j) => j.partida.results.length)).toEqual([9, 9]);
    expect(juga(d, 6)).toBe(d);
  });

  it('cada jugador tria banqueta a l\'inici de cada ronda, sense tocar la de l\'altre', () => {
    let d = nouDuel(['Anna', 'Biel']);
    const tries: number[] = [];
    for (let torn = 0; torn < 18; torn++) {
      if (calTriar(d)) { tries.push(torn); d = triaBanqueta(d, torn % 2 ? 'boix' : 'alzina'); }
      d = juga(d, 0);
    }
    expect(tries).toEqual([0, 1, 6, 7, 12, 13]);
    expect(ma(d.jugadors[0])).toEqual(['boix', 'cinta', 'torcat']);
    expect(ma(d.jugadors[1])).toEqual(['alzina', 'cinta', 'torcat']);
    expect(calTriar(d)).toBe(false);
  });

  it('el multiplicador de bitllots estalviats és propi', () => {
    let d = nouDuel(['Anna', 'Biel']);
    d = juga(d, 5, 1); // Anna: bitlla amb el primer → ×2 a la seva següent
    expect(d.jugadors.map((j) => j.partida.nextMultiplier)).toEqual([2, 1]);
    d = juga(d, 3);
    expect(totals(d)).toEqual([10, 3]);
    d = juga(d, 4);
    expect(totals(d)).toEqual([18, 3]);
  });

  it('guanyador o empat', () => {
    let d = nouDuel(['Anna', 'Biel']);
    expect(guanyador(d)).toBeNull();
    d = juga(d, 4);
    expect(guanyador(d)).toBe(0);
    d = juga(d, 6);
    expect(guanyador(d)).toBe(1);
    d = juga(juga(d, 2), 0);
    expect(totals(d)).toEqual([6, 6]);
    expect(guanyador(d)).toBeNull();
  });
});

describe('relleu', () => {
  it('manté el bonus de cadascú entre torns i en triar banqueta', () => {
    let d = nouDuel(['Anna', 'Biel']);
    for (let i = 0; i < 4; i++) d = juga(d, 0);
    d = juga(d, 5, 1);
    expect(estatRelleu(d)).toEqual({ nextMultiplier: 1, finalResponse: false, gapToTie: null, minToWin: null });
    d = juga(d, 5, 2);
    expect(estatRelleu(d).nextMultiplier).toBe(2);
    d = triaBanqueta(d, 'boix');
    expect(estatRelleu(d).nextMultiplier).toBe(2);
    d = juga(d, 0);
    expect(estatRelleu(triaBanqueta(d, 'alzina')).nextMultiplier).toBe(1.5);
  });

  it.each([
    // Bitlles d'Anna, bitllots usats per Biel a la vuitena, empat exacte, mínim per guanyar
    [3, 3, 20, null], [4, 3, null, null], [4, 2, 30, null], [5, 2, null, null], [5, 1, 40, null], [1, 3, null, null], [0, 3, null, null],
  ])('última resposta amb %i bitlles i %i bitllots: empat=%s guanya=%s', (bitlles, usats, gapToTie, minToWin) => {
    let d = nouDuel(['Anna', 'Biel']);
    for (let i = 0; i < 8; i++) {
      d = juga(d, i < bitlles! ? 5 : 0);
      d = i === 7 ? juga(d, 5, usats!) : juga(d, 0);
    }
    expect(estatRelleu(d).finalResponse).toBe(false);
    expect(estatRelleu(juga(d, 0))).toMatchObject({ finalResponse: true, gapToTie, minToWin });
  });

  it('no promet empats impossibles per puntuació discreta i proposa el mínim per guanyar', () => {
    // Dèficit de 7 punts sense multiplicador: 7 no existeix (0,1,2,3,4,6,10,20) → calen 10 per guanyar.
    let d = nouDuel(['Anna', 'Biel']);
    for (let i = 0; i < 7; i++) { d = juga(d, 0); d = juga(d, 0); }
    d = juga(d, 4); d = juga(d, 0); // Anna 4, Biel 0
    d = juga(d, 3); // Anna 7, Biel 0 (darrera resposta de Biel sense bonus)
    expect(estatRelleu(d)).toEqual({ nextMultiplier: 1, finalResponse: true, gapToTie: null, minToWin: 10 });

    // Dèficit imparell (7 punts) amb ×2: tots els totals són parells (0,2,4,6,8,12,20,40) → amb 8 guanyes.
    let d2 = nouDuel(['Anna', 'Biel']);
    for (let i = 0; i < 6; i++) { d2 = juga(d2, 0); d2 = juga(d2, 0); }
    d2 = juga(d2, 6); d2 = juga(d2, 0); // Anna 6, Biel 0
    d2 = juga(d2, 5); d2 = juga(d2, 5, 1); // Anna 16, Biel 10 (×2 següent)
    d2 = juga(d2, 1); // Anna 17, Biel 10 → dèficit 7 amb ×2
    expect(estatRelleu(d2)).toEqual({ nextMultiplier: 2, finalResponse: true, gapToTie: null, minToWin: 8 });
  });
});
