import { expect, test } from 'vitest';
import {
  APOSTA, balanc, compra, DEUTE_MAXIM, ENCARRECS_PISTA, INTERES, nova, novaTemporada, potPistaGran, PREU_PISTA, previsio,
  recupera, TEMPORADA, veredicte,
} from '../src/game/campanya';
import { THROW_DISTANCE } from '../src/game/constants';
import { ESTRATEGIES, simula } from '../scripts/estrategies';

test('la mateixa jornada reprodueix el repte, el vent i el balanç després de desar', () => {
  const c = { ...nova(), jornada: 7 };
  const copia = recupera(JSON.stringify(c));
  expect(previsio(copia)).toEqual(previsio(c));
  expect(previsio(c).estacio).toBe('Hivern');
  expect(balanc(copia, true, 18, ['boix'])).toEqual(balanc(c, true, 18, ['boix']));
  expect(c.estat.boix).toBe(100);
});

test('migració de v1 i v2 sense perdre progrés', () => {
  const v2 = {
    versio: 2, jornada: 41, caixa: 336, reserva: 1, estoc: 1,
    veins: [{ confianca: 80, temor: 12 }, { confianca: 40, temor: 0 }, { confianca: 55, temor: 33 }],
    estat: { alzina: 12, boix: 100, cinta: 60, torcat: 84 },
    cronica: ['J39 · Pau · Encàrrec complert (14/12).', 'J40 · Mercè · Encàrrec refusat (3/12).'],
  };
  const c = recupera(JSON.stringify(v2));
  expect(c).toMatchObject({ ...v2, versio: 3, pista: false, complerts: 1, tancament: null });
  const v1 = recupera(JSON.stringify({ ...v2, versio: 1 }));
  expect(v1).toMatchObject({ jornada: 41, caixa: 336, veins: v2.veins, cronica: v2.cronica, estoc: 0 });
  expect(recupera(JSON.stringify({ ...v2, caixa: -180 })).caixa).toBe(-DEUTE_MAXIM);
});

test('un desat malmès no trenca el joc ni llença el que és llegible', () => {
  for (const raw of [null, '{', 'null', '3', '"a"', '{"versio":9}']) expect(recupera(raw)).toEqual(nova());
  const c = recupera(JSON.stringify({
    ...nova(), jornada: 5, caixa: 20, veins: [null, {}, { confianca: 500, temor: 'x' }],
    pista: 'sí', complerts: -3, resum: 'res', tancament: { temporada: 'x' }, cronica: 7, estat: null,
  }));
  expect(c).toMatchObject({ jornada: 5, caixa: 20, pista: false, complerts: 0, tancament: null, cronica: [] });
  expect(c.resum).toEqual(nova().resum);
  expect(c.veins[2]).toEqual({ confianca: 100, temor: 0 });
});

test('estocar a la tardor cobreix només la jornada següent', () => {
  const c = { ...nova(), jornada: 6 };
  const estoc = compra(c, 'llenya');
  expect(compra(estoc, 'llenya')).toBe(estoc);
  const a = balanc(estoc, false, 8, []);
  const b = balanc(c, false, 8, []);
  expect(a.caixa).toBe(b.caixa - 3);
  const hivern = balanc(a, false, 8, []);
  expect(hivern.caixa).toBe(balanc(b, false, 8, []).caixa + 2);
  expect(hivern.reserva).toBe(0);
});

test('desgast i reparació només afecten diners i estat', () => {
  const c = nova();
  c.estat.boix = 6;
  const d = balanc(c, true, 18, ['boix']);
  // 2 fixes + 4 pels punts + 8 de premi, sense prima de material; menjar 3 i llenya 2.
  expect(d.caixa).toBe(12 + 2 + 4 + 8 - 5);
  expect(d.estat.boix).toBe(0);
  expect(compra(d, 'boix').estat.boix).toBe(100);
  expect(compra(d, 'boix').caixa).toBe(d.caixa - 3);
  expect(compra({ ...d, caixa: 2 }, 'boix').estat.boix).toBe(0);
  expect(previsio(c)).toMatchObject({ distancia: previsio(d).distancia });
});

test('fallar un encàrrec costa l’aposta, puja el temor i s’escampa', () => {
  const c = { ...nova(), jornada: 3 };
  const d = balanc(c, true, 8, []);
  const refusat = balanc(c, false, 8, []);
  expect(d.caixa).toBe(refusat.caixa - APOSTA);
  expect(d.veins[2].temor).toBe(20);
  expect(d.veins[0].temor).toBe(4);
  expect(d.cronica[0]).toContain('aposta perduda ' + APOSTA);
  expect(d.cronica[0]).toContain('Núria explica la derrota a Mercè');
  expect(refusat.veins[0].temor).toBe(0);
});

test('la confiança i el temor canvien les condicions del proper encàrrec', () => {
  const c = nova();
  expect(previsio(c)).toMatchObject({ objectiu: 18, premi: 8 });
  c.veins[0] = { confianca: 61, temor: 16 };
  expect(previsio(c)).toMatchObject({ objectiu: 26, premi: 10 });
  const d = balanc(c, true, 25, []);
  expect(d.veins[0]).toEqual({ confianca: 51, temor: 36 });
  expect(recupera(JSON.stringify(d))).toEqual(d);
});

test('el deute cobra interès, bloqueja compres i camp federat, té un màxim i es pot saldar', () => {
  const c = { ...nova(), jornada: 7, caixa: 0, pista: true };
  const d = balanc(c, false, 0, []);
  expect(d.caixa).toBeLessThan(0);
  expect(d.cronica[0]).toContain('Entres en deute');
  expect(previsio(d).interes).toBe(INTERES);
  expect(potPistaGran(d)).toBe(false);
  expect(previsio(d, true).distancia).toBe(THROW_DISTANCE.infantil);
  expect(compra(d, 'boix')).toBe(d);
  let s = d;
  for (let i = 0; i < 40; i++) s = balanc(s, false, 0, []);
  expect(s.caixa).toBe(-DEUTE_MAXIM);
  // Des del fons, uns quants encàrrecs complerts en treuen.
  for (let i = 0; i < 6 && s.caixa < 0; i++) s = balanc(s, true, 30, []);
  expect(s.caixa).toBeGreaterThanOrEqual(0);
  expect(s.cronica.join()).toContain('Deute saldat');
});

test('el camp federat s’ha de guanyar i pagar, i es juga a 11,5 m amb més premi', () => {
  const c = { ...nova(), caixa: PREU_PISTA + 1 };
  expect(compra(c, 'pista')).toBe(c);
  const d = compra({ ...c, complerts: ENCARRECS_PISTA }, 'pista');
  expect(d.pista).toBe(true);
  expect(d.caixa).toBe(1);
  expect(compra(d, 'pista')).toBe(d);
  expect(previsio(d).distancia).toBe(THROW_DISTANCE.infantil);
  expect(previsio(d, true)).toMatchObject({ distancia: THROW_DISTANCE.masculina, objectiu: 15, premi: 14 });
  expect(balanc(d, true, 15, [], true).cronica.at(-1)).toContain('camp federat · Encàrrec complert');
  expect(previsio(c, true).distancia).toBe(THROW_DISTANCE.infantil);
});

test('la temporada tanca amb un balanç que es desa i permet continuar', () => {
  let c = nova();
  for (let i = 0; i < TEMPORADA; i++) {
    expect(c.tancament).toBeNull();
    c = balanc(c, i < 2, 30, []);
  }
  expect(c.tancament).toMatchObject({ temporada: 1, jornades: TEMPORADA, encarrecs: 2, fets: 2, caixa: c.caixa, pista: false });
  expect(c.tancament!.ingressos - c.tancament!.despeses).toBe(c.caixa - 12);
  expect(recupera(JSON.stringify(c))).toEqual(c);
  expect(veredicte(c.tancament!).titol).toBe('Temporada salvada');
  expect(veredicte({ ...c.tancament!, pista: true }).titol).toBe('Temporada rodona');
  expect(veredicte({ ...c.tancament!, caixa: -1 }).titol).toBe('En números vermells');
  const s = novaTemporada(c);
  expect(s).toMatchObject({ jornada: TEMPORADA + 1, caixa: c.caixa, complerts: 2, tancament: null, resum: nova().resum });
});

test('cap estratègia trivial guanya sense decidir', () => {
  const r = Object.fromEntries(Object.entries(ESTRATEGIES).map(([nom, e]) => [nom, simula(e, 200, 3)]));
  const criteri = r['amb criteri'];
  expect(r['refusa sempre'].rodones).toBe(0);
  for (const nom of ['accepta sempre', 'accepta sempre, camp federat quan pot']) {
    expect(r[nom].rodones).toBeLessThan(0.5);
    expect(criteri.rodones).toBeGreaterThan(r[nom].rodones + 0.25);
    expect(r[nom].deute).toBeGreaterThan(criteri.deute + 0.2);
  }
});

test('les compres compten com a despesa al balanç de la temporada', () => {
  let c = compra({ ...nova(), caixa: 50, complerts: ENCARRECS_PISTA }, 'pista');
  c = compra(c, 'llenya');
  for (let i = 0; i < TEMPORADA; i++) c = balanc(c, true, 30, []);
  expect(c.tancament!.ingressos - c.tancament!.despeses).toBe(c.caixa - 50);
});

test('les dues jornades de primavera de la segona temporada són de calma', () => {
  for (const dia of [1, 2]) {
    const { pla } = previsio({ ...nova(), jornada: TEMPORADA + dia });
    expect(pla.wind.every(w => Math.abs(w) < 0.05)).toBe(true);
  }
});

test('els desats v3 sense millor jornada conserven els comptes sense inventar cap marca', () => {
  const resum = { jornades: 8, encarrecs: 4, fets: 2, ingressos: 51, despeses: 40 };
  const tancament = { ...resum, temporada: 1, caixa: 23, pista: false };
  const antic = { ...nova(), jornada: 9, caixa: 23, tancament };
  expect(recupera(JSON.stringify(antic))).toEqual(antic);
  const parcial = { ...nova(), jornada: 5, resum: { ...resum, jornades: 4 } };
  expect(recupera(JSON.stringify(parcial))).toEqual(parcial);
});

test('el balanç conserva la millor jornada jugada, fins i tot sense encàrrec', () => {
  let c = nova();
  for (let dia = 1; dia <= TEMPORADA; dia++) {
    c = balanc(c, dia !== 3, dia === 3 ? 31 : 18, []);
    c = recupera(JSON.stringify(c));
  }
  expect(c.tancament?.millor).toEqual({ dia: 3, punts: 31 });
  expect(c.resum.millor).toBeUndefined();
});
