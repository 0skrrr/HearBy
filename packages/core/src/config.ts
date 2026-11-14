export interface MicPosition {
  x: number;
  y: number;
  z: number;
}

export interface EngineConfig {
  sampleRate: number;
  frameSize: number;
  hopSize: number;
  minPitchHz: number;
  maxPitchHz: number;
  shortWindowSeconds: number;
  longWindowSeconds: number;
  micLayout: MicPosition[];
  speedOfSound: number;
}

export const defaultConfig: EngineConfig = {
  sampleRate: 48000,
  frameSize: 2048,
  hopSize: 512,
  minPitchHz: 30,
  maxPitchHz: 4200,
  shortWindowSeconds: 2,
  longWindowSeconds: 30,
  micLayout: [{ x: 0, y: 0, z: 0 }],
  speedOfSound: 343,
};

export function resolveConfig(overrides: Partial<EngineConfig> = {}): EngineConfig {
  return { ...defaultConfig, ...overrides };
}
