import { byId, all, setPressed } from "./ui/dom.js";
import { loadLook } from "./config/look.js";
import { VOICE_SCENARIOS } from "./config/demoVoices.js";
import { createAudioEngine } from "./audio/audioEngine.js";
import { playVoiceScenario } from "./audio/voiceSynth.js";
import { playMusicClip } from "./audio/musicSynth.js";
import { playAudioFile, startMicrophone } from "./audio/liveInputs.js";
import { createFeatureExtractor } from "./analysis/featureExtractor.js";
import { createEmotionEstimator } from "./analysis/emotionEstimator.js";
import { measureSpeakerPitchSemitones } from "./analysis/speakerBaseline.js";
import { createVisualState, updateVisualState } from "./render/visualState.js";
import { createPhraseEndingDetector } from "./render/phraseEnding.js";
import { createVoiceLineRenderer } from "./render/voiceLineRenderer.js";
import { createSceneAdapter, findSceneView, drawPersonSilhouette } from "./render/sceneViews.js";
import { createDirectionDial } from "./render/directionDial.js";
import { buildDemoButtons, buildElementCards, buildEmotionBars, buildViewButtons, showPhraseBanner } from "./ui/panels.js";
import { createReadouts } from "./ui/readouts.js";
import { applyLook, connectCustomizePanel } from "./ui/customizePanel.js";
import { createCameraOverlay } from "./ui/cameraOverlay.js";
import { createSubtitlesView } from "./ui/subtitlesView.js";
import { SUBTITLE_LANGUAGES, createLiveSubtitles, loadSubtitleSettings, saveSubtitleSettings } from "./speech/liveSubtitles.js";
import { createProsodyLog } from "./tone/prosodyLog.js";
import { createToneCheck } from "./tone/toneCheck.js";
import { createToneView, showToneHint } from "./ui/toneView.js";

const MAX_FRAME_SECONDS = 0.05;
const SPEAKER_SWEEP_SPEED = 0.6;
const SPEAKER_SWEEP_WIDTH = 0.9;
const DEMO_SUBTITLE_NOTE = "Demo voices have no words, so there is nothing to subtitle. Try the microphone or a recording with speech.";
const IDLE_SUBTITLE_NOTE = "Subtitles start when the microphone or a recording plays.";

const app = {
  look: loadLook(),
  isRunning: false,
  sourceMode: null,
  startTime: 0,
  isStereoFile: false,
  playsThroughSpeakers: true,
  reduceMotion: false,
  roomNoiseOn: false,
  moveSpeakerOn: false,
  speakerSweepSeconds: 0,
  mappings: {
    pitch: true, rhythm: true, dynamics: true, timbre: true, harmony: true,
    articulation: true, texture: true, form: true, emotion: true, tension: true,
  },
};

const engine = createAudioEngine();
const extractor = createFeatureExtractor(engine);
const emotion = createEmotionEstimator();
const visual = createVisualState();
const phraseEnding = createPhraseEndingDetector(showPhraseBanner);
const stageCanvas = byId("stage-canvas");
const voiceLine = createVoiceLineRenderer(stageCanvas);
const sceneAdapter = createSceneAdapter();
const sceneStates = {};
const directionDial = createDirectionDial(byId("direction-dial"));
const updateReadouts = createReadouts();
const stageSize = { width: 0, height: 0, pixelRatio: 1 };
const subtitleSettings = loadSubtitleSettings();
const prosodyLog = createProsodyLog();
const renderToneCheck = createToneView();
const toneCheck = createToneCheck({
  prosodyLog,
  getLanguage: () => subtitleSettings.language,
  onChange: (check) => renderToneCheck(check, { subtitlesOn: subtitleSettings.enabled }),
});
const subtitles = createLiveSubtitles({
  onChange: createSubtitlesView(() => subtitleSettings.enabled),
  onUtterance: (utterance) => toneCheck.handleUtterance(utterance),
});

function resizeStage() {
  stageSize.pixelRatio = Math.min(2, window.devicePixelRatio || 1);
  const bounds = stageCanvas.getBoundingClientRect();
  stageSize.width = bounds.width;
  stageSize.height = bounds.height;
  stageCanvas.width = bounds.width * stageSize.pixelRatio;
  stageCanvas.height = bounds.height * stageSize.pixelRatio;
  voiceLine.context.setTransform(stageSize.pixelRatio, 0, 0, stageSize.pixelRatio, 0, 0);
}

function stopEverything() {
  engine.stopSources();
  app.isRunning = false;
  app.sourceMode = null;
  app.isStereoFile = false;
  for (const button of all("[data-demo]")) setPressed(button, false);
  setPressed(byId("microphone-button"), false);
  cameraOverlay.setMicrophonePressed(false);
  engine.setSpeakerOutput(app.playsThroughSpeakers);
  extractor.reset();
  phraseEnding.reset();
  visual.tension = 0;
  syncSubtitles();
}

function subtitleAudioTrack() {
  if (app.sourceMode === "microphone" && engine.microphoneStream) return engine.microphoneStream.getAudioTracks()[0];
  return engine.subtitleTrack();
}

function syncSubtitles() {
  for (const button of [byId("subtitles-button"), byId("camera-subtitles-button")]) setPressed(button, subtitleSettings.enabled);
  if (!subtitleSettings.enabled) {
    subtitles.stop();
    return;
  }
  if (!app.isRunning) {
    subtitles.stop();
    subtitles.showNote(IDLE_SUBTITLE_NOTE);
    return;
  }
  subtitles.start({
    language: subtitleSettings.language,
    audioTrack: subtitleAudioTrack(),
    note: app.sourceMode === "demo" ? DEMO_SUBTITLE_NOTE : undefined,
  });
}

function toggleSubtitles() {
  subtitleSettings.enabled = !subtitleSettings.enabled;
  saveSubtitleSettings(subtitleSettings);
  syncSubtitles();
  renderToneCheck(toneCheck, { subtitlesOn: subtitleSettings.enabled });
}

function connectSubtitleControls() {
  const languagePicker = byId("subtitle-language");
  for (const option of SUBTITLE_LANGUAGES) languagePicker.append(new Option(option.name, option.code));
  languagePicker.value = subtitleSettings.language;
  languagePicker.addEventListener("change", () => {
    subtitleSettings.language = languagePicker.value;
    saveSubtitleSettings(subtitleSettings);
    syncSubtitles();
  });
  byId("subtitles-button").addEventListener("click", toggleSubtitles);
  for (const button of all("[data-tone-mode]")) button.addEventListener("click", () => toneCheck.setMode(button.dataset.toneMode));
  byId("tone-test-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = byId("tone-test-input");
    toneCheck.checkTypedLine(input.value);
    input.value = "";
  });
  byId("camera-subtitles-button").addEventListener("click", toggleSubtitles);
}

function beginSource(name, mode) {
  app.isRunning = true;
  app.sourceMode = mode;
  app.startTime = performance.now();
  byId("source-name").textContent = name;
  byId("stage-hint").style.display = "none";
  byId("input-note").textContent = "";
  prosodyLog.reset();
  syncSubtitles();
}

function playDemo(key) {
  stopEverything();
  engine.ensureStarted().resume();
  setPressed(document.querySelector(`[data-demo="${key}"]`), true);
  const isStillPlaying = () => app.sourceMode === "demo";
  if (key === "music") {
    beginSource("Demo — Music", "demo");
    playMusicClip(engine, isStillPlaying);
    return;
  }
  const voice = VOICE_SCENARIOS[key];
  beginSource(`Demo — ${voice.name}`, "demo");
  playVoiceScenario(engine, voice, isStillPlaying);
}

async function playUploadedFile(file) {
  stopEverything();
  await engine.ensureStarted().resume();
  try {
    const { isStereo, buffer } = await playAudioFile(engine, file);
    app.isStereoFile = isStereo;
    const speakerPitch = measureSpeakerPitchSemitones(buffer);
    if (speakerPitch != null) extractor.setSpeakerBaseline(speakerPitch);
    beginSource(`File — ${file.name}`, "file");
  } catch (error) {
    byId("input-note").textContent = "Could not read that file. Try a .wav, .mp3 or .m4a recording.";
  }
}

async function useMicrophone() {
  stopEverything();
  await engine.ensureStarted().resume();
  try {
    await startMicrophone(engine);
    setPressed(byId("microphone-button"), true);
    cameraOverlay.setMicrophonePressed(true);
    beginSource("Microphone", "microphone");
  } catch (error) {
    byId("input-note").textContent =
      "The microphone is blocked here. Upload a recording instead, or open this page from localhost or HTTPS to use the mic live.";
  }
}

function connectControls() {
  for (const button of all("[data-demo]")) button.addEventListener("click", () => playDemo(button.dataset.demo));

  byId("file-input").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (file) await playUploadedFile(file);
    event.target.value = "";
  });
  byId("microphone-button").addEventListener("click", useMicrophone);
  byId("stop-button").addEventListener("click", () => {
    stopEverything();
    byId("source-name").textContent = "—";
  });

  byId("speaker-button").addEventListener("click", (event) => {
    app.playsThroughSpeakers = !app.playsThroughSpeakers;
    setPressed(event.currentTarget, app.playsThroughSpeakers);
    event.currentTarget.textContent = app.playsThroughSpeakers ? "Sound on" : "Sound off";
    if (app.sourceMode !== "microphone") engine.setSpeakerOutput(app.playsThroughSpeakers);
  });
  byId("reduce-motion-button").addEventListener("click", (event) => {
    app.reduceMotion = !app.reduceMotion;
    setPressed(event.currentTarget, app.reduceMotion);
  });
  byId("room-noise-button").addEventListener("click", (event) => {
    app.roomNoiseOn = !app.roomNoiseOn;
    setPressed(event.currentTarget, app.roomNoiseOn);
    engine.setRoomNoise(app.roomNoiseOn);
  });
  byId("move-speaker-button").addEventListener("click", (event) => {
    app.moveSpeakerOn = !app.moveSpeakerOn;
    setPressed(event.currentTarget, app.moveSpeakerOn);
    if (!app.moveSpeakerOn) engine.setPan(0, 0.2);
  });

  for (const toggle of all("[data-mapping]")) {
    toggle.addEventListener("click", () => {
      const key = toggle.dataset.mapping;
      app.mappings[key] = !app.mappings[key];
      setPressed(toggle, app.mappings[key]);
      toggle.textContent = app.mappings[key] ? "on" : "off";
      const container = toggle.closest(".card, .panel");
      if (container) container.style.opacity = app.mappings[key] ? 1 : 0.55;
    });
  }
}

function drawSceneView(view, frame) {
  const context = voiceLine.context;
  const { width, height } = stageSize;
  const scene = sceneAdapter.toScene(frame);
  context.save();
  context.globalCompositeOperation = "source-over";
  context.globalAlpha = 1;
  if (cameraOverlay.isOpen) {
    context.clearRect(0, 0, width, height);
  } else {
    context.fillStyle = app.look.theme === "light" ? "#0b0e11" : "#000";
    context.fillRect(0, 0, width, height);
    if (app.look.showPerson) drawPersonSilhouette(context, width, height);
  }
  if (!sceneStates[view.id]) sceneStates[view.id] = view.createState();
  try {
    view.draw(context, width, height, scene, sceneStates[view.id], app.reduceMotion);
  } catch (error) {
    sceneStates[view.id] = view.createState();
  }
  context.restore();
  context.globalCompositeOperation = "source-over";
  context.globalAlpha = 1;
  context.filter = "none";
}

function moveDemoSpeaker(deltaSeconds) {
  if (!app.moveSpeakerOn || app.sourceMode !== "demo") return;
  app.speakerSweepSeconds += deltaSeconds;
  engine.setPan(Math.sin(app.speakerSweepSeconds * SPEAKER_SWEEP_SPEED) * SPEAKER_SWEEP_WIDTH, 0.05);
}

let previousFrameTime = performance.now();

function renderFrame(now) {
  const deltaSeconds = Math.min(MAX_FRAME_SECONDS, (now - previousFrameTime) / 1000);
  previousFrameTime = now;

  if (app.isRunning) {
    moveDemoSpeaker(deltaSeconds);
    extractor.analyse(now, app.startTime, { isStereo: app.isStereoFile || app.moveSpeakerOn });
    prosodyLog.record(now, extractor.features, visual);
  } else {
    extractor.markSilent();
  }

  const nowMs = now - app.startTime;
  const features = extractor.features;
  const memory = extractor.memory;
  const frame = {
    now,
    nowMs,
    deltaSeconds,
    features,
    signal: extractor.signal,
    memory,
    roomNoise: memory.roomNoise,
    visual,
    emotion,
    look: app.look,
    mappings: app.mappings,
    isRunning: app.isRunning,
    reduceMotion: app.reduceMotion,
    size: stageSize,
    pixelRatio: stageSize.pixelRatio,
  };

  updateVisualState(visual, frame);
  phraseEnding.update({ features, memory, nowMs, enabled: app.mappings.pitch });
  emotion.update({ memory, features, isRunning: app.isRunning, isEnabled: app.mappings.emotion, nowMs, now, deltaSeconds });
  voiceLine.addPoint(frame);

  const sceneView = app.look.view === "line" ? null : findSceneView(app.look.view);
  if (sceneView) drawSceneView(sceneView, frame);
  else voiceLine.draw(frame);

  directionDial.draw(features.spatial, visual.color, stageSize.pixelRatio);
  updateReadouts(frame);
  showToneHint(subtitleSettings.enabled ? toneCheck.currentHint(now) : "");
  requestAnimationFrame(renderFrame);
}

const cameraOverlay = createCameraOverlay({
  onLayoutChange: resizeStage,
  startMicrophone: () => (app.sourceMode === "microphone" ? null : useMicrophone()),
  ensureListening: () => (app.isRunning ? null : useMicrophone()),
});

buildDemoButtons();
buildElementCards();
buildEmotionBars();
buildViewButtons();
connectControls();
connectSubtitleControls();
renderToneCheck(toneCheck, { subtitlesOn: subtitleSettings.enabled });
connectCustomizePanel(app);
applyLook(app.look, { save: false });
new ResizeObserver(resizeStage).observe(stageCanvas);
resizeStage();
syncSubtitles();
requestAnimationFrame(renderFrame);

window.voiceLineDebug = { app, extractor, emotion, visual, subtitles, toneCheck, prosodyLog };
