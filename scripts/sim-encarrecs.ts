// Comparació aparellada: mateixos llançaments per a totes les decisions a la plaça.
// El model històric no apunta a la pubilla ni corregeix pel vent.
import { APOSTA, balancPartida, nova, novaTemporada, previsio, progresEncarrec, TEMPORADA, veins, type TriaEncarrec } from '../src/game/campanya';
import { ALL_BITLLOTS, mulberry32, newPartida, pushResult, scoreTirada } from '../src/game/rules';
import { ESTRATEGIES, jugaJornada } from './estrategies';

const fisica = process.env.FISICA === '1';
const n = Number(process.env.N ?? (fisica ? 1 : 1000));
const inici = Number(process.env.INICI ?? 0);
const nivell = Number(process.env.NIVELL ?? 1);
if (fisica && (!Number.isSafeInteger(inici) || inici < 0)) throw new Error('INICI ha de ser un enter no negatiu');
if (fisica && ![0, 1, 2].includes(nivell)) throw new Error('NIVELL ha de ser 0, 1 o 2');
const motor = fisica ? await import('./jornada-fisica') : null;
if (motor) await (await import('../src/game/physics')).initPhysics();
let tirs = 0, bitlles = 0, ors = 0;
const temporades = 3;
// Només al model històric: convertir un 40% de les bitlles normals en or dona 1/6 + 5/6 × 0,4 = 1/2.
const precisio = mulberry32(74);
const apunta = process.env.APUNTA === '1';
if (!Number.isSafeInteger(n) || n < 1) throw new Error('N ha de ser un enter positiu');
const compra = ESTRATEGIES['amb criteri'].compres;
const opcions = ['punts', ...veins, 'especial', 'refusat'];
const totals = opcions.map(() => ({ caixa: 0, deute: 0, pista: 0, rodones: 0 }));
const ofertes = veins.map(() => ({ dies: 0, punts: 0, especial: 0, netPunts: 0, netEspecial: 0 }));
const r = mulberry32(5);
for (let run = 0; run < n; run++) {
  const campanyes = opcions.map(() => ({ c: nova(), deute: false }));
  for (let dia = 0; dia < temporades * TEMPORADA; dia++) {
    // Les compres són les mateixes regles per a tothom. Es compra el camp, però es juga a 9,5 m.
    const base = campanyes[0].c;
    const oferta = previsio(base);
    const { i, pla, premi, especial } = oferta;
    const ma = [...ALL_BITLLOTS].sort((a, b) => base.estat[b] - base.estat[a]).slice(0, 3);
    const { partida: original, usos } = motor
      ? motor.jornadaFisica(oferta.distancia, ma, pla, inici + run, dia, apunta, nivell)
      : jugaJornada(9.5, ma, pla.pubilles, r);
    const partida = !motor && apunta ? original.results.reduce((p, tirada) => {
      const salva = tirada.knocked === 5 && !tirada.bitllaOr && precisio() < 0.4;
      const pins = Array.from({ length: 6 }, (_, j) => salva ? j !== tirada.pubilla : !tirada.standing.includes(j));
      return pushResult(p, scoreTirada(pins, tirada.pubilla, tirada.bitllotsUsed, p.nextMultiplier));
    }, newPartida()) : original;
    tirs += usos.length;
    bitlles += partida.results.filter(t => t.knocked === 5).length;
    ors += partida.results.filter(t => t.bitllaOr).length;
    // Compareu totes dues ofertes amb la mateixa confiança i el mateix temor abans de decidir.
    const o = ofertes[i];
    o.dies++;
    const normal = progresEncarrec(oferta, 'punts', partida).fet;
    const fet = progresEncarrec(oferta, 'especial', partida).fet;
    o.punts += Number(normal);
    o.especial += Number(fet);
    o.netPunts += normal ? premi : -APOSTA;
    o.netEspecial += fet ? especial.premi : -APOSTA;
    campanyes.forEach((s, k) => {
      const opcio = opcions[k];
      const tria: TriaEncarrec = opcio === 'refusat' ? 'refusat'
        : opcio === 'especial' || opcio === veins[i] ? 'especial' : 'punts';
      s.c = novaTemporada(balancPartida(compra(s.c), tria, partida, usos));
      s.deute ||= s.c.caixa < 0;
    });
  }
  campanyes.forEach(({ c, deute }, k) => {
    const t = totals[k];
    t.caixa += c.caixa;
    t.deute += Number(deute);
    t.pista += Number(c.pista);
    t.rodones += Number(c.pista && c.caixa >= 0);
  });
}
const resum = { n, temporades, apunta, fisica, nivell, inici, tirs, bitlles, ors };
if (process.env.JSON_OUTPUT) console.log(JSON.stringify({ ...resum, ofertes, totals, opcions }));
else {
  console.log(resum);
  console.table(ofertes.map((o, i) => ({ vei: veins[i], dies: o.dies, punts: o.punts, especial: o.especial,
    netPunts: o.netPunts / o.dies, netEspecial: o.netEspecial / o.dies })));
  console.table(totals.map((t, i) => ({ opcio: opcions[i], caixa: t.caixa / n,
    deute: t.deute / n, pista: t.pista / n, rodones: t.rodones / n })));
}
