import { byId } from "./dom.js";
import { clamp, toneDownColor } from "../math.js";
import { EMOTIONS, findEmotion } from "../config/emotions.js";
import { emotionColor } from "../config/look.js";

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const REFRESH_MS = 120;

function setCard(key, label, meterAmount, numbers) {
  byId(`value-${key}`).textContent = label;
  byId(`meter-${key}`).style.width = `${clamp(meterAmount) * 100}%`;
  byId(`numbers-${key}`).textContent = numbers;
}

function drawMiniChart(id, values, colorForIndex, pixelRatio) {
  const canvas = byId(id);
  if (!canvas) return;
  const bounds = canvas.getBoundingClientRect();
  if (canvas.width !== bounds.width * pixelRatio) {
    canvas.width = bounds.width * pixelRatio;
    canvas.height = bounds.height * pixelRatio;
  }
  const context = canvas.getContext("2d");
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.clearRect(0, 0, bounds.width, bounds.height);
  const barWidth = bounds.width / values.length;
  values.forEach((value, index) => {
    const barHeight = Math.max(1, value * bounds.height);
    context.fillStyle = colorForIndex(index);
    context.fillRect(index * barWidth + 1, bounds.height - barHeight, barWidth - 2, barHeight);
  });
}

function pitchLabel(features, visual, isSilent) {
  if (isSilent) return "silence";
  if (!features.pitch.f0) return "unvoiced";
  const level = visual.pitchHeight > 0.62 ? "High" : visual.pitchHeight < 0.32 ? "Low" : "Mid";
  const trend = visual.pitchTrend > 2.5 ? " ↗ rising" : visual.pitchTrend < -2.5 ? " ↘ falling" : " → steady";
  return level + trend;
}

function loudnessLabel(features, visual, isSilent) {
  if (isSilent) return "silence";
  const level = visual.loudness > 0.72 ? "Loud" : visual.loudness > 0.5 ? "Normal" : "Quiet";
  const trend = features.dynamics.loudnessTrend;
  return level + (trend > 15 ? " · louder" : trend < -15 ? " · softer" : "");
}

function harmonyLabel(features, visual, isSilent) {
  if (isSilent) return "—";
  if (features.source === "music") return `Strongest note ${NOTE_NAMES[visual.strongestNote ?? 0]}`;
  if (!features.pitch.f0) return "Noisy";
  const hnr = features.harmony.hnr;
  return hnr > 15 ? "Clear voice" : hnr > 7 ? "Slightly rough" : "Tense / breathy";
}

function articulationLabel(attackMs) {
  if (attackMs == null) return "—";
  return attackMs < 70 ? "Crisp / hard" : attackMs < 130 ? "Normal" : "Soft / gentle";
}

function updateElementCards({ features, signal, visual, memory, isRunning, pixelRatio }) {
  const isSilent = !isRunning || !features.form.isActive;
  const { pitch, rhythm, dynamics, timbre, harmony, articulation, texture, form } = features;

  setCard("pitch", pitchLabel(features, visual, isSilent), isSilent ? 0 : visual.pitchHeight,
    `f0 ${pitch.f0 ? `${pitch.f0.toFixed(0)} Hz` : "null"} · conf ${pitch.confidence.toFixed(2)}\nslope ${pitch.slope} st/s · contour[${pitch.contour.length}]`);

  const rate = rhythm.syllableRate;
  const pace = rate < 1.8 ? "Slow" : rate < 3.2 ? "Steady" : "Fast";
  setCard("rhythm", isRunning ? `${pace} · ${rate.toFixed(1)} syl/s` : "—", rate / 7,
    `bpm ${rhythm.bpm ?? "null"} · zcr ${rhythm.zcr.toFixed(3)}`);

  setCard("dynamics", loudnessLabel(features, visual, isSilent), visual.loudness,
    `${dynamics.db.toFixed(1)} dB · rms ${dynamics.rms.toFixed(3)}\ntrend ${dynamics.loudnessTrend} dB/s`);

  const timbreLabel = isSilent ? "—" : visual.roughness > 0.45 ? "Bright / harsh" : visual.glow > 0.4 ? "Dark / soft" : "Balanced";
  setCard("timbre", timbreLabel, clamp((signal.highFrequencyShare - 0.02) / 0.3),
    `centroid ${timbre.centroid.toFixed(0)} Hz · flux ${timbre.flux.toFixed(2)}`);
  drawMiniChart("mini-mfcc", timbre.mfcc.slice(1).map((value) => clamp((value + 30) / 60)), () => "#ffb36b", pixelRatio);

  setCard("harmony", harmonyLabel(features, visual, isSilent), clamp(harmony.hnr / 30),
    `hnr ${harmony.hnr.toFixed(1)} dB · peakRatio ${harmony.peakRatio.toFixed(2)}`);
  drawMiniChart("mini-chroma", harmony.chroma, (index) => `hsl(${index * 30},75%,60%)`, pixelRatio);

  const attackMs = articulation.attackTimeMs;
  setCard("articulation", articulationLabel(attackMs), attackMs == null ? 0 : clamp(1 - (attackMs - 35) / 130),
    `attack ${attackMs ?? "null"} ms · slope ${articulation.envelopeSlope} dB/s`);

  const roomNoise = memory.roomNoise;
  const roomLabel = roomNoise > 0.55 ? "Noisy room" : roomNoise > 0.25 ? "Some noise" : "Quiet room";
  setCard("texture", isRunning ? roomLabel : "—", roomNoise,
    `floor ${memory.noiseFloorDb.toFixed(0)} dB · flatness ${texture.flatness.toFixed(3)} · peaks ${texture.peakCount}`);

  const formLabel = form.isActive ? "Speaking" : `Pause ${(form.pauseMs / 1000).toFixed(1)} s`;
  setCard("form", isRunning ? formLabel : "—", form.isActive ? 1 : clamp(form.pauseMs / 2000),
    `active ${form.isActive} · pause ${form.pauseMs} ms\nnovelty ${form.novelty.toFixed(2)}`);
}

const CONFIDENT_GUESS = 0.5;
const POSSIBLE_GUESS = 0.35;

export function toneGuessText(emotion, mappings, features, isRunning) {
  if (!isRunning || !mappings.emotion || features.source === "music" || !emotion.current || emotion.isUnsure) return null;
  const probability = emotion.probabilities[emotion.current];
  const name = findEmotion(emotion.current).name.toLowerCase();
  if (probability >= CONFIDENT_GUESS) return `sounds a bit ${name} · guess`;
  if (probability >= POSSIBLE_GUESS) return `maybe ${name}? · guess`;
  return null;
}

function updateEmotionPanel({ features, emotion, look, mappings, isRunning }) {
  for (const entry of EMOTIONS) {
    const bar = byId(`emotion-bar-${entry.key}`);
    const percent = `${(emotion.probabilities[entry.key] * 100).toFixed(0)}%`;
    bar.querySelector("i").style.width = percent;
    bar.querySelector(".emotion-bar-value").textContent = percent;
    bar.classList.toggle("top", entry.key === emotion.current);
  }

  const guess = toneGuessText(emotion, mappings, features, isRunning);
  const hint = byId("tone-hint");
  hint.hidden = !guess || !look.showEmotionLabel;
  if (guess) {
    byId("tone-hint-text").textContent = guess;
    byId("tone-hint-dot").style.background = toneDownColor(emotionColor(look, emotion.current));
    hint.title = findEmotion(emotion.current).sounds;
  }

  let summary = "No guess yet.";
  if (!mappings.emotion) summary = "Tone guess is off.";
  else if (features.source === "music" && isRunning) summary = "Music: no tone guess.";
  else if (guess) {
    const ranked = emotion.ranked().slice(0, 2).map((entry) => entry.name.toLowerCase());
    summary = `Leaning ${ranked[0]}, maybe ${ranked[1]}.`;
  } else if (isRunning && emotion.current) summary = "Not sure: the cues don't clearly point anywhere.";
  byId("tone-summary").textContent = summary;
}

function directionText(spatial) {
  if (spatial.channelCount < 2) return 'One channel: direction unknown. Turn on "Move speaker" or upload a stereo file.';
  if (spatial.azimuthDeg == null) return `${spatial.channelCount} channels · quiet, no direction`;
  const side = Math.abs(spatial.azimuthDeg) < 15 ? "in front" : spatial.azimuthDeg < 0 ? "left" : "right";
  return `${spatial.channelCount} ch · azimuth ${spatial.azimuthDeg}° (${side}) · delay ${spatial.delaysMs[1]} ms`;
}

function formatFeaturesForDisplay(features) {
  const rounded = JSON.parse(JSON.stringify(features, (key, value) => (typeof value === "number" ? Number(value.toFixed(3)) : value)));
  rounded.pitch.contour = `[${rounded.pitch.contour.length} values]`;
  return JSON.stringify(rounded, null, 1).replace(/\n\s+(-?[\d.]+),?(?=\n)/g, (match, number) => ` ${number},`);
}

export function createReadouts() {
  let lastRefresh = 0;
  return (frame) => {
    if (frame.now - lastRefresh < REFRESH_MS) return;
    lastRefresh = frame.now;
    updateElementCards(frame);
    byId("detected-source").textContent = frame.isRunning ? frame.features.source : "—";
    updateEmotionPanel(frame);
    byId("direction-text").textContent = directionText(frame.features.spatial);
    if (byId("raw-features").closest("details").open) byId("raw-features").textContent = formatFeaturesForDisplay(frame.features);
  };
}
