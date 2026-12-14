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

## Estat
Pla inicial, no implementació visual. Referències encara no inspeccionades en imatge ni captures executades. No es considera complet segons World Taste.
