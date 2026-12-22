import { beforeAll, describe, expect, it } from 'vitest';
import { THROW_DISTANCE } from '../src/game/constants';
import { dailyPlan, verificaPartida } from '../src/game/diaria';
import {
  ambLlancament, ambMa, ambTirada, llegeixAcabada, llegeixIntent, nouIntent, partidaDe, repeteix, type Intent,
} from '../src/game/intent';
import { Field, initPhysics, STEP, type ThrowInput } from '../src/game/physics';
import { BITLLOTS, partidaScore } from '../src/game/rules';

const DATE = '2026-11-01';
const MA = ['alzina', 'boix', 'torcat'] as const;
const gest: ThrowInput = { aim: 0.1, power: 0.5, spin: 0.3 };
const desat = (i: Intent) => llegeixIntent(JSON.stringify(i), DATE);
const tres = { down: [true, true, false, false, false, false], used: 3 };

describe('intent de la plantada del dia', () => {
  beforeAll(initPhysics);

  it('el llançament queda desat abans de saber-ne el resultat', () => {
    const i = ambLlancament(ambMa(nouIntent(DATE), [...MA]), 2, gest);
    expect(desat(i)).toMatchObject({ log: [], used: [2], inputs: [gest], hand: MA });
  });

  it('en tancar la tirada avança i, en acabar la ronda, torna a la banqueta', () => {
    let i = ambMa(nouIntent(DATE), [...MA]);
    i = ambTirada(ambLlancament(i, 0, gest), tres);
    expect(desat(i)).toMatchObject({ used: [], inputs: [], hand: MA });
    i = ambTirada(ambTirada(i, tres), tres);
    expect(desat(i)).toMatchObject({ hand: null });
    expect(desat(i)!.log).toHaveLength(3);
  });

  it('es pot llegir amb les nou tirades fetes i el marcador és el del servidor', () => {
    let i = nouIntent(DATE);
    const bitlla = (p: number) => ({ down: [0, 1, 2, 3, 4, 5].map((k) => k !== p), used: 1 });
    for (const p of dailyPlan(DATE).pubilles) i = ambTirada(i, bitlla(p));
    expect(desat(i)).not.toBeNull();
    const v = verificaPartida(DATE, i.log);
    expect(v.ok && v.total).toBe(partidaScore(partidaDe(DATE, i.log)));
  });

  it('ignora dades malmeses o d\'un altre dia', () => {
    const bo = ambLlancament(ambMa(nouIntent(DATE), [...MA]), 0, gest);
    const dolents: unknown[] = [
      null, 42, [], {}, { ...bo, v: 2 }, { ...bo, date: '2026-10-31' }, { ...bo, log: 'x' },
      { ...bo, log: [{ down: [true], used: 3 }] }, { ...bo, log: [{ down: tres.down, used: 1 }] }, { ...bo, log: Array(10).fill(tres) },
      { ...bo, hand: ['alzina', 'alzina', 'boix'] }, { ...bo, hand: ['ferro', 'boix', 'cinta'] }, { ...bo, hand: null },
      { ...bo, used: [3] }, { ...bo, used: [] }, { ...bo, used: [0, 0], inputs: [gest, gest] }, { ...bo, inputs: [{ aim: null, power: 1, spin: 0 }] },
    ];
    for (const d of dolents) expect(llegeixIntent(JSON.stringify(d), DATE), JSON.stringify(d)).toBeNull();
    expect(llegeixIntent('{trencat', DATE)).toBeNull();
    expect(llegeixIntent(null, DATE)).toBeNull();
  });

  it('llegeix les partides acabades en el format actual i descarta les malmeses', () => {
    const log = Array(9).fill(tres);
    const g = { partida: partidaDe(DATE, log), log, enviada: true, rank: 2, count: 5 };
    expect(llegeixAcabada(JSON.stringify(g))).toEqual(g);
    for (const d of ['{trencat', '{}', '"x"', '{"partida":{"results":[]},"log":[]}', null]) expect(llegeixAcabada(d), String(d)).toBeNull();
  });

  it('repetir els llançaments desats dona exactament el mateix que jugar-los en viu', () => {
    const wind = dailyPlan(DATE).wind[0];
    const gestos: ThrowInput[] = [{ aim: 0.55, power: 0.45, spin: -0.4 }, { aim: -0.2, power: 0.6, spin: 0.7 }, { aim: 0, power: 0.5, spin: 0 }];
    const camp = () => {
      const f = new Field(THROW_DISTANCE.infantil);
      f.wind = wind;
      f.plant();
      return f;
    };
    const viu = camp();
    let i = ambMa(nouIntent(DATE), [...MA]);
    gestos.forEach((g, n) => {
      i = ambLlancament(i, n, g);
      viu.throwClub(g, BITLLOTS[MA[n]]);
      // Com el bucle del joc: fotogrames irregulars, càmera lenta i com a molt 10 passos cadascun.
      let acc = 0;
      for (let k = 0; !viu.settled(); k++) {
        acc += [1 / 60, 1 / 33, 0.05, 1 / 120 * 0.55][k % 4];
        for (let s = 0; acc >= STEP && s < 10 && !viu.settled(); s++) { viu.step(); acc -= STEP; }
      }
      // Es recarrega després de cada llançament i es compara tot l'estat.
      const represa = camp();
      repeteix(represa, desat(i)!);
      expect(represa.pinStates()).toEqual(viu.pinStates());
      expect(represa.clubStates()).toEqual(viu.clubStates());
      expect(represa.down()).toEqual(viu.down());
      represa.free();
    });
    viu.free();
  });
});
