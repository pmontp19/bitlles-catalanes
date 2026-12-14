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
