/**
 * formatNumber.ts
 *
 * Readout formatting shared by the panels, graph and table.
 */

import { roundSymmetric, toFixed } from "scenerystack/dot";

/** Typographic minus sign, so negative readouts line up with positive ones. */
const MINUS = "−";

/**
 * Formats `value` to `significantFigures` significant figures in fixed notation (never
 * exponential), with a true minus sign. Small magnitudes keep enough decimals to show the
 * requested figures; large ones are rounded to whole units.
 */
export function formatSignificant(value: number, significantFigures = 3): string {
  if (!Number.isFinite(value)) {
    return "?";
  }
  if (value === 0) {
    return "0";
  }
  return withMinus(toFixed(value, significantDecimals(value, significantFigures)));
}

/**
 * Decimal places that `formatSignificant(value, significantFigures)` would print.
 * @internal exported for tests
 */
export function significantDecimals(value: number, significantFigures = 3): number {
  if (!Number.isFinite(value) || value === 0) {
    return 0;
  }
  return Math.min(Math.max(0, significantFigures - 1 - Math.floor(Math.log10(Math.abs(value)))), 10);
}

/** Fixed decimals with a true minus sign ("−0.000" is shown as "0.000"). */
export function formatFixed(value: number, decimals: number): string {
  const text = toFixed(value, decimals);
  return Number(text) === 0 ? text.replace("-", "") : withMinus(text);
}

/**
 * A value and its uncertainty, both to the same decimal place: the finer of the value's
 * `significantFigures` and the uncertainty's leading digit, so 1.4421 ± 0.0033 reads
 * "1.442 ± 0.003" rather than "1.44 ± 0.00". A value smaller than its uncertainty is zero as far
 * as the data can tell, so the uncertainty alone sets the decimals ("0.000001 ± 0.000004").
 */
export function formatWithUncertainty(
  value: number,
  uncertainty: number,
  significantFigures = 3,
): { readonly value: string; readonly uncertainty: string } {
  const uncertaintyDecimals = significantDecimals(uncertainty, 1);
  const decimals =
    Math.abs(value) < uncertainty
      ? uncertaintyDecimals
      : Math.max(significantDecimals(value, significantFigures), uncertaintyDecimals);
  return { value: formatFixed(value, decimals), uncertainty: formatFixed(uncertainty, decimals) };
}

/**
 * RichText markup as plain text for screen readers: "m/s²" for a superscript two, "μ s" for a
 * subscript.
 */
export function toPlainText(richText: string): string {
  return richText
    .replaceAll("<sup>2</sup>", "²")
    .replaceAll("<sup>3</sup>", "³")
    .replaceAll("<sub>", " ")
    .replace(/<[^>]*>/g, "");
}

/** Up to four decimals with trailing zeros removed ("0.05", "−0.1", "2"); for tick labels. */
export function formatTrimmed(value: number): string {
  const text = formatFixed(value, 4);
  return text.includes(".") ? text.replace(/\.?0+$/, "") : text;
}

/** Integer with a true minus sign and no plus sign. */
export function formatInteger(value: number): string {
  return withMinus(String(roundSymmetric(value)));
}

/** Integer with an explicit sign, as on the videos' burned-in counters ("+12", "−37"). */
export function formatSignedInteger(value: number): string {
  if (value > 0) {
    return `+${value}`;
  }
  return value < 0 ? `${MINUS}${Math.abs(value)}` : "0";
}

function withMinus(text: string): string {
  return text.startsWith("-") ? `${MINUS}${text.slice(1)}` : text;
}
