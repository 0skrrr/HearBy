> **Archived README · Revision 0009-tension**
> Date: 2026-11-12 · Human: adris · Agent: Claude Code (Claude Opus 5.5) · Replaced by revision 0010, which merges it with the app revision 0009

> **README revision 0009** · 2026-11-12
> Human: adris · Agent: Claude Code (Claude Opus 5.5)
> Changes: the Voice Line colour now shows voice tension, from relaxed to tense, using spectral tilt and roughness. Three colour-blind-safe scales (cool → orange by default, teal → coral for low stimulation, single orange for glasses and high contrast), a legend with an on/off switch under the stage, and the guess tint option removed. New `src/analysis/voiceTension.js`, shared with the tone guess.
> Previous revision: [0008](docs/readme-archive/0008_2026-11-12_claude-code-opus-5-5.md)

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
- **Prototype:** `prototypes/voice-line/` shows what the renderer could look like. Its UI uses the Detrio brand style (see **Visual style**). It does not use `@detrio/core` yet, even though the engine's elements now work. See **Voice Line prototype** below.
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
├─ prototypes/
│  └─ voice-line/                standalone visual prototype, see below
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

## Voice Line prototype

`prototypes/voice-line/` is a small static web page with no build step and no dependencies. It shows **how** something is said, for people who hear the words but miss the tone.

### Running it

The page uses ES modules, so it has to be served over HTTP. Double-clicking `index.html` (`file://`) does not work. From `prototypes/voice-line/`:

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000`. `npx serve .` works too. The microphone works on `localhost`. For a phone, copy the `voice-line` folder into `apps/debug/public/` and open `https://<your-mac-ip>:5173/voice-line/` through `pnpm dev`, because phones only allow the microphone over HTTPS.

### Visual style

The prototype UI follows the adris.dev design language with three brand colours, defined as tokens at the top of `styles.css`:

| Token | Colour | Use |
|---|---|---|
| `--brand-ink` | `#1D1D11` | Page background (text in the light theme) |
| `--brand-paper` | `#F7F7F7` | Text, and the solid chip buttons |
| `--brand-orange` | `#FF6200` | The single accent: active buttons, stop, phrase banner, window dots, background curves |

- Panels look like small app windows: 6 px corners, a thin light border, a soft shadow, and three dots in the title (orange, muted, paper).
- Buttons are solid paper chips with ink text and 3 px corners. The active one turns orange. Labels are lowercase.
- The font is Outfit, a rounded geometric sans close to the Clother font used on adris.dev.
- Two orange curves sweep behind the page. They are hidden in the black and high-contrast themes.
- Only the UI uses the brand colours. The emotion colours and the canvas drawing keep their own palette, because colour carries meaning there.

### Code layout

| Path | What it does |
|---|---|
| `index.html` | Markup only: controls, customize panel, stage, sidebar, element cards |
| `styles.css` | All styling, including the light, black and high-contrast themes |
| `src/main.js` | App state, wiring of buttons and inputs, and the frame loop |
| `src/math.js` | Small helpers: clamping, smoothing, semitones, colours, seeded random |
| `src/config/emotions.js` | The 9 emotions, the 10 voice cues, their weights and each emotion's cue profile |
| `src/config/demoVoices.js` | Settings for every demo voice and the music clip |
| `src/config/look.js` | Palettes, themes, look presets, defaults and saving to local storage |
| `src/config/elementCards.js` | Titles and mapping text for the 8 element cards |
| `src/audio/audioEngine.js` | Web Audio graph: source bus, panner, analysers, room noise, speaker output |
| `src/audio/voiceSynth.js` | Synthesised demo voices (sawtooth source, formants, breath noise, vibrato) |
| `src/audio/musicSynth.js` | The music demo clip |
| `src/audio/liveInputs.js` | Audio file playback and microphone input |
| `src/analysis/soundFeatures.js` | An empty `SoundFeatures` object in the shape of `types.ts` |
| `src/analysis/spectralTools.js` | YIN pitch, MFCC, chroma, spectral peaks, harmonic energy |
| `src/analysis/featureExtractor.js` | Fills every `SoundFeatures` field once per frame |
| `src/analysis/speakerBaseline.js` | Measures an uploaded file's typical pitch before it plays |
| `src/analysis/voiceTension.js` | Voice tension from spectral tilt and roughness, shared by the line colour and the tone guess |
| `src/analysis/emotionEstimator.js` | Measures the 10 cues and turns them into emotion probabilities, a label and an Unsure flag |
| `src/render/visualState.js` | Smooths features into drawing values: height, width, roughness, glow, colour |
| `src/render/phraseEnding.js` | Detects whether a phrase ended rising, falling or flat |
| `src/render/voiceLineRenderer.js` | Draws the Voice Line in all five line styles |
| `src/render/sceneViews.js` | Peripheral Halo, Ripple Pond and Sound Compass, plus the adapter that feeds them |
| `src/render/directionDial.js` | The direction dial in the sidebar |
| `src/ui/` | Building the panels, updating the readouts and the customize panel |

To try a new emotion or retune one, change `src/config/emotions.js`. To add a demo voice, add an entry to `src/config/demoVoices.js`. To add a view, add an object with `id`, `title`, `description`, `bestFor`, `mappings`, `createState` and `draw` to `SCENE_VIEWS` in `src/render/sceneViews.js`.

### Inputs

- **Demo voices:** calm, happy, excited, angry, afraid, surprised, sad, bored, tender, question and a short music clip. They are synthesised in the browser, so no files are needed.
- **Upload audio:** any mono or stereo file. Stereo gives a direction.
- **Microphone:** live input.
- **Background noise** and **Move speaker** add room noise and pan the demo voice left and right, to exercise Texture and Spatial.

### Features

The page has its own simple analysis that fills every field of `SoundFeatures` from `types.ts`: YIN pitch, RMS and dB, spectral centroid, flux and 13 MFCCs, HNR, harmonic peak ratio and 12-bin chroma, attack time from the onset envelope, flatness and peak count, an adaptive-noise-floor VAD with pause length, MFCC novelty and segment boundaries, left/right level and delay for direction, and a speech/music/noise/silence source label with hysteresis. The live object is shown at the bottom of the page. The renderer reads only these fields, so it can switch to the real engine once the extractors are done.

### Colour = voice tension

The line colour shows one thing: how tense or pushed the voice sounds, from relaxed to tense. Tension is the spectral tilt (energy 1–5 kHz against energy below 1 kHz) plus roughness, the same measure the tone guess calls vocal effort, taken as a median over the last 0.6 s and smoothed over 0.7 s, so the colour shows the state of the voice rather than single syllables. It is a measurement, not a guess, and it helps tell loud and happy from loud and angry, or quiet and calm from quiet and upset.

| Scale | Relaxed → tense | Used by |
|---|---|---|
| Cool → orange | `#3E6FA8` → `#8FB3E8` → `#F2C14E` → `#FF6200` | Default |
| Teal → coral | `#2F8F8A` → `#9FD8CF` → `#F7B58B` → `#FF7A59` | Low stimulation preset |
| Single orange | `#5A4A2A` → `#FF6200` | Smart glasses and high contrast presets |

Every scale gets brighter as tension rises, so it still reads in grayscale and for colour-blind users, and none uses red against green. A small legend under the stage (`colour = voice tension · relaxed ↔ tense`) has an on/off switch; off leaves the line neutral blue. Silence stays grey, and the tension value resets when a new source starts. The code is in `src/analysis/voiceTension.js` and the scales in `src/config/look.js`.

### Emotion estimate

Ten cues are measured over the last 2.5 s of voiced frames, using medians so single bad frames don't swing them:

| Cue | Measured as |
|---|---|
| Pitch level | Median pitch against the speaker's baseline (for uploaded files, measured from the whole file before it plays) |
| Pitch spread | Spread between the 15th and 85th pitch percentile |
| Speech rate | Syllable onsets per second |
| Loudness | Mean level of active frames |
| Vocal effort | Spectral tilt (energy 1–5 kHz against energy below 1 kHz), plus roughness |
| Breathiness | Voice noise (spectral flatness) in a quiet voice |
| Attack sharpness | How fast syllables reach their peak |
| Pause share | Share of the window without sound |
| Pitch tremor | Small fast pitch wobble |
| Pitch jump | Largest pitch rise within 0.5 s |

Noise in the voice counts as breathiness when the voice is quiet and as roughness (part of vocal effort) when it is loud, because a breathy voice points to sad or tender while a rough, loud voice points to anger.

Each of the 9 emotions (calm, happy, excited, angry, afraid, surprised, sad, bored, tender) is a target profile over these cues, following the usual direction of vocal emotion research. For example, sad is low, slow, quiet and breathy, and angry is loud, effortful, sharp and has wide pitch swings. The closest profile wins, and a label only changes after it has led for 0.7 s.

The result is shown only as a subtle guess, because the cues are reliable and the label is not. The line itself stays one neutral colour and carries only the cues. A small grey hint under the source chip says *"sounds a bit angry · guess"* (probability 50 % or more) or *"maybe angry? · guess"* (35 % or more), and disappears when the estimate is unsure, below 35 %, or the sound is music. The sidebar's **Tone guess** panel gives a one-line summary such as *"Leaning angry, maybe excited"*, with all nine bars folded away under **show all guesses**.

A sound is only called music when it is continuous **and** not one clear voice (median HNR below 7 dB), so a lone shouted or chanted voice stays speech and keeps its emotion.

The profiles are tuned on the synthetic demo voices and one real recording (an angry man shouting). They need more real recordings, ideally several speakers per emotion, before they can be trusted. The page presents the result as how a voice sounds, not how the person feels.

### Views

| View | What it shows |
|---|---|
| Voice Line | Pitch is height, loudness is thickness, timbre makes jagged edges, low HNR makes a glow, sharp attacks make spikes, syllables make beat marks, pauses get length labels, colour is voice tension |
| Peripheral Halo | Only the edges of the view glow, on the side the sound comes from |
| Ripple Pond | Rings spread from the source, one ring per event |
| Sound Compass | A horizon line with a dot per sound and its direction |

Peripheral Halo, Ripple Pond and Sound Compass come from the team's "Ways to See Sound" page and are fed with the prototype's features through an adapter. They label the speaker by kind of sound (voice, music, noise), not by emotion.

### Customize look

Line style (ribbon, thin line, beads, particles, mirrored wave), background (dark, light, black, high contrast), tension colours (cool → orange, teal → coral, single orange), tone guess colours (default, colour-blind safe, soft pastel, one colour), sliders for thickness, scroll speed, glow, edge jaggedness and pitch zoom, switches for grid, beat marks, pause labels, pulse rings, the rising/falling arrow, the tone guess hint and the person silhouette, and presets (Default, Minimal, Low stimulation, Smart glasses, High contrast, Playful). Choices are kept in the browser's local storage. Every element card also has an on/off switch, so user tests can check which mappings help.

### Limits

- One sound source at a time. The scene views were built for several voices around the user.
- No speech-to-text, so Kinetic Captions from "Ways to See Sound" is not included.
- The analysis is a simplified stand-in for `packages/core`, not a replacement for it.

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

- Move the Voice Line renderer and the emotion estimate from `prototypes/voice-line/` into `packages/render` and feed it from `@detrio/core`
- Record real voices for each emotion in `test/fixtures` (several speakers each) and retune the emotion profiles in `src/config/emotions.js`
- `packages/render`: WebGL2 shaders that turn `SoundFeatures` into visuals, designed on black so they also work on see-through glasses
- `apps/demo`: the actual demo app on top of core and render
- Capacitor wrapper for an Android build, then smart-glasses targets

## README history

| Rev | Date | Human | Agent | Summary | File |
|---|---|---|---|---|---|
| 0009 | 2026-11-12 | adris | Claude Code (Claude Opus 5.5) | Line colour shows voice tension (relaxed → tense) with three colour-blind-safe scales and a legend | `README.md` (current) |
| 0008 | 2026-11-12 | adris | Claude Code (Claude Opus 5.5) | Emotion shown only as a subtle tone guess; neutral line colour, optional guess tint | [0008](docs/readme-archive/0008_2026-11-12_claude-code-opus-5-5.md) |
| 0007 | 2026-11-12 | adris | Claude Code (Claude Opus 5.5) | Merge of `main` (0003-main, core elements) into the Voice Line branch | [0007](docs/readme-archive/0007_2026-11-12_claude-code-opus-5-5.md) |
| 0006 | 2026-11-12 | adris | Claude Code (Claude Opus 5.5) | Emotion estimate retuned on a real angry recording: vocal effort, roughness vs breathiness, file pitch baseline, Unsure, music check | [0006](docs/readme-archive/0006_2026-11-12_claude-code-opus-5-5.md) |
| 0005 | 2026-11-12 | 0skrrr | Claude Code (Claude Opus 5.5) | Voice Line UI restyled after adris.dev with the brand colours, visual style documented | [0005](docs/readme-archive/0005_2026-11-12_claude-code-opus-5-5.md) |
| 0004 | 2026-11-12 | adris | Claude Code (Claude Opus 5.5) | Voice Line prototype split into modules with readable names, code layout documented | [0004](docs/readme-archive/0004_2026-11-12_claude-code-opus-5-5.md) |
| 0003 | 2026-11-12 | adris | Claude Code (Claude Opus 5.5) | Voice Line prototype: full SoundFeatures in the page, 9 emotions, 4 views, look customization | [0003](docs/readme-archive/0003_2026-11-12_claude-code-opus-5-5.md) |
| 0003-main | 2026-11-12 | 0skrrr | Claude Code (Claude Opus 5.5) | All 8 elements, classifier, dsp and smoothing implemented and tested; new team split | [0003-main](docs/readme-archive/0003-main_2026-11-12_claude-code-opus-5-5.md) |
| 0002 | 2026-11-12 | 0skrrr | Claude Code (Claude Opus 5.5) | Project overview, setup, structure, contract, team split, rules, multi-mic and spatial | [0002](docs/readme-archive/0002_2026-11-12_claude-code-opus-5-5.md) |
| 0001 | 2026-11-09 | Jan Michalčák | none | Starter README for team Detrio | [0001](docs/readme-archive/0001_2026-11-09_human-jan-michalcak.md) |
