import { describe, expect, it } from "vitest";
import {
  formatFixed,
  formatInteger,
  formatSignedInteger,
  formatSignificant,
  formatTrimmed,
  significantDecimals,
} from "../../src/video-analysis/view/formatNumber.js";
import { decimalsForSpacing, niceSpacing } from "../../src/video-analysis/view/niceSpacing.js";

describe("formatNumber", () => {
  it("formats significant figures without exponents and with a true minus", () => {
    expect(formatSignificant(-23.456)).toBe("−23.5");
    expect(formatSignificant(0.0375)).toBe("0.0375");
    expect(formatSignificant(1170)).toBe("1170");
    expect(formatSignificant(0)).toBe("0");
    expect(significantDecimals(-1.31)).toBe(2);
  });

  it("never shows a negative zero", () => {
    expect(formatFixed(-0.00001, 3)).toBe("0.000");
    expect(formatFixed(-1.5, 1)).toBe("−1.5");
  });

  it("trims tick labels and signs frame numbers like the video counters", () => {
    expect(formatTrimmed(0.5)).toBe("0.5");
    expect(formatTrimmed(-0.1)).toBe("−0.1");
    expect(formatTrimmed(2)).toBe("2");
    expect(formatSignedInteger(12)).toBe("+12");
    expect(formatSignedInteger(-37)).toBe("−37");
    expect(formatSignedInteger(0)).toBe("0");
    expect(formatInteger(-9)).toBe("−9");
  });
});

describe("niceSpacing", () => {
  it("picks spacings on the 1-2-5 ladder", () => {
    expect(niceSpacing(1, 5)).toBe(0.2);
    expect(niceSpacing(3, 5)).toBe(0.5);
    expect(niceSpacing(0.36, 6)).toBeCloseTo(0.05, 12);
    expect(niceSpacing(0, 5)).toBe(1);
    expect(decimalsForSpacing(0.05)).toBe(2);
    expect(decimalsForSpacing(1)).toBe(0);
  });
});
