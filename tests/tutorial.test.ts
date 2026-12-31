import { describe, expect, it } from 'vitest';
import { gestureToInput } from '../src/game/input';
import { Field, initPhysics, type ThrowInput } from '../src/game/physics';
import { BITLLOTS } from '../src/game/rules';
import { ghostPos, LESSONS, readSkippedLessons, type Lesson, type LessonState } from '../src/game/tutorial';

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
  it.each(['llanca', 'apunta', 'efecte'])('el gest de la mà fantasma supera %s al primer tir', async id => {
    await initPhysics();
    const l = lesson(id);
    const path = Array.from({ length: 91 }, (_, i) => ghostPos(l.ghost!, i / 60, 390, 800));
    const input = gestureToInput(path, 800);
    expect(input.valid).toBe(true);
    const field = new Field(l.distance);
    try {
      field.plant(l.present);
      const state = attempt(l, [input]);
      field.throwClub(input, BITLLOTS[state.kinds[0]]);
      while (!field.settled()) field.step();
      state.down = field.down();
      expect(l.check(state)).toBe(true);
    } finally {
      field.free();
    }
  });

  it('cal canviar de bitllot i encertar amb el que has triat', () => {
    const l = lesson('bitllot');
    const hit = attempt(l, [straight], [1, 4]);
    expect(l.check(hit)).toBe(false);
    for (const kind of ['boix', 'cinta'] as const) {
      expect(l.check({ ...attempt(l, [straight]), kinds: [kind] })).toBe(false);
      expect(l.check({ ...hit, kinds: [kind] })).toBe(true);
    }
  });

  it.each([
    ['deixan-una', 0, true],
    ['deixan-una', 30, false],
    ['pubilla', 0, false],
    ['pubilla', 30, true],
  ] as const)('%s amb desplaçament de %i px', async (id, dx, success) => {
    await initPhysics();
    const l = lesson(id);
    const input = gestureToInput([{ x: 195, y: 688 }, { x: 195 + dx, y: 352 }], 800);
    const field = new Field(l.distance);
    try {
      field.plant(l.present);
      const state = attempt(l, [input]);
      field.throwClub(input, BITLLOTS[state.kinds[0]]);
      while (!field.settled()) field.step();
      state.down = field.down();
      expect(l.check(state)).toBe(success);
    } finally {
      field.free();
    }
  });

  it('recupera les lliçons saltades i ignora índexs inexistents o només explicatius', () => {
    expect(readSkippedLessons(null).size).toBe(0);
    expect(readSkippedLessons('').size).toBe(0);
    expect(readSkippedLessons('0,2,2,5,6,99,-1,x')).toEqual(new Set([0, 2, 5]));
  });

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
