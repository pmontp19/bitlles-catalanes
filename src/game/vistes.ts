import { THROW_DISTANCE } from './constants';
import { Field, STEP } from './physics';
import { BITLLOTS } from './rules';
import type { GameScene } from './scene';

export const tiradaMostra = { aim: -.04, power: .775, spin: 0 };
export const instantFoto = 5.3;

const views: Record<string, [number, number, number, number, number, number]> = {
  hero: [0.24, .36, 1.68, -.12, .2, -.22],
  wide: [.15, 1.62, 17.75, 0, 4.3, -3],
  pista: [0, 1.48, 4, .45, 2.25, -5],
  xurreria: [-2.4, 1.58, 2.3, -9.5, 1.48, -2],
  eye: [1.15, 1.55, 3.4, 0, .66, 0],
  reverse: [-.5, .45, -1.6, 0, .25, 0],
  motion: [1.35, .43, .9, 0, .19, -.1],
};

// Repetició aïllada de la partida. Rapier sempre avança a pas fix.
export function vistes(scene: GameScene, start: string | null) {
  let field: Field | undefined, elapsed = 0, scale = 1, moving = false;
  function reset(shot: boolean, replay = false) {
    field?.free();
    field = new Field(THROW_DISTANCE.infantil);
    field.plant();
    if (!replay) scene.plant(Array(6).fill(true));
    if (shot) {
      field.throwClub(tiradaMostra, BITLLOTS.alzina);
      if (!replay) scene.addClub(BITLLOTS.alzina.color);
    }
    elapsed = 0;
  }
  function advance(seconds: number) {
    if (!field) return;
    elapsed += seconds;
    while (elapsed >= STEP) { field.step(); elapsed -= STEP; }
    scene.sync(field.pinStates(), field.clubStates(), null, field.down(), 0, moving);
  }
  function setCamera(name: string) {
    if (!Object.hasOwn(views, name)) return;
    const [x, y, z, a, b, c] = views[name];
    scene.camera.fov = name === 'wide' ? 54 : name === 'xurreria' ? 40 : 30;
    scene.camera.updateProjectionMatrix();
    scene.camera.position.set(x, y, z);
    scene.camera.lookAt(a, b, c);
    moving = name === 'motion';
    reset(moving || name === 'hero');
    advance(moving ? 1.11 : name === 'hero' ? instantFoto : STEP);
  }
  scene.hideTrail();
  setCamera(start && Object.hasOwn(views, start) ? start : 'hero');
  Object.assign(window, { __worldTaste: {
    ready: Promise.resolve(), cameras: Object.keys(views), setCamera, escena: () => scene,
    setTimeScale(s: number) { scale = s; },
  } });
  let last = performance.now();
  function frame(now: number) {
    const dt = scale * Math.min(.1, (now - last) / 1000);
    last = now;
    if (moving) {
      if (field?.settled()) reset(true, true);
      advance(dt);
    }
    scene.render(dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
