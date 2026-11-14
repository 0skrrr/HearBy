const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const NOTE_NAMES = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
const CHROMA_MEMORY_SECONDS = 8;
const LOUDNESS_MEMORY_SECONDS = 4;
const SHORTEST_LISTEN_SECONDS = 3;
const FAST_BPM = 112;
const LOUD_DB = -24;
const SURE_KEY = 0.55;

const MOODS = {
  upbeat: { emotion: "happy" },
  calm: { emotion: "calm" },
  sad: { emotion: "sad" },
  dramatic: { emotion: "angry" },
};

function correlation(a, b) {
  const meanA = a.reduce((sum, value) => sum + value, 0) / a.length;
  const meanB = b.reduce((sum, value) => sum + value, 0) / b.length;
  let top = 0;
  let squaresA = 0;
  let squaresB = 0;
  for (let index = 0; index < a.length; index++) {
    const da = a[index] - meanA;
    const db = b[index] - meanB;
    top += da * db;
    squaresA += da * da;
    squaresB += db * db;
  }
  return top / Math.sqrt(squaresA * squaresB + 1e-12);
}

function findKey(chroma) {
  let best = { score: -Infinity };
  for (let tonic = 0; tonic < 12; tonic++) {
    const rotated = chroma.map((_, index) => chroma[(index + tonic) % 12]);
    for (const [mode, profile] of [["major", MAJOR_PROFILE], ["minor", MINOR_PROFILE]]) {
      const score = correlation(rotated, profile);
      if (score > best.score) best = { score, tonic, mode };
    }
  }
  return best;
}

export function createMusicGuess() {
  const guess = { chroma: new Array(12).fill(0), loudnessDb: -60, listenedSeconds: 0 };

  guess.update = (features, deltaSeconds) => {
    if (features.source !== "music") {
      guess.listenedSeconds = 0;
      guess.chroma.fill(0);
      return;
    }
    guess.listenedSeconds += deltaSeconds;
    const chromaShare = Math.min(1, deltaSeconds / CHROMA_MEMORY_SECONDS);
    const chroma = features.harmony?.chroma || [];
    for (let index = 0; index < 12; index++) guess.chroma[index] += ((chroma[index] || 0) - guess.chroma[index]) * chromaShare;
    const loudnessShare = Math.min(1, deltaSeconds / LOUDNESS_MEMORY_SECONDS);
    guess.loudnessDb += ((features.dynamics?.db ?? -60) - guess.loudnessDb) * loudnessShare;
  };

  guess.current = (features) => {
    if (features.source !== "music" || guess.listenedSeconds < SHORTEST_LISTEN_SECONDS) return null;
    const key = findKey(guess.chroma);
    const isMinor = key.mode === "minor";
    const bpm = features.rhythm?.bpm || 0;
    const isLively = bpm >= FAST_BPM || guess.loudnessDb >= LOUD_DB;
    const mood = isMinor ? (isLively ? "dramatic" : "sad") : isLively ? "upbeat" : "calm";
    return {
      mood,
      emotion: MOODS[mood].emotion,
      bpm: bpm ? Math.round(bpm) : null,
      key: key.score >= SURE_KEY ? { note: NOTE_NAMES[key.tonic], mode: key.mode } : null,
    };
  };

  return guess;
}
