# Recursos del mode realisme

Tots els recursos són de [Poly Haven](https://polyhaven.com) amb llicència **CC0** (domini públic).

| Fitxer | Recurs original | Canvis |
|---|---|---|
| `entorn_1k.hdr` | [Palermo Park](https://polyhaven.com/a/palermo_park) (Andreas Mischok), HDR 1k | cap |
| `entorn_4k.jpg` | [Palermo Park](https://polyhaven.com/a/palermo_park), JPG tonemapped | reduït a 4096×2048 |
| `terra_*` | [Forest Ground 04](https://polyhaven.com/a/forest_ground_04), 2k | color ajustat a sauló (terra de pista), recomprimit |
| `fusta_*` | [Oak Veneer 01](https://polyhaven.com/a/oak_veneer_01), 1k | recomprimit |
| `ferro_*` | [Rusty Metal 04](https://polyhaven.com/a/rusty_metal_04) | reduït a 512 px |
| `herba_*` | [Grass Ground](https://polyhaven.com/a/grass_ground), 1k | recomprimit; ARM reduït a 512 px |
| `vilanova_entorn_1k.hdr` | [Wide Street 01](https://polyhaven.com/a/wide_street_01), HDR 1k | cap |
| `cel-vilanova.jpg` | [Kloofendal 48d Partly Cloudy Pure Sky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) | panorama reduït a 4096 × 2048 |
| `bark.jpg` | [Pine Tree 01](https://polyhaven.com/a/pine_tree_01) | textura d’escorça reduïda a 512 px |
| `twig.webp` | [Pine Tree 01](https://polyhaven.com/a/pine_tree_01) | retall de branquillons amb màscara de transparència |
| `leaves.webp` | [Tree Small 02](https://polyhaven.com/a/tree_small_02) | retall de fulles amb màscara de transparència |

A Vilanova, el panorama només cobreix el cel. Wide Street 01 aporta llum indirecta mitjançant l’HDR. La pista i el parc es construeixen al joc.

Els mapes de detall del metall galvanitzat i de la pintura, i el relleu de l’escorça, es calculen al joc (`src/game/materials-pbr.ts`).
