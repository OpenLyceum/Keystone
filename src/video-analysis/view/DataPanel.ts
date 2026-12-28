/**
 * DataPanel.ts
 *
 * The panel under the video: a Graph / Table switch, the graphed quantity (x–t or v–t), the fit
 * (line, parabola, sinusoid) with its equation and each track's parameters ± standard error, a
 * Copy Data button that puts the marked data on the clipboard as tab-separated text (pastes
 * straight into a spreadsheet), and the graph or table itself.
 */

import {
  BooleanProperty,
  DerivedProperty,
  StringUnionProperty,
  stepTimer,
  type TReadOnlyProperty,
} from "scenerystack/axon";
import { StringUtils } from "scenerystack/phetcommon";
import { type Color, HBox, Node, RichText, Text, VBox } from "scenerystack/scenery";
import { RectangularRadioButtonGroup, TextPushButton } from "scenerystack/sun";
import { VideoAnalysisStrings } from "../i18n/VideoAnalysisStrings.js";
import type { FitKind } from "../model/fits.js";
import { getMinimumFitMarks, measureFit } from "../model/measuredFit.js";
import type { GraphQuantity, VideoAnalysisModel } from "../model/VideoAnalysisModel.js";
import {
  FLAT_PANEL_PUSH_BUTTON_OPTIONS,
  LIGHT_SURFACE_RADIO_BUTTON_OPTIONS,
  LIGHT_SURFACE_TEXT_FILL,
} from "../VideoAnalysisButtonOptions.js";
import VideoAnalysisColors from "../VideoAnalysisColors.js";
import { FIT_READOUT_LINE_HEIGHT, GRAPH_HEIGHT, MIN_GRAPH_HEIGHT } from "../VideoAnalysisConstants.js";
import { VideoAnalysisPanel } from "../VideoAnalysisPanel.js";
import { VIDEO_FONTS, VIDEO_MARGINS, VIDEO_SPACING } from "../VideoAnalysisViewConstants.js";
import { DataTableNode } from "./DataTableNode.js";
import { formatFixed, formatSignificant, formatWithUncertainty, toPlainText } from "./formatNumber.js";
import { MotionGraphNode } from "./MotionGraphNode.js";

/** How long the Copy button says "Copied", s. */
const COPIED_FEEDBACK_SECONDS = 1.5;

/** Room left of the plot for the rotated axis label and tick labels, px. */
const GRAPH_LEFT_GUTTER = 52;

export type DataView = "graph" | "table";

/** Parameter symbols, in the order the fit library returns them. */
const PARAMETER_SYMBOLS: Record<FitKind, readonly string[]> = {
  linear: ["A", "B"],
  quadratic: ["A", "B", "C"],
  sinusoid: ["A", "ω", "φ", "D"],
};

type UnitStrings = {
  readonly mStringProperty: TReadOnlyProperty<string>;
  readonly mPerSStringProperty: TReadOnlyProperty<string>;
  readonly mPerS2StringProperty: TReadOnlyProperty<string>;
  readonly mPerS3StringProperty: TReadOnlyProperty<string>;
  readonly radPerSStringProperty: TReadOnlyProperty<string>;
  readonly radStringProperty: TReadOnlyProperty<string>;
  readonly radPerS2StringProperty: TReadOnlyProperty<string>;
  readonly radPerS3StringProperty: TReadOnlyProperty<string>;
  readonly perMStringProperty: TReadOnlyProperty<string>;
};

/**
 * Units of each fit parameter. A coefficient of tⁿ carries the plotted quantity's unit divided
 * by sⁿ (x in m, v in m/s); the sinusoid's ω and φ are rad/s and rad.
 */
function parameterUnits(kind: FitKind, quantity: GraphQuantity, units: UnitStrings): string[] {
  const ladder =
    quantity === "angle" || quantity === "angularVelocity"
      ? [
          units.radStringProperty.value,
          units.radPerSStringProperty.value,
          units.radPerS2StringProperty.value,
          units.radPerS3StringProperty.value,
        ]
      : [
          units.mStringProperty.value,
          units.mPerSStringProperty.value,
          units.mPerS2StringProperty.value,
          units.mPerS3StringProperty.value,
        ];
  const base = quantity === "velocity" || quantity === "angularVelocity" ? 1 : 0;
  const withPower = (power: number) =>
    quantity === "profile"
      ? ([units.mStringProperty.value, "", units.perMStringProperty.value][power] ?? "")
      : (ladder[base + power] ?? "");
  if (kind === "linear") {
    return [withPower(1), withPower(0)];
  }
  if (kind === "quadratic") {
    return [withPower(2), withPower(1), withPower(0)];
  }
  return [
    withPower(0),
    quantity === "profile" ? "" : units.radPerSStringProperty.value,
    units.radStringProperty.value,
    withPower(0),
  ];
}

export class DataPanel extends VideoAnalysisPanel {
  /** Interactive children in traversal order. */
  public readonly traversalNodes: Node[];

  /** Whether the graph or the table is shown (view state, reset by the screen view). */
  public readonly dataViewProperty: StringUnionProperty<DataView>;

  public constructor(
    model: VideoAnalysisModel,
    trackNames: readonly TReadOnlyProperty<string>[],
    trackColors: readonly TReadOnlyProperty<Color>[],
    panelWidth: number,
  ) {
    const strings = VideoAnalysisStrings.getInstance().getData();
    const a11y = VideoAnalysisStrings.getInstance().getA11yStrings().controls;
    const font = VIDEO_FONTS.panel;
    const contentWidth = panelWidth - 20;

    const dataViewProperty = new StringUnionProperty<DataView>("graph", { validValues: ["graph", "table"] });
    const viewRadioGroup = new RectangularRadioButtonGroup<DataView>(
      dataViewProperty,
      [
        {
          value: "graph",
          createNode: () =>
            new Text(strings.graphStringProperty, { font, fill: LIGHT_SURFACE_TEXT_FILL, maxWidth: 60 }),
          options: { accessibleName: strings.graphStringProperty },
        },
        {
          value: "table",
          createNode: () =>
            new Text(strings.tableStringProperty, { font, fill: LIGHT_SURFACE_TEXT_FILL, maxWidth: 60 }),
          options: { accessibleName: strings.tableStringProperty },
        },
      ],
      {
        orientation: "horizontal",
        spacing: VIDEO_SPACING.dataSwitches,
        radioButtonOptions: { ...LIGHT_SURFACE_RADIO_BUTTON_OPTIONS, xMargin: VIDEO_MARGINS.buttonX },
        accessibleName: a11y.dataViewStringProperty,
      },
    );

    // ── Graphed quantity and fit kind ───────────────────────────────────────────
    const radioOptions = {
      orientation: "horizontal" as const,
      spacing: VIDEO_SPACING.dataSwitches,
      radioButtonOptions: { ...LIGHT_SURFACE_RADIO_BUTTON_OPTIONS, xMargin: VIDEO_MARGINS.compactButtonX },
    };
    const smallLabel = (stringProperty: TReadOnlyProperty<string>) =>
      new RichText(stringProperty, { font, fill: LIGHT_SURFACE_TEXT_FILL, maxWidth: 70 });
    const quantityLabels: Record<GraphQuantity, TReadOnlyProperty<string>> = {
      position: strings.positionGraphStringProperty,
      velocity: strings.velocityGraphStringProperty,
      angle: strings.angleGraphStringProperty,
      angularVelocity: strings.angularVelocityGraphStringProperty,
      radius: strings.radiusGraphStringProperty,
      profile: strings.profileGraphStringProperty,
    };
    const quantityRadioGroup = new RectangularRadioButtonGroup<GraphQuantity>(
      model.graphQuantityProperty,
      model.graphQuantities.map((quantity) => ({
        value: quantity,
        createNode: () => smallLabel(quantityLabels[quantity]),
        options: { accessibleName: quantityLabels[quantity] },
      })),
      { ...radioOptions, accessibleName: a11y.graphQuantityStringProperty, visible: model.graphQuantities.length > 1 },
    );
    const fitLabels: Record<FitKind, TReadOnlyProperty<string>> = {
      linear: strings.fitLinearStringProperty,
      quadratic: strings.fitQuadraticStringProperty,
      sinusoid: strings.fitSinusoidStringProperty,
    };
    const fitRadioGroup = new RectangularRadioButtonGroup<FitKind>(
      model.fitKindProperty,
      model.fitKinds.map((kind) => ({
        value: kind,
        createNode: () => smallLabel(fitLabels[kind]),
        options: { accessibleName: fitLabels[kind] },
      })),
      { ...radioOptions, accessibleName: a11y.fitKindStringProperty, visible: model.fitKinds.length > 1 },
    );

    // ── Fit equation and per-track parameters ───────────────────────────────────
    const equationStringProperty = DerivedProperty.deriveAny(
      [
        model.fitKindProperty,
        model.graphQuantityProperty,
        strings.equationLinearStringProperty,
        strings.equationQuadraticStringProperty,
        strings.equationSinusoidStringProperty,
        strings.positionSymbolStringProperty,
        strings.velocitySymbolStringProperty,
        strings.angleSymbolStringProperty,
        strings.angularVelocitySymbolStringProperty,
        strings.radiusSymbolStringProperty,
        strings.profileSymbolStringProperty,
        strings.timeVariableStringProperty,
        strings.profileVariableStringProperty,
      ],
      () => {
        const pattern = {
          linear: strings.equationLinearStringProperty.value,
          quadratic: strings.equationQuadraticStringProperty.value,
          sinusoid: strings.equationSinusoidStringProperty.value,
        }[model.fitKindProperty.value];
        const symbol = {
          position: strings.positionSymbolStringProperty.value,
          velocity: strings.velocitySymbolStringProperty.value,
          angle: strings.angleSymbolStringProperty.value,
          angularVelocity: strings.angularVelocitySymbolStringProperty.value,
          radius: strings.radiusSymbolStringProperty.value,
          profile: strings.profileSymbolStringProperty.value,
        }[model.graphQuantityProperty.value];
        const variable = model.graphUsesTime
          ? strings.timeVariableStringProperty.value
          : strings.profileVariableStringProperty.value;
        return StringUtils.fillIn(pattern, { q: symbol, v: variable });
      },
    );
    const equationText = new RichText(equationStringProperty, {
      font: VIDEO_FONTS.smallBold,
      fill: VideoAnalysisColors.textColorProperty,
      maxWidth: 170,
    });

    const unitStrings = strings.units;
    const fitStringProperties = model.tracks.map((track) => {
      const nameProperty = trackNames[track.index] ?? strings.graphStringProperty;
      const fitProperty = model.fitProperties[track.index];
      return DerivedProperty.deriveAny(
        [
          strings.fitParametersStringProperty,
          strings.fitParametersWindowStringProperty,
          model.fitWindowRestrictedProperty,
          strings.parameterStringProperty,
          strings.parameterExactStringProperty,
          strings.fitNeedsPointsStringProperty,
          strings.fitNeedsOscillationStringProperty,
          nameProperty,
          model.fitKindProperty,
          model.graphQuantityProperty,
          ...Object.values(unitStrings),
          ...(fitProperty ? [fitProperty] : []),
        ],
        () => {
          const name = nameProperty.value;
          const kind = model.fitKindProperty.value;
          const quantity = model.graphQuantityProperty.value;
          const result = fitProperty?.value ?? null;
          if (result === null) {
            const pattern =
              kind === "sinusoid" ? strings.fitNeedsOscillationStringProperty : strings.fitNeedsPointsStringProperty;
            return StringUtils.fillIn(pattern.value, {
              name,
              count: getMinimumFitMarks(kind, quantity),
            });
          }
          const units = parameterUnits(kind, quantity, unitStrings);
          const parameters = measureFit(result, quantity).map((parameter, i) => {
            const symbol = PARAMETER_SYMBOLS[kind][i] ?? "";
            const unit = units[i] ?? "";
            const value = formatSignificant(parameter.value, 3);
            if (parameter.uncertainty === null) {
              return StringUtils.fillIn(strings.parameterExactStringProperty.value, { symbol, value, unit });
            }
            const formatted = formatWithUncertainty(parameter.value, parameter.uncertainty);
            return StringUtils.fillIn(strings.parameterStringProperty.value, {
              symbol,
              value: formatted.value,
              uncertainty: formatted.uncertainty,
              unit,
            });
          });
          const values = { name, parameters: parameters.join(",  "), count: result.count };
          if (!(model.graphUsesTime && model.fitWindowRestrictedProperty.value)) {
            return StringUtils.fillIn(strings.fitParametersStringProperty.value, values);
          }
          const window = model.fitTimeRange;
          return StringUtils.fillIn(strings.fitParametersWindowStringProperty.value, {
            ...values,
            start: formatFixed(window.min, 3),
            end: formatFixed(window.max, 3),
          });
        },
      );
    });
    // "Fit all points" appears once the fit window leaves part of the clip out, with the window.
    const fitAllButton = new TextPushButton(strings.fitAllStringProperty, {
      ...FLAT_PANEL_PUSH_BUTTON_OPTIONS,
      font: VIDEO_FONTS.caption,
      textFill: LIGHT_SURFACE_TEXT_FILL,
      xMargin: VIDEO_MARGINS.compactButtonX,
      yMargin: VIDEO_MARGINS.compactButtonY,
      maxTextWidth: 110,
      accessibleName: a11y.fitAllStringProperty,
      listener: () => model.resetFitWindow(),
    });
    const fitAllVisibility = () => {
      fitAllButton.visible =
        model.graphUsesTime && model.fitWindowRestrictedProperty.value && dataViewProperty.value === "graph";
    };
    model.fitWindowRestrictedProperty.link(fitAllVisibility);
    model.graphQuantityProperty.lazyLink(fitAllVisibility);
    const fitReadouts = new VBox({
      align: "left",
      spacing: VIDEO_SPACING.fitReadouts,
      children: [
        ...fitStringProperties.map((property, i) => {
          const accessibleTextProperty = new DerivedProperty([property], toPlainText);
          const text = new RichText(property, {
            font: VIDEO_FONTS.smallBold,
            fill: trackColors[i] ?? VideoAnalysisColors.textColorProperty,
            maxWidth: contentWidth,
            accessibleParagraph: accessibleTextProperty,
          });
          text.disposeEmitter.addListener(() => accessibleTextProperty.dispose());
          return text;
        }),
      ],
    });

    // ── Copy ────────────────────────────────────────────────────────────────────
    const copiedProperty = new BooleanProperty(false);
    const copyLabelProperty = new DerivedProperty(
      [copiedProperty, strings.copyStringProperty, strings.copiedStringProperty],
      (copied, copy, copiedLabel) => (copied ? copiedLabel : copy),
    );
    const copyButton = new TextPushButton(copyLabelProperty, {
      ...FLAT_PANEL_PUSH_BUTTON_OPTIONS,
      font,
      textFill: LIGHT_SURFACE_TEXT_FILL,
      xMargin: VIDEO_MARGINS.buttonX,
      yMargin: VIDEO_MARGINS.buttonY,
      maxTextWidth: 90,
      accessibleName: a11y.copyStringProperty,
      listener: () => {
        const text = table.toTabSeparated();
        // Clipboard access can be refused (insecure context, permissions); the button then
        // simply does not confirm.
        navigator.clipboard
          ?.writeText(text)
          .then(() => {
            copiedProperty.value = true;
            stepTimer.setTimeout(() => {
              copiedProperty.value = false;
            }, COPIED_FEEDBACK_SECONDS * 1000);
          })
          .catch(() => undefined);
      },
    });

    // Switches on the left; the copy button pinned to the right edge; fit readouts underneath.
    const headerLeft = new HBox({
      spacing: VIDEO_SPACING.groups,
      align: "center",
      children: [viewRadioGroup, quantityRadioGroup, fitRadioGroup, equationText],
    });
    // The equation takes whatever width the switches and the copy button leave.
    const headerSpacing = VIDEO_SPACING.groups;
    const switchesWidth = [viewRadioGroup, quantityRadioGroup, fitRadioGroup]
      .filter((node) => node.visible)
      .reduce((sum, node) => sum + node.width + headerSpacing, 0);
    equationText.maxWidth = Math.max(contentWidth - copyButton.width - headerSpacing - switchesWidth, 60);
    const header = new Node({ children: [headerLeft, copyButton] });
    headerLeft.boundsProperty.link((bounds) => {
      copyButton.right = contentWidth;
      copyButton.centerY = bounds.centerY;
    });

    // ── Graph / table ───────────────────────────────────────────────────────────
    const graphWidth = contentWidth - GRAPH_LEFT_GUTTER;
    // Each fit readout beyond the first takes a line, so the graph gives up that height to keep
    // the panel inside the screen.
    const graphHeight = Math.max(
      GRAPH_HEIGHT - FIT_READOUT_LINE_HEIGHT * Math.max(model.tracks.length - 1, 0),
      MIN_GRAPH_HEIGHT,
    );
    const graph = new MotionGraphNode(model, trackColors, graphWidth, graphHeight);
    graph.x = GRAPH_LEFT_GUTTER;
    const table = new DataTableNode(model, trackNames, trackColors, contentWidth, graphHeight + 16);
    // Floats in the plot's top-left corner (usually empty for motion that starts near zero),
    // only while the fit window leaves points out.
    fitAllButton.left = GRAPH_LEFT_GUTTER + 4;
    fitAllButton.top = 4;
    const viewArea = new Node({ children: [graph, table, fitAllButton] });
    dataViewProperty.link((view) => {
      graph.visible = view === "graph";
      fitAllVisibility();
      table.visible = view === "table";
    });

    super(new VBox({ align: "left", spacing: VIDEO_SPACING.controls, children: [header, fitReadouts, viewArea] }), {
      minWidth: panelWidth,
      maxWidth: panelWidth,
      yMargin: VIDEO_MARGINS.dataPanelY,
    });

    this.dataViewProperty = dataViewProperty;
    this.disposeEmitter.addListener(() => {
      model.fitWindowRestrictedProperty.unlink(fitAllVisibility);
      model.graphQuantityProperty.unlink(fitAllVisibility);
      equationStringProperty.dispose();
      // Before the strings they show, which their accessible text is linked to.
      for (const readout of [...fitReadouts.children]) {
        readout.dispose();
      }
      for (const property of fitStringProperties) {
        property.dispose();
      }
    });
    this.traversalNodes = [
      viewRadioGroup,
      quantityRadioGroup,
      fitRadioGroup,
      fitReadouts,
      copyButton,
      ...graph.fitWindowHandles,
      fitAllButton,
      table,
    ];
  }
}
