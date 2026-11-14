const VOICE_DEFAULTS = {
  harshness: 0,
  breathiness: 0.1,
  toneCutoffHz: 2800,
  attackSeconds: 0.03,
  pauseAfterPhraseSeconds: 1,
  vibratoRateHz: 5.2,
  vibratoDepth: 0.006,
  loudnessVariation: 0.15,
  pitchVariationSemitones: 1,
  firstSyllableGlideSemitones: 0,
  lastSyllableGlideSemitones: 0,
};

const voice = (settings) => ({ ...VOICE_DEFAULTS, ...settings });

export const VOICE_SCENARIOS = {
  calm: voice({
    name: "Calm", emotion: "calm", baseHz: 130, syllablesPerWord: [1, 2, 1, 3, 2, 1],
    syllableSeconds: 0.2, wordGapSeconds: 0.13, loudness: 0.42, pitchVariationSemitones: 1.0,
    pitchContour: (progress) => 1.5 - 3 * progress,
  }),
  happy: voice({
    name: "Happy", emotion: "happy", baseHz: 195, syllablesPerWord: [2, 1, 2, 3, 1, 2],
    syllableSeconds: 0.14, wordGapSeconds: 0.07, loudness: 0.62, pitchVariationSemitones: 2.2,
    pitchContour: (progress) => 2 + 3 * Math.sin(progress * Math.PI * 1.6),
    harshness: 0.08, toneCutoffHz: 4200, attackSeconds: 0.02, pauseAfterPhraseSeconds: 0.8,
  }),
  excited: voice({
    name: "Excited", emotion: "excited", baseHz: 225, syllablesPerWord: [2, 1, 3, 1, 2, 2],
    syllableSeconds: 0.12, wordGapSeconds: 0.05, loudness: 0.9, pitchVariationSemitones: 4.0,
    pitchContour: (progress) => 3 + 4 * Math.sin(progress * Math.PI * 2.5),
    harshness: 0.22, toneCutoffHz: 5200, attackSeconds: 0.012, pauseAfterPhraseSeconds: 0.55,
  }),
  angry: voice({
    name: "Angry", emotion: "angry", baseHz: 175, syllablesPerWord: [1, 1, 2, 1, 1, 2],
    syllableSeconds: 0.16, wordGapSeconds: 0.07, loudness: 1, pitchVariationSemitones: 1.3,
    pitchContour: (progress) => 2 - 2 * progress,
    harshness: 1, breathiness: 0, toneCutoffHz: 7500, attackSeconds: 0.005,
    pauseAfterPhraseSeconds: 0.6, loudnessVariation: 0.08,
  }),
  fear: voice({
    name: "Afraid", emotion: "fear", baseHz: 245, syllablesPerWord: [1, 2, 1, 1, 2, 1],
    syllableSeconds: 0.13, wordGapSeconds: 0.07, loudness: 0.38, pitchVariationSemitones: 1.2,
    pitchContour: (progress) => 1 + 1.2 * Math.sin(progress * 9),
    breathiness: 0.35, toneCutoffHz: 3000, attackSeconds: 0.03,
    vibratoRateHz: 7.5, vibratoDepth: 0.045, pauseAfterPhraseSeconds: 0.7,
  }),
  surprise: voice({
    name: "Surprised", emotion: "surprise", baseHz: 170, syllablesPerWord: [1, 1, 2],
    syllableSeconds: 0.22, wordGapSeconds: 0.12, loudness: 0.75, pitchVariationSemitones: 1.5,
    pitchContour: (progress) => (progress < 0.2 ? 0 : 8 + 2 * progress),
    firstSyllableGlideSemitones: 11, harshness: 0.1, toneCutoffHz: 4500, attackSeconds: 0.012,
    pauseAfterPhraseSeconds: 1.6,
  }),
  sad: voice({
    name: "Sad", emotion: "sad", baseHz: 104, syllablesPerWord: [1, 2, 1, 2],
    syllableSeconds: 0.32, wordGapSeconds: 0.28, loudness: 0.13, pitchVariationSemitones: 0.4,
    pitchContour: (progress) => -4.5 * progress,
    breathiness: 0.65, toneCutoffHz: 1100, attackSeconds: 0.08, pauseAfterPhraseSeconds: 1.4,
    loudnessVariation: 0.08,
  }),
  bored: voice({
    name: "Bored", emotion: "bored", baseHz: 118, syllablesPerWord: [1, 2, 1, 2, 1, 1],
    syllableSeconds: 0.24, wordGapSeconds: 0.18, loudness: 0.3, pitchVariationSemitones: 0.15,
    pitchContour: (progress) => -0.5 * progress,
    breathiness: 0.12, toneCutoffHz: 2000, attackSeconds: 0.05, pauseAfterPhraseSeconds: 1.1,
    loudnessVariation: 0.05,
  }),
  tender: voice({
    name: "Tender", emotion: "tender", baseHz: 150, syllablesPerWord: [1, 2, 2, 1],
    syllableSeconds: 0.27, wordGapSeconds: 0.22, loudness: 0.17, pitchVariationSemitones: 1.4,
    pitchContour: (progress) => 2 * Math.sin(Math.PI * progress),
    breathiness: 0.5, toneCutoffHz: 1500, attackSeconds: 0.07, pauseAfterPhraseSeconds: 1.2,
  }),
  question: voice({
    name: "Question", emotion: null, baseHz: 135, syllablesPerWord: [1, 1, 2, 1, 2],
    syllableSeconds: 0.2, wordGapSeconds: 0.1, loudness: 0.48, pitchVariationSemitones: 1.0,
    pitchContour: (progress) => 1 - progress,
    lastSyllableGlideSemitones: 8, pauseAfterPhraseSeconds: 1.0,
  }),
};

export const VOWEL_FORMANTS_HZ = {
  a: [800, 1200, 2600],
  e: [450, 1900, 2600],
  i: [300, 2300, 3000],
  o: [480, 850, 2500],
  u: [330, 900, 2400],
};

export const MUSIC_CLIP = {
  name: "Music",
  beatsPerMinute: 100,
  chordMidiNotes: [
    [57, 60, 64],
    [53, 57, 60],
    [55, 59, 62],
    [52, 55, 59],
  ],
  melodyMidiNotes: [
    69, 72, 76, 74, 72, 69, 67, 69,
    65, 69, 72, 71, 69, 65, 64, 65,
    67, 71, 74, 72, 71, 67, 66, 67,
    64, 67, 71, 69, 67, 64, 62, 64,
  ],
};
