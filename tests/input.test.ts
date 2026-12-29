import { describe, expect, it, vi } from 'vitest';
import { gestureToInput, SwipeInput } from '../src/game/input';

const H = 800;
describe('gest', () => {
  it('recte cap amunt: punteria 0, sense efecte', () => {
    const g = gestureToInput([{ x: 200, y: 700 }, { x: 200, y: 550 }, { x: 200, y: 400 }], H);
    expect(g.valid).toBe(true);
    expect(g.aim).toBeCloseTo(0);
    expect(g.spin).toBe(0);
    expect(g.power).toBeGreaterThan(0.6);
  });
  it('inclinat a la dreta apunta a la dreta', () => {
    expect(gestureToInput([{ x: 200, y: 700 }, { x: 300, y: 400 }], H).aim).toBeGreaterThan(0.5);
  });
  it('corba cap a la dreta dona efecte positiu (el bitllot es desvia a l\'esquerra)', () => {
    const g = gestureToInput([{ x: 200, y: 700 }, { x: 250, y: 600 }, { x: 260, y: 520 }, { x: 200, y: 400 }], H);
    expect(g.spin).toBeGreaterThan(0.5);
  });
  it('un toc no és un llançament', () => {
    expect(gestureToInput([{ x: 200, y: 700 }, { x: 201, y: 690 }], H).valid).toBe(false);
  });
});

function setupSwipe() {
  const el = Object.assign(new EventTarget(), { clientHeight: H, setPointerCapture: vi.fn() });
  const swipe = new SwipeInput(el as unknown as HTMLElement);
  swipe.enabled = true;
  swipe.onStart = vi.fn();
  swipe.onMove = vi.fn();
  swipe.onRelease = vi.fn();
  swipe.onCancel = vi.fn();
  function pointer(type: string, pointerId: number, clientX = 200, clientY = 700) {
    el.dispatchEvent(Object.assign(new Event(type), { pointerId, clientX, clientY, button: 0 }));
  }
  return { swipe, pointer, el };
}

describe('SwipeInput', () => {
  it('posa la mà al punt inicial i només segueix el primer dit', () => {
    const { swipe, pointer, el } = setupSwipe();
    expect(swipe.isActive).toBe(false);
    pointer('pointerdown', 0);
    expect(swipe.isActive).toBe(true);
    expect(swipe.onStart).toHaveBeenCalledWith({ x: 200, y: 700 });
    pointer('pointerdown', 2, 400);
    pointer('pointermove', 2, 450, 500);
    pointer('pointerup', 2, 450, 300);
    pointer('pointercancel', 2);
    expect(swipe.isActive).toBe(true);
    expect(el.setPointerCapture).toHaveBeenCalledExactlyOnceWith(0);
    expect(swipe.onStart).toHaveBeenCalledTimes(1);
    expect(swipe.onMove).not.toHaveBeenCalled();
    expect(swipe.onRelease).not.toHaveBeenCalled();
    expect(swipe.onCancel).not.toHaveBeenCalled();
    pointer('pointermove', 0, 200, 600);
    pointer('pointerup', 0, 200, 300);
    expect(swipe.isActive).toBe(false);
    expect(swipe.onMove).toHaveBeenCalledOnce();
    expect(swipe.onRelease).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ aim: 0, power: 1, spin: 0 }));
    pointer('pointerdown', 2);
    expect(swipe.onStart).toHaveBeenCalledTimes(2);
  });

  it('cancel·la una sola vegada i accepta un traç nou sense rastre de l’anterior', () => {
    const { swipe, pointer } = setupSwipe();
    pointer('pointerdown', 1);
    pointer('pointermove', 1, 400, 500);
    expect(swipe.isActive).toBe(true);
    pointer('pointercancel', 1);
    expect(swipe.isActive).toBe(false);
    pointer('pointercancel', 1);
    pointer('pointerup', 1, 200, 300);
    expect(swipe.onCancel).toHaveBeenCalledOnce();
    expect(swipe.onRelease).not.toHaveBeenCalled();
    pointer('pointerdown', 2, 100);
    pointer('pointerup', 2, 100, 400);
    expect(swipe.onRelease).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ aim: 0, spin: 0 }));
  });
});
