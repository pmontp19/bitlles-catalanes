// Resolució interna adaptativa del realisme. Pur: rep temps de fotograma i diu a quin nivell renderitzar.
// El TAA reconstrueix la imatge a la mida de la pantalla, així que baixar un nivell quasi no es nota.

/** Escala de cada nivell. A l'últim també s'apaguen l'oclusió, el contacte i la llum volumètrica. */
export const NIVELLS = [1, 0.85, 0.72, 0.6, 0.6] as const;

const FINESTRA = 40;
/** Per sobre de 20 ms no arribem a 50 fps; per sota de 17,6 ms tenim els 60 assegurats. */
const LENT = 20, FLUID = 17.6;

export class Resolucio {
  nivell = 0;
  private suma = 0;
  private n = -60; // Els primers fotogrames compilen shaders: no compten.
  private bones = 0;
  private espera = 5;
  /** Mitjana abans de l'últim canvi i sentit del canvi, per saber si ha servit. */
  private abans = 0;
  private sentit = 0;
  /** Finestres sense provar res, quan el límit no és la GPU (mode d'estalvi a 30 fps, CPU...). */
  private pausa = 0;

  /** Temps d'un fotograma en ms. Torna true si ha canviat el nivell. */
  mesura(ms: number): boolean {
    if (ms > 250) return false; // Pestanya amagada o càrrega.
    this.n++;
    if (this.n <= 0) return false;
    this.suma += ms;
    if (this.n < FINESTRA) return false;
    const mitjana = this.suma / this.n;
    this.suma = this.n = 0;
    const abans = this.nivell;
    this.decideix(mitjana);
    return this.nivell !== abans;
  }

  private decideix(mitjana: number) {
    const { sentit } = this;
    this.sentit = 0;
    if (this.pausa > 0) { this.pausa--; return; }
    if (sentit > 0 && mitjana > this.abans * 0.94 && mitjana > LENT) {
      // Baixar no ha servit: el límit és en un altre lloc. Recuperem la nitidesa.
      this.nivell--;
      this.pausa = 30;
      return;
    }
    if (sentit < 0 && mitjana > LENT) this.espera = Math.min(80, this.espera * 2);
    if (mitjana > LENT) {
      this.bones = 0;
      if (this.nivell < NIVELLS.length - 1) this.canvia(1, mitjana);
    } else if (mitjana < FLUID && this.nivell > 0) {
      if (++this.bones >= this.espera) { this.bones = 0; this.canvia(-1, mitjana); }
    } else this.bones = 0;
  }

  private canvia(sentit: number, mitjana: number) {
    this.nivell += sentit;
    this.sentit = sentit;
    this.abans = mitjana;
  }
}
