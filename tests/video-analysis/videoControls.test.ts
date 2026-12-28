/**
 * The controls around and on the video: pointer input at the axis origin, the keyboard marker,
 * accessible names and values, button enablement, and what the readouts claim with few marks.
 */
import { BooleanProperty, StringProperty } from "scenerystack/axon";
import { Vector2 } from "scenerystack/dot";
import { Display, Node, RichText, Text } from "scenerystack/scenery";
import { StepBackwardButton, StepForwardButton } from "scenerystack/scenery-phet";
import { Slider } from "scenerystack/sun";
import { describe, expect, it } from "vitest";
import { getMinimumFitMarks, measureFit } from "../../src/video-analysis/model/measuredFit.js";
import { VideoAnalysisModel } from "../../src/video-analysis/model/VideoAnalysisModel.js";
import type { VideoClip } from "../../src/video-analysis/model/VideoClip.js";
import VideoAnalysisColors from "../../src/video-analysis/VideoAnalysisColors.js";
import { CalculationsAccordionBox } from "../../src/video-analysis/view/CalculationsAccordionBox.js";
import { DataPanel } from "../../src/video-analysis/view/DataPanel.js";
import { DataTableNode } from "../../src/video-analysis/view/DataTableNode.js";
import { formatWithUncertainty, toPlainText } from "../../src/video-analysis/view/formatNumber.js";
import { MarkingPanel } from "../../src/video-analysis/view/MarkingPanel.js";
import { VideoStageNode } from "../../src/video-analysis/view/VideoStageNode.js";
import { VideoTransportNode } from "../../src/video-analysis/view/VideoTransportNode.js";

const clip: VideoClip = {
  fileStem: "controls-test",
  pixelWidth: 1280,
  pixelHeight: 720,
  frameCount: 300,
  fileFrameRate: 30,
  captureFrameRate: 240,
  zeroFrameIndex: 10,
  calibration: { start: new Vector2(100, 100), end: new Vector2(600, 100), lengthMeters: 1 },
  origin: new Vector2(500, 400),
  markStep: 10,
  trackCount: 1,
};
const colors = [VideoAnalysisColors.trackAColorProperty];
const names = [new StringProperty("Cart")];

/** Marks x = ½at² (px), at the frames in turn. */
function markAccelerating(model: VideoAnalysisModel, count: number, jitter = 0): void {
  for (let i = 0; i < count; i++) {
    model.setFrame(20 + 20 * i);
    model.markPoint(clip.origin.plusXY(5 * i * i + (i % 2) * jitter, 0));
  }
}

function texts(node: Node): string[] {
  return node
    .getSubtreeNodes()
    .filter((child) => child instanceof Text || child instanceof RichText)
    .map((child) => child.string);
}

function fitReadout(model: VideoAnalysisModel): string {
  const panel = new DataPanel(model, names, colors, 640);
  try {
    return texts(panel).find((text) => text.startsWith("Cart:")) ?? "";
  } finally {
    panel.dispose();
  }
}

describe("video stage", () => {
  function hitAt(stage: VideoStageNode, clipPoint: Vector2): Node[] {
    // Handles and marks sit in the content layer, whose coordinates are clip pixels.
    const origin = stage.traversalNodes[1] as Node;
    const global = (origin.getParent() as Node).localToGlobalPoint(clipPoint);
    return stage.hitTest(global, true, false)?.nodes ?? [];
  }

  it("lets a press at the origin past the unfocused keyboard marker", () => {
    const model = new VideoAnalysisModel(clip);
    const stage = new VideoStageNode(model, colors);
    try {
      const [marker, originHandle] = stage.traversalNodes;
      expect(hitAt(stage, clip.origin)).toContain(originHandle);
      model.axisVisibleProperty.value = false;
      const nodes = hitAt(stage, clip.origin);
      expect(nodes.length).toBeGreaterThan(0);
      expect(nodes).not.toContain(marker);
      expect(marker?.pickable).not.toBe(false);
    } finally {
      stage.dispose();
    }
  });

  it("returns the keyboard marker to the origin on reset and when the clip changes", () => {
    const other: VideoClip = { ...clip, fileStem: "other", origin: new Vector2(200, 300) };
    const model = new VideoAnalysisModel([clip, other]);
    const stage = new VideoStageNode(model, colors);
    try {
      const marker = stage.traversalNodes[0] as Node;
      expect(marker.translation.equals(clip.origin)).toBe(true);
      model.clipProperty.value = other;
      expect(marker.translation.equals(other.origin)).toBe(true);
      model.reset();
      stage.reset();
      expect(marker.translation.equals(clip.origin)).toBe(true);
    } finally {
      stage.dispose();
    }
  });

  it("reads lengths in metres on a clip with a long scale", () => {
    for (const [lengthMeters, label] of [
      [100, "100.00 m"],
      [1, "100.0 cm"],
    ] as const) {
      const model = new VideoAnalysisModel({ ...clip, calibration: { ...clip.calibration, lengthMeters } });
      const stage = new VideoStageNode(model, colors);
      expect(texts(stage)).toContain(label);
      stage.dispose();
    }
  });
});

describe("transport", () => {
  it("names the two step buttons differently", () => {
    const transport = new VideoTransportNode(new VideoAnalysisModel(clip), colors);
    try {
      const nodes = transport.getSubtreeNodes();
      const name = (button: Node | undefined) => button?.innerContent as unknown as string;
      expect(name(nodes.find((node) => node instanceof StepBackwardButton))).toBe("Step Backward");
      expect(name(nodes.find((node) => node instanceof StepForwardButton))).toBe("Step Forward");
    } finally {
      transport.dispose();
    }
  });

  it("gives the slider's value as the video's counter shows it", () => {
    const other: VideoClip = { ...clip, fileStem: "other", zeroFrameIndex: 0 };
    const model = new VideoAnalysisModel([clip, other]);
    const transport = new VideoTransportNode(model, colors);
    try {
      const slider = transport.getSubtreeNodes().find((node) => node instanceof Slider);
      // Slider's type omits the value-text getter; a repeated value ends in a hair space.
      const valueText = () => (slider as unknown as { ariaValueText: string }).ariaValueText.trim();
      expect(valueText()).toBe("Frame 0, t = 0.0000 seconds.");
      model.setFrame(34);
      expect(valueText()).toBe("Frame +24, t = 0.1000 seconds.");
      model.clipProperty.value = other;
      expect(valueText()).toBe("Frame 0, t = 0.0000 seconds.");
    } finally {
      transport.dispose();
    }
  });
});

describe("Delete and Clear", () => {
  const buttons = (panel: MarkingPanel) => panel.traversalNodes.slice(-2) as [Node, Node];

  it("are enabled only while they would remove something", () => {
    const model = new VideoAnalysisModel(clip);
    const panel = new MarkingPanel(model, names, colors);
    try {
      const [remove, clear] = buttons(panel);
      expect([remove.enabled, clear.enabled]).toEqual([false, false]);
      model.markPoint(clip.origin);
      expect([remove.enabled, clear.enabled]).toEqual([false, true]);
      model.setFrame(clip.zeroFrameIndex);
      expect([remove.enabled, clear.enabled]).toEqual([true, true]);
      model.activeTrackProperty.value = null;
      expect([remove.enabled, clear.enabled]).toEqual([false, false]);
      model.activeTrackProperty.reset();
      model.clearActiveTrack();
      expect([remove.enabled, clear.enabled]).toEqual([false, false]);
    } finally {
      panel.dispose();
    }
  });

  it("follow the latest point, not the frame, in profile mode", () => {
    const model = new VideoAnalysisModel({ ...clip, markingMode: "profile" }, { graphQuantities: ["profile"] });
    const panel = new MarkingPanel(model, names, colors);
    try {
      model.markPoint(clip.origin);
      model.setFrame(200);
      expect(buttons(panel).map((button) => button.enabled)).toEqual([true, true]);
    } finally {
      panel.dispose();
    }
  });
});

describe("fit readouts with few marks", () => {
  it("asks for a third mark before fitting a line to velocities", () => {
    const model = new VideoAnalysisModel(clip);
    model.graphQuantityProperty.value = "velocity";
    markAccelerating(model, 2);
    expect(model.fitProperties[0]?.value).toBeNull();
    expect(model.accelerationProperties[0]?.value).toBeNull();
    expect(fitReadout(model)).toBe("Cart: mark at least 3 points to fit");
  });

  it("gives v–t no uncertainty until a fourth mark", () => {
    const model = new VideoAnalysisModel(clip);
    model.graphQuantityProperty.value = "velocity";
    markAccelerating(model, 3, 2);
    expect(fitReadout(model)).toContain("A = ");
    expect(fitReadout(model)).not.toContain("±");
    model.clearActiveTrack();
    markAccelerating(model, 4, 2);
    expect(fitReadout(model)).toContain("±");
  });

  it("gives a parabola on x–t no uncertainty until a fourth mark, or when the fit is exact", () => {
    const model = new VideoAnalysisModel(clip);
    model.fitKindProperty.value = "quadratic";
    markAccelerating(model, 3, 2);
    expect(fitReadout(model)).not.toContain("±");
    model.clearActiveTrack();
    markAccelerating(model, 4);
    expect(fitReadout(model)).not.toContain("±");
    model.clearActiveTrack();
    markAccelerating(model, 4, 2);
    expect(fitReadout(model)).toContain("±");
  });

  it("does not fit a sinusoid to marks that differ only by rounding", () => {
    const model = new VideoAnalysisModel(clip, { fitKinds: ["sinusoid"] });
    model.axisAngleProperty.value = Math.PI / 6;
    const across = new Vector2(Math.sin(Math.PI / 6), Math.cos(Math.PI / 6));
    for (let i = 0; i < 8; i++) {
      model.setFrame(20 + 20 * i);
      model.markPoint(clip.origin.plus(across.timesScalar(13.7 * i)));
    }
    expect(model.fitProperties[0]?.value).toBeNull();
  });

  it("states the marks each fit needs", () => {
    expect(getMinimumFitMarks("linear", "position")).toBe(2);
    expect(getMinimumFitMarks("linear", "angularVelocity")).toBe(3);
    expect(getMinimumFitMarks("quadratic", "velocity")).toBe(4);
    expect(getMinimumFitMarks("sinusoid", "velocity")).toBe(5);
  });

  it("drops rounding residue from a measured fit", () => {
    const fit = {
      kind: "linear" as const,
      parameters: [
        { value: 3e-12, uncertainty: 2e-13 },
        { value: 1.5, uncertainty: 0.02 },
      ],
      count: 6,
      rmsResidual: 0,
      rSquared: 1,
      evaluate: () => 0,
    };
    expect(measureFit(fit, "position")).toEqual([
      { value: 0, uncertainty: null },
      { value: 1.5, uncertainty: 0.02 },
    ]);
  });

  it("takes the decimals from the uncertainty when the value is smaller", () => {
    expect(formatWithUncertainty(0.000000878, 0.000004307)).toEqual({ value: "0.000001", uncertainty: "0.000004" });
    expect(formatWithUncertainty(1.4421, 0.0033)).toEqual({ value: "1.442", uncertainty: "0.003" });
  });
});

describe("accessible text", () => {
  it("replaces RichText markup", () => {
    expect(toPlainText("μ<sub>s</sub> a = 2 m/s<sup>2</sup> <b>x</b>")).toBe("μ s a = 2 m/s² x");
  });

  it("gives calculation rows and fit readouts a paragraph", () => {
    const row = new StringProperty("a = 2 m/s<sup>2</sup>");
    const box = new CalculationsAccordionBox([{ stringProperty: row }], new BooleanProperty(true));
    const model = new VideoAnalysisModel(clip);
    const panel = new DataPanel(model, names, colors, 640);
    const paragraphs = (node: Node) =>
      node
        .getSubtreeNodes()
        .flatMap((child) => (child.accessibleParagraph === null ? [] : [child.accessibleParagraph]));
    try {
      expect(paragraphs(box)).toContain("a = 2 m/s²");
      row.value = "a = 3 m/s<sup>2</sup>";
      expect(paragraphs(box)).toContain("a = 3 m/s²");
      model.fitKindProperty.value = "quadratic";
      markAccelerating(model, 4, 2);
      expect(paragraphs(panel).join()).toMatch(/Cart: A = .*m\/s²/);
    } finally {
      box.dispose();
      panel.dispose();
    }
  });

  it("shows a calculation row that starts empty, fills and empties again", () => {
    const row = new StringProperty("");
    const other = new StringProperty("v = 1 m/s");
    const box = new CalculationsAccordionBox(
      [{ stringProperty: row }, { stringProperty: other }],
      new BooleanProperty(true),
    );
    const root = new Node({ tagName: "div" });
    const display = new Display(root, { accessibility: true });
    // Placing the paragraphs happens in updateDisplay, which is where an empty one used to throw.
    const spoken = () => {
      display.updateDisplay();
      return [...(display.pdomRootElement?.querySelectorAll("p") ?? [])]
        .map((paragraph) => paragraph.textContent)
        .filter((text) => text !== "");
    };
    try {
      root.addChild(box);
      for (const expanded of [true, false, true]) {
        box.expandedProperty.value = expanded;
        expect(spoken()).toEqual(["v = 1 m/s"]);
        row.value = "a = 2 m/s<sup>2</sup>";
        expect(spoken()).toEqual(["a = 2 m/s²", "v = 1 m/s"]);
        row.value = "a = 3 m/s<sup>2</sup>";
        expect(spoken()).toEqual(["a = 3 m/s²", "v = 1 m/s"]);
        row.value = "";
      }
      expect(spoken()).toEqual(["v = 1 m/s"]);
    } finally {
      root.removeChild(box);
      box.dispose();
      display.dispose();
    }
    expect(row.hasListeners()).toBe(false);
  });
});

describe("data table", () => {
  it("shows the quantity measured for the graph", () => {
    const model = new VideoAnalysisModel(clip, { graphQuantities: ["angle", "radius", "angularVelocity", "position"] });
    const table = new DataTableNode(model, names, colors, 620, 108);
    try {
      model.markPoint(clip.origin.plusXY(0, -250));
      expect(texts(table)).toEqual(expect.arrayContaining(["θ Cart (rad)", "1.571"]));
      model.graphQuantityProperty.value = "radius";
      expect(texts(table)).toEqual(expect.arrayContaining(["r Cart (m)", "0.500"]));
      model.graphQuantityProperty.value = "angularVelocity";
      expect(texts(table)).toContain("θ Cart (rad)");
      model.graphQuantityProperty.value = "position";
      expect(texts(table)).toEqual(expect.arrayContaining(["x Cart (m)", "0.000"]));
    } finally {
      table.dispose();
    }
  });

  it("keeps enough decimals to resolve a pixel, in the table and the export", () => {
    const fine = { ...clip, calibration: { ...clip.calibration, lengthMeters: 0.02 } };
    const model = new VideoAnalysisModel(fine);
    const table = new DataTableNode(model, names, colors, 620, 108);
    try {
      model.markPoint(clip.origin.plusXY(3, 0));
      expect(texts(table)).toContain("0.00012");
      expect(table.toTabSeparated()).toContain("\t0.00012");
    } finally {
      table.dispose();
    }
  });
});
