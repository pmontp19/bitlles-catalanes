import { beforeEach, describe, expect, it } from 'vitest';
import schema from '../migrations/0001_scores.sql?raw';
import { dailyPlan, dailySeed } from '../src/game/diaria';
import { handleApi } from '../src/worker';

// SQLite de debò (el de Node), amb l'esquema de la migració i la part de l'API de D1 que fa servir el Worker.
declare const process: { getBuiltinModule(nom: string): any };
const { DatabaseSync } = process.getBuiltinModule('node:sqlite');

function fakeD1(): D1Database {
  const db = new DatabaseSync(':memory:');
  db.exec(schema);
  const stmt = (sql: string, args: unknown[] = []) => ({
    bind: (...a: unknown[]) => stmt(sql, a),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
  });
  return { prepare: (sql: string) => stmt(sql) } as unknown as D1Database;
}

const DATE = '2026-11-01';
const NOW = new Date('2026-11-01T10:00:00Z');
const JUGADOR = 'jugador-0001';
/** Nou tirades de `n` bitlles tombades amb tres bitllots. */
const tirades = (n: number) => dailyPlan(DATE).pubilles.map(() => ({ down: [0, 1, 2, 3, 4, 5].map((k) => k < n), used: 3 }));
const partida = (extra: object = {}) => ({ date: DATE, player: JUGADOR, name: 'Pere', tirades: tirades(3), ...extra });

let DB: D1Database;
const env = (db?: D1Database) => ({ DB: db, ASSETS: {} as Fetcher });
async function api(path: string, body?: unknown, db: D1Database | undefined = DB, now = NOW) {
  const init = body === undefined ? undefined : { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) };
  const r = await handleApi(new Request(`https://bitlla.test${path}`, init), env(db), now);
  return { status: r.status, body: (await r.json()) as any };
}
const envia = (extra: object = {}) => api('/api/daily/score', partida(extra));

describe('API de la plantada del dia', () => {
  beforeEach(() => { DB = fakeD1(); });

  it('la llavor és estable per dia i canvia entre dies', () => {
    expect(dailySeed(DATE)).toBe(dailySeed(DATE));
    expect(dailySeed(DATE)).not.toBe(dailySeed('2026-11-02'));
  });

  it('dona la data i la llavor del dia', async () => {
    expect((await api('/api/daily')).body).toEqual({ date: DATE, seed: dailySeed(DATE), minutsFinsDema: 13 * 60 });
  });

  it('accepta un enviament vàlid i recalcula la puntuació', async () => {
    expect(await envia()).toEqual({ status: 200, body: { total: 27, primerIntent: true, rank: 1, count: 1 } });
  });

  it('rebutja dades no vàlides sense desar res', async () => {
    const casos: [unknown, number][] = [
      ['{trencat', 400],
      [partida({ player: 'x' }), 400],
      [partida({ player: undefined }), 400],
      [partida({ name: 'a' }), 400],
      [partida({ tirades: tirades(3).slice(1) }), 422],
      [partida({ tirades: 'x' }), 422],
      [partida({ tirades: tirades(3).map((t) => ({ ...t, used: 1 })) }), 422],
    ];
    for (const [cos, status] of casos) expect((await api('/api/daily/score', cos)).status, JSON.stringify(cos)).toBe(status);
    expect((await api('/api/daily/ranking')).body.count).toBe(0);
  });

  it('rebutja una data passada, i també la mateixa partida enviada passada la mitjanit', async () => {
    expect((await envia({ date: '2026-10-31' })).status).toBe(409);
    expect((await api('/api/daily/score', partida(), DB, new Date('2026-11-01T23:01:00Z'))).status).toBe(409);
  });

  it('només compta el primer intent de cada jugador', async () => {
    await envia();
    expect((await envia({ tirades: tirades(4) })).body).toEqual({ total: 27, primerIntent: false, rank: 1, count: 1 });
  });

  it('ordena el rànquing i dona la posició del jugador', async () => {
    await envia();
    await envia({ player: 'jugador-0002', name: 'Laia', tirades: tirades(4) });
    await envia({ player: 'jugador-0003', name: 'Biel', tirades: tirades(2) });
    const r = await api(`/api/daily/ranking?player=${JUGADOR}`);
    expect(r.body).toEqual({
      date: DATE, count: 3, me: { total: 27, rank: 2 },
      top: [{ name: 'Laia', total: 36, bitlles: 0 }, { name: 'Pere', total: 27, bitlles: 0 }, { name: 'Biel', total: 18, bitlles: 0 }],
    });
    expect((await api('/api/daily/ranking?player=jugador-9999')).body.me).toBeNull();
    expect((await api('/api/daily/ranking', undefined, DB, new Date('2026-11-02T10:00:00Z'))).body.count).toBe(0);
  });

  it('sense D1 no hi ha rànquing, però sí plantada', async () => {
    const sense = async (path: string, body?: unknown) => (await handleApi(new Request(`https://bitlla.test${path}`, body ? { method: 'POST', body: JSON.stringify(body) } : undefined), env(), NOW)).status;
    expect(await sense('/api/daily')).toBe(200);
    expect(await sense('/api/daily/score', partida())).toBe(503);
    expect(await sense('/api/daily/ranking')).toBe(503);
  });

  it('respon 404 a la resta', async () => {
    expect((await api('/api/res')).status).toBe(404);
  });
});
