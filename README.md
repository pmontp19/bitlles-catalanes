# Bitlla!

![Una bitlla dreta a Vilanova](docs/vilanova/saulo-tarda.jpg)

Bitlles catalanes en 3D per al mòbil. Tomba'n cinc i deixa'n una dreta: val 10 punts. Totes sis, només 6.

**Estat:** prototip jugable amb estètica realista. La mecànica, el tutorial, les regles, la plantada del dia i la instal·lació com a app funcionen.

## Hora i temps a Vilanova

Al menú, obre **Hora i temps**. Tria una vista de la pista, la pèrgola, la xurreria o el passeig. Canvia l’hora i el cel per veure’n el resultat. **Aplica** desa les dues preferències en aquest navegador. **Cancel·la** recupera les anteriors. La vista només serveix per explorar l’entorn. Durant la partida torna la càmera de tir.

Les condicions són simulades i visuals. El vent de la partida ràpida, de la campanya i de la plantada diària segueix les regles de cada mode. Pots compartir una combinació afegint `?hora=nit&temps=pluja` a l’adreça del joc. Els paràmetres de l’adreça tenen prioritat quan es carrega la pàgina.

| Paràmetre | Valors |
|---|---|
| `hora` | `mati`, `migdia`, `tarda`, `vespre`, `nit` |
| `temps` | `sol`, `nuvol`, `pluja`, `boira` |

## Campanya de Vilanova

Tria **Campanya de Vilanova** al menú. Cada jornada jugues tres tirades. Tria l’encàrrec de punts, l’especial del veí o juga sense aposta. Només cobres pel repte que has triat. La pantalla mostra el progrés i la crònica en desa el resultat.

| Especial | Objectiu | Extra sobre el premi ordinari |
|---|---|---|
| Mercè | Fes dues bitlles, normals o d’or, abans de fer llenya. La segona assegura el premi. La tercera tirada continua sumant punts i ja no pots perdre el premi. | +7 ptes |
| Pau | Estalvia almenys dos bitllots. Val una bitlla al primer llançament o dues al segon. També compta la darrera tirada. | +6 ptes |
| Núria | Fes una bitlla d’or deixant dreta només la pubilla. | +10 ptes |

Els reptes especials no demanen cap mínim de punts. Tots els encàrrecs tenen la mateixa aposta i els mateixos efectes sobre els veïns.

| | Condició |
|---|---|
| Objectiu de punts | 18 punts, 26 si el veí té 15 o més de temor |
| Si l’acceptes i el fas | +8 ptes (+10 amb 60 de confiança), confiança +12, temor −8 |
| Si l’acceptes i falles | −6 ptes d’aposta, confiança −10, temor +20; des de la tercera jornada se n’assabenta un altre veí |
| Si el refuses | sense premi ni aposta, confiança −4, temor −5 |
| Cada jornada | cobres 2 ptes fixes, 1 per cada 4 punts i 1 de prima de material; pagues menjar i llenya |

**Temporada.** Són 8 jornades (dues per estació). En acabar, el balanç mostra encàrrecs, ingressos, despeses, caixa i camp, i pots començar la temporada següent amb tot el que tens. La temporada és *rodona* si tens el camp federat i cap deute.

**Deute.** Si comences una jornada amb la caixa en negatiu, pagues 2 ptes d’interès, no pots comprar i no pots jugar al camp federat. El deute no passa mai de 20 ptes i se salda complint encàrrecs.

**Camp federat (11,5 m).** Costa 30 ptes, un sol cop, i demana 3 encàrrecs complerts. Cada jornada pots triar-lo: els objectius de punts baixen 3 punts i tots els premis pugen 6 ptes. La partida ràpida i la plantada del dia continuen a 9,5 m.

**Llenya i bitllots.** Pots comprar llenya per a la jornada següent si preveus una pujada. Cada llançament desgasta el bitllot 8 punts. Si en fas servir un que ha començat la jornada per sota del 30%, perds la pesseta de prima. El taller el restaura per tres pessetes. El desgast no canvia mai la trajectòria.

Les compres i les jornades acabades es desen al navegador, i els desats anteriors es conserven. Si surts a mitja jornada, la repetiràs amb el mateix vent i les mateixes pubilles. La campanya té un desat propi i no envia resultats al rànquing.

`npm run sim:campanya` compara estratègies per als encàrrecs ordinaris amb un jugador mitjà (les freqüències de `npm run sim`). `scripts/campanya.cjs` prova el flux al navegador.

[Captures, referències i proves de Vilanova](docs/world-taste.md)

`npm run sim:encarrecs` compara sis estratègies durant tres temporades a la plaça amb les mateixes tirades simulades per a cada estratègia. Per defecte són 1.000 campanyes i la bitlla supervivent és aleatòria. Amb `APUNTA=1 npm run sim:encarrecs`, la pubilla sobreviu en la meitat de les bitlles de mitjana. Són hipòtesis sense física ni vent. Els nets per oferta exclouen el jornal i les despeses.

Per simular les tres temporades amb la física Rapier del joc, executa les dues variants amb les mateixes llavors:

```sh
FISICA=1 N=18 npm run sim:encarrecs
FISICA=1 N=18 APUNTA=1 npm run sim:encarrecs
```

Amb física, el jugador apunta al centre de les bitlles dretes i compensa el vent indicat. Amb `APUNTA=1` exclou la pubilla de la punteria i se n’allunya. Els dos jugadors trien els tres bitllots menys gastats, llancen amb força 0,8 i corregeixen el tir segons les posicions després de cada cop. Només se simula l’error del gest. Rapier resol cada llançament i el joc en calcula els punts. Les sis estratègies econòmiques comparteixen les mateixes tirades a 9,5 m. Amb física, per defecte es juga una campanya. `INICI` indica la primera llavor i `NIVELL` tria l’error del gest (0 novell, 1 mitjà per defecte, 2 expert).

**Tàctiques per encàrrec.** `N=12 NIVELL=1 npm run sim:tactiques` compara tres decisions a la plaça amb Rapier. Canvia a `NIVELL=2` per reduir l’error del gest. Cada jornada es prova l’encàrrec ordinari, l’especial amb els mateixos tirs i l’especial canviant la tàctica. El jugador de punts busca grups de bitlles i separa les dues últimes. Per a la Mercè busca control fins a la segona bitlla i després torna a jugar per punts. Amb `CONSERVA=1`, per a la Mercè juga per punts fins a fer dues bitlles i després tira curt encara que quedin sis bitlles dretes. Per al Pau intenta fer bitlla aviat. Per a la Núria protegeix la pubilla mentre li falta l’or.

Cada parella comparteix la mà, el vent, les pubilles i l’error per llançament. Només la decisió ordinària passa a la jornada següent per mantenir la mateixa situació inicial. La columna `net` indica el premi menys les apostes perdudes per oferta i `caixa` el canvi mitjà de saldo de la jornada després de les compres. `JSON_OUTPUT=1` dona els resultats per jornada. Són models de joc, sense dades de jugadors humans.

## Com es juga

Arrossega el dit cap amunt des de la part de baix de la pantalla i deixa anar:

| Gest | Efecte |
|---|---|
| Llargada | Força: on cau el bitllot. Una anella groga mostra el punt de caiguda. |
| Inclinació | Punteria cap a l'esquerra o la dreta. |
| Corba | Efecte: el bitllot surt girant i es desvia cap al costat on acaba la corba. |

Abans de llançar pots tocar un dels bitllots de baix per triar quin llances.

Mentre arrossegues, el bitllot que tens a la mà segueix el dit, s'inclina amb la punteria i gira amb l'efecte. El traç del dit i la guia canvien de color segons on caurà (blau: curt; verd: bé; vermell: llarg). Al costat del dit, un indicador de força marca en verd la franja bona, i les bitlles que tocaries queden encerclades. A Android, el mòbil vibra a cada esglaó de força.

### Regles (Reglament FCBB, 2010)

- Sis bitlles en dues fileres de tres. Cada tirada són tres bitllots.
- Puntuació: 5 tombades = **10** (bitlla), 6 tombades = **6** (llenya), la resta val el nombre de bitlles tombades.
- Una bitlla està tombada quan queda inclinada menys de 45° respecte al terra.
- Si fas bitlla amb el primer o el segon bitllot, la tirada s'acaba.
- Una partida són 9 tirades en 3 rondes de 3.

### Mecàniques del joc

- **La pubilla:** a cada tirada hi ha una bitlla coronada. Si fas bitlla i la que queda dreta és ella, és una bitlla d'or i val el doble.
- **Tria 3 de 4:** a l'inici de cada ronda deixes un dels quatre bitllots a la banqueta.

  | Bitllot | Caràcter |
  |---|---|
  | Alzina | Pesat. Arrasa, però costa deixar-ne una. |
  | Boix | Lleuger i viu. Rebota i va lluny. |
  | Amb cinta | Més control: la punteria és més fina. |
  | Torçat | Efecte exagerat. Corba molt. |

- **Bitllots estalviats:** cada bitllot que no llances perquè ja has fet bitlla suma ×0,5 a la tirada següent.
- **Regla dels 45°:** quan una bitlla tentineja al límit, el temps s'alenteix i apareix un transportador d'angle.

### Modes

- **Aprèn a jugar:** set lliçons jugables sobre el *control* del joc: llançar, apuntar, efecte, triar el bitllot al bastidor, deixar-ne una, la pubilla i el tria 3 de 4 amb els bitllots estalviats. El menú el proposa com a primera opció fins que l'acabes o el saltes.
- **Les regles del joc:** llibret il·lustrat del reglament real (el joc, el material, la plantada, la tirada, la puntuació, bitlla tombada i la partida) i un qüestionari de cinc preguntes per posar-se a prova.
- **Partida ràpida:** 9 tirades a 9,5 m. La primera ronda és en calma. A la segona bufa un vent lateral constant durant les tres tirades i a la tercera canvia de sentit. La força del vent se sorteja per a cada ronda amb vent. Abans de triar els bitllots veus cap on bufa i amb quina força, de 0,8 a 3,1. La guia no inclou el vent: pots compensar-lo amb la punteria o l’efecte.
- **Dos jugadors:** al mateix mòbil i per torns. Cadascú escriu el nom i juga 9 tirades, alternant-les, amb la mateixa pubilla i el mateix vent. Cada jugador tria el seu bitllot de banqueta i té el seu multiplicador de bitllots estalviats. Una targeta avisa quan s'ha de passar el mòbil, el marcador mostra els dos totals i l'acta final, les dues partides i el guanyador o l'empat. No compta per al rècord, la campanya ni la plantada del dia.
- **Plantada del dia:** la mateixa pubilla i el mateix vent per a tothom, **un sol intent al dia** (canvia a mitjanit, hora de Catalunya). En acabar surt la posició al rànquing, que es veu en una pissarra, i es pot copiar el resultat per compartir-lo:

  ```
  Bitlla! 2026-11-01 · 68 punts
  🟨🟫🌟
  🪵🟨⬛
  🟫🟨🟫
  ```

## Instal·lar-la com a app

Bitlla! és una PWA: es pot afegir a la pantalla d'inici i funciona sense connexió (un *service worker* desa el joc, les textures i les fonts; la plantada del dia i el rànquing sempre es demanen al servidor).

- **Android (Chrome):** el joc proposa la instal·lació amb l'avís del sistema.
- **iPhone (Safari):** el navegador no ho proposa mai sol, així que el joc explica els passos (Compartir → Afegeix a la pantalla d'inici).
- **Quan:** no a la primera visita. Apareix al menú després de la primera partida i com a nota a l'acta; si es descarta, no es torna a proposar en 7 dies.

## Interfície

Durant el joc, la interfície és neta i plana perquè no distregui. La resta té un toc d'esqueumorfisme: el menú és un rètol de fusta, les lliçons són notes clavades amb xinxeta, les regles són un llibret i el final de partida és una acta escrita a mà. Les fonts (Zilla Slab, Caveat i Source Serif 4, llicència OFL) van allotjades al joc.

## Estètica

Totes les pantalles fan servir l'estètica realista. Paràmetres opcionals:

| Paràmetre | Què fa |
|---|---|
| `?escenari=vilanova` (per defecte) | Pista de Vilanova i la Geltrú: sauló clar, tanca verda amb xarxa i pistes numerades, fanals, pèrgola, rètol i bitlles amb el cap pintat. |
| `?escenari=parc` | Parc amb terra i plàtans, llum suau de tarda i bitlles amb anelles pintades al coll. |
| `?q=baixa` | Realisme sense postprocessat i amb ombres i còdols reduïts, per a mòbils modestos. |
| `?fps` | Mostra els fotogrames per segon per provar el rendiment en mòbils reals. |

Les formes i colors del realisme es basen en fotos reals de bitlles catalanes recollides a [docs/referencies](docs/referencies/README.md). El sauló, les peces de joc, la tanca i la llum de dia tenen [models editables amb Blender](models/README.md). Les textures i els panorames de [Poly Haven](https://polyhaven.com) són CC0 (vegeu [les llicències](public/realisme/LLICENCIES.md)).

## Desenvolupament

Requereix Node 20 o superior.

```sh
npm install
npm run dev        # http://localhost:5173, també accessible des del mòbil a la mateixa xarxa
npm test           # regles, gest, física sense navegador i Worker
npm run typecheck
npm run sim        # dificultat per Monte Carlo amb un jugador que apunta (uns 10 min; opcions a scripts/tune.ts)
npx playwright install chromium  # només el primer cop si no fas servir Chrome local
npm run e2e        # amb `npx vite preview --port 4173` engegat: tutorial + partida en un mòbil simulat
```

Amb Chrome instal·lat, `E2E_CHANNEL=chrome npm run e2e` fa servir l’acceleració del navegador. Per comparar la mateixa punteria en dues versions, engega la previsualització de cada versió i desa les captures en carpetes diferents. Aquesta prova comprova també que els indicadors de les bitlles en trajectòria desapareixen en deixar anar el bitllot.

```sh
E2E_CHANNEL=chrome E2E_AIM=1 E2E_QUERY='&q=baixa&hora=migdia&temps=sol' npm run e2e -- http://127.0.0.1:4173/ e2e-shots/A
```

El codi l'escriuen sobretot agents. Per a l'arquitectura, les convencions i les comprovacions obligatòries després de cada canvi, vegeu [CLAUDE.md](CLAUDE.md).

### Estructura

```
src/game/constants.ts  Mides del reglament (font de veritat)
src/game/rules.ts      Regles pures: puntuació, partida, pubilla, bitllots
src/game/duel.ts       Torns i resultat de la partida de dos jugadors
src/duel-ui.ts         Pantalles de la partida de dos jugadors
src/game/physics.ts    Física amb Rapier, sense render (també corre a Node)
src/game/input.ts      Gest → força, punteria i efecte
src/game/scene.ts      Render amb three.js (gris) i ganxos per a les estètiques
src/game/look-realisme.ts  Estètica realista
src/game/tutorial.ts   Lliçons del tutorial
src/game/feedback.ts   So i vibració
src/main.ts            Flux del joc i HUD
src/worker/index.ts    Worker de Cloudflare
```

## Desplegament a Cloudflare Workers

El Worker (`src/worker/index.ts`) serveix `dist/` amb Static Assets i l'API de la plantada del dia:

| Ruta | Què fa |
|---|---|
| `GET /api/daily` | Data (hora de Catalunya), llavor i minuts que falten per a la propera |
| `POST /api/daily/score` | Envia una partida. El servidor la **recalcula** a partir de les tirades (bitlles tombades i bitllots llançats) amb la pubilla real del dia; només compta el primer intent de cada jugador |
| `GET /api/daily/ranking` | Els 20 millors del dia i la posició del jugador |

Guia pas a pas, amb comprovacions: [DEPLOY.md](DEPLOY.md).

El rànquing es guarda a **Cloudflare D1**. La base de dades està configurada a `wrangler.jsonc`. Des de GitHub, configura `npm run build` per compilar i `npm run deploy:cf` per aplicar les migracions pendents i desplegar. Per desplegar manualment, executa `npx wrangler login` i `npm run deploy`.

Per provar-ho en local: `npx wrangler d1 migrations apply bitlla --local` i `npm run cf:dev`. Sense D1, la plantada del dia funciona igual però sense rànquing.

## Properes passes

- Decidir l'estètica (propostes A–G: diorama, toon, trencadís, riso, revetlla, còmic XIII, realisme). Del realisme: provar-ne el rendiment en mòbils reals, escanejar bitlles de debò i comprimir les textures a KTX2.
- Ajustar el gest i la dificultat amb jugadors reals.
- Gira de festes majors: pobles amb modificadors (terra molla, pendent, tramuntana, revetlla).
- App per a les botigues amb Capacitor (vibració nativa a iPhone, notificacions).

Reglament de referència: [Reglament de Joc de Bitlles Catalanes, FCBB (2010)](https://kitcueme-escoles.diba.cat/documents/41289/2305036/REGLAMENT+DE+JOC+DE+BITLLES+CATALANES.pdf/03c798ae-85aa-43ff-b5e8-6a8685e46d14).
