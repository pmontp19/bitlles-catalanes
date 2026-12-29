import { describe, expect, it } from 'vitest';
import { breakdown, celebracio, destacatPartida, estatEnviamentDiaria, feelMode, formatMult, nextTarget, WoodAttacks } from '../src/game/feel';
import { Field, initPhysics, STEP } from '../src/game/physics';
import { THROW_DISTANCE } from '../src/game/constants';
import { BITLLOTS, scoreTirada } from '../src/game/rules';

describe('Proves de sensació', () => {
  it('són voluntàries', () => {
    expect([null, 'foo', 'base', 'ofici', 'placa'].map(feelMode)).toEqual(['base','base','base','ofici','placa']);
  });
  it('distingeix la pubilla salvable de la tombada', () => {
    const down = [false, true, true, false, true, true];
    expect(nextTarget(down, 0)).toBe('Tomba’n una · Salva la pubilla');
    expect(nextTarget(down, 1)).toBe('Tomba’n una · Deixa’n una dreta');
  });
  it('separa el multiplicador actual del futur', () => {
    const gold = scoreTirada([false, true, true, true, true, true], 0, 1, 1.5);
    expect(breakdown(gold, true)).toBe('Pubilla dreta\u00A0×2 · Bonus\u00A0×1,5 · Següent\u00A0×2');
    expect(breakdown(gold, false)).toBe('Pubilla dreta\u00A0×2 · Bonus\u00A0×1,5');
    expect(formatMult(1.5)).toBe('×1,5');
  });
  it('només anuncia els bitllots estalviats si queda una tirada', () => {
    const bitlla = scoreTirada([false, true, true, true, true, true], 1, 2);
    expect(breakdown(bitlla, true)).toBe('Següent\u00A0×1,5');
    expect(breakdown(bitlla, false)).toBe('');
  });
  it('explica la llenya i conserva el bonus aplicat fins a la darrera tirada', () => {
    const llenya = scoreTirada([true, true, true, true, true, true], 0, 1, 2);
    expect(breakdown(llenya, false)).toBe('Cap dreta · Bonus\u00A0×2');
  });
  it('distingeix els estats d’enviament de la plantada del dia', () => {
    const base = { partida: { results: [], nextMultiplier: 1 }, log: [] };
    expect(estatEnviamentDiaria({ ...base, estat: 'enviant' })).toMatchObject({ potEnviar: false });
    expect(estatEnviamentDiaria({ ...base, estat: 'ajornada' })).toMatchObject({ text: 'Encara no enviat al rànquing', potEnviar: true });
    expect(estatEnviamentDiaria({ ...base, estat: 'error' })).toMatchObject({ potEnviar: true });
    expect(estatEnviamentDiaria({ ...base, estat: 'caducada' })).toMatchObject({ potEnviar: false });
    expect(estatEnviamentDiaria({ ...base, enviada: true, rank: 2, count: 10 })).toMatchObject({ potEnviar: false, classe: 'posicio' });
  });
  it('omet la segona línia quan no hi ha cap bonificació ni llenya', () => {
    const partial = scoreTirada([true, true, true, true, false, false], 0, 3);
    expect(breakdown(partial, true)).toBe('');
  });
  it('separa els cops de fusta però agrupa les vibracions', () => {
    const a = new WoodAttacks();
    expect(a.sample(0, 0.1)).toBe(0);
    expect(a.sample(0, 1.5)).toBe(.5);
    a.sample(0, 0);
    expect(a.sample(0, 3)).toBe(0);
    expect(a.sample(1, 4)).toBe(1);
    expect(a.pulse(1, 1)).toBe(15);
    expect(a.pulse(1.05, 1)).toBe(0);
    expect(a.pulse(1.1, 0)).toBe(0);
    expect(a.pulse(1.11, .5)).toBe(10);
  });
});

it('tria una sola celebració i reserva els aplaudiments de plaça per a la pubilla', () => {
  const down = [false, true, true, true, true, true];
  const normal = scoreTirada(down, 1, 1);
  const gold = scoreTirada(down, 0, 1);
  expect(celebracio(normal, false, false)).toBe('cheer');
  expect(celebracio(gold, false, false)).toBe('cheer');
  expect(celebracio(gold, false, true)).toBe('aplaudiments');
  expect(celebracio(normal, true, true)).toBeNull();
  expect(celebracio(gold, true, false)).toBe('aplaudiments');
  expect(celebracio(scoreTirada(down.map(() => true), 0, 1), false, true)).toBeNull();
});

it('conserva l’atac gradual i només es rearma després de repòs continu', () => {
  const a = new WoodAttacks();
  for (const speed of [.1, .4, .6]) expect(a.sample(0, speed)).toBe(0);
  expect(a.sample(0, 3)).toBe(1);
  const quiet = Array(Math.ceil(.1 / STEP)).fill(.2);
  for (let i = 0; i < 10; i++) {
    for (const speed of [...quiet.slice(1), .25, .4, 1]) expect(a.sample(0, speed)).toBe(0);
  }
  for (const speed of [...quiet, .4]) expect(a.sample(0, speed)).toBe(0);
  expect(a.sample(0, 1.5)).toBe(.5);
});

it('detecta les bitlles tombades amb els mateixos cops i polsos a 30, 60 i 120 Hz', async () => {
  await initPhysics();
  function run(aim: number, hz: number) {
    const field = new Field(THROW_DISTANCE.infantil);
    try {
      field.plant();
      field.throwClub({ aim, power: .75, spin: 0 }, BITLLOTS.alzina);
      const attacks = new WoodAttacks(field.pins);
      const sounds: number[][] = [], pulses: number[][] = [];
      while (!field.settled()) {
        for (let i = 0; i < Math.round(1 / (hz * STEP)) && !field.settled(); i++) {
          field.step();
          const pulse = attacks.step(field, (strength, pitch, x) => sounds.push([field.time, strength, pitch, x]));
          if (pulse) pulses.push([field.time, pulse]);
        }
      }
      const down = field.down();
      expect(down.some(Boolean)).toBe(true);
      down.forEach((fell, i) => {
        if (fell) expect(sounds.some(([, , pitch]) => pitch === 1 + i * .04)).toBe(true);
      });
      expect(pulses.length).toBeGreaterThan(0);
      for (let i = 1; i < pulses.length; i++) expect(pulses[i][0] - pulses[i - 1][0]).toBeGreaterThanOrEqual(.085);
      return { down, sounds, pulses };
    } finally { field.free(); }
  }
  for (const aim of [0, -.15, .15]) {
    const baseline = run(aim, 120);
    expect(run(aim, 60)).toEqual(baseline);
    expect(run(aim, 30)).toEqual(baseline);
  }
});

describe('destacat de l’acta', () => {
  const cinc = [false, true, true, true, true, true];
  const zero = scoreTirada(Array(6).fill(false), null, 3);
  const bitlla = scoreTirada(cinc, null, 3);
  const or = scoreTirada(cinc, 0, 3, 1.5);

  it('omet les partides buides o sense punts', () => {
    expect(destacatPartida({ results: [], nextMultiplier: 1 })).toBeNull();
    expect(destacatPartida({ results: [zero], nextMultiplier: 1 })).toBeNull();
  });

  it('indica la primera màxima amb els punts reals i el tipus de bitlla', () => {
    expect(destacatPartida({ results: [bitlla, or, or], nextMultiplier: 1 })).toBe('Bitlla d’or! · Tirada 2 · 30 punts');
    expect(destacatPartida({ results: [bitlla], nextMultiplier: 1 })).toBe('Bitlla! · Tirada 1 · 10 punts');
  });

  it('no inventa cap bitlla si només hi ha un punt', () => {
    const un = scoreTirada([true, false, false, false, false, false], null, 3);
    expect(destacatPartida({ results: [un], nextMultiplier: 1 })).toBe('Millor tirada · Tirada 1 · 1 punt');
  });
});
