/**
 * VideoOverlayNodes.ts
 *
 * The measuring tools drawn over the video: the position axis (draggable origin, rotatable +x
 * arrow), the scale stick that sets metres per pixel, and a free ruler that reads distances.
 * All of them live in the video content layer, whose coordinates are clip pixels; on-screen
 * sizes are divided by `contentScale` so the tools look the same on every clip.
 */

import { DerivedProperty, Multilink, stepTimer, type TReadOnlyProperty } from "scenerystack/axon";
import { type Bounds2, Vector2, Vector2Property } from "scenerystack/dot";
import { LineStyles, Shape } from "scenerystack/kite";
import { StringUtils } from "scenerystack/phetcommon";
import { Line, Node, Path, RichDragListener, Text } from "scenerystack/scenery";
import { ArrowNode, BackgroundNode } from "scenerystack/scenery-phet";
import { VideoAnalysisStrings } from "../i18n/VideoAnalysisStrings.js";
import type { VideoAnalysisModel } from "../model/VideoAnalysisModel.js";
import VideoAnalysisColors from "../VideoAnalysisColors.js";
import { KEYBOARD_DRAG_DELTA, KEYBOARD_SHIFT_DRAG_DELTA } from "../VideoAnalysisConstants.js";
import { VIDEO_FONTS, VIDEO_MARGINS } from "../VideoAnalysisViewConstants.js";
import { formatFixed } from "./formatNumber.js";
import { VideoHandleNode } from "./VideoHandleNode.js";

/** Length of the +x arrow, on-screen px. */
const AXIS_ARROW_LENGTH = 46;

/** Half-length of the end ticks on the scale stick and ruler, on-screen px. */
const END_TICK_HALF_LENGTH = 8;

/** Gap between a stick and its label, on-screen px. */
const LABEL_OFFSET = 14;

/** Clips whose scale is at least this long, m, read lengths in metres rather than centimetres. */
const METRES_FROM_SCALE_LENGTH = 2;

/** A length in the unit that suits the clip's scale: "100.00 m" for a rocket, "20.0 cm" on a bench. */
function createLengthStringProperty(
  model: VideoAnalysisModel,
  lengthProperty: TReadOnlyProperty<number>,
): TReadOnlyProperty<string> {
  const tools = VideoAnalysisStrings.getInstance().getTools();
  return new DerivedProperty(
    [tools.lengthStringProperty, tools.lengthMetersStringProperty, lengthProperty, model.clipProperty],
    (centimetres, metres, length, clip) =>
      clip.calibration.lengthMeters >= METRES_FROM_SCALE_LENGTH
        ? StringUtils.fillIn(metres, { length: formatFixed(length, 2) })
        : StringUtils.fillIn(centimetres, { length: formatFixed(length * 100, 1) }),
  );
}

/** Creates a label with a dark backdrop so it reads on any frame of video. */
function createVideoLabel(stringProperty: TReadOnlyProperty<string>, contentScale: number): BackgroundNode {
  const text = new Text(stringProperty, {
    font: VIDEO_FONTS.emphasis,
    fill: VideoAnalysisColors.videoLabelTextColorProperty,
    maxWidth: 160,
  });
  return new BackgroundNode(text, {
    scale: 1 / contentScale,
    xMargin: VIDEO_MARGINS.overlayX,
    yMargin: VIDEO_MARGINS.overlayY,
    rectangleOptions: { fill: VideoAnalysisColors.videoLabelBackgroundColorProperty, cornerRadius: 3 },
    pickable: false,
  });
}

/** Builds the shape of a stick between two points with perpendicular ticks at both ends. */
function stickShape(start: Vector2, end: Vector2, tickHalfLength: number): Shape {
  const shape = new Shape().moveToPoint(start).lineToPoint(end);
  const delta = end.minus(start);
  if (delta.magnitude > 0) {
    const normal = delta.perpendicular.normalized().timesScalar(tickHalfLength);
    shape.moveToPoint(start.plus(normal)).lineToPoint(start.minus(normal));
    shape.moveToPoint(end.plus(normal)).lineToPoint(end.minus(normal));
  }
  return shape;
}

/**
 * The position axis: a dashed line through a draggable origin, an arrow showing +x, and a
 * handle at the arrow's tip that turns the axis (for inclines and vertical launches).
 */
export class AxisOverlayNode extends Node {
  public readonly originHandle: VideoHandleNode;
  public readonly directionHandle: VideoHandleNode;

  public constructor(model: VideoAnalysisModel, contentScale: number, dragBoundsProperty: TReadOnlyProperty<Bounds2>) {
    const a11y = VideoAnalysisStrings.getInstance().getA11yStrings().controls;
    const tools = VideoAnalysisStrings.getInstance().getTools();
    // Long enough to cross the whole frame from any origin.
    const halfLength = Math.hypot(model.clip.pixelWidth, model.clip.pixelHeight);
    const arrowLength = AXIS_ARROW_LENGTH / contentScale;

    const axisLine = new Line(0, 0, 0, 0, {
      stroke: VideoAnalysisColors.axisColorProperty,
      lineWidth: 1.5 / contentScale,
      lineDash: [8 / contentScale, 5 / contentScale],
      pickable: false,
    });
    const arrow = new ArrowNode(0, 0, arrowLength, 0, {
      fill: VideoAnalysisColors.axisColorProperty,
      stroke: null,
      headWidth: 12 / contentScale,
      headHeight: 10 / contentScale,
      tailWidth: 3 / contentScale,
      pickable: false,
    });
    const arrowLabel = createVideoLabel(tools.positiveStringProperty, contentScale);

    const originHandle = new VideoHandleNode(model.originProperty, {
      contentScale,
      dragBoundsProperty,
      color: VideoAnalysisColors.axisColorProperty,
      accessibleName: a11y.axisOriginStringProperty,
      accessibleHelpText: a11y.axisOriginHelpStringProperty,
    });

    // The direction handle sits at the arrow's tip; dragging it sets the axis angle. While the
    // tip is being dragged the angle must not write back into the tip's own Property (axon
    // forbids re-entrant sets), so the snap back onto the arrow waits for the next tick.
    const tipProperty = new Vector2Property(model.originProperty.value);
    let syncingTip = false;
    let angleFromTip = false;
    let snapPending = false;
    const directionHandle = new VideoHandleNode(tipProperty, {
      contentScale,
      dragBoundsProperty,
      color: VideoAnalysisColors.axisColorProperty,
      accessibleName: a11y.axisDirectionStringProperty,
      accessibleHelpText: a11y.axisDirectionHelpStringProperty,
    });
    tipProperty.lazyLink((tip) => {
      if (syncingTip) {
        return;
      }
      const delta = tip.minus(model.originProperty.value);
      if (delta.magnitude > 1e-6) {
        angleFromTip = true;
        model.axisAngleProperty.value = Math.atan2(-delta.y, delta.x);
        angleFromTip = false;
      }
    });

    super({
      children: [axisLine, arrow, arrowLabel, originHandle, directionHandle],
      visibleProperty: model.axisVisibleProperty,
    });
    this.originHandle = originHandle;
    this.directionHandle = directionHandle;

    const syncTip = () => {
      const angle = model.axisAngleProperty.value;
      const u = new Vector2(Math.cos(angle), -Math.sin(angle));
      syncingTip = true;
      tipProperty.value = model.originProperty.value.plus(u.timesScalar(arrowLength));
      syncingTip = false;
    };

    const multilink = Multilink.multilink([model.originProperty, model.axisAngleProperty], (origin, angle) => {
      const u = new Vector2(Math.cos(angle), -Math.sin(angle));
      const back = origin.minus(u.timesScalar(halfLength));
      const front = origin.plus(u.timesScalar(halfLength));
      axisLine.setLine(back.x, back.y, front.x, front.y);
      const tip = origin.plus(u.timesScalar(arrowLength));
      arrow.setTailAndTip(origin.x, origin.y, tip.x, tip.y);
      arrowLabel.center = origin.plus(u.timesScalar(arrowLength + 22 / contentScale));
      if (angleFromTip) {
        if (!snapPending) {
          snapPending = true;
          stepTimer.runOnNextTick(() => {
            snapPending = false;
            if (!this.isDisposed) {
              syncTip();
            }
          });
        }
      } else {
        syncTip();
      }
    });
    this.disposeEmitter.addListener(() => {
      multilink.dispose();
      // The handles and labels link to the model and to global strings and colours.
      for (const node of [originHandle, directionHandle, arrowLabel, axisLine, arrow]) {
        node.disposeSubtree();
      }
      tipProperty.dispose();
    });
  }
}

/** The calibration stick: two draggable ends whose separation equals the scale length. */
export class ScaleOverlayNode extends Node {
  public readonly startHandle: VideoHandleNode;
  public readonly endHandle: VideoHandleNode;

  public constructor(model: VideoAnalysisModel, contentScale: number, dragBoundsProperty: TReadOnlyProperty<Bounds2>) {
    const a11y = VideoAnalysisStrings.getInstance().getA11yStrings().controls;

    const stick = new Path(null, {
      stroke: VideoAnalysisColors.scaleColorProperty,
      lineWidth: 2.5 / contentScale,
      pickable: false,
    });
    const labelStringProperty = createLengthStringProperty(model, model.scaleLengthProperty);
    const label = createVideoLabel(labelStringProperty, contentScale);

    const handleOptions = {
      contentScale,
      dragBoundsProperty,
      color: VideoAnalysisColors.scaleColorProperty,
      accessibleHelpText: a11y.scaleHelpStringProperty,
    };
    const startHandle = new VideoHandleNode(model.scaleStartProperty, {
      ...handleOptions,
      accessibleName: a11y.scaleStartStringProperty,
    });
    const endHandle = new VideoHandleNode(model.scaleEndProperty, {
      ...handleOptions,
      accessibleName: a11y.scaleEndStringProperty,
    });

    super({ children: [stick, label, startHandle, endHandle], visibleProperty: model.scaleVisibleProperty });
    this.startHandle = startHandle;
    this.endHandle = endHandle;

    const multilink = Multilink.multilink([model.scaleStartProperty, model.scaleEndProperty], (start, end) => {
      stick.shape = stickShape(start, end, END_TICK_HALF_LENGTH / contentScale);
      label.center = start.average(end).plusXY(0, -LABEL_OFFSET / contentScale);
    });
    this.disposeEmitter.addListener(() => {
      multilink.dispose();
      for (const node of [startHandle, endHandle, label, stick]) {
        node.disposeSubtree();
      }
      labelStringProperty.dispose();
    });
  }
}

/** A free ruler: drag either end, or the stick itself, to measure a distance. */
export class RulerOverlayNode extends Node {
  public readonly startHandle: VideoHandleNode;
  public readonly endHandle: VideoHandleNode;
  public readonly body: Path;

  public constructor(model: VideoAnalysisModel, contentScale: number, dragBoundsProperty: TReadOnlyProperty<Bounds2>) {
    const a11y = VideoAnalysisStrings.getInstance().getA11yStrings().controls;

    // The visible stick plus a wide, invisible grab area around it for dragging the whole ruler.
    const stick = new Path(null, {
      stroke: VideoAnalysisColors.rulerColorProperty,
      lineWidth: 2.5 / contentScale,
      pickable: false,
    });
    const body = new Path(null, {
      cursor: "move",
      tagName: "div",
      focusable: true,
      accessibleName: a11y.rulerBodyStringProperty,
      accessibleHelpText: a11y.rulerHelpStringProperty,
    });
    const labelStringProperty = createLengthStringProperty(model, model.rulerLengthProperty);
    const label = createVideoLabel(labelStringProperty, contentScale);

    const handleOptions = {
      contentScale,
      dragBoundsProperty,
      color: VideoAnalysisColors.rulerColorProperty,
      accessibleHelpText: a11y.rulerHelpStringProperty,
    };
    const startHandle = new VideoHandleNode(model.rulerStartProperty, {
      ...handleOptions,
      accessibleName: a11y.rulerStartStringProperty,
    });
    const endHandle = new VideoHandleNode(model.rulerEndProperty, {
      ...handleOptions,
      accessibleName: a11y.rulerEndStringProperty,
    });

    super({ children: [stick, body, label, startHandle, endHandle], visibleProperty: model.rulerVisibleProperty });
    this.startHandle = startHandle;
    this.endHandle = endHandle;
    this.body = body;

    const grabStyles = new LineStyles({ lineWidth: 14 / contentScale, lineCap: "round" });

    // Dragging the body moves a midpoint; both ends follow it, kept inside the drag bounds.
    const midpointProperty = new Vector2Property(model.rulerStartProperty.value.average(model.rulerEndProperty.value));
    let syncingMidpoint = false;
    // Set while the body drag moves the ends: the midpoint is then the Property being notified,
    // so re-centring it must wait for the next tick (axon forbids re-entrant sets).
    let movingFromMidpoint = false;
    let recentrePending = false;
    const recentre = () => {
      syncingMidpoint = true;
      midpointProperty.value = model.rulerStartProperty.value.average(model.rulerEndProperty.value);
      syncingMidpoint = false;
    };
    const bodyDragListener = new RichDragListener({
      positionProperty: midpointProperty,
      keyboardDragListenerOptions: {
        dragDelta: KEYBOARD_DRAG_DELTA / contentScale,
        shiftDragDelta: KEYBOARD_SHIFT_DRAG_DELTA / contentScale,
      },
    });
    body.addInputListener(bodyDragListener);
    midpointProperty.lazyLink((midpoint, oldMidpoint) => {
      if (syncingMidpoint) {
        return;
      }
      const bounds = dragBoundsProperty.value;
      const start = model.rulerStartProperty.value;
      const end = model.rulerEndProperty.value;
      let delta = midpoint.minus(oldMidpoint);
      // Clamp the delta so neither end leaves the video.
      const minX = Math.min(start.x, end.x);
      const maxX = Math.max(start.x, end.x);
      const minY = Math.min(start.y, end.y);
      const maxY = Math.max(start.y, end.y);
      delta = delta.setXY(
        Math.min(Math.max(delta.x, bounds.minX - minX), bounds.maxX - maxX),
        Math.min(Math.max(delta.y, bounds.minY - minY), bounds.maxY - maxY),
      );
      movingFromMidpoint = true;
      model.rulerStartProperty.value = start.plus(delta);
      model.rulerEndProperty.value = end.plus(delta);
      movingFromMidpoint = false;
    });

    const multilink = Multilink.multilink([model.rulerStartProperty, model.rulerEndProperty], (start, end) => {
      const shape = stickShape(start, end, END_TICK_HALF_LENGTH / contentScale);
      stick.shape = shape;
      const grabArea = new Shape().moveToPoint(start).lineToPoint(end).getStrokedShape(grabStyles);
      body.shape = grabArea;
      body.mouseArea = grabArea;
      body.touchArea = grabArea;
      label.center = start.average(end).plusXY(0, -LABEL_OFFSET / contentScale);
      if (!movingFromMidpoint) {
        recentre();
      } else if (!recentrePending) {
        recentrePending = true;
        stepTimer.runOnNextTick(() => {
          recentrePending = false;
          if (!this.isDisposed) {
            recentre();
          }
        });
      }
    });

    this.disposeEmitter.addListener(() => {
      multilink.dispose();
      for (const node of [startHandle, endHandle, label, stick]) {
        node.disposeSubtree();
      }
      labelStringProperty.dispose();
      bodyDragListener.dispose();
      body.dispose();
      midpointProperty.dispose();
    });
  }
}
