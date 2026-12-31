import { beforeAll, describe, expect, it } from 'vitest';
import { Field, initPhysics, launchFromInput, simulateThrows } from '../src/game/physics';
import { gestureToInput } from '../src/game/input';
import { BITLLOTS, scoreTirada, tiradaOver } from '../src/game/rules';
import { THROW_DISTANCE } from '../src/game/constants';

beforeAll(async () => { await initPhysics(); });

const D = THROW_DISTANCE.infantil;

describe('física', () => {
  it('les bitlles plantades es queden dretes soles', () => {
    const f = new Field(D);
    f.plant();
    for (let i = 0; i < 120 * 3; i++) f.step();
    expect(f.down().filter(Boolean).length).toBe(0);
    expect(Math.max(...f.tilts())).toBeLessThan(2);
    f.free();
  });

  it('la punteria i la força porten el bitllot on diu la previsió', () => {
    const l = launchFromInput({ aim: 0, power: 0.75, spin: 0 }, D, BITLLOTS.cinta);
    expect(Math.abs(l.landing.x)).toBeLessThan(0.01);
    expect(l.landing.z).toBeGreaterThan(-0.5);
    expect(l.landing.z).toBeLessThan(1.5);
  });

  it('un llançament centrat i ben dosificat tomba bitlles', () => {
    const [down] = simulateThrows(D, [{ input: { aim: 0, power: 0.75, spin: 0 }, spec: BITLLOTS.alzina }]);
    expect(down.filter(Boolean).length).toBeGreaterThanOrEqual(2);
  });

  it('un llançament molt curt no arriba', () => {
    const [down] = simulateThrows(D, [{ input: { aim: 0, power: 0, spin: 0 }, spec: BITLLOTS.cinta }]);
    expect(down.filter(Boolean).length).toBe(0);
  });

  it('exigeix repòs continu i reinicia el comptador amb cada bitllot', () => {
    const f = new Field(D);
    try {
      f.plant();
      for (const spec of [BITLLOTS.alzina, BITLLOTS.boix]) {
        const club = f.throwClub({ aim: 0, power: 0, spin: 0 }, spec);
        f.time += 1;
        club.sleep();
        for (let i = 0; i < 47; i++) f.step();
        expect(f.settled()).toBe(false);
        f.step();
        expect(f.settled()).toBe(true);
      }
    } finally { f.free(); }
  });

  it('espera la cinquena bitlla encara que tentinegi passats sis segons', () => {
    const f = new Field(D);
    try {
      f.plant([true, false, false, false, false, true]);
      const curt = { aim: 0, power: 0, spin: 0 };
      f.throwClub(curt, BITLLOTS.alzina).sleep();
      f.throwClub(curt, BITLLOTS.boix).sleep();
      f.time = 6.01;
      // Una pausa al punt de retorn, amb la base inclinada i el centre de massa fora.
      const pin = f.pins[0]!;
      const angle = Math.PI / 6;
      pin.setTranslation({ x: -0.165, y: 0.045 * Math.sin(angle), z: 0 }, true);
      pin.setRotation({ x: 0, y: 0, z: Math.sin(angle / 2), w: Math.cos(angle / 2) }, true);
      expect(f.down().filter(Boolean)).toHaveLength(4);
      expect(f.settled()).toBe(false);
      while (!f.settled() && f.time < 11) f.step();
      expect(f.settled()).toBe(true);
      expect(tiradaOver(f.down(), f.clubs.length)).toBe(true);
      expect(scoreTirada(f.down(), null, f.clubs.length, 1)).toMatchObject({ label: 'bitlla', saved: 1 });
    } finally { f.free(); }
  });

  it('amorteix el balanceig petit sense fer caure la bitlla al cap de sis segons', () => {
    const f = new Field(D);
    try {
      f.plant();
      f.throwClub({ aim: -.15, power: .75, spin: 0 }, BITLLOTS.alzina);
      for (let i = 0; i < 120 * 8; i++) {
        f.step();
        if (f.time >= 2.5) expect(f.tilts()[5]).toBeLessThan(3);
      }
    } finally { f.free(); }
  });

  it('deixa seguir el torn amb una bitlla estable sobre una altra', () => {
    const f = new Field(D);
    try {
      f.plant();
      f.throwClub({ aim: .11, power: .75, spin: 0 }, BITLLOTS.alzina);
      while (!f.settled()) f.step();
      expect(f.tilts()[2]).toBeGreaterThan(65);
      expect(f.tilts()[2]).toBeLessThan(80);
      expect(f.down().filter(Boolean)).toHaveLength(2);
      expect(f.time).toBeLessThan(4);
    } finally { f.free(); }
  });

  it('és determinista', () => {
    const t = [{ input: { aim: 0.2, power: 0.7, spin: 0.4 }, spec: BITLLOTS.boix }];
    expect(simulateThrows(D, t)).toEqual(simulateThrows(D, t));
  });

  it('les bitlles absents compten com a tombades', () => {
    const [down] = simulateThrows(D, [{ input: { aim: 0, power: 0, spin: 0 }, spec: BITLLOTS.cinta }], {
      present: [false, true, false, true, true, true],
    });
    expect(down).toEqual([true, false, true, false, false, false]);
  });
});

import { bitllesEnCami, prediuTrajectoria, zonaDeCaiguda } from '../src/game/physics';
import { PIN_LAYOUT } from '../src/game/constants';

describe('previsió de la trajectòria', () => {
  it('sense efecte, cau on diu launchFromInput', () => {
    const input = { aim: 0.2, power: 0.7, spin: 0 };
    const p = prediuTrajectoria(input, D, BITLLOTS.cinta);
    const l = launchFromInput(input, D, BITLLOTS.cinta);
    expect(Math.abs(p.caiguda.x - l.landing.x)).toBeLessThan(0.08);
    expect(Math.abs(p.caiguda.z - l.landing.z)).toBeLessThan(0.15);
  });
  it('l\'efecte corba cap al costat contrari del signe', () => {
    const recte = prediuTrajectoria({ aim: 0, power: 0.7, spin: 0 }, D, BITLLOTS.torcat);
    const corba = prediuTrajectoria({ aim: 0, power: 0.7, spin: 1 }, D, BITLLOTS.torcat);
    expect(corba.caiguda.x).toBeLessThan(recte.caiguda.x - 0.2);
  });
  it('zones de caiguda', () => {
    const zona = (power: number) => zonaDeCaiguda(launchFromInput({ aim: 0, power, spin: 0 }, D, BITLLOTS.cinta));
    expect(zona(0.4)).toBe('curt');
    expect(zona(0.85)).toBe('be');
    expect(zona(0.95)).toBe('llarg');
  });
  it('un llançament centrat passa per les bitlles del mig', () => {
    const cami = bitllesEnCami(prediuTrajectoria({ aim: 0, power: 0.7, spin: 0 }, D, BITLLOTS.cinta), PIN_LAYOUT);
    expect(cami[1]).toBe(true);
    expect(cami[4]).toBe(true);
  });
});

it('amb el mateix sentit del vent, canviar la força canvia quin gest fa bitlla', () => {
  function knocked(dx: number, breeze: number) {
    const input = gestureToInput([{ x: 195, y: 688 }, { x: 195 + dx, y: 352 }], 800);
    const [down] = simulateThrows(D, [{ input, spec: BITLLOTS.alzina }], { wind: breeze });
    return down.filter(Boolean).length;
  }
  expect(knocked(12, 0)).toBe(5);
  expect(knocked(14, -0.2)).toBe(5);
  expect(knocked(16, -0.2)).not.toBe(5);
  expect(knocked(14, -0.08)).not.toBe(5);
  expect(knocked(16, -0.08)).toBe(5);
});
