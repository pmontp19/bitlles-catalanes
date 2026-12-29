import { expect, it } from 'vitest';
import { gaugeBounds } from '../src/game/gest-fx';

it.each([300, 375, 390, 459])('manté la força i l’etiqueta entre el vent i el bastidor a %i px', (height) => {
  const top = 12, bottom = top + height;
  for (const y of [top, top + height / 2, bottom]) {
    const { gh, gy } = gaugeBounds(y, { top, bottom, height });
    expect(gy - 30).toBeGreaterThanOrEqual(top + 80);
    expect(gh).toBeGreaterThanOrEqual(80);
    expect(gy + gh).toBeLessThanOrEqual(bottom - 110);
  }
});

it('centra l’indicador complet al dit si hi ha prou espai', () => {
  expect(gaugeBounds(350, { top: 0, bottom: 800, height: 800 })).toEqual({ gh: 120, gy: 290 });
});
