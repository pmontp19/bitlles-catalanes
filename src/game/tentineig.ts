import { BITLLOTS_PER_TIRADA } from './constants';
import { scoreTirada } from './rules';

// Angle amb l'horitzontal. Fins i tot a menys d'una dècima, distingim els dos costats.
export function formatAngle(tiltDeg: number) {
  const angle = 90 - tiltDeg;
  if (Math.abs(angle - 45) > 1) return angle.toFixed(0) + '°';
  const rounded = angle.toFixed(1);
  if (rounded === '45.0' && angle !== 45) return angle < 45 ? '<45°' : '>45°';
  return rounded.replace('.', ',') + '°';
}

type Tirada = { down: boolean[]; pubilla: number | null; used: number; multiplier: number };

function decisiva(index: number, { down, pubilla, used, multiplier }: Tirada) {
  const mask = down.slice();
  mask[index] = false;
  const dreta = scoreTirada(mask, pubilla, used, multiplier);
  mask[index] = true;
  const tombada = scoreTirada(mask, pubilla, used, multiplier);
  // Amb quatre encara es pot tornar a llançar. La sisena sempre converteix bitlla en llenya.
  return dreta.knocked === 5 || (used >= BITLLOTS_PER_TIRADA && tombada.knocked === 5);
}

// Temps de simulació, independent de la càmera lenta i dels FPS.
export class Tentineig {
  private moviment = Array<number>(6).fill(-Infinity);
  private candidata = -1;
  private inici = 0;
  private fixada = false;
  private properBatec = 0;
  private acabat = false;
  // Recordem si hi ha hagut primer pla per triar la celebració final.
  activat = false;

  actualitza(angles: number[], velocitats: number[], temps: number, tirada: Tirada) {
    if (this.acabat) return null;
    // Marge breu per als canvis de sentit. Comptem també les altres bitlles en plena caiguda.
    let index = -1;
    let competicio = false;
    velocitats.forEach((velocitat, i) => {
      if (velocitat > 0.25) this.moviment[i] = temps;
      if (temps - this.moviment[i] > 0.22) return;
      if (index >= 0) competicio = true;
      index = i;
    });
    const angle = angles[index];
    if (competicio || index < 0 || angle <= 1 || angle >= 57 || !decisiva(index, tirada)
      || (this.fixada && this.candidata !== index)) {
      this.candidata = -1;
      this.acabat = this.fixada;
      return null;
    }
    if (this.candidata !== index) {
      this.candidata = index;
      this.inici = temps;
    }
    const durada = temps - this.inici;
    const espera = 0.9;
    const llindar = angle > 33 && velocitats[index] > 0.25;
    const detall = durada >= espera;
    if (!llindar && !detall && !this.fixada) return null;
    this.fixada = true;
    if (durada >= espera + 3) {
      this.acabat = true;
      return null;
    }
    if (detall) this.activat = true;
    const intensitat = Math.min(1, Math.max(0, durada - espera) / 2);
    const batec = detall && temps >= this.properBatec;
    if (batec) this.properBatec = temps + 0.74 - 0.32 * intensitat;
    return { index, llindar, detall, batec, intensitat };
  }
}
