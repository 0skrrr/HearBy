import { createHysteresis, type Hysteresis } from "../smoothing/hysteresis";

export const ACTIVE_ON_DB = -45;
export const ACTIVE_OFF_DB = -52;

export function createActivityDetector(onDb = ACTIVE_ON_DB, offDb = ACTIVE_OFF_DB): Hysteresis {
  return createHysteresis(onDb, offDb);
}
