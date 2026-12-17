/** Shared type styles and layout distances in screen pixels. */
import { PhetFont } from "scenerystack/scenery-phet";
import { PANEL_FONT_SIZE, PANEL_TITLE_FONT_SIZE } from "./VideoAnalysisConstants.js";

export const VIDEO_FONTS = {
  panel: new PhetFont(PANEL_FONT_SIZE),
  emphasis: new PhetFont({ size: PANEL_FONT_SIZE, weight: "bold" }),
  title: new PhetFont({ size: PANEL_TITLE_FONT_SIZE, weight: "bold" }),
  small: new PhetFont(12),
  smallBold: new PhetFont({ size: 12, weight: "bold" }),
  caption: new PhetFont(11),
  captionBold: new PhetFont({ size: 11, weight: "bold" }),
  frame: new PhetFont({ size: PANEL_FONT_SIZE + 2, weight: "bold" }),
  stageMessage: new PhetFont({ size: PANEL_FONT_SIZE + 4, weight: "bold" }),
} as const;

export const VIDEO_SPACING = {
  frameReadout: 1,
  fitReadouts: 2,
  dataSwitches: 3,
  choices: 4,
  label: 5,
  controls: 6,
  tools: 7,
  sections: 8,
  playback: 12,
  groups: 14,
  transport: 16,
  measuringTools: 18,
} as const;

export const VIDEO_MARGINS = {
  panelX: 12,
  panelY: 10,
  buttonX: 8,
  buttonY: 4,
  compactButtonX: 6,
  compactButtonY: 2,
  markStepX: 7,
  overlayX: 4,
  overlayY: 2,
  dataPanelY: 6,
  accordionX: 10,
  accordionY: 6,
} as const;
