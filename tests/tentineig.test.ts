import { describe, expect, it } from 'vitest';
import { formatAngle, Tentineig } from '../src/game/tentineig';

function pas(t: Tentineig, temps: number, angle: number, velocitat = 1, altra = 0, tombades = 4, used = 3) {
  const angles = [angle, tombades === 5 ? 90 : 12, 90, 90, 90, 90];
  for (let i = 2 + tombades; i < 6; i++) angles[i] = 0;
  return t.actualitza(angles, [velocitat, altra, 0, 0, 0, 0], temps, {
    down: angles.map(a => a > 45), pubilla: 0, used, multiplier: 1.5,
  });
}

describe('suspens durant el tentineig', () => {
  it.each([1, 2, 3])('entre quatre i cinc només enfoca al darrer bitllot (tir %i)', used => {
    const t = new Tentineig();
    for (const temps of [0, 1]) {
      const focus = pas(t, temps, 41, 1, 0, 4, used);
      if (used < 3) expect(focus).toBeNull();
      else expect(focus?.llindar).toBe(true);
    }
    expect(t.activat).toBe(used === 3);
  });

  it.each([[41, 0], [41, 0.02], [80, 1]])('ignora una inclinació de %i° a %f rad/s', (angle, velocitat) => {
    const t = new Tentineig();
    for (let i = 0; i < 180; i++) expect(pas(t, i / 60, angle, velocitat)).toBeNull();
    expect(t.activat).toBe(false);
  });

  it.each([0, 1, 3])('ignora el tentineig llarg amb %i altres bitlles tombades', tombades => {
    const t = new Tentineig();
    for (let i = 0; i < 180; i++) {
      expect(pas(t, i / 60, 35 + 5 * Math.sin(i / 6), 1, 0, tombades)).toBeNull();
    }
  });

  it('manté el pla general amb dues bitlles en moviment i cancel·la el primer pla si es mou la segona', () => {
    const t = new Tentineig();
    for (let i = 0; i < 120; i++) expect(pas(t, i / 60, 40, 1, 1)).toBeNull();
    expect(pas(t, 2.3, 40)?.llindar).toBe(true);
    expect(pas(t, 3.3, 41)?.detall).toBe(true);
    expect(pas(t, 3.4, 42, 1, 1)).toBeNull();
    expect(pas(t, 4, 43)).toBeNull();
  });

  it('entre quatre i cinc, accelera els batecs i limita el primer pla a tres segons', () => {
    const t = new Tentineig();
    const batecs: number[] = [];
    for (let i = 0; i < 360; i++) {
      const temps = i / 60;
      const focus = pas(t, temps, 9 + 5 * Math.sin(temps * 10));
      if (focus?.batec) {
        expect(focus).toMatchObject({ index: 0, detall: true, llindar: false });
        batecs.push(temps);
      }
      if (temps >= 3.9) expect(focus).toBeNull();
    }
    expect(batecs[0]).toBeCloseTo(0.9);
    expect(batecs.length).toBeGreaterThan(3);
    expect(batecs.at(-1)! - batecs.at(-2)!).toBeLessThan(batecs[1] - batecs[0]);
  });

  it.each([1, 2, 3])('segueix la pubilla entre bitlla d’or i llenya a cada tir (%i)', used => {
    const t = new Tentineig();
    expect(pas(t, 0, 44, 1, 0, 5, used)).toMatchObject({ index: 0, llindar: true, detall: false, batec: false });
    expect(pas(t, 1, 46, 1, 0, 5, used)).toMatchObject({ index: 0, llindar: true, detall: true, batec: true });
    expect(pas(t, 1.1, 60, 1, 0, 5, used)).toBeNull();
  });

  it('tolera un canvi de sentit, acaba en repòs i no enfoca cap altra bitlla', () => {
    const t = new Tentineig();
    pas(t, 0, 35);
    expect(pas(t, 1, 41)?.detall).toBe(true);
    expect(pas(t, 1.1, 41, 0)?.llindar).toBe(false);
    expect(pas(t, 1.3, 41, 0)).toBeNull();
    for (let i = 0; i < 120; i++) expect(pas(t, 2 + i / 60, 41, 0, 1)).toBeNull();
  });
});

it('mostra l’angle amb l’horitzontal sense confondre els dos costats del llindar', () => {
  expect(formatAngle(44.6)).toBe('45,4°');
  expect(formatAngle(45.4)).toBe('44,6°');
  expect(formatAngle(44.999)).not.toBe(formatAngle(45.001));
  expect(formatAngle(45)).not.toBe(formatAngle(45.001));
  expect(formatAngle(38.2)).toBe('52°');
});
