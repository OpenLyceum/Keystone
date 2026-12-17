/**
 * VideoAnalysisColors.ts
 *
 * Defines all dynamic colors for the simulation using ProfileColorProperty.
 *
 * Each color has two profiles:
 *   - "default"   — used in standard (dark) mode
 *   - "projector" — used when the user enables Projector Mode in Preferences
 *
 * SceneryStack switches profiles automatically; no manual toggling is needed.
 *
 * ── Usage ─────────────────────────────────────────────────────────────────────
 * Import VideoAnalysisColors and pass properties directly to Node's fillProperty or
 * strokeProperty options:
 *
 *   import VideoAnalysisColors from "@openlyceum/keystone/video-analysis/VideoAnalysisColors.js";
 *
 *   new Rectangle( 0, 0, 100, 50, {
 *     fillProperty: VideoAnalysisColors.backgroundColorProperty,
 *   });
 *
 * ── How to add a color ────────────────────────────────────────────────────────
 * Add a new ProfileColorProperty entry to the VideoAnalysisColors object below.
 * Always provide both "default" and "projector" values.
 */
import { ProfileColorProperty } from "scenerystack/scenery";
import VideoAnalysisNamespace from "./VideoAnalysisRegistry.js";

const VideoAnalysisColors = {
  /**
   * Background color for the simulation screen.
   * Deep navy in default mode; white in projector mode.
   */
  backgroundColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "background", {
    default: "#1a1a2e",
    projector: "#ffffff",
  }),

  /**
   * Primary accent color for highlights, selected items, and key UI elements.
   * Sky blue in default mode; dark navy in projector mode.
   */
  accentColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "accent", {
    default: "#4fc3f7",
    projector: "#1a1a2e",
  }),

  /**
   * Background fill for control panels and dialogs.
   * Deep blue in default mode; light gray in projector mode.
   */
  panelBackgroundColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "panelBackground", {
    default: "#16213e",
    projector: "#f5f5f5",
  }),

  /**
   * Border/stroke color for control panels and dialogs.
   * Teal-navy in default mode; medium gray in projector mode.
   */
  panelBorderColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "panelBorder", {
    default: "#0f3460",
    projector: "#999999",
  }),

  /**
   * Text color for labels, readouts, and general UI text.
   * Near-white in default mode; near-black in projector mode.
   */
  textColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "text", {
    default: "#e0e0e0",
    projector: "#1a1a1a",
  }),

  // ── Light control surfaces ───────────────────────────────────────────────────
  // White chrome (combo boxes, flat push buttons, editable input fields) stays light
  // in both profiles; its text stays dark. Same values in default and projector mode,
  // but defined here so every color lives in one themeable place.

  /** Fill of light control surfaces: combo-box button/list, editable input fields. */
  controlSurfaceColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "controlSurface", {
    default: "#ffffff",
    projector: "#ffffff",
  }),

  /** Fill of a disabled control surface (grayed-out editable input field). */
  controlSurfaceDisabledColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "controlSurfaceDisabled", {
    default: "#cccccc",
    projector: "#cccccc",
  }),

  /** Text on light control surfaces: combo items, flat-button labels, field values, preferences. */
  controlSurfaceTextColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "controlSurfaceText", {
    default: "#1a1a1a",
    projector: "#1a1a1a",
  }),

  // ── Video analysis ───────────────────────────────────────────────────────────

  /** Letterbox behind the video element while it loads. */
  videoBackgroundColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "videoBackground", {
    default: "#000000",
    projector: "#000000",
  }),

  /** First tracked object (puck, left cart, cart). Bright on dark video in both profiles. */
  trackAColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "trackA", {
    default: "#ff5ad1",
    projector: "#d6249f",
  }),

  /** Second tracked object (right cart, candy). */
  trackBColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "trackB", {
    default: "#7cff6b",
    projector: "#1f9d12",
  }),

  /** Third tracked object (e.g. the outer dot on a spinning disk). */
  trackCColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "trackC", {
    default: "#ffb347",
    projector: "#c25e00",
  }),

  /** Coordinate axis drawn over the video. */
  axisColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "axis", {
    default: "#ffd54f",
    projector: "#ffd54f",
  }),

  /** Calibration (scale) stick drawn over the video. */
  scaleColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "scale", {
    default: "#4fc3f7",
    projector: "#4fc3f7",
  }),

  /** Measuring stick drawn over the video. */
  rulerColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "ruler", {
    default: "#ffffff",
    projector: "#ffffff",
  }),

  /** Dark backdrop behind labels drawn on the video, so they read on any frame. */
  videoLabelBackgroundColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "videoLabelBackground", {
    default: "rgba(0,0,0,0.65)",
    projector: "rgba(0,0,0,0.65)",
  }),

  /** Text on labels drawn over the video. */
  videoLabelTextColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "videoLabelText", {
    default: "#ffffff",
    projector: "#ffffff",
  }),

  /** Interval-timer start/end markers on the timeline and graph. */
  intervalColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "interval", {
    default: "#ff8a65",
    projector: "#e65100",
  }),

  /** Plot area of the position-time graph. */
  graphBackgroundColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "graphBackground", {
    default: "#0d1530",
    projector: "#ffffff",
  }),

  /** Grid lines of the position-time graph. */
  graphGridColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "graphGrid", {
    default: "#2a3a66",
    projector: "#dddddd",
  }),

  /** Fit-window handles on the graph. */
  fitWindowColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "fitWindow", {
    default: "#7fd8ff",
    projector: "#1565c0",
  }),

  /** Greyed part of the graph outside the fit window (translucent, over the graph background). */
  fitExcludedColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "fitExcluded", {
    default: "rgba(0,0,0,0.45)",
    projector: "rgba(0,0,0,0.12)",
  }),

  /** Vertical cursor showing the current frame on the graph and table highlight. */
  currentFrameColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "currentFrame", {
    default: "#ffffff",
    projector: "#333333",
  }),

  /** Highlight behind the table row of the current frame. */
  tableHighlightColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "tableHighlight", {
    default: "#24406e",
    projector: "#dde8f7",
  }),

  /** Timeline strip under the frame slider. */
  timelineColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "timeline", {
    default: "#3a4a78",
    projector: "#bbbbbb",
  }),

  /** Secondary text (hints, units, "no data" messages). */
  hintTextColorProperty: new ProfileColorProperty(VideoAnalysisNamespace, "hintText", {
    default: "#9aa7c7",
    projector: "#555555",
  }),
};

export default VideoAnalysisColors;
