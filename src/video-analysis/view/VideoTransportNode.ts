/**
 * VideoTransportNode.ts
 *
 * Playback controls under the video: play/pause and single-frame step buttons with a
 * Normal/Slow speed choice, a frame slider with a timeline that shows where points are marked
 * and where the frame timer starts and ends, and a readout of the frame number (numbered like
 * the counter burned into the video) and the real time it corresponds to.
 */

import { DerivedProperty, Multilink, type TReadOnlyProperty } from "scenerystack/axon";
import { Dimension2, roundSymmetric } from "scenerystack/dot";
import { Shape } from "scenerystack/kite";
import { StringUtils } from "scenerystack/phetcommon";
import { type Color, HBox, Node, Path, Rectangle, Text, VBox } from "scenerystack/scenery";
import { TimeControlNode } from "scenerystack/scenery-phet";
import { Slider } from "scenerystack/sun";
import { VideoAnalysisStrings } from "../i18n/VideoAnalysisStrings.js";
import type { VideoAnalysisModel } from "../model/VideoAnalysisModel.js";
import {
  FLAT_PLAY_PAUSE_STEP_BUTTON_OPTIONS,
  TIME_CONTROL_SPEED_RADIO_OPTIONS,
} from "../VideoAnalysisButtonOptions.js";
import VideoAnalysisColors from "../VideoAnalysisColors.js";
import { VIDEO_FONTS, VIDEO_SPACING } from "../VideoAnalysisViewConstants.js";
import { formatFixed, formatSignedInteger } from "./formatNumber.js";

/** Length of the frame slider's track, px. */
const SLIDER_TRACK_WIDTH = 270;

/** Height of the timeline strip under the slider, px. */
const TIMELINE_HEIGHT = 8;

/** Width of the readout column, px. */
const READOUT_WIDTH = 130;

export class VideoTransportNode extends Node {
  /** Interactive children in traversal order. */
  public readonly traversalNodes: Node[];

  private readonly disposeVideoTransportNode: () => void;

  public constructor(model: VideoAnalysisModel, trackColors: readonly TReadOnlyProperty<Color>[]) {
    super();

    const videoStrings = VideoAnalysisStrings.getInstance().getVideo();
    const a11yStrings = VideoAnalysisStrings.getInstance().getA11yStrings();
    const a11y = a11yStrings.controls;
    const responses = a11yStrings.responses;
    const font = VIDEO_FONTS.panel;

    // ── Play / pause / step ─────────────────────────────────────────────────────
    const timeControlNode = new TimeControlNode(model.isPlayingProperty, {
      timeSpeedProperty: model.timeSpeedProperty,
      ...TIME_CONTROL_SPEED_RADIO_OPTIONS,
      speedRadioButtonGroupOptions: {
        ...TIME_CONTROL_SPEED_RADIO_OPTIONS.speedRadioButtonGroupOptions,
        labelOptions: { fill: VideoAnalysisColors.textColorProperty, font: VIDEO_FONTS.small },
      },
      playPauseStepButtonOptions: {
        ...FLAT_PLAY_PAUSE_STEP_BUTTON_OPTIONS,
        includeStepBackwardButton: true,
        playPauseButtonOptions: { ...FLAT_PLAY_PAUSE_STEP_BUTTON_OPTIONS.playPauseButtonOptions, radius: 18 },
        stepForwardButtonOptions: {
          ...FLAT_PLAY_PAUSE_STEP_BUTTON_OPTIONS.stepForwardButtonOptions,
          radius: 13,
          listener: () => model.stepFrames(1),
        },
        stepBackwardButtonOptions: {
          ...FLAT_PLAY_PAUSE_STEP_BUTTON_OPTIONS.stepBackwardButtonOptions,
          radius: 13,
          listener: () => model.stepFrames(-1),
          // SceneryStack names both step buttons "Step Forward", through innerContent.
          innerContent: a11y.stepBackwardStringProperty,
        },
      },
      flowBoxSpacing: VIDEO_SPACING.playback,
    });

    // ── Frame slider + timeline ─────────────────────────────────────────────────
    // One slider for every clip: it follows the frame Property's range, which applyClip()
    // narrows after rewinding. (Slider, unlike HSlider, accepts a range Property; it defaults
    // to horizontal.) Rebuilding it per clip leaked each old slider's thumb, track and
    // highlight. It lives in a holder so the screen's traversal order stays valid.
    const frameSlider = new Slider(model.frameIndexProperty, model.frameIndexProperty.rangeProperty, {
      trackSize: new Dimension2(SLIDER_TRACK_WIDTH, 4),
      thumbSize: new Dimension2(14, 24),
      trackFillEnabled: VideoAnalysisColors.textColorProperty,
      constrainValue: (value: number) => roundSymmetric(value),
      keyboardStep: 1,
      shiftKeyboardStep: 1,
      pageKeyboardStep: 10,
      startDrag: () => {
        model.isPlayingProperty.value = false;
      },
      accessibleName: a11y.frameSliderStringProperty,
      accessibleHelpText: a11y.frameSliderHelpStringProperty,
      // The value is the file frame; say the video's own counter number instead, as on screen.
      pdomCreateAriaValueText: (frameIndex: number) =>
        StringUtils.fillIn(responses.frameSliderStringProperty.value, {
          frame: formatSignedInteger(frameIndex - model.clip.zeroFrameIndex),
          time: formatFixed(model.frameToTime(frameIndex), 4),
        }),
      pdomDependencies: [responses.frameSliderStringProperty, model.clipProperty],
    });
    const sliderHolder = new Node({ children: [frameSlider] });

    const frameToX = (frameIndex: number) => (frameIndex / Math.max(model.lastFrameIndex, 1)) * SLIDER_TRACK_WIDTH;
    const timelineBar = new Rectangle(0, 0, SLIDER_TRACK_WIDTH, TIMELINE_HEIGHT, {
      fill: VideoAnalysisColors.timelineColorProperty,
      cornerRadius: 2,
    });
    const trackTicks = model.tracks.map(
      (track) =>
        new Path(null, {
          stroke: trackColors[track.index] ?? VideoAnalysisColors.trackAColorProperty,
          lineWidth: 1.5,
        }),
    );
    const intervalPath = new Path(null, { fill: VideoAnalysisColors.intervalColorProperty });
    const timeline = new Node({ children: [timelineBar, ...trackTicks, intervalPath], pickable: false });

    const tickListeners = model.tracks.map((track, i) => {
      const listener = () => {
        const shape = new Shape();
        for (const point of track.getSortedPoints()) {
          const x = frameToX(point.frameIndex);
          shape.moveTo(x, 1).lineTo(x, TIMELINE_HEIGHT - 1);
        }
        const tickPath = trackTicks[i];
        if (tickPath) {
          tickPath.shape = shape;
        }
      };
      track.versionProperty.link(listener);
      return { track, listener };
    });

    const intervalMultilink = Multilink.multilink(
      [model.intervalStartProperty, model.intervalEndProperty],
      (start, end) => {
        const shape = new Shape();
        // Downward triangles above the bar mark the timer's start and end frames.
        for (const frame of [start, end]) {
          if (frame !== null) {
            const x = frameToX(frame);
            shape
              .moveTo(x - 4, -6)
              .lineTo(x + 4, -6)
              .lineTo(x, 0)
              .close();
          }
        }
        if (start !== null && end !== null) {
          shape.rect(
            Math.min(frameToX(start), frameToX(end)),
            TIMELINE_HEIGHT + 1,
            Math.abs(frameToX(end) - frameToX(start)),
            2,
          );
        }
        intervalPath.shape = shape.bounds.isFinite() ? shape : null;
      },
    );

    const sliderColumn = new Node({ children: [sliderHolder, timeline] });
    timeline.x = sliderHolder.x;
    timeline.top = sliderHolder.bottom + 4;

    // ── Readouts ────────────────────────────────────────────────────────────────
    const frameStringProperty = new DerivedProperty(
      [videoStrings.frameStringProperty, model.frameNumberProperty],
      (pattern, frameNumber) => StringUtils.fillIn(pattern, { frame: formatSignedInteger(frameNumber) }),
    );
    const timeStringProperty = new DerivedProperty(
      [videoStrings.timeStringProperty, model.timeProperty],
      (pattern, time) => StringUtils.fillIn(pattern, { time: formatFixed(time, 4) }),
    );
    const rateStringProperty = new DerivedProperty(
      [videoStrings.captureRateStringProperty, model.clipProperty],
      (pattern, clip) => StringUtils.fillIn(pattern, { rate: clip.captureFrameRate }),
    );
    const readout = new VBox({
      align: "left",
      spacing: VIDEO_SPACING.frameReadout,
      children: [
        new Text(frameStringProperty, {
          font: VIDEO_FONTS.frame,
          fill: VideoAnalysisColors.textColorProperty,
          maxWidth: READOUT_WIDTH,
        }),
        new Text(timeStringProperty, { font, fill: VideoAnalysisColors.textColorProperty, maxWidth: READOUT_WIDTH }),
        new Text(rateStringProperty, {
          font: VIDEO_FONTS.caption,
          fill: VideoAnalysisColors.hintTextColorProperty,
          maxWidth: READOUT_WIDTH,
        }),
      ],
    });

    this.addChild(
      new HBox({
        spacing: VIDEO_SPACING.transport,
        align: "center",
        children: [timeControlNode, sliderColumn, readout],
      }),
    );

    this.traversalNodes = [timeControlNode, sliderHolder];

    this.disposeVideoTransportNode = () => {
      for (const { track, listener } of tickListeners) {
        track.versionProperty.unlink(listener);
      }
      intervalMultilink.dispose();
      frameStringProperty.dispose();
      timeStringProperty.dispose();
      rateStringProperty.dispose();
      timeControlNode.dispose();
      frameSlider.dispose();
    };
  }

  public override dispose(): void {
    this.disposeVideoTransportNode();
    super.dispose();
  }
}
