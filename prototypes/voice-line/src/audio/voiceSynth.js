import { VOWEL_FORMANTS_HZ } from "../config/demoVoices.js";
import { createWhiteNoiseBuffer } from "./audioEngine.js";

const VOWELS = Object.values(VOWEL_FORMANTS_HZ);
const FORMANT_SHARPNESS = [4, 6, 6];
const SYLLABLE_GAP_SECONDS = 0.035;
const START_DELAY_SECONDS = 0.08;

function softClipCurve(drive) {
  const size = 1024;
  const curve = new Float32Array(size);
  for (let index = 0; index < size; index++) {
    const input = (index / (size - 1)) * 2 - 1;
    curve[index] = drive <= 0 ? input : Math.tanh(drive * input) / Math.tanh(drive);
  }
  return curve;
}

const semitoneRatio = (semitones) => Math.pow(2, semitones / 12);

function buildVoiceChain(context, voice, destination) {
  const source = context.createOscillator();
  source.type = "sawtooth";

  const vibrato = context.createOscillator();
  vibrato.frequency.value = voice.vibratoRateHz;
  const vibratoDepth = context.createGain();
  vibratoDepth.gain.value = voice.baseHz * voice.vibratoDepth;
  vibrato.connect(vibratoDepth);
  vibratoDepth.connect(source.frequency);

  const drive = context.createGain();
  drive.gain.value = 1 + voice.harshness * 3;
  const clipper = context.createWaveShaper();
  clipper.curve = softClipCurve(voice.harshness * 6);
  clipper.oversample = "2x";
  const voiceEnvelope = context.createGain();
  voiceEnvelope.gain.value = 0;
  const toneFilter = context.createBiquadFilter();
  toneFilter.type = "lowpass";
  toneFilter.frequency.value = voice.toneCutoffHz;
  toneFilter.Q.value = 0.5;
  source.connect(drive);
  drive.connect(clipper);
  clipper.connect(voiceEnvelope);
  voiceEnvelope.connect(toneFilter);

  const breath = context.createBufferSource();
  breath.buffer = createWhiteNoiseBuffer(context, 2);
  breath.loop = true;
  const breathEnvelope = context.createGain();
  breathEnvelope.gain.value = 0;
  const breathBand = context.createBiquadFilter();
  breathBand.type = "bandpass";
  breathBand.frequency.value = 2200;
  breathBand.Q.value = 0.6;
  breath.connect(breathBand);
  breathBand.connect(breathEnvelope);

  const formantInput = context.createGain();
  toneFilter.connect(formantInput);
  breathEnvelope.connect(formantInput);
  const output = context.createGain();
  output.gain.value = 0.9;

  const formantGains = [2.0, 1.5 + voice.harshness * 1.5, 0.8 + voice.harshness * 2.5];
  const formants = formantGains.map((gainValue, index) => {
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = FORMANT_SHARPNESS[index];
    const gain = context.createGain();
    gain.gain.value = gainValue;
    formantInput.connect(filter);
    filter.connect(gain);
    gain.connect(output);
    return filter;
  });

  const chest = context.createBiquadFilter();
  chest.type = "lowpass";
  chest.frequency.value = 380;
  const chestGain = context.createGain();
  chestGain.gain.value = 0.45 * (1 - voice.harshness * 0.6);
  toneFilter.connect(chest);
  chest.connect(chestGain);
  chestGain.connect(output);

  const presence = context.createBiquadFilter();
  presence.type = "highpass";
  presence.frequency.value = 1800;
  const presenceGain = context.createGain();
  presenceGain.gain.value = voice.harshness * 0.9;
  toneFilter.connect(presence);
  presence.connect(presenceGain);
  presenceGain.connect(output);

  output.connect(destination);
  return { source, vibrato, breath, voiceEnvelope, breathEnvelope, formants, output };
}

function schedulePhrase(chain, voice, startTime, random) {
  const { source, voiceEnvelope, breathEnvelope, formants } = chain;
  const totalSyllables = voice.syllablesPerWord.reduce((sum, count) => sum + count, 0);
  let time = startTime;
  let syllableIndex = 0;
  source.frequency.setValueAtTime(voice.baseHz, startTime);

  for (const syllableCount of voice.syllablesPerWord) {
    for (let syllableInWord = 0; syllableInWord < syllableCount; syllableInWord++) {
      const progress = totalSyllables > 1 ? syllableIndex / (totalSyllables - 1) : 0;
      const isFirst = syllableIndex === 0;
      const isLast = syllableIndex === totalSyllables - 1;
      const randomSigned = () => random() * 2 - 1;

      const pitchOffset = voice.pitchContour(progress) + randomSigned() * voice.pitchVariationSemitones;
      const duration = voice.syllableSeconds * (0.8 + random() * 0.45) * (isLast ? 1.5 : 1);
      const startHz = voice.baseHz * semitoneRatio(pitchOffset);
      let endHz = startHz * semitoneRatio(randomSigned() * 0.8 - (isLast ? 1.5 : 0));
      if (isLast && voice.lastSyllableGlideSemitones) endHz = startHz * semitoneRatio(voice.lastSyllableGlideSemitones);
      if (isFirst && voice.firstSyllableGlideSemitones) endHz = startHz * semitoneRatio(voice.firstSyllableGlideSemitones);

      const stress = syllableInWord === 0 ? 1 : 0.72;
      const phraseEndDrop = isLast && !voice.lastSyllableGlideSemitones ? 0.8 : 1;
      const level = Math.max(0.05, voice.loudness * stress * (1 + randomSigned() * voice.loudnessVariation) * phraseEndDrop);
      const vowel = VOWELS[Math.floor(random() * VOWELS.length)];

      source.frequency.setValueAtTime(startHz, time);
      source.frequency.linearRampToValueAtTime(endHz, time + duration);
      formants.forEach((filter, index) => filter.frequency.setTargetAtTime(vowel[index], time, 0.02));
      voiceEnvelope.gain.setTargetAtTime(level, time, voice.attackSeconds);
      voiceEnvelope.gain.setTargetAtTime(level * 0.6, time + duration * 0.55, duration * 0.25);
      voiceEnvelope.gain.setTargetAtTime(0, time + duration, 0.012);
      breathEnvelope.gain.setTargetAtTime(level * voice.breathiness * 1.6 + 0.01, time, voice.attackSeconds * 1.5);
      breathEnvelope.gain.setTargetAtTime(0, time + duration, 0.04);

      const isLastInWord = syllableInWord === syllableCount - 1;
      time += duration + (isLastInWord ? voice.wordGapSeconds : SYLLABLE_GAP_SECONDS);
      syllableIndex++;
    }
  }
  return time;
}

export function playVoiceScenario(engine, voice, isStillPlaying) {
  const context = engine.context;
  const random = () => Math.random();

  const playPhrase = () => {
    const startTime = context.currentTime + START_DELAY_SECONDS;
    const chain = buildVoiceChain(context, voice, engine.sourceBus);
    const endTime = schedulePhrase(chain, voice, startTime, random) + 0.2;
    for (const node of [chain.source, chain.vibrato, chain.breath]) {
      node.start(startTime);
      node.stop(endTime + 0.1);
    }
    engine.track(chain.source, chain.vibrato, chain.breath, chain.output);
    const msUntilNextPhrase = (endTime - context.currentTime + voice.pauseAfterPhraseSeconds) * 1000;
    engine.loopTimer = setTimeout(() => {
      if (!isStillPlaying()) return;
      engine.activeNodes = [];
      playPhrase();
    }, msUntilNextPhrase);
  };

  playPhrase();
}
