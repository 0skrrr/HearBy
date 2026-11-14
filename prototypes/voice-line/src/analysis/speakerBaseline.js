import { FFT_SIZE } from "../audio/audioEngine.js";
import { detectPitchYin } from "./spectralTools.js";
import { median, semitonesFromHz } from "../math.js";

const STEP_SECONDS = 0.04;
const MAX_SCAN_SECONDS = 30;
const MIN_LEVEL_DB = -40;
const MIN_VOICED_FRAMES = 10;

function mixToMono(buffer) {
  const mono = new Float32Array(buffer.length);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const samples = buffer.getChannelData(channel);
    for (let index = 0; index < samples.length; index++) mono[index] += samples[index] / buffer.numberOfChannels;
  }
  return mono;
}

export function measureSpeakerPitchSemitones(buffer) {
  const mono = mixToMono(buffer);
  const step = Math.round(buffer.sampleRate * STEP_SECONDS);
  const end = Math.min(mono.length - FFT_SIZE, buffer.sampleRate * MAX_SCAN_SECONDS);
  const pitches = [];
  for (let start = 0; start < end; start += step) {
    const frame = mono.subarray(start, start + FFT_SIZE);
    let power = 0;
    for (let index = 0; index < frame.length; index++) power += frame[index] * frame[index];
    if (10 * Math.log10(power / frame.length + 1e-18) < MIN_LEVEL_DB) continue;
    const { frequencyHz, clarity } = detectPitchYin(frame);
    if (frequencyHz > 65 && frequencyHz < 700 && clarity > 0.65) pitches.push(semitonesFromHz(frequencyHz));
  }
  return pitches.length >= MIN_VOICED_FRAMES ? median(pitches) : null;
}
