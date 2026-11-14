import { describe, expect, it } from "vitest";
import { createEma } from "../src/smoothing/ema";
import { createHysteresis } from "../src/smoothing/hysteresis";
import { createMedianFilter } from "../src/smoothing/median";

describe("smoothing", () => {
  it("median filter removes a single-frame spike", () => {
    const filter = createMedianFilter(3);
    const output = [1, 1, 50, 1, 1].map((value) => filter.push(value));
    expect(output.slice(2)).toEqual([1, 1, 1]);
  });

  it("ema converges to a constant input", () => {
    const ema = createEma(0.3);
    ema.push(0);
    let value = 0;
    for (let i = 0; i < 40; i += 1) {
      value = ema.push(10);
    }
    expect(value).toBeCloseTo(10, 3);
  });

  it("hysteresis does not flicker for values between the off and on thresholds", () => {
    const gate = createHysteresis(10, 5);
    expect([0, 11, 7, 6, 8, 4, 7, 9].map((value) => gate.update(value))).toEqual([
      false,
      true,
      true,
      true,
      true,
      false,
      false,
      false,
    ]);
  });
});
