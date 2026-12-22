// Compara estratègies de campanya: `npm run sim:campanya`.
import { ESTRATEGIES, simula } from './estrategies';

const N = Number(process.env.N ?? 4000);
for (const temporades of [1, 3]) {
  console.log(`\n${temporades} temporad${temporades > 1 ? 'es' : 'a'} · ${N} campanyes · jugador mitjà`);
  for (const [nom, e] of Object.entries(ESTRATEGIES)) {
    const r = simula(e, N, temporades);
    const pct = (x: number) => `${Math.round(100 * x)}%`.padStart(4);
    console.log(`${nom.padEnd(40)} caixa ${r.caixa.toFixed(1).padStart(6)} · ha degut ${pct(r.deute)} · té camp federat ${pct(r.pista)} · temporada rodona ${pct(r.rodones)}`);
  }
}
