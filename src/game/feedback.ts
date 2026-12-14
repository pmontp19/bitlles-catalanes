// So i vibració. Aïllat perquè a l'app nativa (Capacitor) es pugui substituir per Haptics natiu.
let ctx: AudioContext | null = null;

export function unlockAudio() {
  if (!ctx) {
    try { ctx = new AudioContext(); } catch { ctx = null; }
  }
  void ctx?.resume();
}

/** Cop de fusta sintetitzat: `hard` 0..1. */
export function knock(hard = 0.5, pitch = 1) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const f = ctx.createBiquadFilter();
  o.type = 'triangle';
  o.frequency.setValueAtTime(620 * pitch, t);
  o.frequency.exponentialRampToValueAtTime(180 * pitch, t + 0.08);
  f.type = 'bandpass';
  f.frequency.value = 900 * pitch;
  f.Q.value = 2;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.25 + hard * 0.5, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  o.connect(f).connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + 0.2);
}

export function vibrate(pattern: number | number[]) {
  try { navigator.vibrate?.(pattern); } catch { /* iOS Safari no ho suporta */ }
}

export function cheer(big: boolean) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const notes = big ? [523, 659, 784, 1046] : [523, 659];
  notes.forEach((n, i) => {
    const o = ctx!.createOscillator();
    const g = ctx!.createGain();
    o.type = 'square';
    o.frequency.value = n;
    g.gain.setValueAtTime(0.0001, t + i * 0.09);
    g.gain.exponentialRampToValueAtTime(0.08, t + i * 0.09 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.09 + 0.18);
    o.connect(g).connect(ctx!.destination);
    o.start(t + i * 0.09);
    o.stop(t + i * 0.09 + 0.2);
  });
}

// Aplaudiments curts de la grada, amb cops de mans desfasats.
export function aplaudiments() {
  if (!ctx) return;
  const soroll = ctx.createBuffer(1, Math.floor(ctx.sampleRate * .09), ctx.sampleRate);
  const samples = soroll.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * Math.exp(-7 * i / samples.length);
  for (let i = 0; i < 24; i++) {
    const cop = ctx.createBufferSource(), gain = ctx.createGain();
    cop.buffer = soroll;
    cop.playbackRate.value = .6 + Math.random() * .5;
    gain.gain.value = .09 * (1 - i / 30);
    cop.connect(gain).connect(ctx.destination);
    cop.start(ctx.currentTime + i * .04 + Math.random() * .08);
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
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.15);
  }
}
