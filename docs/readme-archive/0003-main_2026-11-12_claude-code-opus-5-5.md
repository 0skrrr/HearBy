> **Archived README · Revision 0003 (main)**
> Date: 2026-11-12 · Human: 0skrrr · Agent: Claude Code (Claude Opus 5.5) · Replaced by revision 0007

> **README revision 0003** · 2026-11-12
> Human: 0skrrr · Agent: Claude Code (Claude Opus 5.5)
> Changes: implemented all 8 elements, the source classifier, the `dsp/` helpers and smoothing, with real tests in place of the todos. Elements can now read results computed earlier in the same frame via `context.current`. The team split moves to tuning on real recordings and spatial.
> Previous revision: [0002](docs/readme-archive/0002_2026-11-12_claude-code-opus-5-5.md)

# Detrio

AT&T Hackathon Junior 2026 · Team **Detrio** · Shirt colour: green (`#2E7D32`)

## The idea

We turn sound into visuals so deaf and hard-of-hearing people can see what words alone don't carry: tone, emotion, pitch, rhythm and the sound around them. The same engine also helps people who hear words but struggle with prosody (aprosodia, autism, auditory processing disorder) and anyone training their own voice.

The app listens through the microphone and breaks every sound (speech, music, anything) into the 8 elements of music. A renderer then turns those numbers into visuals. Demo targets are a MacBook and an Android phone in the browser. Smart-glasses builds come later.

| # | Element | Speech equivalent | Measured as |
|---|---|---|---|
| 1 | Pitch & Melody | Intonation, pitch contour | `f0`, `confidence`, `slope`, `contour` |
| 2 | Rhythm & Tempo | Speech rate, cadence | `onset`, `syllableRate`, `bpm`, `zcr` |
| 3 | Dynamics | Stress, intensity | `rms`, `db`, `loudnessTrend` |
| 4 | Timbre | Voice quality | `centroid`, `flux`, `mfcc[13]` |
| 5 | Harmony & Tonality | Vocal tension | `hnr`, `peakRatio`, `chroma[12]` |
| 6 | Articulation | Enunciation | `attackTimeMs`, `envelopeSlope` |
| 7 | Texture | Acoustic environment | `flatness`, `peakCount` |
| 8 | Form | Phrasing, pauses, turn-taking | `isActive`, `pauseMs`, `segmentBoundary`, `novelty` |

Each frame also gets a `source` (`speech`, `music`, `noise` or `silence`) and a `spatial` block for where the sound comes from:

| Spatial field | Meaning |
|---|---|
| `channelCount` | How many microphone channels came in |
| `levels` | Loudness (RMS) of each channel |
| `delaysMs` | Arrival delay of each channel compared with channel 0 |
| `azimuthDeg`, `elevationDeg` | Direction of the sound, `null` when unknown |
| `confidence` | How sure the direction estimate is |

## Multiple microphones

The engine works with one microphone today and is ready for several. `engine.push()` takes either one `Float32Array` or an array with one `Float32Array` per channel.

- Every channel is cut into frames on its own. The 8 elements run on a mix of all channels, so they behave the same with 1 or 8 mics.
- `spatial` gets every channel separately. It measures the delay between microphones with GCC-PHAT (a cross-correlation method that finds how many samples later a sound reached each mic), then turns the delays into a direction using the mic positions.
- Mic positions go in `config.micLayout` as `{ x, y, z }` in metres, in the same order as the channels. The default is a single mic at `0, 0, 0`. The direction stays `null` when the layout doesn't match the channel count.
- `startMic(onChunk, { deviceIds })` opens one multichannel device or several separate mics and merges them into channels. `listMicrophones()` lists the available device IDs. The debug page has a **Start all mics** button.
- Separate USB mics each run on their own clock, so their delays drift over time. Triangulation needs one multichannel interface (or the custom hardware with 3 mics) so all channels share one clock.
- A stereo audio file also arrives as 2 channels, which is an easy way to test `spatial` without hardware.

## Current state

- The repo is a pnpm workspace with `packages/core` (sound analysis) and `apps/debug` (a page that shows the live numbers).
- **Working:** microphone input (one or several mics), audio file input (mono or stereo), all 8 elements, the `speech` / `music` / `noise` / `silence` classifier, smoothing, and per-channel levels. Every panel on the debug page now moves.
- **Speed:** 20 s of audio is analysed in about 1.1 s on a MacBook in Node, about 6 % of real time.
- **Tested with synthetic signals only:** sines, chords, sweeps, noise, click tracks and a speech-like test tone. The thresholds have not been tuned on real recordings yet.
- **Placeholders:** the delay and direction maths in `spatial/` and the AudioWorklet.
- **Not started:** the visual renderer (`packages/render`) and the demo app (`apps/demo`).

## How each element works

| Element | How it is computed | Main thresholds |
|---|---|---|
| Dynamics | RMS of the frame, converted to dB (floor −120). `loudnessTrend` is the dB slope over the last 0.5 s, in dB per second. | none |
| Pitch | McLeod pitch method from `pitchy`, with a 3-frame median against jumps. `contour` holds the last 1 s of f0. `slope` is semitones per second over the last 0.25 s. | voiced when clarity ≥ 0.8 and level > −50 dB; detects about 47 Hz to 4200 Hz with 2048-sample frames |
| Timbre | Centroid in Hz from the spectrum, flux as the share of the spectrum that got louder since the last frame (0–1), 13 MFCCs from Meyda. | none |
| Texture | Spectral flatness (0 = pure tones, about 0.9 = noise) and the number of spectral peaks above 10 % of the strongest. | none |
| Harmony | HNR in dB from the pitch clarity, `peakRatio` = strongest bin's share of energy, 12-note `chroma` normalised to the strongest note. | none |
| Rhythm | Onset when flux jumps above an adaptive threshold. `syllableRate` = onsets per second over 2 s. `bpm` only when at least 8 onsets in the last 8 s fall on a regular beat grid (80 % within 30 ms), otherwise `null`, so speech gives no tempo. | onsets need > −55 dB and 60 ms gaps |
| Articulation | After each onset, the time until the level stops rising. `envelopeSlope` = dB slope over the last 0.1 s. | attack tracking stops after 1.5 s |
| Form | Activity with hysteresis (on above −45 dB, off below −52 dB), `pauseMs` since activity stopped, `novelty` = change between the last two 1 s windows. `segmentBoundary` fires on a big change or when sound returns after a pause of 0.7 s or more. | novelty ≥ 0.35, at most one boundary per second |
| Source | Rules over the last 1.5 s: flat and unvoiced = noise, a steady tempo or steady tonal sound = music, voiced with changing loudness = speech. A new label must hold for 8 frames before it switches. | flatness 0.45 / 0.3, loudness spread 4 dB |

All thresholds sit as named constants at the top of each file, so they are easy to tune.

## Getting started

Requires Node 22+ and pnpm.

```bash
pnpm install
```

```bash
pnpm dev
```

Open the URL Vite prints. The page uses HTTPS so phones allow the microphone: on Android, open `https://<your-mac-ip>:5173` on the same Wi-Fi and accept the certificate warning.

```bash
pnpm check
```

`pnpm check` runs the typecheck and all tests. Run it before every commit.

## Folder structure

```
11-detrio/
├─ AGENTS.md                     rules for every human and AI agent
├─ CLAUDE.md                     points Claude Code to AGENTS.md
├─ docs/readme-archive/          every previous README revision
├─ packages/
│  └─ core/                      @detrio/core, sound analysis, no UI
│     ├─ src/
│     │  ├─ index.ts             public API
│     │  ├─ types.ts             SoundFeatures contract
│     │  ├─ config.ts            sample rate, frame/hop size, ranges
│     │  ├─ engine/              FrameBuffer, History, mix, spectrum, FeatureEngine
│     │  ├─ elements/            one file per element (8)
│     │  ├─ context/             sourceClassifier
│     │  ├─ dsp/                 onset, tempo, chroma, hnr, peaks, vad, mfcc, stats
│     │  ├─ spatial/             spatialExtractor, gccPhat, direction
│     │  ├─ smoothing/           median, ema, hysteresis
│     │  └─ input/               micSource, fileSource, featureWorklet
│     └─ test/                   Vitest, signals.ts generates test audio, analyze.ts runs it through the engine
└─ apps/
   └─ debug/                     @detrio/debug, Vite page with live numbers
```

## How an element is built

Every element file exports one factory that returns an `Extractor`:

```ts
export function createPitchExtractor(config: EngineConfig): Extractor<PitchFeatures>
```

`process(context)` is called once per frame. The engine runs the elements in this order: dynamics, pitch, timbre, texture, harmony, rhythm, articulation, form, spatial. `context.current` holds what the earlier elements already produced for this frame, for example rhythm reads `current.timbre.flux`. `context.frame` holds `samples` (all channels mixed), `channels` (each mic separately), `spectrum`, `sampleRate` and `time`. `context.previous` is the last frame's full `SoundFeatures`, and `context.history.recent(seconds)` returns older frames. `reset()` clears internal state. Keep the return shape exactly as in `types.ts`.

## Team split

Each person owns their files. Touching someone else's files needs a heads-up first. `types.ts` and `config.ts` are shared: tell the other two before you change them.

### Member A: engine, input and debug (name: ________)

- [ ] `input/featureWorklet.ts`: move audio capture to an AudioWorklet and switch `micSource` and `fileSource` to it
- [ ] `apps/debug/src/panels`: live graphs per element instead of raw numbers
- [ ] `test/fixtures`: short recordings of speech, singing, music, a noisy room and street noise
- [ ] Test the debug page on the MacBook and an Android phone and report frame drops

### Member B: tonal elements (name: ________)

- [ ] Tune pitch, harmony, timbre and texture on the real recordings in `test/fixtures`
- [ ] Add a real speech recording test to `test/sourceClassifier.test.ts`
- [ ] Optional: pitch tracking below 47 Hz with a longer analysis window

### Member C: time elements and context (name: ________)

- [ ] Tune onset, tempo, form and the source classifier on the real recordings
- [ ] Check that music with drums gets a `bpm` and normal speech does not
- [ ] Check `segmentBoundary` on a real conversation with turn-taking

### Spatial: whoever finishes their own area first

- [ ] `spatial/gccPhat.ts`: delay between two channels
- [ ] `spatial/direction.ts`: delays plus `micLayout` turned into azimuth and elevation
- [ ] `spatial/spatialExtractor.ts`: fill `delaysMs`, direction and `confidence`
- [ ] The todos in `test/spatial.test.ts`

## Rules

The full rules for humans and AI agents are in [AGENTS.md](AGENTS.md). The short version:

1. No comments in code, in any form. Explanations go in this README.
2. Every change to the app comes with a new README revision. Archive the old one first.
3. Work on a branch named `<member>/<area>`, for example `b/pitch`, and run `pnpm check` before you push.

## Next up

- `packages/render`: WebGL2 shaders that turn `SoundFeatures` into visuals, designed on black so they also work on see-through glasses
- `apps/demo`: the actual demo app on top of core and render
- Capacitor wrapper for an Android build, then smart-glasses targets

## README history

| Rev | Date | Human | Agent | Summary | File |
|---|---|---|---|---|---|
| 0003 | 2026-11-12 | 0skrrr | Claude Code (Claude Opus 5.5) | All 8 elements, classifier, dsp and smoothing implemented and tested; new team split | `README.md` (current) |
| 0002 | 2026-11-12 | 0skrrr | Claude Code (Claude Opus 5.5) | Project overview, setup, structure, contract, team split, rules, multi-mic and spatial | [0002](docs/readme-archive/0002_2026-11-12_claude-code-opus-5-5.md) |
| 0001 | 2026-11-09 | Jan Michalčák | none | Starter README for team Detrio | [0001](docs/readme-archive/0001_2026-11-09_human-jan-michalcak.md) |
