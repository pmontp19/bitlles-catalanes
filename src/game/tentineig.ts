// Temps de simulació, independent de la càmera lenta i dels FPS.
export class Tentineig {
  private pistes = Array.from({ length: 6 }, () => ({ angle: 0, inici: -1, moviment: -1 }));
  private protagonista = -1;
  private inici = 0;
  private properBatec = 0;
  private acabat = false;

  get activat() { return this.protagonista >= 0; }

  actualitza(angles: number[], temps: number) {
    const pausa = { index: -1, batec: false, intensitat: 0 };
    if (this.acabat) return pausa;
    angles.forEach((angle, i) => {
      const p = this.pistes[i];
      // Accepta canvis de sentit breus, però descarta bitlles immòbils o ja estirades.
      if (angle > 1 && angle < 57 && Math.abs(angle - p.angle) >= 0.35) {
        if (temps - p.moviment > 0.22) p.inici = temps;
        p.moviment = temps;
        p.angle = angle;
      }
      if (angle >= 57 || temps - p.moviment > 0.22) p.inici = -1;
      if (!this.activat && p.inici >= 0 && temps - p.inici >= 0.9) {
        this.protagonista = i;
        this.inici = temps;
      }
    });
    if (!this.activat) return pausa;
    const durada = temps - this.inici;
    if (durada >= 3 || this.pistes[this.protagonista].inici < 0) {
      this.acabat = true;
      return pausa;
    }
    const intensitat = Math.min(1, durada / 2);
    const batec = temps >= this.properBatec;
    if (batec) this.properBatec = temps + 0.74 - 0.32 * intensitat;
    return { index: this.protagonista, batec, intensitat };
  }
}
