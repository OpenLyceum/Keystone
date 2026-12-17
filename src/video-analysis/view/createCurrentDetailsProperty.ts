/**
 * createCurrentDetailsProperty.ts
 *
 * Live "current details" for a screen summary: the frame (numbered like the video's counter),
 * its real time, and how many points are marked. Shared by the three screen summaries.
 */
import { DerivedProperty, type TReadOnlyProperty } from "scenerystack/axon";
import { StringUtils } from "scenerystack/phetcommon";
import { VideoAnalysisStrings } from "../i18n/VideoAnalysisStrings.js";
import type { VideoAnalysisModel } from "../model/VideoAnalysisModel.js";
import { formatFixed, formatSignedInteger } from "./formatNumber.js";

export function createCurrentDetailsProperty(model: VideoAnalysisModel): TReadOnlyProperty<string> {
  const patternProperty = VideoAnalysisStrings.getInstance().getA11yStrings().currentDetailsStringProperty;
  return DerivedProperty.deriveAny(
    [patternProperty, model.frameNumberProperty, model.timeProperty, model.samplesVersionProperty],
    () =>
      StringUtils.fillIn(patternProperty.value, {
        frame: formatSignedInteger(model.frameNumberProperty.value),
        time: formatFixed(model.timeProperty.value, 4),
        points: model.tracks.reduce((sum, track) => sum + track.count, 0),
      }),
  );
}
