import { breakdown, feelMode, nextTarget, WoodAttacks } from './game/feel';
import { ambient, cels, hores, type Ambient } from './game/temps';
import {
  APOSTA, balanc, compra, diaDe, ENCARRECS_PISTA, INTERES, JORNAL, novaTemporada, potPistaGran, PREU_PISTA, previsio,
  recupera, TEMOR_ALT, TEMPORADA, temporadaDe, veins, veredicte, type Campanya,
} from './game/campanya';
import './style.css';
import { bitllesEnCami, Field, initPhysics, launchFromInput, prediuTrajectoria, STEP, zonaDeCaiguda, type ThrowInput } from './game/physics';
import { GestFx } from './game/gest-fx';
import { GameScene } from './game/scene';
import { creaDuel } from './duel-ui';
import { SwipeInput } from './game/input';
import { Tentineig } from './game/tentineig';
import { aplaudiments, batec, caiguda, cheer, commutaSo, knock, llancament, silenciat, unlockAudio, vibrate } from './game/feedback';
import { LESSONS, type Lesson } from './game/tutorial';
import { PAGINES, questionari, type Pregunta } from './game/regles';
import { clubIcon } from './game/art';
import { comptaPartida, descarta, esIOS, ICONA_COMPARTIR, iniciaInstallacio, installa, potInstallar, tocaProposar } from './installa';
import { dailyDate, dailyPlan, minutsFinsDema, netejaAlies, ordinal, type TiradaEnviada } from './game/diaria';
import {
  ambLlancament, ambMa, ambTirada, intentKey, llegeixAcabada, llegeixIntent, nouIntent, partidaDe, repeteix,
  type DiariaGuardada, type Intent,
} from './game/intent';
import {
  ALL_BITLLOTS, BITLLOTS, newPartida, partidaScore, planFromSeed, pushResult, rondaOf, scoreTirada, shareText, tiradaOver,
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
let attacks = new WoodAttacks();
const swipe = new SwipeInput(stage);
const fx = new GestFx($<HTMLCanvasElement>('fx'));
/** Feedback del gest: última previsió (es deixa atenuada durant el vol) i esglaó de força (per a la vibració). */
const gest = { pred: null as ReturnType<typeof prediuTrajectoria> | null, toca: [] as boolean[], esglao: -1, zona: '' as string };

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
  lastPinPos: [] as ({ x: number; y: number; z: number; v?: number } | null)[],
  clubWasAir: false,
  ghost: null as Lesson['ghost'] | null,
};

const distanceFor = () => (S.mode === 'tutorial' ? LESSONS[S.lesson].distance : THROW_DISTANCE.infantil);

// ---------- Overlay (targetes) ----------
type Btn = { label: string; sub?: string; primary?: boolean; flat?: boolean; onClick: () => void };
type Variant = 'paper' | 'note' | 'book' | 'acta' | 'board' | 'pissarra';

function button(b: Btn) {
  const el = document.createElement('button');
  el.className = `btn ${b.primary ? 'primary' : ''} ${b.flat ? 'flat' : ''}`;
  el.innerHTML = `${b.label}${b.sub ? `<small>${b.sub}</small>` : ''}`;
  el.addEventListener('click', () => { unlockAudio(); b.onClick(); });
  return el;
}

/** Targeta sobre l'escena. Cada variant és un material: paper, nota clavada, llibret, acta o rètol de fusta. */
function card(html: string, buttons: Btn[], variant: Variant = 'paper') {
  S.phase = S.phase === 'end' ? 'end' : 'card';
  swipe.enabled = false;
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
function closeCard() { overlay.hidden = true; overlay.innerHTML = ''; }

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
  const mostra = () => {
    const cam = scene.camera;
    const vertical = cam.aspect < 1;
    const vista = overlay.querySelector('select')!.value;
    cam.fov = vertical ? 56 : 40;
    cam.updateProjectionMatrix();
    if (vista === 'xurreria') {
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
    scene.updateCamera('aim', undefined, 0, true);
    menu();
  };
  card(`<label class="vista-temps">Vilanova
    <select id="vista">${opcions({pista:'Pista',fons:'Pèrgola',xurreria:'Xurreria',passeig:'Passeig'},'pista')}</select></label>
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
const etiquetaSo = () => (silenciat() ? 'So: silenciat' : 'So: activat');

function menu() {
  S.phase = 'menu';
  hud.root.hidden = true;
  // Restes d'una lliçó deixada a mitges.
  S.ghost = null;
  hud.goal.hidden = true;
  hud.rack.classList.remove('point');
  const done = store.get('tutorial-fet') === '1';
  const regles = store.get('regles-fet') === '1';
  const best = Number(store.get('millor') ?? 0);
  const avui = diariaGuardada(dailyDate());
  card(
    `<div class="board-sign wood"><h1 class="logo">Bitlla!</h1><div class="board-sub">Bitlles catalanes</div></div>
     <div class="board-paper paper">
       <p class="tagline">Tomba'n cinc i deixa'n una dreta.</p>
       <div class="actions" id="menu-actions"></div>
       ${best ? `<p class="best">Millor partida: ${best} punts</p>` : ''}
     </div>`,
    [],
    'board',
  );
  const actions = $('menu-actions');
  const items: Btn[] = [
    { label: 'Aprèn a jugar', sub: done ? 'Controls i mecàniques' : 'Comença per aquí: 7 lliçons curtes', primary: !done, onClick: () => startTutorial(0) },
    { label: 'Les regles del joc', sub: regles ? 'El reglament de les bitlles catalanes' : 'El reglament real, il·lustrat', onClick: () => showRegles(0) },
    { label: 'Partida ràpida', sub: '9 tirades a 9,5 m', primary: done, onClick: () => startPartida('partida') },
    { label: 'Dos jugadors', sub: 'Per torns, passant-vos el mòbil', onClick: () => duel.demanaNoms() },
    { label: 'Plantada del dia', sub: avui ? `Avui: ${partidaScore(avui.partida)} punts · nova d'aquí a ${fins(minutsFinsDema())}` : 'Un intent al dia, igual per a tothom', onClick: () => void startDaily() },
  ];
  if (new URLSearchParams(location.search).get('escenari') !== 'parc') {
    items.push({ label: 'Campanya de Vilanova', sub: 'Temporada ' + temporadaDe(camp.jornada) + ' · jornada ' + diaDe(camp.jornada) + '/' + TEMPORADA, onClick: jornada });
  }
  if (canviaTemps) items.push({label:'Hora i temps',sub:hores[condicions.hora]+' · '+cels[condicions.temps],onClick:triaTemps});
  items.push({ label: etiquetaSo(), flat: true, onClick: () => { commutaSo(); menu(); } });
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
    { label: etiquetaSo(), onClick: () => { commutaSo(); targetaPausa(); } },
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
      if (ok) { cheer(false); vibrate(15); } else vibrate([30, 40, 30]);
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
function startTutorial(i: number) {
  S.mode = 'tutorial';
  S.lesson = i;
  const L = LESSONS[i];
  if (!L) { store.set('tutorial-fet', '1'); return tutorialDone(); }
  const step = `<div class="step">Aprèn a jugar · lliçó ${i + 1} de ${LESSONS.length}</div>`;
  if (L.explainOnly) {
    return card(`${step}<h2>${L.title}</h2>${triaArt()}<p>${L.intro}</p>`, [
      { label: 'Continua', primary: true, onClick: () => startTutorial(i + 1) },
      { label: 'Surt', flat: true, onClick: menu },
    ], 'note');
  }
  card(`${step}<h2>${L.title}</h2><p>${L.intro}</p><p class="goal-line">Objectiu: ${L.goal}</p>`, [
    { label: 'Som-hi', primary: true, onClick: () => { closeCard(); setupLesson(L); } },
    { label: 'Salta el tutorial', flat: true, onClick: () => { store.set('tutorial-fet', '1'); menu(); } },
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
  const ok = L.check({ down, startDown: S.startDown, pubilla: S.pubilla, inputs: S.inputs, kinds: S.used.map((i) => S.hand[i]) });
  const outOfClubs = S.used.length >= S.hand.length || down.filter(Boolean).length >= 5 || !!L.oneShot;
  if (ok) {
    cheer(true);
    vibrate([20, 40, 20]);
    S.phase = 'result';
    hud.rack.classList.remove('point');
    setTimeout(() => card(`<div style="text-align:center;padding:6px 0"><span class="stamp green">Fet!</span></div><h2>${L.success}</h2>`, [
      { label: S.lesson + 1 < LESSONS.length ? 'Següent lliçó' : 'Acaba', primary: true, onClick: () => startTutorial(S.lesson + 1) },
      { label: 'Repeteix', onClick: () => { closeCard(); setupLesson(L); } },
    ], 'note'), 700);
  } else if (outOfClubs) {
    S.phase = 'result';
    setTimeout(() => card(`<h2>Gairebé</h2><p>${L.fail}</p>`, [
      { label: 'Torna-hi', primary: true, onClick: () => { closeCard(); setupLesson(L); } },
      { label: 'Salta aquesta lliçó', flat: true, onClick: () => startTutorial(S.lesson + 1) },
    ], 'note'), 700);
  } else {
    toAim();
  }
}

function tutorialDone() {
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
let acceptat = false;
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
    <p class="small">Pots continuar: conserves la caixa, el camp, els bitllots i els veïns.</p>`, [
    { label: 'Comença la temporada ' + (t.temporada + 1), primary: true, onClick: () => { desa(novaTemporada(camp)); jornada(); } },
    { label: 'Crònica', onClick: cronica },
    { label: 'Menú', flat: true, onClick: menu },
  ], 'acta');
}

function jornada() {
  if (camp.tancament) return balancTemporada();
  if (!potPistaGran(camp)) campGran = false;
  const { i, estacio, federat, distancia, objectiu, premi, menjar, llenya, interes, pla } = previsio(camp, campGran);
  const v = camp.veins[i];
  const juga = (si: boolean) => {
    acceptat = si;
    usos = [];
    startPartida('campanya', pla);
  };
  const dia = diaDe(camp.jornada);
  const deute = camp.caixa < 0
    ? `<p><b>Tens deute:</b> avui pagues ${INTERES} ptes d’interès. No pots comprar ni jugar al camp federat.</p>`
    : `<p class="small">Amb la caixa en negatiu: ${INTERES} ptes d’interès per jornada, sense compres ni camp federat.</p>`;
  card(`<div class="step">Vilanova · ${estacio} · T${temporadaDe(camp.jornada)} · Jornada ${dia}/${TEMPORADA}</div>
    <h2>${veins[i]} et demana un favor</h2>
    <p>«Ens falten ${objectiu} punts per guanyar el repte del barri. Me’ls fas en tres tirades des de ${metres(distancia)}?»</p>
    <p class="small">Confiança ${v.confianca} (amb 60, més premi) · Temor ${v.temor} (amb ${TEMOR_ALT}, 8 punts més)</p>
    <p>Caixa ${camp.caixa} ptes · Menjar ${menjar} · Llenya ${camp.reserva ? 'en reserva' : llenya}${interes ? ' · Interès ' + interes : ''}</p>
    ${deute}
    <p class="small">${camp.jornada <= 2 ? 'Calma' : 'Vent variable'} · Cobres ${JORNAL} + 1 per cada 4 punts + 1 de material.${dia === TEMPORADA ? ' Última jornada: després, balanç.' : ''}</p>`, [
    {
      label: `Accepta · +${premi} ptes o −${APOSTA}`,
      sub: `Fet: confiança +12, temor −8. Fallat: confiança −10, temor +20${camp.jornada >= 3 ? ' i ho sap un altre veí' : ''}`,
      primary: true, onClick: () => juga(true),
    },
    { label: 'Refusa i juga', sub: 'Sense aposta · confiança −4, temor −5', onClick: () => juga(false) },
    ...(potPistaGran(camp) ? [{
      label: federat ? 'Torna a la plaça' : 'Ves al camp federat',
      sub: federat ? metres(THROW_DISTANCE.infantil) + ': 3 punts més, premi 6 ptes menor' : distanciaFederada + ': 3 punts menys, premi 6 ptes més alt',
      onClick: () => { campGran = !campGran; jornada(); },
    }] : []),
    { label: 'Taller i llenya', sub: camp.pista ? undefined : 'Estalvia per al camp federat · ' + PREU_PISTA + ' ptes', onClick: taller },
    ...(camp.cronica.length ? [{ label: 'Crònica', onClick: cronica }] : []),
    { label: 'Menú', flat: true, onClick: menu },
  ]);
}

function startPartida(mode: 'partida' | 'campanya' | 'daily', plan?: DailyPlan) {
  S.mode = mode;
  S.plan = plan ?? planFromSeed((Math.random() * 2 ** 31) | 0, 0);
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
  S.lastPinPos = field.pinStates().map((p) => (p ? { x: p.x, y: p.y, z: p.z } : null));
  scene.sync(field.pinStates(), field.clubStates(), S.pubilla, field.down(), S.t, false);
  renderRack();
  renderPins();
  tiradaSettled();
}

/** Demana l'àlies (un sol cop) i envia la partida al rànquing. */
async function enviaDiaria(g: DiariaGuardada) {
  const alies = store.get('alies');
  if (!alies) return demanaAlies(g);
  try {
    const r = await fetch('/api/daily/score', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ date: S.dailyDate, player: jugador(), name: alies, tirades: g.log }),
    });
    if (r.ok) {
      const j = (await r.json()) as { rank: number; count: number };
      Object.assign(g, { enviada: true, rank: j.rank, count: j.count });
      store.set(diariaKey(S.dailyDate), JSON.stringify(g));
    }
  } catch { /* sense xarxa: es reintentarà en obrir la plantada */ }
  showActa(g);
}

function demanaAlies(g: DiariaGuardada) {
  card(`<div class="step">Rànquing de la plantada del dia</div><h2>Com et diem?</h2>
    <p class="small">El teu àlies sortirà al rànquing. Només el demanem una vegada.</p>
    <label class="field"><span>Àlies</span><input id="alies" maxlength="20" autocomplete="nickname" placeholder="p. ex. Pere de Vilanova"></label>
    <p class="small" id="alies-err" hidden>Ha de tenir entre 2 i 20 lletres.</p>`, [
    { label: 'Envia al rànquing', primary: true, onClick: () => {
      const n = netejaAlies(($('alies') as HTMLInputElement).value);
      if (!n) { $('alies-err').hidden = false; return; }
      store.set('alies', n);
      void enviaDiaria(g);
    } },
    { label: 'Ara no', flat: true, onClick: () => showActa(g) },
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

/** Tria 3 de 4: a l'inici de cada ronda, el jugador deixa un bitllot a la banqueta. */
function chooseBench(fet?: (banqueta: BitllotKind) => void) {
  const ronda = rondaOf(S.tirada) + 1;
  const items = ALL_BITLLOTS.map((k) => {
    const b = BITLLOTS[k];
    return `<button class="bitllot-pick" data-k="${k}">${clubIcon(k, 96)}<b>${b.name}</b><span>${b.hint}${S.mode === 'campanya' ? ' · ' + camp.estat[k] + '%' : ''}</span></button>`;
  }).join('');
  card(`<div class="step">${S.mode === 'campanya' ? 'Vilanova · Jornada ' + camp.jornada : 'Ronda ' + ronda + ' de 3'}</div><h2>Quin deixes a la banqueta?</h2><p class="small">Portes 4 bitllots i en llances 3.${S.mode === 'campanya' ? ' Per sota del 30% perds la prima si el llances.' : ''}</p><div class="picks">${items}</div>`, [], 'note');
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
  showResult(r);
  if (S.mode === 'duel') return duel.anota(r);
  hud.score.textContent = String(partidaScore(S.partida));
  setTimeout(() => {
    hud.toast.className = 'toast';
    S.tirada++;
    if (S.mode === 'campanya' && S.tirada >= TIRADES_PER_RONDA) {
      S.phase = 'end';
      hud.root.hidden = true;
      if (acceptat && partidaScore(S.partida) >= previsio(camp, campGran).objectiu) aplaudiments();
      desa(balanc(camp, acceptat, partidaScore(S.partida), usos, campGran));
      return cronica();
    }
    if (S.tirada >= TOTAL_TIRADES) return endPartida();
    if (S.tirada % TIRADES_PER_RONDA === 0) chooseBench();
    else startTirada();
  }, 2000);
}

function showResult(r: TiradaResult) {
  const big = r.label === 'bitlla' || r.label === 'bitlla d\'or';
  const title = r.label === 'bitlla d\'or' ? 'Bitlla d\'or!' : r.label === 'bitlla' ? 'Bitlla!' : r.label === 'llenya' ? 'Llenya' : r.knocked === 0 ? 'Res' : `${r.knocked} ${r.knocked === 1 ? 'bitlla' : 'bitlles'}`;
  const hasNext = S.tirada + 1 < (S.mode === 'campanya' ? TIRADES_PER_RONDA : TOTAL_TIRADES);
  const extra = feel !== 'base' ? breakdown(r, hasNext) : [
    `+${r.total}`,
    r.bitllaOr ? 'pubilla dreta ×2' : '',
    r.multiplier > 1 ? `×${r.multiplier} bitllots estalviats` : '',
    r.saved && hasNext ? `${r.saved} estalviat${r.saved > 1 ? 's' : ''} → ×${1 + 0.5 * r.saved} a la següent` : '',
  ].filter(Boolean).join(' · ');
  const headline = feel === 'base' ? title : `${title} · +${r.total}`;
  hud.toast.innerHTML = `<b>${headline}</b>${extra ? `<small>${extra}</small>` : ''}`;
  hud.toast.className = `toast show ${big ? 'big' : ''}`;
  if (placa) {
    if (r.bitllaOr) aplaudiments();
    if (big) vibrate(r.bitllaOr ? [24, 55, 36] : 24);
    return;
  }
  if (big && tensio.activat) aplaudiments();
  if (big) { cheer(r.bitllaOr); vibrate([30, 60, 30, 60, 60]); }
}

function endPartida() {
  S.phase = 'end';
  comptaPartida();
  const total = partidaScore(S.partida);
  const best = Number(store.get('millor') ?? 0);
  const record = total > best && best > 0;
  if (total > best) store.set('millor', String(total));
  if (S.mode === 'daily') {
    // Un sol intent per dia: es desa abans d'enviar-la.
    const g: DiariaGuardada = { partida: S.partida, log: S.log };
    store.set(diariaKey(S.dailyDate), JSON.stringify(g));
    return void enviaDiaria(g);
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
    ? `<button type="button" aria-pressed="false" aria-label="Tirada ${i + 1}, ${r.total} punts" data-throw="${i}" class="cell ${r.knocked === 5 ? 'bitlla' : ''}">${r.total}<small>${r.label === 'bitlla d\'or' ? 'or' : r.label === 'bitlla' ? 'bitlla' : r.label === 'llenya' ? 'llenya' : `${r.knocked} tomb.`}</small></button>`
    : '<div class="cell"></div>';
  const rows = [0, 1, 2].map((rd) => `<div class="rh">Ronda ${rd + 1}</div>${[0, 1, 2].map((t) => cell(rd * 3 + t, p.results[rd * 3 + t])).join('')}`).join('');
  const posicio = daily
    ? g?.rank ? `<p class="posicio">${ordinal(g.rank)} de ${g.count} avui</p>` : `<p class="small">${g?.enviada === false || !g?.enviada ? 'No s\'ha pogut enviar al rànquing.' : ''}</p>`
    : '';
  const dema = daily ? `<p class="small">Nova plantada d'aquí a ${fins(minutsFinsDema())}.</p>` : '';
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
    if (g && !g.enviada) buttons.push({ label: store.get('alies') ? 'Torna a enviar' : 'Envia al rànquing', onClick: () => void enviaDiaria(g) });
  } else buttons.push({ label: 'Torna a jugar', onClick: () => startPartida('partida') });
  buttons.push({ label: 'Menú', flat: true, onClick: menu });
  card(`<div class="acta-head"><span>Acta</span><span>${daily ? S.dailyDate : 'Partida ràpida'}</span></div>
    <div class="acta-grid">${rows}</div>
    <div id="throw-detail" class="throw-detail" aria-live="polite">Toca una tirada per veure com puntua.</div>
    <div class="acta-total"><div><p class="small">${bitlles} bitlles de 9 tirades</p>${posicio}${record ? '<span class="stamp gold" style="font-size:20px;margin-top:6px">Rècord</span>' : ''}</div><span class="num">${total}</span></div>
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
  S.lastPinPos = field.pinStates().map((p) => (p ? { x: p.x, y: p.y, z: p.z } : null));
  scene.updateCamera('aim', undefined, 0, true);
  hud.root.hidden = false;
  hud.root.classList.toggle('duel', S.mode === 'duel');
  hud.wind.hidden = Math.abs(wind) < 0.05;
  hud.wind.textContent = wind > 0 ? `Vent → ${(wind * 10).toFixed(0)}` : `← ${(-wind * 10).toFixed(0)} Vent`;
  if (feel === 'ofici' && !hud.wind.hidden) hud.wind.textContent += ' · Guia sense vent';
  renderPins();
}

function toAim() {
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
  if (coach && S.mode === 'campanya' && acceptat) {
    const need = previsio(camp, campGran).objectiu - partidaScore(S.partida);
    hud.goal.hidden = false;
    hud.goal.textContent = need === 1 ? 'Encàrrec · Falta 1 punt' : need > 0 ? `Encàrrec · Falten ${need} punts` : 'Encàrrec assolit';
  }

  hud.hint.hidden = false;
  hud.readout.hidden = true;
  const m = S.mode === 'tutorial' ? 1 : S.partida.nextMultiplier;
  hud.mult.hidden = m <= 1;
  hud.mult.textContent = `×${m}`;
  scene.showGuide(null);
  gest.pred = null;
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
    el.innerHTML = `${clubIcon(k, 52)}<span>${b.name}${S.mode === 'campanya' ? ' ' + camp.estat[k] + '%' : ''}</span>`;
    el.setAttribute('aria-label', `Bitllot ${b.name}${S.used.includes(i) ? ', ja llançat' : ''}`);
    el.disabled = S.used.includes(i) || S.phase !== 'aim';
    el.addEventListener('click', (e) => { e.stopPropagation(); S.selected = i; renderRack(); maIdle(); });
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

swipe.onMove = (g, path) => {
  if (S.phase !== 'aim') return;
  const spec = BITLLOTS[S.hand[S.selected]];
  hud.hint.hidden = true;
  hud.readout.hidden = true;
  S.ghost = null;
  hud.ghost.hidden = true;
  const last = path[path.length - 1];
  const w = stage.clientWidth, h = stage.clientHeight;
  scene.showHand({ nx: (last.x / w) * 2 - 1, ny: -(last.y / h) * 2 + 1, aim: g.aim, spin: g.spin, power: g.power, color: spec.color });
  if (!g.valid) { gest.pred = null; marcaTrajectoria(); scene.showGuide(null); fx.update(path, 'curt', 0, g.power, null); return; }
  const pred = prediuTrajectoria(g, field.distance, spec);
  const down = field.down();
  const toca = bitllesEnCami(pred, PIN_LAYOUT).map((t, k) => t && !down[k]);
  gest.pred = pred; gest.toca = toca;
  marcaTrajectoria(toca);
  scene.showGuide({ vol: pred.vol, terra: pred.terra, zona: pred.zona, toca });
  fx.update(path, pred.zona, g.spin, g.power, franjaBona(g, spec));
  // Vibració suau a cada esglaó de força i una mica més forta en entrar a la zona bona.
  const esglao = Math.floor(g.power * 10);
  if (!placa && esglao !== gest.esglao) { if (gest.esglao >= 0) vibrate(4); gest.esglao = esglao; }
  if (pred.zona === 'be' && gest.zona !== 'be') vibrate(16);
  gest.zona = pred.zona;
};
swipe.onCancel = () => { gest.pred = null; marcaTrajectoria(); scene.showGuide(null); fx.clear(); gest.esglao = -1; gest.zona = ''; hud.readout.hidden = true; if (S.phase === 'aim') { maIdle(); hud.hint.hidden = false; } };
swipe.onRelease = (input) => {
  if (S.phase !== 'aim') return;
  unlockAudio();
  const spec = BITLLOTS[S.hand[S.selected]];
  marcaTrajectoria();
  apunta((i) => ambLlancament(i, S.selected, input)); // abans de volar: recarregar no el repeteix
  field.throwClub(input, spec);
  llancament(input.power);
  scene.addClub(spec.color);
  if (S.mode === 'campanya') usos.push(S.hand[S.selected]);
  S.used.push(S.selected);
  S.inputs.push(input);
  S.phase = 'flight';
  S.acc = 0;
  if (placa) attacks = new WoodAttacks();
  S.slowBudget = movimentReduit.matches || placa ? 0 : 0.45;
  S.timeScale = 1;
  tensio = new Tentineig();
  S.clubWasAir = true;
  swipe.enabled = false;
  botoPausa.disabled = true;
  // La guia queda atenuada durant el vol per comparar-la amb la traça real.
  if (gest.pred) scene.showGuide({ vol: gest.pred.vol, terra: gest.pred.terra, zona: gest.pred.zona, toca: gest.toca }, true);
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
function ghostPos(kind: NonNullable<Lesson['ghost']>, t: number, w: number, h: number) {
  const u = (t % 2.2) / 1.5;
  const k = Math.min(1, u);
  const o = u > 1 ? Math.max(0, 1 - (u - 1) * 2.5) : Math.min(1, u * 8);
  const x0 = w / 2, y0 = h * 0.86, len = h * 0.42;
  if (kind === 'straight') return { x: x0, y: y0 - len * k, o };
  if (kind === 'angle') return { x: x0 + len * 0.32 * k, y: y0 - len * k, o };
  return { x: x0 + Math.sin(k * Math.PI) * len * 0.25, y: y0 - len * k, o };
}

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  S.t += dt;
  const w = stage.clientWidth, h = stage.clientHeight;

  if (field && (S.phase === 'flight' || S.phase === 'aim' || S.phase === 'result')) {
    // Càmera lenta quan una bitlla tentineja a prop dels 45°.
    const tilts = field.tilts();
    let wobble = -1;
    if (S.phase === 'flight' && S.slowBudget > 0) {
      tilts.forEach((a, i) => {
        const pin = field.pins[i];
        if (!pin || a <= 33 || a >= 57 || pin.isSleeping()) return;
        // Una bitlla apuntalada pot quedar dins la franja sense estar caient.
        const w = pin.angvel();
        if (Math.hypot(w.x, w.z) > 0.25) wobble = i;
      });
    }
    const target = wobble >= 0 ? 0.55 : 1;
    S.timeScale += (target - S.timeScale) * Math.min(1, dt * 10);
    if (wobble >= 0) S.slowBudget -= dt;
    // El recompte queda fix mentre apuntem o mostrem el resultat.
    if (S.phase === 'flight') S.acc += dt * S.timeScale;
    let n = 0, strongest = 0;
    while (S.phase === 'flight' && S.acc >= STEP && n < 10 && !field.settled()) {
      field.step();
      if (placa) field.pins.forEach((pin, i) => {
        const prev = S.lastPinPos[i];
        if (!pin || !prev) return;
        const p = pin.translation();
        const speed = Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z) / STEP;
        S.lastPinPos[i] = p;
        const strength = attacks.sample(i, speed);
        if (strength) knock(strength, 1 + i * .04, p.x);
        strongest = Math.max(strongest, strength);
      });
      S.acc -= STEP;
      n++;
    }

    // Cops: so i vibració quan una bitlla es posa en moviment de cop.
    const ps = field.pinStates();
    const pulse = attacks.pulse(field.time, strongest);
    if (pulse) vibrate(pulse);
    if (!placa) ps.forEach((p, i) => {
      const prev = S.lastPinPos[i];
      if (!p || !prev || !n) return;
      const v = Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z) / (n * STEP);
      if (v > 0.6 && (prev.v ?? 0) < 0.25) {
        const intensitat = Math.min(1, v / 3);
        knock(intensitat, 1 + i * 0.04, p.x);
        vibrate(Math.round(5 + intensitat * 10));
      }
      S.lastPinPos[i] = { x: p.x, y: p.y, z: p.z, v };
    });
    const clubs = field.clubStates();
    const club = clubs[clubs.length - 1];
    const live = field.clubs[field.clubs.length - 1];
    if (live && S.clubWasAir && !live.airborne) {
      S.clubWasAir = false;
      caiguda(S.inputs[S.inputs.length - 1].power);
    }

    scene.sync(ps, clubs, S.pubilla, field.down(), S.t);
    const suspens = !placa && S.phase === 'flight' && !field.settled() ? tensio.actualitza(field.tilts(), field.time) : null;
    if (suspens?.batec) {
      batec(suspens.intensitat);
      vibrate(12);
    }
    const detall = suspens && !movimentReduit.matches ? ps[suspens.index] : null;
    const camMode = S.phase === 'aim' ? 'aim' : !detall && club && club.z > 2.2 ? 'follow' : 'pins';
    // Plaça manté l'eix del tir i deixa que el moviment de les bitlles expliqui el cop.
    scene.updateCamera(placa && movimentReduit.matches ? 'aim' : camMode, club, dt, false, detall, placa);

    // Transportador.
    if (wobble >= 0 && ps[wobble]) {
      const p = ps[wobble]!;
      const sp = scene.project(p.x, 0.12, p.z, w, h);
      hud.prot.hidden = false;
      hud.prot.style.transform = `translate(${sp.x - 50}px, ${sp.y - 90}px)`;
      const a = tilts[wobble];
      hud.prot.innerHTML = `<svg viewBox="0 0 100 100"><path d="M50 90 L50 20" stroke="#fff" stroke-width="1.5" opacity=".5"/><path d="M50 90 L99.5 40.5" stroke="var(--gold)" stroke-width="2" stroke-dasharray="4 3"/><path d="M50 90 L${50 + 70 * Math.sin((a * Math.PI) / 180)} ${90 - 70 * Math.cos((a * Math.PI) / 180)}" stroke="${a > 45 ? 'var(--danger)' : '#fff'}" stroke-width="4" stroke-linecap="round"/></svg><b>${(90 - a).toFixed(0)}°</b>`;
      if (!detall && Math.floor(S.t * 12) % 2 === 0) vibrate(4);
    } else hud.prot.hidden = true;

    if (S.phase === 'flight' && field.settled()) {
      renderPins();
      if (S.mode === 'tutorial') lessonSettled(); else tiradaSettled();
    }
  }

  // Mà fantasma (tutorial).
  if (S.ghost && S.phase === 'aim') {
    const g = ghostPos(S.ghost, S.t, w, h);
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
