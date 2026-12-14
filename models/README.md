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
