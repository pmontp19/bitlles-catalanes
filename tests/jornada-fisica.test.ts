import { expect, test } from 'vitest';
import { jornadaFisica } from '../scripts/jornada-fisica';
import { nova, previsio } from '../src/game/campanya';
import { initPhysics } from '../src/game/physics';
import { multiplierFromSaved, tiradaOver } from '../src/game/rules';

test('la jornada física és reproduïble i respecta les pubilles, els usos i els estalvis', async () => {
  await initPhysics();
  const { distancia, pla } = previsio({ ...nova(), jornada: 7 });
  const juga = () => jornadaFisica(distancia, ['alzina', 'boix', 'cinta'], pla, 0, 6, true, 1);
  const resultat = juga();
  expect(juga()).toEqual(resultat);
  const { results } = resultat.partida;
  expect(results).toHaveLength(3);
  expect(resultat.usos).toEqual(results.flatMap(r => ['alzina', 'boix', 'cinta'].slice(0, r.bitllotsUsed)));
  results.forEach((r, i) => {
    expect(r.pubilla).toBe(pla.pubilles[i]);
    expect(r.multiplier).toBe(multiplierFromSaved(results[i - 1]?.saved ?? 0));
    const down = Array.from({ length: 6 }, (_, j) => !r.standing.includes(j));
    expect(tiradaOver(down, r.bitllotsUsed)).toBe(true);
    expect(r.bitllaOr).toBe(r.standing.length === 1 && r.standing[0] === r.pubilla);
  });
}, 15000);
