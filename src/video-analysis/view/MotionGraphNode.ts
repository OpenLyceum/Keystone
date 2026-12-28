/**
 * MotionGraphNode.ts
 *
 * Graph of the marked motion against time, one colour per track: position, or velocity from
 * finite differences of the marks. Each track's best fit (line, parabola or sinusoid, as chosen
 * in the data panel) is drawn over its points. The time axis spans the whole clip so the
 * vertical cursor always shows where the current frame is; the value axis fits the data.
 * The frame timer's interval is shaded. Clicking the plot jumps to the nearest frame.
 *
 * Two handles bound the fit window: only points between them count toward the fit. Points
 * outside are dimmed and the excluded part of the graph is greyed. The handles drag with a
 * pointer and step one frame per arrow key (ten with Shift; Home/End jump to the clip's ends).
 */

import { DerivedProperty, Multilink, type TReadOnlyProperty } from "scenerystack/axon";
import {
  ChartRectangle,
  ChartTransform,
  GridLineSet,
  LinePlot,
  ScatterPlot,
  TickLabelSet,
  TickMarkSet,
} from "scenerystack/bamboo";
import { Bounds2, Range, roundSymmetric, Vector2 } from "scenerystack/dot";
import { Orientation } from "scenerystack/phet-core";
import {
  type Color,
  DragListener,
  KeyboardListener,
  Line,
  Node,
  Rectangle,
  type SceneryEvent,
  Text,
} from "scenerystack/scenery";
import { VideoAnalysisStrings } from "../i18n/VideoAnalysisStrings.js";
import type { VideoAnalysisModel } from "../model/VideoAnalysisModel.js";
import VideoAnalysisColors from "../VideoAnalysisColors.js";
import { FIT_CURVE_SAMPLES, LARGE_FRAME_STEP } from "../VideoAnalysisConstants.js";
import { VIDEO_FONTS } from "../VideoAnalysisViewConstants.js";
import { formatTrimmed } from "./formatNumber.js";
import { niceSpacing } from "./niceSpacing.js";

/** Smallest value span the graph shows (m or m/s): small enough for millimetre motion, large enough that a few nearly equal points are not blown up into noise. */
const MIN_VALUE_SPAN = 0.002;

const TICK_FONT = VIDEO_FONTS.caption;

/** Gap between the plot's left edge and the horizontal axis label, px: half a wide tick label. */
const AXIS_LABEL_CLEARANCE = 18;

/** Room for the horizontal axis label in the gutter left of that gap, px. */
const AXIS_LABEL_MAX_WIDTH = 34;

/** Fit-window handle: grab-tab width and height, and the pointer area's half-width, px. */
const HANDLE_TAB_WIDTH = 10;
const HANDLE_TAB_HEIGHT = 14;
const HANDLE_HIT_HALF_WIDTH = 8;

/** Opacity of points outside the fit window. */
const EXCLUDED_POINT_OPACITY = 0.3;

/**
 * One edge of the fit window: a vertical line with a grab tab at the top, draggable along the
 * time axis and steppable from the keyboard.
 */
class FitWindowHandle extends Node {
  public constructor(
    model: VideoAnalysisModel,
    edge: "start" | "end",
    chartTransform: ChartTransform,
    viewHeight: number,
    accessibleName: TReadOnlyProperty<string>,
    accessibleHelpText: TReadOnlyProperty<string>,
  ) {
    const line = new Line(0, 0, 0, viewHeight, {
      stroke: VideoAnalysisColors.fitWindowColorProperty,
      lineWidth: 2,
    });
    const tab = new Rectangle(-HANDLE_TAB_WIDTH / 2, 0, HANDLE_TAB_WIDTH, HANDLE_TAB_HEIGHT, {
      fill: VideoAnalysisColors.fitWindowColorProperty,
      cornerRadius: 2,
    });
    super({
      children: [line, tab],
      cursor: "ew-resize",
      tagName: "div",
      focusable: true,
      accessibleName,
      accessibleHelpText,
    });
    const hitArea = new Bounds2(-HANDLE_HIT_HALF_WIDTH, 0, HANDLE_HIT_HALF_WIDTH, viewHeight);
    this.mouseArea = hitArea;
    this.touchArea = hitArea;

    const property = edge === "start" ? model.fitStartFrameProperty : model.fitEndFrameProperty;
    const frameFromPointer = (event: SceneryEvent) => {
      const x = this.globalToParentPoint(event.pointer.point).x;
      return model.timeToFrame(chartTransform.viewToModelX(x));
    };
    const dragListener = new DragListener({
      drag: (event) => model.setFitWindowEdge(edge, frameFromPointer(event)),
    });
    this.addInputListener(dragListener);
    const keyboardListener = new KeyboardListener({
      keys: ["arrowLeft", "arrowRight", "shift+arrowLeft", "shift+arrowRight", "home", "end"],
      fire: (_event, keysPressed) => {
        if (keysPressed === "home") {
          model.setFitWindowEdge(edge, 0);
        } else if (keysPressed === "end") {
          model.setFitWindowEdge(edge, model.lastFrameIndex);
        } else {
          const size = keysPressed.startsWith("shift") ? LARGE_FRAME_STEP : 1;
          model.setFitWindowEdge(edge, property.value + (keysPressed.endsWith("Left") ? -size : size));
        }
      },
    });
    this.addInputListener(keyboardListener);

    const follow = () => {
      // Clamped to the plot: in a y–x profile the handles are hidden, and a time far outside the
      // metre-scaled axis would otherwise sit thousands of pixels away.
      const x = chartTransform.modelToViewX(model.frameToTime(property.value));
      this.x = Math.min(Math.max(x, 0), chartTransform.viewWidth);
    };
    property.link(follow);
    chartTransform.changedEmitter.addListener(follow);
    this.disposeEmitter.addListener(() => {
      property.unlink(follow);
      chartTransform.changedEmitter.removeListener(follow);
      dragListener.dispose();
      keyboardListener.dispose();
    });
  }
}

type SpacedSet = { getSpacing(): number; setSpacing(spacing: number): void };

/**
 * Changes an axis range and its tick/grid spacing without ever pairing a wide range with a fine
 * spacing. Each set rebuilds on both changes, so applying a new range of 1000 while the spacing is
 * still 0.001 would create a million labels (overflowing the stack inside Node.setChildren and
 * leaving the track's version Property stuck mid-notification). A coarser spacing goes first,
 * a finer one after the range.
 */
function setRangeAndSpacing(setRange: () => void, sets: readonly SpacedSet[], spacing: number): void {
  for (const set of sets) {
    if (spacing > set.getSpacing()) {
      set.setSpacing(spacing);
    }
  }
  setRange();
  for (const set of sets) {
    set.setSpacing(spacing);
  }
}

export class MotionGraphNode extends Node {
  /** Fit-window handles (start, end), for the screen's traversal order. */
  public readonly fitWindowHandles: readonly Node[];

  private readonly disposeMotionGraphNode: () => void;

  public constructor(
    model: VideoAnalysisModel,
    trackColors: readonly TReadOnlyProperty<Color>[],
    viewWidth: number,
    viewHeight: number,
  ) {
    // Hidden parts (fit-window handles in a profile graph) must not stretch the layout.
    super({ excludeInvisibleChildrenFromBounds: true });
    const strings = VideoAnalysisStrings.getInstance().getData();
    const a11y = VideoAnalysisStrings.getInstance().getA11yStrings().controls;

    const clipTimeRange = () => new Range(model.frameToTime(0), model.frameToTime(model.lastFrameIndex));
    let horizontalRange = clipTimeRange();
    const chartTransform = new ChartTransform({
      viewWidth,
      viewHeight,
      modelXRange: horizontalRange,
      modelYRange: new Range(-0.5, 0.5),
    });

    const chartRectangle = new ChartRectangle(chartTransform, {
      fill: VideoAnalysisColors.graphBackgroundColorProperty,
      stroke: VideoAnalysisColors.panelBorderColorProperty,
      cursor: model.graphUsesTime ? "pointer" : null,
    });

    const timeSpacing = niceSpacing(horizontalRange.getLength(), 6);
    const gridStroke = { stroke: VideoAnalysisColors.graphGridColorProperty, lineWidth: 0.75 };
    const timeGrid = new GridLineSet(chartTransform, Orientation.HORIZONTAL, timeSpacing, gridStroke);
    const positionGrid = new GridLineSet(chartTransform, Orientation.VERTICAL, 0.1, gridStroke);

    const tickTextOptions = { font: TICK_FONT, fill: VideoAnalysisColors.textColorProperty };
    const timeTicks = new TickMarkSet(chartTransform, Orientation.HORIZONTAL, timeSpacing, {
      edge: "min",
      stroke: VideoAnalysisColors.textColorProperty,
    });
    const timeLabels = new TickLabelSet(chartTransform, Orientation.HORIZONTAL, timeSpacing, {
      edge: "min",
      createLabel: (value: number) => new Text(formatTrimmed(value), tickTextOptions),
    });
    // Labels are cached per value, so format without a spacing-dependent decimal count.
    const positionLabels = new TickLabelSet(chartTransform, Orientation.VERTICAL, 0.1, {
      edge: "min",
      createLabel: (value: number) => new Text(formatTrimmed(value), tickTextOptions),
    });

    // Interval-timer shading and the current-frame cursor.
    const intervalBand = new Rectangle(0, 0, 0, viewHeight, {
      fill: VideoAnalysisColors.intervalColorProperty,
      opacity: 0.25,
      pickable: false,
    });
    const cursor = new Line(0, 0, 0, viewHeight, {
      stroke: VideoAnalysisColors.currentFrameColorProperty,
      lineWidth: 1,
      lineDash: [4, 3],
      pickable: false,
    });

    // Points outside the fit window, dimmed, and the greyed parts of the graph they sit in.
    const excludedPlots = model.tracks.map(
      (track) =>
        new ScatterPlot(chartTransform, [], {
          fill: trackColors[track.index] ?? VideoAnalysisColors.trackAColorProperty,
          radius: 2.5,
          opacity: EXCLUDED_POINT_OPACITY,
        }),
    );
    const excludedBefore = new Rectangle(0, 0, 0, viewHeight, {
      fill: VideoAnalysisColors.fitExcludedColorProperty,
      pickable: false,
    });
    const excludedAfter = new Rectangle(0, 0, 0, viewHeight, {
      fill: VideoAnalysisColors.fitExcludedColorProperty,
      pickable: false,
    });
    const scatterPlots = model.tracks.map(
      (track) =>
        new ScatterPlot(chartTransform, [], {
          fill: trackColors[track.index] ?? VideoAnalysisColors.trackAColorProperty,
          radius: 2.5,
        }),
    );
    const fitPlots = model.tracks.map(
      (track) =>
        new LinePlot(chartTransform, [], {
          stroke: trackColors[track.index] ?? VideoAnalysisColors.trackAColorProperty,
          lineWidth: 1.5,
        }),
    );
    const plotLayer = new Node({
      children: [excludedBefore, excludedAfter, intervalBand, ...fitPlots, ...excludedPlots, ...scatterPlots, cursor],
      clipArea: chartRectangle.getShape(),
      pickable: false,
    });

    const horizontalAxisStringProperty = new DerivedProperty(
      [model.graphQuantityProperty, strings.timeAxisStringProperty, strings.profileXAxisStringProperty],
      (_quantity, time, profile) => (model.graphUsesTime ? time : profile),
    );
    const timeAxisLabel = new Text(horizontalAxisStringProperty, {
      ...tickTextOptions,
      maxWidth: AXIS_LABEL_MAX_WIDTH,
    });
    const valueAxisStringProperty = new DerivedProperty(
      [
        model.graphQuantityProperty,
        strings.positionAxisStringProperty,
        strings.velocityAxisStringProperty,
        strings.angleAxisStringProperty,
        strings.angularVelocityAxisStringProperty,
        strings.radiusAxisStringProperty,
        strings.profileYAxisStringProperty,
      ],
      (quantity, position, velocity, angle, angularVelocity, radius, profile) =>
        ({ position, velocity, angle, angularVelocity, radius, profile })[quantity],
    );
    const positionAxisLabel = new Text(valueAxisStringProperty, {
      ...tickTextOptions,
      rotation: -Math.PI / 2,
      maxWidth: viewHeight,
    });
    const noDataText = new Text(strings.noDataStringProperty, {
      font: VIDEO_FONTS.small,
      fill: VideoAnalysisColors.hintTextColorProperty,
      maxWidth: viewWidth * 0.8,
      center: new Vector2(viewWidth / 2, viewHeight / 2),
      pickable: false,
    });

    const startHandle = new FitWindowHandle(
      model,
      "start",
      chartTransform,
      viewHeight,
      a11y.fitStartStringProperty,
      a11y.fitWindowHelpStringProperty,
    );
    const endHandle = new FitWindowHandle(
      model,
      "end",
      chartTransform,
      viewHeight,
      a11y.fitEndStringProperty,
      a11y.fitWindowHelpStringProperty,
    );
    this.fitWindowHandles = [startHandle, endHandle];

    this.children = [
      chartRectangle,
      timeGrid,
      positionGrid,
      plotLayer,
      timeTicks,
      timeLabels,
      positionLabels,
      noDataText,
      timeAxisLabel,
      positionAxisLabel,
      startHandle,
      endHandle,
    ];
    // Left of the first tick label and level with it: a tick can fall anywhere along the plot,
    // including its right end, but none falls out here.
    const layoutHorizontalLabel = () => {
      timeAxisLabel.right = -AXIS_LABEL_CLEARANCE;
      timeAxisLabel.top = viewHeight + 2;
    };
    timeAxisLabel.boundsProperty.link(layoutHorizontalLabel);
    const layoutPositionLabel = () => {
      positionAxisLabel.right = Math.min(positionLabels.left, 0) - 4;
      positionAxisLabel.centerY = viewHeight / 2;
    };

    // Click (or drag) on the plot to jump to the nearest frame.
    chartRectangle.addInputListener({
      down: (event) => {
        if (!(model.graphUsesTime && event.canStartPress())) {
          return;
        }
        const local = chartRectangle.globalToLocalPoint(event.pointer.point);
        model.isPlayingProperty.value = false;
        model.setFrame(model.timeToFrame(chartTransform.viewToModelX(local.x)));
      },
    });

    const updateCursor = () => {
      const usesTime = model.graphUsesTime;
      cursor.visible = usesTime;
      const x = chartTransform.modelToViewX(model.timeProperty.value);
      cursor.setLine(x, 0, x, viewHeight);
      const start = model.intervalStartProperty.value;
      const end = model.intervalEndProperty.value;
      intervalBand.visible = usesTime && start !== null && end !== null;
      if (usesTime && start !== null && end !== null) {
        const x1 = chartTransform.modelToViewX(model.frameToTime(start));
        const x2 = chartTransform.modelToViewX(model.frameToTime(end));
        intervalBand.setRect(Math.min(x1, x2), 0, Math.max(Math.abs(x2 - x1), 1), viewHeight);
      }
    };

    const updateHorizontalRange = (abscissas: number[]) => {
      horizontalRange = clipTimeRange();
      if (!model.graphUsesTime) {
        horizontalRange = new Range(-0.5, 0.5);
        if (abscissas.length > 0) {
          const min = Math.min(...abscissas);
          const max = Math.max(...abscissas);
          const margin = Math.max(max - min, MIN_VALUE_SPAN) * 0.15;
          horizontalRange = new Range(min - margin, max + margin);
        }
      }
      const range = horizontalRange;
      setRangeAndSpacing(
        () => chartTransform.setModelXRange(range),
        [timeGrid, timeTicks, timeLabels],
        niceSpacing(range.getLength(), 6),
      );
    };

    const updateData = () => {
      const allPoints = model.tracks.map((track) => model.getGraphPoints(track));
      const fitPoints = model.tracks.map((track) => model.getFitGraphPoints(track, allPoints[track.index]));
      const usesTime = model.graphUsesTime;
      const excludedPoints = allPoints.map((points) =>
        usesTime ? points.filter((point) => !model.isInFitWindow(point.abscissa)) : [],
      );
      updateHorizontalRange(allPoints.flat().map((point) => point.abscissa));
      chartRectangle.cursor = usesTime ? "pointer" : null;
      startHandle.visible = usesTime;
      endHandle.visible = usesTime;
      excludedBefore.visible = usesTime;
      excludedAfter.visible = usesTime;
      updateCursor();
      const values = [...fitPoints.flat(), ...excludedPoints.flat()].map((point) => point.value);
      let minValue = values.length > 0 ? Math.min(...values) : -0.5;
      let maxValue = values.length > 0 ? Math.max(...values) : 0.5;
      const span = Math.max(maxValue - minValue, MIN_VALUE_SPAN);
      const middle = (minValue + maxValue) / 2;
      minValue = middle - span * 0.65;
      maxValue = middle + span * 0.65;
      // About one value tick per 20 px of height, so a short graph (several tracks) stays legible.
      const valueSpacing = niceSpacing(maxValue - minValue, Math.max(2, roundSymmetric(viewHeight / 20)));
      const valueRange = new Range(minValue, maxValue);
      setRangeAndSpacing(() => chartTransform.setModelYRange(valueRange), [positionGrid, positionLabels], valueSpacing);

      const window = model.fitTimeRange;
      excludedBefore.setRect(0, 0, Math.max(chartTransform.modelToViewX(window.min), 0), viewHeight);
      const afterX = Math.min(chartTransform.modelToViewX(window.max), viewWidth);
      excludedAfter.setRect(afterX, 0, Math.max(viewWidth - afterX, 0), viewHeight);

      for (const track of model.tracks) {
        const fitted = fitPoints[track.index] ?? [];
        const toVector = (point: { abscissa: number; value: number }) => new Vector2(point.abscissa, point.value);
        scatterPlots[track.index]?.setDataSet(fitted.map(toVector));
        excludedPlots[track.index]?.setDataSet((excludedPoints[track.index] ?? []).map(toVector));
        const fit = model.fitProperties[track.index]?.value ?? null;
        const curve: Vector2[] = [];
        if (fit && fitted.length > 1) {
          // Draw the fit only across the points it was fitted to, like a lab-software curve fit:
          // extrapolating a parabola over the whole clip would suggest data that is not there.
          const abscissas = fitted.map((p) => p.abscissa);
          const fitSpan = new Range(Math.min(...abscissas), Math.max(...abscissas));
          for (let i = 0; i <= FIT_CURVE_SAMPLES; i++) {
            const x = fitSpan.min + (fitSpan.getLength() * i) / FIT_CURVE_SAMPLES;
            curve.push(new Vector2(x, fit.evaluate(x)));
          }
        }
        fitPlots[track.index]?.setDataSet(curve);
      }
      noDataText.visible = values.length === 0;
      layoutPositionLabel();
    };
    model.samplesVersionProperty.link(updateData);
    model.graphQuantityProperty.lazyLink(updateData);
    const fitListeners = model.fitProperties.map((fitProperty) => {
      fitProperty.lazyLink(updateData);
      return fitProperty;
    });
    // With no tracks there are no fit Properties, but the greyed regions still follow the window.
    const windowMultilink = Multilink.lazyMultilink([model.fitStartFrameProperty, model.fitEndFrameProperty], () =>
      updateData(),
    );

    model.clipProperty.lazyLink(updateData);
    const cursorMultilink = Multilink.multilink(
      [model.timeProperty, model.intervalStartProperty, model.intervalEndProperty],
      updateCursor,
    );

    this.disposeMotionGraphNode = () => {
      model.samplesVersionProperty.unlink(updateData);
      for (const fitProperty of fitListeners) {
        fitProperty.unlink(updateData);
      }
      model.clipProperty.unlink(updateData);
      model.graphQuantityProperty.unlink(updateData);
      timeAxisLabel.boundsProperty.unlink(layoutHorizontalLabel);
      horizontalAxisStringProperty.dispose();
      windowMultilink.dispose();
      for (const child of this.children) {
        child.disposeSubtree();
      }
      valueAxisStringProperty.dispose();
      cursorMultilink.dispose();
      chartTransform.dispose();
    };
  }

  public override dispose(): void {
    this.disposeMotionGraphNode();
    super.dispose();
  }
}
