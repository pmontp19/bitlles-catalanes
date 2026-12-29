// Capa 2D sobre l'escena amb el feedback del gest (com Flick Kick, Bowling King o Golf Clash):
// - el traç del dit, del color de la zona on caurà el bitllot (blau curt, verd bé, vermell llarg);
// - un indicador de força al costat del dit, amb la franja que arriba a tombar bitlles;
// - una fletxa d'efecte quan el gest fa corba.
// Després de llançar, el traç s'esvaeix.
import type { Pt } from './input';
import type { Zona } from './scene';

const COLOR: Record<Zona, string> = { curt: '#7fb2ff', be: '#3ecf6e', llarg: '#ff6a4a' };
const TEXT: Record<Zona, string> = { curt: 'curt', be: 'bé!', llarg: 'llarg' };

/** Reserva espai per al vent i l'etiqueta de força a dalt, i per al bastidor a baix. */
export function gaugeBounds(y: number, r: Pick<DOMRect, 'top' | 'bottom' | 'height'>) {
  const curt = r.height < 460;
  const top = r.top + (curt ? 110 : 70);
  const bottom = r.bottom - 110;
  const gh = curt ? Math.max(1, Math.min(100, bottom - top)) : 120;
  const gy = Math.max(top, Math.min(y - gh / 2, bottom - gh));
  return { gh, gy };
}

export class GestFx {
  previous?: number;
  private ctx: CanvasRenderingContext2D;
  private path: Pt[] = [];
  private zona: Zona = 'curt';
  private spin = 0;
  private power = 0;
  private good: [number, number] | null = null;
  private fade = 0; // 0 = visible; > 0 = s'esvaeix
  private dpr = 1;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
  }

  resize(w: number, h: number) {
    this.dpr = Math.min(devicePixelRatio, 2);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
  }

  update(path: Pt[], zona: Zona, spin: number, power: number, good: [number, number] | null) {
    // L'origen del traç ha de coincidir sempre amb el que fa servir la punteria.
    this.path = path;
    this.zona = zona;
    this.spin = spin;
    this.power = power;
    this.good = good;
    this.fade = 0;
  }

  release() { if (this.path.length) this.fade = 0.0001; }
  clear() {
    this.path = [];
    this.fade = 0;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  draw(dt: number) {
    if (this.path.length < 2) return;
    const c = this.ctx;
    const r = this.canvas.getBoundingClientRect();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    let alpha = 1;
    if (this.fade > 0) {
      this.fade += dt;
      alpha = Math.max(0, 1 - this.fade / 0.28);
      if (alpha <= 0) { this.path = []; return; }
    }
    c.setTransform(this.dpr, 0, 0, this.dpr, -r.left * this.dpr, -r.top * this.dpr);
    c.globalAlpha = alpha;
    c.lineCap = 'round';
    c.lineJoin = 'round';

    // Traç del dit: vora fosca per llegir-se sobre qualsevol fons i color de la zona.
    const line = (w: number, style: string) => {
      c.beginPath();
      this.path.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
      c.lineWidth = w;
      c.strokeStyle = style;
      c.stroke();
    };
    line(10, 'rgba(20,24,22,.45)');
    line(6, COLOR[this.zona]);

    const a = this.path[0];
    const b = this.path[this.path.length - 1];
    // Punt d'inici (on has posat el dit).
    c.beginPath(); c.arc(a.x, a.y, 9, 0, Math.PI * 2); c.fillStyle = 'rgba(255,255,255,.9)'; c.fill();

    // Fletxa d'efecte: cap a on es desviarà el bitllot (spin > 0 → esquerra).
    const efecte = Math.abs(this.spin) >= 0.12;
    const dir = this.spin > 0 ? -1 : 1;
    if (efecte && this.fade === 0) {
      const x = Math.max(r.left + 28, Math.min(r.right - 28, b.x + dir * 42));
      const y = Math.max(r.top + 44, b.y - 30);
      c.beginPath();
      c.moveTo(x - dir * 13, y + 18);
      c.quadraticCurveTo(x - dir * 13, y, x + dir * 12, y);
      c.moveTo(x + dir * 5, y - 7); c.lineTo(x + dir * 12, y); c.lineTo(x + dir * 5, y + 7);
      c.lineWidth = 7; c.strokeStyle = 'rgba(20,24,22,.6)'; c.stroke();
      c.lineWidth = 3; c.strokeStyle = '#fffaf0'; c.stroke();
      label(c, 'efecte', x, y - 16);
    }

    // Indicador de força al costat del dit.
    if (this.fade === 0) {
      const side = efecte ? -dir : b.x > r.left + r.width * 0.7 ? -1 : 1;
      const gx = Math.max(r.left + 26, Math.min(r.right - 26, b.x + side * 58));
      const gw = 12;
      const { gh, gy } = gaugeBounds(b.y, r);
      c.fillStyle = 'rgba(20,24,22,.55)';
      roundRect(c, gx - gw / 2 - 3, gy - 3, gw + 6, gh + 6, 9); c.fill();
      c.fillStyle = COLOR[this.zona];
      const fh = gh * Math.max(0.02, this.power);
      roundRect(c, gx - gw / 2, gy + gh - fh, gw, fh, 6); c.fill();
      // La franja continua visible quan el jugador s'ha passat de força.
      if (this.good) {
        const [p0, p1] = this.good;
        const y = gy + gh * (1 - p1), h = Math.max(3, gh * (p1 - p0));
        c.fillStyle = 'rgba(62,207,110,.8)';
        c.fillRect(gx - gw / 2, y, gw, h);
        c.fillStyle = '#fffaf0';
        for (const vora of [y, y + h]) c.fillRect(gx - gw / 2 - 3, vora - 1, gw + 6, 2);
      }
      if (this.previous !== undefined) {
        const y = gy + gh * (1 - this.previous);
        const x = gx + side * 16;
        c.fillStyle = '#172d23';
        c.beginPath(); c.moveTo(x - side * 6, y); c.lineTo(x + side * 4, y - 6);
        c.lineTo(x + side * 4, y + 6); c.closePath();
        c.lineWidth = 2; c.strokeStyle = '#fffaf0'; c.stroke(); c.fill();
      }
      // El cursor marca la força exacta fins i tot sobre la franja del mateix color.
      const nivell = gy + gh - fh;
      c.fillStyle = '#172d23';
      roundRect(c, gx - gw / 2 - 5, nivell - 3, gw + 10, 6, 3); c.fill();
      c.fillStyle = '#fffaf0';
      c.fillRect(gx - gw / 2 - 3, nivell - 1, gw + 6, 2);
      label(c, TEXT[this.zona], gx, gy - 12);
    }
    c.globalAlpha = 1;
  }
}

function label(c: CanvasRenderingContext2D, t: string, x: number, y: number) {
  c.font = '800 15px system-ui, -apple-system, sans-serif';
  c.textAlign = 'center';
  c.lineWidth = 4;
  c.strokeStyle = 'rgba(20,24,22,.7)';
  c.strokeText(t, x, y);
  c.fillStyle = '#fffaf0';
  c.fillText(t, x, y);
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
