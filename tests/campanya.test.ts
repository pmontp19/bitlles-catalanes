import { expect, test } from 'vitest';
import { balanc, compra, nova, previsio, recupera } from '../src/game/campanya';

test('la mateixa jornada reprodueix el repte, el vent i el balanç després de desar', () => {
  const c = { ...nova(), jornada: 7 };
  const copia = recupera(JSON.stringify(c));
  expect(previsio(copia)).toEqual(previsio(c));
  expect(previsio(c).estacio).toBe('Hivern');
  expect(balanc(copia, true, 12, ['boix'])).toEqual(balanc(c, true, 12, ['boix']));
  expect(c.estat.boix).toBe(100);
});

test('migració v1, límits i desat malmès', () => {
  const c = nova();
  c.veins[0].confianca = 98;
  const antic = recupera(JSON.stringify({ ...c, versio: 1, estat: undefined }));
  expect(antic).toEqual(c);
  expect(recupera('{')).toEqual(nova());
  expect(balanc(c, true, 16, []).veins[0]).toEqual({ confianca: 100, temor: 0 });
  for (let i = 0, s = c; i < 80; i++) {
    s = balanc(s, true, 0, ['boix']);
    expect(s.veins.every(v => v.temor <= 100 && v.confianca >= 0)).toBe(true);
    expect(s.cronica.length).toBeLessThanOrEqual(12);
  }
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
  const d = balanc(c, true, 12, ['boix']);
  expect(d.caixa).toBe(12 + 4 + 3 + 4 - 5);
  expect(d.estat.boix).toBe(0);
  expect(compra(d, 'boix').estat.boix).toBe(100);
  expect(compra(d, 'boix').caixa).toBe(d.caixa - 3);
  expect(compra({ ...d, caixa: 2 }, 'boix').estat.boix).toBe(0);
});

test('el rumor identifica qui ho explica i qui reacciona', () => {
  const c = { ...nova(), jornada: 3 };
  const d = balanc(c, true, 8, []);
  expect(d.veins[0].temor).toBe(4);
  expect(d.cronica[0]).toContain('Núria explica la derrota a Mercè');
  expect(balanc(c, false, 8, []).veins[0].temor).toBe(0);
});

test('la confiança i el temor canvien les condicions del proper encàrrec', () => {
  const c = nova();
  c.veins[0] = { confianca: 61, temor: 31 };
  expect(previsio(c)).toMatchObject({ objectiu: 18, premi: 6 });
  const d = balanc(c, true, 17, []);
  expect(d.veins[0]).toEqual({ confianca: 51, temor: 46 });
  expect(d.caixa).toBe(16);
  const e = balanc(d, false, 0, []);
  expect(e.veins[0]).toEqual({ confianca: 50, temor: 45 });
  expect(e.veins[1]).toEqual({ confianca: 46, temor: 0 });
  expect(recupera(JSON.stringify(e))).toEqual(e);
});
