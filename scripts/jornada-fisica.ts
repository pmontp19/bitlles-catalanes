import { decideix, type Tactica } from './tactica';
import { TIRADES_PER_RONDA } from '../src/game/constants';
import { Field, launchFromInput } from '../src/game/physics';
import { BITLLOTS, newPartida, pushResult, scoreTirada, tiradaOver, type BitllotKind, type DailyPlan } from '../src/game/rules';
import { executa, llavor, mira, NIVELLS } from './jugador';

// Apunta al centre de les bitlles dretes. Amb protecció, exclou la pubilla
// i desplaça la punteria mig espai cap al costat contrari.
export function jornadaFisica(distance: number, ma: BitllotKind[], pla: DailyPlan,
  run: number, dia: number, protegeix: boolean, nivell: number, tactica?: Tactica) {
  let partida = newPartida();
  const usos: BitllotKind[] = [];
  for (let t = 0; t < TIRADES_PER_RONDA; t++) {
    const f = new Field(distance);
    const pubilla = pla.pubilles[t];
    try {
      f.wind = pla.wind[t];
      f.plant();
      const vent = Math.round(f.wind * 10) / 10;
      let used = 0;
      const disponibles = [...ma];
      while (disponibles.length) {
        const pins = mira(f);
        const salva = protegeix && pins[pubilla].dreta;
        const dretes = pins.filter((b, i) => b.dreta && !(salva && i === pubilla));
        const centre = dretes.reduce((sum, b) => sum + b.x, 0) / dretes.length;
        const decisio = tactica && decideix(tactica, partida, pins, pubilla, disponibles);
        const kind = decisio?.kind ?? disponibles[0];
        disponibles.splice(disponibles.indexOf(kind), 1);
        const x = decisio?.x ?? (salva ? centre + (centre - pins[pubilla].x) * 0.4 : centre);
        const spec = BITLLOTS[kind];
        const gest = { aim: 0, power: decisio?.power ?? 0.8, spin: 0 };
        const { velocity } = launchFromInput(gest, distance, spec);
        const vol = distance / -velocity.z;
        gest.aim = Math.atan2(x - 0.5 * vent * vol * vol, distance) / (0.16 * spec.aimScale);
        f.throwClub(executa(gest, NIVELLS[nivell], llavor(5, run, dia, t, used)), spec);
        usos.push(kind);
        used++;
        while (!f.settled()) f.step();
        if (tiradaOver(f.down(), used)) break;
      }
      partida = pushResult(partida, scoreTirada(f.down(), pubilla, used, partida.nextMultiplier));
    } finally { f.free(); }
  }
  return { partida, usos };
}
