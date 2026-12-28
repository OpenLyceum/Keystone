/**
 * VideoAnalysisModel.ts
 *
 * Everything a student can do with one high-speed video: step through frames, calibrate the
 * scale, place and orient the position axis, mark an object's position frame by frame, graph
 * position or velocity against time with a best-fit line, parabola or sinusoid, time an
 * interval with the frame counter, and measure distances with a ruler. Each screen composes
 * one of these around its own VideoClip, or around several interchangeable clips ("variants",
 * e.g. the same ramp at three angles) that share one frame size.
 *
 * The video file is never the source of truth. `frameIndexProperty` is authoritative and the
 * view seeks the <video> element to follow it, so the model is deterministic and testable.
 *
 * Units: positions on the video are in clip pixels; everything derived (x, y, t, v) is SI.
 * Angles are radians, counterclockwise on screen.
 */
import {
  BooleanProperty,
  DerivedProperty,
  EnumerationProperty,
  NumberProperty,
  Property,
  StringUnionProperty,
  type TReadOnlyProperty,
} from "scenerystack/axon";
import { Range, roundSymmetric, toFixed, Vector2, Vector2Property } from "scenerystack/dot";
import type { TModel } from "scenerystack/joist";
import { TimeSpeed } from "scenerystack/scenery-phet";
import { SLOW_PLAYBACK_FACTOR } from "../VideoAnalysisConstants.js";
import { differentiate } from "./finiteDifference.js";
import { type FitKind, type FitParameter, type FitResult, fitData } from "./fits.js";
import { getMinimumFitMarks } from "./measuredFit.js";
import { Track } from "./Track.js";
import type { VideoClip } from "./VideoClip.js";

/** One marked position expressed in physical units. */
export type PositionSample = {
  readonly frameIndex: number;
  /** Frame number as shown by the video's burned-in counter. */
  readonly frameNumber: number;
  /** Real time, s (zero at the counter's frame 0). */
  readonly time: number;
  /** Position along the axis, m (signed by the axis direction). */
  readonly x: number;
  /** Position perpendicular to the axis, m (positive 90° counterclockwise from +x). */
  readonly y: number;
};

/** One point of a graph: the horizontal coordinate (time, or x for a profile) and the value. */
export type GraphPoint = {
  readonly abscissa: number;
  readonly value: number;
};

/**
 * What the graph plots. Against time: position x along the axis, velocity (finite differences),
 * angle about the origin (rad, unwrapped), angular velocity (finite differences of the angle,
 * rad/s) or distance from the origin. "profile" plots y against
 * x for marks made in profile mode.
 */
export type GraphQuantity = "position" | "velocity" | "angle" | "angularVelocity" | "radius" | "profile";

export type VideoAnalysisModelOptions = {
  /** Fit kinds offered on the graph (first is the default). */
  readonly fitKinds?: readonly FitKind[];
  /** Graph quantities offered (first is the default). */
  readonly graphQuantities?: readonly GraphQuantity[];
  /** Offer a revolutions count on the frame timer, with the period and angular speed it gives. */
  readonly timerCycles?: boolean;
};

/** Spread (SI) below which marks are level apart from rounding, so a sinusoid through them is noise. */
const CONSTANT_SIGNAL_SPREAD = 1e-9;

/** Fewest decimal places of a copied position, m. */
const MIN_EXPORT_DECIMALS = 4;

/** Most decimal places of a position, m, however fine the scale. */
const MAX_POSITION_DECIMALS = 10;

/**
 * Acceleration implied by a fit: 2A of a parabola in x–t or θ–t, or the slope of a line in v–t
 * or ω–t (angular acceleration α for the angle quantities).
 */
function accelerationFromFit(result: FitResult | null, quantity: GraphQuantity): FitParameter | null {
  if (result === null) {
    return null;
  }
  const first = result.parameters[0];
  if (first === undefined) {
    return null;
  }
  if (result.kind === "quadratic" && (quantity === "position" || quantity === "angle")) {
    return { value: 2 * first.value, uncertainty: 2 * first.uncertainty };
  }
  if (result.kind === "linear" && (quantity === "velocity" || quantity === "angularVelocity")) {
    return first;
  }
  return null;
}

/** One undoable marking action. */
type MarkAction = {
  readonly track: Track;
  readonly frameIndex: number;
  readonly previous: Vector2 | null;
};

export class VideoAnalysisModel implements TModel {
  /** Every clip this screen can show (one, or several variants of the same shot). */
  public readonly clips: readonly VideoClip[];
  /** The clip shown now. Changing it clears marks, the timer and the calibration. */
  public readonly clipProperty: Property<VideoClip>;

  // ── Playback ────────────────────────────────────────────────────────────────

  /** Current file frame index, an integer in [0, frameCount − 1]. */
  public readonly frameIndexProperty: NumberProperty;
  public readonly isPlayingProperty = new BooleanProperty(false);
  /** NORMAL plays at the file's frame rate (already slow motion); SLOW at a quarter of it. */
  public readonly timeSpeedProperty = new EnumerationProperty(TimeSpeed.NORMAL, {
    validValues: [TimeSpeed.NORMAL, TimeSpeed.SLOW],
  });
  /** Frame number as printed by the video's own counter (can be negative). */
  public readonly frameNumberProperty: TReadOnlyProperty<number>;
  /** Real time of the current frame, s. */
  public readonly timeProperty: TReadOnlyProperty<number>;

  // ── Calibration and axis ────────────────────────────────────────────────────

  public readonly scaleStartProperty: Vector2Property;
  public readonly scaleEndProperty: Vector2Property;
  /** Real length represented by the scale stick, m. */
  public readonly scaleLengthProperty: NumberProperty;
  /** Metres per clip pixel. */
  public readonly metersPerPixelProperty: TReadOnlyProperty<number>;
  public readonly originProperty: Vector2Property;
  /** Direction of +x, rad counterclockwise on screen from "right". */
  public readonly axisAngleProperty: NumberProperty;

  // ── Tracking and graph ──────────────────────────────────────────────────────

  public readonly tracks: readonly Track[];
  /** Track that receives clicks on the video; null when marking is off. */
  public readonly activeTrackProperty: Property<Track | null>;
  /** Frames to advance after each mark. */
  public readonly markStepProperty: NumberProperty;
  /** Fit kinds offered and the one in use. */
  public readonly fitKinds: readonly FitKind[];
  public readonly fitKindProperty: StringUnionProperty<FitKind>;
  /** Graph quantities offered and the one shown. */
  public readonly graphQuantities: readonly GraphQuantity[];
  public readonly graphQuantityProperty: StringUnionProperty<GraphQuantity>;
  /**
   * Fit window, as file frame indices (inclusive, either order). Only graph points whose time
   * lies inside it count toward the fits, so students can leave out the frames before release,
   * during contact, or after a collision. Defaults to the whole clip.
   */
  public readonly fitStartFrameProperty: NumberProperty;
  public readonly fitEndFrameProperty: NumberProperty;
  /** True when the fit window leaves out part of the clip. */
  public readonly fitWindowRestrictedProperty: TReadOnlyProperty<boolean>;
  /**
   * Best fit of the plotted quantity against t, per track (index-aligned with `tracks`). Null with
   * too few marks for the quantity: a line through velocities needs three, since two always give
   * a flat one.
   */
  public readonly fitProperties: readonly TReadOnlyProperty<FitResult | null>[];
  /**
   * Acceleration along the axis implied by each track's fit, with its standard error: 2A for a
   * parabola fitted to x–t, or the slope of a line fitted to v–t. Null for any other fit.
   */
  public readonly accelerationProperties: readonly TReadOnlyProperty<FitParameter | null>[];
  /** Increments whenever any position sample could have changed (points, scale, axis, clip). */
  public readonly samplesVersionProperty: TReadOnlyProperty<number>;
  /** True when there is something to undo. */
  public readonly canUndoProperty = new BooleanProperty(false);
  private readonly undoStack: MarkAction[] = [];

  // ── Interval timer (frame counter) ──────────────────────────────────────────

  public readonly intervalStartProperty = new Property<number | null>(null);
  public readonly intervalEndProperty = new Property<number | null>(null);
  /** Frames between start and end (end − start), or null if either is unset. */
  public readonly intervalFramesProperty: TReadOnlyProperty<number | null>;
  /** Real duration of the interval, s, or null. */
  public readonly intervalDurationProperty: TReadOnlyProperty<number | null>;
  /** Whether the timer offers a revolutions count (see `timerCyclesProperty`). */
  public readonly showsTimerCycles: boolean;
  /** Number of revolutions (or oscillations) the timed interval spans; halves allowed. */
  public readonly timerCyclesProperty: NumberProperty;
  /** Period T = |Δt| / cycles, s, or null when the timer is not set. */
  public readonly periodProperty: TReadOnlyProperty<number | null>;
  /** Angular speed ω = 2π / T, rad/s, or null. */
  public readonly angularSpeedProperty: TReadOnlyProperty<number | null>;

  // ── Overlay tools ───────────────────────────────────────────────────────────

  public readonly axisVisibleProperty = new BooleanProperty(true);
  public readonly scaleVisibleProperty = new BooleanProperty(false);
  public readonly rulerVisibleProperty = new BooleanProperty(false);
  public readonly rulerStartProperty: Vector2Property;
  public readonly rulerEndProperty: Vector2Property;
  /** Distance between the ruler's ends, m. */
  public readonly rulerLengthProperty: TReadOnlyProperty<number>;

  /** Playback accumulator, in frames. */
  private frameAccumulator = 0;

  /** Backing counter for samplesVersionProperty. */
  private samplesVersionCounter = 0;

  public constructor(clips: VideoClip | readonly VideoClip[], options?: VideoAnalysisModelOptions) {
    const clipList: readonly VideoClip[] = Array.isArray(clips) ? clips : [clips as VideoClip];
    const first = clipList[0];
    if (first === undefined) {
      throw new Error("VideoAnalysisModel needs at least one clip");
    }
    for (const clip of clipList) {
      if (
        clip.pixelWidth !== first.pixelWidth ||
        clip.pixelHeight !== first.pixelHeight ||
        clip.trackCount !== first.trackCount
      ) {
        throw new Error("Clip variants must share frame size and track count");
      }
    }
    this.clips = clipList;
    this.clipProperty = new Property<VideoClip>(first, { validValues: clipList });

    // Open on the frame where the burned-in counter reads 0 (some clips start with an
    // introduction before the measured part).
    this.frameIndexProperty = new NumberProperty(Math.min(Math.max(first.zeroFrameIndex, 0), first.frameCount - 1), {
      range: new Range(0, first.frameCount - 1),
      numberType: "Integer",
    });
    this.frameNumberProperty = new DerivedProperty(
      [this.frameIndexProperty, this.clipProperty],
      (frameIndex, clip) => frameIndex - clip.zeroFrameIndex,
    );
    this.timeProperty = new DerivedProperty([this.frameIndexProperty, this.clipProperty], (frameIndex) =>
      this.frameToTime(frameIndex),
    );

    this.scaleStartProperty = new Vector2Property(first.calibration.start);
    this.scaleEndProperty = new Vector2Property(first.calibration.end);
    this.scaleLengthProperty = new NumberProperty(first.calibration.lengthMeters, {
      range: new Range(0.01, 1000),
      units: "m",
    });
    this.metersPerPixelProperty = new DerivedProperty(
      [this.scaleStartProperty, this.scaleEndProperty, this.scaleLengthProperty],
      (start, end, length) => length / Math.max(start.distance(end), 1),
    );
    this.originProperty = new Vector2Property(first.origin);
    this.axisAngleProperty = new NumberProperty(first.axisAngle ?? 0, { units: "radians" });

    const tracks: Track[] = [];
    for (let i = 0; i < first.trackCount; i++) {
      tracks.push(new Track(i));
    }
    this.tracks = tracks;
    this.activeTrackProperty = new Property<Track | null>(tracks[0] ?? null);
    this.markStepProperty = new NumberProperty(first.markStep, { numberType: "Integer", range: new Range(1, 30) });

    this.fitKinds = options?.fitKinds ?? ["linear", "quadratic"];
    this.fitKindProperty = new StringUnionProperty<FitKind>(this.fitKinds[0] ?? "linear", {
      validValues: this.fitKinds,
    });
    this.graphQuantities = options?.graphQuantities ?? ["position", "velocity"];
    this.graphQuantityProperty = new StringUnionProperty<GraphQuantity>(this.graphQuantities[0] ?? "position", {
      validValues: this.graphQuantities,
    });

    this.samplesVersionProperty = DerivedProperty.deriveAny(
      [
        this.clipProperty,
        this.metersPerPixelProperty,
        this.originProperty,
        this.axisAngleProperty,
        ...tracks.map((track) => track.versionProperty),
      ],
      () => {
        this.samplesVersionCounter += 1;
        return this.samplesVersionCounter;
      },
    );

    this.fitStartFrameProperty = new NumberProperty(0, { numberType: "Integer" });
    this.fitEndFrameProperty = new NumberProperty(first.frameCount - 1, { numberType: "Integer" });
    this.fitWindowRestrictedProperty = new DerivedProperty(
      [this.fitStartFrameProperty, this.fitEndFrameProperty, this.clipProperty],
      (start, end, clip) => Math.min(start, end) > 0 || Math.max(start, end) < clip.frameCount - 1,
    );

    this.fitProperties = tracks.map(
      (track) =>
        new DerivedProperty(
          [
            this.samplesVersionProperty,
            this.fitKindProperty,
            this.graphQuantityProperty,
            this.fitStartFrameProperty,
            this.fitEndFrameProperty,
          ],
          (_version, kind) => {
            const points = this.getFitGraphPoints(track);
            const values = points.map((p) => p.value);
            // Differentiating gives one velocity per mark, so the points count the marks.
            if (
              points.length < getMinimumFitMarks(kind, this.graphQuantityProperty.value) ||
              (kind === "sinusoid" && Math.max(...values) - Math.min(...values) < CONSTANT_SIGNAL_SPREAD)
            ) {
              return null;
            }
            return fitData(
              kind,
              points.map((p) => p.abscissa),
              values,
            );
          },
        ),
    );

    this.accelerationProperties = this.fitProperties.map(
      (fitProperty) =>
        new DerivedProperty([fitProperty, this.graphQuantityProperty], (result, quantity) =>
          accelerationFromFit(result, quantity),
        ),
    );

    this.intervalFramesProperty = new DerivedProperty(
      [this.intervalStartProperty, this.intervalEndProperty],
      (start, end) => (start === null || end === null ? null : end - start),
    );
    this.intervalDurationProperty = new DerivedProperty(
      [this.intervalFramesProperty, this.clipProperty],
      (frames, clip) => (frames === null ? null : frames / clip.captureFrameRate),
    );
    this.showsTimerCycles = options?.timerCycles ?? false;
    this.timerCyclesProperty = new NumberProperty(1, { range: new Range(0.5, 50) });
    this.periodProperty = new DerivedProperty(
      [this.intervalDurationProperty, this.timerCyclesProperty],
      (duration, cycles) => (duration === null || duration === 0 ? null : Math.abs(duration) / cycles),
    );
    this.angularSpeedProperty = new DerivedProperty([this.periodProperty], (period) =>
      period === null ? null : (2 * Math.PI) / period,
    );

    // Default ruler: a horizontal stick a quarter of the frame wide, in the upper middle.
    const rulerY = first.pixelHeight * 0.3;
    this.rulerStartProperty = new Vector2Property(new Vector2(first.pixelWidth * 0.35, rulerY));
    this.rulerEndProperty = new Vector2Property(new Vector2(first.pixelWidth * 0.6, rulerY));
    this.rulerLengthProperty = new DerivedProperty(
      [this.rulerStartProperty, this.rulerEndProperty, this.metersPerPixelProperty],
      (start, end, metersPerPixel) => start.distance(end) * metersPerPixel,
    );

    // Switching variants starts the analysis over on the new clip.
    this.clipProperty.lazyLink((clip) => this.applyClip(clip));

    // Both the transport button and the keyboard shortcut change this property.
    this.isPlayingProperty.lazyLink((playing) => {
      this.frameAccumulator = 0;
      if (playing && this.frameIndexProperty.value === this.lastFrameIndex) {
        this.setFrame(0);
      }
    });
  }

  /** The clip shown now. */
  public get clip(): VideoClip {
    return this.clipProperty.value;
  }

  // ── Frame ↔ time ────────────────────────────────────────────────────────────

  /** Real time of a file frame, s (zero at the burned-in counter's frame 0). */
  public frameToTime(frameIndex: number): number {
    return (frameIndex - this.clip.zeroFrameIndex) / this.clip.captureFrameRate;
  }

  /** Nearest file frame to a real time, clamped to the clip. */
  public timeToFrame(time: number): number {
    const index = roundSymmetric(time * this.clip.captureFrameRate + this.clip.zeroFrameIndex);
    return Math.min(Math.max(index, 0), this.clip.frameCount - 1);
  }

  /** Media time (s into the file) at the middle of a frame — seeking there is frame-exact. */
  public frameToMediaTime(frameIndex: number): number {
    return (frameIndex + 0.5) / this.clip.fileFrameRate;
  }

  // ── Playback ────────────────────────────────────────────────────────────────

  public get lastFrameIndex(): number {
    return this.clip.frameCount - 1;
  }

  /** Moves by `delta` frames, clamped to the clip, and pauses playback. */
  public stepFrames(delta: number): void {
    this.isPlayingProperty.value = false;
    this.setFrame(this.frameIndexProperty.value + delta);
  }

  /** Jumps to a frame (clamped and rounded). */
  public setFrame(frameIndex: number): void {
    this.frameIndexProperty.value = Math.min(Math.max(roundSymmetric(frameIndex), 0), this.lastFrameIndex);
  }

  /** Starts or stops playback; starting from the last frame rewinds first. */
  public togglePlaying(): void {
    this.isPlayingProperty.toggle();
  }

  public step(dt: number): void {
    if (!this.isPlayingProperty.value) {
      return;
    }
    if (this.frameIndexProperty.value >= this.lastFrameIndex) {
      this.isPlayingProperty.value = false;
      return;
    }
    const factor = this.timeSpeedProperty.value === TimeSpeed.SLOW ? SLOW_PLAYBACK_FACTOR : 1;
    this.frameAccumulator += dt * this.clip.fileFrameRate * factor;
    const whole = Math.floor(this.frameAccumulator);
    if (whole > 0) {
      this.frameAccumulator -= whole;
      const next = Math.min(this.frameIndexProperty.value + whole, this.lastFrameIndex);
      this.frameIndexProperty.value = next;
      if (next >= this.lastFrameIndex) {
        this.isPlayingProperty.value = false;
      }
    }
  }

  // ── Positions ───────────────────────────────────────────────────────────────

  /** Unit vector of +x in clip pixels (clip +y points down, so the screen angle flips sign). */
  public get axisDirection(): Vector2 {
    const angle = this.axisAngleProperty.value;
    return new Vector2(Math.cos(angle), -Math.sin(angle));
  }

  /** Signed position (m) of a clip-pixel point: x along the axis, y 90° counterclockwise from it. */
  public pixelToPosition(pixel: Vector2): Vector2 {
    const delta = pixel.minus(this.originProperty.value);
    const u = this.axisDirection;
    const scale = this.metersPerPixelProperty.value;
    // +y is +x rotated 90° counterclockwise on screen, which is (u.y, −u.x) in clip pixels.
    const along = delta.x * u.x + delta.y * u.y;
    const across = delta.x * u.y - delta.y * u.x;
    return new Vector2(along * scale, across * scale);
  }

  /** Signed x position (m) of a clip-pixel point, measured along the axis. */
  public pixelToX(pixel: Vector2): number {
    return this.pixelToPosition(pixel).x;
  }

  /** Decimal places, in metres, that resolve one clip pixel; at least `minimum`. */
  public getPositionDecimals(minimum: number): number {
    const decimals = Math.ceil(-Math.log10(this.metersPerPixelProperty.value));
    return Math.min(Math.max(decimals, minimum), MAX_POSITION_DECIMALS);
  }

  /** The track's marked points converted to (t, x, y) samples, in frame order. */
  public getSamples(track: Track, fitWindowOnly = false): PositionSample[] {
    const points = track.getSortedPoints();
    const samples = fitWindowOnly
      ? points.filter((point) => this.isInFitWindow(this.frameToTime(point.frameIndex)))
      : points;
    return samples.map((point) => {
      const position = this.pixelToPosition(point.pixel);
      return {
        frameIndex: point.frameIndex,
        frameNumber: point.frameIndex - this.clip.zeroFrameIndex,
        time: this.frameToTime(point.frameIndex),
        x: position.x,
        y: position.y,
      };
    });
  }

  /** Velocity along the axis (m/s) from finite differences of the marked positions. */
  public getVelocityPoints(track: Track, fitWindowOnly = false): GraphPoint[] {
    const samples = this.getSamples(track, fitWindowOnly);
    return differentiate(
      samples.map((s) => s.time),
      samples.map((s) => s.x),
    ).map((d) => ({ abscissa: d.time, value: d.value }));
  }

  /**
   * Angle of each mark about the origin (rad), measured from +x counterclockwise (clockwise for
   * clips with `clockwiseAngles`) and unwrapped, so a full turn reads 2π rather than jumping.
   */
  public getAnglePoints(track: Track, fitWindowOnly = false): GraphPoint[] {
    const sign = this.clip.clockwiseAngles ? -1 : 1;
    const points: GraphPoint[] = [];
    let previous: number | null = null;
    for (const sample of this.getSamples(track, fitWindowOnly)) {
      let angle = sign * Math.atan2(sample.y, sample.x);
      if (previous !== null) {
        angle += 2 * Math.PI * roundSymmetric((previous - angle) / (2 * Math.PI));
      }
      points.push({ abscissa: sample.time, value: angle });
      previous = angle;
    }
    return points;
  }

  /** Angular velocity about the origin (rad/s) from finite differences of the unwrapped angle. */
  public getAngularVelocityPoints(track: Track, fitWindowOnly = false): GraphPoint[] {
    const angles = this.getAnglePoints(track, fitWindowOnly);
    return differentiate(
      angles.map((p) => p.abscissa),
      angles.map((p) => p.value),
    ).map((d) => ({ abscissa: d.time, value: d.value }));
  }

  /** Distance of each mark from the origin, m. */
  public getRadiusPoints(track: Track): GraphPoint[] {
    return this.getSamples(track).map((s) => ({ abscissa: s.time, value: Math.hypot(s.x, s.y) }));
  }

  /** Whether the graph's horizontal axis is time (false for a y–x profile). */
  public get graphUsesTime(): boolean {
    return this.graphQuantityProperty.value !== "profile";
  }

  /** Points of the quantity currently graphed. */
  public getGraphPoints(track: Track): GraphPoint[] {
    switch (this.graphQuantityProperty.value) {
      case "velocity":
        return this.getVelocityPoints(track);
      case "angle":
        return this.getAnglePoints(track);
      case "angularVelocity":
        return this.getAngularVelocityPoints(track);
      case "radius":
        return this.getRadiusPoints(track);
      case "profile":
        return this.getSamples(track)
          .map((s) => ({ abscissa: s.x, value: s.y }))
          .sort((a, b) => a.abscissa - b.abscissa);
      default:
        return this.getSamples(track).map((s) => ({ abscissa: s.time, value: s.x }));
    }
  }

  /** Whether marks are profile points (several per frame) rather than one per frame. */
  public get isProfileMode(): boolean {
    return this.clip.markingMode === "profile";
  }

  // ── Fit window ──────────────────────────────────────────────────────────────

  /** Points used for fitting. Derivatives at the window edges use only marks inside the window. */
  public getFitGraphPoints(track: Track, allPoints?: readonly GraphPoint[]): readonly GraphPoint[] {
    if (this.fitStartFrameProperty.value !== 0 || this.fitEndFrameProperty.value !== this.lastFrameIndex) {
      if (this.graphQuantityProperty.value === "velocity") {
        return this.getVelocityPoints(track, true);
      }
      if (this.graphQuantityProperty.value === "angularVelocity") {
        return this.getAngularVelocityPoints(track, true);
      }
    }
    const points = allPoints ?? this.getGraphPoints(track);
    return this.graphUsesTime ? points.filter((point) => this.isInFitWindow(point.abscissa)) : points;
  }

  /** Fit window as a time range, s (start ≤ end). */
  public get fitTimeRange(): Range {
    const a = this.frameToTime(this.fitStartFrameProperty.value);
    const b = this.frameToTime(this.fitEndFrameProperty.value);
    return new Range(Math.min(a, b), Math.max(a, b));
  }

  /** Whether a graph point at `time` counts toward the fit. Half a frame of slack absorbs rounding. */
  public isInFitWindow(time: number): boolean {
    const range = this.fitTimeRange;
    const slack = 0.5 / this.clip.captureFrameRate;
    return time >= range.min - slack && time <= range.max + slack;
  }

  /** Sets one edge of the fit window, clamped to the clip and kept at least one frame from the other. */
  public setFitWindowEdge(edge: "start" | "end", frameIndex: number): void {
    const frame = Math.min(Math.max(roundSymmetric(frameIndex), 0), this.lastFrameIndex);
    if (edge === "start") {
      this.fitStartFrameProperty.value = Math.min(frame, this.fitEndFrameProperty.value - 1);
    } else {
      this.fitEndFrameProperty.value = Math.max(frame, this.fitStartFrameProperty.value + 1);
    }
  }

  /** Lets every marked point count toward the fit again. */
  public resetFitWindow(): void {
    this.fitStartFrameProperty.value = 0;
    this.fitEndFrameProperty.value = this.lastFrameIndex;
  }

  // ── Marking ─────────────────────────────────────────────────────────────────

  /**
   * Marks the active track at the current frame, then advances by the mark step.
   * Does nothing when marking is off.
   */
  public markPoint(pixel: Vector2): void {
    const track = this.activeTrackProperty.value;
    if (track === null) {
      return;
    }
    // Profile marks are numbered 0, 1, 2… in the order made (the track's keys), and stay on this frame.
    const profile = this.isProfileMode;
    const key = profile ? track.nextFreeKey() : this.frameIndexProperty.value;
    this.undoStack.push({ track, frameIndex: key, previous: track.getPoint(key) });
    this.canUndoProperty.value = true;
    track.setPoint(key, pixel);
    this.isPlayingProperty.value = false;
    if (!profile) {
      this.setFrame(key + this.markStepProperty.value);
    }
  }

  /** Reverts the last mark and returns to its frame. */
  public undoMark(): void {
    const action = this.undoStack.pop();
    if (action) {
      if (action.previous === null) {
        action.track.removePoint(action.frameIndex);
      } else {
        action.track.setPoint(action.frameIndex, action.previous);
      }
      this.isPlayingProperty.value = false;
      if (!this.isProfileMode) {
        this.setFrame(action.frameIndex);
      }
    }
    this.canUndoProperty.value = this.undoStack.length > 0;
  }

  /** Removes the active track's point at the current frame (the latest point in profile mode). */
  public deletePointAtCurrentFrame(): void {
    const track = this.activeTrackProperty.value;
    if (track === null) {
      return;
    }
    const frameIndex = this.isProfileMode ? track.nextFreeKey() - 1 : this.frameIndexProperty.value;
    const previous = track.getPoint(frameIndex);
    if (previous !== null) {
      this.undoStack.push({ track, frameIndex, previous });
      this.canUndoProperty.value = true;
      track.removePoint(frameIndex);
    }
  }

  /** Removes every point of the active track (not undoable). */
  public clearActiveTrack(): void {
    const track = this.activeTrackProperty.value;
    if (track === null) {
      return;
    }
    track.clear();
    this.dropUndoFor(track);
  }

  private dropUndoFor(track: Track): void {
    for (let i = this.undoStack.length - 1; i >= 0; i--) {
      if (this.undoStack[i]?.track === track) {
        this.undoStack.splice(i, 1);
      }
    }
    this.canUndoProperty.value = this.undoStack.length > 0;
  }

  // ── Axis ────────────────────────────────────────────────────────────────────

  /** Reverses the +x direction (adds π, wrapped to (−π, π]). */
  public reverseAxis(): void {
    let angle = this.axisAngleProperty.value + Math.PI;
    if (angle > Math.PI) {
      angle -= 2 * Math.PI;
    }
    this.axisAngleProperty.value = angle;
  }

  // ── Interval timer ──────────────────────────────────────────────────────────

  public markIntervalStart(): void {
    this.intervalStartProperty.value = this.frameIndexProperty.value;
  }

  public markIntervalEnd(): void {
    this.intervalEndProperty.value = this.frameIndexProperty.value;
  }

  public clearInterval(): void {
    this.intervalStartProperty.reset();
    this.intervalEndProperty.reset();
  }

  // ── Export ──────────────────────────────────────────────────────────────────

  /**
   * Tab-separated marked data: frame, time and x for each track (x and y for a profile), with
   * enough decimals to resolve a clip pixel.
   */
  public toTabSeparated(headers: {
    frame: string;
    time: string;
    point: string;
    x: readonly string[];
    y: readonly string[];
  }): string {
    const decimals = this.getPositionDecimals(MIN_EXPORT_DECIMALS);
    const byTrack = this.tracks.map((track) => new Map(this.getSamples(track).map((s) => [s.frameIndex, s])));
    const frames = [...new Set(byTrack.flatMap((map) => [...map.keys()]))].sort((a, b) => a - b);
    if (this.isProfileMode) {
      const header = [
        headers.point,
        ...this.tracks.flatMap(({ index }) => [headers.x[index] ?? "", headers.y[index] ?? ""]),
      ];
      const rows = frames.map((point) => [
        String(point + 1),
        ...byTrack.flatMap((map) => {
          const sample = map.get(point);
          return sample ? [toFixed(sample.x, decimals), toFixed(sample.y, decimals)] : ["", ""];
        }),
      ]);
      return [header, ...rows].map((row) => row.join("\t")).join("\n");
    }
    const header = [headers.frame, headers.time, ...this.tracks.map((track) => headers.x[track.index] ?? "")];
    const rows = frames.map((frameIndex) => [
      String(frameIndex - this.clip.zeroFrameIndex),
      toFixed(this.frameToTime(frameIndex), 5),
      ...byTrack.map((map) => {
        const sample = map.get(frameIndex);
        return sample ? toFixed(sample.x, decimals) : "";
      }),
    ]);
    return [header, ...rows].map((row) => row.join("\t")).join("\n");
  }

  // ── Reset ───────────────────────────────────────────────────────────────────

  /** Restores every clip-dependent setting to the clip's defaults and clears the analysis. */
  private applyClip(clip: VideoClip): void {
    this.isPlayingProperty.value = false;
    this.frameAccumulator = 0;
    // Rewind before narrowing the range, so the old frame never falls outside the new one.
    this.frameIndexProperty.value = 0;
    this.frameIndexProperty.rangeProperty.value = new Range(0, clip.frameCount - 1);
    this.frameIndexProperty.value = Math.min(Math.max(clip.zeroFrameIndex, 0), clip.frameCount - 1);
    this.scaleStartProperty.value = clip.calibration.start;
    this.scaleEndProperty.value = clip.calibration.end;
    this.scaleLengthProperty.value = clip.calibration.lengthMeters;
    this.originProperty.value = clip.origin;
    this.axisAngleProperty.value = clip.axisAngle ?? 0;
    this.markStepProperty.value = clip.markStep;
    for (const track of this.tracks) {
      track.clear();
    }
    this.undoStack.length = 0;
    this.canUndoProperty.value = false;
    this.clearInterval();
    this.timerCyclesProperty.reset();
    this.resetFitWindow();
  }

  public reset(): void {
    this.clipProperty.reset();
    this.applyClip(this.clip);
    this.isPlayingProperty.reset();
    this.timeSpeedProperty.reset();
    for (const track of this.tracks) {
      track.reset();
    }
    this.activeTrackProperty.reset();
    this.fitKindProperty.reset();
    this.graphQuantityProperty.reset();
    this.axisVisibleProperty.reset();
    this.scaleVisibleProperty.reset();
    this.rulerVisibleProperty.reset();
    this.rulerStartProperty.reset();
    this.rulerEndProperty.reset();
  }
}
