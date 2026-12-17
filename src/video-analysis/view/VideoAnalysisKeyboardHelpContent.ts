/**
 * VideoAnalysisKeyboardHelpContent.ts
 *
 * Keyboard help shared by every video screen. Each screen's
 * `<Screen>KeyboardHelpContent` extends this so the per-screen convention is kept.
 */
import {
  ArrowKeyIconDisplay,
  BasicActionsKeyboardHelpSection,
  KeyboardHelpIconFactory,
  KeyboardHelpSection,
  KeyboardHelpSectionRow,
  MoveDraggableItemsKeyboardHelpSection,
  SliderControlsKeyboardHelpSection,
  SpinnerControlsKeyboardHelpSection,
  TextKeyNode,
  TimeControlsKeyboardHelpSection,
  TwoColumnKeyboardHelpContent,
} from "scenerystack/scenery-phet";
import { VideoAnalysisStrings } from "../i18n/VideoAnalysisStrings.js";

export class VideoAnalysisKeyboardHelpContent extends TwoColumnKeyboardHelpContent {
  public constructor({
    mode = "tracking",
    hasSpinner = false,
  }: {
    mode?: "tracking" | "timing" | "profile";
    hasSpinner?: boolean;
  } = {}) {
    const strings = VideoAnalysisStrings.getInstance().getKeyboardHelp();

    const videoSection = new KeyboardHelpSection(strings.videoTitleStringProperty, [
      KeyboardHelpSectionRow.labelWithIcon(strings.playPauseStringProperty, TextKeyNode.space()),
      KeyboardHelpSectionRow.labelWithIcon(
        strings.stepFrameStringProperty,
        KeyboardHelpIconFactory.leftRightArrowKeysRowIcon(),
      ),
      KeyboardHelpSectionRow.labelWithIcon(
        strings.stepTenFramesStringProperty,
        KeyboardHelpIconFactory.shiftPlusIcon(KeyboardHelpIconFactory.leftRightArrowKeysRowIcon()),
      ),
    ]);

    const markingSection =
      mode === "timing"
        ? null
        : new KeyboardHelpSection(strings.markingTitleStringProperty, [
            KeyboardHelpSectionRow.labelWithIcon(
              strings.moveMarkerStringProperty,
              KeyboardHelpIconFactory.arrowKeysRowIcon(),
            ),
            KeyboardHelpSectionRow.labelWithIcon(
              strings.moveMarkerSlowlyStringProperty,
              KeyboardHelpIconFactory.shiftPlusIcon(KeyboardHelpIconFactory.arrowKeysRowIcon()),
            ),
            KeyboardHelpSectionRow.labelWithIconList(strings.placeMarkStringProperty, [
              TextKeyNode.enter(),
              TextKeyNode.space(),
            ]),
          ]);

    const graphSection =
      mode !== "tracking"
        ? null
        : new KeyboardHelpSection(strings.graphTitleStringProperty, [
            KeyboardHelpSectionRow.labelWithIcon(
              strings.moveFitHandleStringProperty,
              KeyboardHelpIconFactory.leftRightArrowKeysRowIcon(),
            ),
            KeyboardHelpSectionRow.labelWithIcon(
              strings.moveFitHandleTenStringProperty,
              KeyboardHelpIconFactory.shiftPlusIcon(KeyboardHelpIconFactory.leftRightArrowKeysRowIcon()),
            ),
            KeyboardHelpSectionRow.labelWithIconList(strings.fitHandleEndsStringProperty, [
              TextKeyNode.home(),
              TextKeyNode.end(),
            ]),
          ]);

    const spinnerSections = hasSpinner
      ? [new SpinnerControlsKeyboardHelpSection({ includeSmallerStepsRow: false })]
      : [];
    super(
      [
        videoSection,
        new TimeControlsKeyboardHelpSection(),
        ...(markingSection ? [markingSection] : []),
        new SliderControlsKeyboardHelpSection({
          arrowKeyIconDisplay: ArrowKeyIconDisplay.LEFT_RIGHT,
          includeSmallerStepsRow: false,
        }),
      ],
      [
        ...(graphSection ? [graphSection] : []),
        ...(mode === "timing" ? [] : [new MoveDraggableItemsKeyboardHelpSection()]),
        ...spinnerSections,
        new BasicActionsKeyboardHelpSection({ withCheckboxContent: mode !== "timing" }),
      ],
    );
  }
}
