/**
 * fits.test.ts — Exact recovery, covariance, and deterministic noise checks.
 */

import { describe, expect, it } from "vitest";
import {
  type FitKind,
  type FitResult,
  fitData as fitCurve,
  linearFit,
  quadraticFit,
  sinusoidFit,
} from "../../src/video-analysis/model/fits.js";

function grid(count: number, start = 0, span = 10): number[] {
  return Array.from({ length: count }, (_, i) => start + (span * i) / (count - 1));
}

/** LCG plus Box–Muller: independent, repeatable standard normal errors. */
function normalGenerator(seed: number): () => number {
  let state = seed >>> 0;
  const uniform = (): number => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return (state + 0.5) / 4294967296;
  };
  return () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
}

function expectRelative(actual: number, expected: number, tolerance = 1e-9): void {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance * Math.max(1, Math.abs(expected)));
}

function recovered(result: FitResult | null, expected: readonly number[]): FitResult {
  expect(result).not.toBeNull();
  const value = result!;
  expect(value.parameters).toHaveLength(expected.length);
  for (const [i, parameter] of value.parameters.entries()) {
    expectRelative(parameter.value, expected[i]!);
  }
  return value;
}

function expectWithinErrors(result: FitResult | null, expected: readonly number[]): void {
  expect(result).not.toBeNull();
  for (const [i, parameter] of result!.parameters.entries()) {
    expect(parameter.uncertainty).toBeGreaterThan(0);
    expect(Math.abs(parameter.value - expected[i]!)).toBeLessThan(3 * parameter.uncertainty);
  }
}

describe("least-squares fits", () => {
  it.each([0, 100])("recovers a line exactly at time origin %i", (start) => {
    const xs = grid(41, start, 2);
    const ys = xs.map((x) => 2.5 * x - 7);
    const result = recovered(linearFit(xs, ys), [2.5, -7]);
    expect(result.kind).toBe("linear");
    expect(result.count).toBe(xs.length);
    expect(result.rmsResidual).toBeLessThan(1e-11);
    expect(result.rSquared).toBeCloseTo(1, 14);
    expectRelative(result.evaluate(start + 0.357), 2.5 * (start + 0.357) - 7);
  });

  it.each([0, 100])("recovers a quadratic exactly at time origin %i", (start) => {
    const xs = grid(41, start, 2);
    const polynomial = (x: number): number => (0.25 * x - 1.2) * x + 3.4;
    const result = recovered(quadraticFit(xs, xs.map(polynomial)), [0.25, -1.2, 3.4]);
    expect(result.kind).toBe("quadratic");
    expect(result.rmsResidual).toBeLessThan(1e-10);
    expect(result.rSquared).toBeCloseTo(1, 14);
    expectRelative(result.evaluate(start + 0.357), polynomial(start + 0.357));
  });

  it.each([0, 100])("recovers a sinusoid exactly at time origin %i", (start) => {
    const xs = grid(81, start, 2);
    const parameters = [3.2, 7.3, -0.8, 4.5];
    const wave = (x: number): number => 3.2 * Math.sin(7.3 * x - 0.8) + 4.5;
    const result = recovered(sinusoidFit(xs, xs.map(wave)), parameters);
    expect(result.kind).toBe("sinusoid");
    expect(result.count).toBe(81);
    expect(result.rmsResidual).toBeLessThan(1e-10);
    expect(result.rSquared).toBeCloseTo(1, 14);
    expectRelative(result.evaluate(start + 0.357), wave(start + 0.357));
  });

  it("fits a sinusoid on an uneven grid in arbitrary input order", () => {
    const xs = grid(65, 100, 2)
      .map((x, i) => x + (i % 3) * 0.001)
      .reverse();
    recovered(
      sinusoidFit(
        xs,
        xs.map((x) => 2 * Math.sin(11.2 * x + 0.7) - 5),
      ),
      [2, 11.2, 0.7, -5],
    );
  });

  it.each([Math.PI, -Math.PI, 5 * Math.PI, 0.5 + 8 * Math.PI])(
    "normalizes negative amplitude and phase %f",
    (phase) => {
      const xs = grid(65, 0, 4);
      const result = sinusoidFit(
        xs,
        xs.map((x) => -2 * Math.sin(4.1 * x + phase) + 3),
      )!;
      expect(result).not.toBeNull();
      const [amplitude, omega, wrapped] = result.parameters;
      expectRelative(amplitude!.value, 2);
      expectRelative(omega!.value, 4.1);
      expect(wrapped!.value).toBeGreaterThan(-Math.PI);
      expect(wrapped!.value).toBeLessThanOrEqual(Math.PI);
      expectRelative(Math.sin(wrapped!.value), Math.sin(phase + Math.PI));
      expectRelative(Math.cos(wrapped!.value), Math.cos(phase + Math.PI));
    },
  );

  it("wraps the negative-pi endpoint to positive pi", () => {
    const xs = grid(61, 0, 3);
    const result = sinusoidFit(
      xs,
      xs.map((x) => 2 * Math.sin(5 * x - Math.PI)),
    )!;
    expect(result).not.toBeNull();
    expect(Math.abs(result.parameters[2]!.value)).toBeCloseTo(Math.PI, 10);
    expect(result.parameters[2]!.value).toBeGreaterThan(-Math.PI);
  });

  it.each([(2 * Math.PI) / 4, 18.7])("recovers frequencies near search boundaries: %f", (omega) => {
    const xs = grid(25, 0, 4);
    recovered(
      sinusoidFit(
        xs,
        xs.map((x) => 2 * Math.sin(omega * x + 0.4) + 1),
      ),
      [2, omega, 0.4, 1],
    );
  });

  it("allows an identifiable sinusoid with just five samples", () => {
    const xs = [0, 0.23, 0.57, 0.81, 1.1];
    recovered(
      sinusoidFit(
        xs,
        xs.map((x) => 2 * Math.sin(6.8 * x + 0.3) + 1),
      ),
      [2, 6.8, 0.3, 1],
    );
  });

  it("allows a full-rank sinusoid with four distinct times and five observations", () => {
    const xs = [0, 0, 0.4, 0.8, 1.3];
    const result = recovered(
      sinusoidFit(
        xs,
        xs.map((x) => 2 * Math.sin(5.6 * x + 0.3) + 1),
      ),
      [2, 5.6, 0.3, 1],
    );
    expect(result.count).toBe(5);
  });

  it("gives zero uncertainties with no residual degrees of freedom", () => {
    for (const result of [linearFit([0, 1], [2, 5]), quadraticFit([-1, 0, 2], [6, 2, 0])]) {
      expect(result).not.toBeNull();
      expect(result!.parameters.every((p) => p.uncertainty === 0)).toBe(true);
    }
  });

  it("computes line covariance in original units and residual statistics", () => {
    const result = linearFit([99, 100, 101], [202, 201, 206])!;
    recovered(result, [2, 3]);
    expectRelative(result.parameters[0]!.uncertainty, Math.sqrt(3));
    expectRelative(result.parameters[1]!.uncertainty, Math.sqrt(30002));
    expectRelative(result.rmsResidual, Math.sqrt(2));
    expectRelative(result.rSquared, 1 - 6 / 14);
  });

  it.each([0, 100])("propagates all quadratic covariance cross terms at origin %i", (center) => {
    const xs = [-2, -1, 0, 1, 2].map((u) => center + u);
    const errors = [1, -4, 6, -4, 1];
    const ys = xs.map((x, i) => 2 * x * x + 3 * x + 4 + errors[i]!);
    const result = recovered(quadraticFit(xs, ys), [2, 3, 4]);
    const expected = [
      35 / 14,
      35 * ((4 * center ** 2) / 14 + 1 / 10),
      35 * (center ** 4 / 14 + center ** 2 / 10 + 17 / 35 - (2 * center ** 2) / 7),
    ];
    for (const [i, parameter] of result.parameters.entries()) {
      expectRelative(parameter.uncertainty, Math.sqrt(expected[i]!));
    }
    expectRelative(result.rmsResidual, Math.sqrt(14));
  });

  it.each([0, 100])("uses the final sinusoid Jacobian and phase covariance at origin %i", (center) => {
    const xs = grid(51, center - 1, 2);
    const amplitude = 2.3;
    const omega = 8.2;
    const us = xs.map((x) => x - center);
    const sine = us.map((u) => Math.sin(omega * u));
    const cosine = us.map((u) => amplitude * Math.cos(omega * u));
    const frequency = us.map((u, i) => u * cosine[i]!);
    const ss = sine.reduce((sum, s) => sum + s * s, 0);
    const ff = frequency.reduce((sum, f) => sum + f * f, 0);
    const sf = sine.reduce((sum, s, i) => sum + s * frequency[i]!, 0);
    const cc = cosine.reduce((sum, c) => sum + c * c, 0);
    const cd = cosine.reduce((sum, c) => sum + c, 0);
    const oddDeterminant = ss * ff - sf * sf;
    const evenDeterminant = cc * xs.length - cd * cd;

    // An even residual orthogonal to cos(omega u) and 1 is orthogonal to all four
    // Jacobian columns. This preserves the known optimum while giving nonzero SSR.
    const raw = us.map((u) => Math.cos(3.7 * u));
    const rawSum = raw.reduce((sum, value) => sum + value, 0);
    const cross = raw.reduce((sum, value, i) => sum + value * cosine[i]!, 0);
    const projection = (xs.length * cross - cd * rawSum) / evenDeterminant;
    const offset = (rawSum - projection * cd) / xs.length;
    const ys = us.map(
      (u, i) => amplitude * Math.sin(omega * u) + 3 + 0.001 * (raw[i]! - projection * cosine[i]! - offset),
    );
    const result = sinusoidFit(xs, ys)!;
    expect(result).not.toBeNull();
    const variance = (result.rmsResidual ** 2 * xs.length) / (xs.length - 4);
    expect(variance).toBeGreaterThan(0);
    const expected = [
      ff / oddDeterminant,
      ss / oddDeterminant,
      xs.length / evenDeterminant + (center ** 2 * ss) / oddDeterminant,
      cc / evenDeterminant,
    ];
    for (const [i, parameter] of result.parameters.entries()) {
      expectRelative(parameter.uncertainty / Math.sqrt(variance), Math.sqrt(expected[i]!), 1e-8);
    }
  });

  it("recovers noisy linear, quadratic and sinusoid parameters within three standard errors", () => {
    const noise = normalGenerator(123456);
    const xs = grid(101);
    expectWithinErrors(
      linearFit(
        xs,
        xs.map((x) => 2 * x + 3 + 0.2 * noise()),
      ),
      [2, 3],
    );
    expectWithinErrors(
      quadraticFit(
        xs,
        xs.map((x) => 0.7 * x * x - 2 * x + 3 + 0.2 * noise()),
      ),
      [0.7, -2, 3],
    );
    expectWithinErrors(
      sinusoidFit(
        xs,
        xs.map((x) => 4 * Math.sin(2.3 * x + 0.4) + 3 + 0.15 * noise()),
      ),
      [4, 2.3, 0.4, 3],
    );
  });

  it("matches line uncertainties to empirical scatter over deterministic noisy trials", () => {
    const noise = normalGenerator(789123);
    const xs = grid(41, 100, 2);
    const trials = Array.from(
      { length: 300 },
      () =>
        linearFit(
          xs,
          xs.map((x) => 1.7 * x + 2.2 + 0.3 * noise()),
        )!,
    );
    for (const index of [0, 1]) {
      const estimates = trials.map((result) => result.parameters[index]!.value);
      const mean = estimates.reduce((sum, value) => sum + value / estimates.length, 0);
      const scatter = Math.sqrt(
        estimates.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (estimates.length - 1),
      );
      const reported = trials.reduce((sum, result) => sum + result.parameters[index]!.uncertainty / trials.length, 0);
      expect(reported / scatter).toBeGreaterThan(0.5);
      expect(reported / scatter).toBeLessThan(2);
    }
  });

  it.each<FitKind>(["linear", "quadratic"])("handles a constant y with an identifiable %s design", (kind) => {
    const result = fitCurve(kind, [0, 1, 2, 3, 4], [0, 0, 0, 0, 0])!;
    expect(result).not.toBeNull();
    expect(result.rSquared).toBe(1);
    expect(result.rmsResidual).toBe(0);
  });

  it.each<FitKind>(["linear", "quadratic", "sinusoid"])("dispatches %s and rejects invalid input", (kind) => {
    const xs = grid(31, 0, 2);
    const ys = xs.map((x) => Math.sin(7 * x) + 2);
    const direct = { linear: linearFit, quadratic: quadraticFit, sinusoid: sinusoidFit }[kind](xs, ys)!;
    const dispatched = fitCurve(kind, xs, ys)!;
    expect(dispatched.parameters).toEqual(direct.parameters);
    expect(dispatched.kind).toBe(kind);
    expect(fitCurve(kind, [], [])).toBeNull();
    expect(fitCurve(kind, xs, ys.slice(1))).toBeNull();
    expect(
      fitCurve(
        kind,
        xs.map(() => 4),
        ys,
      ),
    ).toBeNull();
    expect(
      fitCurve(
        kind,
        xs.map((x, i) => (i === 0 ? NaN : x)),
        ys,
      ),
    ).toBeNull();
    expect(
      fitCurve(
        kind,
        xs,
        ys.map((y, i) => (i === 0 ? Infinity : y)),
      ),
    ).toBeNull();
  });

  it("rejects insufficient data and rank-deficient designs", () => {
    expect(linearFit([0], [1])).toBeNull();
    expect(quadraticFit([0, 1], [1, 2])).toBeNull();
    expect(sinusoidFit([0, 1, 2, 3], [1, 2, 3, 4])).toBeNull();
    expect(quadraticFit([0, 0, 1, 1], [1, 2, 3, 4])).toBeNull();
    expect(sinusoidFit([0, 0, 1, 1, 2], [1, 2, 3, 4, 5])).toBeNull();
    expect(
      sinusoidFit(
        grid(10),
        Array.from({ length: 10 }, () => 3),
      ),
    ).toBeNull();
  });

  it("retains duplicate observations and does not mutate input arrays", () => {
    const xs = Object.freeze([0, 1, 1, 2, 3, 4]);
    const ys = Object.freeze(xs.map((x) => 2 * x + 3));
    const result = recovered(linearFit(xs, ys), [2, 3]);
    expect(result.count).toBe(6);
    expect(xs).toEqual([0, 1, 1, 2, 3, 4]);
  });
});
