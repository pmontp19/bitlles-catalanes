import type { BitllotKind, Partida } from '../src/game/rules';
import type { Bitlla } from './jugador';

export type Tactica = { tipus: 'punts' | 'neteja' | 'estalvi' | 'or'; conserva?: boolean };

// Només informació disponible abans de deixar anar el bitllot.
export function decideix(tactica: Tactica, p: Partida, pins: Bitlla[], pubilla: number, disponibles: BitllotKind[]) {
  const dretes = pins.filter(b => b.dreta);
  const bitlles = p.results.filter(r => r.knocked === 5).length;
  const evitaLlenya = tactica.tipus === 'neteja' && !p.results.some(r => r.knocked === 6)
    && p.results.length - bitlles <= 1;
  const conserva = evitaLlenya && tactica.conserva;
  const neta = evitaLlenya && !conserva && bitlles < 2;
  const or = tactica.tipus === 'or' && pins[pubilla].dreta && !p.results.some(r => r.bitllaOr);
  const estalvi = tactica.tipus === 'estalvi' && disponibles.length > 1
    && p.results.reduce((n, r) => n + r.saved, 0) < 2;
  const control = or || neta || dretes.length <= 3;
  const ordre: BitllotKind[] = control ? ['cinta', 'boix', 'alzina', 'torcat'] : ['alzina', 'cinta', 'boix', 'torcat'];
  const kind = ordre.find(k => disponibles.includes(k))!;
  // Control experimental: manté els tirs curts de la regla anterior.
  if (conserva && bitlles >= 2) return { kind, x: 0, power: 0.1 };

  const corona = pins[pubilla];
  const salva = corona.dreta && (or || (!estalvi && dretes.length === 2));
  const blancs = dretes.filter(b => !salva || b !== corona);
  // Busca el grup més dens. En una rematada, apunta per fora de la parella.
  const centre = blancs.reduce((s, b) => s + b.x, 0) / blancs.length;
  const pes = (x: number) => blancs.reduce((s, b) => s + Math.exp(-(((b.x - x) / 0.19) ** 2)), 0);
  const candidats = [centre, ...blancs.map(b => b.x)];
  const millor = candidats.reduce((a, b) => pes(b) > pes(a) ? b : a);
  let x = millor;
  if (dretes.length === 2) {
    const altre = dretes.find(b => b !== blancs[0])!;
    x = blancs[0].x + Math.sign(blancs[0].x - altre.x) * (neta ? 0.08 : 0.035);
  } else if (or) {
    x = centre + Math.sign(centre - corona.x) * 0.065;
  } else if (estalvi) {
    x = centre + (centre > 0 ? -1 : 1) * 0.055;
  }
  return { kind, x, power: neta ? 0.73 : estalvi ? 0.82 : dretes.length <= 3 ? 0.76 : 0.8 };
}
