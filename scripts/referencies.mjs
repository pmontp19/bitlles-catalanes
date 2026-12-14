// Agrupa les fotos locals per càmera fora del directori públic.
import { copyFile, mkdir } from 'node:fs/promises';
const camp = ['camp-llofriu', 'camp-sils'];
const fusta = ['bitlles-i-bitllot-tombats', 'bitlles-primer-pla'];
const tir = 'tirada-sant-marti-sarroca';
const vistes = {
  hero: fusta,
  wide: camp,
  eye: ['plantada-i-cistell', 'camp-llofriu'],
  reverse: [tir, 'placa-sant-cugat'],
  motion: [tir, 'bitlles-i-bitllot-tombats'],
};
for (const [cam, fotos] of Object.entries(vistes)) {
  await mkdir('refs/' + cam, { recursive: true });
  for (const nom of fotos) await copyFile('docs/referencies/' + nom + '.jpg', 'refs/' + cam + '/' + nom + '.jpg');
}
await copyFile('docs/referencies/README.md', 'refs/CREDITS.md');
