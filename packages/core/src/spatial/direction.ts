import type { MicPosition } from "../config";

export interface Direction {
  azimuthDeg: number;
  elevationDeg: number | null;
}

export function directionFromDelays(
  _delaysSeconds: readonly number[],
  _layout: readonly MicPosition[],
  _speedOfSound: number,
): Direction | null {
  return null;
}
