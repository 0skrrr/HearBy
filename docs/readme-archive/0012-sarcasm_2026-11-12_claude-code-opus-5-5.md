> **Archived README · Revision 0012-sarcasm**
> Date: 2026-11-12 · Human: adris · Agent: Claude Code (Claude Opus 5.5) · Replaced by revision 0013

> **README revision 0012** · 2026-11-12
> Human: adris · Agent: Claude Code (Claude Opus 5.5)
> Changes: the Voice Line prototype checks every subtitle line for sarcasm from the words and the voice together: a voice summary against the speaker's usual voice, text models in the browser (or a word list), mismatch rules, and an optional AI check through `serve_https.py`. New section **Words + voice (sarcasm check)**.
> Previous revision: [0011](docs/readme-archive/0011_2026-11-12_claude-code-opus-5-5.md)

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
- **App:** `apps/app` is the whole app for a MacBook and Android. It follows the app flow (intro, showcase, legend, customization, camera overlay, settings, sound to graph, record the graph), has every feature of the prototype except live subtitles and draws with the prototype's graph code. It builds as an Android APK (Capacitor) and a native macOS app (Tauri). See **App** below.
- **Not started:** the visual renderer (`packages/render`).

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
4. builds a debug APK with Gradle and copies it to `apps/app/build-android/detrio-debug.apk`.

`android/` and `build-android/` are not committed: they are generated, and Capacitor's generated files contain comments, which rule 1 forbids. Everything the build changes lives in the script and in `android-overrides/`.

Install the APK by copying it to the phone and opening it (allow installs from unknown sources), or with USB debugging on:

```bash
adb install -r apps/app/build-android/detrio-debug.apk
```

Inside the app the page is served from `https://localhost`, so the camera and microphone work without the certificate warning. Android asks for both permissions the first time the camera overlay opens. A browser download does nothing inside an Android app, so exports and recordings are written with `@capacitor/filesystem` and handed to the Android share sheet (`@capacitor/share`), where you can keep them in Drive or Files.

The build uses Gradle 9.2.0 instead of the 8.14.3 Capacitor asks for, because Android Studio's Java 25 needs Gradle 9.1 or newer.

### Mac build

The Mac app wraps the same web app with Tauri 2. It needs Rust (`rustup`) and Xcode's command-line tools.

```bash
pnpm --filter @detrio/app mac
```

This builds the web app and runs `tauri build`, which compiles `src-tauri/` and writes `Detrio.app` and a `.dmg` to `apps/app/src-tauri/target/release/bundle/`.

| Path | What it does |
|---|---|
| `src-tauri/Cargo.toml`, `build.rs` | The Rust app, depending only on `tauri` |
| `src-tauri/src/main.rs` | Opens the Detrio window (1280 × 800) and saves the app's downloads (exports, recordings) to the Downloads folder |
| `src-tauri/tauri.conf.json` | App name, identifier `app.detrio`, `../dist` as the web content, bundle targets and icons |
| `src-tauri/Info.plist` | The texts macOS shows when Detrio asks for the camera and the microphone |
| `src-tauri/icons/` | App icons, made from `public/icon.svg` with `tauri icon` |

The files are written by hand instead of with `tauri init`, because the generated ones contain comments. `target/`, `gen/` and `Cargo.lock` are not committed (`Cargo.lock` starts with a comment). The app is not signed, so on another Mac the first open needs right-click → **Open**, or `xattr -cr Detrio.app` after downloading.

### App flow

The screens follow the team's flow diagram. Each one is a `<section data-screen>` in `index.html` with a module in `src/screens/`. The address bar shows the screen (`#overlay`, `#settings`…), so the Android back button works.

| Screen | What it does | Next |
|---|---|---|
| Intro (`onboarding`) | What Detrio does, and why it needs the microphone and camera | Showcase |
| Showcase | Demo voices, the microphone, **sound on/off**, **background noise** (changes Texture) and **move speaker** (pans the demo, changes Spatial), with the graph next to them | Legend |
| Legend | The 8 elements and what each changes on the line (from `elementCards.js`), the tension colour scale and the tone guess, each with an on/off switch | Customization |
| Customization | Everything the prototype's **Customize look** has: view (with a description), preset, line style, background, tension colours, tone guess colours, thickness, scroll speed, glow, edge jaggedness, pitch zoom, the grid, beat, pause, ring, arrow, tone guess and silhouette switches, tension colour on/off, reduce motion, and the graph size in camera mode | Camera overlay |
| Camera overlay | Camera full screen, the graph without background in the bottom right, the tone guess hint, live microphone, **record** | Settings |
| Settings | Sound to graph, customization, legend, show the intro again, record the graph | Back to camera |
| Sound to graph (`graph-file`) | Load an audio file and watch its graph. **Export video** saves the graph as WebM or MP4, **export data** saves every frame's `SoundFeatures` as JSON | Back to settings |

- The intro, showcase, legend and customization only appear on the first launch. After that the app opens straight into the camera overlay. **Show the intro again** in settings replays them.
- From settings, legend and customization go back to settings and the camera instead of continuing the intro.
- **Open settings from the camera:** press and hold anywhere for about 0.6 s (touch or mouse), press `S` or Escape, or use the **settings** button in the top left. The button fades after 3 s and comes back on touch. The first time, a hint explains the hold.
- On Android the overlay asks for full screen and a landscape lock, and uses the back camera, with **flip camera** when there are several. On a MacBook it uses the built-in camera, mirrored. A browser only lets a page use sound after a tap. When the app opens straight into the camera, it therefore shows **tap to start listening**.
- **Record the graph** (settings, or **record** in the camera toolbar) records what you see: the camera picture with the graph in its corner, plus the microphone, as WebM (MP4 on Safari). A hidden canvas copies both every frame (`src/graph/overlayRecorder.js`). A ● timer shows while it records. Stopping saves the video like the other exports.
- Graphs show the tension colour key (relaxed ↔ tense) when they are framed, and the small tone guess hint everywhere, including the camera overlay. Both follow the switches in customization and the legend.
- Demo voices stop when you leave the screens that show the graph, and background noise and move speaker switch off when you leave the showcase.
- The look and the app settings are saved in `localStorage` (`detrio-voice-line-look`, `detrio-app-settings`).

### How it uses the prototype

The app does not copy the graph code. `vite.config.js` defines the alias `@voice-line` for `prototypes/voice-line/src`, and the app imports the audio engine, feature extractor, emotion estimate, voice tension, visual state, Voice Line renderer, scene views, demo voices, look presets, tension scales, element cards and the tone guess text (`toneGuessText` in `src/ui/readouts.js`, exported for this) from there. Any change to those files shows up in the app without changes to `apps/app`. When the prototype adds a new mapping or look option, the app needs it in `ALL_MAPPINGS_ON` (`graphHost.js`) or in the customization lists (`screens/customize.js`).

`src/graph/graphHost.js` owns the one canvas and the frame loop. Each screen moves that canvas into its own `data-graph-slot`. In the camera overlay it is mounted as transparent, so the canvas keeps no background and scene views skip their black fill and person silhouette.

| Path | What it does |
|---|---|
| `index.html` | All screens as sections, the shared graph stage |
| `src/main.js` | Loads settings and look, creates the graph host, screens and router, picks the first screen |
| `src/router.js` | Shows one screen at a time, `data-go` links, browser history |
| `src/storage.js` | App settings and look in `localStorage` |
| `src/graph/graphHost.js` | Audio sources (demo, microphone, file), analysis, drawing, mounting into slots |
| `src/graph/graphExport.js` | Video recording of a canvas (with optional sound) and the `SoundFeatures` timeline export |
| `src/graph/overlayRecorder.js` | Record the graph: camera picture and graph drawn together, plus the microphone |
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
- A saved `SoundFeatures` JSON cannot be loaded back to replay its graph yet.
- No offline support in the browser version (no service worker). The Android and Mac apps work offline.
- The Android APK is a debug build, signed with the debug key, and the Mac app is unsigned. Store releases need signing keys.
- The direction dial from the prototype is not in the app: a phone has one microphone, and the Sound Compass view shows direction when there are more.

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
- Load a saved `SoundFeatures` JSON back into **sound to graph**

## README history

| Rev | Date | Human | Agent | Summary | File |
|---|---|---|---|---|---|
| 0012 | 2026-11-12 | adris | Claude Code (Claude Opus 5.5) | Sarcasm check from words + voice: voice summary per subtitle line, text models or word list, mismatch rules, optional AI check via Groq | `README.md` (current) |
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
