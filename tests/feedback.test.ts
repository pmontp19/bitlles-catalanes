import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('desa la vibració independentment del so i cancel·la el patró en curs', async () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
  });
  const vibrate = vi.fn();
  vi.stubGlobal('navigator', { vibrate });
  const feedback = await import('../src/game/feedback');
  expect(feedback.vibracioActiva()).toBe(true);
  feedback.commutaSo();
  feedback.vibrate([10, 20, 10]);
  feedback.commutaVibracio();
  expect(feedback.silenciat()).toBe(true);
  expect(saved.get('vibracio')).toBe('0');
  feedback.vibrate(15);
  vi.resetModules();
  const restored = await import('../src/game/feedback');
  expect(restored.vibracioActiva()).toBe(false);
  restored.commutaSo();
  restored.vibrate([10, 10, 10]);
  expect(vibrate.mock.calls).toEqual([[[10, 20, 10]], [0]]);
  restored.commutaVibracio();
  expect(saved.get('vibracio')).toBe('1');
  restored.vibrate(12);
  restored.aturaVibracio();
  expect(vibrate.mock.calls.slice(-2)).toEqual([[12], [0]]);
});

it('funciona sense emmagatzematge ni API de vibració', async () => {
  vi.stubGlobal('localStorage', undefined);
  vi.stubGlobal('navigator', {});
  const feedback = await import('../src/game/feedback');
  feedback.vibrate(10);
  feedback.commutaVibracio();
  expect(feedback.vibracioActiva()).toBe(false);
});

it('només ofereix vibració quan el navegador implementa la funció', async () => {
  const { vibracioDisponible } = await import('../src/game/feedback');
  for (const navegador of [undefined, {}, { vibrate: true }]) {
    vi.stubGlobal('navigator', navegador);
    expect(vibracioDisponible()).toBe(false);
  }
  vi.stubGlobal('navigator', { vibrate: vi.fn() });
  expect(vibracioDisponible()).toBe(true);
});
