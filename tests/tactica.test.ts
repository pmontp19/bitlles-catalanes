import { expect, test } from 'vitest';
import { decideix, type Tactica } from '../scripts/tactica';
import { newPartida, pushResult, scoreTirada } from '../src/game/rules';
import { PIN_LAYOUT } from '../src/game/constants';

const pins = PIN_LAYOUT.map(([x, z]) => ({ x, z, dreta: true }));
const ma = ['alzina', 'boix', 'cinta'] as const;
const or = pushResult(newPartida(), scoreTirada([false, true, true, true, true, true], 0, 1));
const dues = pushResult(or, scoreTirada([false, true, true, true, true, true], 1, 2, or.nextMultiplier));
const tir = (tipus: Tactica['tipus'], p = newPartida(), camp = pins) =>
  decideix({ tipus }, p, camp, 0, [...ma]);

test('Mercè torna a jugar per punts després de la segona bitlla', () => {
  const parella = pins.map((b, i) => ({ ...b, dreta: i < 2 }));
  expect(tir('neteja', dues, parella)).toEqual(tir('punts', dues, parella));
  expect(tir('neteja', dues)).toEqual(tir('punts', dues));
  expect(tir('neteja', or, parella).power).toBeGreaterThan(0.6);
  expect(tir('neteja', newPartida(), parella).power).toBeGreaterThan(0.6);
});

test('Pau i Núria tornen a jugar per punts quan han complert', () => {
  expect(tir('estalvi').power).toBeGreaterThan(tir('punts').power);
  expect(tir('or').x).toBeGreaterThan(0);
  expect(tir('or').kind).toBe('cinta');
  for (const tipus of ['or', 'estalvi'] as const) expect(tir(tipus, or)).toEqual(tir('punts', or));
});

test('la variant conservadora de la Mercè pot tirar curt fins i tot amb sis dretes', () => {
  const tactica = { tipus: 'neteja', conserva: true } as const;
  expect(decideix(tactica, newPartida(), pins, 0, [...ma])).toEqual(tir('punts'));
  expect(decideix(tactica, or, pins, 0, [...ma])).toEqual(tir('punts', or));
  expect(decideix(tactica, dues, pins, 0, [...ma]).power).toBe(0.1);
  expect(tir('neteja', or).power).toBeGreaterThan(0.6);
});
