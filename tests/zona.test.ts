import { beforeAll, describe, expect, it } from 'vitest';
import { PIN_LAYOUT, THROW_DISTANCE } from '../src/game/constants';
import { bitllesEnCami, initPhysics, launchFromInput, prediuTrajectoria, simulateThrows, zonaDeCaiguda } from '../src/game/physics';
import { ALL_BITLLOTS, BITLLOTS } from '../src/game/rules';
import { LESSONS } from '../src/game/tutorial';

beforeAll(() => initPhysics());

const DISTANCIES = [...new Set([...Object.values(THROW_DISTANCE), ...LESSONS.map((l) => l.distance)])];
const FORCES = Array.from({ length: 13 }, (_, i) => 0.4 + i * 0.05);

describe('zona de la guia', () => {
  it.each(DISTANCIES)('a %s m la zona verda són les forces centrades que tomben bitlles', (distance) => {
    const tirs = ALL_BITLLOTS.flatMap((kind) => FORCES.map((power) => {
      const input = { aim: 0, power, spin: 0 };
      const spec = BITLLOTS[kind];
      const zona = zonaDeCaiguda(launchFromInput(input, distance, spec));
      const tombades = simulateThrows(distance, [{ input, spec }])[0].filter(Boolean).length;
      const anelles = bitllesEnCami(prediuTrajectoria(input, distance, spec), PIN_LAYOUT).some(Boolean);
      return { zona, tombades, anelles };
    }));
    const verds = tirs.filter((t) => t.zona === 'be');
    const curts = tirs.filter((t) => t.zona === 'curt');
    const fora = tirs.filter((t) => t.zona !== 'be');
    const mitjana = (l: typeof tirs) => l.reduce((s, t) => s + t.tombades, 0) / l.length;
    const encerts = (l: typeof tirs) => l.filter((t) => t.tombades > 0).length / l.length;

    expect(encerts(verds)).toBeGreaterThan(0.9);
    expect(mitjana(verds)).toBeGreaterThan(2 * mitjana(fora));
    // Curt: algun rebot encara n'hi toca, però en tomben menys de la meitat que els verds.
    expect(mitjana(curts)).toBeLessThan(mitjana(verds) / 2);
    // Els millors tirs (bitlla) surten en verd.
    const bitlles = tirs.filter((t) => t.tombades === 5);
    expect(bitlles.length).toBeGreaterThan(0);
    expect(bitlles.filter((t) => t.zona === 'be').length / bitlles.length).toBeGreaterThan(0.9);
    // Les anelles segueixen la zona.
    expect(verds.every((t) => t.anelles)).toBe(true);
    expect(curts.some((t) => t.anelles)).toBe(false);
  });
});
