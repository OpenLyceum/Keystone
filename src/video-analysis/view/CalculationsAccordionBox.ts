/**
 * CalculationsAccordionBox.ts
 *
 * "Check Your Calculation": a collapsed-by-default box that redoes the screen's
 * arithmetic from the student's own measurements (best-fit slopes and the
 * frame timer), so they can compare it with their work. Each screen supplies its rows; a row
 * whose inputs are missing shows a dash. Teachers can hide the box from Preferences or with
 * `?showCalculations=false`.
 */

import { DerivedProperty, type TReadOnlyProperty } from "scenerystack/axon";
import { type Node, RichText, Text, VBox } from "scenerystack/scenery";
import { AccordionBox } from "scenerystack/sun";
import { VideoAnalysisStrings } from "../i18n/VideoAnalysisStrings.js";
import VideoAnalysisColors from "../VideoAnalysisColors.js";
import { CONTROL_COLUMN_WIDTH, PANEL_CORNER_RADIUS } from "../VideoAnalysisConstants.js";
import { VIDEO_FONTS, VIDEO_MARGINS, VIDEO_SPACING } from "../VideoAnalysisViewConstants.js";
import { toPlainText } from "./formatNumber.js";

export type CalculationRow = {
  readonly stringProperty: TReadOnlyProperty<string>;
  /** Emphasised rows (the final answer) are bold. */
  readonly emphasized?: boolean;
  /** Notes (assumptions) are small and dimmed. */
  readonly note?: boolean;
};

export class CalculationsAccordionBox extends AccordionBox {
  /** The rows' container, disposed with the box (AccordionBox does not dispose its content). */
  private readonly rowsNode: Node;
  /** The title, linked to a global string; AccordionBox does not dispose a provided title. */
  private readonly titleText: Text;

  public constructor(rows: readonly CalculationRow[], visibleProperty: TReadOnlyProperty<boolean>) {
    const strings = VideoAnalysisStrings.getInstance().getCalculations();
    const a11y = VideoAnalysisStrings.getInstance().getA11yStrings().controls;
    const contentWidth = CONTROL_COLUMN_WIDTH - 40;

    const content = new VBox({
      align: "left",
      spacing: VIDEO_SPACING.label,
      children: rows.map((row) => {
        const accessibleTextProperty = new DerivedProperty([row.stringProperty], toPlainText);
        const text = new RichText(row.stringProperty, {
          font: row.note
            ? row.emphasized
              ? VIDEO_FONTS.captionBold
              : VIDEO_FONTS.caption
            : row.emphasized
              ? VIDEO_FONTS.emphasis
              : VIDEO_FONTS.panel,
          fill: row.note ? VideoAnalysisColors.hintTextColorProperty : VideoAnalysisColors.textColorProperty,
          maxWidth: contentWidth,
          // Rows wrap rather than shrink: a long verdict or note stays readable.
          lineWrap: contentWidth,
          accessibleParagraph: accessibleTextProperty,
        });
        text.disposeEmitter.addListener(() => accessibleTextProperty.dispose());
        return text;
      }),
    });

    const titleText = new Text(strings.titleStringProperty, {
      font: VIDEO_FONTS.title,
      fill: VideoAnalysisColors.textColorProperty,
      maxWidth: contentWidth - 20,
    });

    super(content, {
      titleNode: titleText,
      expandedDefaultValue: false,
      visibleProperty,
      fill: VideoAnalysisColors.panelBackgroundColorProperty,
      stroke: VideoAnalysisColors.panelBorderColorProperty,
      cornerRadius: PANEL_CORNER_RADIUS,
      minWidth: CONTROL_COLUMN_WIDTH,
      maxWidth: CONTROL_COLUMN_WIDTH,
      titleAlignX: "left",
      showTitleWhenExpanded: true,
      buttonXMargin: VIDEO_MARGINS.buttonX,
      buttonYMargin: VIDEO_MARGINS.accordionY,
      titleXSpacing: VIDEO_SPACING.sections,
      contentXMargin: VIDEO_MARGINS.accordionX,
      contentYMargin: VIDEO_MARGINS.accordionY,
      expandCollapseButtonOptions: {
        sideLength: 16,
        accessibleName: a11y.calculationsStringProperty,
      },
    });
    this.rowsNode = content;
    this.titleText = titleText;
  }

  /** Disposes the rows, which link to string, colour and model Properties, then the box. */
  public override dispose(): void {
    // The VBox first (it detaches the rows and drops its layout constraint), then the rows, so no
    // layout runs against a half-disposed tree.
    const rows = [...this.rowsNode.children];
    this.rowsNode.dispose();
    for (const row of rows) {
      row.dispose();
    }
    super.dispose();
    this.titleText.dispose();
  }
}
