import { ALL_BITLLOTS, planFromSeed, type BitllotKind } from './rules';

export const veins = ['Mercè', 'Pau', 'Núria'];
const estacions = ['Primavera', 'Estiu', 'Tardor', 'Hivern'];
const limita = (n: number) => Math.max(0, Math.min(100, n));
export function nova() {
  return {
    versio: 2, jornada: 1, caixa: 12, reserva: 0, estoc: 0,
    veins: veins.map(() => ({ confianca: 50, temor: 0 })),
    estat: { alzina: 100, boix: 100, cinta: 100, torcat: 100 },
    cronica: [] as string[],
  };
}
export type Campanya = ReturnType<typeof nova>;

export function recupera(raw: string | null): Campanya {
  try {
    const s = JSON.parse(raw ?? 'null');
    if (![1,2].includes(s.versio) || !Number.isSafeInteger(s.jornada) || s.jornada < 1 ||
        !Number.isSafeInteger(s.caixa) || !Array.isArray(s.veins) || s.veins.length !== veins.length) return nova();
    const c = nova();
    c.jornada = s.jornada;
    c.caixa = s.caixa;
    c.veins = s.veins.map((v: Campanya['veins'][number]) => ({
      confianca: Number.isFinite(v.confianca) ? limita(v.confianca) : 50,
      temor: Number.isFinite(v.temor) ? limita(v.temor) : 0,
    }));
    if (s.versio === 2) {
      c.reserva = s.reserva === 1 ? 1 : 0;
      c.estoc = s.estoc === 1 ? 1 : 0;
      for (const k of ALL_BITLLOTS) if (Number.isFinite(s.estat?.[k])) c.estat[k] = limita(s.estat[k]);
    }
    if (Array.isArray(s.cronica)) c.cronica = s.cronica.filter((x: unknown) => typeof x === 'string').slice(-12);
    return c;
  } catch { return nova(); }
}

export function previsio(c: Campanya) {
  const i = (c.jornada - 1) % veins.length;
  const e = Math.floor((c.jornada - 1) / 2) % 4;
  const v = c.veins[i];
  const objectiu = v.temor >= 30 ? 18 : 12;
  const premi = v.confianca >= 60 ? 6 : 4;
  const llenya = [2,1,3,5][e], menjar = [3,2,3,4][e];
  const pla = planFromSeed(1979 + c.jornada, [0,.15,.35,.55][e]);
  return { i, estacio: estacions[e], objectiu, premi, llenya, menjar, pla };
}

export function compra(c: Campanya, tria: BitllotKind | 'llenya') {
  const cost = tria === 'llenya' ? previsio(c).llenya : 3;
  if (c.caixa < cost || (tria === 'llenya' ? c.estoc : c.estat[tria] === 100)) return c;
  const next = structuredClone(c);
  next.caixa -= cost;
  if (tria === 'llenya') next.estoc = 1;
  else next.estat[tria] = 100;
  return next;
}

export function balanc(c: Campanya, acceptat: boolean, punts: number, usos: BitllotKind[]) {
  const next = structuredClone(c);
  const { i, objectiu, premi, llenya, menjar } = previsio(c);
  const fet = acceptat && punts >= objectiu;
  const v = next.veins[i];
  const abans = c.veins[i];
  v.confianca = limita(v.confianca + (fet ? 12 : acceptat ? -10 : -4));
  v.temor = limita(v.temor + (fet ? -8 : acceptat ? 15 : -5));
  next.veins.forEach((altre, j) => {
    if (j === i) return;
    altre.confianca += Math.sign(50 - altre.confianca);
    altre.temor = limita(altre.temor - 1);
  });
  const rumor = acceptat && !fet && c.jornada >= 3;
  const testimoni = (i + 1) % veins.length;
  if (rumor) next.veins[testimoni].temor = limita(next.veins[testimoni].temor + 4);
  // El desgast afecta el premi de conservació, mai la trajectòria.
  const bonus = usos.some(k => c.estat[k] < 30) ? 0 : 1;
  for (const k of usos) next.estat[k] = limita(next.estat[k] - 8);
  const ingressos = 4 + Math.floor(punts / 4) + bonus + (fet ? premi : 0);
  const cost = menjar + (c.reserva ? 0 : llenya);
  next.caixa += ingressos - cost;
  next.reserva = c.estoc;
  next.estoc = 0;
  next.jornada++;
  const causa = !acceptat ? 'Encàrrec refusat' : fet ? 'Encàrrec complert' : 'Objectiu fallit';
  const anotacio = 'J' + c.jornada + ' · ' + veins[i] + ' · ' + causa + ' (' + punts + '/' + objectiu +
    '). Confiança ' + abans.confianca + ' → ' + v.confianca + ', temor ' + abans.temor + ' → ' + v.temor +
    '. Ingressos ' + ingressos + ' (material +' + bonus + ', encàrrec +' + (fet ? premi : 0) +
    '), despeses ' + cost + '. Caixa ' + next.caixa + '.' +
    (rumor ? ' ' + veins[i] + ' explica la derrota a ' + veins[testimoni] + ' (temor +4).' : '');
  next.cronica = [...c.cronica, anotacio].slice(-12);
  return next;
}
