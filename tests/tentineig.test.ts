import { describe, expect, it } from 'vitest';
import { Tentineig } from '../src/game/tentineig';

describe('suspens durant el tentineig', () => {
  it('ignora una caiguda ràpida, una bitlla recolzada i petites vibracions', () => {
    const t = new Tentineig();
    for (let i = 0; i < 180; i++) {
      const pas = t.actualitza([Math.min(90, i * 5), 28, 0.3 * (i % 2)], i / 60);
      expect(pas.index).toBe(-1);
      expect(pas.batec).toBe(false);
    }
    expect(t.activat).toBe(false);
  });

  it('segueix una sola bitlla, accelera els batecs i acaba encara que continuï oscil·lant', () => {
    const t = new Tentineig();
    const batecs: number[] = [];
    for (let i = 0; i < 360; i++) {
      const temps = i / 60;
      const pas = t.actualitza([0, 9 + 5 * Math.sin(temps * 10), 8 + 4 * Math.cos(temps * 9)], temps);
      if (pas.batec) {
        expect(pas.index).toBe(1);
        batecs.push(temps);
      }
    }
    expect(batecs[0]).toBeCloseTo(0.9);
    expect(batecs.length).toBeGreaterThan(3);
    expect(batecs.at(-1)! - batecs.at(-2)!).toBeLessThan(batecs[1] - batecs[0]);
    expect(batecs.at(-1)!).toBeLessThan(3.9);
  });

  it('atura el primer pla quan cau', () => {
    const t = new Tentineig();
    for (let i = 0; i <= 25; i++) t.actualitza([6 + i], i / 25);
    expect(t.activat).toBe(true);
    expect(t.actualitza([70], 1.04).index).toBe(-1);
    expect(t.actualitza([89], 1.9).batec).toBe(false);
  });
});
