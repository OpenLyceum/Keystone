/**
 * measuredFit.ts
 *
 * What a fit through hand-marked points really supports. `fits.ts` reports every parameter with a
 * standard error, even when the marks cannot give one. A fit with no more points than parameters
 * passes through all of them, so its zero residual says nothing about the error. Velocities (v
 * and ω) are finite differences of the marks, which costs one more: two marks give one slope
 * twice (always a flat line) and three give three velocities from one parabola (always
 * collinear), so a line through velocities needs three marks, and four before its scatter means
 * anything.
 */
import { MIN_FIT_POINTS } from "../VideoAnalysisConstants.js";
import type { FitKind, FitResult } from "./fits.js";
import type { GraphQuantity } from "./VideoAnalysisModel.js";

/** SI magnitude below which a fitted value or its error is only rounding; far finer than any mark. */
const ROUNDING_LEVEL = 1e-6;

/** A fitted value; `uncertainty` is null when the marks cannot give one. */
export type MeasuredValue = { readonly value: number; readonly uncertainty: number | null };

/** Extra marks a fit needs because the quantity is a finite difference of the marks. */
function derivativeCost(quantity: GraphQuantity): number {
  return quantity === "velocity" || quantity === "angularVelocity" ? 1 : 0;
}

/** Fewest marks for which a fit of this kind to this quantity means anything. */
export function getMinimumFitMarks(kind: FitKind, quantity: GraphQuantity): number {
  // The sinusoid already asks for one more point than it has parameters.
  return kind === "sinusoid" ? MIN_FIT_POINTS.sinusoid : MIN_FIT_POINTS[kind] + derivativeCost(quantity);
}

/** The fit's parameters, without the errors the marks cannot support and without rounding residue. */
export function measureFit(fit: FitResult, quantity: GraphQuantity): readonly MeasuredValue[] {
  const hasUncertainty = fit.count > fit.parameters.length + derivativeCost(quantity);
  return fit.parameters.map(({ value, uncertainty }) => ({
    value: Math.abs(value) < ROUNDING_LEVEL ? 0 : value,
    uncertainty: hasUncertainty && uncertainty >= ROUNDING_LEVEL ? uncertainty : null,
  }));
}
