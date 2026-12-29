import { describe, expect, it } from 'vitest';
import { breakdown, feelMode, nextTarget, WoodAttacks } from '../src/game/feel';
import { scoreTirada } from '../src/game/rules';

describe('Proves de sensació', () => {
  it('són voluntàries', () => {
    expect([null, 'foo', 'base', 'ofici', 'placa'].map(feelMode)).toEqual(['base','base','base','ofici','placa']);
  });
  it('distingeix la pubilla salvable de la tombada', () => {
    const down = [false, true, true, false, true, true];
    expect(nextTarget(down, 0)).toBe('Tomba’n una · Salva la pubilla');
    expect(nextTarget(down, 1)).toBe('Tomba’n una · Deixa’n una dreta');
  });
  it('separa el multiplicador actual del futur', () => {
    const gold = scoreTirada([false, true, true, true, true, true], 0, 1, 1.5);
    expect(breakdown(gold, true)).toBe('Pubilla dreta ×2 · Bonus ×1.5 · Següent ×2');
    expect(breakdown(gold, false)).toBe('Pubilla dreta ×2 · Bonus ×1.5');
  });
  it('només anuncia els bitllots estalviats si queda una tirada', () => {
    const bitlla = scoreTirada([false, true, true, true, true, true], 1, 2);
    expect(breakdown(bitlla, true)).toBe('Següent ×1.5');
    expect(breakdown(bitlla, false)).toBe('');
  });
  it('explica la llenya i conserva el bonus aplicat fins a la darrera tirada', () => {
    const llenya = scoreTirada([true, true, true, true, true, true], 0, 1, 2);
    expect(breakdown(llenya, false)).toBe('Cap dreta · Bonus ×2');
  });
  it('omet la segona línia quan no hi ha cap bonificació ni llenya', () => {
    const partial = scoreTirada([true, true, true, true, false, false], 0, 3);
    expect(breakdown(partial, true)).toBe('');
  });
  it('separa els cops de fusta però agrupa les vibracions', () => {
    const a = new WoodAttacks();
    expect(a.sample(0, 0.1)).toBe(0);
    expect(a.sample(0, 1.5)).toBe(.5);
    a.sample(0, 0);
    expect(a.sample(0, 3)).toBe(0);
    expect(a.sample(1, 4)).toBe(1);
    expect(a.pulse(1, 1)).toBe(15);
    expect(a.pulse(1.05, 1)).toBe(0);
    expect(a.pulse(1.1, 0)).toBe(0);
    expect(a.pulse(1.11, .5)).toBe(10);
  });
});
