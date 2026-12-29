# The sixth pin

**Recommendation for Bitlla!** Keep the court visible at the instant of success. Keep the original three-quarter camera for now. Take the lower score treatment from both prototypes, test Plaça’s impact detection separately, and offer Ofici’s coaching in practice. The first release decision should be whether players can identify what they saved. A louder victory can wait.

In our matched game, a first throw left the front-left pubilla standing. A second throw with an endpoint just one pixel farther right and two pixels lower destroyed the entire rack. That first rack paid 20, and the unused clubs doubled the following six to 12. A player can make a worse sporting play and still collect more than a standard ten. This is why the sound of wood, the sporting judgement and the running score need distinct jobs.

[Reward, dopamine and emotional pacing](reward.md) · [Motivation, flow, learning and the campaign](mastery.md) · [Audio, haptics, adaptation and overload](sound.md) · [Motion, perception and touch](motion.md)

## Play the alternatives

Run `npm run dev` and open the local address with one of these query strings. Start **Partida ràpida**, bench Torçat and throw Alzina. Use a fresh private session for experiments with saved progress. The switches only change presentation. Campaign and daily play still use normal saves.

| Mode | Question | Design |
|---|---|---|
| No query or `?feel=base` | What does the established game deliver? | Original guide, three-quarter camera, chase, wobble, protractor and audio. |
| `?feel=ofici` | Can I plan a better second shot? | Keep spectacle. Replace the generic reminder after a throw with a settled objective. A small triangle beside the gauge marks previous power within the tirada. It is a reference, never an optimum. Indicate the wind omission when the wind chip is visible, and the remaining accepted campaign target. |
| `?feel=placa` | Can physical contact and the sight of a survivor carry the emotion? | Higher, nearly frontal observation. Full-speed play without the angle insert, beat or cut-in. Keep the range-entry pulse and release. Detect wood at physics frequency, group tactile impacts and let only gold draw applause from the result. Regular bitlla gets a single pulse. Fixed aim view with reduced motion. Tutorial completion and campaign applause remain separate. |

All three modes now show the outcome and credited points above the rack. The chalkboard distinguishes the current bonus from the multiplier earned for the next turn and omits the latter on the last turn. In short landscape views, the rack and result sit together at the lower left. The comparison below records the original experiment, before this layout became the default.

No changed ballistics, invisible assistance, changed score, new currency, remote analytics or forced replay. The real sport, Catalan copy, wood, sauló, neighbour relationships and local weather remain the design constraints.

### Same throw, realistic Vilanova, mobile viewport

| Baseline | Ofici | Plaça |
|---|---|---|
| ![Score covers the survivor](plays/base-0.png) | ![Survivor and fence visible](plays/ofici-0.png) | ![A higher view of the same survivor](plays/placa-0.png) |

**Direct inspection.** Baseline text crosses the head and neck of the winning pin. Ofici clears it with no camera change. Plaça shows the base and the fallen clubs clearly but loses much of the fence, lane sign and background. This weakens the sense of place in this frame. Keep the court in the picture when testing a quieter mix. The simplified-render [four-down follow-up](plays/ofici-2.png) also reveals a drawback. After a wide miss the same two pins remained, so the target reminder repeated without telling the player what changed. A next test should show the miss side only when observed reliably. Avoid diagnosing from the forecast alone.

## What was played and measured

Baseline revision `198de1c`. I started in the realistic tutorial and threw through the pointer path. The hidden shared preview stopped advancing during flight. I continued in local Chrome through the project's Playwright flow. It traversed all seven screens, passed first contact, leave-one and pubilla, skipped failed aim, spin and club-selection attempts, then completed a nine-tirada quick game worth 18 with zero bitlles. Its random strokes and deliberate repeated straight tutorial swipe are a smoke test. They do not measure novice difficulty.

The controlled comparison used Chrome at 390 × 800 with ten pointer moves per throw from (195,700), no wind and three fixed crown indices (0, 2, 1). The script sets the plan before selecting the bench. It never writes a pin, score or outcome. The five shots below are a selected diagnostic sequence, not a random sample. The first two start fresh racks. The last three share one. Each version reached 36 points. Pin masks, release inputs, phase and simulation times matched. The haptic columns count calls to a recorder replacing navigator.vibrate, including aiming, across the production-build run.

| End point | Settled outcome | Seconds this throw¹ | Base | Ofici | Plaça |
|---|---|---:|---:|---:|---:|
| 196,394 | Crown saved, +20 and ×2 next | 4.292 | 27 | 27 | 4 |
| 197,396 | Llenya, +12 including ×2 | 4.858 | 25 | 24 | 3 |
| 195,400 | Four down, two standing | 2.933 | 25 | 24 | 3 |
| 245,450 | Wide miss, still four down | 3.384 | 6 | 6 | 1 |
| 195,380 | No net change, +4 | 3.383 | 11 | 11 | 3 |

¹ Differences of rounded field clocks, excluding result holds and time dilation. The throw cap is 12 simulation seconds. No end-to-end latency claim follows. [Base data](plays/base.json) · [Ofici](plays/ofici.json) · [Plaça](plays/placa.json)

The simplified render isolates game state and UI. A separate realistic low-quality pass with afternoon sun reproduced the 20-point survivor in all three modes, pictured above. Vibration calls on that shot were 28, 27 and 4. Frame-dependent variation is visible even between base and Ofici, which share the same vibration logic. A call may supersede another. There is no basis to translate these counts into felt strength.

**Independent check.** Across 80 Rapier trajectories, 37 changed wood request counts when grouped at 30, 60 and 120 Hz. At 30 Hz, eight of 32 throws that knocked something down requested no wood. Plaça produced 87 wood requests at each rate and covered all 32 in this grid. Sampling every step explains the invariance by construction. The useful extra evidence is the recovery of missing attacks. A one-attack limit can lose genuine rebounds. [Reproduction and limitations](sound.md).

### Reproduce

With `npm run build` and `npm run preview` serving port 4173, use the commands below. Omit the channel prefix for Playwright's own Chromium if installed. Outputs go outside the project. The harness asserts matching inputs, phases, simulated time and pin masks, plus selected score and coaching text.

```sh
E2E_CHANNEL=chrome node scripts/feel.cjs 'http://localhost:4173/?proves' /tmp/bitlla-match
E2E_CHANNEL=chrome GOLD_ONLY=1 node scripts/feel.cjs 'http://localhost:4173/?q=baixa&hora=tarda&temps=sol' /tmp/bitlla-place
```

## Interaction and emotion map

Each row names the intended payoff, the main competing signal or uncertainty and an experiment. These are design judgements. Only changes identified above were implemented.

| Moment | Payoff and constraint | Experiment or decision |
|---|---|---|
| Loading, first menu, returning best | Anticipate a place and choose a commitment. Seven lessons can look like an entrance fee. | Offer a single forgiving first contact before the complete booklet. Keep direct access to every mode. |
| Time, weather, camera tour, apply or cancel | Ownership of a familiar place. Visual rain might imply a mechanical penalty. | Preserve reversible preview. Explain simulated weather separately from competitive wind. Keep rain away from the crown silhouette. |
| Rules pages, quiz selection, correction, retry | Discover why five beats six. Reading a correct answer can feel like memorisation. | Pair two actual end states with the score question. Let learners revisit the relevant rule immediately. Keep errors quiet. |
| Ghost, first release, aim, spin, Boix, survivor lessons, skip | First agency, then precision. Repeated generic failure and prior-spin credit can teach the wrong cause. | Test the successful stroke itself for spin. Match advice to the last observed attempt. Distinguish skipped from achieved. |
| Bench, rack, swapping, disabled clubs | Choose a style and own the tradeoff. Leaving one behind reverses the usual selection convention. | Keep the three retained clubs visible in confirmation. Preview material on a deliberate change. No repeating selection sound. |
| Touch, drag, short cancel, aim, curve, green zone | Continuous control. The hand, trace, gauge, rings, map and vibration compete for attention. | Give immediate grip feedback. Protect pointer ownership. Let one tactile landmark carry depth. Teach that green refers to depth alone. |
| Release, persistence, air, follow, wind | Ownership gives way to anticipation. Final finger and last displayed projection can differ. | Keep last input authoritative. Explain the no-wind projection. Measure disagreement on short fast swipes. Never resample a daily attempt for drama. |
| Dirt contact, slide, wood, ricochet, environmental reaction | Feel mass and locate impact. Airborne flag and sudden movement are proxies. | Compare actual contact impulses against detection. Drive a small grit puff from soil energy only. Let nearby sound recede around wood. Avoid a crowd reaction per pin. |
| Tilt, recovery, fifth or sixth falling together | Hope becomes danger. Two independent selectors can emphasise different pins. | Compare quiet full-field view with the [selective close-up](motion.md). No winner cue until settlement. Preserve silence on a false alarm. |
| Quiet wait, timeout, next club, miss | Learn whether a plan worked. A generic prompt forgets the throw. | Show the remaining task on the existing hint line. Profile time from last meaningful motion to readiness. Never end simulation early just to speed a miss. |
| Zero, one to four, six, five, gold | Recognise a miss, progress, excess, precision or exceptional control. All six may still win a contract. | Separate physical satisfaction from judgement. Give a clear count and credited points without a failure sting. Keep the survivor unobscured. |
| Savings, carry across the bench, last shot | The next throw inherits stakes. Two multipliers look alike. | Show incoming versus outgoing explicitly. Retain the full calculation in the acta. Check the last turn per person, including campaign day three. |
| Pause, sound, resume, exit and install | Control interruption and comfort. Muting leaves vibration active. | Offer independent tactile control. Restore the current rack and goal. Put any installation invitation after voluntary review. |
| Quick acta, record, detail tap, copy, share, replay | Remember a specific accomplishment. A total can hide a beautiful recovery. | Surface one truthful hand from existing results, then allow inspection. Keep cancellation neutral and manual copy available. |
| Duel names, handoff, chasing, tie, rematch | Shared suspense and fair comparison. Carry belongs to a player who just passed the phone. | Restore that player's earned factor on handoff. Keep the other person's result readable and ties dignified. |
| Daily start, recover, alias, upload, offline retry, ranking, tomorrow | A common challenge and closure. Upload status can distract from finishing. | Confirm local completion first. Keep identity optional where possible. Label pending submission clearly. Never add paid retries or streak loss. |
| Contract, refusal, neighbours, stakes and gossip | Agency with a social memory. Fear changes a future target several days later. | Remind the player which prior choice changed the request. Offer low-stakes practice outside the live save. |
| Firewood, wear, repair, debt and federated lane | Stewardship and ascending difficulty. A worn club may be mistaken for worse control. | State the premium consequence. Preview net cash and the extra distance. Explain the route out of debt before an expensive choice. |
| Chronicle, season result, continuation | A remembered story and rest. A ledger can bury the sporting moment. | Pair one logged achievement with one neighbour consequence. Let the player stop there. Never invent a memory from data that was not saved. |
