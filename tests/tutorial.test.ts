import { describe, expect, it } from 'vitest';
import { Field, initPhysics, type ThrowInput } from '../src/game/physics';
import { BITLLOTS } from '../src/game/rules';
import { LESSONS, type Lesson, type LessonState } from '../src/game/tutorial';

const straight = { aim: 0, power: 0.7, spin: 0 };
const curve = { ...straight, spin: 0.7 };
const lesson = (id: string) => LESSONS.find((l) => l.id === id)!;

function attempt(l: Lesson, inputs: ThrowInput[], hits: number[] = []): LessonState {
  const startDown = l.present.map((p) => !p);
  return {
    startDown, down: startDown.map((d, i) => d || hits.includes(i)), inputs,
    kinds: l.bitllots.slice(0, inputs.length), pubilla: l.pubilla,
  };
}

function hint(l: Lesson, input: ThrowInput, hits?: number[]) {
  return typeof l.fail === 'string' ? l.fail : l.fail(attempt(l, [input], hits));
}

describe('lliçons', () => {
  it('exigeix efecte al tir que tomba la bitlla', () => {
    const l = lesson('efecte');
    expect(l.check(attempt(l, [curve]))).toBe(false);
    expect(l.check(attempt(l, [curve, straight], [3]))).toBe(false);
    expect(l.check(attempt(l, [straight, curve], [3]))).toBe(true);
    expect(hint(l, straight, [3])).toContain('gairebé recte');
    expect(hint(l, curve)).not.toContain('tombada');
  });

  it('distingeix força i desviació lateral segons la zona de la guia', () => {
    const l = lesson('llanca');
    expect(hint(l, { ...straight, power: 0 })).toContain('gest més llarg');
    expect(hint(l, { ...straight, aim: -0.8 })).toContain('Inclina menys');
    // A 6,5 m fins i tot la força màxima és verda.
    expect(hint({ ...l, distance: 11.5 }, { ...straight, power: 1 })).toContain('gest més curt');
  });

  it('no demana apuntar més a la dreta si el gest ja hi va massa', () => {
    const l = lesson('apunta');
    expect(hint(l, straight)).toContain('més el gest cap a la dreta');
    expect(hint(l, { ...straight, aim: 0.9 }, [2])).toMatch(/queda una.*menys/);
  });
});

it('la guia segueix les bitlles desplaçades i exclou les absents', async () => {
  await initPhysics();
  const field = new Field(6.5);
  try {
    field.plant([true, false, false, false, false, false]);
    expect(field.guia(straight, BITLLOTS.cinta).toca.some(Boolean)).toBe(false);
    field.pins[0]!.setTranslation({ x: 0, y: 0, z: 0 }, false);
    expect(field.guia(straight, BITLLOTS.cinta).toca).toEqual([true, false, false, false, false, false]);
  } finally {
    field.free();
  }
});
