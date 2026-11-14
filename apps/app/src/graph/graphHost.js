import { VOICE_SCENARIOS } from "@voice-line/config/demoVoices.js";
import { createAudioEngine } from "@voice-line/audio/audioEngine.js";
import { playVoiceScenario } from "@voice-line/audio/voiceSynth.js";
import { playMusicClip } from "@voice-line/audio/musicSynth.js";
import { playAudioFile, startMicrophone } from "@voice-line/audio/liveInputs.js";
import { createFeatureExtractor } from "@voice-line/analysis/featureExtractor.js";
import { createEmotionEstimator } from "@voice-line/analysis/emotionEstimator.js";
import { measureSpeakerPitchSemitones } from "@voice-line/analysis/speakerBaseline.js";
import { createVisualState, updateVisualState } from "@voice-line/render/visualState.js";
import { createPhraseEndingDetector } from "@voice-line/render/phraseEnding.js";
import { createVoiceLineRenderer } from "@voice-line/render/voiceLineRenderer.js";
import { tensionStops, emotionColor } from "@voice-line/config/look.js";
import { scaleGradient, toneDownColor } from "@voice-line/math.js";
import { byId } from "../dom.js";
import { t, currentLanguage, onLanguageChange } from "../i18n/language.js";
import { createGrainLayer } from "./grainLayer.js";
import { createMusicGuess } from "./musicGuess.js";

const CONFIDENT_GUESS = 0.5;
const POSSIBLE_GUESS = 0.35;
const AI_WEIGHT = 0.6;
const SARCASM_SHOWN = 0.55;
const GUESS_HOLD_MS = 4000;
const CZECH_NOTE_NAMES = { B: "H", "B♭": "B" };
const MAX_FRAME_SECONDS = 0.05;
const READOUT_REFRESH_MS = 150;

export const ALL_MAPPINGS_ON = {
  pitch: true, rhythm: true, dynamics: true, timbre: true, harmony: true,
  articulation: true, texture: true, form: true, emotion: true, tension: true,
};

function musicGuessText(music) {
  const parts = [t(`music.${music.mood}`)];
  if (music.bpm) parts.push(t("music.bpm", { bpm: music.bpm }));
  if (music.key) parts.push(t(`music.${music.key.mode}`, { note: currentLanguage() === "cs" ? CZECH_NOTE_NAMES[music.key.note] || music.key.note : music.key.note }));
  return t("music.guess", { details: parts.join(" · ") });
}

function toneGuess(estimate, mappings, features, isRunning, ai, music) {
  if (!isRunning || !mappings.emotion) return null;
  if (features.source === "music") return music ? { key: music.emotion, text: musicGuessText(music) } : null;
  if (ai && ai.sarcasm >= SARCASM_SHOWN) return { key: ai.emotion, text: t("tone.sarcastic"), isSarcasm: true };
  const aiWeight = ai ? AI_WEIGHT * ai.weight : 0;
  const voiceWeight = !estimate.current || estimate.isUnsure ? 0 : 1 - aiWeight;
  if (!aiWeight && !voiceWeight) return null;
  const blended = {};
  for (const [key, probability] of Object.entries(estimate.probabilities || {})) blended[key] = voiceWeight * probability;
  if (ai) blended[ai.emotion] = (blended[ai.emotion] || 0) + aiWeight;
  const scale = voiceWeight + aiWeight;
  const [key, score] = Object.entries(blended).sort((a, b) => b[1] - a[1])[0] || [];
  if (!key) return null;
  const probability = score / scale;
  const name = t(`emotion.${key}`);
  const source = aiWeight ? "Ai" : "";
  if (probability >= CONFIDENT_GUESS) return { key, text: t(`tone.confident${source}`, { name }) };
  if (probability >= POSSIBLE_GUESS) return { key, text: t(`tone.possible${source}`, { name }) };
  return null;
}

export function createGraphHost({ getLook, getSettings }) {
  const stage = byId("graph-stage");
  const canvas = byId("graph-canvas");
  const toneHint = byId("tone-hint");
  const toneHintText = byId("tone-hint-text");
  const toneHintDot = byId("tone-hint-dot");
  const tensionKeyScale = byId("tension-key-scale");
  const tensionKey = byId("tension-key");
  const engine = createAudioEngine();
  const extractor = createFeatureExtractor(engine);
  const emotion = createEmotionEstimator();
  const musicGuess = createMusicGuess();
  const visual = createVisualState();
  const renderer = createVoiceLineRenderer(canvas);
  const translateGraphLabels = () => {
    const decimals = new Intl.NumberFormat(currentLanguage(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    renderer.labels = {
      high: t("graph.high"),
      low: t("graph.low"),
      pause: (seconds) => t("graph.pause", { seconds: decimals.format(seconds) }),
    };
  };
  translateGraphLabels();
  onLanguageChange(translateGraphLabels);
  const drawOverlayGrain = createGrainLayer();
  const size = { width: 0, height: 0, pixelRatio: 1 };
  const frameListeners = new Set();
  const phraseEndListeners = new Set();
  let clipToken = 0;
  let listening = null;
  let lastReadoutMs = 0;

  const host = {
    canvas,
    engine,
    visual,
    emotion,
    extractor,
    sourceMode: null,
    sourceName: "",
    isRunning: false,
    isTransparent: false,
    startTime: 0,
    isStereo: false,
    roomNoiseOn: false,
    mappings: { ...ALL_MAPPINGS_ON },
  };

  const announcePhraseEnd = (text) => {
    for (const listener of phraseEndListeners) listener(text);
  };
  const phraseEnding = createPhraseEndingDetector(announcePhraseEnd);

  const resize = () => {
    size.pixelRatio = Math.min(2, window.devicePixelRatio || 1);
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    size.width = bounds.width;
    size.height = bounds.height;
    canvas.width = Math.round(bounds.width * size.pixelRatio);
    canvas.height = Math.round(bounds.height * size.pixelRatio);
    renderer.context.setTransform(size.pixelRatio, 0, 0, size.pixelRatio, 0, 0);
  };
  new ResizeObserver(resize).observe(canvas);

  host.mount = (slot, { transparent = false } = {}) => {
    if (!slot) return;
    slot.append(stage);
    host.isTransparent = transparent;
    stage.classList.toggle("transparent", transparent);
    resize();
  };

  host.stop = () => {
    clipToken++;
    engine.stopSources();
    host.isRunning = false;
    host.sourceMode = null;
    host.sourceName = "";
    host.isStereo = false;
    extractor.reset();
    phraseEnding.reset();
    visual.tension = 0;
  };

  const begin = (mode, name) => {
    host.isRunning = true;
    host.sourceMode = mode;
    host.sourceName = name;
    host.startTime = performance.now();
    host.applySound();
  };

  host.applySound = () => {
    if (host.sourceMode !== "microphone") engine.setSpeakerOutput(getSettings().playSound);
  };

  host.applyTheme = (theme) => {
    stage.dataset.theme = theme;
  };

  host.setRoomNoise = (enabled) => {
    host.roomNoiseOn = enabled;
    engine.setRoomNoise(enabled);
  };

  host.demoKeys = () => [...Object.keys(VOICE_SCENARIOS), "music"];
  host.demoName = (key) => t(`voice.${key}`);

  host.playDemo = (key) => {
    host.stop();
    engine.ensureStarted().resume();
    const isStillPlaying = () => host.sourceMode === "demo" && host.sourceName === key;
    begin("demo", key);
    if (key === "music") playMusicClip(engine, isStillPlaying);
    else playVoiceScenario(engine, VOICE_SCENARIOS[key], isStillPlaying);
  };

  host.listen = () => {
    if (host.sourceMode === "microphone") return Promise.resolve();
    if (listening) return listening;
    listening = (async () => {
      host.stop();
      await engine.ensureStarted().resume();
      await startMicrophone(engine);
      begin("microphone", "microphone");
    })().finally(() => {
      listening = null;
    });
    return listening;
  };

  host.playFile = async (file) => {
    host.stop();
    host.clearGraph();
    await engine.ensureStarted().resume();
    const { isStereo, buffer } = await playAudioFile(engine, file);
    host.isStereo = isStereo;
    const speakerPitch = measureSpeakerPitchSemitones(buffer);
    if (speakerPitch != null) extractor.setSpeakerBaseline(speakerPitch);
    begin("file", file.name);
    return buffer.duration;
  };

  host.onPhraseEnd = (listener) => {
    phraseEndListeners.add(listener);
    return () => phraseEndListeners.delete(listener);
  };

  const playBufferOnce = async (url, done) => {
    const response = await fetch(url);
    const buffer = await engine.context.decodeAudioData(await response.arrayBuffer());
    const source = engine.context.createBufferSource();
    source.buffer = buffer;
    source.connect(buffer.numberOfChannels >= 2 ? engine.master : engine.sourceBus);
    source.addEventListener("ended", done);
    source.start();
    engine.track(source);
  };

  const playClipPart = (part, isCurrent, done) => {
    const finishOnce = () => {
      if (isCurrent()) done();
      return false;
    };
    if (part.voice) playVoiceScenario(engine, part.voice, finishOnce);
    else if (part.music) playMusicClip(engine, finishOnce);
    else if (part.file) playBufferOnce(part.file, finishOnce).catch(finishOnce);
    else finishOnce();
  };

  host.clearGraph = () => {
    renderer.clear();
    Object.assign(visual, createVisualState());
  };

  host.playClip = async (clip, onEnd = () => {}) => {
    host.stop();
    host.clearGraph();
    await engine.ensureStarted().resume();
    const token = clipToken;
    const isCurrent = () => token === clipToken;
    begin("lesson", clip.id || "clip");
    host.setRoomNoise(Boolean(clip.roomNoise));
    const parts = clip.sequence || [clip];
    const playFrom = (index) => {
      if (!isCurrent()) return;
      if (index >= parts.length) {
        host.setRoomNoise(false);
        host.stop();
        onEnd();
        return;
      }
      playClipPart(parts[index], isCurrent, () => playFrom(index + 1));
    };
    playFrom(0);
  };

  host.onFrame = (listener) => {
    frameListeners.add(listener);
    return () => frameListeners.delete(listener);
  };

  let shownGuess = null;
  let shownGuessAt = 0;

  const updateReadouts = (frame) => {
    if (frame.now - lastReadoutMs < READOUT_REFRESH_MS) return;
    lastReadoutMs = frame.now;
    const { look, emotion: estimate, mappings, features, isRunning } = frame;
    const fresh = look.showEmotionLabel ? toneGuess(estimate, mappings, features, isRunning, host.aiTone?.current(), musicGuess.current(features)) : null;
    if (fresh) {
      shownGuess = fresh;
      shownGuessAt = frame.now;
    }
    const isHeld = shownGuess && isRunning && look.showEmotionLabel && frame.now - shownGuessAt < GUESS_HOLD_MS;
    const guess = fresh || (isHeld ? shownGuess : null);
    if (!guess) shownGuess = null;
    toneHint.hidden = !guess;
    if (guess) {
      toneHintText.textContent = guess.text;
      toneHintDot.style.background = guess.isSarcasm ? "var(--orange)" : toneDownColor(emotionColor(look, guess.key));
    }
    tensionKey.hidden = !mappings.tension;
    tensionKeyScale.style.background = scaleGradient(tensionStops(look));
  };

  let previousFrameTime = performance.now();

  const renderFrame = (now) => {
    const deltaSeconds = Math.min(MAX_FRAME_SECONDS, (now - previousFrameTime) / 1000);
    previousFrameTime = now;
    const look = getLook();
    const settings = getSettings();
    Object.assign(host.mappings, settings.elementsOn, { tension: settings.showTension });
    if (host.isRunning) extractor.analyse(now, host.startTime, { isStereo: host.isStereo });
    else extractor.markSilent();
    const nowMs = now - host.startTime;
    const features = extractor.features;
    const memory = extractor.memory;
    const frame = {
      now, nowMs, deltaSeconds, features, memory, visual, emotion, look,
      signal: extractor.signal,
      roomNoise: memory.roomNoise,
      mappings: host.mappings,
      isRunning: host.isRunning,
      reduceMotion: settings.reduceMotion,
      size,
      pixelRatio: size.pixelRatio,
    };

    updateVisualState(visual, frame);
    phraseEnding.update({ features, memory, nowMs, enabled: host.mappings.pitch });
    emotion.update({ memory, features, isRunning: host.isRunning, isEnabled: host.mappings.emotion, nowMs, now, deltaSeconds });
    if (size.width) {
      renderer.addPoint(frame);
      renderer.draw(frame);
      if (host.isTransparent) drawOverlayGrain(renderer.context, frame, size);
    }
    musicGuess.update(features, deltaSeconds);
    updateReadouts(frame);
    for (const listener of frameListeners) listener(frame);
    requestAnimationFrame(renderFrame);
  };

  requestAnimationFrame(renderFrame);
  return host;
}
