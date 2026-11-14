> **README revision 0040** · 2026-11-14
> Human: 0skrrr · Agent: Claude Code (Claude Opus 5.5)
> Changes: added a root `.gitignore` so git no longer tracks `node_modules`, build output (`dist`, `target`, `build-android`, APK, DMG, EXE), the downloaded speech models, local certificates and `.DS_Store`. The repo went from 2.2 GB to source only so it can be pushed to GitHub. New **Repository and generated files** section explains what is left out and how to get it back.
> Previous revision: [0039](docs/readme-archive/0039_2026-11-13_claude-code-opus-5-5.md)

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
- **Prototype:** `prototypes/voice-line/` shows what the renderer could look like, now with live subtitles from the browser's speech recognition and a sarcasm check that combines the words with the voice. Its UI uses the Detrio brand style (see **Visual style**). It does not use `@detrio/core` yet, even though the engine's elements now work. See **Voice Line prototype** below.
- **App:** `apps/app` is the whole app for a MacBook, Android and Windows, shown to users as **HearBy** with the black-and-orange wave logo. It follows the app flow (intro, showcase, legend, customization, camera overlay, settings, sound to graph, record the graph), has every feature of the prototype, including live subtitles, except the sarcasm check, and draws with the prototype's graph code. It builds as an Android APK (Capacitor) and a native macOS app (Tauri). See **App** below.
- **Not started:** the visual renderer (`packages/render`).
- **Repository:** git tracks source only. Packages, builds and speech models are recreated locally (see **Repository and generated files**). The repo is on GitHub as `0skrrr/HearBy`.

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

```bash
pnpm app
```

`pnpm app` starts the Detrio app on port 5180. See **App** below.

### Repository and generated files

The root `.gitignore` keeps generated and machine-specific files out of git. GitHub rejects files over 100 MB, and several of these are 230 to 290 MB.

| Left out | How to get it back |
|---|---|
| `node_modules/` | `pnpm install` |
| `dist/`, `src-tauri/target/` | `pnpm build`, `pnpm --filter @detrio/app mac` |
| `build-android/`, `*.apk` | `pnpm --filter @detrio/app android` |
| `*.dmg`, `*.exe`, `*.app` | the Mac and Windows builds below |
| `apps/app/public/models/` | downloaded by `scripts/fetchSpeechModel.js`, which runs before `dev` and `build` |
| `prototypes/voice-line/.certs/`, `*.pem` | `serve_https.py` creates a new self-signed certificate on first run |
| `.env`, `.DS_Store`, test caches, logs | not needed |

Share finished APK, DMG and Windows builds as attachments on a GitHub Release, not in a commit.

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
   ├─ app/                       @detrio/app, the Detrio app for MacBook and Android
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
| `src/speech/liveSubtitles.js` | Live subtitles with the Web Speech API: restarts, interim and final text, errors, saved settings, and one utterance per final result |
| `src/tone/` | The sarcasm check: voice log and summary per utterance, word list, text models in a worker, mismatch rules, AI check client and the module that runs it all |
| `serve_https.py` | HTTPS server for phones and the `/api/tone` endpoint that forwards the AI check to Groq |
| `src/ui/` | Building the panels, updating the readouts, the customize panel and the subtitle boxes |

To try a new emotion or retune one, change `src/config/emotions.js`. To add a demo voice, add an entry to `src/config/demoVoices.js`. To add a view, add an object with `id`, `title`, `description`, `bestFor`, `mappings`, `createState` and `draw` to `SCENE_VIEWS` in `src/render/sceneViews.js`.

### Inputs

- **Demo voices:** calm, happy, excited, angry, afraid, surprised, sad, bored, tender, question and a short music clip. They are synthesised in the browser, so no files are needed.
- **Upload audio:** any mono or stereo file. Stereo gives a direction.
- **Microphone:** live input.
- **Background noise** and **Move speaker** add room noise and pan the demo voice left and right, to exercise Texture and Spatial.

### Features

The page has its own simple analysis that fills every field of `SoundFeatures` from `types.ts`: YIN pitch, RMS and dB, spectral centroid, flux and 13 MFCCs, HNR, harmonic peak ratio and 12-bin chroma, attack time from the onset envelope (from 25 % of the rise to 3 dB below the syllable's peak, so a level that keeps creeping up after a snap start still counts as sharp; a ▲ needs about 68 ms or less), flatness and peak count, an adaptive-noise-floor VAD with pause length, MFCC novelty and segment boundaries, left/right level and delay for direction, and a speech/music/noise/silence source label with hysteresis. The live object is shown at the bottom of the page. The renderer reads only these fields, so it can switch to the real engine once the extractors are done.

### Colour = voice tension

The line colour shows one thing: how tense or pushed the voice sounds, from relaxed to tense. Tension is the spectral tilt (energy 1–5 kHz against energy below 1 kHz) plus roughness, the same measure the tone guess calls vocal effort, taken as a median over the last 0.6 s and smoothed over 0.7 s, so the colour shows the state of the voice rather than single syllables. It is a measurement, not a guess, and it helps tell loud and happy from loud and angry, or quiet and calm from quiet and upset.

| Scale | Relaxed → tense | Used by |
|---|---|---|
| Detrio | `#9C928B` → `#F7F7F7` → `#FFB07A` → `#FF6200` (light background: `#B3AAA3` → `#4A443F` → `#D95300` → `#FF6200`) | Default |
| Cool → orange | `#3E6FA8` → `#8FB3E8` → `#F2C14E` → `#FF6200` | |
| Teal → coral | `#2F8F8A` → `#9FD8CF` → `#F7B58B` → `#FF7A59` | Low stimulation preset |
| Single orange | `#5A4A2A` → `#FF6200` | Smart glasses preset |
| High contrast | `#00E5FF` → `#FFFFFF` → `#FFE600` | High contrast preset |

Cool → orange, Teal → coral and Single orange get brighter as tension rises, so they still read in grayscale. Detrio goes from grey through paper white to orange, so it tells relaxed from tense by colour (grey against orange) rather than by brightness; for full grayscale reading pick one of the other three. None uses red against green. High contrast keeps every colour at full brightness on pure black and tells relaxed from tense by hue (cyan against yellow, which colour-blind users can also tell apart). The glow (breathy or noisy voice) has the colour of the line. In every background it is drawn at 60 % instead of 40 % so it reads clearly; in high contrast it is brighter still (85 %) with a slightly tighter blur, silent parts are a lighter grey, and the preset turns glow on (1.2×) with a thicker line (1.5×). A small legend under the stage (`colour = voice tension · relaxed ↔ tense`) has an on/off switch; off leaves the line neutral paper white. Silence stays grey, and the tension value resets when a new source starts. The code is in `src/analysis/voiceTension.js` and the scales in `src/config/look.js`.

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

### Live subtitles

The **Subtitles** button next to **Microphone** turns on live subtitles, with a language picker (English, Čeština, Slovenčina, Deutsch). They use the browser's own speech recognition (Web Speech API), so there is no model to download and no API key.

- Text appears while the person is still speaking in light grey (interim results) and turns white once the browser is sure (final results). The last ~140 characters stay on screen and fade away after 6 s without new words.
- On the page the subtitles sit at the bottom of the stage. In the camera overlay they sit bottom left, large, next to the graph, and the camera toolbar has its own **Subtitles** button.
- The recogniser gets the same audio as the analysis: the raw microphone track, or for uploaded files the engine's output through a `MediaStreamAudioDestinationNode`, passed to `recognition.start(audioTrack)`. Chrome on desktop supports this since version 133. Browsers that don't (Safari, Chrome on Android) ignore the track and listen to the microphone, so a file is only subtitled through the speakers.
- **On-device first:** before starting, the page asks `SpeechRecognition.available({ langs, processLocally: true })`. When the browser has (or can download) an on-device model for the language, it installs it with `SpeechRecognition.install()` and recognises with `processLocally = true`, so no internet is needed and the audio stays on the device; the note then says *on this device*. Chrome has this since version 139, for a limited set of languages (English works, Czech may not). Otherwise it uses the browser's cloud service.
- Chrome stops recognition after a pause, so the page starts a new recogniser right away. After a network error it retries once after 3 s, then stops with a note, because a browser without access to Google's speech service (Brave, plain Chromium, apps built on a web view such as the Tauri Mac app) fails every time. Blocked microphone, missing microphone and unsupported language also stop the subtitles with a note.
- Demo voices are synthesised vowels without words, so they only show a note.
- On/off and the language are kept in local storage (`detrio-voice-line-subtitles`).
- **Privacy:** in cloud mode Chrome and Edge send the audio to their speech servers, so subtitles need internet and the audio leaves the device. On-device mode keeps it local. Safari uses Apple's recogniser, which can run on the device. A fully private version would run Whisper in the browser with Transformers.js; that is not built yet.

### Words + voice (sarcasm check)

The sidebar panel **Words + voice** checks every finished subtitle line for sarcasm. The idea: sarcasm is often a mismatch between the words and the voice, for example positive words said slower, lower and flatter than the speaker usually talks, or with an exaggerated melody. Studies on English find sarcastic lines slower, lower and with a narrower pitch range, and slower speech is the most consistent cue across languages. The result is only shown as a guess, with the reason next to it.

Modes: **Off**, **In this browser** and **+ AI check**. The choice is kept in local storage (`detrio-voice-line-tone`). The panel also has a text box to test a typed line without voice.

For every final subtitle result:

1. **Utterance.** The subtitles report the line with its start (when the first interim words appeared) and end time.
2. **Voice summary** (`src/tone/prosodyLog.js`). Every frame of the last 90 s is logged (loudness, pitch, onsets, tension). For the utterance it measures speech rate, median pitch, pitch range (15th to 85th percentile), loudness, tension and how the line ended, and compares them with the same speaker over the whole log. The comparison starts after 6 s of speech; before that the line says *still learning this voice*. The log resets when a new source starts. Cues: slower, faster, lower, higher, flat melody, exaggerated melody, louder, quieter, plus *ends rising/falling* and *tense voice*.
3. **Words.**
   - English: two text models run in a Web Worker with Transformers.js 4.2 from jsDelivr: `Xenova/distilbert-base-uncased-finetuned-sst-2-english` (positive or negative) and `Xenova/twitter-roberta-base-irony` (ironic or not), both 8-bit, about 190 MB together, downloaded once and then cached by the browser.
   - Other languages, offline, or when the download fails: a small English and Czech word list (`src/tone/wordLists.js`) gives positive or negative words and known sarcastic phrases such as *yeah right*, *thanks a lot*, *no to je super*.
4. **Rules** (`src/tone/toneRules.js`). Mismatch = how positive the words are × how odd the voice is (slow, low and flat together, or an exaggerated melody). Lines of 4 words or fewer weigh the voice 1.2× more. Sarcasm = 1 − (1 − 0.7 × irony) × (1 − 0.8 × mismatch), so one strong cue or two medium cues are enough. From 55 % the line is flagged.
5. **AI check** (optional). The page posts the line, the 3 lines before it and the voice cues as words to `/api/tone`. `serve_https.py` sends them to Groq's OpenAI-compatible chat API (default model `openai/gpt-oss-20b`, low reasoning effort, JSON answer) and returns `{ sarcasm, emotion, reason }`. The final score is 60 % AI and 40 % rules, and the AI's reason replaces the rule reasons. The API key stays on the server.
6. **Display.** A flagged line shows a small orange-bordered hint above the subtitles for 7 s, for example *maybe sarcastic? · positive words, slower than usual, flat melody*, also in the camera overlay. The panel lists the last 6 lines with the verdict, the reason, the voice cues, how positive the words are and where that came from, and the AI's emotion word.

To use the AI check, get a free key at console.groq.com and start the page with the HTTPS server:

```bash
cd prototypes/voice-line
GROQ_API_KEY=your-key python3 serve_https.py
```

Open `https://localhost:8443` and accept the certificate warning once. `GROQ_MODEL` picks another model. Without the key the AI check answers that it is off, and the rest still works.

Tested in headless Chrome with a fake speech recogniser, a fake Groq server and the real `serve_https.py`: lines, voice summaries, rules, AI merge, hint and fallback to the word list all work. Not tested yet with real speech or the real models and Groq.

Limits of the check:

- Sarcasm detection is hard even for research systems (around 70 % F-score on the MUStARD dataset), so the result is a hint, not a verdict.
- The text models are English and were trained on tweets. Czech uses the word list or the AI check.
- The cue directions come from English research; other languages can differ (Italian sarcasm is higher, not lower). They should be checked on Czech recordings.
- A cloud AI check sends the words and voice cues (not the audio) to Groq.

### Limits

- One sound source at a time. The scene views were built for several voices around the user.
- Subtitles are plain text. Kinetic Captions from "Ways to See Sound" (words styled by how they were said) is not included yet, because the Web Speech API gives no timing per word.
- The analysis is a simplified stand-in for `packages/core`, not a replacement for it.

## App

`apps/app` (`@detrio/app`) is the whole app as one web app that runs full screen on a MacBook and on an Android phone in landscape. It is plain JavaScript on Vite, with no framework.

### Running it

```bash
pnpm app
```

- **MacBook:** open `https://localhost:5180` and accept the certificate warning once.
- **Android:** open `https://<your-mac-ip>:5180` on the same Wi-Fi, accept the warning, and turn the phone sideways. Chrome's menu → **Add to home screen** installs it as an app that opens full screen in landscape. On a Mac, Chrome's **Install** button in the address bar does the same.
- `DETRIO_PLAIN_HTTP=1 pnpm app` serves plain HTTP. That is enough on `localhost` and for browsers that refuse a self-signed certificate.

### Android build

The Android app wraps the same web app with Capacitor 8. It needs Android Studio (for its Java) and the Android SDK in `~/Library/Android/sdk`, or `ANDROID_HOME` set.

```bash
pnpm --filter @detrio/app android
```

This builds the web app into `dist/` and runs `scripts/buildAndroid.js`. That script:

1. generates the Android project in `apps/app/android/` with `cap add android` (only the first time) and copies the web app into it with `cap sync`;
2. adds the camera and microphone permissions and a landscape lock (`sensorLandscape`) to `AndroidManifest.xml`;
3. replaces `MainActivity.java` with `android-overrides/MainActivity.java`, which hides the status and navigation bars (swipe from an edge shows them for a moment);
4. sets the app name from `capacitor.config.json` in `strings.xml` and turns `src-tauri/icons/icon.png` (the black-and-orange wave logo) into the launcher icons with `sips`, including the adaptive icon on a `#1D1D11` background;
5. builds a debug APK with Gradle and copies it to `apps/app/build-android/hearby-debug.apk`.

`android/` and `build-android/` are not committed: they are generated, and Capacitor's generated files contain comments, which rule 1 forbids. Everything the build changes lives in the script and in `android-overrides/`.

Install the APK by copying it to the phone and opening it (allow installs from unknown sources), or with USB debugging on:

```bash
adb install -r apps/app/build-android/hearby-debug.apk
```

Inside the app the page is served from `https://localhost`, so the camera and microphone work without the certificate warning. Android asks for both permissions the first time the camera overlay opens. A browser download does nothing inside an Android app, so exports and recordings are written with `@capacitor/filesystem` and handed to the Android share sheet (`@capacitor/share`), where you can keep them in Drive or Files.

The build uses Gradle 9.2.0 instead of the 8.14.3 Capacitor asks for, because Android Studio's Java 25 needs Gradle 9.1 or newer.

### Mac build

The Mac app wraps the same web app with Tauri 2. It needs Rust (`rustup`) and Xcode's command-line tools.

```bash
pnpm --filter @detrio/app mac
```

This builds the web app and runs `tauri build`, which compiles `src-tauri/` and writes `HearBy.app` and a `.dmg` to `apps/app/src-tauri/target/release/bundle/`.

| Path | What it does |
|---|---|
| `src-tauri/Cargo.toml`, `build.rs` | The Rust app, depending only on `tauri` |
| `src-tauri/src/main.rs` | Opens the HearBy window (1280 × 800) and saves the app's downloads (exports, recordings) to the Downloads folder |
| `src-tauri/tauri.conf.json` | App name (HearBy), identifier `app.detrio`, `../dist` as the web content, bundle targets and icons |
| `src-tauri/Info.plist` | The texts macOS shows when HearBy asks for the camera and the microphone |
| `src-tauri/icons/` | App icons, made from `public/icon.svg` with `tauri icon` |

The files are written by hand instead of with `tauri init`, because the generated ones contain comments. `target/`, `gen/` and `Cargo.lock` are not committed (`Cargo.lock` starts with a comment). The app is not signed, so on another Mac the first open needs right-click → **Open**, or `xattr -cr HearBy.app` after downloading.

### Windows build

The Windows app is the same Tauri app, cross-compiled on a Mac with `cargo-xwin` (needs `rustup target add x86_64-pc-windows-msvc`, `cargo install cargo-xwin` and `brew install llvm`):

```bash
PATH="/opt/homebrew/opt/llvm/bin:$PATH" pnpm --filter @detrio/app tauri build --runner cargo-xwin --target x86_64-pc-windows-msvc --bundles nsis
```

The `.exe` lands in `src-tauri/target/x86_64-pc-windows-msvc/release/`. The NSIS installer step crashes on macOS (`makensis` runs out of memory on the 245 MB program, at any compression), so for now the program is shared as a portable zip. It needs WebView2, which Windows 10 and 11 already have. A real installer needs a build on Windows.

### App flow

The screens follow the team's flow diagram. Each one is a `<section data-screen>` in `index.html` with a module in `src/screens/`. The address bar shows the screen (`#overlay`, `#settings`…), so the Android back button works.

| Screen | What it does | Next |
|---|---|---|
| Intro (`onboarding`) | What Detrio does, and why it needs the microphone and camera | Showcase |
| Showcase | Demo voices, the microphone, **sound on/off**, **background noise** (changes Texture) and **subtitles**, with the graph next to them | Legend |
| Legend | The 8 elements and what each changes on the line (from `elementCards.js`), the tension colour scale and the tone guess, each with an on/off switch | Customization |
| Customization | The prototype's **Customize look** options for the Voice Line, in sections with icons: **Presets** (tiles with a small preview of each look), **Look** (line style icons, background swatches, tension colour bars, tone guess colour dots), **Fine-tune** (sliders with icons), **Show on the graph** (switches), **Subtitles** (switch, language and engine tiles) and **Camera view** (graph size). Each section folds open and closed; Presets starts open. Icons are in `src/screens/customizeIcons.js` | Back to settings (first launch: start) |
| Camera overlay | Camera full screen, the graph without background in the bottom right, the tone guess hint, live microphone, subtitles when on, and lessons when one is running. Only a small, half-transparent gear icon in the top left: it is the user's view of the world, so it stays clear | Settings |
| Settings | Learn, sound to graph, record video, save graph from the camera, customization, legend, show the intro again, and switches for subtitles in the camera view and the front camera | Back to camera |
| Learn | The 11 lessons with stars, and a mixed review once two are done. Starting one opens the camera overlay in lesson mode | Camera overlay |
| Sound to graph (`graph-file`) | Open an audio file or a `.detrio` graph and watch its graph, with an overview of the whole recording and its saved subtitles. **Save .detrio** keeps a recording's graph. **Export video** saves the graph as WebM or MP4, **export data** saves every frame's `SoundFeatures` as JSON | Back to settings |

- The intro, showcase, legend and customization only appear on the first launch. After that the app opens straight into the camera overlay. **Show the intro again** in settings replays them.
- From settings, legend and customization go back to settings and the camera instead of continuing the intro.
- **Open settings from the camera:** tap the gear icon in the top left, press and hold anywhere for about 0.6 s (touch or mouse), or press `S` or Escape. The first time, a hint explains the hold for 5 s.
- **A fresh graph for every sound:** the graph is wiped when a lesson clip starts (including replays), when a lesson starts or reaches its real-world step, and when a new file plays in sound to graph, so an old line never mixes with the new one. Wiping also resets the line's height and thickness, so the silent line afterwards starts thin and in the middle instead of carrying the last voice's shape.
- The tone guess hint sits in the top right of every graph. The app shows no *ended rising / falling* banner: the end of the line already shows it, so the banner was clutter. The phrase-ending detector still runs, because the pitch lesson's real-world step listens for a rising end.
- When the graph changes size (for example when a lesson enlarges it), the points already drawn are scaled to the new size, so old and new points never get joined by a long straight segment.
- On Android the overlay asks for full screen and a landscape lock, and uses the back camera; the camera button next to the settings gear switches it (kept as `cameraFacing` in the app settings). On a MacBook it uses the built-in camera, mirrored. A browser only lets a page use sound after a tap. When the app opens straight into the camera, it therefore shows **tap to start listening**.
- **Record video** (settings) opens the camera and records what you see: the camera picture with the graph in its corner, plus the microphone, as WebM (MP4 on Safari). A hidden canvas copies both every frame (`src/graph/overlayRecorder.js`). A ● timer shows top right while it records; tapping it stops the recording and saves the video like the other exports.
- Graphs show the tension colour key (relaxed ↔ tense) when they are framed, and the small tone guess hint everywhere, including the camera overlay. Both follow the switches in customization and the legend.
- Demo voices stop when you leave the screens that show the graph, and background noise switches off when you leave the showcase.
- The line's tension colours default to the **Detrio** scale (`#9C928B` → `#F7F7F7` → `#FFB07A` → `#FF6200`): relaxed is warm grey, tense is the brand orange. On the light background the scale switches to its `lightStops` (`tensionStops(look)` in `src/config/look.js`) so the middle is dark instead of white. Soft-start beat dots and the neutral line (tension colour off) take the theme's `neutralColor` (paper on dark, ink on light); sharp starts (spike and ▲) are brand orange (`#FF6200`). Pauses get a thin bracket and a chip in the theme's grey, section lines are faint dashed lines in the same grey. The Hz values and ↑ HIGH / ↓ LOW are plain white text (ink on the light background); the pause lengths are plain brand-orange text (Outfit 10 px for the graph labels) with no background; the grid lines stop before the labels at the right edge. Saved looks carry `version: 2`; an older saved look on the old default scale switches to Detrio once.
- The graph follows the brand: the dark theme draws on `--stage` (ink darkened 35 %, `#13130b`) with a paper-coloured grid, the light theme uses an ink grid on paper, and the graph's labels use Outfit. Only the data colours (emotions, tension, beats, pauses) keep their own hues, so the legend still matches. Over the camera the graph has the same rounded frame and thin border as the app's windows.
- In sound to graph the graph background is almost transparent (12 % of `--stage`), so the window's own background shows through.
- Over the camera the graph sits on a black background at 45% opacity (`.graph-stage.transparent`), so the line stays readable on bright scenes. `src/graph/overlayRecorder.js` paints the same background into recorded videos.
- The camera `<video>` has `disablepictureinpicture`, and `src/platform/camera.js` closes any picture-in-picture window when the camera starts or stops, so Chrome cannot pull the camera into a floating window.
- The look and the app settings are saved in `localStorage` (`detrio-voice-line-look`, `detrio-app-settings`).

### Languages

The app is in **English** and **Czech** (`src/i18n/`).

- **Default language:** on the first start the app guesses from the location: a time zone of `Europe/Prague` or `Europe/Bratislava` means Czech. Otherwise it takes the first of the browser's languages it knows (`cs` and `sk` count as Czech), and falls back to English. The time zone is used instead of GPS because it needs no permission prompt and works offline.
- **Switching:** an `EN | CS` switch in the welcome screen's title bar, and **Language: English | Čeština** in settings. The choice is kept in local storage (`detrio-app-language`) and wins over the guess from then on. Switching updates the open screen straight away.
- **What is translated:** all text in `index.html` (`data-i18n`, `data-i18n-html`, `data-i18n-title` and `data-i18n-aria` attributes), every message from the code, the 11 lessons (titles, explanations, questions, answers and practice steps, written as `words(en, cs)` in `lessons.js`; the synthetic voices already followed the language), the legend cards, customization, the demo voice names, the tone guess hint (*zní naštvaně · odhad*), the saved-file messages and the graph's own labels (*VYSOKO*, *NÍZKO*, *pauza 1,2 s* with a decimal comma).
- **How the Czech is written:** every Czech text was rewritten for the place it appears, not translated word by word. Texts that get pieces inserted were checked with each piece: `{focus}` is always an accusative noun phrase that follows *Sledujte* or *Stačí sledovat* (for example *výšku čáry a směr, kterým míří její konec*), `{element}` follows *vyčíst*, and the tone guess uses adverbs (*zní naštvaně*, *možná zní klidně*). English "the line" is *graf* when it means the whole picture you read (*Čtení grafu*, *Naučte se číst graf*, *Co graf znamená*) and *čára* only for the drawn line and its properties (*tloušťka čáry*, *okraje čáry*, *barva čáry*). The same words are used everywhere: *značky úderů* for beat marks, *režim kamery* for the camera view, *výuka* for Learn, *oznamovací věta* for a statement, *zastřený hlas* for a breathy voice, *lesklý střed* for the glossy core. Example sentences use Czech quotation marks („…“) through `lesson.quoted`.
- **Subtitle notes:** the status lines come partly from the shared prototype code in English, so the app translates them by their English text when it shows them (`NOTE_TRANSLATIONS` in `strings.js`). Engine suffixes such as * · built-in model (GPU)* are translated separately (`NOTE_SUFFIXES` in `language.js`).
- **Subtitle language:** it follows the app language: on the first start, and every time the app language is switched (Czech → `cs-CZ`, English → `en-US`). It can still be set by hand in customization (English, Čeština, Slovenčina, Deutsch), and that choice stays until the app language is switched again.
- **Adding a language:** add it to `APP_LANGUAGES` in `src/i18n/language.js`, add a block to `STRINGS` (and `NOTE_TRANSLATIONS`) in `src/i18n/strings.js`, and add the language to the `words(...)` texts in `lessons.js`. Missing keys fall back to English.

### Tone guess with AI

The tone guess on the graph (*zní naštvaně · odhad*) normally comes from the voice alone (`emotionEstimator.js`). When subtitles are on and the dev or preview server has a Groq key, it also uses the words:

- `src/graph/aiTone.js` watches the subtitles. Each new finished line goes to `POST /api/tone` with the last 3 lines as context, the voice's own guess and its tension (*tense, pushed voice*), and the app language. At most one failure per minute is retried; without a key or offline it stays quiet and the voice guess works as before.
- `scripts/toneApi.js` is a Vite plugin that answers `/api/tone` in `pnpm dev` and `pnpm preview`. It asks Groq (`openai/gpt-oss-20b`, or `GROQ_MODEL`) for JSON `{"emotion", "sarcasm"}`, with the emotion limited to the app's 9 emotions. The key never reaches the browser. Put `GROQ_API_KEY=…` in `.env` at the repository root (ignored by git) or in the environment.
- `graphHost.js` blends the two: the AI's emotion counts 60 % right after the line and fades to nothing over 9 s, the voice estimate makes up the rest. If the AI says sarcasm ≥ 0.55, the tag says *zní ironicky · hlas + AI* with an orange dot. Guesses that used the AI end in *· hlas + AI* (*· voice + AI*), voice-only ones in *· odhad*.
- Once shown, the tag stays for 4 s after the guess falls below the threshold (`GUESS_HOLD_MS`), so short dips don't make it blink; a newer guess replaces it straight away.
- The tag (`.tone-hint`) is white text with a soft shadow and a dot in the emotion's colour, with no background.
- **Sarcasm demo:** the showcase's *sarcasm* button plays the flat *bored* voice, shows the line *No skvělý, zase prší. Prostě paráda.* (*Oh great, it's raining again. Just perfect.*) in the subtitle spot and sets a prepared AI answer (happy words, sarcasm 0.85) every 1.5 s while it plays, so it works without a Groq key or internet. A note under the buttons says that the AI answer is prepared.
- The Mac app and the Android app have no server, so they show the voice guess only.

### Music guess

When the source label says music, the tone tag shows a music guess instead of a voice emotion (`src/graph/musicGuess.js`), for example *music · calm · F♯ major · guess* or *hudba · smutná · ~84 BPM · A moll · odhad*.

- **Key:** the 12-bin chroma is averaged over about 8 s and compared with the Krumhansl–Kessler major and minor key profiles for all 12 tonics (correlation). The best match gives the key; it is only shown when the correlation is at least 0.55. Czech uses Czech note names (H for B, B for B♭) and *dur* / *moll*.
- **Tempo:** the extractor's `rhythm.bpm` from the onset times, shown when there is one.
- **Mood:** major or minor, crossed with lively (≥ 112 BPM or louder than −24 dB averaged over 4 s) or not: major + lively = upbeat (*veselá*), major + quiet/slow = calm (*klidná*), minor + quiet/slow = sad (*smutná*), minor + lively = dramatic (*dramatická*). The dot takes the colour of the matching emotion (happy, calm, sad, angry).
- It waits for 3 s of music before guessing and starts over when the source stops being music. It is a rough guess from simple features, not a trained model.

### Subtitles in the app

Live subtitles work on every screen that plays sound. Turn them on with the **subtitles** button in the showcase or sound to graph, the CC button next to the settings gear in the camera view, or in customization, which also picks the language (English, Čeština, Slovenčina, Deutsch) and the **subtitle engine**. The language is shared with the prototype's setting (`detrio-voice-line-subtitles`), the engine is kept in `detrio-app-subtitle-engine`.

| Engine | Where | Recogniser | What it hears |
|---|---|---|---|
| **Built-in model** (default in browsers and the Mac app) | Everywhere: any browser, Mac app, Android app | Whisper small on the GPU or Whisper base on the CPU, inside the app (`src/speech/whisperSubtitles.js`, see **Built-in speech model**) | The microphone, or a recording through the engine's subtitle track |
| System speech | Browser (Chrome, Edge, Safari) | The prototype's `liveSubtitles.js` (Web Speech API) | The microphone, or a recording in sound to graph |
| System speech | Mac app (Tauri) | The same, through WebKit and Apple's recogniser; `Info.plist` has the speech permission text | The microphone |
| System speech (default on Android) | Android app | The phone's own speech recogniser (`src/speech/nativeSubtitles.js`, using `@capacitor-community/speech-recognition`), because the Android web view has no Web Speech API | The microphone only |

- **Languages on the device (system speech).** In Chrome and Edge, the first time subtitles start, the app checks English, Czech, Slovak and German and installs every one the browser can run on the device, all at once (`SpeechRecognition.install`), with a note while it downloads. The browser keeps them, so later starts and language changes need no download, work offline and keep the audio on the device. The models belong to the browser, so they cannot be packed inside the app itself; a browser that can't run speech on the device skips this and uses its speech service as before. The Android app uses the phone's own recogniser and its language packs.
- In framed graphs the text sits at the bottom of the graph. In the camera overlay it sits bottom left, large, next to the graph, and the corner graph hides its own copy.
- Demo voices have no words, so subtitles show a short note instead. With nothing playing, they say they start with the microphone or a recording.
- The Android recogniser hears one phrase and then stops. `nativeSubtitles.js` checks every 0.7 s whether it is still listening, keeps the last phrase as final text and starts it again. Text fades after 6 s without new words, like in the prototype. After four restarts in quick succession without words it waits 4 s, so it does not spin when nobody talks.
- `src/speech/subtitles.js` picks the engine, follows the graph's sound source (it restarts when the source changes) and keeps all subtitle buttons and language buttons in sync. It reuses the prototype's `subtitlesView.js` for the text boxes (`#stage-subtitles`, `#camera-subtitles`).

### Built-in speech model

The default subtitles come from **Whisper** (OpenAI, MIT licence) in the ONNX conversions by `onnx-community` (Apache-2.0), run by **Transformers.js** 4 and ONNX Runtime Web inside the app. One multilingual model covers English, Czech, Slovak and German. Nothing is downloaded at run time and no audio leaves the device.

There are two sizes, and the worker (`src/speech/whisperWorker.js`) picks one when it loads:

| | Whisper small (GPU) | Whisper base (CPU) |
|---|---|---|
| When | The browser or app has WebGPU (Chrome, Arc, Edge, Safari 26 / macOS 26 app, many Android phones) and the files are there | Everything else, or if the GPU model fails to load |
| Files | `onnx-community/whisper-small`, 4-bit encoder (66 MB) and decoder (233 MB) | `onnx-community/whisper-base`, 8-bit encoder (23 MB) and decoder (54 MB) |
| Runtime | `public/ort/ort-wasm-simd-threaded.asyncify.{mjs,wasm}` (WebGPU build, 27 MB) | `public/ort/ort-wasm-simd-threaded.{mjs,wasm}` (14 MB) |
| Czech | Clearly better than base (OpenAI's published results show the larger Whisper sizes make far fewer Czech errors) | Understandable, with spelling errors |

The worker asks for a GPU adapter and checks that the small model's encoder file exists; if both are true it loads small on WebGPU, otherwise base on the CPU. After loading it transcribes 1 s of silence once, so the GPU shaders are compiled before the first real phrase. On the CPU it uses all cores but two (at most 8) when the page is cross-origin isolated.

`scripts/fetchSpeechModel.js` downloads both models and copies both runtimes; `pnpm --filter @detrio/app dev`, `build`, `android` and `mac` run it first and it skips files that are already there. Base is pinned to a revision and required. Small comes from `main` and is optional: if it cannot be downloaded the script warns and subtitles use base. The first `pnpm dev` after this change downloads about 300 MB. The web build, the APK and the Mac app grow by about 420 MB in total. `scripts/removeUnusedRuntime.js` still deletes the copies Vite puts in `dist/assets`, since the app loads the runtime from `/ort`.

The Mac app (`src-tauri/tauri.conf.json`) now sends `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`, like the dev server, so the CPU model can use several threads there too. The Google Fonts stylesheet is loaded with `crossorigin="anonymous"` so it still loads under that policy.

How it listens (`src/speech/whisperSubtitles.js`, `src/speech/whisperWorker.js`):

- The model runs in a Web Worker, so the camera and the graph keep running smoothly. It loads once, when subtitles are first switched on (about a second on a MacBook).
- A `ScriptProcessorNode` taps the same audio as the graph (the microphone track, or the engine's subtitle track for recordings) and resamples it to 16 kHz.
- A loudness gate that follows the room's noise floor decides when someone speaks. After 0.45 s of silence, or after 8 s, the phrase is transcribed and becomes final text.
- While a phrase goes on, grey interim text is updated only when the model is free: the first update comes 0.5 s into the phrase, the next ones at least 0.4 s apart and never sooner than 1.3× the last transcription took. Whisper always looks at a 30 s window, so one transcription costs about the same whatever the phrase length; the old fixed 1.2 s timer queued work faster than a slow device could do it and the text fell further and further behind.
- A finished phrase goes before any interim update. If a second phrase ends while the model is busy, the two are joined and transcribed together.
- Known phantom lines that Whisper invents in silence are dropped (for example *Thanks for watching*, *Titulky vytvořil…*, *Untertitel…*).
- Whisper sometimes loops one phrase until it runs out of tokens, which used to show as a block of the same text. The worker now caps the output at about 7 tokens per second of audio plus 10 (at most 160) and blocks any repeated 4-token run (`no_repeat_ngram_size`). On top of that, `prototypes/voice-line/src/speech/repeats.js` collapses repeated runs inside a phrase (a word only when it comes 3 or more times, so *no no* stays) and skips the overlap when a new phrase repeats the end of the shown text. The browser engine and the Android engine use the same guard, which also covers Android Chrome sending growing copies of the same sentence.
- The dev server sends `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy: credentialless`, so Chrome may use several CPU threads.
- Transformers.js needs the model folder as a plain path (`/models/`), not a full URL: with a URL it does not find the local `preprocessor_config.json` and the pipeline breaks.

Measured earlier with Whisper base on a MacBook in Chrome: English was word-perfect (*"The meeting starts at 3 o'clock. Are you coming with us tomorrow?"*) at about 1 s per update. Czech came out understandable but with spelling errors (*"…začína vetři hodiny… přijdeš zítra"*), which is why the GPU path uses Whisper small. Whisper small on WebGPU has not been measured on our devices yet. In a headless test without a GPU (2 slow cores) the base path loaded in 5 s and took about 3.2 s per transcription whatever the clip length, with the new limits accepted. The subtitles must be set to **Čeština** for Czech: the model is told the language and does not detect it.

### Learning

Lessons teach people to read the line, one element at a time, inside the camera overlay. Each lesson uses a **minimal pair**: the same sentence said two ways that differ in one property only. The words stay the same, so the only way to tell the two apart is the graph.

Every lesson has four steps and takes about three minutes:

| Step | What happens |
|---|---|
| 1 · Look | A card explains what to watch, and a label above the graph names it ("look at: where the end of the line points") |
| 2 · Compare | Clip A, then clip B, with the sentence and what changed. Both can be replayed |
| 3 · Spot it | Four clips in random order: "Statement or question?", answered by looking at the graph, with feedback after each |
| 4 · Real world | The microphone turns on: "Ask someone near you to say it as a question." Where it can, the lesson notices by itself (a rising phrase end, loudness, speech rate, sharp attacks, room noise, a long pause, tension, music); otherwise the learner taps **I saw it** |

The score gives one to three stars, saved in `localStorage` (`detrio-app-learning`). After two lessons a **mixed review** asks six questions from all finished lessons. During a lesson the graph is enlarged next to the card and framed in orange, and the start button, subtitles and hint are hidden.

| # | Lesson | Pair (English / Czech sentence) | Real-world check |
|---|---|---|---|
| 0 | Reading the line | Short vs long sentence (*Hi* / *Good morning, how are you today*) | Speech for 0.8 s |
| 1 | Pitch & melody | Statement vs question (*You're coming tomorrow* / *Přijdeš zítra*) | A phrase ends rising |
| 2 | Rhythm & tempo | Slow vs fast (*I will call you later* / *Zavolám ti později*) | 4.5 syllables per second |
| 3 | Dynamics | Quiet vs loud (*Please close the door* / *Zavři prosím dveře*) | Loud speech |
| 4 | Timbre | Smooth vs harsh voice (*Where is the station* / *Kde je nádraží*) | Self-report |
| 5 | Clarity | Clear vs breathy (*It is getting late* / *Už je pozdě*) | Self-report |
| 6 | Articulation | Soft vs sharp starts (*Put it on the table* / *Polož to na stůl*) | An attack under 30 ms |
| 7 | Texture | Quiet room vs noisy place (*Can you hear me* / *Slyšíš mě*) | Room noise |
| 8 | Form | Fluent vs hesitating (*I think we should wait* / *Myslím, že bychom měli počkat*) | A pause of 0.9 s inside speech |
| 9 | Tension | Relaxed vs tense (*I told you already* / *Už jsem ti to říkal*) | Tension above 0.7 |
| 10 | Speech or music | Speech vs the music clip | Music for 2 s |

**Where the sentences and sounds come from.** The sentences are written by the team for the lessons, in English and Czech: 3–7 everyday words, neutral so the words don't give away the voice. The language follows the subtitle language. The clips are made by the prototype's voice synthesizer, with the syllables of each sentence (*You're coming tomorrow* is 1 + 2 + 3 syllables), so each pair changes exactly one property. A clip can also be a recorded file (`{ file: "lessons/clip.webm" }` in `src/learn/lessons.js`). The plan for real voices:

1. **Record the team and friends in the app** with **save graph**, and use the `.detrio` audio as lesson clips (written consent from everyone recorded).
2. **CREMA-D** (91 actors, 12 sentences, 6 emotions, Open Database License) or **RAVDESS** (CC BY-NC-SA, non-commercial) for tension and tone lessons in English.
3. **Freesound** sounds marked CC0 for texture and a "sounds around you" lesson.

Live text-to-speech is not used: its sound goes straight to the speaker and can't be analysed.

| Path | What it does |
|---|---|
| `src/learn/lessons.js` | The 11 lessons: texts, sentences, clip recipes, quiz question, real-world prompt and check |
| `src/learn/lessonPlayer.js` | Runs a lesson or the mixed review inside the camera overlay |
| `src/learn/progress.js` | Stars and reviews in `localStorage` |
| `src/screens/learn.js` | The lesson list |

### Graph files (`.detrio`)

A `.detrio` file keeps a graph so it can be opened again later or on another device. It is a ZIP file:

| Inside | What |
|---|---|
| `meta.json` | Format and version, date, source, length, subtitle language, the look used, and the layout of `features.bin` |
| `audio.webm` (or `.m4a`, `.mp3`, `.wav`) | The sound. Camera captures are Opus at 24 kbit/s; a recording opened in sound to graph is kept as it was |
| `features.bin` | 30 frames per second of pitch, spectral centroid, loudness, tension, flags (active, onset, boundary, voiced), syllable rate, HNR, flatness, attack, source and tone guess, packed into 16-bit and 8-bit columns |
| `subtitles.json` | The subtitle text with its time |
| `preview.png` | A 600 × 120 picture of the whole graph |

A camera capture takes about 0.2 MB per minute plus a few kB of preview. **Save graph from the camera** in settings opens the camera and starts a capture; tapping its timer stops it and saves the file (download in a browser, Downloads in the Mac app, share sheet on Android). In sound to graph, a recording becomes a `.detrio` after one pass and **save .detrio** keeps it. **Open audio or .detrio** opens either; a `.detrio` plays its sound through the same analysis, so the live graph comes out the same and improves with the engine, and an overview strip shows the whole recording with a playhead and the saved subtitles.

| Path | What it does |
|---|---|
| `src/graphFile/detrioFormat.js` | Writing and reading `.detrio` (with `fflate`) and packing the feature columns |
| `src/graphFile/graphCapture.js` | Collects frames, subtitles and sound while a capture runs |
| `src/graphFile/overview.js` | Draws the overview strip and the preview |

### How it uses the prototype

The app does not copy the graph code. `vite.config.js` defines the alias `@voice-line` for `prototypes/voice-line/src`, and the app imports the audio engine, feature extractor, emotion estimate, voice tension, visual state, Voice Line renderer, demo voices, look presets, tension scales, element cards and the tone guess text (`toneGuessText` in `src/ui/readouts.js`, exported for this) from there. Any change to those files shows up in the app without changes to `apps/app`. When the prototype adds a new mapping or look option, the app needs it in `ALL_MAPPINGS_ON` (`graphHost.js`) or in the customization lists (`screens/customize.js`).

`src/graph/graphHost.js` owns the one canvas and the frame loop. Each screen moves that canvas into its own `data-graph-slot`. In the camera overlay it is mounted as transparent, so the canvas keeps no background. The renderer's own room grain (1.4 px, 32 % opacity) disappears on a camera picture, so in the overlay `src/graph/grainLayer.js` adds soft, glowing specks of 3–6 px (a blurred white sprite drawn with additive light, no hard edge) from 25 % to 60 % opacity as the room gets noisier; each speck twinkles slowly (off with reduce motion), so the noise reads like dust in light rather than dots, without changing the shared renderer.

The app draws only the Voice Line. The prototype's other views (Peripheral Halo, Ripple Pond, Sound Compass in `src/render/sceneViews.js`) are not used, and a saved `look.view` from the prototype is reset to `line` when the app starts.

| Path | What it does |
|---|---|
| `index.html` | All screens as sections, the shared graph stage |
| `src/main.js` | Loads settings and look, creates the graph host, screens and router, picks the first screen |
| `src/router.js` | Shows one screen at a time, `data-go` links, browser history |
| `src/storage.js` | App settings and look in `localStorage` |
| `src/graph/graphHost.js` | Audio sources (demo, microphone, file), analysis, drawing, mounting into slots |
| `src/graph/graphExport.js` | Video recording of a canvas (with optional sound) and the `SoundFeatures` timeline export |
| `src/graph/overlayRecorder.js` | Record the graph: camera picture and graph drawn together, plus the microphone |
| `src/speech/subtitles.js`, `src/speech/nativeSubtitles.js` | Live subtitles: picking the recogniser, following the sound source, and the Android recogniser loop |
| `src/platform/saveFile.js` | Saves exports: download in a browser, Downloads folder in the Mac app, share sheet on Android |
| `src/platform/camera.js` | Camera stream, flip, full screen and landscape lock |
| `src/platform/holdGesture.js` | Press and hold to open settings |
| `src/screens/` | One module per screen with logic |
| `src/styles.css` | Brand style (adris.dev language with `#FF6200`, `#F7F7F7`, `#1D1D11`) and the phone layout |
| `public/` | Web app manifest and icon |
| `android-overrides/`, `scripts/buildAndroid.js`, `capacitor.config.json` | Android build |
| `src-tauri/` | Mac build |

### Limits

- Every screen and switch was tested in a desktop browser and at an 800 × 380 phone-landscape size. The browser used for testing blocks the camera and microphone, so those were not tested on a real Android phone or in the Mac app yet.
- The video export from **sound to graph** has the graph only, no sound. **Record the graph** includes the microphone.
- The JSON from **export data** cannot be opened again; use `.detrio` for that. A `.detrio` recorded on Android (Opus) may not open in the Mac app, because Safari's engine can't decode Opus in WebM everywhere.
- The lessons use synthesized voices so far. Real recordings (team, CREMA-D, Freesound) are planned in **Learning**. The real-world step was tested only with a blocked microphone.
- No offline support in the browser version (no service worker). The Android and Mac apps work offline.
- The Android APK is a debug build, signed with the debug key, and the Mac app is unsigned. Store releases need signing keys.
- The built-in model was tested in Chrome on a MacBook with English and Czech test sentences. It was not tested on an Android phone or in the Mac app yet; a phone is slower and runs it on one CPU thread, so subtitles may lag by a few seconds. System speech was tested in a browser without access to a speech service, which shows the prototype's fallback note. They were not tested on a real Android phone or in the Mac app. On Android the phone's recogniser and the graph both use the microphone at the same time; most phones allow that, but some may give one of them silence. In the Mac app WebKit's speech recognition may not be available; then the subtitles show a note.
- Direction (the `spatial` block) is not shown in the app: the Voice Line has no direction channel, and a phone has one microphone.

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
- Test the Android APK and the Mac app on real devices, then smart-glasses targets
- Record the lesson sentences with real voices and swap them into `src/learn/lessons.js`
- Open `.detrio` files directly from Android's file manager and the Finder (file associations)

## README history

| Rev | Date | Human | Agent | Summary | File |
|---|---|---|---|---|---|
| 0040 | 2026-11-14 | 0skrrr | Claude Code (Claude Opus 5.5) | Root `.gitignore`, generated files untracked, repo pushed to GitHub | `README.md` (current) |
| 0039 | 2026-11-13 | 0skrrr | Claude Code (Claude Opus 5.5) | App renamed to HearBy, logo on the welcome screen and Android icon, Windows build notes | [0039](docs/readme-archive/0039_2026-11-13_claude-code-opus-5-5.md) |
| 0038 | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | Tone tag without background, showcase in settings, sarcasm demo | [0038](docs/readme-archive/0038_2026-11-13_claude-code-opus-5-5.md) |
| 0037 | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | Smaller subtitles, level with the tone tag | [0037](docs/readme-archive/0037_2026-11-13_claude-code-opus-5-5.md) |
| 0036 | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | Subtitle language menu next to the CC button | [0036](docs/readme-archive/0036_2026-11-13_claude-code-opus-5-5.md) |
| 0035 | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | Camera switch and subtitles as icon buttons next to settings | [0035](docs/readme-archive/0035_2026-11-13_claude-code-opus-5-5.md) |
| 0034 | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | Music guess: mood, tempo and key | [0034](docs/readme-archive/0034_2026-11-13_claude-code-opus-5-5.md) |
| 0033 | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | Czech: graf instead of čára where it means the whole picture | [0033](docs/readme-archive/0033_2026-11-13_claude-code-opus-5-5.md) |
| 0032 | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | Bottom-right background curve removed | [0032](docs/readme-archive/0032_2026-11-13_claude-code-opus-5-5.md) |
| 0031 | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | Darker graph over the camera, almost transparent in sound to graph | [0031](docs/readme-archive/0031_2026-11-13_claude-code-opus-5-5.md) |
| 0030 | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | Darker graph background | [0030](docs/readme-archive/0030_2026-11-13_claude-code-opus-5-5.md) |
| 0029 | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | Shorter tone tag text, tag held for 4 s | [0029](docs/readme-archive/0029_2026-11-13_claude-code-opus-5-5.md) |
| 0028 | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | Tone guess combined with Groq AI, shown as a tag | [0028](docs/readme-archive/0028_2026-11-13_claude-code-opus-5-5.md) |
| 0027 | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | Subtitle language follows the app language, play button in sound to graph | [0027](docs/readme-archive/0027_2026-11-13_claude-code-opus-5-5.md) |
| 0026 | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | White Hz and HIGH / LOW labels | [0026](docs/readme-archive/0026_2026-11-13_claude-code-opus-5-5.md) |
| 0025 | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | Darker graph background | [0025](docs/readme-archive/0025_2026-11-13_claude-code-opus-5-5.md) |
| 0024 | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | Graph labels as plain orange text | [0024](docs/readme-archive/0024_2026-11-13_claude-code-opus-5-5.md) |
| 0023 | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | Whisper small on WebGPU, adaptive subtitle timing, rewritten Czech | [0023](docs/readme-archive/0023_2026-11-13_claude-code-opus-5-5.md) |
| 0022 | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | Subtitle repeat guard, label chips, neutral greys, readable light theme | [0022](docs/readme-archive/0022_2026-11-13_claude-code-opus-5-5.md) |
| 0021 | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | Sharp starts in orange | [0021](docs/readme-archive/0021_2026-11-13_claude-code-opus-5-5.md) |
| 0020 | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | Detrio tension scale as default, brand colours for beats and pauses | [0020](docs/readme-archive/0020_2026-11-13_claude-code-opus-5-5.md) |
| 0019 | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | Graph colours, font and camera frame follow the app's look | [0019](docs/readme-archive/0019_2026-11-13_claude-code-opus-5-5.md) |
| 0018 | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | 90% transparent black background behind the camera graph | [0018](docs/readme-archive/0018_2026-11-13_claude-code-opus-5-5.md) |
| 0017 | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | Merge of the two revisions 0016 (languages and picture-in-picture) | [0017](docs/readme-archive/0017_2026-11-13_claude-code-opus-5-5.md) |
| 0016-languages | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | English and Czech for the whole app, default from the location, switcher on the welcome screen and in settings | [0016-languages](docs/readme-archive/0016-languages_2026-11-13_claude-code-opus-5-5.md) |
| 0016 | 2026-11-13 | 0skrrr | Claude Code (Claude Opus 5.5) | Camera video blocked from picture-in-picture | [0016](docs/readme-archive/0016_2026-11-13_claude-code-opus-5-5.md) |
| 0015 | 2026-11-13 | adris | Claude Code (Claude Opus 5.5) | Camera view with only a settings icon (options moved to settings), visual collapsible customization with back button, stronger high contrast, fixes for lesson 0, graph wiping and sharp-start marks | [0015](docs/readme-archive/0015_2026-11-13_claude-code-opus-5-5.md) |
| 0014 | 2026-11-12 | 0skrrr | Claude Code (Claude Opus 5.5) | App shows only the Voice Line; 11 lessons in the camera overlay; `.detrio` graph files to save and open | [0014](docs/readme-archive/0014_2026-11-12_claude-code-opus-5-5.md) |
| 0013 | 2026-11-12 | adris | Claude Code (Claude Opus 5.5) | Both 0012s merged: sarcasm check in the prototype and live subtitles in the app | [0013](docs/readme-archive/0013_2026-11-12_claude-code-opus-5-5.md) |
| 0012-sarcasm | 2026-11-12 | adris | Claude Code (Claude Opus 5.5) | Sarcasm check from words + voice: voice summary per subtitle line, text models or word list, mismatch rules, optional AI check via Groq | [0012-sarcasm](docs/readme-archive/0012-sarcasm_2026-11-12_claude-code-opus-5-5.md) |
| 0012 | 2026-11-12 | 0skrrr | Claude Code (Claude Opus 5.5) | Live subtitles in the app: Web Speech in the browser and Mac app, the phone's recogniser on Android | [0012](docs/readme-archive/0012_2026-11-12_claude-code-opus-5-5.md) |
| 0011 | 2026-11-12 | adris | Claude Code (Claude Opus 5.5) | Live subtitles in the Voice Line prototype with the Web Speech API, on the stage and in the camera overlay | [0011](docs/readme-archive/0011_2026-11-12_claude-code-opus-5-5.md) |
| 0010 | 2026-11-12 | 0skrrr | Claude Code (Claude Opus 5.5) | Both 0009s merged; every prototype feature connected in the app, Record the graph, Android exports, Tauri Mac build | [0010](docs/readme-archive/0010_2026-11-12_claude-code-opus-5-5.md) |
| 0009-tension | 2026-11-12 | adris | Claude Code (Claude Opus 5.5) | Line colour shows voice tension (relaxed → tense) with three colour-blind-safe scales and a legend | [0009-tension](docs/readme-archive/0009-tension_2026-11-12_claude-code-opus-5-5.md) |
| 0009 | 2026-11-12 | 0skrrr | Claude Code (Claude Opus 5.5) | First version of the whole app in `apps/app` for MacBook and Android, following the app flow, plus a Capacitor Android build | [0009](docs/readme-archive/0009_2026-11-12_claude-code-opus-5-5.md) |
| 0008 | 2026-11-12 | adris | Claude Code (Claude Opus 5.5) | Emotion shown only as a subtle tone guess; neutral line colour, optional guess tint | [0008](docs/readme-archive/0008_2026-11-12_claude-code-opus-5-5.md) |
| 0007 | 2026-11-12 | adris | Claude Code (Claude Opus 5.5) | Merge of `main` (0003-main, core elements) into the Voice Line branch | [0007](docs/readme-archive/0007_2026-11-12_claude-code-opus-5-5.md) |
| 0006 | 2026-11-12 | adris | Claude Code (Claude Opus 5.5) | Emotion estimate retuned on a real angry recording: vocal effort, roughness vs breathiness, file pitch baseline, Unsure, music check | [0006](docs/readme-archive/0006_2026-11-12_claude-code-opus-5-5.md) |
| 0005 | 2026-11-12 | 0skrrr | Claude Code (Claude Opus 5.5) | Voice Line UI restyled after adris.dev with the brand colours, visual style documented | [0005](docs/readme-archive/0005_2026-11-12_claude-code-opus-5-5.md) |
| 0004 | 2026-11-12 | adris | Claude Code (Claude Opus 5.5) | Voice Line prototype split into modules with readable names, code layout documented | [0004](docs/readme-archive/0004_2026-11-12_claude-code-opus-5-5.md) |
| 0003 | 2026-11-12 | adris | Claude Code (Claude Opus 5.5) | Voice Line prototype: full SoundFeatures in the page, 9 emotions, 4 views, look customization | [0003](docs/readme-archive/0003_2026-11-12_claude-code-opus-5-5.md) |
| 0003-main | 2026-11-12 | 0skrrr | Claude Code (Claude Opus 5.5) | All 8 elements, classifier, dsp and smoothing implemented and tested; new team split | [0003-main](docs/readme-archive/0003-main_2026-11-12_claude-code-opus-5-5.md) |
| 0002 | 2026-11-12 | 0skrrr | Claude Code (Claude Opus 5.5) | Project overview, setup, structure, contract, team split, rules, multi-mic and spatial | [0002](docs/readme-archive/0002_2026-11-12_claude-code-opus-5-5.md) |
| 0001 | 2026-11-09 | Jan Michalčák | none | Starter README for team Detrio | [0001](docs/readme-archive/0001_2026-11-09_human-jan-michalcak.md) |
