# The skill of leaving one standing

A player who knocks down all six has just demonstrated power. A player who leaves the crowned pin has controlled **which one survives**. The second player deserves the bigger emotional moment even when the collision is quieter. The design opportunity is to let people form an intention before releasing, see what their hand caused and choose a different shot next time. The physics can still surprise them.

This is a baseline code audit, a set of executed rule and physics probes, and a research synthesis. The named design alternatives below are proposals. No player interview, retention result or physiological measurement is implied.

## What the evidence lets us predict

| Evidence | Implication for Bitlla! and limit |
|---|---|
| [Ryan, Rigby & Przybylski, 2006, four game studies](https://selfdeterminationtheory.org/wp-content/uploads/2020/10/2006_RyanRigbyPrzybylski_MandE.pdf) linked perceived autonomy and competence with enjoyment and intuitive controls. Relatedness also mattered in the multiplayer survey. | Ask if players *chose* a shot and felt able to carry it out. A larger inventory or a neighbour's numerical trust value alone does not demonstrate those experiences. |
| [Klimmt, Hartmann & Frey, 2007, online experiment, 500 participants](https://pubmed.ncbi.nlm.nih.gov/18085976/) distinguished feeling one's influence on the world from controlling the overall outcome. [Kao et al., CHI 2024, preregistered action RPG experiment, 1,699 participants](https://people.csail.mit.edu/dkao/pdf/3613904.3642656.pdf) found feedback contingent on success improved reported motives. Amplification reduced them in that implementation, possibly by impeding agency. Curiosity predicted voluntary play in their model. | Give every valid throw a coherent physical response, including misses. Reserve scoring praise for the actual result. An RPG experiment cannot prescribe a camera angle, volume or effect budget for bowling. |
| [Andersen et al., CHI 2012](https://grail.cs.washington.edu/projects/game-abtesting/chi2012/) tested eight tutorial designs across three games and over 45,000 players. Tutorial engagement benefits concentrated in the most complex game. | Separate discoverable swiping from unusual scoring and carry rules. Engagement in their games is a different endpoint from learning a curved gesture here. |
| [McKay et al., 2022, motor learning meta-analysis](https://doi.org/10.1016/j.psychsport.2022.102165) found no significant advantage of reduced feedback frequency at any tested time point across 61 papers, with substantial uncertainty and heterogeneity. | Avoid compulsory removal of the trajectory on a fixed schedule. The review concerns terminal feedback, whereas Bitlla! also provides concurrent guidance. Test transfer directly. |
| [Joessel, Pichon & Bavelier, 2024, three experiments](https://pubmed.ncbi.nlm.nih.gov/37864115/) elicited different self-reported flow at calibrated difficulty with comparable effort. Peripheral measures failed to distinguish the two engaged conditions. [Larche, 2021, Waterloo psychology PhD, chapters 2–4](https://uwspace.uwaterloo.ca/items/9108c779-336c-4f3d-9e60-c0d8f964f9b0) found comparable flow at matched and excessive challenge in a smartphone game, with limited generalisation across genres. | There is no defensible universal success percentage here. Ask about absorption, frustration and effort separately. Do not equate time spent, high pulse, high score or an urge to continue with wellbeing. |
| [Abuhamdeh, Csikszentmihalyi & Jalal, 2015](https://doi.org/10.1007/s11031-014-9425-2) found closer competitive games could be more enjoyable than easy victories despite lower perceived competence. [Denisova, 2016, University of York PhD](https://etheses.whiterose.ac.uk/id/eprint/17430/) showed that describing a game as adaptive could affect immersion even when behaviour stayed fixed. | Expose authentic stakes and use neutral names in playtests. Avoid secret help, especially in shared-seed play. The competitive finding offers a hypothesis for a duel, much less evidence for solitary practice. |

Two useful practitioner comparisons come from developer interviews. [Nintendo's Wii Sports bowling team](https://iwataasks.nintendo.com/interviews/wii/wii_sports/0/3/) describes accessible first contact alongside difficult repeatability, with the same motion producing the same roll. Here, teach broad contact first, then picking a survivor. [Celeste's designer on optional challenges and assists](https://www.vice.com/en/article/celeste-difficulty-assist-mode/) describes how players can choose different levels of demand. The pubilla already serves as an optional precision challenge. Let an ordinary bitlla feel complete. Neither interview establishes causal effects on retention.

## What the baseline actually teaches

References refer to the pre-prototype functions in `src/main.ts`, `src/game/{input,physics,tutorial,rules,campanya,duel}.ts` and `src/duel-ui.ts`.

### A green path can miss every pin

I ran Rapier with fresh racks, the same straight Cinta throw at 9.5 m, and four crosswinds. For all four the predicted zone was green and the guide highlighted pins 2 and 5, numbered from one in array order. The settled results were **2 and 5** in calm conditions, **3** at +0.15 m/s², **none** at +0.35 and **none** at +0.55. This selected case establishes a mismatch, not its frequency. It compares predicted proximity with settled knockdowns, which are intrinsically distinct events.

Reproduce from the repository root with this subset of the probe.

```sh
node --import tsx --input-type=module <<'JS'
import { initPhysics, Field, prediuTrajectoria, bitllesEnCami } from './src/game/physics.ts'
import { BITLLOTS } from './src/game/rules.ts'
import { PIN_LAYOUT } from './src/game/constants.ts'
await initPhysics()
const g = { aim: 0, power: .70, spin: 0 }
const pred = prediuTrajectoria(g, 9.5, BITLLOTS.cinta)
console.log(pred.zona, bitllesEnCami(pred, PIN_LAYOUT))
for (const wind of [0, .15, .35, .55]) {
  const f = new Field(9.5)
  f.plant()
  f.wind = wind
  f.throwClub(g, BITLLOTS.cinta)
  while (!f.settled()) f.step()
  console.log(wind, f.down().map(Number).join(''))
  f.free()
}
JS
```

The guide models spin, omits wind, uses the original pin locations and estimates the ground slide. Standing pins can move between shots. The release includes the final pointer-up coordinate, whereas the retained guide comes from the previous move. Thus a quick flick may leave a stale prediction even in calm conditions. The current wind number is ten times the acceleration rounded to an integer, and small winds are hidden. The tutorial starts in calm air. A learner may rationally interpret a green centred path as a promise.

**Test two different approaches.** In a sporting interpretation, keep compensation in the player's hands. During the first windy setup, label the existing guide “Guia sense vent”, let a small pennant indicate direction and strength, and use settled pin positions for the next projection. In a coaching interpretation, offer an unranked practice overlay drawn from the actual airborne acceleration. End its certainty at the first possible contact. Recompute the retained path from the committed input in both. Ask players to predict lateral drift before the next release and explain a miss afterwards. If compensation becomes mechanical, keep the full overlay confined to practice. Check with and without colour, sound and vibration.

### A lesson can praise the wrong action

- **First throw and aim.** The opening lesson accepts any new knockdown. Its failure advice changes length even after a sideways miss. The right-hand lesson always suggests aiming farther right, including after an overshoot. Base advice on observed crossing direction when available. Otherwise state only the known fact, such as “Encara en queda una”, and invite a retry.
- **Spin.** A direct call to the third lesson's check returned true with a missed +0.6 spin followed by a straight hit. It tests whether *any* shot spun and the pin eventually fell. Evaluate the spin on the shot that drops the target. For a straight hit, acknowledge accuracy and offer “L’has tombada. Ara prova-ho amb efecte.” Retain skip.
- **Rack and bench.** The lesson rewards throwing Boix. A match immediately asks which club to exclude, and tapping commits the choice for three tirades. Try an explicit bench preview with the remaining three pictured and a single confirmation on the first encounter. Count accidental exclusions and extra taps. Keep regular rack changes instant.
- **Five, six and the crown.** Give the first lesson's one-pin goal, then try moving the existing three-pin “Deixa’n una” exercise ahead of spin. A controlled six-pin result should explain “Llenya · 6. Si en queda una, 10.” Let the player see the actual survivor when they score gold. Use base values only when no multiplier applies. Keep the real rules booklet distinct from the game's crown and savings.
- **Completion.** A player can skip failed exercises and still see “Ja domines…” after the explanatory final card. Offer a specific lesson to revisit and neutral completion language. The existing completion flag controls menu emphasis and cannot describe skill.

### The payoff spans several turns

In `scoreTirada`, leaving one on shot two saves one club. The following tirada gets ×1.5, including across a round's new bench selection. A subsequent three-pin base rounds from 4.5 to 5. A gold base on that same multiplier would yield 30. The current acta can explain the arithmetic when tapped. The brief result toast also advertises savings on the final tirada, even though no next one exists.

Keep the permanent score as truth. Show the *applied* bonus beside this result, then put the *earned* bonus beside the next rack. Suppress future promises on the third campaign tirada and ninth per-player tirada. A duel passes the phone before the owner can redeem a saving. Put the owner's multiplier on their next handoff card, with no extra dismissal. On the very last responding turn, state the gap to tie if it is positive and reachable. Scores are discrete, so never imply that every number of points is achievable. Keep ties, rematches and unequal scores dignified. In daily play, separate the player's result from upload status and preserve the saved attempt through a retry. Quick and daily presently share a best score despite different winds. Label it as a combined best or track comparable personal marks separately.

## Progression stress test

I exercised `nova` → `balanc` → `previsio` with three accepted 12-point days, no purchases, three uses each of Alzina, Boix and Cinta per day. Cash went **12 → 7 → 2 → −1**. On day four the returning neighbour asks for **26** points, up from 18, while the player owes two in interest. Even the sequence 12, 18, 18 ends with that 26-point demand, despite 29 in cash. Fear persists by neighbour, which can separate a cause and its consequence by several days.

I also ran `npm run sim:campanya` using the existing seed and 4,000 campaigns per strategy per horizon. “Debt” means ever in debt up to the horizon. “Rodona” means owning the federated field and closing the last season without debt.

| Strategy | Debt by S1 | Rodona S1 | Debt by S3 | Rodona S3 |
|---|---:|---:|---:|---:|
| Always refuse | 0% | 0% | 0% | 0% |
| Always accept, play at 9.5 m | 42% | 46% | 75% | 36% |
| Always accept, use federated field when available | 46% | 43% | 79% | 31% |
| Existing “amb criteri” policy | 15% | 48% | 34% | 76% |

These are rounded model outputs. The legacy `scripts/estrategies.ts` samples an older non-aiming player's aggregate histogram, chooses a random survivor on a five, and omits wind and learning. The cautious strategy changes multiple decisions including when to refuse and stock wood. These numbers justify investigating compounding difficulty. They cannot establish a typical player's risk, the effect of any single choice or the right price for a repair.

**First experiment, no economic change.** Keep the accepted objective visible between throws, e.g. “Mercè · 12/18”, then quietly mark it met. Give refusal equal legibility, including its effect on fear. At the next encounter explain the higher target in the neighbour's own words. Clarify that wear affects the premium only. Derive calm days from the seasonal plan, since the current first-two-days label becomes misleading in later springs. At season end offer one remembered sporting moment alongside the financial balance, e.g. the first saved crown, only if actually logged.

**Second experiment, change the choice.** In a separate campaign sandbox, offer a neighbour's low-stakes practice request after a failure, with a specific two-pin setup and no cash reward. Compare against just explaining refusal. Evaluate whether players choose to practise, understand recovery and return to normal contracts without feeling punished. Keep it outside the live save until economy simulations include actual aimed shots and wind.

## How to decide whether players learned

1. **Onboarding** needs independent novice groups because prior knowledge persists. Compare the current sequence against first contact → leave one → optional technique. Give both groups the same unprompted 9.5 m rack. Record time to first intentional bitlla, attempts, skips and whether they can explain five versus six. Ask what they aimed to preserve *before* selected shots, without a prompt on every attempt.
2. **Control** can use counterbalanced within-player blocks of equivalent fresh racks. Match winds, club availability and crown locations across conditions, rotate order and include people familiar with the physical sport. Compare intended versus actual survivor, direction of adjustment after a miss, confidence in the guide, reported agency, effort and irritation. Look for deterioration late in a nine-tirada match. Analyse by player, since throws by one player are correlated.
3. **Transfer** needs a return visit. After 24–72 hours test a novel rack with the standard guide and reversed wind. Ask for the score after a carry and the reason a contract changed. Check whether the player elects another unprompted round after a natural stopping point. Review voluntary return over later weeks separately from assisted practice scores.
4. **Reject a change** if it boosts immediate scores while increasing false certainty, reducing delayed correction, obscuring the surviving pin or making a player feel coached against their wishes. Include non-returners and accessibility feedback. Treat a small usability pilot as diagnostic and size a confirmatory comparison from pilot variability before claiming an effect.
