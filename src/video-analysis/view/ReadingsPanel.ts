/**
 * ReadingsPanel.ts
 *
 * "Your Readings": values the student reads off the video and types in, such as a tension on a
 * spring scale or an angle on a printed protractor. Each reading is a NumberProperty owned by
 * the screen's model (so Reset All restores it) and feeds the screen's calculations. A reading
 * of a length can offer "Use ruler", which copies the on-video ruler's length into it.
 */

import { DerivedProperty, type NumberProperty, type TReadOnlyProperty } from "scenerystack/axon";
import { StringUtils } from "scenerystack/phetcommon";
import { HBox, type Node, RichText, Text, VBox } from "scenerystack/scenery";
import { NumberSpinner, TextPushButton } from "scenerystack/sun";
import { VideoAnalysisStrings } from "../i18n/VideoAnalysisStrings.js";
import type { VideoAnalysisModel } from "../model/VideoAnalysisModel.js";
import { FLAT_PANEL_PUSH_BUTTON_OPTIONS, LIGHT_SURFACE_TEXT_FILL } from "../VideoAnalysisButtonOptions.js";
import VideoAnalysisColors from "../VideoAnalysisColors.js";
import { VideoAnalysisPanel } from "../VideoAnalysisPanel.js";
import { VIDEO_FONTS, VIDEO_MARGINS, VIDEO_SPACING } from "../VideoAnalysisViewConstants.js";

export type Reading = {
  /** The value, with a range; owned and reset by the screen model. */
  readonly property: NumberProperty;
  /** Label, e.g. "θ (on the protractor)"; may contain RichText markup. */
  readonly nameProperty: TReadOnlyProperty<string>;
  /** Unit shown after the value, e.g. "N"; may contain RichText markup. */
  readonly unitProperty: TReadOnlyProperty<string>;
  /** Step of the spinner arrows. */
  readonly step: number;
  /** Decimal places shown. */
  readonly decimals: number;
  /**
   * When set, a "Use ruler" button copies the ruler length (m) into the reading, multiplied by
   * this factor (100 for a reading in cm, 1 for metres).
   */
  readonly rulerFactor?: number;
};

export class ReadingsPanel extends VideoAnalysisPanel {
  /** Interactive children in traversal order. */
  public readonly traversalNodes: Node[];

  public constructor(model: VideoAnalysisModel, readings: readonly Reading[], width: number) {
    const strings = VideoAnalysisStrings.getInstance().getReadings();
    const a11y = VideoAnalysisStrings.getInstance().getA11yStrings().controls;
    const font = VIDEO_FONTS.panel;
    const contentWidth = width - 2 * VIDEO_MARGINS.panelX;

    const traversalNodes: Node[] = [];
    const rows = readings.map((reading) => {
      const label = new RichText(reading.nameProperty, {
        font,
        fill: VideoAnalysisColors.textColorProperty,
        maxWidth: contentWidth * 0.45,
      });
      const spinner = new NumberSpinner(reading.property, reading.property.rangeProperty, {
        arrowsPosition: "leftRight",
        deltaValue: reading.step,
        numberDisplayOptions: {
          decimalPlaces: reading.decimals,
          textOptions: { font },
          minBackgroundWidth: 56,
        },
        accessibleName: reading.nameProperty,
      });
      const unit = new RichText(reading.unitProperty, {
        font,
        fill: VideoAnalysisColors.textColorProperty,
        maxWidth: 40,
      });
      traversalNodes.push(spinner);
      const children: Node[] = [label, spinner, unit];
      const factor = reading.rulerFactor;
      if (factor !== undefined) {
        const accessibleNameProperty = new DerivedProperty(
          [a11y.useRulerStringProperty, reading.nameProperty],
          (pattern, name) => StringUtils.fillIn(pattern, { name }),
        );
        const button = new TextPushButton(strings.useRulerStringProperty, {
          ...FLAT_PANEL_PUSH_BUTTON_OPTIONS,
          font: VIDEO_FONTS.caption,
          textFill: LIGHT_SURFACE_TEXT_FILL,
          xMargin: VIDEO_MARGINS.compactButtonX,
          yMargin: VIDEO_MARGINS.compactButtonY,
          maxTextWidth: 70,
          accessibleName: accessibleNameProperty,
          visibleProperty: model.rulerVisibleProperty,
          listener: () => {
            reading.property.value = reading.property.range.constrainValue(model.rulerLengthProperty.value * factor);
          },
        });
        button.disposeEmitter.addListener(() => accessibleNameProperty.dispose());
        traversalNodes.push(button);
        children.push(button);
      }
      return new HBox({ spacing: VIDEO_SPACING.controls, align: "center", children });
    });

    super(
      new VBox({
        align: "left",
        spacing: VIDEO_SPACING.controls,
        children: [
          new Text(strings.titleStringProperty, {
            font: VIDEO_FONTS.title,
            fill: VideoAnalysisColors.textColorProperty,
            maxWidth: contentWidth,
          }),
          ...rows,
        ],
      }),
      { minWidth: width, maxWidth: width },
    );
    this.traversalNodes = traversalNodes;
  }
}
