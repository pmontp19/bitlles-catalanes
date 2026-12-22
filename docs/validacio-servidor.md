# Validar la plantada del dia al servidor reproduint els gestos

Nota de viabilitat (issue #4, desembre de 2026). No hi ha res implementat: el Worker continua rebent `{down, used}` i només comprova que la partida sigui possible segons el reglament. Un client modificat pot inventar-se els resultats.

**Resum: és viable tècnicament, però no al pla gratuït de Workers.** El client hauria d'enviar els gestos (`{aim, power, spin}` i el bitllot de cada llançament) i el servidor, simular-los amb `physics.ts`.

## Provat

Mac amb Intel i5-1038NG7, `@dimforge/rapier3d-compat` 0.14.0, wrangler 4.156.0 en local. La prova fa partides de 27 llançaments (9,5 m, vent i gestos pseudoaleatoris) i compara un resum de la posició i l'orientació de totes les peces després de cada llançament.

- **Rapier, tal com s'empaqueta ara, no arrenca a `workerd`**: `CompileError: WebAssembly.instantiate(): Wasm code generation disallowed by embedder`. El paquet `compat` porta el WASM en base64 i el compila en execució.
- **Sí que arrenca** si s'importa `rapier_wasm3d_bg.wasm` (inclòs al paquet; 1,4 MB, 0,5 MB amb gzip) com a mòdul i se substitueix `WebAssembly.instantiate` perquè el faci servir. És un pedaç de prova, no una solució acabada.
- **Temps**: una partida de 27 llançaments (12 478 passos) triga uns 1,6 s a Node 23 i entre 2,4 i 4,5 s per petició a `workerd` local (temps de rellotge, inclosa la serialització de la prova, no temps de CPU mesurat per Cloudflare).
- **Determinisme**: el resum és idèntic a Node 23, Chrome 159, WebKit 27.2 (10 partides, 270 llançaments) i `workerd` local (1 i 10 partides), tots en aquesta màquina.
- A dins d'un mateix navegador, tornar a simular els llançaments desats dona exactament el mateix estat que el bucle del joc (`tests/intent.test.ts`, a Node).

## Documentat per Cloudflare (no provat)

[Límits de Workers](https://developers.cloudflare.com/workers/platform/limits/): 10 ms de CPU per petició al pla gratuït; 30 s per defecte (fins a 5 min) al de pagament. Amb els temps d'aquí, el gratuït queda dos ordres de magnitud curt i el de pagament hi va sobrat.

## Suposicions, a comprovar abans d'implementar-ho

- Que els mòbils ARM (iOS i Android) donin el mateix resultat. WASM és determinista en les operacions habituals, però `launchFromInput` fa servir `Math.sin` i `Math.cos`, que l'estàndard no obliga a arrodonir igual a tot arreu. Cal provar-ho en aparells reals. Si divergeix: calcular aquestes funcions amb una implementació pròpia i, si cal, passar a `@dimforge/rapier3d-deterministic`.
- Que Cloudflare en producció es comporti com `workerd` local, en resultat i en temps de CPU, i que la inicialització càpiga en el temps d'arrencada.
- Que client i servidor tinguin sempre la mateixa versió de la física. Amb la PWA, un client amb memòria cau antiga pot enviar gestos d'una versió anterior: caldria enviar una versió de la física i decidir què es fa quan no coincideix.

## El que no resol

Reproduir els gestos garanteix que el resultat surt d'aquells gestos, no que els hagi fet una persona ni al primer intent: es poden buscar gestos bons fora del joc.
