import Meyda from "meyda";
import { configureMeyda } from "../engine/spectrum";

export const MFCC_COUNT = 13;

export function extractMfcc(samples: Float32Array, sampleRate: number): number[] {
  configureMeyda(samples.length, sampleRate);
  const result = Meyda.extract(["mfcc"], samples);
  const mfcc = result?.mfcc;
  return Array.isArray(mfcc) && mfcc.length > 0 ? mfcc : new Array<number>(MFCC_COUNT).fill(0);
}
