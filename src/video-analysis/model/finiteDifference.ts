/**
 * finiteDifference.ts — Numerical derivatives on non-uniform video sample times.
 */

/** @public */
export type DerivativeSample = { readonly time: number; readonly value: number };

/**
 * Central differences at interior points; second-order one-sided differences at the two ends
 * (three points, exact for quadratics like interior points), or a secant when there are only two.
 * Points need not be evenly spaced. Returns [] for fewer than 2 distinct points.
 * Input must be sorted by time; skip duplicate times, keeping their first value.
 * Unequal lengths, non-finite data, or decreasing times return []. @public
 */
export function differentiate(times: readonly number[], values: readonly number[]): DerivativeSample[] {
  if (times.length !== values.length) {
    return [];
  }
  const points: DerivativeSample[] = [];
  for (let i = 0; i < times.length; i++) {
    const time = times[i];
    const value = values[i];
    if (time === undefined || value === undefined || !Number.isFinite(time) || !Number.isFinite(value)) {
      return [];
    }
    const previous = points.at(-1);
    if (previous && time < previous.time) {
      return [];
    }
    if (!previous || time !== previous.time) {
      points.push({ time, value });
    }
  }
  if (points.length < 2) {
    return [];
  }
  const n = points.length;
  return points.map((point, i) => {
    if (n >= 3 && (i === 0 || i === n - 1)) {
      return { time: point.time, value: endpointSlope(points, i === 0) };
    }
    const before = points[i - 1] ?? point;
    const after = points[i + 1] ?? point;
    const left = point.time - before.time;
    const right = after.time - point.time;
    const leftSlope = left > 0 ? (point.value - before.value) / left : 0;
    const rightSlope = right > 0 ? (after.value - point.value) / right : 0;
    const value =
      left === 0 ? rightSlope : right === 0 ? leftSlope : (right * leftSlope + left * rightSlope) / (left + right);
    return { time: point.time, value };
  });
}

/**
 * Three-point one-sided derivative at the first (or last) point on a non-uniform grid, from the
 * parabola through that point and its two neighbours. With equal spacing h it reduces to
 * (−3f₀ + 4f₁ − f₂)/2h at the start and (3f_N − 4f_{N−1} + f_{N−2})/2h at the end.
 */
function endpointSlope(points: readonly DerivativeSample[], atStart: boolean): number {
  const n = points.length;
  const p0 = atStart ? points[0] : points[n - 1];
  const p1 = atStart ? points[1] : points[n - 2];
  const p2 = atStart ? points[2] : points[n - 3];
  if (!(p0 && p1 && p2)) {
    throw new RangeError("An endpoint derivative requires three samples");
  }
  // Signed steps away from the endpoint; the same formula serves both ends.
  const a = p1.time - p0.time;
  const b = p2.time - p0.time;
  return (-(a + b) / (a * b)) * p0.value + (b / (a * (b - a))) * p1.value - (a / (b * (b - a))) * p2.value;
}
