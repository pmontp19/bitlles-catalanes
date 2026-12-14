import { expect, test } from 'vitest';
import { THROW_DISTANCE } from '../src/game/constants';
import { Field, initPhysics, STEP } from '../src/game/physics';
import { BITLLOTS } from '../src/game/rules';
import { instantFoto, tiradaMostra } from '../src/game/vistes';

test('la vista principal de Vilanova captura una bitlla real', async () => {
  await initPhysics();
  const camp = new Field(THROW_DISTANCE.infantil);
  try {
    camp.plant();
    camp.throwClub(tiradaMostra, BITLLOTS.alzina);
    for (let i = 0; i < Math.floor(instantFoto / STEP); i++) camp.step();
    expect(camp.down().filter(Boolean)).toHaveLength(5);
  } finally { camp.free(); }
});
