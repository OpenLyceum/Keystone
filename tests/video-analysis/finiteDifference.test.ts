/**
 * finiteDifference.test.ts — Non-uniform derivatives and duplicate-time behavior.
 */

import { describe, expect, it } from "vitest";
import { differentiate } from "../../src/video-analysis/model/finiteDifference.js";

describe("differentiate", () => {
  it("differentiates a line at every point, including one-sided endpoints", () => {
    const times = [0, 0.1, 0.7, 1.8, 4];
    const result = differentiate(
      times,
      times.map((t) => 3 * t - 2),
    );
    expect(result.map((sample) => sample.time)).toEqual(times);
    for (const sample of result) {
      expect(sample.value).toBeCloseTo(3, 12);
    }
  });

  it.each([0, 100])("is exact for quadratics at every unevenly spaced time with origin %i", (start) => {
    const times = [0, 0.03, 0.21, 0.7, 1.4, 2].map((t) => start + t);
    const result = differentiate(
      times,
      times.map((t) => 2 * t * t - 3 * t + 4),
    );
    expect(result).toHaveLength(times.length);
    // Interior points use the non-uniform central formula; the ends use the three-point
    // one-sided formula. Both are exact for a quadratic.
    for (let i = 0; i < result.length; i++) {
      expect(result[i]!.value).toBeCloseTo(4 * times[i]! - 3, 6);
    }
  });

  it("uses the same secant at both endpoints of a two-point input", () => {
    expect(differentiate([1, 3], [5, 11])).toEqual([
      { time: 1, value: 3 },
      { time: 3, value: 3 },
    ]);
  });

  it("skips consecutive duplicate times, keeping the first measurement", () => {
    const times = Object.freeze([0, 0, 1, 1, 1, 3, 3]);
    const values = Object.freeze([0, 99, 1, 99, 99, 9, 99]);
    // Kept points (0, 0), (1, 1), (3, 9) lie on x = t², whose derivative is 2t.
    const result = differentiate(times, values);
    expect(result.map((sample) => sample.time)).toEqual([0, 1, 3]);
    for (const sample of result) {
      expect(sample.value).toBeCloseTo(2 * sample.time, 10);
    }
    expect(times).toEqual([0, 0, 1, 1, 1, 3, 3]);
    expect(values).toEqual([0, 99, 1, 99, 99, 9, 99]);
  });

  it("returns zero for constant values", () => {
    expect(differentiate([0, 0.2, 1], [4, 4, 4])).toEqual([
      { time: 0, value: 0 },
      { time: 0.2, value: 0 },
      { time: 1, value: 0 },
    ]);
  });

  it("returns no samples for insufficient distinct times", () => {
    expect(differentiate([], [])).toEqual([]);
    expect(differentiate([2], [3])).toEqual([]);
    expect(differentiate([2, 2, 2], [3, 4, 5])).toEqual([]);
  });

  it("rejects unequal lengths, unsorted times and non-finite data", () => {
    expect(differentiate([0, 1], [2])).toEqual([]);
    expect(differentiate([1, 0], [2, 3])).toEqual([]);
    expect(differentiate([0, NaN], [2, 3])).toEqual([]);
    expect(differentiate([0, 1], [2, Infinity])).toEqual([]);
  });

  it("rejects missing samples in equal-length arrays", () => {
    const sparse = new Array<number>(2);
    sparse[1] = 1;
    expect(differentiate(sparse, [2, 3])).toEqual([]);
    expect(differentiate([0, 1], sparse)).toEqual([]);
  });
});
