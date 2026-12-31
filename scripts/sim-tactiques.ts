import { APOSTA, balancPartida, nova, novaTemporada, previsio, progresEncarrec, TEMPORADA, veins } from '../src/game/campanya';
import { initPhysics } from '../src/game/physics';
import { ALL_BITLLOTS, partidaScore } from '../src/game/rules';
import { ESTRATEGIES } from './estrategies';
import { jornadaFisica } from './jornada-fisica';

const conserva = process.env.CONSERVA === '1';
const n = Number(process.env.N ?? 1);
const inici = Number(process.env.INICI ?? 0);
const nivell = Number(process.env.NIVELL ?? 1);
if (!Number.isSafeInteger(n) || n < 1 || !Number.isSafeInteger(inici) || inici < 0 || ![0, 1, 2].includes(nivell)) {
  throw new Error('Cal N positiu, INICI no negatiu i NIVELL 0, 1 o 2');
}
await initPhysics();
type Resultat = { fet: boolean; net: number; punts: number; tirs: number; caixa: number };
const dades: Array<{
  run: number; dia: number; nivell: number; vei: string;
  punts: Resultat; habitual: Resultat; adaptada: Resultat; curta?: Resultat;
}> = [];
for (let run = inici; run < inici + n; run++) {
  let c = nova();
  for (let dia = 0; dia < 3 * TEMPORADA; dia++) {
    c = ESTRATEGIES['amb criteri'].compres(c);
    const oferta = previsio(c);
    const { especial, pla, distancia, i } = oferta;
    const ma = [...ALL_BITLLOTS].sort((a, b) => c.estat[b] - c.estat[a]).slice(0, 3);
    const juga = (tipus: 'punts' | typeof especial.tipus, curt = false) =>
      jornadaFisica(distancia, ma, pla, run, dia, false, nivell, { tipus, conserva: curt });
    const base = juga('punts');
    // La variant curta juga igual que la de punts fins a dues bitlles consecutives d’entrada.
    const curta = especial.tipus === 'neteja' && (conserva || process.env.JSON_OUTPUT)
      ? (base.partida.results.slice(0, 2).every(r => r.knocked === 5) ? juga('neteja', true) : base)
      : undefined;
    const adaptada = conserva && curta ? curta : juga(especial.tipus);
    const compara = (tirades: typeof base, tria: 'punts' | 'especial') => {
      const { partida, usos } = tirades;
      const fet = progresEncarrec(oferta, tria, partida).fet;
      const premi = tria === 'punts' ? oferta.premi : especial.premi;
      return { fet, net: fet ? premi : -APOSTA, punts: partidaScore(partida), tirs: usos.length,
        caixa: balancPartida(c, tria, partida, usos).caixa - c.caixa };
    };
    dades.push({ run, dia, nivell, vei: veins[i], punts: compara(base, 'punts'),
      habitual: compara(base, 'especial'), adaptada: compara(adaptada, 'especial'),
      curta: curta && compara(curta, 'especial') });
    // Mateixa història per a les tres alternatives. Només avança la de punts.
    c = novaTemporada(balancPartida(c, 'punts', base.partida, base.usos));
  }
}
if (process.env.JSON_OUTPUT) console.log(JSON.stringify(dades));
else console.table(veins.flatMap(vei => {
  const files = dades.filter(d => d.vei === vei);
  return (['punts', 'habitual', 'adaptada'] as const).map(t => {
    const mitjana = (k: keyof Resultat) => files.reduce((s, d) => s + Number(d[t][k]), 0) / files.length;
    return { vei, tactica: t, dies: files.length, exit: mitjana('fet'), net: mitjana('net'), caixa: mitjana('caixa'), punts: mitjana('punts') };
  });
}));
