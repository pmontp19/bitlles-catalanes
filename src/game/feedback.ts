// So i vibració. Aïllat perquè a l'app nativa (Capacitor) es pugui substituir per Haptics natiu.
let ctx: AudioContext | null = null;
let fusta: AudioBuffer, saulo: AudioBuffer, aire: AudioBuffer, mans: AudioBuffer;
let ultimCop = -1;
/** Tot el so passa per aquest guany; la vibració no. */
let sortida: GainNode;
const CLAU_SO = 'so';
const CLAU_VIBRACIO = 'vibracio';
let vibra = true;
try { vibra = localStorage.getItem(CLAU_VIBRACIO) !== '0'; } catch { /* sense emmagatzematge */ }

export function vibracioDisponible() {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function vibracioActiva() { return vibra; }

export function aturaVibracio() {
  try { navigator.vibrate?.(0); } catch { /* sense vibració */ }
}

export function commutaVibracio() {
  vibra = !vibra;
  if (!vibra) aturaVibracio();
  try { localStorage.setItem(CLAU_VIBRACIO, vibra ? '1' : '0'); } catch { /* sense emmagatzematge */ }
}

let mut = false;
try { mut = localStorage.getItem(CLAU_SO) === '0'; } catch { /* sense emmagatzematge */ }

export function silenciat() { return mut; }

export function commutaSo() {
  mut = !mut;
  try { localStorage.setItem(CLAU_SO, mut ? '0' : '1'); } catch { /* sense emmagatzematge */ }
  if (ctx) sortida.gain.value = mut ? 0 : 1;
}

export function unlockAudio() {
  if (!ctx) {
    try {
      ctx = new AudioContext({ latencyHint: 'interactive' });
      sortida = ctx.createGain();
      sortida.gain.value = mut ? 0 : 1;
      sortida.connect(ctx.destination);
      fusta = mostra(ctx, 'fusta');
      saulo = mostra(ctx, 'saulo');
      aire = mostra(ctx, 'aire');
      mans = mostra(ctx, 'mans');
    } catch { ctx = null; }
  }
  if (ctx?.state === 'suspended') void ctx.resume().catch(() => {});
}

// Generem les mostres una sola vegada per no carregar el fotograma del xoc.
function mostra(audio: AudioContext, tipus: 'fusta' | 'saulo' | 'aire' | 'mans') {
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * (tipus === 'mans' ? .09 : .22)), audio.sampleRate);
  const dades = buffer.getChannelData(0);
  let greu = 0, agut = 0;
  for (let i = 0; i < dades.length; i++) {
    const t = i / audio.sampleRate;
    const soroll = Math.random() * 2 - 1;
    greu += (soroll - greu) * 0.06;
    agut += (soroll - agut) * 0.4;
    const fase = 2 * Math.PI * t;
    if (tipus === 'fusta') {
      // Atac sec i modes de flexió de la fusta, de durades diferents.
      dades[i] = 0.34 * Math.sin(406 * fase) * Math.exp(-40 * t)
        + 0.25 * Math.sin(1057 * fase) * Math.exp(-62 * t)
        + 0.16 * Math.sin(2198 * fase) * Math.exp(-90 * t)
        + 0.38 * agut * Math.exp(-260 * t);
    } else if (tipus === 'saulo') {
      // El bitllot s'enfonsa un moment i arrossega la grava en lliscar.
      dades[i] = (0.46 * Math.sin(157 * fase) + greu) * Math.exp(-56 * t)
        + (agut - greu) * (0.32 + 0.12 * Math.sin(43 * fase)) * Math.exp(-19 * t);
    } else if (tipus === 'mans') {
      dades[i] = soroll * Math.exp(-7 * i / dades.length);
    } else {
      dades[i] = greu * Math.sin(Math.PI * i / dades.length) ** 3;
    }
  }
  return buffer;
}

function reprodueix(audio: AudioContext, mostra: AudioBuffer, volum: number, velocitat: number, t: number, x = 0) {
  const font = audio.createBufferSource(), gain = audio.createGain();
  font.buffer = mostra;
  font.playbackRate.value = velocitat;
  gain.gain.value = volum;
  font.connect(gain);
  if (x && audio.createStereoPanner) {
    const pan = audio.createStereoPanner();
    pan.pan.value = Math.tanh(x * 2.4) * .75;
    gain.connect(pan).connect(sortida);
  } else gain.connect(sortida);
  font.start(t);
}

export function llancament(forca: number) {
  if (ctx) reprodueix(ctx, aire, 0.09 + forca * 0.14, 0.95 + forca * 0.45, ctx.currentTime);
}

export function caiguda(forca: number) {
  if (ctx) reprodueix(ctx, saulo, 0.23 + forca * 0.32, 0.97 + Math.random() * 0.06, ctx.currentTime);
}

/** Intensitat del cop de 0 a 1. Cada bitlla té un to propi. */
export function knock(hard = 0.5, pitch = 1, x = 0) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const variacio = 0.97 + Math.random() * 0.06;
  // Separa els atacs coincidents en un mateix fotograma i deixa marge a la mescla.
  const seguit = t - ultimCop < 0.04;
  ultimCop = Math.max(t, ultimCop + 0.009);
  reprodueix(ctx, fusta, (0.16 + hard * 0.54) * (seguit ? 0.72 : 1), pitch * variacio, ultimCop, x);
}

export function vibrate(pattern: number | number[]) {
  if (!vibracioActiva()) return;
  try { navigator.vibrate?.(pattern); } catch { /* iOS Safari no ho suporta */ }
}

export function tocLlibret() {
  if (ctx) reprodueix(ctx, mans, .12, 1.6, ctx.currentTime);
}

export function cheer(big: boolean) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const notes = big ? [523, 659, 784, 1046] : [523, 659];
  notes.forEach((n, i) => {
    const o = ctx!.createOscillator();
    const g = ctx!.createGain();
    o.type = 'sine';
    o.frequency.value = n;
    g.gain.setValueAtTime(0.0001, t + i * 0.09);
    g.gain.exponentialRampToValueAtTime(0.08, t + i * 0.09 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.09 + 0.18);
    o.connect(g).connect(sortida);
    o.start(t + i * 0.09);
    o.stop(t + i * 0.09 + 0.2);
  });
}

// Aplaudiments curts de la grada, amb cops de mans desfasats.
export function aplaudiments() {
  if (!ctx) return;
  for (let i = 0; i < 24; i++) {
    reprodueix(ctx, mans, .09 * (1 - i / 30), .6 + Math.random() * .5, ctx.currentTime + i * .04 + Math.random() * .08);
  }
}

// Doble batec curt, amb un harmònic audible als altaveus del mòbil.
export function batec(intensitat: number) {
  if (!ctx || ctx.state !== 'running') return;
  for (const retard of [0, 0.14]) {
    const t = ctx.currentTime + retard;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(retard ? 170 : 195, t);
    o.frequency.exponentialRampToValueAtTime(74, t + 0.11);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime((0.105 + 0.075 * intensitat) * (retard ? 0.62 : 1), t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    o.connect(g).connect(sortida);
    o.start(t);
    o.stop(t + 0.15);
  }
}
