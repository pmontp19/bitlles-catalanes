// Física de la pista amb Rapier. No depèn de three.js ni del DOM: es fa servir igual al navegador i als tests.
import RAPIER from '@dimforge/rapier3d-compat';
import { CLUB_PROFILE, GRAVITY, PIN_DENSITY, PIN_HEIGHT, PIN_LAYOUT, PIN_PROFILE } from './constants';
import { isKnocked, tiltFromVertical, type BitllotSpec, type Quat } from './rules';

let ready: Promise<void> | null = null;
export function initPhysics(): Promise<void> {
  if (!ready) ready = RAPIER.init();
  return ready;
}

export const STEP = 1 / 120;
const MAX_THROW_SECONDS = 12;
const RELEASE_HEIGHT = 0.7;

/** Gest del jugador, normalitzat. */
export type ThrowInput = {
  /** -1 (esquerra) a 1 (dreta). */
  aim: number;
  /** 0 a 1: on cau el bitllot (curt → llarg). */
  power: number;
  /** -1 a 1: efecte. Corba la trajectòria i fa girar el bitllot. */
  spin: number;
};

export type BodyState = { x: number; y: number; z: number; q: Quat };

function lathePoints(profile: ReadonlyArray<readonly [number, number]>, seg = 14): Float32Array {
  const out: number[] = [];
  for (const [r, y] of profile) {
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      out.push(Math.cos(a) * r, y, Math.sin(a) * r);
    }
  }
  return new Float32Array(out);
}
const PIN_HULL = lathePoints(PIN_PROFILE);
const CLUB_HULL = lathePoints(CLUB_PROFILE);

/** Paràmetres de llançament derivats del gest (purs, testejables). */
export function launchFromInput(input: ThrowInput, distance: number, spec: Pick<BitllotSpec, 'aimScale' | 'spinScale'>) {
  const power = Math.max(0, Math.min(1, input.power));
  const aim = Math.max(-1, Math.min(1, input.aim));
  const spin = Math.max(-1, Math.min(1, input.spin)) * spec.spinScale;
  const range = distance * (0.6 + 0.55 * power); // on toca terra per primer cop
  const speed = 5.5 + 3.5 * power;
  const angle = aim * 0.16 * spec.aimScale;
  const t = range / speed;
  const vy = (-GRAVITY * t * t * 0.5 - RELEASE_HEIGHT) / t;
  // La corba de l'efecte es compensa perquè la punteria indiqui on arriba el bitllot si no hi hagués efecte.
  const curveAccel = -spin * 0.9;
  return {
    position: { x: 0, y: RELEASE_HEIGHT, z: distance },
    velocity: { x: Math.sin(angle) * speed, y: vy, z: -Math.cos(angle) * speed },
    angular: { x: 0, y: 7 + spin * 16, z: 0 },
    curveAccel,
    landing: { x: Math.sin(angle) * range + 0.5 * curveAccel * t * t, z: distance - Math.cos(angle) * range },
    flightTime: t,
  };
}

export type Zona = 'curt' | 'be' | 'llarg';
/** Si toca terra més enrere d'aquesta z, sovint ja no arriba a les bitlles. */
const CAIGUDA_MAXIMA = 0.55;
/** Per sobre d'aquesta alçada el bitllot passa per damunt de les bitlles: bitlla més radi del bitllot. */
const ALCADA_DE_CONTACTE = PIN_HEIGHT + Math.max(...CLUB_PROFILE.map(([r]) => r));
/** Llargada dibuixada de la lliscada. A la física varia molt amb els rebots: és orientativa. */
const LLISCADA = 2;
/** Un tir curt es dibuixa aturat abans d'aquesta z, sense arribar a les bitlles. */
const ATURADA_CURT = 0.3;

type Llancament = ReturnType<typeof launchFromInput>;

/** Posició al vol al cap de `t` segons (paràbola amb l'efecte, sense vent). */
function alVol(l: Llancament, t: number) {
  return {
    x: l.position.x + l.velocity.x * t + 0.5 * l.curveAccel * t * t,
    y: l.position.y + l.velocity.y * t + 0.5 * GRAVITY * t * t,
    z: l.position.z + l.velocity.z * t,
  };
}

/**
 * Zona del llançament, ajustada amb tirades simulades (tests/zona.test.ts):
 * - curt: toca terra massa lluny de les bitlles;
 * - llarg: creua la línia de les bitlles (z = 0) encara massa amunt. El límit en metres de caiguda
 *   canvia amb la distància, perquè com més lluny es llança més vertical baixa el bitllot;
 * - bé: la resta, encara que caigui passada la primera filera.
 */
export function zonaDeCaiguda(l: Llancament): Zona {
  if (l.landing.z > CAIGUDA_MAXIMA) return 'curt';
  return alVol(l, -l.position.z / l.velocity.z).y > ALCADA_DE_CONTACTE ? 'llarg' : 'be';
}

/**
 * Trajectòria prevista del vol (amb l'efecte, sense vent) i continuació aproximada per terra.
 * Serveix per dibuixar la guia i saber quines bitlles tocaria. No substitueix la física.
 */
export function prediuTrajectoria(input: ThrowInput, distance: number, spec: Pick<BitllotSpec, 'aimScale' | 'spinScale'>) {
  const l = launchFromInput(input, distance, spec);
  const zona = zonaDeCaiguda(l);
  const T = l.flightTime;
  const vol: { x: number; y: number; z: number }[] = [];
  for (let t = 0; t < T; t += 1 / 60) vol.push(alVol(l, t));
  const fi = { ...alVol(l, T), y: 0 };
  vol.push(fi);
  // Punt de la baixada a partir del qual el bitllot ja pot tocar una bitlla.
  const vy = l.velocity.y;
  const tContacte = (vy + Math.sqrt(vy * vy - 2 * GRAVITY * (l.position.y - ALCADA_DE_CONTACTE))) / -GRAVITY;
  const entrada = alVol(l, tContacte);
  // Per terra: segueix la direcció horitzontal que porta en caure.
  const vx = l.velocity.x + l.curveAccel * T;
  const h = Math.hypot(vx, l.velocity.z);
  const dx = (vx / h) * LLISCADA, dz = (l.velocity.z / h) * LLISCADA;
  const k = zona === 'curt' ? Math.min(1, Math.max(0, fi.z - ATURADA_CURT) / -dz) : 1;
  const terra = { x: fi.x + dx * k, y: 0, z: fi.z + dz * k };
  return { vol, entrada, caiguda: { x: fi.x, z: fi.z }, terra, zona };
}

/** Bitlles que la trajectòria prevista (des que baixa a la seva alçada fins al final de la lliscada) passa a prop. */
export function bitllesEnCami(pred: ReturnType<typeof prediuTrajectoria>, pins: ReadonlyArray<readonly [number, number]>, radi = 0.16): boolean[] {
  const trams = [[pred.entrada, pred.caiguda], [pred.caiguda, pred.terra]];
  return pins.map(([x, z]) => trams.some(([a, b]) => {
    const dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / len2));
    return Math.hypot(a.x + t * dx - x, a.z + t * dz - z) < radi;
  }));
}

export class Field {
  readonly world: RAPIER.World;
  readonly pins: (RAPIER.RigidBody | null)[] = [];
  readonly clubs: { body: RAPIER.RigidBody; spec: BitllotSpec; curve: number; airborne: boolean }[] = [];
  wind = 0;
  time = 0;
  private throwTime = 0;
  private quietSteps = 0;
  private references = new Map<RAPIER.RigidBody, BodyState>();

  constructor(public distance: number) {
    this.world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
    this.world.timestep = STEP;
    const ground = RAPIER.ColliderDesc.cuboid(20, 0.5, 30).setTranslation(0, -0.5, 0).setFriction(0.7).setRestitution(0.15);
    this.world.createCollider(ground);
  }

  /** Planta les bitlles. `present[i] = false` vol dir que la bitlla ja està tombada (tutorials). */
  plant(present: boolean[] = [true, true, true, true, true, true]) {
    for (const p of this.pins) if (p) this.world.removeRigidBody(p);
    for (const c of this.clubs) this.world.removeRigidBody(c.body);
    this.quietSteps = 0;
    this.references.clear();
    this.pins.length = 0;
    this.clubs.length = 0;
    PIN_LAYOUT.forEach(([x, z], i) => {
      if (!present[i]) { this.pins.push(null); return; }
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic().setTranslation(x, 0.0005, z).setCcdEnabled(true).setLinearDamping(0.05).setAngularDamping(0.25),
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.convexHull(PIN_HULL)!.setDensity(PIN_DENSITY).setFriction(0.5).setRestitution(0.2),
        body,
      );
      body.sleep();
      this.pins.push(body);
    });
  }

  throwClub(input: ThrowInput, spec: BitllotSpec) {
    const l = launchFromInput(input, this.distance, spec);
    // Bitllot pla: l'eix llarg horitzontal i perpendicular a la direcció del vol.
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(l.position.x, l.position.y, l.position.z)
        .setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 })
        .setCcdEnabled(true)
        .setAngularDamping(0.1),
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.convexHull(CLUB_HULL)!.setDensity(spec.density).setFriction(spec.friction).setRestitution(spec.restitution),
      body,
    );
    body.setLinvel(l.velocity, true);
    body.setAngvel(l.angular, true);
    this.clubs.push({ body, spec, curve: l.curveAccel, airborne: true });
    this.throwTime = this.time;
    this.quietSteps = 0;
    this.references.clear();
    return body;
  }

  step() {
    for (const c of this.clubs) {
      if (!c.airborne) continue;
      const p = c.body.translation();
      if (p.y < 0.09 && this.time - this.throwTime > 0.1) { c.airborne = false; continue; }
      const m = c.body.mass();
      c.body.applyImpulse({ x: (c.curve + this.wind) * m * STEP, y: 0, z: 0 }, true);
    }
    this.world.step();
    // Resistència al rodolament del sauló. Només dissipa el moviment residual
    // en contacte amb el terra, sense frenar el vol ni els cops forts.
    for (const pin of this.pins) if (pin) this.dissipa(pin, true);
    for (const c of this.clubs) if (!c.airborne) this.dissipa(c.body, false);
    this.time += STEP;
    // Un instant de velocitat zero pot ser només el canvi de sentit d’una oscil·lació.
    this.quietSteps = this.quiet() ? this.quietSteps + 1 : 0;
    if (this.clubs.length && this.time - this.throwTime >= MAX_THROW_SECONDS) {
      // Límit de seguretat per a contactes que no paren de vibrar.
      for (const pin of this.pins) pin?.sleep();
      for (const c of this.clubs) c.body.sleep();
    }
  }

  guia(input: ThrowInput, spec: BitllotSpec) {
    const pred = prediuTrajectoria(input, this.distance, spec);
    const pins = this.pinStates().map((p, k) => p ? [p.x, p.z] as const : PIN_LAYOUT[k]);
    const down = this.down();
    const toca = bitllesEnCami(pred, pins).map((hit, k) => hit && !down[k]);
    return { ...pred, toca };
  }

  pinStates(): (BodyState | null)[] {
    return this.pins.map((b) => {
      if (!b) return null;
      const t = b.translation();
      const r = b.rotation();
      return { x: t.x, y: t.y, z: t.z, q: { x: r.x, y: r.y, z: r.z, w: r.w } };
    });
  }

  clubStates(): BodyState[] {
    return this.clubs.map(({ body }) => {
      const t = body.translation();
      const r = body.rotation();
      return { x: t.x, y: t.y, z: t.z, q: { x: r.x, y: r.y, z: r.z, w: r.w } };
    });
  }

  /** Quines bitlles estan tombades (les absents compten com a tombades). */
  down(): boolean[] {
    return this.pins.map((b) => (b ? isKnocked(b.rotation()) : true));
  }

  tilts(): number[] {
    return this.pins.map((b) => (b ? tiltFromVertical(b.rotation()) : 90));
  }

  settled(): boolean {
    const since = this.time - this.throwTime;
    return since >= MAX_THROW_SECONDS || (since >= 0.6 && this.quietSteps * STEP >= 0.4);
  }

  private dissipa(b: RAPIER.RigidBody, pin: boolean) {
    if (b.isSleeping()) return;
    const v = b.linvel(), w = b.angvel();
    const speed = Math.hypot(v.x, v.y, v.z), spin = Math.hypot(w.x, w.y, w.z);
    const angle = pin ? tiltFromVertical(b.rotation()) : 90;
    const dreta = angle < 9;
    if (!dreta && angle < 70) return;
    if (b.translation().y > (dreta ? .009 : .065)) return;
    const moviment = Math.max(speed / (dreta ? .26 : .4), spin / (dreta ? 2 : 10));
    if (moviment >= 1) return;
    const k = Math.exp(-STEP * 9 * (1 - moviment));
    b.setLinvel({ x: v.x * k, y: v.y * k, z: v.z * k }, false);
    b.setAngvel({ x: w.x * k, y: w.y * k, z: w.z * k }, false);
  }

  // Una peça recolzada pot vibrar entre contactes sense desplaçar-se.
  // Comparem amb l'inici de la finestra, no amb el fotograma anterior:
  // així una caiguda lenta o un lliscament acumulen desplaçament.
  private quiet(): boolean {
    if (!this.quietSteps) this.references.clear();
    const quiet = (b: RAPIER.RigidBody, pin: boolean) => {
      if (b.isSleeping()) return true;
      const p = b.translation();
      if (p.y < -1) return true;
      const v = b.linvel(), w = b.angvel(), q = b.rotation();
      const tombada = pin && tiltFromVertical(q) > 60;
      if (Math.hypot(v.x, v.y, v.z) > (tombada ? .12 : .04) ||
          Math.hypot(w.x, w.y, w.z) > (tombada ? 2 : .15)) return false;
      const ref = this.references.get(b);
      if (!ref) {
        this.references.set(b, { x: p.x, y: p.y, z: p.z, q });
        return true;
      }
      const dot = Math.abs(q.x * ref.q.x + q.y * ref.q.y + q.z * ref.q.z + q.w * ref.q.w);
      return Math.hypot(p.x - ref.x, p.y - ref.y, p.z - ref.z) < (tombada ? .008 : .003)
        && dot > Math.cos((tombada ? 4 : .6) * Math.PI / 360);
    };
    return this.pins.every((b) => !b || quiet(b, true)) && this.clubs.every((c) => quiet(c.body, false));
  }

  free() {
    this.world.free();
  }
}

/** Simula una tirada sencera sense render (tests i ajust de dificultat). */
export function simulateThrows(
  distance: number,
  throws: { input: ThrowInput; spec: BitllotSpec }[],
  opts: { present?: boolean[]; wind?: number } = {},
): boolean[][] {
  const f = new Field(distance);
  f.wind = opts.wind ?? 0;
  f.plant(opts.present);
  const after: boolean[][] = [];
  for (const t of throws) {
    f.throwClub(t.input, t.spec);
    while (!f.settled()) f.step();
    after.push(f.down());
  }
  f.free();
  return after;
}
