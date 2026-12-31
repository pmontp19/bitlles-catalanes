// Model de la campanya per comparar estratègies, sense física: les tirades es sortegen amb les
// freqüències que donava l'antic `npm run sim`, d'un jugador que no apuntava (N=200, els quatre
// bitllots junts). No s'han recalibrat amb el jugador que apunta de `scripts/jugador.ts`.
import { balanc, compra, nova, novaTemporada, potPistaGran, previsio, PREU_PISTA, TEMOR_ALT, TEMPORADA, type Campanya, type Tancament } from '../src/game/campanya';
import { ALL_BITLLOTS, mulberry32, newPartida, partidaScore, pushResult, scoreTirada, type BitllotKind } from '../src/game/rules';

/** % de 0..6 bitlles tombades i % de bitlles fetes abans del 3r bitllot. */
const TIRADES = {
  9.5: { hist: [4, 3.5, 13, 11.5, 23.75, 32.75, 13.25], aviat: 24.75 },
  11.5: { hist: [10, 7, 17.75, 13.25, 21.75, 24.75, 7], aviat: 20 },
} as const;

export function jugaJornada(distancia: 9.5 | 11.5, ma: BitllotKind[], pubilles: number[], r: () => number) {
  const { hist, aviat } = TIRADES[distancia];
  let p = newPartida();
  const usos: BitllotKind[] = [];
  for (let t = 0; t < 3; t++) {
    let x = r() * hist.reduce((a, b) => a + b, 0), k = 0;
    while (k < 6 && (x -= hist[k]) >= 0) k++;
    const used = k === 5 && r() < aviat / hist[5] ? (r() < 1 / 3 ? 1 : 2) : 3;
    const down = [0, 1, 2, 3, 4, 5].map(i => i < k);
    // La bitlla que queda dreta pot ser qualsevol, no sempre l'última.
    if (k === 5) down.splice(Math.floor(r() * 6), 0, down.pop()!);
    p = pushResult(p, scoreTirada(down, pubilles[t], used, p.nextMultiplier));
    usos.push(...ma.slice(0, used));
  }
  return { partida: p, punts: partidaScore(p), usos };
}

export type Estrategia = {
  accepta: (c: Campanya) => boolean;
  federat: (c: Campanya) => boolean;
  compres: (c: Campanya) => Campanya;
};

const compraPista = (c: Campanya) => compra(c, 'pista');

export const ESTRATEGIES: Record<string, Estrategia> = {
  'refusa sempre': { accepta: () => false, federat: () => false, compres: compraPista },
  'accepta sempre': { accepta: () => true, federat: () => false, compres: compraPista },
  'accepta sempre, camp federat quan pot': { accepta: () => true, federat: () => true, compres: compraPista },
  'amb criteri': {
    // Refusa quan l'objectiu puja per temor, estoca llenya si s'encarirà, repara i estalvia per al camp.
    accepta: c => c.veins[previsio(c).i].temor < TEMOR_ALT,
    federat: c => c.veins[previsio(c).i].temor < TEMOR_ALT,
    compres: c => {
      let s = compraPista(c);
      if (!s.pista && s.caixa < PREU_PISTA) return s;
      if (previsio({ ...s, jornada: s.jornada + 1 }).llenya > previsio(s).llenya) s = compra(s, 'llenya');
      return s;
    },
  },
};

export function simula(e: Estrategia, partides: number, temporades = 1) {
  const r = mulberry32(5);
  let caixa = 0, deute = 0, pista = 0, rodones = 0;
  for (let n = 0; n < partides; n++) {
    let c = nova();
    let t: Tancament | null = null;
    let haDegut = false;
    for (let j = 0; j < TEMPORADA * temporades; j++) {
      c = e.compres(c);
      const si = e.accepta(c);
      const gran = e.federat(c) && potPistaGran(c);
      const { distancia, pla } = previsio(c, gran);
      // Treu els tres bitllots menys gastats.
      const ma = [...ALL_BITLLOTS].sort((a, b) => c.estat[b] - c.estat[a]).slice(0, 3);
      const { punts, usos } = jugaJornada(distancia as 9.5 | 11.5, ma, pla.pubilles, r);
      c = balanc(c, si, punts, usos, gran);
      haDegut ||= c.caixa < 0;
      t = c.tancament ?? t;
      c = novaTemporada(c);
    }
    caixa += c.caixa;
    if (haDegut) deute++;
    if (c.pista) pista++;
    if (t!.pista && t!.caixa >= 0) rodones++;
  }
  return { caixa: caixa / partides, deute: deute / partides, pista: pista / partides, rodones: rodones / partides };
}
