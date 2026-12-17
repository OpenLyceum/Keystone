/**
 * VideoClip.ts
 *
 * Static description of one high-speed video: where the file lives, how many frames it has,
 * the real (capture) frame rate versus the rate the file plays at, how the burned-in frame
 * counter is numbered, and the default calibration taken from the ruler embedded in the video.
 *
 * Every number here is measured from the source file (see the host sim's doc/model.md,
 * "Clip calibration"). All positions are in the clip's own pixel coordinates (origin top-left,
 * +y down).
 */
import type { Vector2 } from "scenerystack/dot";

type VideoClipCalibration = {
  /** One end of the default scale stick, in clip pixels. */
  readonly start: Vector2;
  /** Other end of the default scale stick, in clip pixels. */
  readonly end: Vector2;
  /** Real-world distance between the two ends, in metres. */
  readonly lengthMeters: number;
};

export type VideoClip = {
  /** File stem under public/videos/; the sim offers `<stem>.webm` and `<stem>.mp4`. */
  readonly fileStem: string;
  /** Width of the video frame in pixels. */
  readonly pixelWidth: number;
  /** Height of the video frame in pixels. */
  readonly pixelHeight: number;
  /** Number of frames in the file. */
  readonly frameCount: number;
  /** Rate at which the file plays back, in frames per second (the slow-motion rate). */
  readonly fileFrameRate: number;
  /** Rate at which the camera captured the event, in frames per second (real time). */
  readonly captureFrameRate: number;
  /**
   * File index of the frame whose burned-in counter reads 0. The sim numbers frames the same
   * way as the counter in the video, so "frame +12" on screen matches "+12" in the picture.
   */
  readonly zeroFrameIndex: number;
  /** Default scale stick, aligned with the ruler drawn into the video. */
  readonly calibration: VideoClipCalibration;
  /** Default origin of the position axis, in clip pixels. */
  readonly origin: Vector2;
  /**
   * Default direction of the +x axis, rad, measured counterclockwise on screen from "right"
   * (π/2 is straight up, π is left). Defaults to 0.
   */
  readonly axisAngle?: number;
  /**
   * "trajectory" (default): one mark per frame per object, building up its motion over time.
   * "profile": any number of marks in the same frame (e.g. points along a water surface), graphed
   * as y against x; marking does not advance the video.
   */
  readonly markingMode?: "trajectory" | "profile";
  /** Measure angles about the origin clockwise from +x (default counterclockwise). */
  readonly clockwiseAngles?: boolean;
  /** False when the picture has no usable length scale: the scale and ruler tools are hidden. */
  readonly hasScale?: boolean;
  /** Default number of frames to advance after each mark. */
  readonly markStep: number;
  /**
   * Number of objects that can be tracked in this clip. 0 makes a timing-only clip (no scale in
   * the video): the marking, scale, axis and graph tools are hidden and only the frame timer and
   * ruler-free calculations remain.
   */
  readonly trackCount: number;
};

/** True when a clip has nothing to mark (timing-only). */
export function isTimingOnly(clip: VideoClip): boolean {
  return clip.trackCount === 0;
}
