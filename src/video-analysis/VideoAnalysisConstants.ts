/**
 * VideoAnalysisConstants.ts
 *
 * Layout, playback and tool constants of the @openlyceum/keystone video-analysis engine. Screen pixels for
 * layout; SI units for anything physical. Host sims keep their own *Constants.ts for
 * screen-specific values (masses, reference answers).
 */
import VideoAnalysisNamespace from "./VideoAnalysisRegistry.js";

// ── Layout / chrome (screen pixels) ───────────────────────────────────────────

/** Corner radius shared by control panels and dialogs. */
export const PANEL_CORNER_RADIUS = 6;

// ── Video stage (screen pixels) ───────────────────────────────────────────────

/** On-screen width of the video stage; every clip is 16:9 and is scaled to fit. */
export const VIDEO_STAGE_WIDTH = 640;

/** On-screen height of the video stage. */
export const VIDEO_STAGE_HEIGHT = 360;

/** Gap between the video stage, the transport bar and the data panel. */
export const STAGE_SPACING = 6;

/** Width of the right-hand control column. */
export const CONTROL_COLUMN_WIDTH = 330;

/** Margin used around the video stage and control column. */
export const LAYOUT_MARGIN = 12;

/** Font size for panel labels and readouts. */
export const PANEL_FONT_SIZE = 13;

/** Font size for panel titles. */
export const PANEL_TITLE_FONT_SIZE = 14;

/** Height of the position-time graph's plotting area. */
export const GRAPH_HEIGHT = 92;

/** Height of one fit-readout line; the graph shrinks by this for each track after the first. */
export const FIT_READOUT_LINE_HEIGHT = 17;

/** Smallest graph height, whatever the number of tracks. */
export const MIN_GRAPH_HEIGHT = 56;

/** Number of rows the data table shows at once. */
export const TABLE_VISIBLE_ROWS = 7;

/** Radius of a marked point, in on-screen pixels (independent of the clip's resolution). */
export const MARK_RADIUS = 4;

/** Radius of a draggable tool handle, in on-screen pixels. */
export const HANDLE_RADIUS = 7;

/** Keyboard step for on-video handles and the marker, in on-screen pixels per key press. */
export const KEYBOARD_DRAG_DELTA = 4;

/** Keyboard step while Shift is held, in on-screen pixels (fine positioning). */
export const KEYBOARD_SHIFT_DRAG_DELTA = 0.5;

// ── Playback ──────────────────────────────────────────────────────────────────

/** Playback-rate multiplier for TimeSpeed.SLOW (NORMAL plays at the file's own frame rate). */
export const SLOW_PLAYBACK_FACTOR = 0.25;

/** Choices offered for "advance after each mark", in frames. */
export const MARK_STEP_CHOICES = [1, 2, 5, 10] as const;

/** Frames skipped by Shift + arrow when stepping the video from the keyboard. */
export const LARGE_FRAME_STEP = 10;

// ── Graph ─────────────────────────────────────────────────────────────────────

/** Smallest number of points for each fit kind (linear 2, quadratic 3, sinusoid 5). */
export const MIN_FIT_POINTS = { linear: 2, quadratic: 3, sinusoid: 5 } as const;

/** Number of samples used to draw a fitted curve across the graph. */
export const FIT_CURVE_SAMPLES = 120;

VideoAnalysisNamespace.register("VideoAnalysisConstants", {
  PANEL_CORNER_RADIUS,
  VIDEO_STAGE_WIDTH,
  CONTROL_COLUMN_WIDTH,
  GRAPH_HEIGHT,
  SLOW_PLAYBACK_FACTOR,
});
