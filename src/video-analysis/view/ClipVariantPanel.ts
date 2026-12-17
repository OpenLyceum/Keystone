/**
 * ClipVariantPanel.ts
 *
 * Chooser for screens that offer several takes of the same shot (for example one ramp filmed at
 * three angles). Picking a clip starts the analysis over on it: marks, timer and calibration are
 * reset to that clip's defaults.
 */
import type { TReadOnlyProperty } from "scenerystack/axon";
import { type Node, Text, VBox } from "scenerystack/scenery";
import { PhetFont } from "scenerystack/scenery-phet";
import { RectangularRadioButtonGroup } from "scenerystack/sun";
import { VideoAnalysisStrings } from "../i18n/VideoAnalysisStrings.js";
import type { VideoAnalysisModel } from "../model/VideoAnalysisModel.js";
import type { VideoClip } from "../model/VideoClip.js";
import { LIGHT_SURFACE_RADIO_BUTTON_OPTIONS, LIGHT_SURFACE_TEXT_FILL } from "../VideoAnalysisButtonOptions.js";
import VideoAnalysisColors from "../VideoAnalysisColors.js";
import { CONTROL_COLUMN_WIDTH, PANEL_FONT_SIZE, PANEL_TITLE_FONT_SIZE } from "../VideoAnalysisConstants.js";
import { VideoAnalysisPanel } from "../VideoAnalysisPanel.js";

const CONTENT_WIDTH = CONTROL_COLUMN_WIDTH - 24;

export class ClipVariantPanel extends VideoAnalysisPanel {
  /** Interactive children in traversal order. */
  public readonly traversalNodes: Node[];

  public constructor(model: VideoAnalysisModel, clipNames: readonly TReadOnlyProperty<string>[]) {
    const strings = VideoAnalysisStrings.getInstance().getVideo();
    const a11y = VideoAnalysisStrings.getInstance().getA11yStrings().controls;
    const font = new PhetFont(PANEL_FONT_SIZE);

    const radioGroup = new RectangularRadioButtonGroup<VideoClip>(
      model.clipProperty,
      model.clips.map((clip, i) => {
        const name = clipNames[i] ?? strings.clipStringProperty;
        return {
          value: clip,
          createNode: () =>
            new Text(name, { font, fill: LIGHT_SURFACE_TEXT_FILL, maxWidth: CONTENT_WIDTH / model.clips.length - 16 }),
          options: { accessibleName: name },
        };
      }),
      {
        orientation: "horizontal",
        spacing: 4,
        radioButtonOptions: { ...LIGHT_SURFACE_RADIO_BUTTON_OPTIONS, xMargin: 8 },
        accessibleName: a11y.clipChoiceStringProperty,
        accessibleHelpText: a11y.clipChoiceHelpStringProperty,
      },
    );

    super(
      new VBox({
        align: "left",
        spacing: 6,
        children: [
          new Text(strings.clipStringProperty, {
            font: new PhetFont({ size: PANEL_TITLE_FONT_SIZE, weight: "bold" }),
            fill: VideoAnalysisColors.textColorProperty,
            maxWidth: CONTENT_WIDTH,
          }),
          radioGroup,
        ],
      }),
      { minWidth: CONTROL_COLUMN_WIDTH, maxWidth: CONTROL_COLUMN_WIDTH },
    );
    this.traversalNodes = [radioGroup];
  }
}
