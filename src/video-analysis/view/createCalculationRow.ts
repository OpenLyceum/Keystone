/**
 * createCalculationRow.ts
 *
 * Builds one live row of the "Check Your Calculation" box: a localized pattern filled with
 * values computed from model Properties. A value of null renders as the "missing" dash, so a
 * row reads sensibly before the student has marked points or set the frame timer.
 */
import { DerivedProperty, type TReadOnlyProperty } from "scenerystack/axon";
import { StringUtils } from "scenerystack/phetcommon";
import { VideoAnalysisStrings } from "../i18n/VideoAnalysisStrings.js";
import type { CalculationRow } from "./CalculationsAccordionBox.js";
import { formatSignificant } from "./formatNumber.js";

/** A number to format, a ready-made string, or null for "not measured yet". */
export type CalculationValue = number | string | null;

export function createCalculationRow(
  patternProperty: TReadOnlyProperty<string>,
  dependencies: readonly TReadOnlyProperty<unknown>[],
  computeValues: () => Record<string, CalculationValue>,
  options?: { emphasized?: boolean; note?: boolean; significantFigures?: number },
): CalculationRow {
  const missingProperty = VideoAnalysisStrings.getInstance().getCalculations().missingStringProperty;
  const significantFigures = options?.significantFigures ?? 3;
  const stringProperty = DerivedProperty.deriveAny([patternProperty, missingProperty, ...dependencies], () => {
    const values = computeValues();
    const filled: Record<string, string> = {};
    for (const [key, value] of Object.entries(values)) {
      filled[key] =
        value === null
          ? missingProperty.value
          : typeof value === "number"
            ? formatSignificant(value, significantFigures)
            : value;
    }
    return StringUtils.fillIn(patternProperty.value, filled);
  });
  return { stringProperty, emphasized: options?.emphasized ?? false, note: options?.note ?? false };
}
