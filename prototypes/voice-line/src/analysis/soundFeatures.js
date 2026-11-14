export function createEmptySoundFeatures() {
  return {
    time: 0,
    source: "silence",
    pitch: { f0: null, confidence: 0, slope: 0, contour: [] },
    rhythm: { onset: false, syllableRate: 0, bpm: null, zcr: 0 },
    dynamics: { rms: 0, db: -100, loudnessTrend: 0 },
    timbre: { centroid: 0, flux: 0, mfcc: new Array(13).fill(0) },
    harmony: { hnr: 0, peakRatio: 0, chroma: new Array(12).fill(0) },
    articulation: { attackTimeMs: null, envelopeSlope: 0 },
    texture: { flatness: 0, peakCount: 0 },
    form: { isActive: false, pauseMs: 0, segmentBoundary: false, novelty: 0 },
    spatial: { channelCount: 1, levels: [0], delaysMs: [0], azimuthDeg: null, elevationDeg: null, confidence: 0 },
  };
}

export function createEmptySignalInfo() {
  return { isVoiced: false, isAboveNoiseFloor: false, highFrequencyShare: 0 };
}
