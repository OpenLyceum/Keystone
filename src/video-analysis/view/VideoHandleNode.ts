/**
 * VideoHandleNode.ts
 *
 * A round, draggable handle drawn over the video (axis origin, scale ends, ruler ends). Its
 * parent is the video content layer, whose coordinates are clip pixels, so the handle's
 * position Property is in clip pixels too. Sizes are given in on-screen pixels and divided by
 * the content scale so handles look the same on every clip.
 *
 * Mouse, touch and keyboard all drag it (RichDragListener), as ACCESSIBILITY.md requires.
 */
import type { TReadOnlyProperty } from "scenerystack/axon";
import type { Bounds2, Vector2, Vector2Property } from "scenerystack/dot";
import { Circle, type Color, Node, type NodeOptions, RichDragListener } from "scenerystack/scenery";
import VideoAnalysisColors from "../VideoAnalysisColors.js";
import { HANDLE_RADIUS, KEYBOARD_DRAG_DELTA, KEYBOARD_SHIFT_DRAG_DELTA } from "../VideoAnalysisConstants.js";

export type VideoHandleNodeOptions = {
  /** Clip-pixels per on-screen pixel inverse: on-screen size = clip size × contentScale. */
  readonly contentScale: number;
  readonly dragBoundsProperty: TReadOnlyProperty<Bounds2>;
  readonly color: TReadOnlyProperty<Color> | string;
  readonly accessibleName: TReadOnlyProperty<string>;
  readonly accessibleHelpText?: TReadOnlyProperty<string>;
  /** Called on every drag step, for handles that move other things with them. */
  readonly onDrag?: () => void;
} & Pick<NodeOptions, "visibleProperty">;

/** Longest press, ms, and farthest slip, page px, that still count as a click rather than a drag. */
const TAP_MAX_DURATION_MS = 300;
const TAP_MAX_TRAVEL = 3;

export class VideoHandleNode extends Node {
  /**
   * Called with the global point of a press released without dragging, so a handle does not
   * swallow a click meant for what lies under it. The handle stays where it was. Dropped on
   * dispose, so a disposed handle never keeps the owner of the callback alive.
   */
  public onTap: ((globalPoint: Vector2) => void) | null = null;

  private readonly dragListener: RichDragListener;

  public constructor(positionProperty: Vector2Property, options: VideoHandleNodeOptions) {
    const radius = HANDLE_RADIUS / options.contentScale;
    const ring = new Circle(radius, {
      fill: VideoAnalysisColors.videoLabelBackgroundColorProperty,
      stroke: options.color,
      lineWidth: 2 / options.contentScale,
    });
    const dot = new Circle(radius * 0.3, { fill: options.color });

    super({
      children: [ring, dot],
      cursor: "pointer",
      tagName: "div",
      focusable: true,
      accessibleName: options.accessibleName,
      ...(options.accessibleHelpText && { accessibleHelpText: options.accessibleHelpText }),
      ...(options.visibleProperty && { visibleProperty: options.visibleProperty }),
    });
    this.touchArea = ring.localBounds.dilated(radius * 0.6);
    this.mouseArea = ring.localBounds.dilated(radius * 0.2);

    // A quick press may slip a pixel or two; a slower one that moves is a fine adjustment.
    let press: { point: Vector2; position: Vector2; time: number; travel: number } | null = null;

    this.dragListener = new RichDragListener({
      positionProperty,
      dragBoundsProperty: options.dragBoundsProperty,
      ...(options.onDrag && { drag: options.onDrag }),
      dragListenerOptions: {
        start: (event) => {
          press = {
            point: event.pointer.point,
            position: positionProperty.value,
            time: performance.now(),
            travel: 0,
          };
        },
        drag: (event) => {
          if (press) {
            press.travel = Math.max(press.travel, event.pointer.point.distance(press.point));
          }
        },
        end: (_event, listener) => {
          const released = press;
          press = null;
          if (!(released && this.onTap) || listener.interrupted) {
            return;
          }
          const isQuick = performance.now() - released.time <= TAP_MAX_DURATION_MS;
          if (released.travel === 0 || (isQuick && released.travel <= TAP_MAX_TRAVEL)) {
            positionProperty.value = released.position;
            this.onTap(released.point);
          }
        },
      },
      keyboardDragListenerOptions: {
        dragDelta: KEYBOARD_DRAG_DELTA / options.contentScale,
        shiftDragDelta: KEYBOARD_SHIFT_DRAG_DELTA / options.contentScale,
      },
    });
    this.addInputListener(this.dragListener);

    const followPosition = (position: Vector2) => {
      this.translation = position;
    };
    positionProperty.link(followPosition);
    this.disposeEmitter.addListener(() => positionProperty.unlink(followPosition));
  }

  public override dispose(): void {
    this.onTap = null;
    this.dragListener.dispose();
    super.dispose();
  }
}
