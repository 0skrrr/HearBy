import { resolveConfig, type EngineConfig } from "../config";
import { createSourceClassifier } from "../context/sourceClassifier";
import { createArticulationExtractor } from "../elements/articulation";
import { createDynamicsExtractor } from "../elements/dynamics";
import { createFormExtractor } from "../elements/form";
import { createHarmonyExtractor } from "../elements/harmony";
import { createPitchExtractor } from "../elements/pitch";
import { createRhythmExtractor } from "../elements/rhythm";
import { createTextureExtractor } from "../elements/texture";
import { createTimbreExtractor } from "../elements/timbre";
import type { ElementFeatures, FrameContext, SoundFeatures, SoundListener } from "../types";
import { createSpatialExtractor } from "../spatial/spatialExtractor";
import { FrameBuffer } from "./FrameBuffer";
import { History } from "./History";
import { mixDown } from "./mix";
import { computeSpectrum } from "./spectrum";

export interface FeatureEngine {
  readonly config: EngineConfig;
  push(chunk: Float32Array | readonly Float32Array[]): void;
  subscribe(listener: SoundListener): () => void;
  reset(): void;
}

export function createEngine(overrides: Partial<EngineConfig> = {}): FeatureEngine {
  const config = resolveConfig(overrides);
  let buffers: FrameBuffer[] = [];
  const history = new History(config.longWindowSeconds);
  const listeners = new Set<SoundListener>();
  const classifier = createSourceClassifier(config);
  const extractors = {
    pitch: createPitchExtractor(config),
    rhythm: createRhythmExtractor(config),
    dynamics: createDynamicsExtractor(config),
    timbre: createTimbreExtractor(config),
    harmony: createHarmonyExtractor(config),
    articulation: createArticulationExtractor(config),
    texture: createTextureExtractor(config),
    form: createFormExtractor(config),
    spatial: createSpatialExtractor(config),
  };
  let previous: SoundFeatures | null = null;
  let frameIndex = 0;

  function processFrame(channels: readonly Float32Array[]): void {
    const samples = mixDown(channels);
    const time = (frameIndex * config.hopSize) / config.sampleRate;
    frameIndex += 1;
    const current: Partial<ElementFeatures> = { time };
    const context: FrameContext = {
      frame: { samples, channels, spectrum: computeSpectrum(samples, config.sampleRate), sampleRate: config.sampleRate, time },
      current,
      previous,
      history,
    };
    current.dynamics = extractors.dynamics.process(context);
    current.pitch = extractors.pitch.process(context);
    current.timbre = extractors.timbre.process(context);
    current.texture = extractors.texture.process(context);
    current.harmony = extractors.harmony.process(context);
    current.rhythm = extractors.rhythm.process(context);
    current.articulation = extractors.articulation.process(context);
    current.form = extractors.form.process(context);
    current.spatial = extractors.spatial.process(context);
    const elements: ElementFeatures = {
      time,
      pitch: current.pitch,
      rhythm: current.rhythm,
      dynamics: current.dynamics,
      timbre: current.timbre,
      harmony: current.harmony,
      articulation: current.articulation,
      texture: current.texture,
      form: current.form,
      spatial: current.spatial,
    };
    const features: SoundFeatures = { ...elements, source: classifier.classify(elements, history) };
    history.add(features);
    previous = features;
    for (const listener of listeners) {
      listener(features);
    }
  }

  return {
    config,
    push(chunk) {
      const channels = chunk instanceof Float32Array ? [chunk] : chunk;
      if (buffers.length !== channels.length) {
        buffers = channels.map(() => new FrameBuffer(config.frameSize, config.hopSize));
      }
      const framed = channels.map((channel, index) => buffers[index]!.push(channel));
      const frameCount = framed[0]?.length ?? 0;
      for (let frame = 0; frame < frameCount; frame += 1) {
        processFrame(framed.map((frames) => frames[frame]!));
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    reset() {
      buffers = [];
      history.clear();
      classifier.reset();
      for (const extractor of Object.values(extractors)) {
        extractor.reset();
      }
      previous = null;
      frameIndex = 0;
    },
  };
}
