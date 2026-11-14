export type SourceKind = "speech" | "music" | "noise" | "silence";

export interface PitchFeatures {
  f0: number | null;
  confidence: number;
  slope: number;
  contour: number[];
}

export interface RhythmFeatures {
  onset: boolean;
  syllableRate: number;
  bpm: number | null;
  zcr: number;
}

export interface DynamicsFeatures {
  rms: number;
  db: number;
  loudnessTrend: number;
}

export interface TimbreFeatures {
  centroid: number;
  flux: number;
  mfcc: number[];
}

export interface HarmonyFeatures {
  hnr: number;
  peakRatio: number;
  chroma: number[];
}

export interface ArticulationFeatures {
  attackTimeMs: number | null;
  envelopeSlope: number;
}

export interface TextureFeatures {
  flatness: number;
  peakCount: number;
}

export interface FormFeatures {
  isActive: boolean;
  pauseMs: number;
  segmentBoundary: boolean;
  novelty: number;
}

export interface SpatialFeatures {
  channelCount: number;
  levels: number[];
  delaysMs: number[];
  azimuthDeg: number | null;
  elevationDeg: number | null;
  confidence: number;
}

export interface ElementFeatures {
  time: number;
  pitch: PitchFeatures;
  rhythm: RhythmFeatures;
  dynamics: DynamicsFeatures;
  timbre: TimbreFeatures;
  harmony: HarmonyFeatures;
  articulation: ArticulationFeatures;
  texture: TextureFeatures;
  form: FormFeatures;
  spatial: SpatialFeatures;
}

export interface SoundFeatures extends ElementFeatures {
  source: SourceKind;
}

export interface Frame {
  samples: Float32Array;
  channels: readonly Float32Array[];
  spectrum: Float32Array;
  sampleRate: number;
  time: number;
}

export interface HistoryView {
  recent(seconds: number): readonly SoundFeatures[];
}

export interface FrameContext {
  frame: Frame;
  current: Partial<ElementFeatures>;
  previous: SoundFeatures | null;
  history: HistoryView;
}

export interface Extractor<T> {
  process(context: FrameContext): T;
  reset(): void;
}

export type SoundListener = (features: SoundFeatures) => void;
