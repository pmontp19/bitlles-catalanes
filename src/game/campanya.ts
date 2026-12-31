import { THROW_DISTANCE, TIRADES_PER_RONDA } from './constants';
import { ALL_BITLLOTS, partidaScore, planFromSeed, type BitllotKind, type Partida } from './rules';

export const veins = ['Mercè', 'Pau', 'Núria'];
const estacions = ['Primavera', 'Estiu', 'Tardor', 'Hivern'];
const limita = (n: number) => Math.max(0, Math.min(100, n));

/** Jornades d'una temporada: un any, dues per estació. */
export const TEMPORADA = 8;
export const JORNAL = 2;
/** El que es paga a la colla quan s'accepta un encàrrec i es falla. */
export const APOSTA = 6;
/** Temor a partir del qual el veí demana més punts. */
export const TEMOR_ALT = 15;
/** Deute: qui comença la jornada en negatiu paga interès, no compra i no va al camp federat. */
export const INTERES = 2;
export const DEUTE_MAXIM = 20;
/** El camp federat (11,5 m) es paga un sol cop. */
export const PREU_PISTA = 30;
/** La federació només admet al camp qui ha complert prou encàrrecs. */
export const ENCARRECS_PISTA = 3;

type Comptes = { fets: number; encarrecs: number; jornades: number; ingressos: number; despeses: number };
export type Resum = Comptes & { millor?: { dia: number; punts: number } };
export type Tancament = Resum & { temporada: number; caixa: number; pista: boolean };
const resumNou = (): Resum => ({ fets: 0, encarrecs: 0, jornades: 0, ingressos: 0, despeses: 0 });

export function nova() {
  return {
    versio: 3, jornada: 1, caixa: 12, reserva: 0, estoc: 0, pista: false, complerts: 0,
    veins: veins.map(() => ({ confianca: 50, temor: 0 })),
    estat: { alzina: 100, boix: 100, cinta: 100, torcat: 100 },
    resum: resumNou(),
    /** Balanç pendent de llegir; mentre hi és, la temporada següent no comença. */
    tancament: null as Tancament | null,
    cronica: [] as string[],
  };
}
export type Campanya = ReturnType<typeof nova>;

const enter = (n: unknown) => (Number.isSafeInteger(n) && (n as number) >= 0 ? (n as number) : 0);
function llegeixResum(r: Partial<Resum> | null | undefined): Resum {
  const out = resumNou();
  for (const k of Object.keys(out) as (keyof Comptes)[]) out[k] = enter(r?.[k]);
  const dia = enter(r?.millor?.dia), punts = r?.millor?.punts;
  if (dia && dia <= TEMPORADA && punts !== undefined && Number.isSafeInteger(punts) && punts >= 0) {
    out.millor = { dia, punts };
  }
  return out;
}

export function recupera(raw: string | null): Campanya {
  try {
    const s = JSON.parse(raw ?? 'null');
    if (![1, 2, 3].includes(s.versio) || !Number.isSafeInteger(s.jornada) || s.jornada < 1 ||
        !Number.isSafeInteger(s.caixa) || !Array.isArray(s.veins) || s.veins.length !== veins.length) return nova();
    const c = nova();
    c.jornada = s.jornada;
    // Els desats antics podien tenir un deute sense fons: es queda al màxim actual.
    c.caixa = Math.max(-DEUTE_MAXIM, s.caixa);
    c.veins = s.veins.map((v: Campanya['veins'][number] | null) => ({
      confianca: Number.isFinite(v?.confianca) ? limita(v!.confianca) : 50,
      temor: Number.isFinite(v?.temor) ? limita(v!.temor) : 0,
    }));
    if (s.versio >= 2) {
      c.reserva = s.reserva === 1 ? 1 : 0;
      c.estoc = s.estoc === 1 ? 1 : 0;
      for (const k of ALL_BITLLOTS) if (Number.isFinite(s.estat?.[k])) c.estat[k] = limita(s.estat[k]);
    }
    if (Array.isArray(s.cronica)) c.cronica = s.cronica.filter((x: unknown) => typeof x === 'string').slice(-12);
    // Els desats antics no comptaven els encàrrecs: es treuen de la crònica.
    c.complerts = s.versio === 3 ? enter(s.complerts) : c.cronica.filter(x => x.includes('Encàrrec complert')).length;
    if (s.versio === 3) {
      c.pista = s.pista === true;
      c.resum = llegeixResum(s.resum);
      const t = s.tancament;
      if (t && Number.isSafeInteger(t.temporada) && Number.isSafeInteger(t.caixa)) {
        c.tancament = { ...llegeixResum(t), temporada: t.temporada, caixa: t.caixa, pista: t.pista === true };
      }
    }
    return c;
  } catch { return nova(); }
}

export const temporadaDe = (jornada: number) => Math.floor((jornada - 1) / TEMPORADA) + 1;
export const diaDe = (jornada: number) => ((jornada - 1) % TEMPORADA) + 1;
/** Es pot jugar al camp federat: comprat i sense deute. */
export const potPistaGran = (c: Campanya) => c.pista && c.caixa >= 0;

export type TriaEncarrec = 'punts' | 'especial' | 'refusat';

function especialDe(i: number, premi: number) {
  switch (i) {
    case 0: return { tipus: 'neteja', text: 'Fes dues bitlles, normals o d’or, abans de fer llenya. A la segona ja tens el premi assegurat.', premi: premi + 7 } as const;
    case 1: return { tipus: 'estalvi', text: 'Estalvia 2 bitllots fent bitlla abans del tercer tir', premi: premi + 6 } as const;
    default: return { tipus: 'or', text: 'Fes una bitlla d’or deixant només la pubilla dreta', premi: premi + 10 } as const;
  }
}

export function previsio(c: Campanya, gran = false) {
  const i = (c.jornada - 1) % veins.length;
  const e = Math.floor((c.jornada - 1) / 2) % 4;
  const v = c.veins[i];
  const federat = gran && potPistaGran(c);
  const distancia = federat ? THROW_DISTANCE.masculina : THROW_DISTANCE.infantil;
  // Des de més lluny es demanen menys punts, però costa més fer-los.
  const objectiu = (v.temor >= TEMOR_ALT ? 26 : 18) - (federat ? 3 : 0);
  const premi = (v.confianca >= 60 ? 10 : 8) + (federat ? 6 : 0);
  const llenya = [2,1,3,5][e], menjar = [3,2,3,4][e];
  const interes = c.caixa < 0 ? INTERES : 0;
  const pla = planFromSeed(1979 + c.jornada, [0,.15,.35,.55][e]);
  return { i, especial: especialDe(i, premi), estacio: estacions[e], federat, distancia, objectiu, premi, llenya, menjar, interes, pla };
}

export function compra(c: Campanya, tria: BitllotKind | 'llenya' | 'pista') {
  const cost = tria === 'llenya' ? previsio(c).llenya : tria === 'pista' ? PREU_PISTA : 3;
  const tingut = tria === 'llenya' ? !!c.estoc : tria === 'pista' ? c.pista : c.estat[tria] === 100;
  if (c.caixa < cost || tingut || (tria === 'pista' && c.complerts < ENCARRECS_PISTA)) return c;
  const next = structuredClone(c);
  next.caixa -= cost;
  next.resum.despeses += cost;
  if (tria === 'llenya') next.estoc = 1;
  else if (tria === 'pista') {
    next.pista = true;
    next.cronica = [...c.cronica, 'J' + c.jornada + ' · Has pagat el camp federat (' + String(THROW_DISTANCE.masculina).replace('.', ',') + ' m) per ' +
      PREU_PISTA + ' ptes.'].slice(-12);
  } else next.estat[tria] = 100;
  return next;
}

export function progresEncarrec(oferta: ReturnType<typeof previsio>, tria: TriaEncarrec, p: Partida) {
  const { especial, objectiu } = oferta;
  const punts = partidaScore(p);
  const restants = TIRADES_PER_RONDA - p.results.length;
  if (tria === 'refusat') return { detall: `${punts} punts`, fet: false, fallit: false };
  const tipus = tria === 'especial' ? especial.tipus : tria;
  let detall = `${punts}/${objectiu} punts`;
  let fet = punts >= objectiu;
  let fallit = false;
  if (tipus === 'neteja') {
    // Només compta el que passa fins a la segona bitlla o la primera llenya.
    let n = 0;
    for (const r of p.results) {
      if (r.knocked === 6) { fallit = true; break; }
      if (r.knocked === 5) n++;
      if (n === 2) break;
    }
    fet = n === 2;
    detall = fet ? '2/2 bitlles' : `${n}/2 bitlles · ${fallit ? 'Has fet llenya' : 'Sense llenya'}`;
    fallit ||= n + restants < 2;
  } else if (tipus === 'estalvi') {
    const n = p.results.reduce((sum, r) => sum + r.saved, 0);
    detall = `${n}/2 bitllots estalviats`;
    fet = n >= 2;
  } else if (tipus === 'or') {
    fet = p.results.some(r => r.bitllaOr);
    detall = `${Number(fet)}/1 bitlla d’or`;
  }
  return { detall, fet, fallit: fallit || (!fet && restants === 0) };
}

/** Els simuladors de puntuació només necessiten el total per a l’encàrrec ordinari. */
export function balanc(c: Campanya, acceptat: boolean, punts: number, usos: BitllotKind[], gran = false) {
  const oferta = previsio(c, gran);
  return tancaJornada(c, usos, oferta, {
    acceptat, punts, premi: oferta.premi, fet: acceptat && punts >= oferta.objectiu,
    detall: acceptat ? `${punts}/${oferta.objectiu} punts` : `${punts} punts`,
  });
}

export function balancPartida(c: Campanya, tria: TriaEncarrec, p: Partida, usos: BitllotKind[], gran = false) {
  if (p.results.length !== TIRADES_PER_RONDA) throw new Error('Jornada incompleta');
  const oferta = previsio(c, gran);
  const { fet, detall } = progresEncarrec(oferta, tria, p);
  const punts = partidaScore(p);
  return tancaJornada(c, usos, oferta, {
    acceptat: tria !== 'refusat', punts, fet,
    premi: tria === 'especial' ? oferta.especial.premi : oferta.premi,
    detall: tria === 'especial' ? `${detall} · ${punts} punts` : detall,
  });
}

function tancaJornada(c: Campanya, usos: BitllotKind[], oferta: ReturnType<typeof previsio>,
  resultat: { acceptat: boolean; punts: number; premi: number; fet: boolean; detall: string }) {
  const next = structuredClone(c);
  const { acceptat, punts, premi, fet, detall } = resultat;
  const { i, federat, llenya, menjar, interes } = oferta;
  const v = next.veins[i];
  const abans = c.veins[i];
  v.confianca = limita(v.confianca + (fet ? 12 : acceptat ? -10 : -4));
  v.temor = limita(v.temor + (fet ? -8 : acceptat ? 20 : -5));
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
  const ingressos = JORNAL + Math.floor(punts / 4) + bonus + (fet ? premi : 0);
  const perdut = acceptat && !fet ? APOSTA : 0;
  const cost = menjar + (c.reserva ? 0 : llenya) + interes + perdut;
  const saldo = c.caixa + ingressos - cost;
  next.caixa = Math.max(-DEUTE_MAXIM, saldo);
  next.reserva = c.estoc;
  next.estoc = 0;
  next.jornada++;
  const causa = !acceptat ? 'Encàrrec refusat' : fet ? 'Encàrrec complert' : 'Objectiu fallit';
  const anotacio = 'J' + c.jornada + ' · ' + veins[i] + (federat ? ' · camp federat' : '') + ' · ' + causa +
    ' (' + detall + '). Confiança ' + abans.confianca + ' → ' + v.confianca +
    ', temor ' + abans.temor + ' → ' + v.temor + '. Ingressos ' + ingressos + ' (material +' + bonus +
    ', encàrrec +' + (fet ? premi : 0) + '), despeses ' + cost + (perdut ? ' (aposta perduda ' + perdut + ')' : '') + (interes ? ' (interès del deute ' + interes + ')' : '') +
    '. Caixa ' + next.caixa + '.' +
    (rumor ? ' ' + veins[i] + ' explica la derrota a ' + veins[testimoni] + ' (temor +4).' : '') +
    (saldo < -DEUTE_MAXIM ? ' La cooperativa no apunta més de ' + DEUTE_MAXIM + ' ptes de deute.' : '') +
    (next.caixa < 0 && c.caixa >= 0 ? ' Entres en deute: a partir d’ara, ' + INTERES + ' ptes d’interès per jornada, sense compres ni camp federat.' : '') +
    (next.caixa >= 0 && c.caixa < 0 ? ' Deute saldat.' : '');
  next.cronica = [...c.cronica, anotacio].slice(-12);

  const r = next.resum;
  if (!r.millor || punts > r.millor.punts) r.millor = { dia: diaDe(c.jornada), punts };
  r.jornades++;
  if (acceptat) r.encarrecs++;
  if (fet) { r.fets++; next.complerts++; }
  r.ingressos += ingressos;
  r.despeses += cost;
  if (diaDe(c.jornada) === TEMPORADA) {
    next.tancament = { ...r, temporada: temporadaDe(c.jornada), caixa: next.caixa, pista: next.pista };
    next.resum = resumNou();
  }
  return next;
}

export function veredicte(t: Tancament) {
  if (t.caixa < 0) return { titol: 'En números vermells', text: 'Passes el deute a la temporada següent. Compleix encàrrecs per saldar-lo.' };
  if (t.pista) return { titol: 'Temporada rodona', text: 'Tens el camp federat i cap deute.' };
  return { titol: 'Temporada salvada', text: 'Sense deutes. El camp federat costa ' + PREU_PISTA + ' ptes i demana ' + ENCARRECS_PISTA + ' encàrrecs complerts.' };
}

export function novaTemporada(c: Campanya) {
  return c.tancament ? { ...structuredClone(c), tancament: null } : c;
}
