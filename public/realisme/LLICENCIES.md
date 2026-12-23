# Recursos del mode realisme

Els recursos de la taula són de [Poly Haven](https://polyhaven.com) amb llicència **CC0** (domini públic). Els de `vilanova/` són propis.

| Fitxer | Recurs original | Canvis |
|---|---|---|
| `entorn_1k.hdr` | [Palermo Park](https://polyhaven.com/a/palermo_park) (Andreas Mischok), HDR 1k | cap |
| `entorn_4k.jpg` | [Palermo Park](https://polyhaven.com/a/palermo_park), JPG tonemapped | reduït a 4096×2048 |
| `terra_*` | [Forest Ground 04](https://polyhaven.com/a/forest_ground_04), 2k | color ajustat a sauló (terra de pista), recomprimit |
| `fusta_*` | [Oak Veneer 01](https://polyhaven.com/a/oak_veneer_01), 1k | recomprimit |
| `ferro_*` | [Rusty Metal 04](https://polyhaven.com/a/rusty_metal_04) | reduït a 512 px |
| `vilanova_entorn_1k.hdr` | [Wide Street 01](https://polyhaven.com/a/wide_street_01), HDR 1k | cap |
| `cel-vilanova.jpg` | [Kloofendal 48d Partly Cloudy Pure Sky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) | panorama reduït a 4096 × 2048 |
| `bark.jpg` | [Pine Tree 01](https://polyhaven.com/a/pine_tree_01) | textura d’escorça reduïda a 512 px |

A Vilanova, el panorama només cobreix el cel. Wide Street 01 aporta llum indirecta mitjançant l’HDR. La pista i el parc es construeixen al joc.

Els mapes de detall del metall galvanitzat i de la pintura, i el relleu de l’escorça, es calculen al joc (`src/game/materials-pbr.ts`).

## `vilanova/`: textures pròpies

Surten de les fotos del camp fetes pel propietari del projecte (desembre), amb `scripts/vilanova_fotos.py`. Només són retalls rectificats, sense persones, matrícules ni metadades. Les fotos originals no es distribueixen.

| Fitxer | Contingut |
|---|---|
| `saulo*.jpg` | Gra real del sauló (2,1 m que es repeteixen), amb normal i oclusió/rugositat derivades |
| `trepig.jpg` | Relleu de sorra remoguda, calculat (cap foto) |
| `barra.jpg` | Barres de formigó blanc entre pistes |
| `plafo.webp` | Plafó municipal «Bitlles catalanes». Inclou la marca de l'Ajuntament de Vilanova i la Geltrú |
| `pancarta.webp` | Pancarta del club |
| `plaques.webp` | Plaques 1–16, dibuixades amb xifres de plantilla |
| `taulons.jpg` | Tancat de fusta de la terrassa |
| `bardissa.jpg`, `pins.webp`, `alzines.webp`, `arbreda.webp` | Vegetació, retallada del cel |
