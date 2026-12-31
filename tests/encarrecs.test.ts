import { expect, test } from 'vitest';
import { APOSTA, balanc, balancPartida, nova, previsio, progresEncarrec, recupera } from '../src/game/campanya';
import { newPartida, partidaScore, pushResult, scoreTirada, type TiradaResult } from '../src/game/rules';

const jornada = (jornada: number) => ({ ...nova(), jornada });
const partida = (...results: TiradaResult[]) => results.reduce(pushResult, newPartida());
const cinc = [true, true, true, true, true, false];
const or = scoreTirada(cinc, 5, 3);
const normal = scoreTirada(cinc, 0, 3);
const aviat = scoreTirada(cinc, 0, 2);
const llenya = scoreTirada(cinc.map(() => true), 0, 1);
const res = scoreTirada(cinc.map(() => false), 0, 3);

test('Mercè assegura el premi a la segona bitlla si encara no hi ha hagut llenya', () => {
  const c = jornada(1);
  const oferta = previsio(c);
  expect(oferta.especial.premi).toBe(15);
  expect(progresEncarrec(oferta, 'especial', partida(or))).toMatchObject({
    fet: false, fallit: false, detall: '1/2 bitlles · Sense llenya',
  });
  expect(progresEncarrec(oferta, 'especial', partida(or, normal))).toMatchObject({
    fet: true, fallit: false, detall: '2/2 bitlles',
  });
  expect(progresEncarrec(oferta, 'especial', partida(res, res)).fallit).toBe(true);
  expect(balancPartida(c, 'especial', partida(or, res, res), []).complerts).toBe(0);
  expect(balancPartida(c, 'especial', partida(or, res, normal), []).complerts).toBe(1);
  expect(balancPartida(c, 'especial', partida(or, or, or), []).complerts).toBe(1);
  expect(progresEncarrec(oferta, 'especial', partida(llenya)).fallit).toBe(true);
  expect(balancPartida(c, 'especial', partida(res, res, res), []).complerts).toBe(0);
  const neta = partida(normal, normal, res);
  expect(balancPartida(c, 'especial', neta, []).caixa).toBe(balancPartida(c, 'punts', neta, []).caixa + 7);
  const bruta = partida(normal, normal, llenya);
  expect(balancPartida(c, 'punts', bruta, []).complerts).toBe(1);
  const despres = balancPartida(c, 'especial', bruta, []);
  expect(despres.complerts).toBe(1);
  expect(despres.caixa).toBe(balancPartida(c, 'refusat', bruta, []).caixa + 15);
  expect(despres.cronica[0]).toContain('2/2 bitlles · 26 punts');
  for (const abans of [partida(llenya, or, normal), partida(normal, llenya, or)]) {
    expect(progresEncarrec(oferta, 'especial', abans)).toMatchObject({ fet: false, fallit: true });
    expect(balancPartida(c, 'especial', abans, []).complerts).toBe(0);
  }
});

test('Pau compta dos bitllots estalviats junts o repartits, també a la darrera tirada', () => {
  const c = jornada(2);
  const primera = scoreTirada(cinc, 0, 1);
  for (const p of [partida(aviat, res, aviat), partida(res, res, primera)]) {
    const d = balancPartida(c, 'especial', p, []);
    expect(d.complerts).toBe(1);
    expect(d.cronica[0]).toContain('2/2 bitllots estalviats');
    expect(d.caixa).toBe(balancPartida(c, 'refusat', p, []).caixa + 14);
  }
  expect(balancPartida(c, 'especial', partida(llenya, aviat, normal), []).complerts).toBe(0);
});

test('Núria espera fins a la darrera tirada i falla si no hi ha cap or', () => {
  const c = jornada(3);
  const oferta = previsio(c);
  expect(progresEncarrec(oferta, 'especial', partida(normal, normal))).toMatchObject({
    fet: false, fallit: false, detall: '0/1 bitlla d’or',
  });
  const p = partida(normal, normal, normal);
  expect(progresEncarrec(oferta, 'especial', p).fallit).toBe(true);
  const d = balancPartida(c, 'especial', p, []);
  expect(d.caixa).toBe(balancPartida(c, 'refusat', p, []).caixa - APOSTA);
  expect(d.veins[2].temor).toBe(20);
  expect(d.veins[0].temor).toBe(4);
});

test('Núria paga una sola vegada des del primer or', () => {
  const c = jornada(3);
  const oferta = previsio(c);
  expect(oferta.especial.premi).toBe(18);
  expect(progresEncarrec(oferta, 'especial', partida(or)).fet).toBe(true);
  for (const p of [partida(res, res, or), partida(or, or, res)]) {
    const fet = balancPartida(c, 'especial', p, []);
    expect(fet.caixa).toBe(balancPartida(c, 'refusat', p, []).caixa + 18);
    expect(fet.cronica[0]).toContain('1/1 bitlla d’or');
    expect(fet.resum).toMatchObject({ fets: 1, encarrecs: 1 });
    expect(recupera(JSON.stringify(fet))).toEqual(fet);
  }
});

test('camp federat, confiança i temor modifiquen l’oferta que es liquida', () => {
  const c = { ...jornada(1), pista: true };
  c.veins[0] = { confianca: 60, temor: 15 };
  expect(previsio(c, true)).toMatchObject({ objectiu: 23, especial: { premi: 23 } });
  const p = partida(normal, normal, scoreTirada([true,true,true,false,false,false], 0, 3));
  expect(balancPartida(c, 'especial', p, [], true).complerts).toBe(1);
  expect(balancPartida(c, 'especial', p, [], false).complerts).toBe(1);
  expect(balancPartida(c, 'punts', p, [], true).complerts).toBe(1);
  expect(balancPartida(c, 'punts', p, [], false).complerts).toBe(0);
  for (const tria of ['punts', 'refusat'] as const) {
    expect(balancPartida(c, tria, p, [], true)).toEqual(balanc(c, tria === 'punts', partidaScore(p), [], true));
  }
  expect(() => balancPartida(c, 'especial', partida(or), [])).toThrow('Jornada incompleta');
});
