// "Aprèn a jugar": tutorial de la MECÀNICA del joc (controls i sistemes propis de Bitlla!).
// Les regles del reglament real s'expliquen a part, al llibret de `regles.ts`.
import { BITLLOTS, type BitllotKind } from './rules';
import { launchFromInput, zonaDeCaiguda, type ThrowInput } from './physics';

export type LessonState = {
  down: boolean[];
  startDown: boolean[];
  pubilla: number | null;
  inputs: ThrowInput[];
  /** Tipus de bitllot llançat a cada intent. */
  kinds: BitllotKind[];
};

export type LessonCheck = (s: LessonState) => boolean;

export type Lesson = {
  id: string;
  title: string;
  /** Text abans de jugar. */
  intro: string;
  /** Recordatori curt mentre jugues. */
  goal: string;
  distance: number;
  present: boolean[];
  pubilla: number | null;
  bitllots: BitllotKind[];
  /** Mostra la mà fantasma fent el gest. */
  ghost?: 'straight' | 'angle' | 'curve';
  /** Assenyala el bastidor de bitllots. */
  pointRack?: boolean;
  /** S'avalua després del primer llançament i s'acaba. */
  oneShot?: boolean;
  /** Lliçó sense tirada: només explicació (amb il·lustració). */
  explainOnly?: 'tria';
  check: LessonCheck;
  success: string;
  fail: string | ((s: LessonState) => string);
};

export function ghostPos(kind: NonNullable<Lesson['ghost']>, t: number, w: number, h: number) {
  const u = (t % 2.2) / 1.5;
  const k = Math.min(1, u);
  const o = u > 1 ? Math.max(0, 1 - (u - 1) * 2.5) : Math.min(1, u * 8);
  const x0 = w / 2, y0 = h * 0.86, len = h * 0.42;
  if (kind === 'straight') return { x: x0, y: y0 - len * k, o };
  if (kind === 'angle') return { x: x0 + len * 0.08 * k, y: y0 - len * k, o };
  return { x: x0 + Math.sin(k * Math.PI) * len * 0.08, y: y0 - len * k, o };
}

const ALL = [true, true, true, true, true, true];
const newlyDown = (s: LessonState) => s.down.filter((d, i) => d && !s.startDown[i]).length;

function powerHint(s: LessonState, distance: number) {
  const last = s.inputs.at(-1)!;
  const zona = zonaDeCaiguda(launchFromInput(last, distance, BITLLOTS[s.kinds.at(-1)!]));
  if (zona === 'curt') return 'El tir ha quedat curt. Fes el gest més llarg fins que l’anella sigui verda.';
  if (zona === 'llarg') return 'El tir ha anat massa llarg. Fes el gest més curt fins que l’anella sigui verda.';
  return null;
}

export const LESSONS: Lesson[] = [
  {
    id: 'llanca',
    title: 'Llança',
    intro: 'Posa el dit a la part de baix de la pantalla, arrossega\'l cap amunt i deixa anar. Com més llarg és el gest, més lluny arriba el bitllot. L\'anella de terra et mostra on caurà: quan és verda, el tir arriba a les bitlles.',
    goal: 'Tomba almenys una bitlla',
    distance: 6.5,
    present: ALL,
    pubilla: null,
    bitllots: ['cinta', 'cinta', 'cinta'],
    ghost: 'straight',
    check: (s) => newlyDown(s) >= 1,
    success: 'Molt bé! Ja saps llançar.',
    fail(s) {
      const last = s.inputs.at(-1)!;
      const hint = powerHint(s, this.distance);
      if (hint) return hint;
      return Math.abs(last.aim) > 0.4
        ? 'La força és bona. Inclina menys el gest i apunta al centre.'
        : 'La força és bona. Mira que la guia passi per una bitlla.';
    },
  },
  {
    id: 'apunta',
    title: 'Apunta',
    intro: 'Inclina el gest cap a un costat per apuntar. Ara només queden les bitlles de la dreta.',
    goal: 'Tomba les dues bitlles de la dreta',
    distance: 6.5,
    present: [false, false, true, false, false, true],
    pubilla: null,
    bitllots: ['cinta', 'cinta', 'cinta'],
    ghost: 'angle',
    check: (s) => s.down[2] && s.down[5],
    success: 'Punteria fina!',
    fail(s) {
      const left = s.down[2] || s.down[5] ? 'Encara en queda una.' : 'Encara en queden dues.';
      const last = s.inputs.at(-1)!;
      const hint = powerHint(s, this.distance);
      if (hint) return left + ' ' + hint;
      if (last.aim > 0.65) return left + ' Prova d’inclinar menys el gest cap a la dreta.';
      if (last.aim < 0.2) return left + ' Inclina una mica més el gest cap a la dreta.';
      return left + ' Ajusta la guia perquè passi per la bitlla dreta.';
    },
  },
  {
    id: 'efecte',
    title: 'L\'efecte',
    intro: 'Si el gest fa una corba, el bitllot surt girant i es desvia cap al costat on acaba la corba. Serveix per arribar a bitlles amagades darrere d\'altres.',
    goal: 'Llança amb efecte i tomba la bitlla de l\'esquerra',
    distance: 6.5,
    present: [false, false, false, true, false, false],
    pubilla: null,
    bitllots: ['torcat', 'torcat', 'torcat'],
    ghost: 'curve',
    check: (s) => s.down[3] && Math.abs(s.inputs.at(-1)?.spin ?? 0) > 0.3,
    success: 'Això és efecte!',
    fail: (s) => s.down[3]
      ? 'L’has tombada, però gairebé recte. Ara prova-ho amb efecte: fes el gest en forma de C.'
      : 'Fes el gest en forma de C: comença recte, corba cap a la dreta i acaba cap a l\'esquerra.',
  },
  {
    id: 'bitllot',
    title: 'Tria el bitllot',
    intro: 'Tens l’alzina a la mà. Toca un altre bitllot al bastidor de baix. El boix és lleuger i rebota. Amb el de cinta pots afinar més la punteria.',
    goal: 'Canvia de bitllot i tomba almenys una bitlla',
    distance: 8,
    present: ALL,
    pubilla: null,
    bitllots: ['alzina', 'boix', 'cinta'],
    pointRack: true,
    oneShot: true,
    check: (s) => (s.kinds[0] === 'boix' || s.kinds[0] === 'cinta') && newlyDown(s) > 0,
    success: 'Has canviat de bitllot i has fet diana!',
    fail(s) {
      if (s.kinds[0] === 'alzina') return 'Has llançat l’alzina. Toca el boix o el de cinta abans de llançar.';
      return powerHint(s, this.distance) ?? 'Has canviat de bitllot. Ara fes passar la guia pel mig de la plantada.';
    },
  },
  {
    id: 'deixan-una',
    title: 'Deixa\'n una',
    intro: 'Al reglament, tombar-ne cinc i deixar-ne una dreta val més que tombar-les totes. Ja n\'hi ha tres de tombades: tomba\'n dues més amb precisió.',
    goal: 'Deixa exactament una bitlla dreta',
    distance: 8,
    present: [true, true, false, false, true, false],
    pubilla: null,
    bitllots: ['cinta', 'cinta', 'cinta'],
    check: (s) => s.down.filter(Boolean).length === 5,
    success: 'Bitlla! 10 punts.',
    fail: 'No ha quedat exactament una bitlla dreta. Precisió, no força.',
  },
  {
    id: 'pubilla',
    title: 'La pubilla',
    intro: 'Això és propi del joc: a cada tirada hi ha una bitlla coronada, la pubilla. Si fas bitlla i la que queda dreta és ella, és una bitlla d\'or i val el doble.',
    goal: 'Tomba les dues de la dreta i salva la pubilla',
    distance: 8,
    present: [false, true, true, false, false, true],
    pubilla: 1,
    bitllots: ['cinta', 'cinta', 'cinta'],
    check: (s) => s.down.filter(Boolean).length === 5 && s.pubilla !== null && !s.down[s.pubilla],
    success: 'Bitlla d\'or! 20 punts.',
    fail: (s) => s.pubilla !== null && s.down[s.pubilla]
      ? 'Ha caigut la pubilla del mig. Inclina el gest cap a la dreta perquè la guia passi només per les dues de la dreta.'
      : 'Has salvat la pubilla. Ara apunta a les bitlles que queden a la dreta.',
  },
  {
    id: 'tria',
    title: 'Tria 3 de 4 i bitllots estalviats',
    intro: 'A la partida portes quatre bitllots i, a l\'inici de cada ronda, en deixes un a la banqueta. I si fas bitlla abans del tercer bitllot, els que no llances s\'estalvien: cada un suma ×0,5 a la tirada següent.',
    goal: '',
    distance: 8,
    present: ALL,
    pubilla: null,
    bitllots: [],
    explainOnly: 'tria',
    check: () => true,
    success: '',
    fail: '',
  },
];

export function readSkippedLessons(value: string | null) {
  const skipped = new Set<number>();
  for (const token of value?.split(',') ?? []) {
    const i = Number(token);
    if (token === String(i) && LESSONS[i] && !LESSONS[i].explainOnly) skipped.add(i);
  }
  return skipped;
}
