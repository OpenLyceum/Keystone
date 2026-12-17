import { type ChartTransform, GridLineSet, TickLabelSet } from "scenerystack/bamboo";
import { Vector2 } from "scenerystack/dot";
import { Orientation } from "scenerystack/phet-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VideoAnalysisModel } from "../../src/video-analysis/model/VideoAnalysisModel.js";
import type { VideoClip } from "../../src/video-analysis/model/VideoClip.js";
import VideoAnalysisColors from "../../src/video-analysis/VideoAnalysisColors.js";
import { MotionGraphNode } from "../../src/video-analysis/view/MotionGraphNode.js";

const clip: VideoClip = {
  fileStem: "tick-test",
  pixelWidth: 1000,
  pixelHeight: 800,
  frameCount: 300,
  fileFrameRate: 30,
  captureFrameRate: 240,
  zeroFrameIndex: 10,
  calibration: { start: new Vector2(0, 0), end: new Vector2(100, 0), lengthMeters: 1 },
  origin: new Vector2(500, 400),
  markStep: 1,
  trackCount: 1,
};

type LabelSetInternals = { chartTransform: ChartTransform; spacing: number; axisOrientation: Orientation };

// Labels (or grid lines) a set would build for its current range and spacing.
function labelCount(set: LabelSetInternals): number {
  const range =
    set.axisOrientation === Orientation.VERTICAL ? set.chartTransform.modelYRange : set.chartTransform.modelXRange;
  return range.getLength() / set.spacing;
}

describe("MotionGraphNode axis ticks", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  // Regression: the value range used to change before the tick spacing, so a jump from a tiny span to a
  // huge one briefly asked for millions of labels. Under pointer fuzz that overflowed the stack inside
  // Node.setChildren, left Track.versionProperty stuck mid-notification ("reentry detected" on every
  // later mark) and ran the renderer out of memory.
  it("never pairs a wide value range with a fine tick spacing", () => {
    const model = new VideoAnalysisModel(clip, { graphQuantities: ["position"] });
    const graph = new MotionGraphNode(model, [VideoAnalysisColors.trackAColorProperty], 500, 120);
    let worst = 0;
    // Record every rebuild; skip the work for an oversized one so the old ordering fails fast instead of
    // running out of memory.
    const guard = (prototype: { update(): void }) => {
      const original = prototype.update;
      vi.spyOn(prototype, "update").mockImplementation(function (this: unknown) {
        const count = labelCount(this as LabelSetInternals);
        worst = Math.max(worst, count);
        if (count <= 1000) {
          original.call(this);
        }
      });
    };
    guard(TickLabelSet.prototype as unknown as { update(): void });
    guard(GridLineSet.prototype as unknown as { update(): void });
    try {
      // One point: the value range collapses to the minimum span, with sub-millimetre ticks.
      model.markPoint(model.originProperty.value);
      // A point 10 km away: the range grows by seven orders of magnitude in one update.
      model.markPoint(model.originProperty.value.plusXY(1e6, 0));
      // And back down again.
      model.undoMark();
      expect(worst).toBeGreaterThan(0);
      expect(worst).toBeLessThan(100);
      // The track's version Property is not left mid-notification: further marks still work.
      expect(() => model.markPoint(model.originProperty.value.plusXY(50, 0))).not.toThrow();
    } finally {
      graph.dispose();
    }
  });
});
