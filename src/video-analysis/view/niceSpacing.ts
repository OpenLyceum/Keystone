/**
 * niceSpacing.ts
 *
 * Picks a tick spacing on the 1-2-5 ladder so that `span` is divided into roughly
 * `targetCount` intervals.
 */
export function niceSpacing(span: number, targetCount = 5): number {
  if (!(span > 0 && Number.isFinite(span))) {
    return 1;
  }
  const raw = span / targetCount;
  const power = 10 ** Math.floor(Math.log10(raw));
  const fraction = raw / power;
  const step = fraction < 1.5 ? 1 : fraction < 3.5 ? 2 : fraction < 7.5 ? 5 : 10;
  return step * power;
}

/**
 * Number of decimals needed to print multiples of `spacing` without rounding them away.
 * @internal exported for tests
 */
export function decimalsForSpacing(spacing: number): number {
  return Math.max(0, -Math.floor(Math.log10(spacing) + 1e-9));
}
