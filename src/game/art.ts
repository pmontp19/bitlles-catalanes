// Il·lustracions en SVG (cadenes pures) per al llibret de regles, el qüestionari i la interfície.
// Formes tretes del reglament i de les fotos de docs/referencies. Colors: `currentColor` = tinta.
import { BITLLOTS, type BitllotKind } from './rules';

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

// Una mateixa peça tornejada per a les icones, les cotes i el transportador.
// Escala de la bitlla: 55 unitats per 510 mm, base de 90 i cap de 65.
const PIN_PATH = 'M5.15 60 L5.55 29 Q5.6 28 6.05 27.5 C4.8 25 7.8 21.5 7.8 17 L7.8 11.25 A3.5 3.5 0 1 1 12.2 11.25 L12.2 17 C12.2 21.5 15.2 25 13.95 27.5 Q14.4 28 14.45 29 L14.85 60Z';
const CLUB_PATH = 'M4 15 Q4 3.3 14.5 3.3 C26 3.3 32 3.2 39 5.4 S47 9.2 56 9.2 L80 9.5 Q86 7.2 86 15 Q86 22.8 80 20.5 L56 20.8 C47 20.8 46 22.4 39 24.6 S26 26.7 14.5 26.7 Q4 26.7 4 15Z';
let serial = 0;

function bitlla(id: string, pubilla = false): string {
  return `<defs>
    <linearGradient id="${id}">
      <stop stop-color="#80502d"/><stop offset=".23" stop-color="#e6b778"/><stop offset=".36" stop-color="#f6d29a"/>
      <stop offset=".68" stop-color="#c88a50"/><stop offset=".92" stop-color="#8f522b"/><stop offset="1" stop-color="#b07c4a"/>
    </linearGradient>
    <radialGradient id="${id}-cap" cx=".32" cy=".24" r=".76">
      <stop stop-color="${pubilla ? '#fff7b2' : '#ffe5b6'}"/><stop offset=".5" stop-color="${pubilla ? '#ffcf14' : '#cf9056'}"/>
      <stop offset="1" stop-color="${pubilla ? '#b67500' : '#774222'}"/>
    </radialGradient>
    <linearGradient id="${id}-ferro">
      <stop stop-color="#241f1b"/><stop offset=".25" stop-color="#8d8a7f"/><stop offset=".44" stop-color="#514b44"/>
      <stop offset=".85" stop-color="#29231e"/><stop offset="1" stop-color="#635d54"/>
    </linearGradient>
  </defs>
  <path d="${PIN_PATH}" fill="url(#${id})" stroke="#57361f" stroke-width=".6"/>
  <circle cx="10" cy="8.5" r="3.5" fill="url(#${id}-cap)" stroke="#57361f" stroke-width=".5"/>
  <path d="M7.8 15h4.4" stroke="#e8b839" stroke-width="1.1"/>
  <path d="M7.8 16.5h4.4" stroke="#af3124" stroke-width="1.5"/>
  <path d="M7.5 30q1.2 4 .3 11t-.3 11 M11 31q2 5 1 11t.6 13 M11 55q-1-3-.4-8" fill="none" stroke="#77431c" stroke-width=".36" opacity=".42"/>
  <path d="M6 27.4q4 1.1 8 0 M5.6 39q4.4.8 8.8 0 M5.6 40.3q4.4.8 8.8 0 M5.4 54q4.6.7 9.2 0" fill="none" stroke="#6e3b1a" stroke-width=".5" opacity=".78"/>
  <path d="M5.15 57.4q4.85.7 9.7 0V60q-4.85.6-9.7 0Z" fill="url(#${id}-ferro)" stroke="#322a24" stroke-width=".45"/>`;
}

/** Bitlla petita per a la interfície (fusta, cap pintat opcional). */
export function pinIcon(opts: { down?: boolean; pubilla?: boolean; w?: number } = {}): string {
  const w = opts.w ?? 12;
  return `<svg class="pin-ico ${opts.down ? 'down' : ''}" viewBox="0 0 20 62" width="${w}" height="${(w * 62) / 20}" aria-hidden="true">
    ${bitlla('pin-' + serial++, opts.pubilla)}
  </svg>`;
}

/** El mànec té la meitat del diàmetre del cos. La cinta s'enrotlla només a l'empunyadura. */
function bitllot(kind: BitllotKind, id: string): string {
  const accent = hex(BITLLOTS[kind].color);
  const wood = kind === 'boix' || kind === 'alzina' ? accent : '#ba814a';
  return `<defs>
    <linearGradient id="${id}" x2="0" y2="1">
      <stop stop-color="#61391b"/><stop offset=".11" stop-color="${wood}"/><stop offset=".24" stop-color="${kind === 'boix' ? '#fff1be' : '#edbe88'}"/>
      <stop offset=".54" stop-color="${wood}"/><stop offset=".91" stop-color="${kind === 'boix' ? '#9a612c' : '#633418'}"/><stop offset="1" stop-color="#aa6b3b"/>
    </linearGradient>
    <linearGradient id="${id}-grip" x2="0" y2="1">
      <stop stop-color="#352413" stop-opacity=".48"/><stop offset=".22" stop-color="#fff5c8" stop-opacity=".51"/>
      <stop offset=".47" stop-color="#fff" stop-opacity="0"/><stop offset=".9" stop-color="#24140c" stop-opacity=".56"/><stop offset="1" stop-color="#231509" stop-opacity=".2"/>
    </linearGradient>
  </defs>
  <path d="${CLUB_PATH}" fill="url(#${id})" stroke="#4d2d18" stroke-width="1"/>
  <path d="M9 10Q18 4 37 9 M7 14Q13 11 22 13T43 13 M10 20C18 23 25 15 40 20 M14 20Q25 16 32 18" fill="none" stroke="#552e18" stroke-width=".7" opacity=".43"/>
  <path d="M10 8Q18 5 29 7 M16 15Q29 19 39 15" fill="none" stroke="#fff4cc" stroke-width=".85" opacity=".53"/>
  <path d="M30 4Q28 15 30 26M32.4 4.3Q30.4 15 32.4 25.7" fill="none" stroke="#593319" stroke-width=".7" opacity=".68"/>
  <path d="M48 9Q46 15 48 21L80 20.5Q78 15 80 9.5Z" fill="url(#${id}-grip)"/>
  ${kind === 'cinta' ? `<rect x="53" y="8.7" width="24" height="12.6" rx="1" fill="${accent}"/>
    <path d="M56 9l4 12m2-12 4 12m2-12 4 12" stroke="#dbeafa" stroke-width="1" opacity=".73"/>
    <rect x="53" y="8.7" width="24" height="12.6" rx="1" fill="url(#${id}-grip)" stroke="#1b3c58" stroke-width=".7"/>` : ''}
  ${kind === 'torcat' ? `<path d="M10 5Q15 16 28 26L36 25Q20 14 17 3.8Z M25 3.8Q29 13 44 22L50 20.6Q38 14 33 4.4Z" fill="${accent}" stroke="#3b5323" stroke-width=".7"/>
    <path d="M13 7l5-.4M28 7l6 .5" stroke="#e9f6b5" stroke-width="2" opacity=".52"/>` : ''}
  <path d="M80 9.5Q78 15 80 20.5" fill="none" stroke="#4d2d18" stroke-width="1"/>
  <path d="M50 11L78 11.4" stroke="#fff1d8" stroke-linecap="round" opacity=".53"/>`;
}

export function clubIcon(kind: BitllotKind, w = 64): string {
  return `<svg class="club-ico" viewBox="0 0 90 30" width="${w}" height="${w / 3}" aria-hidden="true">
    ${bitllot(kind, 'club-' + serial++)}
  </svg>`;
}

/** Plantada vista des de dalt: 6 bitlles (0-2 davant, 3-5 darrere). */
export function plantadaSvg(down: boolean[] = [false, false, false, false, false, false], pubilla: number | null = null, size = 160): string {
  const pos = [[40, 100], [80, 100], [120, 100], [40, 60], [80, 60], [120, 60]];
  const pins = pos.map(([x, y], i) => {
    if (down[i]) {
      const a = [25, -40, 60, -15, 35, -65][i];
      return `<g transform="translate(${x} ${y}) rotate(${a})"><rect x="-6" y="-26" width="12" height="30" rx="5" fill="#d9b483" stroke="currentColor" stroke-width="1.5" opacity=".55"/><circle cx="0" cy="-27" r="5" fill="#d9b483" stroke="currentColor" stroke-width="1.5" opacity=".55"/></g>`;
    }
    const pub = i === pubilla;
    return `<g><circle cx="${x}" cy="${y}" r="15" fill="#e8c38c" stroke="currentColor" stroke-width="2"/><circle cx="${x}" cy="${y}" r="7" fill="${pub ? '#f2b705' : '#f3dcb4'}" stroke="currentColor" stroke-width="1.5"/></g>`;
  }).join('');
  return `<svg class="art" viewBox="0 0 160 140" width="${size}" role="img" aria-label="Plantada vista de dalt">
    <line x1="10" y1="100" x2="150" y2="100" stroke="currentColor" stroke-width="1" stroke-dasharray="4 3" opacity=".6"/>
    ${pins}
    <text x="80" y="132" text-anchor="middle" font-size="9" fill="currentColor" opacity=".75">línia de plantada ↓ tirador</text>
  </svg>`;
}

/** Bitlla inclinada `deg` graus respecte al terra, amb l'angle de 45° marcat. */
export function angleSvg(deg: number, showLimit = true): string {
  return `<svg class="art" viewBox="0 0 220 130" role="img" aria-label="Bitlla inclinada ${deg} graus respecte al terra">
    <line x1="20" y1="118" x2="210" y2="118" stroke="currentColor" stroke-width="2"/>
    ${showLimit ? '<path d="M70 118 L170 18" stroke="#b8322a" stroke-width="1.6" stroke-dasharray="5 4"/><text x="174" y="20" fill="#b8322a" font-size="12" font-weight="700">45°</text>' : ''}
    <g transform="rotate(${90 - deg} 70 118)"><g transform="translate(70 118) scale(1.7) translate(-10 -60)">${bitlla('angle-' + deg)}</g></g>
    <path d="M128 118 A58 58 0 0 0 ${70 + 58 * Math.cos((deg * Math.PI) / 180)} ${118 - 58 * Math.sin((deg * Math.PI) / 180)}" fill="none" stroke="currentColor" stroke-width="1.2"/>
    <text x="${78 + 70 * Math.cos((deg * Math.PI) / 360)}" y="${122 - 70 * Math.sin((deg * Math.PI) / 360)}" font-size="14" font-weight="700" fill="currentColor">${deg}°</text>
  </svg>`;
}

/** Fitxa tècnica: bitlla i bitllot amb cotes del reglament. */
export function materialSvg(): string {
  return `<svg class="art wide" viewBox="0 0 300 190" role="img" aria-label="Mides de la bitlla i del bitllot">
    <g transform="translate(40 10) scale(2.6)">${bitlla('material-pin')}</g>
    <g stroke="currentColor" stroke-width="1" fill="currentColor" font-size="10">
      <line x1="30" y1="23" x2="30" y2="166"/><line x1="26" y1="23" x2="34" y2="23"/><line x1="26" y1="166" x2="34" y2="166"/>
      <text x="22" y="98" text-anchor="middle" transform="rotate(-90 22 98)" stroke="none">510 mm</text>
      <text x="66" y="12" text-anchor="middle" stroke="none">cap 65 mm</text>
      <text x="75" y="182" text-anchor="middle" stroke="none">base 90 mm · anella de ferro</text>
    </g>
    <g transform="translate(143 70) scale(1.6)">
      ${bitllot('alzina', 'material-club')}
    </g>
    <g stroke="currentColor" stroke-width="1" fill="currentColor" font-size="10">
      <line x1="149" y1="130" x2="281" y2="130"/><line x1="149" y1="126" x2="149" y2="134"/><line x1="281" y1="126" x2="281" y2="134"/>
      <text x="215" y="146" text-anchor="middle" stroke="none">bitllot: 280 mm</text>
      <text x="180" y="62" text-anchor="middle" stroke="none">base 80 mm</text>
      <text x="255" y="62" text-anchor="middle" stroke="none">mànec 40 mm</text>
    </g>
  </svg>`;
}

/** Pista vista de dalt amb les distàncies de cada categoria. */
export function pistaSvg(): string {
  const rows: [number, string][] = [[6.5, 'benjamí'], [8, 'aleví'], [9.5, 'infantil, femení'], [11.5, 'masculí']];
  const y = (m: number) => 20 + m * 12;
  return `<svg class="art wide" viewBox="0 0 300 190" role="img" aria-label="Distàncies de llançament per categoria">
    <rect x="20" y="12" width="70" height="${y(13) - 12}" fill="#e8d5b2" stroke="currentColor" stroke-width="1.2"/>
    <g fill="#c99a62" stroke="currentColor" stroke-width=".8">${[0, 1, 2].map((i) => `<circle cx="${43 + i * 12}" cy="${y(0)}" r="4"/><circle cx="${43 + i * 12}" cy="${y(0) - 9}" r="4"/>`).join('')}</g>
    ${rows.map(([m, cat]) => `<line x1="20" y1="${y(m)}" x2="90" y2="${y(m)}" stroke="#b8322a" stroke-width="1.4"/><text x="100" y="${y(m) + 4}" font-size="11" fill="currentColor"><tspan font-weight="700">${String(m).replace('.', ',')} m</tspan> · ${cat}</text>`).join('')}
    <text x="100" y="${y(0) + 4}" font-size="11" fill="currentColor" font-weight="700">línia de plantada</text>
  </svg>`;
}
