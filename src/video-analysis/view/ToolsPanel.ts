/**
 * ToolsPanel.ts
 *
 * Shows or hides the overlay tools (axis, scale stick, ruler), reverses the +x direction,
 * optionally counts the revolutions in the timed interval (giving the period and ω), and runs the frame timer: mark a start frame and an end frame and read the
 * interval in frames and in real seconds (frames ÷ capture rate).
 */
import { DerivedProperty } from "scenerystack/axon";
import { StringUtils } from "scenerystack/phetcommon";
import { HBox, HSeparator, type Node, Text, VBox } from "scenerystack/scenery";
import { PhetFont } from "scenerystack/scenery-phet";
import { Checkbox, NumberSpinner, TextPushButton } from "scenerystack/sun";
import { VideoAnalysisStrings } from "../i18n/VideoAnalysisStrings.js";
import type { VideoAnalysisModel } from "../model/VideoAnalysisModel.js";
import { isTimingOnly } from "../model/VideoClip.js";
import { FLAT_PANEL_PUSH_BUTTON_OPTIONS, LIGHT_SURFACE_TEXT_FILL } from "../VideoAnalysisButtonOptions.js";
import VideoAnalysisColors from "../VideoAnalysisColors.js";
import { CONTROL_COLUMN_WIDTH, PANEL_FONT_SIZE, PANEL_TITLE_FONT_SIZE } from "../VideoAnalysisConstants.js";
import { VIDEO_ANALYSIS_CHECKBOX_OPTIONS } from "../VideoAnalysisControlOptions.js";
import { VideoAnalysisPanel } from "../VideoAnalysisPanel.js";
import { formatFixed, formatInteger, formatSignedInteger } from "./formatNumber.js";

const CONTENT_WIDTH = CONTROL_COLUMN_WIDTH - 20;

export class ToolsPanel extends VideoAnalysisPanel {
  /** Interactive children in traversal order. */
  public readonly traversalNodes: Node[];

  public constructor(model: VideoAnalysisModel) {
    const strings = VideoAnalysisStrings.getInstance().getTools();
    const a11y = VideoAnalysisStrings.getInstance().getA11yStrings().controls;
    const font = new PhetFont(PANEL_FONT_SIZE);
    const textOptions = { font, fill: VideoAnalysisColors.textColorProperty };
    const titleFont = new PhetFont({ size: PANEL_TITLE_FONT_SIZE, weight: "bold" });

    const timingOnly = isTimingOnly(model.clip);
    const title = new Text(strings.titleStringProperty, {
      font: titleFont,
      fill: VideoAnalysisColors.textColorProperty,
      maxWidth: CONTENT_WIDTH,
    });

    const checkbox = (property: typeof model.axisVisibleProperty, label: typeof strings.axisStringProperty) =>
      new Checkbox(property, new Text(label, { ...textOptions, maxWidth: 80 }), {
        ...VIDEO_ANALYSIS_CHECKBOX_OPTIONS,
        accessibleName: label,
      });
    const axisCheckbox = checkbox(model.axisVisibleProperty, strings.axisStringProperty);
    const scaleCheckbox = checkbox(model.scaleVisibleProperty, strings.scaleStringProperty);
    const rulerCheckbox = checkbox(model.rulerVisibleProperty, strings.rulerStringProperty);

    const buttonOptions = {
      ...FLAT_PANEL_PUSH_BUTTON_OPTIONS,
      font,
      textFill: LIGHT_SURFACE_TEXT_FILL,
      xMargin: 8,
      yMargin: 4,
      maxTextWidth: 90,
    };
    const reverseButton = new TextPushButton(strings.reverseStringProperty, {
      ...buttonOptions,
      listener: () => model.reverseAxis(),
      accessibleName: a11y.reverseAxisStringProperty,
    });

    // ── Frame timer ─────────────────────────────────────────────────────────────
    const startButton = new TextPushButton(strings.startStringProperty, {
      ...buttonOptions,
      listener: () => model.markIntervalStart(),
      accessibleName: a11y.timerStartStringProperty,
    });
    const endButton = new TextPushButton(strings.endStringProperty, {
      ...buttonOptions,
      listener: () => model.markIntervalEnd(),
      accessibleName: a11y.timerEndStringProperty,
    });
    const clearButton = new TextPushButton(strings.clearStringProperty, {
      ...buttonOptions,
      listener: () => model.clearInterval(),
      accessibleName: a11y.timerClearStringProperty,
    });

    const frameLabel = (frame: number | null, notSet: string) =>
      frame === null ? notSet : formatSignedInteger(frame - model.clip.zeroFrameIndex);
    const endsStringProperty = new DerivedProperty(
      [
        strings.startFrameStringProperty,
        strings.endFrameStringProperty,
        strings.notSetStringProperty,
        model.intervalStartProperty,
        model.intervalEndProperty,
      ],
      (startPattern, endPattern, notSet, start, end) =>
        `${StringUtils.fillIn(startPattern, { frame: frameLabel(start, notSet) })}   ·   ${StringUtils.fillIn(endPattern, { frame: frameLabel(end, notSet) })}`,
    );
    const intervalStringProperty = new DerivedProperty(
      [
        strings.intervalStringProperty,
        strings.intervalHintStringProperty,
        model.intervalFramesProperty,
        model.intervalDurationProperty,
      ],
      (pattern, hint, frames, duration) =>
        frames === null || duration === null
          ? hint
          : StringUtils.fillIn(pattern, { frames: formatInteger(frames), time: formatFixed(duration, 4) }),
    );

    // ── Revolutions → period and angular speed ──────────────────────────────────
    const cyclesSpinner = new NumberSpinner(model.timerCyclesProperty, model.timerCyclesProperty.rangeProperty, {
      arrowsPosition: "leftRight",
      deltaValue: 0.5,
      numberDisplayOptions: {
        decimalPlaces: 1,
        textOptions: { font },
        minBackgroundWidth: 36,
      },
      accessibleName: a11y.timerCyclesStringProperty,
    });
    const periodStringProperty = new DerivedProperty(
      [
        strings.periodStringProperty,
        strings.periodHintStringProperty,
        model.periodProperty,
        model.angularSpeedProperty,
      ],
      (pattern, hint, period, omega) =>
        period === null || omega === null
          ? hint
          : StringUtils.fillIn(pattern, { period: formatFixed(period, 4), omega: formatFixed(omega, 3) }),
    );
    const cyclesNodes = model.showsTimerCycles
      ? [
          new HBox({
            spacing: 8,
            children: [cyclesSpinner, new Text(strings.cyclesStringProperty, { ...textOptions, maxWidth: 120 })],
          }),
          new Text(periodStringProperty, {
            font: new PhetFont({ size: PANEL_FONT_SIZE, weight: "bold" }),
            fill: VideoAnalysisColors.intervalColorProperty,
            maxWidth: CONTENT_WIDTH,
          }),
        ]
      : [];

    // Timing-only clips have no axis; clips without a scale in the picture have no scale or ruler.
    const hasScale = model.clip.hasScale !== false;
    const measuringRow = hasScale ? [new HBox({ spacing: 18, children: [scaleCheckbox, rulerCheckbox] })] : [];
    const toolRows = timingOnly
      ? measuringRow
      : [new HBox({ spacing: 14, align: "center", children: [axisCheckbox, reverseButton] }), ...measuringRow];

    super(
      new VBox({
        align: "left",
        spacing: 7,
        children: [
          ...(toolRows.length > 0
            ? [title, ...toolRows, new HSeparator({ stroke: VideoAnalysisColors.panelBorderColorProperty })]
            : []),
          new Text(strings.timerTitleStringProperty, {
            font: titleFont,
            fill: VideoAnalysisColors.textColorProperty,
            maxWidth: CONTENT_WIDTH,
          }),
          new HBox({ spacing: 6, children: [startButton, endButton, clearButton] }),
          new Text(endsStringProperty, { ...textOptions, maxWidth: CONTENT_WIDTH }),
          new Text(intervalStringProperty, {
            font: new PhetFont({ size: PANEL_FONT_SIZE, weight: "bold" }),
            fill: VideoAnalysisColors.intervalColorProperty,
            maxWidth: CONTENT_WIDTH,
          }),
          ...cyclesNodes,
        ],
      }),
      { minWidth: CONTROL_COLUMN_WIDTH, maxWidth: CONTROL_COLUMN_WIDTH },
    );

    this.traversalNodes = [
      ...(timingOnly ? [] : [axisCheckbox, reverseButton]),
      ...(hasScale ? [scaleCheckbox, rulerCheckbox] : []),
      startButton,
      endButton,
      clearButton,
      ...(model.showsTimerCycles ? [cyclesSpinner] : []),
    ];
  }
}
