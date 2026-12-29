// Pantalles de la partida per a dos jugadors. No desa res ni envia res al servidor.
// Els noms els escriu l'usuari: sempre van amb `textContent`, mai dins d'HTML.
import {
  acabat, anotaTirada, calTriar, estatRelleu, guanyador, jugadorDelTorn, ma, nouDuel, tiradaDelTorn, totals, triaBanqueta,
  type Duel, type Jugador,
} from './game/duel';
import { netejaAlies } from './game/diaria';
import { formatMult } from './game/feel';
import { planFromSeed, rondaOf, TOTAL_TIRADES, type BitllotKind, type DailyPlan, type Partida, type TiradaResult } from './game/rules';

type Boto = { label: string; primary?: boolean; flat?: boolean; onClick: () => void };

/** El que el duel necessita del joc (main.ts). */
export type Joc = {
  S: { mode: string; phase: string; plan: DailyPlan; partida: Partida; tirada: number; hand: BitllotKind[] };
  card: (html: string, buttons: Boto[], variant?: 'paper' | 'note' | 'acta') => void;
  chooseBench: (fet: (banqueta: BitllotKind) => void) => void;
  startTirada: () => void;
  menu: () => void;
};

const $ = (id: string) => document.getElementById(id)!;
const escriu = (sel: string, text: string) => { document.querySelector(sel)!.textContent = text; };

export function creaDuel(joc: Joc) {
  let duel: Duel;

  function demanaNoms() {
    const camp = (i: number) => `<label class="field"><span>Jugador ${i}</span><input id="nom-${i}" maxlength="20" autocomplete="off"></label>`;
    joc.card(`<div class="step">Dos jugadors</div><h2>Qui juga?</h2>
      <p class="small">9 tirades cadascun, per torns i passant-vos el mòbil. Mateixa pubilla i mateix vent.</p>
      ${camp(1)}${camp(2)}<p class="small" id="noms-err" hidden>Calen dos noms diferents, d'entre 2 i 20 lletres.</p>`, [
      { label: 'Comença', primary: true, onClick: () => {
        const [a, b] = [1, 2].map((i) => netejaAlies(($(`nom-${i}`) as HTMLInputElement).value));
        if (!a || !b || a.toLocaleLowerCase('ca') === b.toLocaleLowerCase('ca')) { $('noms-err').hidden = false; return; }
        comenca([a, b]);
      } },
      { label: 'Menú', flat: true, onClick: joc.menu },
    ]);
  }

  function comenca(noms: [string, string]) {
    duel = nouDuel(noms);
    joc.S.mode = 'duel';
    joc.S.plan = planFromSeed((Math.random() * 2 ** 31) | 0);
    relleu();
  }

  /** Targeta de canvi de mòbil: a qui li toca i com va el marcador. */
  function relleu() {
    const i = jugadorDelTorn(duel), t = tiradaDelTorn(duel);
    const punts = totals(duel);
    const { nextMultiplier, gapToTie, minToWin } = estatRelleu(duel);
    $('hud').hidden = true;
    joc.S.phase = 'card';
    const repte = gapToTie
      ? `<p>${gapToTie === 1 ? 'Et falta 1 punt' : `Et falten ${gapToTie} punts`} per empatar</p>`
      : minToWin
        ? `<p>Amb ${minToWin} ${minToWin === 1 ? 'punt' : 'punts'}, guanyes</p>`
        : '';
    joc.card(`<div class="step">Tirada ${t + 1} de ${TOTAL_TIRADES} · Ronda ${rondaOf(t) + 1}</div>
      <p class="relleu-passa">Passa el mòbil. Li toca a</p><h2 class="relleu-nom"></h2>
      <div class="relleu-marcador">${punts.map((p, k) => `<div class="${k === i ? 'torn' : ''}"><span></span><b>${p}</b></div>`).join('')}</div>
      ${nextMultiplier > 1 ? `<p>Bonus actiu: ${formatMult(nextMultiplier)} pels bitllots estalviats</p>` : ''}
      ${repte}`,
      [{ label: 'Som-hi', primary: true, onClick: juga }], 'note');
    escriu('.relleu-nom', duel.jugadors[i].nom);
    document.querySelectorAll('.relleu-marcador span').forEach((el, k) => { el.textContent = duel.jugadors[k].nom; });
  }

  /** Carrega a l'estat del joc el jugador del torn i comença la seva tirada. */
  function juga() {
    const j = duel.jugadors[jugadorDelTorn(duel)];
    joc.S.partida = j.partida;
    joc.S.tirada = tiradaDelTorn(duel);
    if (!calTriar(duel)) {
      joc.S.hand = ma(j);
      return tirada();
    }
    joc.chooseBench((banqueta) => { duel = triaBanqueta(duel, banqueta); tirada(); });
    escriu('.card .step', `${j.nom} · Ronda ${rondaOf(joc.S.tirada) + 1} de 3`);
  }

  function tirada() {
    // La targeta de relleu encara és oberta si no hi ha hagut tria de banqueta.
    $('overlay').hidden = true;
    $('overlay').innerHTML = '';
    joc.startTirada();
    // La tirada deixa el HUD a punt; aquí només el personalitzem.
    $('tirada').textContent = `Tirada ${joc.S.tirada + 1}/${TOTAL_TIRADES}`;
    marcador();
  }

  function marcador() {
    const punts = totals(duel);
    const i = jugadorDelTorn(duel);
    $('duel-score').replaceChildren(...duel.jugadors.map((j, k) => {
      const fila = document.createElement('div');
      fila.className = k === i ? 'torn' : '';
      const nom = document.createElement('span'), total = document.createElement('b');
      nom.textContent = j.nom;
      total.textContent = String(punts[k]);
      fila.appendChild(nom);
      fila.appendChild(total);
      return fila;
    }));
  }

  /** La tirada del torn ja està puntuada: l'anota i, passat el resultat, fa el relleu. */
  function anota(r: TiradaResult) {
    duel = anotaTirada(duel, r);
    // El marcador continua destacant qui acaba de tirar mentre es veu el resultat.
    const ara = totals(duel);
    $('duel-score').querySelectorAll('b').forEach((el, k) => { el.textContent = String(ara[k]); });
    setTimeout(() => {
      $('toast').className = 'toast';
      if (acabat(duel)) acta();
      else relleu();
    }, 2000);
  }

  function graella(j: Jugador): string {
    const cell = (r: TiradaResult) => `<div class="cell ${r.knocked === 5 ? 'bitlla' : ''}">${r.total}<small>${r.label === 'bitlla d\'or' ? 'or' : r.label === 'bitlla' ? 'bitlla' : r.label === 'llenya' ? 'llenya' : `${r.knocked} tomb.`}</small></div>`;
    return [0, 1, 2].map((rd) => `<div class="rh">Ronda ${rd + 1}</div>${j.partida.results.slice(rd * 3, rd * 3 + 3).map(cell).join('')}`).join('');
  }

  function acta() {
    const g = guanyador(duel);
    const punts = totals(duel);
    joc.S.phase = 'end';
    $('hud').hidden = true;
    joc.card(`<div class="acta-head"><span>Acta</span><span>Dos jugadors</span></div>
      <div class="duel-veredicte"><span class="stamp ${g === null ? '' : 'gold'}">${g === null ? 'Empat' : 'Guanya'}</span><h2></h2></div>
      ${duel.jugadors.map((j, k) => `<section class="duel-acta ${g === k ? 'guanya' : ''}"><div class="duel-cap"><h3></h3><b>${punts[k]}</b></div><div class="acta-grid">${graella(j)}</div></section>`).join('')}`, [
      { label: 'Revenja', primary: true, onClick: () => comenca([duel.jugadors[0].nom, duel.jugadors[1].nom]) },
      { label: 'Menú', flat: true, onClick: joc.menu },
    ], 'acta');
    escriu('.duel-veredicte h2', g === null ? `${punts[0]} a ${punts[1]}` : duel.jugadors[g].nom);
    document.querySelectorAll('.duel-cap h3').forEach((el, k) => { el.textContent = duel.jugadors[k].nom; });
  }

  return { demanaNoms, anota };
}
