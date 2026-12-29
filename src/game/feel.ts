import { STEP, type Field } from './physics';
import { multiplierFromSaved, type Partida, type TiradaResult } from './rules';
import type { DiariaGuardada } from './intent';

export function feelMode(value: string | null) {
  return value === 'ofici' || value === 'placa' ? value : 'base';
}

export function formatMult(m: number) {
  return '×' + String(m).replace('.', ',');
}

export function estatEnviamentDiaria(g: DiariaGuardada | null): { text: string; potEnviar: boolean; classe: 'posicio' | 'small' } {
  if (!g) return { text: '', potEnviar: false, classe: 'small' };
  if (g.enviada || g.estat === 'enviada') {
    return g.rank
      ? { text: '', potEnviar: false, classe: 'posicio' }
      : { text: 'Enviat al rànquing', potEnviar: false, classe: 'small' };
  }
  if (g.estat === 'enviant') return { text: 'Enviant al rànquing…', potEnviar: false, classe: 'small' };
  if (g.estat === 'caducada') return { text: 'Plantada tancada · Ja no s’admeten enviaments d’aquest dia', potEnviar: false, classe: 'small' };
  if (g.estat === 'ajornada') return { text: 'Encara no enviat al rànquing', potEnviar: true, classe: 'small' };
  return { text: 'No s’ha pogut enviar · Pendent de reintentar', potEnviar: true, classe: 'small' };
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

/** En cas d'empat, destaca la primera tirada amb la màxima puntuació. */
export function destacatPartida(p: Partida) {
  let millor = -1;
  p.results.forEach((r, i) => {
    if (r.total > (p.results[millor]?.total ?? 0)) millor = i;
  });
  if (millor < 0) return null;
  const r = p.results[millor];
  const nom = r.bitllaOr ? 'Bitlla d’or!' : r.knocked === 5 ? 'Bitlla!' : 'Millor tirada';
  return `${nom} · Tirada ${millor + 1} · ${r.total} ${r.total === 1 ? 'punt' : 'punts'}`;
}

export function breakdown(r: TiradaResult, hasNext: boolean) {
  return [
    r.bitllaOr ? 'Pubilla dreta\u00A0×2' : r.knocked === 6 ? 'Cap dreta' : '',
    r.multiplier > 1 ? 'Bonus\u00A0' + formatMult(r.multiplier) : '',
    r.saved && hasNext ? 'Següent\u00A0' + formatMult(multiplierFromSaved(r.saved)) : '',
  ].filter(Boolean).join(' · ');
}

export function celebracio(r: TiradaResult, placa: boolean, tensio: boolean) {
  if (r.knocked !== 5) return null;
  if (placa) return r.bitllaOr ? 'aplaudiments' : null;
  return tensio ? 'aplaudiments' : 'cheer';
}

const QUIET_STEPS = Math.ceil(.1 / STEP);

/** Mostreig de moviment a cada pas de Rapier, sense modificar els cossos. */
export class WoodAttacks {
  private quiet = new Uint8Array(6).fill(QUIET_STEPS);
  private lastPulse = -Infinity;
  private previous;

  constructor(pins: Field['pins'] = []) {
    this.previous = pins.map(pin => pin?.translation());
  }

  sample(i: number, speed: number) {
    // Un cop rearmada, la bitlla pot accelerar gradualment fins al llindar.
    if (this.quiet[i] < QUIET_STEPS) {
      this.quiet[i] = speed < .25 ? this.quiet[i] + 1 : 0;
      return 0;
    }
    if (speed <= .6) return 0;
    this.quiet[i] = 0;
    return Math.min(1, speed / 3);
  }

  step(field: Field, knock: (strength: number, pitch: number, x: number) => void) {
    let strongest = 0;
    field.pins.forEach((pin, i) => {
      const prev = this.previous[i];
      if (!pin || !prev) return;
      const p = pin.translation();
      this.previous[i] = p;
      const speed = Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z) / STEP;
      const strength = this.sample(i, speed);
      if (strength) knock(strength, 1 + i * .04, p.x);
      strongest = Math.max(strongest, strength);
    });
    return this.pulse(field.time, strongest);
  }

  pulse(time: number, strength: number) {
    if (!strength || time - this.lastPulse < .085) return 0;
    this.lastPulse = time;
    return Math.round(5 + strength * 10);
  }
}
