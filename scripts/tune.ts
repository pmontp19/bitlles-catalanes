// Ajust de dificultat per Monte Carlo: `npm run sim`.
// Juga tirades amb un jugador simulat que apunta (scripts/jugador.ts), a tres nivells, i compara els bitllots:
//   tirada     3 bitllots iguals sobre la plantada sencera (i el 1r llançament a part);
//   rematada   l'últim bitllot sobre plantades a mig tombar, les mateixes per a tots quatre;
//   mà         cada tria de 3 de 4, triant a cada llançament quin li convé.
// Variables: N (mostres per casella, 200), CAT (categoria, infantil), PRACTICA (llançaments per
// aprendre cada bitllot, 4000), JOBS (processos, un per nucli menys un).
// Per provar valors sense tocar rules.ts: PROVA='cinta.aimScale=0.8,cinta.density=850'.
// Per anar de pressa: KINDS=cinta,alzina (quins es comparen) i MANS=0.
// Durada en un portàtil de 8 nuclis carregat amb altres feines: 24-31 min amb N=1000 (mesurat);
// amb N=200, per proporció de llançaments, uns 10 min (estimat). Els resultats són deterministes.
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { THROW_DISTANCE } from '../src/game/constants';
import { Field, initPhysics } from '../src/game/physics';
import { ALL_BITLLOTS, BITLLOTS, baseScore, tiradaOver, type BitllotKind } from '../src/game/rules';
import { apren, executa, llavor, mira, NIVELLS, practica, tria, type Experiencia } from './jugador';

type Feina =
  | { tipus: 'practica'; kind: BitllotKind; inici: number; n: number }
  | { tipus: 'tirada'; ma: BitllotKind[]; nivell: number; inici: number; n: number }
  | { tipus: 'rematada'; kind: BitllotKind; nivell: number; inici: number; n: number };
type Comu = { distance: number; exp?: Record<BitllotKind, Experiencia> };
// Els processos fills hereten l'entorn, així que veuen els mateixos valors.
for (const prova of process.env.PROVA?.split(',') ?? []) {
  const [, kind, camp, valor] = /^(\w+)\.(\w+)=([\d.]+)$/.exec(prova) ?? [];
  const spec = BITLLOTS[kind as BitllotKind] as unknown as Record<string, unknown> | undefined;
  if (typeof spec?.[camp] !== 'number') throw new Error(`PROVA no vàlida: ${prova}`);
  spec[camp] = Number(valor);
}

/** Tombades després de cada llançament fet. */
type Mostra = number[];

function llanca(f: Field, comu: Comu, ma: BitllotKind[], queden: number, nivell: number, r: () => number): number {
  const pins = mira(f);
  let millor = { valor: -Infinity, i: 0, input: { aim: 0, power: 0, spin: 0 } };
  ma.forEach((kind, i) => {
    if (i > 0 && ma.indexOf(kind) < i) return; // repetit: mateix resultat
    const t = tria(comu.distance, BITLLOTS[kind], comu.exp![kind], pins, queden, NIVELLS[nivell]);
    if (t.valor > millor.valor) millor = { valor: t.valor, i, input: t.input };
  });
  const [kind] = ma.splice(millor.i, 1);
  f.throwClub(executa(millor.input, NIVELLS[nivell], r), BITLLOTS[kind]);
  while (!f.settled()) f.step();
  return f.down().filter(Boolean).length;
}

function fes(feina: Feina, comu: Comu): number[] | Mostra[] {
  if (feina.tipus === 'practica') return practica(comu.distance, BITLLOTS[feina.kind], feina.inici, feina.n);
  return Array.from({ length: feina.n }, (_, j) => {
    const i = feina.inici + j;
    const f = new Field(comu.distance);
    const out: Mostra = [];
    if (feina.tipus === 'tirada') {
      f.plant();
      const ma = [...feina.ma];
      for (let t = 0; t < 3; t++) {
        out.push(llanca(f, comu, ma, 2 - t, feina.nivell, llavor(1, feina.nivell, i, t)));
        if (tiradaOver(f.down(), t + 1)) break;
      }
    } else {
      // El llançament d'obertura és d'un jugador mitjà i no depèn del bitllot que s'avalua.
      // Si ja acaba la tirada, es repeteix amb una altra llavor.
      for (let intent = 0; ; intent++) {
        f.plant();
        const k = llanca(f, comu, [ALL_BITLLOTS[(i + intent) % 4]], 2, 1, llavor(2, i, intent));
        if (k < 5) { out.push(k); break; }
      }
      out.push(llanca(f, comu, [feina.kind], 0, feina.nivell, llavor(3, feina.nivell, i)));
    }
    f.free();
    return out;
  });
}

// ---------- Procés fill ----------
if (process.argv[2] === 'fill') {
  await initPhysics();
  let comu: Comu;
  process.on('message', (m: { comu?: Comu; feina?: Feina }) => {
    if (m.comu) comu = m.comu;
    if (m.feina) process.send!(fes(m.feina, comu));
  });
  process.on('disconnect', () => process.exit(0));
} else {
  await principal();
}

async function principal() {
  const N = Number(process.env.N ?? 200);
  const PRACTICA = Number(process.env.PRACTICA ?? 4000);
  const JOBS = Number(process.env.JOBS ?? Math.max(1, availableParallelism() - 1));
  const distance = THROW_DISTANCE[(process.env.CAT as keyof typeof THROW_DISTANCE) ?? 'infantil'] ?? 9.5;
  const kinds = (process.env.KINDS?.split(',') as BitllotKind[] | undefined) ?? ALL_BITLLOTS;
  const t0 = performance.now();

  const fills = Array.from({ length: JOBS }, () =>
    fork(fileURLToPath(import.meta.url), ['fill'], { serialization: 'advanced' }));
  /** Reparteix les feines entre els processos i en retorna els resultats en l'ordre demanat. */
  const reparteix = <T>(comu: Comu, feines: Feina[]) => {
    const res = new Array<T>(feines.length);
    let seguent = 0;
    return Promise.all(fills.map((fill) => new Promise<void>((fet, error) => {
      fill.removeAllListeners('exit');
      fill.on('exit', (codi) => error(new Error(`un procés ha plegat (${codi})`)));
      fill.send({ comu });
      const passa = () => {
        if (seguent >= feines.length) { fill.removeAllListeners('message'); return fet(); }
        const i = seguent++;
        fill.once('message', (m) => { res[i] = m as T; passa(); });
        fill.send({ feina: feines[i] });
      };
      passa();
    }))).then(() => res);
  };
  const trossos = <T extends object>(total: number, mida: number, base: T) =>
    Array.from({ length: Math.ceil(total / mida) }, (_, k) => ({ ...base, inici: k * mida, n: Math.min(mida, total - k * mida) }));

  console.log(`distància ${distance} m · N=${N} per casella · ${PRACTICA} llançaments de pràctica · ${JOBS} processos`);
  if (process.env.PROVA) console.log(`PROVA ${process.env.PROVA}`);
  console.log(`error (desviació típica en unitats del gest): ${NIVELLS.map((v) => `${v.nom} aim ${v.aim} força ${v.power} efecte ${v.spin}`).join(' · ')}`);

  const exp = {} as Record<BitllotKind, Experiencia>;
  for (const kind of ALL_BITLLOTS) {
    const parts = await reparteix<number[]>({ distance }, trossos(PRACTICA, 100, { tipus: 'practica' as const, kind }));
    exp[kind] = apren(parts.reduce((a, b) => a.map((v, i) => v + b[i])));
  }
  const comu = { distance, exp };
  const juga = async (base: object) => (await reparteix<Mostra[]>(comu, trossos(N, 20, base) as Feina[])).flat();

  /** Mitjana i marge del 95%. */
  const est = (v: number[]) => {
    const m = v.reduce((s, x) => s + x, 0) / v.length;
    const marge = 1.96 * Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, v.length - 1) / v.length);
    return { m, marge };
  };
  const pct = (v: number[]) => { const e = est(v); return `${(100 * e.m).toFixed(1).padStart(5)}% ±${(100 * e.marge).toFixed(1)}`; };
  const num = (v: number[]) => { const e = est(v); return `${e.m.toFixed(2)} ±${e.marge.toFixed(2)}`; };
  const final = (m: Mostra) => m[m.length - 1];
  const punts = (m: Mostra) => baseScore(final(m));
  const bitlla = (m: Mostra) => +(final(m) === 5);
  const estalvi = (m: Mostra) => (final(m) === 5 ? 3 - m.length : 0);
  /** Punts aproximats d'una partida de 9 tirades, amb el multiplicador d'estalvi i sense pubilla. */
  const partida = (mostres: Mostra[]) => {
    const p = est(mostres.map(punts)).m;
    return (9 * p + 8 * p * 0.5 * est(mostres.map(estalvi)).m).toFixed(1);
  };
  /** Diferència aparellada (mateixos errors, mateixes plantades) amb el primer de la llista. */
  const resum = (files: { nom: string; v: number[] }[]) => {
    const ordre = [...files].sort((a, b) => est(b.v).m - est(a.v).m);
    if (ordre.length < 2) return;
    const d = est(ordre[0].v.map((x, i) => x - ordre[1].v[i]));
    console.log(`  → millor: ${ordre[0].nom}, ${d.m.toFixed(2)} ±${d.marge.toFixed(2)} punts sobre ${ordre[1].nom}${d.m > d.marge ? '' : ' (dins del soroll)'}`);
  };

  for (const [v, nivell] of NIVELLS.entries()) {
    console.log(`\n=== ${nivell.nom} ===`);
    console.log('tirada sencera, 3 bitllots iguals (i el 1r llançament, sobre les 6)');
    const tirades: { nom: string; v: number[] }[] = [];
    for (const kind of kinds) {
      const m = await juga({ tipus: 'tirada', ma: [kind, kind, kind], nivell: v });
      tirades.push({ nom: BITLLOTS[kind].name, v: m.map(punts) });
      console.log(`  ${BITLLOTS[kind].name.padEnd(10)} bitlla ${pct(m.map(bitlla))} · llenya ${pct(m.map((x) => +(final(x) === 6)))} · punts ${num(m.map(punts))} · abans del 3r ${pct(m.map((x) => +(estalvi(x) > 0)))} · partida ≈${partida(m)}`
        + ` | 1r: tomba ${num(m.map((x) => x[0]))} · bitlla ${pct(m.map((x) => +(x[0] === 5)))} · llenya ${pct(m.map((x) => +(x[0] === 6)))}`);
    }
    resum(tirades);
    console.log("rematada: últim bitllot sobre una plantada a mig tombar");
    const rematades: { nom: string; v: number[] }[] = [];
    for (const kind of kinds) {
      const m = await juga({ tipus: 'rematada', kind, nivell: v });
      rematades.push({ nom: BITLLOTS[kind].name, v: m.map(punts) });
      console.log(`  ${BITLLOTS[kind].name.padEnd(10)} bitlla ${pct(m.map(bitlla))} · llenya ${pct(m.map((x) => +(final(x) === 6)))} · punts ${num(m.map(punts))} · tomba ${num(m.map((x) => x[1] - x[0]))} més`);
    }
    resum(rematades);
    if (process.env.MANS === '0') continue;
    console.log('mà de 3 (es deixa un bitllot a la banqueta)');
    const mans: { nom: string; v: number[] }[] = [];
    for (const fora of ALL_BITLLOTS) {
      const m = await juga({ tipus: 'tirada', ma: ALL_BITLLOTS.filter((k) => k !== fora), nivell: v });
      const nom = `sense ${BITLLOTS[fora].name}`;
      mans.push({ nom, v: m.map(punts) });
      console.log(`  ${nom.padEnd(16)} bitlla ${pct(m.map(bitlla))} · punts ${num(m.map(punts))} · partida ≈${partida(m)}`);
    }
    resum(mans);
  }
  console.log(`\n${((performance.now() - t0) / 1000).toFixed(0)} s`);
  for (const fill of fills) { fill.removeAllListeners('exit'); fill.disconnect(); }
}
