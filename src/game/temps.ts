export const hores = {
  mati: 'Matí · 8 h',
  migdia: 'Migdia · 13 h',
  tarda: 'Tarda · 17 h',
  vespre: 'Capvespre · 20 h',
  nit: 'Nit · 22 h',
};
export const cels = { sol: 'Clar', nuvol: 'Ennuvolat', pluja: 'Pluja', boira: 'Boira' };
export type Ambient = { rebot?: boolean; hora: keyof typeof hores; temps: keyof typeof cels };
export function ambient(hora?: string | null, temps?: string | null): Ambient {
  return {
    hora: hora && Object.hasOwn(hores, hora) ? (hora as Ambient['hora']) : 'tarda',
    temps: temps && Object.hasOwn(cels, temps) ? (temps as Ambient['temps']) : 'sol',
  };
}
