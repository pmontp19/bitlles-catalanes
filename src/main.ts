import { breakdown, celebracio, destacatPartida, estatEnviamentDiaria, feelMode, formatMult, nextTarget, WoodAttacks } from './game/feel';
import { ambient, cels, hores, type Ambient } from './game/temps';
import {
  APOSTA, balancPartida, progresEncarrec, type TriaEncarrec, compra, diaDe, ENCARRECS_PISTA, INTERES, JORNAL, novaTemporada, potPistaGran, PREU_PISTA, previsio,
  recupera, TEMOR_ALT, TEMPORADA, temporadaDe, veins, veredicte, type Campanya,
} from './game/campanya';
import './style.css';
import { Field, initPhysics, launchFromInput, STEP, zonaDeCaiguda, type ThrowInput } from './game/physics';
import { GestFx } from './game/gest-fx';
import { GameScene } from './game/scene';
import { creaDuel } from './duel-ui';
import { SwipeInput, type Pt } from './game/input';
import { formatAngle, Tentineig } from './game/tentineig';
import {
  aplaudiments, aturaVibracio, batec, caiguda, cheer, commutaSo, commutaVibracio, knock, llancament,
  silenciat, tocLlibret, unlockAudio, vibracioActiva, vibracioDisponible, vibrate,
} from './game/feedback';
import { ghostPos, LESSONS, readSkippedLessons, type Lesson } from './game/tutorial';
import { PAGINES, questionari, type Pregunta } from './game/regles';
import { clubIcon } from './game/art';
import { comptaPartida, descarta, esIOS, ICONA_COMPARTIR, iniciaInstallacio, installa, potInstallar, tocaProposar } from './installa';
import { dailyDate, dailyPlan, minutsFinsDema, netejaAlies, ordinal, type TiradaEnviada } from './game/diaria';
import {
  ambLlancament, ambMa, ambTirada, intentKey, llegeixAcabada, llegeixIntent, nouIntent, partidaDe, repeteix,
  type DiariaGuardada, type Intent,
} from './game/intent';
import {
  ALL_BITLLOTS, BITLLOTS, newPartida, partidaScore, planFromSeed, pushResult, quickPlan, rondaOf, scoreTirada, shareText, tiradaOver,
  TOTAL_TIRADES, type BitllotKind, type DailyPlan, type Partida, type TiradaResult,
} from './game/rules';
import { PIN_LAYOUT, THROW_DISTANCE, TIRADES_PER_RONDA } from './game/constants';

// ---------- DOM ----------
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('scene');
const stage = $('stage');
const overlay = $('overlay');
const hud = {
  root: $('hud'), score: $('score'), tirada: $('tirada'), pins: $('pins'), mult: $('mult'), wind: $('wind'), goal: $('goal'),
  rack: $('rack'), hint: $('hint'), toast: $('toast'), prot: $('prot'), ghost: $('ghost'), readout: $('readout'),
};

const store = {
  get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* sense emmagatzematge */ } },
};

// ---------- Estat ----------
type Mode = 'tutorial' | 'partida' | 'campanya' | 'daily' | 'regles' | 'duel';
type Phase = 'menu' | 'card' | 'aim' | 'flight' | 'result' | 'end';

let scene: GameScene;
let field: Field;
let tensio = new Tentineig();
const movimentReduit = matchMedia('(prefers-reduced-motion: reduce)');
const feel = feelMode(new URLSearchParams(location.search).get('feel'));
hud.root.dataset.feel = feel;
const placa = feel === 'placa';
let attacks: WoodAttacks;
const swipe = new SwipeInput(stage);
const fx = new GestFx($<HTMLCanvasElement>('fx'));
const gest = { esglao: -1, zona: '' as string };

const S = {
  mode: 'partida' as Mode,
  phase: 'menu' as Phase,
  lesson: 0,
  plan: planFromSeed(1) as DailyPlan,
  dailyDate: '',
  /** Tirades de la partida en curs, tal com s'envien al servidor. */
  log: [] as TiradaEnviada[],
  partida: newPartida() as Partida,
  tirada: 0,
  hand: ['alzina', 'boix', 'cinta'] as BitllotKind[],
  used: [] as number[],
  selected: 0,
  pubilla: null as number | null,
  startDown: [] as boolean[],
  inputs: [] as ThrowInput[],
  timeScale: 1,
  slowBudget: 0,
  acc: 0,
  t: 0,
  clubWasAir: false,
  ghost: null as Lesson['ghost'] | null,
};

const distanceFor = () => (S.mode === 'tutorial' ? LESSONS[S.lesson].distance : THROW_DISTANCE.infantil);

// ---------- Overlay (targetes) ----------
type Btn = {
  label: string; sub?: string; primary?: boolean; flat?: boolean; onClick: () => void;
  toggle?: { active: () => boolean; activeLabel: string; disabled?: boolean };
};
type Variant = 'paper' | 'note' | 'book' | 'acta' | 'board' | 'pissarra';

function button(b: Btn) {
  const el = document.createElement('button');
  el.className = `btn ${b.primary ? 'primary' : ''} ${b.flat ? 'flat' : ''}`;
  function updateToggle() {
    if (!b.toggle) return;
    el.disabled = !!b.toggle.disabled;
    const active = !el.disabled && b.toggle.active();
    el.textContent = active ? b.toggle.activeLabel : b.label;
    el.setAttribute('aria-pressed', String(active));
  }
  if (b.toggle) updateToggle();
  else el.innerHTML = `${b.label}${b.sub ? `<small>${b.sub}</small>` : ''}`;
  el.addEventListener('click', () => { unlockAudio(); b.onClick(); updateToggle(); });
  return el;
}

/** Targeta sobre l'escena. Cada variant és un material: paper, nota clavada, llibret, acta o rètol de fusta. */
function card(html: string, buttons: Btn[], variant: Variant = 'paper') {
  S.phase = S.phase === 'end' ? 'end' : 'card';
  swipe.enabled = false;
  hud.root.inert = true;
  scene?.showHand(null);
  scene?.showGuide(null);
  fx.clear();
  const cls = variant === 'board' ? 'card board' : `card paper ${variant}`;
  overlay.innerHTML = `<div class="${cls}">${html}${buttons.length ? '<div class="actions"></div>' : ''}</div>`;
  const actions = overlay.querySelector('.actions');
  for (const b of buttons) actions?.appendChild(button(b));
  overlay.hidden = false;
  overlay.scrollTop = 0;
  (overlay.querySelector('button.primary') as HTMLButtonElement | null)?.focus({ preventScroll: true });
}
function closeCard() {
  overlay.hidden = true;
  overlay.innerHTML = '';
  hud.root.inert = false;
}

const paramsAmbient = new URLSearchParams(location.search);
let condicions = ambient(paramsAmbient.get('hora') ?? store.get('vilanova-hora'),
  paramsAmbient.get('temps') ?? store.get('vilanova-temps'));
condicions.rebot = store.get('vilanova-rebot') !== '0';
let canviaTemps: ((a: Ambient) => void) | undefined;

function triaTemps() {
  const opcions = (valors: Record<string,string>, actiu: string) => Object.entries(valors)
    .map(([k,v]) => `<option value="${k}" ${k === actiu ? 'selected' : ''}>${v}</option>`).join('');
  plant(THROW_DISTANCE.infantil, Array(6).fill(true), 0);
  hud.root.hidden = true;
  scene.sync(field.pinStates(), [], null, field.down(), S.t);
  const focusInicial = scene.puntEnfocament.clone();
  const mostra = () => {
    const cam = scene.camera;
    const vertical = cam.aspect < 1;
    const vista = overlay.querySelector('select')!.value;
    cam.fov = vertical ? 56 : 40;
    cam.updateProjectionMatrix();
    scene.puntEnfocament.copy(focusInicial);
    if (vista === 'entrada') {
      scene.puntEnfocament.set(-.31, .2, 14.95);
      // Deixa el material per sobre del selector, també en mòbils apaïsats.
      const baix = !vertical && innerHeight <= 520;
      const distancia = vertical ? Math.max(1.85, 1.02 / cam.aspect) : baix ? 1.52 : 1.22;
      cam.position.set(-.31 + .8 * distancia, .2 + .66 * distancia, 14.95 - 1.15 * distancia);
      cam.lookAt(-.31, vertical ? -.25 : baix ? -.23 : -.04, 14.95);
    } else if (vista === 'xurreria') {
      cam.position.set(-1.6, 1.65, 2.2);
      cam.lookAt(-9.8, vertical ? .34 : 1.35, -2);
    } else if (vista === 'fons') {
      cam.position.set(.2, 1.55, 5);
      cam.lookAt(.95, vertical ? .1 : 1.6, -5);
    } else if (vista === 'passeig') {
      cam.position.set(-4.2, 1.62, 12.5);
      cam.lookAt(5, vertical ? .25 : 1.4, -2);
    } else {
      cam.position.set(.35, 1.64, 12.4);
      cam.lookAt(0, vertical ? -.35 : .8, -3);
    }
  };
  const tria = () => {
    const [, hora, temps] = Array.from(overlay.querySelectorAll('select'));
    return { ...ambient(hora.value, temps.value), rebot: ($('rebot') as HTMLInputElement).checked };
  };
  const sortir = (desa: boolean) => {
    if (desa) {
      condicions = tria();
      store.set('vilanova-rebot', condicions.rebot ? '1' : '0');
      store.set('vilanova-hora', condicions.hora);
      store.set('vilanova-temps', condicions.temps);
    }
    canviaTemps?.(condicions);
    overlay.classList.remove('ambient');
    removeEventListener('resize', mostra);
    scene.puntEnfocament.copy(focusInicial);
    scene.updateCamera('aim', undefined, 0, true);
    menu();
  };
  card(`<label class="vista-temps">Vilanova
    <select id="vista">${opcions({pista:'Pista',fons:'Pèrgola',xurreria:'Xurreria',passeig:'Passeig',entrada:'Entrada'},'pista')}</select></label>
    <div class="tria-temps"><label>Hora<select id="hora">${opcions(hores,condicions.hora)}</select></label>
    <label>Temps<select id="temps">${opcions(cels,condicions.temps)}</select></label></div>
    <label class="rebot"><input id="rebot" type="checkbox" ${condicions.rebot ? 'checked' : ''}> Llum reflectida pel sauló</label>`,
    [{label:'Aplica',primary:true,onClick:()=>sortir(true)}, {label:'Cancel·la',flat:true,onClick:()=>sortir(false)}]);
  overlay.classList.add('ambient');
  overlay.querySelectorAll('select').forEach(el => el.addEventListener('change', () => {
    if (el.id === 'vista') mostra();
    else canviaTemps?.(tria());
  }));
  $('rebot').addEventListener('change', () => canviaTemps?.(tria()));
  addEventListener('resize', mostra);
  mostra();
}

// ---------- Menú ----------
function controlsFeedback(flat = false): Btn[] {
  const disponible = vibracioDisponible();
  return [
    { label: 'So: silenciat', flat, onClick: commutaSo,
      toggle: { active: () => !silenciat(), activeLabel: 'So: activat' } },
    { label: disponible ? 'Vibració: desactivada' : 'Vibració: no disponible', flat, onClick: commutaVibracio,
      toggle: { active: vibracioActiva, activeLabel: 'Vibració: activada', disabled: !disponible } },
  ];
}

const etiquetaPunts = (n: number) => `${n} ${n === 1 ? 'punt' : 'punts'}`;
const etiquetaBitlles = (n: number) => `${n} ${n === 1 ? 'bitlla' : 'bitlles'}`;

function menu() {
  if (S.phase !== 'menu') aturaVibracio();
  S.phase = 'menu';
  hud.root.hidden = true;
  // Restes d'una lliçó deixada a mitges.
  S.ghost = null;
  hud.goal.hidden = true;
  hud.rack.classList.remove('point');
  const first = firstSkippedLesson();
  const done = first < 0 && store.get('tutorial-fet') === '1';
  const regles = store.get('regles-fet') === '1';
  const bestLegacy = Number(store.get('millor') ?? 0);
  const bestQuick = Number(store.get('millor-rapida') ?? 0);
  const bestDaily = Number(store.get('millor-diaria') ?? 0);
  const marques = bestQuick || bestDaily
    ? `${bestQuick ? `<p class="best">Millor partida ràpida: ${etiquetaPunts(bestQuick)}</p>` : ''}${bestDaily ? `<p class="best">Millor plantada del dia: ${etiquetaPunts(bestDaily)}</p>` : ''}`
    : bestLegacy ? `<p class="best">Millor partida: ${etiquetaPunts(bestLegacy)}</p>` : '';
  const avui = diariaGuardada(dailyDate());
  card(
    `<div class="board-sign wood"><h1 class="logo">Bitlla!</h1><div class="board-sub">Bitlles catalanes</div></div>
     <div class="board-paper paper">
       <p class="tagline">Tomba’n cinc i deixa’n una dreta.</p>
       <div class="actions" id="menu-actions"></div>
       ${marques}
     </div>`,
    [],
    'board',
  );
  const actions = $('menu-actions');
  const items: Btn[] = [
    {
      label: first >= 0 ? 'Continua el tutorial' : 'Aprèn a jugar',
      sub: first >= 0 ? `Des de «${LESSONS[first].title}»` : done ? 'Controls i mecàniques' : 'Comença per aquí: 7 lliçons curtes',
      primary: !done,
      onClick: () => startTutorial(Math.max(0, first)),
    },
    { label: 'Les regles del joc', sub: regles ? 'El reglament de les bitlles catalanes' : 'El reglament real, il·lustrat', onClick: () => showRegles(0) },
    { label: 'Partida ràpida', sub: '9 tirades a 9,5 m · Vent a partir de la 2a ronda', primary: done, onClick: () => startPartida('partida') },
    { label: 'Dos jugadors', sub: 'Per torns, passant-vos el mòbil', onClick: () => duel.demanaNoms() },
    { label: 'Plantada del dia', sub: avui ? `Avui: ${etiquetaPunts(partidaScore(avui.partida))} · nova d’aquí a ${fins(minutsFinsDema())}` : 'Un intent al dia, igual per a tothom', onClick: () => void startDaily() },
  ];
  if (new URLSearchParams(location.search).get('escenari') !== 'parc') {
    items.push({ label: 'Campanya de Vilanova', sub: 'Temporada ' + temporadaDe(camp.jornada) + ' · jornada ' + diaDe(camp.jornada) + '/' + TEMPORADA, onClick: jornada });
  }
  if (canviaTemps) items.push({label:'Hora i temps',sub:hores[condicions.hora]+' · '+cels[condicions.temps],onClick:triaTemps});
  items.push(...controlsFeedback(true));
  for (const b of items) actions.appendChild(button(b));
  if (potInstallar() && Number(store.get('partides') ?? 0) >= 1) {
    actions.appendChild(button({ label: 'Instal·la Bitlla!', sub: 'Pantalla completa i sense connexió', flat: true, onClick: () => void proposaInstallar(menu) }));
  }
}

// ---------- Pausa ----------
const botoPausa = $<HTMLButtonElement>('pausa');
botoPausa.addEventListener('pointerdown', (e) => e.stopPropagation()); // que no compti com a tirada
botoPausa.addEventListener('click', pausa);

/** Només mentre s'apunta: durant el vol i el resultat hi ha temporitzadors que canvien de pantalla. */
function pausa() {
  if (S.phase !== 'aim') return;
  targetaPausa();
}

function targetaPausa() {
  const sortir: Partial<Record<Mode, string>> = {
    partida: 'Perdràs aquesta partida',
    duel: 'Perdreu aquesta partida',
    daily: 'La pots reprendre avui mateix',
    tutorial: 'Hauràs de repetir la lliçó',
  };
  // La campanya no es pot deixar a mitges: sortir-ne serviria per esquivar l'aposta.
  const sub = sortir[S.mode];
  card(`<h2>Pausa</h2>${sub ? '' : '<p class="small">Acaba les tres tirades de la jornada per tornar al menú.</p>'}`, [
    { label: 'Continua', primary: true, onClick: () => { closeCard(); toAim(); } },
    ...controlsFeedback(),
    ...(sub ? [{ label: 'Surt al menú', sub, onClick: menu }] : []),
  ]);
}

// ---------- Instal·lació com a app ----------
/** Android: avís natiu. iPhone: instruccions per afegir-la a la pantalla d'inici. */
async function proposaInstallar(tornar: () => void) {
  const r = await installa();
  if (r !== null) return tornar();
  if (!esIOS()) return tornar();
  card(`<div class="step">Instal·la Bitlla!</div><h2>Afegeix-la a la pantalla d'inici</h2>
    <ol class="passos">
      <li>Toca el botó <b>Compartir</b> ${ICONA_COMPARTIR} de la barra del navegador.</li>
      <li>Tria <b>Afegeix a la pantalla d'inici</b>.</li>
      <li>Obre Bitlla! des de la icona nova: pantalla completa, sense barres i amb les partides desades.</li>
    </ol>`, [
    { label: 'Fet', primary: true, onClick: tornar },
    { label: 'Ara no', flat: true, onClick: () => { descarta(); tornar(); } },
  ], 'note');
}

/** Nota a l'acta: proposa instal·lar-la després d'haver jugat, com a molt un cop per setmana. */
function notaInstallar(): string {
  if (!tocaProposar()) return '';
  return `<div class="nota-installa" id="nota-installa"><p><b>Tens Bitlla! a mà?</b> Afegeix-la a la pantalla d'inici: s'obre a pantalla completa, funciona sense connexió i la plantada del dia t'hi espera cada matí.</p><div class="nota-botons"><span id="ni-si"></span><span id="ni-no"></span></div></div>`;
}
function lligaNotaInstallar(tornar: () => void) {
  if (!document.getElementById('nota-installa')) return;
  $('ni-si').appendChild(button({ label: esIOS() ? 'Com s\'hi afegeix?' : 'Instal·la', primary: true, onClick: () => void proposaInstallar(tornar) }));
  $('ni-no').appendChild(button({ label: 'Ara no', flat: true, onClick: () => { descarta(); $('nota-installa').remove(); } }));
}

// ---------- Les regles del joc (reglament) ----------
function bookHtml(head: string, body: string, page: number, total: number) {
  return `<div class="book-head"><span>Reglament de joc</span><span>${head}</span></div>
    <div class="book-body">${body}</div>
    <div class="book-foot"><span id="bk-prev"></span><div class="dots">${Array.from({ length: total }, (_, i) => `<i class="${i === page ? 'on' : ''}"></i>`).join('')}</div><span id="bk-next"></span></div>`;
}

function showRegles(page: number) {
  S.mode = 'regles';
  hud.root.hidden = true;
  const p = PAGINES[page];
  card(bookHtml(`pàg. ${page + 1} de ${PAGINES.length}`, `<h2>${p.title}</h2>${p.html}`, page, PAGINES.length), [], 'book');
  $('bk-prev').appendChild(button(page === 0 ? { label: 'Menú', onClick: menu } : { label: '‹ Enrere', onClick: () => showRegles(page - 1) }));
  $('bk-next').appendChild(button(page + 1 < PAGINES.length
    ? { label: 'Endavant ›', primary: true, onClick: () => showRegles(page + 1) }
    : { label: 'Posa\'t a prova', primary: true, onClick: () => startQuiz() }));
}

function startQuiz() {
  const qs = questionari((Math.random() * 2 ** 31) | 0);
  showPregunta(qs, 0, 0);
}

function showPregunta(qs: Pregunta[], i: number, encerts: number) {
  if (i >= qs.length) return quizDone(encerts, qs.length);
  const q = qs[i];
  card(bookHtml(`pregunta ${i + 1} de ${qs.length}`, `${q.html}<div class="tickets" id="tickets"></div><p class="why" id="why" hidden></p>`, i, qs.length), [], 'book');
  $('bk-prev').appendChild(button({ label: 'Llibret', onClick: () => showRegles(0) }));
  const tickets = $('tickets');
  let answered = false;
  q.options.forEach((o, k) => {
    const t = document.createElement('button');
    t.className = 'ticket';
    t.textContent = o;
    t.addEventListener('click', () => {
      if (answered) return;
      answered = true;
      const ok = k === q.correct;
      t.classList.add(ok ? 'ok' : 'ko');
      tickets.children[q.correct].classList.add('ok');
      const why = $('why');
      why.hidden = false;
      why.textContent = `${ok ? 'Correcte! ' : ''}${q.why}`;
      if (ok) { tocLlibret(); vibrate(15); } else vibrate([30, 40, 30]);
      $('bk-next').appendChild(button({ label: i + 1 < qs.length ? 'Següent ›' : 'Resultat ›', primary: true, onClick: () => showPregunta(qs, i + 1, encerts + (ok ? 1 : 0)) }));
    });
    tickets.appendChild(t);
  });
}

function quizDone(encerts: number, total: number) {
  const aprovat = encerts >= total - 1;
  if (aprovat) store.set('regles-fet', '1');
  card(`<div class="step">Les regles del joc</div>
    <div style="text-align:center;padding:10px 0"><span class="stamp ${aprovat ? 'green' : ''}">${aprovat ? 'Aprovat' : 'Torna-hi'}</span></div>
    <p style="text-align:center">${encerts} de ${total} respostes correctes.</p>
    <p class="small" style="text-align:center">${aprovat ? 'Ja saps com puntua una tirada de debò.' : 'Fes un cop d\'ull al llibret i torna-ho a provar.'}</p>`, [
    { label: aprovat ? 'Juga una partida' : 'Torna-hi', primary: true, onClick: () => (aprovat ? startPartida('partida') : startQuiz()) },
    { label: 'Llibret de regles', onClick: () => showRegles(0) },
    { label: 'Menú', flat: true, onClick: menu },
  ]);
}

// ---------- Tutorial ----------
const skippedLessons = readSkippedLessons(store.get('tutorial-pendent'));
const firstSkippedLesson = () => LESSONS.findIndex((_, i) => skippedLessons.has(i));

function saveSkippedLessons() {
  store.set('tutorial-pendent', [...skippedLessons].join(','));
}

function finishTutorial() {
  skippedLessons.clear();
  saveSkippedLessons();
  store.set('tutorial-fet', '1');
}

function startTutorial(i: number) {
  S.mode = 'tutorial';
  S.lesson = i;
  const L = LESSONS[i];
  if (!L) return tutorialDone();
  const step = `<div class="step">Aprèn a jugar · lliçó ${i + 1} de ${LESSONS.length}</div>`;
  if (L.explainOnly) {
    return card(`${step}<h2>${L.title}</h2>${triaArt()}<p>${L.intro}</p>`, [
      { label: 'Continua', primary: true, onClick: () => startTutorial(i + 1) },
      { label: 'Surt', flat: true, onClick: menu },
    ], 'note');
  }
  card(`${step}<h2>${L.title}</h2><p>${L.intro}</p><p class="goal-line">Objectiu: ${L.goal}</p>`, [
    { label: 'Som-hi', primary: true, onClick: () => { closeCard(); setupLesson(L); } },
    { label: 'Salta el tutorial', flat: true, onClick: () => { finishTutorial(); menu(); } },
  ], 'note');
}

function setupLesson(L: Lesson) {
  S.hand = [...L.bitllots];
  S.used = [];
  S.selected = 0;
  S.inputs = [];
  S.pubilla = L.pubilla;
  S.ghost = L.ghost ?? null;
  plant(L.distance, L.present, 0);
  S.startDown = field.down();
  hud.goal.textContent = L.goal;
  hud.goal.hidden = false;
  hud.tirada.textContent = `Lliçó ${S.lesson + 1} · ${L.title}`;
  hud.score.textContent = '–';
  hud.rack.classList.toggle('point', !!L.pointRack);
  toAim();
}

function lessonSettled() {
  const L = LESSONS[S.lesson];
  const down = field.down();
  const attempt = { down, startDown: S.startDown, pubilla: S.pubilla, inputs: S.inputs, kinds: S.used.map((i) => S.hand[i]) };
  const finished = S.used.length >= S.hand.length || down.every(Boolean) || L.oneShot
    || (L.pubilla !== null && down[L.pubilla]);
  if (L.check(attempt)) {
    if (skippedLessons.delete(S.lesson)) saveSkippedLessons();
    tocLlibret();
    vibrate([20, 40, 20]);
    S.phase = 'result';
    hud.rack.classList.remove('point');
    setTimeout(() => card(`<div style="text-align:center;padding:6px 0"><span class="stamp green">Fet!</span></div><h2>${L.success}</h2>`, [
      { label: S.lesson + 1 < LESSONS.length ? 'Següent lliçó' : 'Acaba', primary: true, onClick: () => startTutorial(S.lesson + 1) },
      { label: 'Repeteix', onClick: () => { closeCard(); setupLesson(L); } },
    ], 'note'), 700);
  } else if (finished) {
    S.phase = 'result';
    const feedback = typeof L.fail === 'function' ? L.fail(attempt) : L.fail;
    setTimeout(() => card(`<h2>Gairebé</h2><p>${feedback}</p>`, [
      { label: 'Torna-hi', primary: true, onClick: () => { closeCard(); setupLesson(L); } },
      { label: 'Salta aquesta lliçó', flat: true, onClick: () => {
        skippedLessons.add(S.lesson);
        saveSkippedLessons();
        startTutorial(S.lesson + 1);
      } },
    ], 'note'), 700);
  } else {
    toAim();
  }
}

function tutorialDone() {
  const first = firstSkippedLesson();
  if (first >= 0) {
    return card(`<h2>Fi del tutorial</h2><p>Has saltat alguna lliçó. Pots reprendre el tutorial a partir de «${LESSONS[first].title}».</p>`, [
      { label: 'Juga una partida', primary: true, onClick: () => startPartida('partida') },
      { label: 'Reprèn el tutorial', onClick: () => startTutorial(first) },
      { label: 'Menú', flat: true, onClick: menu },
    ], 'note');
  }
  finishTutorial();
  const regles = store.get('regles-fet') === '1';
  card(`<div style="text-align:center;padding:6px 0"><span class="stamp green">Après</span></div><h2>Ja saps jugar</h2>
    <p>Ja domines el llançament, la punteria, l'efecte i els bitllots.${regles ? '' : ' Si vols saber com es puntua de debò i per què val més deixar-ne una, llegeix les regles.'}</p>`, [
    { label: 'Juga una partida', primary: true, onClick: () => startPartida('partida') },
    ...(regles ? [] : [{ label: 'Les regles del joc', onClick: () => showRegles(0) }]),
    { label: 'Menú', flat: true, onClick: menu },
  ], 'note');
}

// ---------- Partida i plantada del dia ----------
const clauCampanya = 'campanya-vilanova';
let camp = recupera(store.get(clauCampanya));
let encarrec: TriaEncarrec = 'refusat';
/** Aquesta jornada es juga al camp federat (11,5 m). */
let campGran = false;
let usos: BitllotKind[] = [];

function desa(c: Campanya) {
  camp = c;
  store.set(clauCampanya, JSON.stringify(camp));
}

function cronica() {
  const entrades = camp.cronica.slice().reverse().map(text => {
    const p = document.createElement('p');
    p.className = 'small';
    p.textContent = text;
    return p.outerHTML;
  });
  card('<h2>Crònica de Vilanova</h2>' + entrades.join(''), [
    { label: camp.tancament ? 'Balanç de la temporada' : 'Jornada següent', primary: true, onClick: jornada },
    { label: 'Menú', flat: true, onClick: menu },
  ], 'acta');
}

const metres = (d: number) => String(d).replace('.', ',') + ' m';
const distanciaFederada = metres(THROW_DISTANCE.masculina);

function taller() {
  const { llenya } = previsio(camp);
  const items: Btn[] = [];
  if (!camp.pista && camp.caixa >= PREU_PISTA && camp.complerts >= ENCARRECS_PISTA) items.push({
    label: 'Camp federat · ' + PREU_PISTA + ' ptes', sub: 'Per sempre: premi més alt des de ' + distanciaFederada, primary: true,
    onClick: () => { desa(compra(camp, 'pista')); taller(); },
  });
  if (!camp.estoc && camp.caixa >= llenya) items.push({
    label: 'Estoca llenya · ' + llenya + ' ptes',
    sub: 'Cobreix la jornada següent', onClick: () => { desa(compra(camp, 'llenya')); taller(); },
  });
  for (const k of ALL_BITLLOTS) {
    if (camp.estat[k] < 100 && camp.caixa >= 3) items.push({
      label: 'Repara ' + BITLLOTS[k].name + ' · 3 ptes',
      onClick: () => { desa(compra(camp, k)); taller(); },
    });
  }
  const pista = camp.pista
    ? 'El camp federat (' + distanciaFederada + ') és teu.'
    : `Camp federat (${distanciaFederada}): ${PREU_PISTA} ptes i ${ENCARRECS_PISTA} encàrrecs complerts (en tens ${Math.min(camp.complerts, ENCARRECS_PISTA)}).`;
  card(`<h2>Taller · ${camp.caixa} ptes</h2>${camp.estoc ? "<p>Llenya reservada per a la jornada següent.</p>" : ""}
    ${camp.caixa < 0 ? '<p>Amb deute no pots comprar ni jugar al camp federat.</p>' : ''}
    <p class="small">${pista}</p>
    <p>${ALL_BITLLOTS.map(k => BITLLOTS[k].name + ' ' + camp.estat[k] + '%').join(' · ')}</p>
    <p class="small">Cada llançament resta 8 punts de conservació. Si fas servir un bitllot que comença la jornada per sota del 30%, perds la prima d’1 pta. El tir es manté igual.</p>`,
    [...items, { label: 'Torna', onClick: jornada }]);
}

function balancTemporada() {
  const t = camp.tancament!;
  const { titol, text } = veredicte(t);
  card(`<div class="step">Balanç de la temporada ${t.temporada}</div><h2>${titol}</h2>
    <p>${text}</p>
    <p>Encàrrecs complerts: ${t.fets} de ${t.encarrecs} acceptats, en ${t.jornades} jornades.<br>
    Ingressos ${t.ingressos} · Despeses ${t.despeses}<br>
    <b>Caixa ${t.caixa} ptes</b> · Camp federat: ${t.pista ? 'sí' : 'no'}</p>
    ${t.millor ? `<p>Millor jornada registrada: la ${t.millor.dia}, amb ${t.millor.punts} ${t.millor.punts === 1 ? 'punt' : 'punts'}.</p>` : ''}
    <p class="small">Pots continuar: conserves la caixa, el camp, els bitllots i els veïns.</p>`, [
    { label: 'Comença la temporada ' + (t.temporada + 1), primary: true, onClick: () => { desa(novaTemporada(camp)); jornada(); } },
    { label: 'Crònica', onClick: cronica },
    { label: 'Menú', flat: true, onClick: menu },
  ], 'acta');
}

function jornada() {
  if (camp.tancament) return balancTemporada();
  if (!potPistaGran(camp)) campGran = false;
  const { i, estacio, federat, distancia, objectiu, premi, especial, menjar, llenya, interes, pla } = previsio(camp, campGran);
  const v = camp.veins[i];
  const juga = (tria: TriaEncarrec) => {
    encarrec = tria;
    usos = [];
    startPartida('campanya', pla);
  };
  const dia = diaDe(camp.jornada);
  const deute = camp.caixa < 0
    ? `<p><b>Tens deute:</b> avui pagues ${INTERES} ptes d’interès. No pots comprar ni jugar al camp federat.</p>`
    : `<p class="small">Amb la caixa en negatiu: ${INTERES} ptes d’interès per jornada, sense compres ni camp federat.</p>`;
  card(`<div class="step">Vilanova · ${estacio} · T${temporadaDe(camp.jornada)} · Jornada ${dia}/${TEMPORADA}</div>
    <h2>${veins[i]} et demana un favor</h2>
    <p>«Quin repte tries? Tens tres tirades des de ${metres(distancia)}.»</p>
    <p class="small">Confiança ${v.confianca} (amb 60, més premi) · Temor ${v.temor} (amb ${TEMOR_ALT}, 8 punts més als reptes de punts)</p>
    <p>Caixa ${camp.caixa} ptes · Menjar ${menjar} · Llenya ${camp.reserva ? 'en reserva' : llenya}${interes ? ' · Interès ' + interes : ''}</p>
    ${deute}
    <p class="small">${pla.wind.slice(0, TIRADES_PER_RONDA).every(w => Math.abs(w) < 0.05) ? 'Calma' : 'Vent variable'} · Cobres ${JORNAL} + 1 per cada 4 punts + 1 de material si tots els bitllots que fas servir comencen al 30% o més. El desgast només afecta aquesta prima, mai el vol.${dia === TEMPORADA ? ' Última jornada: després, balanç.' : ''}</p>
    <p class="small">Tots dos reptes · Fet: confiança +12, temor −8. Fallat: confiança −10, temor +20${camp.jornada >= 3 ? ' i ho sap un altre veí' : ''}</p>`, [
    {
      label: `Accepta · ${objectiu} punts · +${premi} ptes o −${APOSTA}`,
      primary: true, onClick: () => juga('punts'),
    },
    { label: `Especial · +${especial.premi} ptes o −${APOSTA}`, sub: especial.text, onClick: () => juga('especial') },
    { label: 'Refusa i juga', sub: 'Sense aposta · confiança −4, temor −5', onClick: () => juga('refusat') },
    ...(potPistaGran(camp) ? [{
      label: federat ? 'Torna a la plaça' : 'Ves al camp federat',
      sub: federat ? metres(THROW_DISTANCE.infantil) + ': +3 als objectius de punts, −6 ptes de premi' : distanciaFederada + ': −3 als objectius de punts, +6 ptes de premi',
      onClick: () => { campGran = !campGran; jornada(); },
    }] : []),
    { label: 'Taller i llenya', sub: camp.pista ? undefined : 'Estalvia per al camp federat · ' + PREU_PISTA + ' ptes', onClick: taller },
    ...(camp.cronica.length ? [{ label: 'Crònica', onClick: cronica }] : []),
    { label: 'Menú', flat: true, onClick: menu },
  ]);
}

function startPartida(mode: 'partida' | 'campanya' | 'daily', plan?: DailyPlan) {
  S.mode = mode;
  S.plan = plan ?? quickPlan((Math.random() * 2 ** 31) | 0);
  S.partida = newPartida();
  S.log = [];
  S.tirada = 0;
  S.ghost = null;
  hud.goal.hidden = true;
  hud.rack.classList.remove('point');
  chooseBench();
}

// ---------- Plantada del dia: un intent per dia i rànquing ----------
const diariaKey = (date: string) => `diaria:${date}`;
function diariaGuardada(date: string): DiariaGuardada | null {
  return llegeixAcabada(store.get(diariaKey(date)));
}
/** Intent en curs de la plantada del dia: es desa a cada pas per poder-lo reprendre. */
let intent: Intent | null = null;
function apunta(canvi: (i: Intent) => Intent) {
  if (S.mode !== 'daily' || !intent) return;
  intent = canvi(intent);
  store.set(intentKey(intent.date), JSON.stringify(intent));
}
function jugador(): string {
  let id = store.get('jugador');
  if (!id) {
    id = (crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`).toLowerCase();
    store.set('jugador', id);
  }
  return id;
}
function fins(minuts: number) {
  const h = Math.floor(minuts / 60), m = minuts % 60;
  return h ? `${h} h ${m} min` : `${m} min`;
}

async function startDaily() {
  // La data i la llavor es calculen igual al client i al servidor; el servidor mana si respon.
  let date = dailyDate();
  try {
    const r = await fetch('/api/daily');
    if (r.ok) { const j = (await r.json()) as { date: string }; date = j.date; }
  } catch { /* sense xarxa: data local */ }
  if (!document.getElementById('menu-actions')) return; // ja s'ha obert (doble toc) o s'ha triat una altra cosa
  S.dailyDate = date;
  const ja = diariaGuardada(date);
  if (ja) { S.mode = 'daily'; S.partida = ja.partida; S.log = ja.log; return showActa(ja); }
  reprenDiaria(llegeixIntent(store.get(intentKey(date)), date) ?? nouIntent(date));
}

/** Comença l'intent del dia o el reprèn on era, també a mitja tirada. */
function reprenDiaria(i: Intent) {
  intent = i;
  S.mode = 'daily';
  S.plan = dailyPlan(i.date);
  S.log = [...i.log];
  S.partida = partidaDe(i.date, i.log);
  S.tirada = i.log.length;
  S.ghost = null;
  hud.goal.hidden = true;
  hud.rack.classList.remove('point');
  if (S.tirada >= TOTAL_TIRADES) { hud.root.hidden = true; return endPartida(); }
  if (!i.hand) return chooseBench();
  S.hand = [...i.hand];
  closeCard();
  startTirada();
  if (!i.inputs.length) return;
  // Els bitllots ja llançats no es repeteixen: es tornen a simular i la tirada continua.
  repeteix(field, i);
  for (const k of i.used) scene.addClub(BITLLOTS[S.hand[k]].color);
  S.used = [...i.used];
  S.inputs = [...i.inputs];
  S.phase = 'flight';
  S.clubWasAir = false;
  swipe.enabled = false;
  botoPausa.disabled = true;
  hud.hint.hidden = true;
  scene.showHand(null);
  scene.sync(field.pinStates(), field.clubStates(), S.pubilla, field.down(), S.t, false);
  renderRack();
  renderPins();
  tiradaSettled();
}

/** Demana l'àlies (un sol cop) i envia la partida al rànquing sense bloquejar l'acta local. */
async function enviaDiaria(g: DiariaGuardada, record = false) {
  const alies = store.get('alies');
  if (!alies) return demanaAlies(g, record);
  g.estat = 'enviant';
  showActa(g, record);
  try {
    const r = await fetch('/api/daily/score', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ date: S.dailyDate, player: jugador(), name: alies, tirades: g.log }),
    });
    if (r.ok) {
      const j = (await r.json()) as { rank: number; count: number };
      Object.assign(g, { enviada: true, estat: 'enviada', rank: j.rank, count: j.count });
    } else if (r.status === 409) {
      g.estat = 'caducada';
    } else {
      g.estat = 'error';
    }
  } catch {
    g.estat = 'error';
  }
  store.set(diariaKey(S.dailyDate), JSON.stringify(g));
  if (S.mode === 'daily' && S.phase === 'end' && document.getElementById('throw-detail')) showActa(g, record);
}

function demanaAlies(g: DiariaGuardada, record = false) {
  card(`<div class="step">Rànquing de la plantada del dia</div><h2>Com et diem?</h2>
    <p class="small">El teu àlies sortirà al rànquing. Només el demanem una vegada.</p>
    <label class="field"><span>Àlies</span><input id="alies" maxlength="20" autocomplete="nickname" placeholder="p. ex. Pere de Vilanova"></label>
    <p class="small" id="alies-err" hidden>Ha de tenir entre 2 i 20 lletres.</p>`, [
    { label: 'Envia al rànquing', primary: true, onClick: () => {
      const n = netejaAlies(($('alies') as HTMLInputElement).value);
      if (!n) { $('alies-err').hidden = false; return; }
      store.set('alies', n);
      void enviaDiaria(g, record);
    } },
    { label: 'Ara no', flat: true, onClick: () => {
      g.estat = 'ajornada';
      store.set(diariaKey(S.dailyDate), JSON.stringify(g));
      showActa(g, record);
    } },
  ], 'paper');
  setTimeout(() => ($('alies') as HTMLInputElement | null)?.focus(), 50);
}

async function showRanking() {
  card(`<div class="slate-head">Rànquing · ${S.dailyDate}</div><div class="slate-list" id="rank-list"><p>Carregant…</p></div>`, [
    { label: 'Tanca', onClick: () => { const g = diariaGuardada(S.dailyDate); if (g) showActa(g); else menu(); } },
  ], 'pissarra');
  const list = $('rank-list');
  try {
    const r = await fetch(`/api/daily/ranking?player=${encodeURIComponent(jugador())}`);
    if (!r.ok) throw new Error(String(r.status));
    const j = (await r.json()) as { count: number; top: { name: string; total: number; bitlles: number }[]; me: { rank: number; total: number } | null };
    const alies = store.get('alies');
    list.innerHTML = j.top.length
      ? `<ol>${j.top.map((t, i) => `<li class="${t.name === alies && j.me && j.me.rank === i + 1 ? 'me' : ''}"><span class="pos">${i + 1}</span><span class="nom">${t.name.replace(/[&<>]/g, '')}</span><span class="pts">${t.total}</span></li>`).join('')}</ol>
         <p class="peu">${j.count} ${j.count === 1 ? 'jugador' : 'jugadors'} avui${j.me && j.me.rank > 20 ? ` · tu ets el ${ordinal(j.me.rank)} amb ${j.me.total}` : ''}</p>`
      : '<p>Encara no hi ha ningú. Sigues el primer!</p>';
  } catch {
    list.innerHTML = '<p>El rànquing no està disponible ara mateix.</p>';
  }
}

function quickWindLabel(wind: number) {
  const strength = (Math.abs(wind) * 10).toFixed(1).replace('.', ',');
  return `Vent ${wind > 0 ? '→' : '←'} ${strength}`;
}

/** Tria 3 de 4: a l'inici de cada ronda, el jugador deixa un bitllot a la banqueta. */
function chooseBench(fet?: (banqueta: BitllotKind) => void) {
  const ronda = rondaOf(S.tirada) + 1;
  const items = ALL_BITLLOTS.map((k) => {
    const b = BITLLOTS[k];
    return `<button class="bitllot-pick" data-k="${k}">${clubIcon(k, 96)}<b>${b.name}</b><span>${b.hint}${S.mode === 'campanya' ? ' · ' + camp.estat[k] + '%' : ''}</span></button>`;
  }).join('');
  const wind = S.plan.wind[S.tirada];
  const forecast = S.mode !== 'partida' ? '' : !wind
    ? ' Primera ronda en calma. Després bufarà vent lateral.'
    : ` ${quickWindLabel(wind)} tota la ronda. Com més bufa, més es desvia el bitllot. La guia no inclou el vent.`;
  card(`<div class="step">${S.mode === 'campanya' ? 'Vilanova · Jornada ' + camp.jornada : 'Ronda ' + ronda + ' de 3'}</div><h2>Quin deixes a la banqueta?</h2><p class="small">Portes 4 bitllots i en llances 3.${forecast}${S.mode === 'campanya' ? ' Per sota del 30% perds la prima si el llances.' : ''}</p><div class="picks">${items}</div>`, [], 'note');
  overlay.querySelectorAll<HTMLButtonElement>('.bitllot-pick').forEach((b) => b.addEventListener('click', () => {
    unlockAudio();
    const bench = b.dataset.k as BitllotKind;
    S.hand = ALL_BITLLOTS.filter((k) => k !== bench);
    apunta((i) => ambMa(i, S.hand));
    closeCard();
    if (fet) fet(bench);
    else startTirada();
  }));
}

function startTirada() {
  S.used = [];
  S.selected = 0;
  S.inputs = [];
  S.pubilla = S.plan.pubilles[S.tirada];
  const distancia = S.mode === 'campanya' ? previsio(camp, campGran).distancia : THROW_DISTANCE.infantil;
  plant(distancia, [true, true, true, true, true, true], S.plan.wind[S.tirada]);
  S.startDown = field.down();
  hud.tirada.textContent = `Tirada ${S.tirada + 1}/${TOTAL_TIRADES} · Ronda ${rondaOf(S.tirada) + 1}`;
  if (S.mode === 'campanya') hud.tirada.textContent = 'Tirada ' + (S.tirada + 1) + '/3 · J' + camp.jornada;
  hud.score.textContent = String(partidaScore(S.partida));
  toAim();
}

function tiradaSettled() {
  const down = field.down();
  if (!tiradaOver(down, S.used.length)) return toAim();
  const r = scoreTirada(down, S.pubilla, S.used.length, S.partida.nextMultiplier);
  S.partida = pushResult(S.partida, r);
  S.log.push({ down: [...down], used: S.used.length });
  apunta((i) => ambTirada(i, S.log[S.log.length - 1]));
  S.phase = 'result';
  hud.goal.hidden = true;
  const resposta = showResult(r);
  if (S.mode === 'duel') return duel.anota(r);
  hud.score.textContent = String(partidaScore(S.partida));
  setTimeout(() => {
    hud.toast.className = 'toast';
    S.tirada++;
    if (S.mode === 'campanya' && S.tirada >= TIRADES_PER_RONDA) {
      S.phase = 'end';
      hud.root.hidden = true;
      if (!resposta && progresEncarrec(previsio(camp, campGran), encarrec, S.partida).fet) aplaudiments();
      desa(balancPartida(camp, encarrec, S.partida, usos, campGran));
      return cronica();
    }
    if (S.tirada >= TOTAL_TIRADES) return endPartida();
    if (S.tirada % TIRADES_PER_RONDA === 0) chooseBench();
    else startTirada();
  }, 2000);
}

function showResult(r: TiradaResult) {
  const big = r.label === 'bitlla' || r.label === 'bitlla d\'or';
  const title = r.label === 'bitlla d\'or' ? 'Bitlla d’or!' : r.label === 'bitlla' ? 'Bitlla!' : r.label === 'llenya' ? 'Llenya' : r.knocked === 0 ? 'Res' : etiquetaBitlles(r.knocked);
  const hasNext = S.tirada + 1 < (S.mode === 'campanya' ? TIRADES_PER_RONDA : TOTAL_TIRADES);
  const extra = breakdown(r, hasNext);
  hud.toast.innerHTML = `<b>${title} · +${r.total}</b>${extra ? `<small>${extra}</small>` : ''}`;
  hud.toast.className = `toast show ${big ? 'big' : ''}`;
  const resposta = celebracio(r, placa, tensio.activat);
  if (resposta === 'aplaudiments') aplaudiments();
  else if (resposta === 'cheer') cheer(r.bitllaOr);
  if (big) vibrate(placa ? (r.bitllaOr ? [24, 55, 36] : 24) : [30, 60, 30, 60, 60]);
  return resposta;
}

function endPartida() {
  S.phase = 'end';
  comptaPartida();
  const total = partidaScore(S.partida);
  const key = S.mode === 'daily' ? 'millor-diaria' : 'millor-rapida';
  const best = Number(store.get(key) ?? 0);
  const record = total > best && best > 0;
  if (total > best) store.set(key, String(total));
  if (S.mode === 'daily') {
    // Un sol intent per dia: es desa abans d'enviar-la.
    const g: DiariaGuardada = { partida: S.partida, log: S.log };
    store.set(diariaKey(S.dailyDate), JSON.stringify(g));
    return void enviaDiaria(g, record);
  }
  showActa(null, record);
}

/** Acta de la partida en curs (o de la plantada del dia ja jugada). */
function showActa(g: DiariaGuardada | null, record = false) {
  S.phase = 'end';
  hud.root.hidden = true;
  const daily = S.mode === 'daily';
  const p = S.partida;
  const total = partidaScore(p);
  const text = shareText(p, daily ? `Bitlla! ${S.dailyDate}` : 'Bitlla!') + (daily && g?.rank ? `\n${ordinal(g.rank)} de ${g.count}` : '');
  const bitlles = p.results.filter((r) => r.knocked === 5).length;
  const cell = (i: number, r?: TiradaResult) => r
    ? `<button type="button" aria-pressed="false" aria-label="Tirada ${i + 1}, ${etiquetaPunts(r.total)}" data-throw="${i}" class="cell ${r.knocked === 5 ? 'bitlla' : ''}">${r.total}<small>${r.label === 'bitlla d\'or' ? 'or' : r.label === 'bitlla' ? 'bitlla' : r.label === 'llenya' ? 'llenya' : `${r.knocked} tomb.`}</small></button>`
    : '<div class="cell"></div>';
  const rows = [0, 1, 2].map((rd) => `<div class="rh">Ronda ${rd + 1}</div>${[0, 1, 2].map((t) => cell(rd * 3 + t, p.results[rd * 3 + t])).join('')}`).join('');
  const destacat = destacatPartida(p);
  const best = Number(store.get(daily ? 'millor-diaria' : 'millor-rapida') ?? 0);
  const enviament = estatEnviamentDiaria(g);
  const posicio = g?.enviada && g.rank
    ? `<p class="posicio">${ordinal(g.rank)} de ${g.count} avui</p>`
    : enviament.text ? `<p class="${enviament.classe}">${enviament.text}</p>` : '';
  const estat = daily
    ? `<p class="small">${diariaGuardada(S.dailyDate) ? 'Resultat desat avui' : 'Plantada completada · No s’ha pogut desar al dispositiu'}</p>${posicio}`
    : '';
  const dema = daily ? `<p class="small">Nova plantada d’aquí a ${fins(minutsFinsDema())}.</p>` : '';
  const comparteix = typeof navigator.share === 'function';
  const buttons: Btn[] = [
    { label: 'Copia el resultat', primary: !comparteix, onClick: () => {
      const status = $('copy-status'), preview = $('share-text');
      const manual = () => {
        if (!preview.isConnected) return;
        preview.hidden = false;
        const sel = getSelection(), range = document.createRange();
        range.selectNodeContents(preview);
        sel?.removeAllRanges();
        sel?.addRange(range);
        status.textContent = 'Copia el text seleccionat';
      };
      if (!navigator.clipboard) return manual();
      void navigator.clipboard.writeText(text).then(() => { status.textContent = 'Resultat copiat'; }, manual);
    } },
  ];
  // Menú natiu del mòbil. Cancel·lar-lo no és cap error; si falla, es copia com sempre.
  const copia = buttons[0].onClick;
  if (comparteix) buttons.unshift({ label: 'Comparteix el resultat', primary: true, onClick: () => {
    navigator.share({ text }).catch((e: unknown) => { if ((e as Error)?.name !== 'AbortError') copia(); });
  } });
  if (daily) {
    buttons.push({ label: 'Rànquing del dia', onClick: () => void showRanking() });
    if (g && enviament.potEnviar) buttons.push({ label: store.get('alies') && g.estat === 'error' ? 'Torna a enviar' : 'Envia al rànquing', onClick: () => void enviaDiaria(g, record) });
  } else buttons.push({ label: 'Torna a jugar', onClick: () => startPartida('partida') });
  buttons.push({ label: 'Menú', flat: true, onClick: menu });
  card(`<div class="acta-head"><span>Acta</span><span>${daily ? S.dailyDate : 'Partida ràpida'}</span></div>
    <div class="acta-grid">${rows}</div>
    <div id="throw-detail" class="throw-detail" aria-live="polite">Toca una tirada per veure com puntua.</div>
    ${destacat ? `<p><b>${destacat}</b></p>` : ''}
    <div class="acta-total"><div><p class="small">${etiquetaBitlles(bitlles)} de 9 tirades</p>
    ${best ? `<p class="small">Millor ${daily ? 'plantada del dia' : 'partida ràpida'}: ${etiquetaPunts(best)}</p>` : ''}
    ${estat}${record ? '<span class="stamp gold" style="font-size:20px;margin-top:6px">Rècord</span>' : ''}</div><span class="num">${total}</span></div>
    ${dema}
    <span id="copy-status" role="status"></span><pre hidden class="share" id="share-text">${text}</pre>
    ${notaInstallar()}`, buttons, 'acta');
  const cells = overlay.querySelectorAll<HTMLButtonElement>('[data-throw]');
  cells.forEach((cell) => cell.addEventListener('click', () => {
    const i = Number(cell.dataset.throw);
    const r = p.results[i];
    cells.forEach((b) => b.setAttribute('aria-pressed', String(b === cell)));
    const bonus = r.multiplier > 1 ? ' × ' + String(r.multiplier).replace('.', ',') : '';
    const or = r.bitllaOr ? ' × 2' : '';
    const punts = r.total === 1 ? 'punt' : 'punts';
    const calcul = bonus || or ? r.base + or + bonus + (r.base * (r.bitllaOr ? 2 : 1) * r.multiplier === r.total ? ' = ' : ' ≈ ') : '';
    const detall = bonus ? 'Estalvi de la tirada anterior' : `${r.bitllotsUsed} ${r.bitllotsUsed === 1 ? 'bitllot' : 'bitllots'}`;
    const premi = or ? 'Bitlla d’or · ' : '';
    $('throw-detail').textContent = `Tirada ${i + 1} · ${detall}\n${premi}${calcul}${r.total} ${punts}`;
  }));
  lligaNotaInstallar(() => showActa(g, record));
}

// ---------- Dos jugadors (per torns) ----------
const duel = creaDuel({ S, card, chooseBench, startTirada, menu });

// ---------- Tirada (comú) ----------
function plant(distance: number, present: boolean[], wind: number) {
  field?.free();
  field = new Field(distance);
  field.wind = wind;
  field.plant(present);
  scene.setDistance(distance);
  scene.plant(present);
  scene.updateCamera('aim', undefined, 0, true);
  hud.root.hidden = false;
  hud.root.classList.toggle('duel', S.mode === 'duel');
  hud.wind.hidden = Math.abs(wind) < 0.05;
  hud.wind.textContent = S.mode === 'partida' ? quickWindLabel(wind)
    : wind > 0 ? `Vent → ${(wind * 10).toFixed(0)}` : `← ${(-wind * 10).toFixed(0)} Vent`;
  if (!hud.wind.hidden) hud.wind.textContent += ' · Guia sense vent';
  renderPins();
}

function toAim() {
  hud.root.classList.remove('aiming');
  S.phase = 'aim';
  swipe.enabled = true;
  botoPausa.disabled = false;
  const next = S.hand.findIndex((_, i) => !S.used.includes(i));
  if (S.used.includes(S.selected) || S.selected < 0) S.selected = next;
  const coach = feel === 'ofici' && S.mode !== 'tutorial';
  fx.previous = coach ? S.inputs.at(-1)?.power : undefined;
  hud.hint.textContent = coach && S.used.length
    ? nextTarget(field.down(), S.pubilla)
    : 'Arrossega cap amunt i deixa anar';
  if (S.mode === 'campanya') {
    hud.goal.hidden = encarrec === 'refusat';
    if (!hud.goal.hidden) {
      const { detall, fet, fallit } = progresEncarrec(previsio(camp, campGran), encarrec, S.partida);
      hud.goal.textContent = (fet ? 'Assolit · ' : fallit ? 'Fallit · ' : '') + detall;
    }
  }

  hud.hint.hidden = false;
  hud.readout.hidden = true;
  const m = S.mode === 'tutorial' ? 1 : S.partida.nextMultiplier;
  hud.mult.hidden = m <= 1;
  hud.mult.textContent = formatMult(m);
  scene.showGuide(null);
  renderRack();
  renderPins();
  maIdle();
}

function renderRack() {
  hud.rack.innerHTML = '';
  S.hand.forEach((k, i) => {
    const b = BITLLOTS[k];
    const el = document.createElement('button');
    el.className = `club ${S.used.includes(i) ? 'used' : ''} ${i === S.selected ? 'sel' : ''}`;
    const estat = S.mode === 'campanya' ? `${camp.estat[k]}%` : '';
    el.innerHTML = `${clubIcon(k, 52)}<span>${b.name}</span>${estat ? `<small>${estat}</small>` : ''}`;
    el.setAttribute('aria-label', `Bitllot ${b.name}${estat ? ', ' + estat : ''}${S.used.includes(i) ? ', ja llançat' : ''}`);
    el.disabled = S.used.includes(i) || S.phase !== 'aim';
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (swipe.isActive) return;
      S.selected = i;
      renderRack();
      maIdle();
    });
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    hud.rack.appendChild(el);
  });
}

function marcaTrajectoria(toca?: boolean[]) {
  PIN_LAYOUT.forEach((_, i) => hud.pins.children[i]?.classList.toggle('en-cami', !!toca?.[i]));
}

function renderPins() {
  const down = field.down();
  hud.pins.innerHTML = down.map((d, i) => `<i class="${d ? 'down' : ''} ${i === S.pubilla ? 'pub' : ''}"></i>`).join('');
}

/** Franja de força que arriba a tombar bitlles, per a la punteria i l'efecte actuals. */
function franjaBona(g: ThrowInput, spec: (typeof BITLLOTS)[BitllotKind]): [number, number] | null {
  let lo = -1, hi = -1;
  for (let k = 0; k <= 40; k++) {
    const p = k / 40;
    if (zonaDeCaiguda(launchFromInput({ ...g, power: p }, field.distance, spec)) === 'be') { if (lo < 0) lo = p; hi = p; }
  }
  return lo < 0 ? null : [lo, hi];
}

function maIdle() {
  const spec = BITLLOTS[S.hand[S.selected]];
  if (spec) scene.showHand({ nx: 0, ny: -0.5, aim: 0, spin: 0, power: 0, color: spec.color });
}

function maAlDit(pt: Pt, g: ThrowInput) {
  const { color } = BITLLOTS[S.hand[S.selected]];
  const nx = (pt.x / stage.clientWidth) * 2 - 1;
  const ny = 1 - (pt.y / stage.clientHeight) * 2;
  scene.showHand({ nx, ny, aim: g.aim, spin: g.spin, power: g.power, color });
}

swipe.onStart = (pt) => {
  if (S.phase !== 'aim') return;
  hud.root.classList.add('aiming');
  hud.hint.hidden = true;
  hud.readout.hidden = true;
  hud.ghost.hidden = true;
  maAlDit(pt, { aim: 0, spin: 0, power: 0 });
};

swipe.onMove = (g, path) => {
  if (S.phase !== 'aim') return;
  const spec = BITLLOTS[S.hand[S.selected]];
  maAlDit(path[path.length - 1], g);
  if (!g.valid) { marcaTrajectoria(); scene.showGuide(null); fx.update(path, 'curt', 0, g.power, null); return; }
  const pred = field.guia(g, spec);
  marcaTrajectoria(pred.toca);
  scene.showGuide(pred);
  fx.update(path, pred.zona, g.spin, g.power, franjaBona(g, spec));
  // Vibració suau a cada esglaó de força i una mica més forta en entrar a la zona bona.
  const esglao = Math.floor(g.power * 10);
  if (pred.zona === 'be' && gest.zona !== 'be') vibrate(16);
  else if (!placa && gest.esglao >= 0 && esglao !== gest.esglao) vibrate(4);
  gest.esglao = esglao;
  gest.zona = pred.zona;
};
swipe.onCancel = () => {
  hud.root.classList.remove('aiming');
  marcaTrajectoria();
  scene.showGuide(null);
  fx.clear();
  gest.esglao = -1;
  gest.zona = '';
  hud.readout.hidden = true;
  if (S.phase === 'aim') {
    maIdle();
    hud.hint.hidden = false;
    hud.ghost.hidden = !S.ghost;
  }
};
swipe.onRelease = (input) => {
  if (S.phase !== 'aim') return;
  S.ghost = null;
  unlockAudio();
  const spec = BITLLOTS[S.hand[S.selected]];
  marcaTrajectoria();
  apunta((i) => ambLlancament(i, S.selected, input)); // abans de volar: recarregar no el repeteix
  const guide = field.guia(input, spec);
  field.throwClub(input, spec);
  llancament(input.power);
  scene.addClub(spec.color);
  if (S.mode === 'campanya') usos.push(S.hand[S.selected]);
  S.used.push(S.selected);
  S.inputs.push(input);
  S.phase = 'flight';
  S.acc = 0;
  attacks = new WoodAttacks(field.pins);
  S.slowBudget = movimentReduit.matches || placa ? 0 : 0.45;
  S.timeScale = 1;
  tensio = new Tentineig();
  S.clubWasAir = true;
  swipe.enabled = false;
  botoPausa.disabled = true;
  // La guia queda atenuada durant el vol per comparar-la amb la traça real.
  scene.showGuide(guide, true);
  scene.showHand(null);
  fx.release();
  gest.esglao = -1; gest.zona = '';
  hud.readout.hidden = true;
  hud.hint.hidden = true;
  renderRack();
  vibrate(12);
};

// ---------- Il·lustracions del tutorial ----------
function triaArt() {
  return `<div class="picks">${ALL_BITLLOTS.map((k) => `<div class="bitllot-pick static">${clubIcon(k, 84)}<b>${BITLLOTS[k].name}</b><span>${BITLLOTS[k].hint}</span></div>`).join('')}</div>`;
}
// ---------- Bucle ----------
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  S.t += dt;
  const w = stage.clientWidth, h = stage.clientHeight;

  if (field && (S.phase === 'flight' || S.phase === 'aim' || S.phase === 'result')) {
    const lesson = S.mode === 'tutorial' ? LESSONS[S.lesson]?.id : null;
    const permetSuspens = !placa && !movimentReduit.matches && S.phase === 'flight'
      && (lesson === null || lesson === 'deixan-una' || lesson === 'pubilla');
    if (!permetSuspens) S.timeScale = 1;
    // El recompte queda fix mentre apuntem o mostrem el resultat.
    if (S.phase === 'flight') S.acc += dt * S.timeScale;
    let n = 0;
    while (S.phase === 'flight' && S.acc >= STEP && n < 10 && !field.settled()) {
      field.step();
      const pulse = attacks.step(field, knock);
      if (pulse) vibrate(pulse);
      S.acc -= STEP;
      n++;
    }

    const ps = field.pinStates();
    const clubs = field.clubStates();
    const club = clubs[clubs.length - 1];
    const live = field.clubs[field.clubs.length - 1];
    if (live && S.clubWasAir && !live.airborne) {
      S.clubWasAir = false;
      caiguda(S.inputs[S.inputs.length - 1].power);
    }

    const down = field.down();
    scene.sync(ps, clubs, S.pubilla, down, S.t);
    const tilts = field.tilts();
    const suspens = permetSuspens && !field.settled() ? tensio.actualitza(tilts, field.pins.map(pin => {
      if (!pin || pin.isSleeping()) return 0;
      const w = pin.angvel();
      return Math.hypot(w.x, w.z);
    }), field.time, { down, pubilla: S.pubilla, used: S.used.length, multiplier: S.partida.nextMultiplier }) : null;

    // El mateix fotograma decideix el pla, el transportador i la velocitat del pas següent.
    if (suspens?.llindar && S.slowBudget > 0) {
      S.timeScale += (0.55 - S.timeScale) * Math.min(1, dt * 10);
      S.slowBudget -= dt;
    } else S.timeScale = 1;
    if (suspens?.batec) {
      batec(suspens.intensitat);
      vibrate(12);
    }
    const detall = suspens?.detall ? ps[suspens.index] : null;
    const camMode = S.phase === 'aim' ? 'aim' : !detall && club && club.z > 2.2 ? 'follow' : 'pins';
    scene.updateCamera(movimentReduit.matches ? 'aim' : camMode, club, dt, false, detall, placa);

    // Transportador.
    if (suspens?.llindar && ps[suspens.index]) {
      const p = ps[suspens.index]!;
      const sp = scene.project(p.x, 0.12, p.z, w, h);
      hud.prot.hidden = false;
      hud.prot.style.transform = `translate(${sp.x - 50}px, ${sp.y - 90}px)`;
      const a = tilts[suspens.index];
      hud.prot.innerHTML = `<svg viewBox="0 0 100 100"><path d="M50 90 L50 20" stroke="#fff" stroke-width="1.5" opacity=".5"/><path d="M50 90 L99.5 40.5" stroke="var(--gold)" stroke-width="2" stroke-dasharray="4 3"/><path d="M50 90 L${50 + 70 * Math.sin((a * Math.PI) / 180)} ${90 - 70 * Math.cos((a * Math.PI) / 180)}" stroke="${a > 45 ? 'var(--danger)' : '#fff'}" stroke-width="4" stroke-linecap="round"/></svg><b>${formatAngle(a)}</b>`;
    } else hud.prot.hidden = true;

    if (S.phase === 'flight' && field.settled()) {
      renderPins();
      if (S.mode === 'tutorial') lessonSettled(); else tiradaSettled();
    }
  }

  // Mà fantasma (tutorial).
  if (S.ghost && S.phase === 'aim' && !swipe.isActive) {
    const g = ghostPos(S.ghost, movimentReduit.matches ? 0.75 : S.t, w, h);
    hud.ghost.hidden = false;
    hud.ghost.style.transform = `translate(${g.x - 22}px, ${g.y - 22}px)`;
    hud.ghost.style.opacity = String(g.o);
  } else hud.ghost.hidden = true;

  fx.draw(dt);
  scene.render(dt);
  requestAnimationFrame(frame);
}

// ---------- Comptador de FPS (?fps) per provar el rendiment en mòbils reals ----------
function startFps() {
  const el = document.createElement('div');
  el.className = 'fps';
  stage.appendChild(el);
  let frames = 0, t0 = performance.now(), worst = 0, prev = t0;
  const tick = (now: number) => {
    frames++;
    worst = Math.max(worst, now - prev);
    prev = now;
    if (now - t0 > 1000) {
      el.textContent = `${Math.round((frames * 1000) / (now - t0))} fps · pitjor ${worst.toFixed(0)} ms · ${scene.renderer.info.render.calls} crides${scene.post ? ` · escala ${scene.post.escala}` : ''}`;
      frames = 0; t0 = now; worst = 0;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// ---------- Arrencada ----------
async function boot() {
  iniciaInstallacio(() => { if (S.phase === 'menu') menu(); });
  await initPhysics();
  scene = new GameScene(canvas);
  // Estètica única: realisme. ?q=baixa per a mòbils modestos (sense postprocessat, ombres i còdols reduïts).
  const params0 = new URLSearchParams(location.search);
  // `?proves`: només per a proves automàtiques (render per programari); no carrega el realisme. No és una opció de joc.
  if (!params0.has('proves')) {
    $('loading').textContent = 'Carregant la plaça…';
    const { applyRealisme } = await import('./game/look-realisme');
    const escenari = params0.get('escenari') === 'parc' ? 'parc' : 'vilanova';
    canviaTemps = await applyRealisme(scene, params0.get('q') === 'baixa' ? 'baixa' : 'alta', escenari, Number(params0.get('escala')) || undefined);
    canviaTemps?.(condicions);
  }
  if (params0.has('fps')) startFps();
  const resize = () => { scene.resize(stage.clientWidth, stage.clientHeight); fx.resize(stage.clientWidth, stage.clientHeight); };
  addEventListener('resize', resize);
  resize();
  plant(distanceFor(), [true, true, true, true, true, true], 0);
  hud.root.hidden = true;
  $('loading').remove();
  if (params0.get('escenari') !== 'parc' && (params0.get('hud') === '0' || params0.has('cam'))) {
    return (await import('./game/vistes')).vistes(scene, params0.get('cam'));
  }
  requestAnimationFrame(frame);
  const params = new URLSearchParams(location.search);
  if (params.has('tutorial')) startTutorial(Number(params.get('tutorial')) || 0);
  else menu();
  (window as unknown as { __bitlla: unknown }).__bitlla = { S, field: () => field, swipe, scene: () => scene, endPartida, showActa };
}
void boot();
