import { StringProperty } from "scenerystack/axon";
import { ChartRectangle, LinePlot, ScatterPlot } from "scenerystack/bamboo";
import { Vector2 } from "scenerystack/dot";
import { Circle, type Node, type Rectangle, RichText, type SceneryEvent, Text } from "scenerystack/scenery";
import { PlayPauseButton } from "scenerystack/scenery-phet";
import { TextPushButton } from "scenerystack/sun";
import { describe, expect, it } from "vitest";
import { VideoAnalysisStrings } from "../../src/video-analysis/i18n/VideoAnalysisStrings.js";
import { VideoAnalysisModel } from "../../src/video-analysis/model/VideoAnalysisModel.js";
import type { VideoClip } from "../../src/video-analysis/model/VideoClip.js";
import VideoAnalysisColors from "../../src/video-analysis/VideoAnalysisColors.js";
import { DataPanel } from "../../src/video-analysis/view/DataPanel.js";
import { DataTableNode } from "../../src/video-analysis/view/DataTableNode.js";
import { MarkingPanel } from "../../src/video-analysis/view/MarkingPanel.js";
import { MotionGraphNode } from "../../src/video-analysis/view/MotionGraphNode.js";
import { TrackMarksNode } from "../../src/video-analysis/view/TrackMarksNode.js";

import { VideoTransportNode } from "../../src/video-analysis/view/VideoTransportNode.js";

const clip: VideoClip = {
  fileStem: "profile-test",
  pixelWidth: 1000,
  pixelHeight: 800,
  frameCount: 300,
  fileFrameRate: 30,
  captureFrameRate: 240,
  zeroFrameIndex: 10,
  calibration: { start: new Vector2(0, 0), end: new Vector2(100, 0), lengthMeters: 1 },
  origin: new Vector2(500, 400),
  markStep: 1,
  trackCount: 2,
  markingMode: "profile",
};
const colors = [VideoAnalysisColors.trackAColorProperty, VideoAnalysisColors.trackBColorProperty];
const names = [new StringProperty("A"), new StringProperty("B")];
const strings = VideoAnalysisStrings.getInstance().getData();

function descendants(node: Node): Node[] {
  return node.children.flatMap((child) => [child, ...descendants(child)]);
}

function mark(model: VideoAnalysisModel, x: number, y: number): void {
  model.markPoint(model.originProperty.value.plusXY(x * 100, -y * 100));
}

describe("profile views", () => {
  it("spans profile x values, draws the fit over the marked points and hides time controls", () => {
    const model = new VideoAnalysisModel(clip, { graphQuantities: ["profile", "angle", "radius", "position"] });
    const graph = new MotionGraphNode(model, colors, 500, 120);
    try {
      model.fitKindProperty.value = "quadratic";
      for (const x of [2, -2, 0]) {
        mark(model, x, 0.5 * x * x);
      }
      model.setFitWindowEdge("start", 100);
      model.intervalStartProperty.value = 0;
      model.intervalEndProperty.value = 240;
      const plots = descendants(graph);
      const curve = plots.find((node): node is LinePlot => node instanceof LinePlot)!;
      const scatters = plots.filter((node): node is ScatterPlot => node instanceof ScatterPlot);
      expect(curve.dataSet[0]!.x).toBeCloseTo(-2, 12);
      expect(curve.dataSet.at(-1)!.x).toBeCloseTo(2, 12);
      expect(scatters.map((node) => node.dataSet.length)).toEqual([0, 0, 3, 0]);
      expect(graph.fitWindowHandles.every((node) => !node.visible)).toBe(true);
      const plotLayer = curve.parents[0]!;
      expect(plotLayer.children.slice(0, 3).every((node) => !node.visible)).toBe(true);
      expect(plotLayer.children.at(-1)!.visible).toBe(false);
      expect(
        plots.some((node) => node instanceof Text && node.string === strings.profileXAxisStringProperty.value),
      ).toBe(true);
      expect(
        plots.some((node) => node instanceof Text && node.string === strings.profileYAxisStringProperty.value),
      ).toBe(true);

      mark(model, 4, 8);
      expect(curve.dataSet.at(-1)!.x).toBeCloseTo(4, 12);
      for (const quantity of ["angle", "radius", "position"] as const) {
        model.graphQuantityProperty.value = quantity;
        expect(graph.fitWindowHandles.every((node) => node.visible)).toBe(true);
        const label = {
          angle: strings.angleAxisStringProperty,
          radius: strings.radiusAxisStringProperty,
          position: strings.positionAxisStringProperty,
        }[quantity];
        expect(descendants(graph).some((node) => node instanceof Text && node.string === label.value)).toBe(true);
        expect(plotLayer.children.at(-1)!.visible).toBe(true);
      }
      model.graphQuantityProperty.value = "profile";
      expect(curve.dataSet.at(-1)!.x).toBeCloseTo(4, 12);
    } finally {
      graph.dispose();
    }
  });

  it("ignores graph clicks for a profile", () => {
    const model = new VideoAnalysisModel(clip, { graphQuantities: ["profile"] });
    const graph = new MotionGraphNode(model, colors, 500, 120);
    try {
      model.setFrame(42);
      const background = graph.children.find((node): node is ChartRectangle => node instanceof ChartRectangle)!;
      for (const listener of background.getInputListeners()) {
        listener.down?.({
          canStartPress: () => true,
          pointer: { point: new Vector2(400, 50) },
        } as SceneryEvent<PointerEvent>);
      }
      expect(model.frameIndexProperty.value).toBe(42);
      expect(background.cursor).toBeNull();
    } finally {
      graph.dispose();
    }
  });

  it("shows point numbers and x/y columns for both tracks without frame highlighting", () => {
    const model = new VideoAnalysisModel(clip);
    mark(model, 1, 2);
    model.activeTrackProperty.value = model.tracks[1]!;
    mark(model, 3, 4);
    const table = new DataTableNode(model, names, colors, 600, 120);
    try {
      const text = descendants(table)
        .filter((node): node is Text => node instanceof Text)
        .map((node) => node.string);
      expect(text).toEqual(
        expect.arrayContaining([
          strings.pointHeaderStringProperty.value,
          "x A (m)",
          "y A (m)",
          "x B (m)",
          "y B (m)",
          "1",
          "1.000",
          "2.000",
          "3.000",
          "4.000",
        ]),
      );
      const highlight = table.children[1] as Rectangle;
      expect(highlight.visible).toBe(false);
      model.setFrame(1);
      expect(highlight.visible).toBe(false);
    } finally {
      table.dispose();
    }
  });

  it("pages through older profile points and exports both axes without frame times", () => {
    const model = new VideoAnalysisModel(clip);
    model.setFrame(50);
    for (let point = 1; point <= 8; point++) {
      mark(model, point / 10, -point / 10);
    }
    model.activeTrackProperty.value = model.tracks[1]!;
    mark(model, 1, 2);
    const table = new DataTableNode(model, names, colors, 600, 120);
    try {
      const [previous, next] = descendants(table).filter(
        (node): node is TextPushButton => node instanceof TextPushButton,
      );
      const showsPoint = (point: number) =>
        descendants(table).some((node) => node instanceof Text && node.string === String(point));
      expect(showsPoint(1)).toBe(false);
      expect(showsPoint(8)).toBe(true);
      expect(previous?.enabled).toBe(true);
      expect(next?.enabled).toBe(false);
      previous?.pdomClick();
      expect(showsPoint(1)).toBe(true);
      expect(showsPoint(8)).toBe(false);
      expect(next?.enabled).toBe(true);
      expect(model.frameIndexProperty.value).toBe(50);
      next?.pdomClick();
      expect(showsPoint(8)).toBe(true);

      const [header, first, ...rest] = table.toTabSeparated().split("\n");
      expect(header).toBe("Point\tx A (m)\ty A (m)\tx B (m)\ty B (m)");
      expect(first).toBe("1\t0.1000\t-0.1000\t1.0000\t2.0000");
      expect(rest.at(-1)).toBe("8\t0.8000\t-0.8000\t\t");
    } finally {
      table.dispose();
    }
  });

  it("updates table columns and graph span when switching between marking modes", () => {
    const trajectory: VideoClip = { ...clip, markingMode: "trajectory", frameCount: 500 };
    const model = new VideoAnalysisModel([clip, trajectory], { graphQuantities: ["profile", "position"] });
    const table = new DataTableNode(model, names, colors, 600, 120);
    const graph = new MotionGraphNode(model, colors, 500, 120);
    try {
      mark(model, -3, 1);
      model.clipProperty.value = trajectory;
      model.graphQuantityProperty.value = "position";
      model.setFrame(80);
      mark(model, 1, 0);
      model.setFrame(80);
      expect(table.children[1]!.visible).toBe(true);
      expect(table.children[2]!.children).toHaveLength(4);
      expect(graph.fitWindowHandles.every((node) => node.visible)).toBe(true);
      model.clipProperty.value = clip;
      model.graphQuantityProperty.value = "profile";
      expect(table.children[2]!.children).toHaveLength(5);
      expect(table.children[1]!.visible).toBe(false);
      expect(graph.fitWindowHandles.every((node) => !node.visible)).toBe(true);
    } finally {
      table.dispose();
      graph.dispose();
    }
  });

  it("shows every profile mark without a current-frame ring", () => {
    const model = new VideoAnalysisModel(clip);
    mark(model, 0, 0);
    mark(model, 1, 1);
    const node = new TrackMarksNode(model, model.tracks[0]!, colors[0]!, 0.5);
    try {
      const ring = node.children.find((child): child is Circle => child instanceof Circle)!;
      expect(ring.visible).toBe(false);
      model.setFrame(1);
      expect(ring.visible).toBe(false);
      expect(node.children[0]!.opacity).toBe(1);
    } finally {
      node.disposeSubtree();
    }
  });

  it.each([
    ["position", "x", "t", ["m/s<sup>2</sup>", "m/s", "m"]],
    ["velocity", "v", "t", ["m/s<sup>3</sup>", "m/s<sup>2</sup>", "m/s"]],
    ["angle", "θ", "t", ["rad/s<sup>2</sup>", "rad/s", "rad"]],
    ["radius", "r", "t", ["m/s<sup>2</sup>", "m/s", "m"]],
    ["profile", "y", "x", ["1/m", "", "m"]],
  ] as const)(
    "labels the %s equation and quadratic coefficients with their units",
    (quantity, symbol, variable, units) => {
      const model = new VideoAnalysisModel(clip, {
        graphQuantities: ["position", "velocity", "angle", "radius", "profile"],
      });
      model.graphQuantityProperty.value = quantity;
      model.fitKindProperty.value = "quadratic";
      for (let i = 0; i < 8; i++) {
        mark(model, 0.1 * i, 0.005 * i * i);
      }
      const panel = new DataPanel(model, names, colors, 900);
      try {
        const text = descendants(panel).filter((node): node is RichText => node instanceof RichText);
        expect(
          text.some((node) => node.string === `Fit: ${symbol} = A ${variable}<sup>2</sup> + B ${variable} + C`),
        ).toBe(true);
        const readout = text.find((node) => node.string.startsWith("A: A = "))!.string;
        const parameters = readout.slice(3).split(" (")[0]!.split(",  ");
        expect(parameters).toHaveLength(3);
        for (const [i, unit] of units.entries()) {
          expect(parameters[i]!.endsWith(` ${unit}`)).toBe(true);
        }
      } finally {
        panel.disposeSubtree();
      }
    },
  );

  it("hides frame advance and changes the hint when a clip switches to profile mode", () => {
    const trajectory: VideoClip = { ...clip, markingMode: "trajectory" };
    const model = new VideoAnalysisModel([trajectory, clip]);
    const panel = new MarkingPanel(model, names, colors);
    const marking = VideoAnalysisStrings.getInstance().getMarking();
    try {
      const advance = descendants(panel).find(
        (node): node is Text => node instanceof Text && node.string === marking.advanceStringProperty.value,
      )!;
      const stepRow = advance.parents[0]!;
      expect(stepRow.visible).toBe(true);
      model.clipProperty.value = clip;
      expect(stepRow.visible).toBe(false);
      expect(
        descendants(panel).some(
          (node) => node instanceof Text && node.string === marking.profileHintStringProperty.value,
        ),
      ).toBe(true);
      model.clipProperty.value = trajectory;
      expect(stepRow.visible).toBe(true);
      expect(
        descendants(panel).some((node) => node instanceof Text && node.string === marking.hintStringProperty.value),
      ).toBe(true);
    } finally {
      panel.disposeSubtree();
    }
  });
});

it("restarts playback when the transport Play button is pressed on the last frame", () => {
  const model = new VideoAnalysisModel(clip);
  const transport = new VideoTransportNode(model, colors);
  try {
    const play = descendants(transport).find((node): node is PlayPauseButton => node instanceof PlayPauseButton);
    model.setFrame(model.lastFrameIndex);
    expect(play).toBeDefined();
    play?.pdomClick();
    expect(model.frameIndexProperty.value).toBe(0);
    expect(model.isPlayingProperty.value).toBe(true);
    model.step(1 / clip.fileFrameRate);
    expect(model.frameIndexProperty.value).toBe(1);
  } finally {
    transport.dispose();
  }
});
