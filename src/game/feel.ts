import { multiplierFromSaved, type TiradaResult } from './rules';

export function feelMode(value: string | null) {
  return value === 'ofici' || value === 'placa' ? value : 'base';
}

/** Només dades confirmades. La guia no simula ni rebots ni vent. */
export function nextTarget(down: boolean[], pubilla: number | null) {
  const count = down.filter(Boolean).length;
  const left = 5 - count;
  const goal = left === 1 ? 'Tomba’n una' : 'Tomba’n ' + left;
  return pubilla !== null && !down[pubilla]
    ? goal + ' · Salva la pubilla'
    : goal + ' · Deixa’n una dreta';
}

export function breakdown(r: TiradaResult, hasNext: boolean) {
  return [
    r.bitllaOr ? 'Pubilla dreta ×2' : r.knocked === 6 ? 'Cap dreta' : '',
    r.multiplier > 1 ? 'Bonus ×' + r.multiplier : '',
    r.saved && hasNext ? 'Següent ×' + multiplierFromSaved(r.saved) : '',
  ].filter(Boolean).join(' · ');
}

/** Mateix detector de moviment, mostrejat a cada pas de Rapier.
 * Un sol atac per bitlla i llançament. No equival a un sensor de col·lisions. */
export class WoodAttacks {
  private speed = new Float32Array(6);
  private heard = new Set<number>();
  private lastPulse = -Infinity;

  sample(i: number, v: number) {
    const onset = this.speed[i] < .25 && v > .6 && !this.heard.has(i);
    this.speed[i] = v;
    if (!onset) return 0;
    this.heard.add(i);
    return Math.min(1, v / 3);
  }

  pulse(time: number, strength: number) {
    if (!strength || time - this.lastPulse < .085) return 0;
    this.lastPulse = time;
    return Math.round(5 + strength * 10);
  }
}
