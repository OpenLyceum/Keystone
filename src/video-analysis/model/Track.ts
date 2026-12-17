/**
 * Track.ts
 *
 * The positions a student has marked for one object, one point per video frame at most.
 * Points are stored in clip pixels so that moving the axis or re-calibrating re-expresses the
 * same marks in new units instead of moving them on the video.
 */
import { NumberProperty } from "scenerystack/axon";
import type { Vector2 } from "scenerystack/dot";

export type TrackPoint = {
  /** File frame index (0-based). */
  readonly frameIndex: number;
  /** Marked position in clip pixels. */
  readonly pixel: Vector2;
};

export class Track {
  /** Position of this track in the model's track list (0 = A, 1 = B). */
  public readonly index: number;

  /** Incremented on every change, so derived data (fits, plots) can depend on it. */
  public readonly versionProperty = new NumberProperty(0);

  private readonly points = new Map<number, Vector2>();

  public constructor(index: number) {
    this.index = index;
  }

  /** Number of marked points. */
  public get count(): number {
    return this.points.size;
  }

  /** The point marked at a frame, or null. */
  public getPoint(frameIndex: number): Vector2 | null {
    return this.points.get(frameIndex) ?? null;
  }

  /** Marks (or re-marks) the position at a frame. */
  public setPoint(frameIndex: number, pixel: Vector2): void {
    this.points.set(frameIndex, pixel);
    this.versionProperty.value++;
  }

  /** Removes the point at a frame. Returns true if there was one. */
  public removePoint(frameIndex: number): boolean {
    const removed = this.points.delete(frameIndex);
    if (removed) {
      this.versionProperty.value++;
    }
    return removed;
  }

  /** One past the largest key in use (0 when empty); profile marks are numbered with it. */
  public nextFreeKey(): number {
    let next = 0;
    for (const key of this.points.keys()) {
      next = Math.max(next, key + 1);
    }
    return next;
  }

  /** All points, in frame order. */
  public getSortedPoints(): TrackPoint[] {
    return [...this.points.entries()].sort((a, b) => a[0] - b[0]).map(([frameIndex, pixel]) => ({ frameIndex, pixel }));
  }

  /** Removes every point. */
  public clear(): void {
    if (this.points.size > 0) {
      this.points.clear();
      this.versionProperty.value++;
    }
  }

  public reset(): void {
    this.points.clear();
    this.versionProperty.reset();
  }
}
