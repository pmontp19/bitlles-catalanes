# World Taste — Bitlla!
 
WORLD: pistes de bitlles catalanes reals, començant per Vilanova.
TIME: tarda mediterrània clara; variants estacionals separades.
HERO SHOT: cinc bitlles tombades, una dreta, càmera baixa i pols residual.
DIRECTION: realisme mediterrani costumista (adaptació de la direcció 14).
CAMERA: primera persona per apuntar, seguiment i detall arran de terra.
DIALS: REALISM 9 · DENSITY 7 · LIFE 8.

## Base
La branca main és la versió 3D (Three.js 0.170, Rapier, TypeScript). No migrar des de claude/joc-bitlles (2D històric). Mantenir constants, rules i physics independents del render; no modificar la plantada diària competitiva amb mecàniques de campanya.

## Referències i objectius
Reutilitzar docs/referencies/README.md: camp de Sils, Llofriu i Sant Cugat per al terreny i decorat; bitlles de primer pla i material de Salomó per fusta i desgast; Sant Martí Sarroca per postura i moviment. Afegir 2–3 fotos específiques per cada vista, amb autoria i llicència. No empaquetar fotos de referència. Inspeccionar-les abans de fixar valors de llum/color; els valors artístics actuals són hipòtesis fins a la comparació visual.

## Ordre de treball
1. Terreny: sauló, calç, grava agrupada, contacte coherent.
2. Cel i llum: un sol coherent amb HDR, ombres de contacte i perspectiva atmosfèrica; evitar profunditat de camp excessiva.
3. Vegetació i decorat: conservar escenari-vilanova.ts, afegir detall de primer pla i varietat de siluetes, sense perjudicar lectura de la plantada. No afegir aigua si no correspon al lloc.
4. Material i moviment: fusta, anelles, impacte, pols i moviment físic; després espectadors i àudio ambiental.
5. Validació: adaptar world-check de https://github.com/StarKnightt/world-taste al GameScene existent, no substituir el motor. Exposar vistes fixes hero, wide, eye, reverse i motion; mode ?hud=0, ?cam=hero i càmera lenta 0,25x sense alterar puntuació. Comparar captures amb fotos i anotar diferències. Dues iteracions per sistema. No donar per acabat sense captures.
6. Rendiment: conservar ?q=baixa; mesurar en mòbil real, DPR màxim 2 i pressupost de recursos actual ~7,5 MB. Proves de regles, typecheck, build i e2e; Monte Carlo si canvia la física.

## Campanya (issue #1)
Mode independent, no alterar tutorial, partida ràpida ni plantada diària.
- P1: confiança i temor per veí, acotats, conseqüències causals; crònica d'esdeveniments significatius (actor, acció, causa, conseqüència). Persistència local versionada i migració de desats.
- P2: gira per pistes, calendari i estacions, clima i decisions econòmiques (llenya, menjar, reparacions). Introducció gradual.
- P3: desgast visible per bitllot amb reparació; qualsevol efecte físic ha de ser explícit abans del llançament.
- P4: rumors traçables i reaccions dels espectadors; evitar propagació opaca.
- Proves: determinisme amb llavor, límits d'afinitat, desat/recuperació, no regressió de la diària, casos de crònica i balanç. Regles pures a mòduls de campanya; render només consumeix estat.

## Vilanova · comprovació

![Cinc tombades i una dreta](vilanova/hero.png)

La pista conserva els cordills, el cap groc i la direcció del sol de l’HDR de Vilanova. Les [fotos de referència](referencies/README.md) mostren altres camps catalans. Serveixen per comparar fusta, contacte, llum i proporcions. Els [recursos del joc](../public/realisme/LLICENCIES.md) es carreguen com abans. L’herba, la grava i els aplaudiments es generen al joc.

Amb el joc en marxa, obre `/?cam=hero&q=baixa`. Les altres vistes són `wide`, `eye`, `reverse` i `motion`. Amb `?hud=0` s’obre directament la vista principal sense interfície. El mode de captura crea un camp Rapier independent de 9,5 m. No escriu cap resultat. A `motion`, `window.__worldTaste.setTimeScale(0.25)` alenteix la reproducció i `setTimeScale(1)` recupera el ritme. El pas físic es manté a 1/120 s.

Per repetir la comprovació amb [world-taste](https://github.com/StarKnightt/world-taste) al directori germà, Playwright i Chromium disponibles, executa `npm run build` i `npm run preview -- --port 4173`. En una altra terminal executa

```sh
node scripts/referencies.mjs
node ../world-taste/skills/world-taste/scripts/world-check.mjs --url 'http://localhost:4173/?q=baixa' --refs refs --out .world-check --wait 45000
node scripts/campanya.cjs
npm run e2e
```

El primer control mostrava les bitlles encara dretes a 1,65 s. La presa definitiva usa 5,3 s. La càmera lenta arrenca just abans de l’impacte. A la primera comparació el sauló era massa clar i la fusta massa brillant. S’han reduït exposició i vernís, agrupat la grava i afegit llum de rebot. Després s’ha desplaçat la càmera per separar la bitlla del rètol i mostrar la tanca a la vista a peu dret.

La pista és més oberta que la de Llofriu i té menys ombres d’arbres. S’ha conservat la llum de la panoràmica per mantenir la coherència amb el fons i la lectura de la plantada. Falta mesurar el rendiment en un telèfon amb GPU i enregistrar el vídeo a 1080p i 60 fps. La reacció del públic és sonora. La gira queda per a les altres pistes.

[Informe del control](vilanova/report.md) · [Comparativa i seqüència a 0,25×](vilanova/contact-sheet.png) · [Autors, originals i llicències de les fotografies reproduïdes a escala reduïda](referencies/README.md)

El control amb Chromium i SwiftShader a 640 × 360 en qualitat baixa ha completat les cinc vistes sense errors obligatoris. El contrast de `eye` ha passat de 0,071 a 0,135. El de `motion` és 0,141. Tots dos queden per sota del 0,207 de les referències. Les captures i les fotografies queden fora de la compilació.

| Tirada del joc | Referència de Michael Holloway, CC BY-SA 4.0 |
| --- | --- |
| ![Vilanova](vilanova/hero.png) | ![Bitlles tombades](referencies/bitlles-i-bitllot-tombats.jpg) |
