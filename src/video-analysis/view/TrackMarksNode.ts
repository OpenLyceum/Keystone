/**
 * TrackMarksNode.ts
 *
 * Draws one track's marked positions over the video as small crosses, and rings the point
 * marked at the current frame. Lives in the video content layer (clip pixels).
 */
import { Multilink, type TReadOnlyProperty } from "scenerystack/axon";
import { Shape } from "scenerystack/kite";
import { Circle, type Color, Node, Path } from "scenerystack/scenery";
import type { Track } from "../model/Track.js";
import type { VideoAnalysisModel } from "../model/VideoAnalysisModel.js";
import { MARK_RADIUS } from "../VideoAnalysisConstants.js";

export class TrackMarksNode extends Node {
  public constructor(
    model: VideoAnalysisModel,
    track: Track,
    colorProperty: TReadOnlyProperty<Color>,
    contentScale: number,
  ) {
    const radius = MARK_RADIUS / contentScale;
    const crosses = new Path(null, { stroke: colorProperty, lineWidth: 2 / contentScale });
    const currentRing = new Circle(radius * 2.2, {
      stroke: colorProperty,
      lineWidth: 2 / contentScale,
      visible: false,
    });

    super({ children: [crosses, currentRing], pickable: false });

    const multilink = Multilink.multilink(
      [track.versionProperty, model.frameIndexProperty, model.clipProperty],
      (_version, frameIndex) => {
        const shape = new Shape();
        for (const point of track.getSortedPoints()) {
          const { x, y } = point.pixel;
          shape.moveTo(x - radius, y - radius).lineTo(x + radius, y + radius);
          shape.moveTo(x - radius, y + radius).lineTo(x + radius, y - radius);
        }
        crosses.shape = shape;
        const current = model.isProfileMode ? null : track.getPoint(frameIndex);
        currentRing.visible = current !== null;
        if (current) {
          currentRing.center = current;
        }
      },
    );
    this.disposeEmitter.addListener(() => multilink.dispose());
  }
}
