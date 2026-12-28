/**
 * MarkingPanel.ts
 *
 * Chooses which object a click on the video marks (or Off), how many frames to advance after
 * each mark, and offers Undo / Delete / Clear for marked points.
 */

import { DerivedProperty, type TReadOnlyProperty } from "scenerystack/axon";
import { Circle, type Color, HBox, type Node, Text, VBox } from "scenerystack/scenery";
import { AquaRadioButtonGroup, RectangularRadioButtonGroup, TextPushButton } from "scenerystack/sun";
import { VideoAnalysisStrings } from "../i18n/VideoAnalysisStrings.js";
import type { Track } from "../model/Track.js";
import type { VideoAnalysisModel } from "../model/VideoAnalysisModel.js";
import {
  FLAT_PANEL_PUSH_BUTTON_OPTIONS,
  LIGHT_SURFACE_RADIO_BUTTON_OPTIONS,
  LIGHT_SURFACE_TEXT_FILL,
} from "../VideoAnalysisButtonOptions.js";
import VideoAnalysisColors from "../VideoAnalysisColors.js";
import { CONTROL_COLUMN_WIDTH, MARK_STEP_CHOICES } from "../VideoAnalysisConstants.js";
import { VideoAnalysisPanel } from "../VideoAnalysisPanel.js";
import { VIDEO_FONTS, VIDEO_MARGINS, VIDEO_SPACING } from "../VideoAnalysisViewConstants.js";

/** Inner width available to panel content (panel margins are 10 px a side). */
const CONTENT_WIDTH = CONTROL_COLUMN_WIDTH - 20;

export class MarkingPanel extends VideoAnalysisPanel {
  /** Interactive children in traversal order. */
  public readonly traversalNodes: Node[];

  public constructor(
    model: VideoAnalysisModel,
    trackNames: readonly TReadOnlyProperty<string>[],
    trackColors: readonly TReadOnlyProperty<Color>[],
  ) {
    const strings = VideoAnalysisStrings.getInstance().getMarking();
    const videoStrings = VideoAnalysisStrings.getInstance().getVideo();
    const a11yStrings = VideoAnalysisStrings.getInstance().getA11yStrings();
    const a11y = a11yStrings.controls;
    const responses = a11yStrings.responses;
    const font = VIDEO_FONTS.panel;
    const textOptions = { font, fill: VideoAnalysisColors.textColorProperty };

    const title = new Text(strings.titleStringProperty, {
      font: VIDEO_FONTS.title,
      fill: VideoAnalysisColors.textColorProperty,
      maxWidth: CONTENT_WIDTH,
    });

    // ── Which object ────────────────────────────────────────────────────────────
    const trackItems = [
      {
        value: null as Track | null,
        createNode: () => new Text(strings.offStringProperty, { ...textOptions, maxWidth: 60 }),
        options: { accessibleName: strings.offStringProperty },
      },
      ...model.tracks.map((track) => {
        const nameProperty = trackNames[track.index] ?? strings.offStringProperty;
        return {
          value: track as Track | null,
          createNode: () =>
            new HBox({
              spacing: VIDEO_SPACING.label,
              children: [
                new Circle(5, { fill: trackColors[track.index] ?? VideoAnalysisColors.trackAColorProperty }),
                new Text(nameProperty, { ...textOptions, maxWidth: 90 }),
              ],
            }),
          options: { accessibleName: nameProperty },
        };
      }),
    ];
    const trackRadioGroup = new AquaRadioButtonGroup(model.activeTrackProperty, trackItems, {
      orientation: "horizontal",
      spacing: VIDEO_SPACING.groups,
      radioButtonOptions: {
        radius: 7,
        selectedColor: VideoAnalysisColors.accentColorProperty,
        deselectedColor: VideoAnalysisColors.controlSurfaceColorProperty,
      },
      accessibleName: a11y.markTrackStringProperty,
      accessibleHelpText: a11y.markTrackHelpStringProperty,
      maxWidth: CONTENT_WIDTH,
    });

    // ── Advance after each mark ─────────────────────────────────────────────────
    const stepRadioGroup = new RectangularRadioButtonGroup(
      model.markStepProperty,
      MARK_STEP_CHOICES.map((step) => ({
        value: step as number,
        createNode: () => new Text(String(step), { font, fill: LIGHT_SURFACE_TEXT_FILL }),
        options: {
          accessibleName: new DerivedProperty([videoStrings.frameUnitStringProperty], (unit) => `${step} ${unit}`),
        },
      })),
      {
        orientation: "horizontal",
        spacing: VIDEO_SPACING.choices,
        radioButtonOptions: { ...LIGHT_SURFACE_RADIO_BUTTON_OPTIONS, xMargin: VIDEO_MARGINS.markStepX },
        accessibleName: a11y.markStepStringProperty,
      },
    );
    const stepRow = new HBox({
      spacing: VIDEO_SPACING.sections,
      children: [
        new Text(strings.advanceStringProperty, { ...textOptions, maxWidth: 80 }),
        stepRadioGroup,
        new Text(videoStrings.frameUnitStringProperty, { ...textOptions, maxWidth: 60 }),
      ],
    });

    // ── Undo / delete / clear ───────────────────────────────────────────────────
    const buttonOptions = {
      ...FLAT_PANEL_PUSH_BUTTON_OPTIONS,
      font,
      textFill: LIGHT_SURFACE_TEXT_FILL,
      xMargin: VIDEO_MARGINS.buttonX,
      yMargin: VIDEO_MARGINS.buttonY,
      maxTextWidth: 70,
    };
    const undoButton = new TextPushButton(strings.undoStringProperty, {
      ...buttonOptions,
      listener: () => model.undoMark(),
      enabledProperty: model.canUndoProperty,
      accessibleName: a11y.undoStringProperty,
      accessibleContextResponse: responses.markUndoneStringProperty,
    });
    // Enabled only while there is something to remove, so neither announces a removal that did not
    // happen. In profile mode Delete takes the latest point, whatever the frame.
    const markDependencies = [model.activeTrackProperty, model.frameIndexProperty, model.samplesVersionProperty];
    const canClearProperty = DerivedProperty.deriveAny(
      markDependencies,
      () => (model.activeTrackProperty.value?.count ?? 0) > 0,
    );
    const canDeleteProperty = DerivedProperty.deriveAny(markDependencies, () =>
      model.isProfileMode
        ? (model.activeTrackProperty.value?.count ?? 0) > 0
        : (model.activeTrackProperty.value?.getPoint(model.frameIndexProperty.value) ?? null) !== null,
    );
    const deleteButton = new TextPushButton(strings.deletePointStringProperty, {
      ...buttonOptions,
      listener: () => model.deletePointAtCurrentFrame(),
      enabledProperty: canDeleteProperty,
      accessibleName: a11y.deletePointStringProperty,
      accessibleContextResponse: responses.pointDeletedStringProperty,
    });
    const clearButton = new TextPushButton(strings.clearStringProperty, {
      ...buttonOptions,
      listener: () => model.clearActiveTrack(),
      enabledProperty: canClearProperty,
      accessibleName: a11y.clearStringProperty,
      accessibleContextResponse: responses.marksClearedStringProperty,
    });

    const hintStringProperty = new DerivedProperty(
      [model.clipProperty, strings.hintStringProperty, strings.profileHintStringProperty],
      (_clip, trajectoryHint, profileHint) => (model.isProfileMode ? profileHint : trajectoryHint),
    );
    const updateMode = () => {
      stepRow.visible = !model.isProfileMode;
    };
    model.clipProperty.link(updateMode);
    const hint = new Text(hintStringProperty, {
      font: VIDEO_FONTS.small,
      fill: VideoAnalysisColors.hintTextColorProperty,
      maxWidth: CONTENT_WIDTH,
    });

    super(
      new VBox({
        align: "left",
        spacing: VIDEO_SPACING.sections,
        children: [
          title,
          trackRadioGroup,
          stepRow,
          new HBox({ spacing: VIDEO_SPACING.controls, children: [undoButton, deleteButton, clearButton] }),
          hint,
        ],
      }),
      { minWidth: CONTROL_COLUMN_WIDTH, maxWidth: CONTROL_COLUMN_WIDTH },
    );

    this.disposeEmitter.addListener(() => {
      model.clipProperty.unlink(updateMode);
      hintStringProperty.dispose();
      deleteButton.dispose();
      clearButton.dispose();
      canDeleteProperty.dispose();
      canClearProperty.dispose();
    });
    this.traversalNodes = [trackRadioGroup, stepRadioGroup, undoButton, deleteButton, clearButton];
  }
}
