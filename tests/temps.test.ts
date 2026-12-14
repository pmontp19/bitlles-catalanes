import { expect, test } from 'vitest';
import { ambient, hores, cels } from '../src/game/temps';

test('admet cada combinació de llum i temps de Vilanova', () => {
  for (const hora of Object.keys(hores))
    for (const temps of Object.keys(cels)) {
      expect(ambient(hora, temps)).toEqual({ hora, temps });
    }
});

test('els valors desconeguts recuperen els valors per defecte independentment', () => {
  expect(ambient()).toEqual({ hora: 'tarda', temps: 'sol' });
  expect(ambient('constructor', 'pluja')).toEqual({ hora: 'tarda', temps: 'pluja' });
  expect(ambient('nit', '__proto__')).toEqual({ hora: 'nit', temps: 'sol' });
});

import dia from '../models/llum.json';

test('la llum de dia segueix el recorregut del sol a Vilanova', () => {
  for (const mostra of Object.values(dia)) {
    const [est, vertical, sud] = mostra.dir;
    expect(Math.hypot(est, vertical, sud)).toBeCloseTo(1, 5);
    expect(Math.asin(vertical) * 180 / Math.PI).toBeCloseTo(mostra.elevacio, 2);
    expect(mostra.intensitat).toBeGreaterThan(0);
  }
  expect(dia.mati.dir[0]).toBeGreaterThan(0);
  expect(dia.tarda.dir[0]).toBeLessThan(0);
  expect(dia.migdia.elevacio).toBeGreaterThan(dia.tarda.elevacio);
});
