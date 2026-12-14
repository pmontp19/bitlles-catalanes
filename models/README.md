# Material de joc

Obre `bitlles.blend` amb Blender 4.5 LTS per inspeccionar la bitlla, l’anella i el bitllot. El fitxer de taller mostra les peces de costat amb materials de previsualització. El joc carrega `material.glb` i hi aplica les textures de fusta i ferro, els colors de cada pista i la cinta.

Els scripts defineixen les peces en mil·límetres i exporten en metres. L’eix Z de Blender es transforma en Y al GLB. La bitlla i l’anella comparteixen l’origen al terra. El bitllot s’estén de −120 a 160 mm respecte del pivot físic.

Des de l’arrel del projecte, aquesta ordre regenera **tots dos fitxers**. Desa qualsevol retoc manual en una còpia abans d’executar-la.

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/material.py
npm test
npm run build
```

Per exportar retocs manuals des de Blender, torna el bitllot a l’origen i conserva els noms Bitlla, Bitllot i Anella, les UV i l’atribut Color. Exporta en GLB amb Y cap amunt i sense materials. La prova de material comprova els pivots, les alçades, les UV i l’opacitat dels colors.

## Pista de Vilanova

Els tres fitxers de taller següents es poden regenerar per separat. Cada script sobreescriu el seu fitxer de Blender i els recursos associats. Executa'l des de l'arrel del projecte amb la mateixa ordre que per a les bitlles, canviant el nom del script.

| Script | Fitxer de taller | Recurs del joc |
| --- | --- | --- |
| `scripts/saulo.py` | `saulo.blend` | Color, normals i oclusió/rugositat de 2,048 m de sauló periòdic. Mantén els tres JPG al costat del fitxer de Blender. |
| `scripts/entorn.py` | `entorn.blend` | `entorn.glb` amb els muntants, el passamà i les plaques. El joc repeteix les peces al perímetre. |
| `scripts/llum.py` | `llum.blend` | `llum.json` amb quatre posicions del sol. El script també llegeix `bitlles.blend`. |

La llum pren com a referència el 15 de juliol de 2026 a Vilanova i la Geltrú (CEST). S'ha suposat que es tira cap al nord. L'orientació del camp i la distribució dels arbres són aproximacions visuals. El temps i l'hora es trien al menú del joc.
