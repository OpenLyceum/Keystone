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

export class VideoHandleNode extends Node {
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

    this.dragListener = new RichDragListener({
      positionProperty,
      dragBoundsProperty: options.dragBoundsProperty,
      ...(options.onDrag && { drag: options.onDrag }),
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
    this.dragListener.dispose();
    super.dispose();
  }
}
