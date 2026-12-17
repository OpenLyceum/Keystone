/**
 * fits.ts — Dependency-free ordinary least squares for video-analysis curves.
 * Fits use centered, scaled coordinates; reported covariance is in original units.
 */

/** @public */
export type FitKind = "linear" | "quadratic" | "sinusoid";
/** @public */
export type FitParameter = { readonly value: number; readonly uncertainty: number };
/** @public */
export type FitResult = {
  readonly kind: FitKind;
  /** Parameters: [m, b], [A, B, C], or [A, omega, phase, D]. */
  readonly parameters: readonly FitParameter[];
  /** Number of points used. */
  readonly count: number;
  /** Root-mean-square residual. */
  readonly rmsResidual: number;
  /** Coefficient of determination R²; 1 for a perfectly fitted constant. */
  readonly rSquared: number;
  /** Evaluates the fitted curve at x. */
  readonly evaluate: (x: number) => number;
};

type Matrix = number[][];
type LinearSolution = { coefficients: number[]; inverse: Matrix };
type Coordinates = { center: number; scale: number; normalized: number[] };

/** Validate paired finite observations and map the x range to [-1, 1]. */
function coordinates(xs: readonly number[], ys: readonly number[], minimum: number): Coordinates | null {
  if (xs.length < minimum || xs.length !== ys.length || !xs.every(Number.isFinite) || !ys.every(Number.isFinite)) {
    return null;
  }
  let low = Infinity;
  let high = -Infinity;
  for (const x of xs) {
    low = Math.min(low, x);
    high = Math.max(high, x);
  }
  const scale = (high - low) / 2;
  const center = low + scale;
  if (!(scale > 0 && Number.isFinite(scale))) {
    return null;
  }
  return { center, scale, normalized: xs.map((x) => (x - center) / scale) };
}

/** Invert a small equilibrated matrix with Gaussian elimination and partial pivoting. */
function invert(matrix: Matrix): Matrix | null {
  const size = matrix.length;
  const augmented = matrix.map((row, i) => [...row, ...Array.from({ length: size }, (_, j) => Number(i === j))]);
  for (let column = 0; column < size; column++) {
    let pivotIndex = column;
    for (let i = column + 1; i < size; i++) {
      if (Math.abs(augmented[i]?.[column] ?? 0) > Math.abs(augmented[pivotIndex]?.[column] ?? 0)) {
        pivotIndex = i;
      }
    }
    const pivotRow = augmented[pivotIndex];
    const oldRow = augmented[column];
    if (!(pivotRow && oldRow)) {
      return null;
    }
    const pivot = pivotRow[column] ?? 0;
    if (!Number.isFinite(pivot) || Math.abs(pivot) <= 64 * Number.EPSILON * size) {
      return null;
    }
    augmented[column] = pivotRow;
    augmented[pivotIndex] = oldRow;
    for (let j = 0; j < 2 * size; j++) {
      pivotRow[j] = (pivotRow[j] ?? 0) / pivot;
    }
    for (let i = 0; i < size; i++) {
      const row = augmented[i];
      if (i === column || !row) {
        continue;
      }
      const factor = row[column] ?? 0;
      augmented[i] = row.map((value, j) => value - factor * (pivotRow[j] ?? 0));
    }
  }
  return augmented.map((row) => row.slice(size));
}

/** Equilibrate design columns before forming the tiny normal system. Damping is LM's lambda. */
function leastSquares(rows: Matrix, values: readonly number[], damping = 0): LinearSolution | null {
  const size = rows[0]?.length ?? 0;
  const indices = Array.from({ length: size }, (_, i) => i);
  const scales = indices.map((j) => Math.sqrt(rows.reduce((sum, row) => sum + (row[j] ?? 0) ** 2, 0)));
  if (scales.some((scale) => scale === 0 || !Number.isFinite(scale))) {
    return null;
  }
  const normalized = rows.map((row) => row.map((value, j) => value / (scales[j] ?? 1)));
  const normal = indices.map((i) =>
    indices.map((j) => normalized.reduce((sum, row) => sum + (row[i] ?? 0) * (row[j] ?? 0), i === j ? damping : 0)),
  );
  const inverseNormalized = invert(normal);
  if (!inverseNormalized) {
    return null;
  }
  const rhs = indices.map((i) => normalized.reduce((sum, row, k) => sum + (row[i] ?? 0) * (values[k] ?? 0), 0));
  return {
    coefficients: inverseNormalized.map(
      (row, i) => row.reduce((sum, value, j) => sum + value * (rhs[j] ?? 0), 0) / (scales[i] ?? 1),
    ),
    inverse: inverseNormalized.map((row, i) => row.map((value, j) => value / ((scales[i] ?? 1) * (scales[j] ?? 1)))),
  };
}

/** Transform the covariance by each reported parameter's gradient. */
function makeResult(
  kind: FitKind,
  xs: readonly number[],
  ys: readonly number[],
  parameters: readonly number[],
  inverse: Matrix,
  gradients: Matrix,
  evaluate: (x: number) => number,
): FitResult | null {
  const count = xs.length;
  const ssr = xs.reduce((sum, x, i) => sum + ((ys[i] ?? 0) - evaluate(x)) ** 2, 0);
  const variance = count > parameters.length ? ssr / (count - parameters.length) : 0;
  const fittedParameters = parameters.map((value, i) => {
    const gradient = gradients[i] ?? [];
    const propagated = gradient.reduce(
      (sum, left, j) => sum + left * gradient.reduce((inner, right, k) => inner + right * (inverse[j]?.[k] ?? 0), 0),
      0,
    );
    return { value, uncertainty: Math.sqrt(Math.max(0, variance * propagated)) };
  });
  if (
    !Number.isFinite(ssr) ||
    fittedParameters.some((p) => !(Number.isFinite(p.value) && Number.isFinite(p.uncertainty)))
  ) {
    return null;
  }
  const mean = ys.reduce((sum, y) => sum + y / count, 0);
  const total = ys.reduce((sum, y) => sum + (y - mean) ** 2, 0);
  const roundoff = Number.EPSILON ** 2 * 64 * ys.reduce((sum, y) => sum + y * y, 0);
  return {
    kind,
    parameters: fittedParameters,
    count,
    rmsResidual: Math.sqrt(ssr / count),
    rSquared: total <= roundoff ? Number(ssr <= roundoff) : 1 - ssr / total,
    evaluate,
  };
}

/** OLS y = m x + b, parameters [m, b]. Invalid or singular data returns null. @public */
export function linearFit(xs: readonly number[], ys: readonly number[]): FitResult | null {
  const data = coordinates(xs, ys, 2);
  if (!data) {
    return null;
  }
  const baseline = ys[0] ?? 0;
  const solution = leastSquares(
    data.normalized.map((u) => [u, 1]),
    ys.map((y) => y - baseline),
  );
  if (!solution) {
    return null;
  }
  const [slope = 0, intercept = 0] = solution.coefficients;
  const { center, scale } = data;
  return makeResult(
    "linear",
    xs,
    ys,
    [slope / scale, baseline + intercept - (slope * center) / scale],
    solution.inverse,
    [
      [1 / scale, 0],
      [-center / scale, 1],
    ],
    (x) => slope * ((x - center) / scale) + intercept + baseline,
  );
}

/** OLS y = A x² + B x + C, parameters [A, B, C]. Needs three independent x values. @public */
export function quadraticFit(xs: readonly number[], ys: readonly number[]): FitResult | null {
  const data = coordinates(xs, ys, 3);
  if (!data) {
    return null;
  }
  const baseline = ys[0] ?? 0;
  const solution = leastSquares(
    data.normalized.map((u) => [u * u, u, 1]),
    ys.map((y) => y - baseline),
  );
  if (!solution) {
    return null;
  }
  const [a = 0, b = 0, centeredIntercept = 0] = solution.coefficients;
  const c = centeredIntercept + baseline;
  const { center, scale } = data;
  const gradients = [
    [1 / scale ** 2, 0, 0],
    [(-2 * center) / scale ** 2, 1 / scale, 0],
    [(center / scale) ** 2, -center / scale, 1],
  ];
  const parameters = gradients.map((row) => (row[0] ?? 0) * a + (row[1] ?? 0) * b + (row[2] ?? 0) * c);
  return makeResult("quadratic", xs, ys, parameters, solution.inverse, gradients, (x) => {
    const u = (x - center) / scale;
    return (a * u + b) * u + c;
  });
}

// A half cycle can constrain a fit. Below that, long periods can be hard to distinguish from a trend.
const ONE_CYCLE_FREQUENCY = Math.PI;
const MIN_NORMALIZED_FREQUENCY = ONE_CYCLE_FREQUENCY / 2;
const FREQUENCY_BOUND_TOLERANCE = 1e-8;

type SinusoidCandidate = { parameters: number[]; ssr: number };

/** At fixed frequency, the sine, cosine and offset coefficients form a linear fit. */
function frequencyCandidate(us: readonly number[], ys: readonly number[], frequency: number): SinusoidCandidate | null {
  const rows = us.map((u) => [Math.sin(frequency * u), Math.cos(frequency * u), 1]);
  const solution = leastSquares(rows, ys);
  if (!solution) {
    return null;
  }
  const [a = 0, b = 0, offset = 0] = solution.coefficients;
  const parameters = [a, b, frequency, offset];
  return { parameters, ssr: sinusoidResiduals(us, ys, parameters).reduce((sum, r) => sum + r * r, 0) };
}

/** Residuals in centered coordinates, with parameters [sine, cosine, frequency, offset]. */
function sinusoidResiduals(us: readonly number[], ys: readonly number[], parameters: readonly number[]): number[] {
  const [a = 0, b = 0, frequency = 0, offset = 0] = parameters;
  return us.map((u, i) => (ys[i] ?? 0) - (a * Math.sin(frequency * u) + b * Math.cos(frequency * u) + offset));
}

/** Final nonlinear Jacobian (also used for LM steps). */
function sinusoidJacobian(us: readonly number[], parameters: readonly number[]): Matrix {
  const [a = 0, b = 0, frequency = 0] = parameters;
  return us.map((u) => {
    const sine = Math.sin(frequency * u);
    const cosine = Math.cos(frequency * u);
    return [sine, cosine, u * (a * cosine - b * sine), 1];
  });
}

/** Search all frequency basins, then repeatedly subdivide the best grid interval. */
function searchFrequency(
  us: readonly number[],
  ys: readonly number[],
  minimum: number,
  maximum: number,
): SinusoidCandidate | null {
  let low = minimum;
  let high = maximum;
  let best: SinusoidCandidate | null = null;
  let divisions = Math.max(64, Math.ceil(((high - low) * 16) / Math.PI));
  for (let round = 0; round < 5; round++) {
    const step = (high - low) / divisions;
    for (let i = 0; i <= divisions; i++) {
      const candidate = frequencyCandidate(us, ys, low + i * step);
      if (candidate && (!best || candidate.ssr < best.ssr)) {
        best = candidate;
      }
    }
    if (!best) {
      return null;
    }
    const frequency = best.parameters[2] ?? low;
    low = Math.max(minimum, frequency - step);
    high = Math.min(maximum, frequency + step);
    divisions = 16;
  }
  return best;
}

/** Refine every coefficient together, accepting only steps that reduce SSR. */
function refineSinusoid(
  us: readonly number[],
  ys: readonly number[],
  initial: SinusoidCandidate,
  minimum: number,
  maximum: number,
): SinusoidCandidate {
  let best = initial;
  let damping = 1e-4;
  for (let iteration = 0; iteration < 30; iteration++) {
    const residuals = sinusoidResiduals(us, ys, best.parameters);
    const solution = leastSquares(sinusoidJacobian(us, best.parameters), residuals, damping);
    if (!solution) {
      break;
    }
    const parameters = best.parameters.map((p, i) => p + (solution.coefficients[i] ?? 0));
    parameters[2] = Math.max(minimum, Math.min(maximum, parameters[2] ?? minimum));
    const ssr = sinusoidResiduals(us, ys, parameters).reduce((sum, r) => sum + r * r, 0);
    if (ssr < best.ssr) {
      best = { parameters, ssr };
      damping = Math.max(1e-15, damping / 10);
    } else {
      damping *= 10;
    }
  }
  return best;
}

/** Wrap phase to (-pi, pi], including the negative-pi endpoint. */
function wrapPhase(phase: number): number {
  const period = 2 * Math.PI;
  const wrapped = ((((phase + Math.PI) % period) + period) % period) - Math.PI;
  return wrapped <= -Math.PI ? Math.PI : wrapped;
}

/**
 * Nonlinear OLS y = A sin(omega x + phase) + D, parameters [A, omega, phase, D].
 * Searches periods from twice the observed span down to twice the median positive spacing.
 * Input order is arbitrary; duplicate x values remain independent observations.
 * Constant signals, frequency-bound solutions and rank-deficient final Jacobians return null. @public
 */
export function sinusoidFit(xs: readonly number[], ys: readonly number[]): FitResult | null {
  const data = coordinates(xs, ys, 5);
  if (!data || ys.every((y) => y === ys[0])) {
    return null;
  }
  const sorted = [...new Set(data.normalized)].sort((left, right) => left - right);
  if (sorted.length < 4) {
    return null;
  }
  const spacings = sorted
    .slice(1)
    .map((u, i) => u - (sorted[i] ?? 0))
    .sort((left, right) => left - right);
  const middle = Math.floor(spacings.length / 2);
  const median =
    spacings.length % 2 === 0 ? ((spacings[middle - 1] ?? 0) + (spacings[middle] ?? 0)) / 2 : (spacings[middle] ?? 0);
  const maximum = Math.PI / median;
  if (!Number.isFinite(maximum) || maximum <= ONE_CYCLE_FREQUENCY) {
    return null;
  }
  const fitBand = (minimum: number, bandMaximum: number) => {
    const initial = searchFrequency(data.normalized, ys, minimum, bandMaximum);
    return initial && refineSinusoid(data.normalized, ys, initial, minimum, bandMaximum);
  };
  const fullCycle = fitBand(ONE_CYCLE_FREQUENCY, maximum);
  const partialCycle = fitBand(MIN_NORMALIZED_FREQUENCY, ONE_CYCLE_FREQUENCY);
  // Sparse data can admit several indistinguishable periods. Keep the full-cycle fit unless
  // the partial-cycle candidate makes a measurable improvement.
  const signalScale = ys.reduce((sum, y) => sum + (y - (ys[0] ?? 0)) ** 2, 0);
  const residualTolerance = 64 * Number.EPSILON * signalScale;
  const best =
    partialCycle && (!fullCycle || partialCycle.ssr + residualTolerance < fullCycle.ssr) ? partialCycle : fullCycle;
  if (!best) {
    return null;
  }
  const [a = 0, b = 0, frequency = 0, offset = 0] = best.parameters;
  // A constrained endpoint does not establish a period. At the upper endpoint, uniform
  // samples can also make the sine column vanish to roundoff and inflate the amplitude.
  if (
    frequency <= MIN_NORMALIZED_FREQUENCY * (1 + FREQUENCY_BOUND_TOLERANCE) ||
    frequency >= maximum * (1 - FREQUENCY_BOUND_TOLERANCE)
  ) {
    return null;
  }
  const final = leastSquares(sinusoidJacobian(data.normalized, best.parameters), ys);
  if (!final) {
    return null;
  }
  const amplitude = Math.hypot(a, b);
  if (amplitude === 0) {
    return null;
  }
  const { center, scale } = data;
  const omega = frequency / scale;
  const phase = wrapPhase(Math.atan2(b, a) - omega * center);
  const gradients = [
    [a / amplitude, b / amplitude, 0, 0],
    [0, 0, 1 / scale, 0],
    [-b / amplitude ** 2, a / amplitude ** 2, -center / scale, 0],
    [0, 0, 0, 1],
  ];
  return makeResult("sinusoid", xs, ys, [amplitude, omega, phase, offset], final.inverse, gradients, (x) => {
    const angle = frequency * ((x - center) / scale);
    return a * Math.sin(angle) + b * Math.cos(angle) + offset;
  });
}

/** Dispatch to the requested curve family. @public */
export function fitData(kind: FitKind, xs: readonly number[], ys: readonly number[]): FitResult | null {
  switch (kind) {
    case "linear":
      return linearFit(xs, ys);
    case "quadratic":
      return quadraticFit(xs, ys);
    case "sinusoid":
      return sinusoidFit(xs, ys);
  }
}
