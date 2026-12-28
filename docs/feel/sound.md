# What should the player hear when one pin stays up?

**Keep the sound of the wood reliable. Let the score surprise us.** A tremendous crash can be worth six. A delicate correction can be worth ten, or twenty before the previous multiplier. Preserve that reversal by separating physical impact from social approval. Test these as two different questions. Can I hear what I hit? When everyone stops watching the last pin, do I feel the relief?

This note audits baseline `198de1c`. The proposals below are experiments. The measurement uses game physics and the existing trigger logic. It does not include speaker recordings, tactile hardware measurements or participant judgments.

## A reproducible break in the connection between sight and sound

In [the frame loop](../../src/main.ts), each pin gets a wood knock when its average displacement speed over the render batch exceeds 0.6 m/s immediately after a batch below 0.25 m/s. A transition through 0.4 m/s can erase the attack entirely. The averaging window depends on how many simulation steps ran. I ran 80 throws through [Rapier](../../src/game/physics.ts) and sampled **the same movement** three ways. Two runs agreed.

| Sampling rate | Steps per sample | Wood requests across 80 throws | Throws with falling pins but zero wood requests, out of 32 |
|---|---:|---:|---:|
| 30 Hz | 4 | 46 | 8 |
| 60 Hz | 2 | 69 | 3 |
| 120 Hz | 1 | 93 | 0 |

**Plaça comparison.** Running the new [WoodAttacks.sample](../../src/game/feel.ts) at every physics step, limited to one knock per pin per throw, produced **87 requests at each rate and zero silent knockdowns in all three conditions**. Counts agreed across rates for every throw. This improves consistency on the grid. It also removes six requests relative to sampling the original detector at 120 Hz. Some of those could have been real second hits. The test does not measure when the queued sounds reach the speaker.

Baseline counts varied across rates for 37 of 80 throws. With Alzina at aim −0.075 and power 0.65 one pin fell, producing zero, zero and two requests respectively. A moving pin can make sound and remain standing. Two requests could also be legitimate separate hits. This test isolates sampling dependence. It cannot tell us the true contact count. The grid deliberately includes misses and is not weighted by player behavior. Fixed batches at normal speed exclude actual frame jitter and camera slow motion.

<details>
<summary>Reproduce both detectors from the project root using the unchanged physics and prototype module</summary>

```sh
node --import tsx --input-type=module <<'JS'
import { Field, initPhysics, STEP } from './src/game/physics.ts'
import { BITLLOTS } from './src/game/rules.ts'
import { WoodAttacks } from './src/game/feel.ts'

await initPhysics()
const rows = []
for (const spec of Object.values(BITLLOTS))
for (const aim of [-.15, -.075, 0, .075, .15])
for (const power of [.45, .55, .65, .75]) {
  const f = new Field(9.5)
  f.plant()
  const samples = [f.pinStates()]
  f.throwClub({ aim, spin: 0, power }, spec)
  while (!f.settled()) {
    f.step()
    samples.push(f.pinStates())
  }
  function speed(i, j, k) {
    const p = samples[k][i], b = samples[j][i]
    return Math.hypot(p.x-b.x, p.y-b.y, p.z-b.z) / ((k-j)*STEP)
  }
  const batches = [4, 2, 1].map(n => {
    const detector = new WoodAttacks(), prev = Array(6).fill(0)
    let base = 0, placa = 0
    for (let j = 0; j < samples.length - 1; j += n) {
      const k = Math.min(j+n, samples.length-1)
      for (let i = 0; i < 6; i++) {
        const v = speed(i, j, k)
        if (v > .6 && prev[i] < .25) base++
        prev[i] = v
      }
      for (let a = j+1; a <= k; a++) {
        for (let i = 0; i < 6; i++) {
          if (detector.sample(i, speed(i, a-1, a))) placa++
        }
      }
    }
    return { base, placa }
  })
  rows.push({ kind: spec.kind, aim, power, down: f.down().filter(Boolean).length, batches })
  f.world.free()
}
console.log(rows.length, rows.filter(r => r.down).length)
for (const key of ['base', 'placa']) {
  console.log(key, [0,1,2].map(i => ({
    requests: rows.reduce((n,r) => n+r.batches[i][key], 0),
    silent: rows.filter(r => r.down && !r.batches[i][key]).length
  })))
  console.log('differing', rows.filter(r => new Set(r.batches.map(a => a[key])).size > 1).length)
}
JS
```
</details>

**Follow-up to Plaça.** Compare its one-knock limit with a per-pin armed state that rearms after low speed, survives intermediate speeds, and fires once above threshold. Preserve event order inside a slow frame. Compare against recorded contact pairs and normal impulses before adopting this proxy permanently. A pin scraping the ground should not masquerade as another strike. Ideally classify club–pin, pin–pin and ground separately. Read contact data without mutating bodies or changing the daily simulation. Check CPU costs before allocating full body snapshots every step. Keep the physics clock for event order, the audio clock for scheduling and wall time for measuring delay.

## What the baseline already communicates

| Moment | Current signal and failure mode | Next audition |
|---|---|---|
| Select a bitllot, test the stroke, cancel | The hand changes visually. Crossing a power step requests 4 ms and entering green requests 16 ms. Scrubbing can repeat both. Green describes reach, including throws that miss sideways. | Keep cancellation quiet. Offer one green-entry pulse with a rearm margin. Ask what it means. If players hear or feel a guaranteed hit, change the cue or remove it. |
| Release | A 12 ms vibration and a power-scaled air sample. The 220 ms source has a cubed sine envelope, so peak envelope occurs roughly 79–116 ms after start depending on power, even before output latency. | Keep the air tail. Compare a short, soft grip transient at release against air alone. Preserve the immediate hand change. Test the first throw separately from an already running audio context. |
| Ground and wood | Ground follows a height/time proxy for the loss of airborne state. Sound level uses launch power. The dry wood resonances vary by pin index and playback jitter. Nearby knocks are softened and spaced by at least 9 ms. | Use actual landing speed for grit if available. Keep first wood onset immediate. Group simultaneous contacts into a foreground stroke and quieter scatter. Retain the timing of a separate late tap. Do not pan by pin index after pins move. |
| A pin tips or recovers | The angle overlay can ask for 4 ms pulses on every frame during alternating windows. [Tentineig](../../src/game/tentineig.ts) independently picks a moving pin after 0.9 simulation seconds, producing paired heart sounds and a single haptic per beat. Slow motion stretches gaps but leaves scheduled audio durations intact. | Remove frame-driven vibration. Test unscored silence against heartbeat only when the moving pin can decide five versus four or six, or change which pin survives. Keep the sound of a real late collision foregrounded. |
| Settle and reset | Success plays the existing cheer and a three-pulse pattern. A previously activated wobble adds 24 synthetic claps, even if the tracked pin stopped being decisive. Completing an accepted task can add another round after the result. A normal partial throw returns straight to aim. | Give a single response priority. Keep quiet space for the result to register. Reserve the neighborhood reaction for an earned moment. For a partial throw, the returning hand can convey readiness without another bell. Never play a defeat sting over six points. |
| Beyond the pitch | Correct quiz answers reuse the regular cheer. Lesson success reuses the larger one. Menu and pause expose a saved audio toggle independent of vibration. | Test a tiny paper or pencil sound for the booklet if it needs feedback. Reserve the rarest success identity for the pubilla. Provide an independent, saved haptics control. Ensure all decisions and results remain legible with both channels off. |

[The sound module](../../src/game/feedback.ts) precomputes the air, wood and grit samples, handles missing audio and routes sounds through a master. Retain those properties. Precompute applause noise too if profiling shows a hitch. Verify that mute during applause and resuming a suspended context do not expose stale scheduled reactions.

The [W3C Vibration API algorithm](https://w3c.github.io/vibration/) aborts an existing pattern on a new accepted request. Several pins issuing requests in a frame can leave the last one in charge. For an illustrative 450 ms uninterrupted wobble with no close-up, sampling the baseline parity expression at 1,000 uniformly spaced start offsets gives about 13.5 requests at 60 Hz and 27 at 120 Hz. These are calls, not distinct felt pulses. Pick **one** tactile event per simultaneous cluster, favor a committed result over a hit and a hit over guidance. Apply a short wall-clock cooldown only to duplicates. Cancel pending feedback on exit. Never rely on millisecond duration as a portable measure of perceived strength.

## What research supports, and where inference starts

- **Game audio can matter.** [Heikkilä, Danso & Luck, 2026](https://doi.org/10.1371/journal.pone.0361519) pooled six studies from fourteen eligible papers. Audio versus silence favored positive experience, with Hedges’ g of 0.48 and a small-sample adjusted 95% interval of 0.14–0.82. The contribution of music over existing effects was uncertain. This comparison cannot predict how two audible mixes rank or establish long-term engagement.
- **An impact sound can change the perceived event.** In [Sekuler, Sekuler & Lau, 1997](https://people.brandeis.edu/~sekuler/papers/SekulerNature1997.pdf), a brief sound biased observers toward seeing a bounce in an ambiguous crossing display. Game pins supply richer motion information. Use the result as a reason to check for misleading hits and timing errors, never to play a hit speculatively.
- **Wood has more than one cue.** [Giordano & McAdams, 2006](https://doi.org/10.1121/1.2149839) found that listeners separated broad families of struck plates much better than similar materials. Size and frequency mattered, and damping alone poorly explained judgments. Compare real local wood and grit references against the current synthetic attack, body and decay at matched perceived level. Do not expect players to identify a species of wood from pitch.
- **Physical output timing deserves measurement.** [Kaaresoja’s Glasgow PhD, 2016](https://theses.gla.ac.uk/7075/) measured visual, auditory and tactile latency with camera, microphone and accelerometer. Perceived quality and simultaneity depended on modality combinations in touchscreen buttons. Borrow the method. Those button thresholds cannot set universal delay budgets for a swipe or a distant collision.
- **An extra cue can disappear.** [Macdonald & Lavie, 2011](https://pmc.ncbi.nlm.nih.gov/articles/PMC3152714/) found poorer awareness of an unexpected tone under demanding visual load. Familiar task-relevant sounds could fare differently. Leave the scored result visible and let the player watch the tipping pin without simultaneously demanding that they read the next multiplier.
- **Habituation, adaptation and fatigue need different measures.** [Rankin et al., 2009](https://pubmed.ncbi.nlm.nih.gov/18854219/) describe declining responses with repetition and ways to distinguish habituation from sensory adaptation and motor fatigue. A quieter reaction after nine turns might be mastery, habituation or annoyance. Compare recognition, surprise, comfort and recovery after a break separately. Preserve stable meanings even when varying texture. An increasing volume curve would confound this test.

## Developer precedents

[In Nintendo’s Switch Sports interview](https://www.nintendo.com/sg/interview/as8s/03.html), Yokoyama discusses how imagining a visit to Spocco Square informed the sound and how earlier matches without music created tension. For Vilanova, ask what someone standing beside the sauló would hear. [Psyonix’s Rocket League team](https://www.rocketleague.com/news/under-the-hood--an-inside-look-at-hdr-audio-coming-to-rocket-league) describes making crowd and ambience recede around important information and learning from a mix designed for atypical listening conditions. Test on a phone speaker first. [RoboCo’s collision breakdown](https://www.roboco.co/devblog/crashes-thuds-and-squeaks-oh-my/) separates surface interactions and motion types. Here a sliding club could carry useful distance information. [Lawlor & Neumann at GDC 2016](https://www.gdcvault.com/play/1023317/Overwatch-The-Elusive-GoalPlay) describe designing Overwatch around information conveyed by sound. Borrow the listening test. These are accounts of design practice, with no causal estimates of enjoyment.

## Three contrasting auditions

1. **At the throwing line.** No added crowd, no heartbeat. Let the action consist of grip, air, sauló, wood and a nearly still interval before the visible ruling. One haptic marks the first substantial impact. A player who loves the existing fanfare might experience the quiet win as anticlimax.
2. **At the neighborhood match.** Keep the same physical mix. Introduce a low, sparse sound of the place between turns, recede during the flight and leave space around the last pin. Replace simultaneous cheer and applause with one restrained human reaction after a decisive result. Record locally with permission if pursued. Test for crowd fatigue, especially in shared-device play.
3. **At practice.** Keep the physical mix and skip spectators. An optional tactile landmark indicates reachable depth. A short sound on selecting a different bitllot previews its weight. Test whether a novice can predict reach then transfer the skill to silent play. Drop the landmark if dependence grows.

## Decide with players

First isolate trigger reliability using identical throws. Then randomize and counterbalance the baseline and auditions, matching perceived foreground levels. Include misses, a touch that leaves a pin upright, a cascade, a sixth fall, a recovery and a gold finish. Allow freely played throws after standardized examples.

- **Immediate** — Ask where the club landed, what moved, how much control the player felt, and what the survivor was worth. Compare audio-only event classification with full play. Do not ask for pin counts from a clustered sound. Measure release-to-output and contact-to-output separately with a synchronized camera and microphone, adding an accelerometer on supported devices. Report median and tail delay by output route.
- **Repeated** — Collect ratings of impact, tension, annoyance and effort after the first and ninth tirada, then on a return visit. Track voluntary muting and cue comprehension. Ask which moment the player remembers before showing a replay. Separate first-time and experienced players. Check that the quieter version still supports players who use sound for orientation.
- **Reject** any mix that improves first-impression ratings by making misses sound like hits, obscuring the five-versus-six rule, creating audible clipping or increasing late-session discomfort. Test muted, no-vibration, reduced-motion, mono phone speaker, headphones and Bluetooth separately. Preserve the existing default until a benefit survives repeat play.
