import { describe, expect, it } from 'vitest';
import { NIVELLS, Resolucio } from '../src/game/resolucio';

/** Simula una GPU amb un cost fix i un altre proporcional als píxels, amb sincronia vertical a 60 Hz. */
function simula(fix: number, perPixel: number, fotogrames: number, r = new Resolucio()) {
  let canvis = 0;
  for (let i = 0; i < fotogrames; i++) {
    const cost = Math.max(16.7, fix + perPixel * NIVELLS[r.nivell] ** 2);
    if (r.mesura(cost)) canvis++;
  }
  return { r, canvis };
}

describe('resolució adaptativa', () => {
  it('no toca res si el mòbil va sobrat', () => {
    expect(simula(3, 6, 5000)).toMatchObject({ canvis: 0, r: { nivell: 0 } });
  });

  it('baixa fins que torna a anar fluid i s\'hi queda', () => {
    const { r } = simula(5, 20, 2000);
    expect(r.nivell).toBeGreaterThan(0);
    expect(5 + 20 * NIVELLS[r.nivell] ** 2).toBeLessThan(20);
  });

  it('no oscil·la: cada cop triga més a tornar-ho a provar', () => {
    const { r } = simula(5, 20, 3000);
    expect(simula(5, 20, 20000, r).canvis).toBeLessThan(20);
  });

  it('si el límit no és la GPU (30 fps fixos), conserva la nitidesa', () => {
    const r = new Resolucio();
    let baix = 0;
    for (let i = 0; i < 6000; i++) { r.mesura(33.3); if (r.nivell) baix++; }
    expect(baix / 6000).toBeLessThan(0.1);
  });

  it('ignora les pestanyes amagades', () => {
    const r = new Resolucio();
    for (let i = 0; i < 500; i++) r.mesura(1000);
    expect(r.nivell).toBe(0);
  });
});
