/**
 * VideoAnalysisKeyboardHelpContent.ts
 *
 * Keyboard help shared by every video screen (they offer the same tools). Each screen's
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
  TextKeyNode,
  TwoColumnKeyboardHelpContent,
} from "scenerystack/scenery-phet";
import { VideoAnalysisStrings } from "../i18n/VideoAnalysisStrings.js";

export class VideoAnalysisKeyboardHelpContent extends TwoColumnKeyboardHelpContent {
  public constructor() {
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

    const markingSection = new KeyboardHelpSection(strings.markingTitleStringProperty, [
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

    const graphSection = new KeyboardHelpSection(strings.graphTitleStringProperty, [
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

    super(
      [
        videoSection,
        markingSection,
        new SliderControlsKeyboardHelpSection({ arrowKeyIconDisplay: ArrowKeyIconDisplay.LEFT_RIGHT }),
      ],
      [
        graphSection,
        new MoveDraggableItemsKeyboardHelpSection(),
        new BasicActionsKeyboardHelpSection({ withCheckboxContent: true }),
      ],
    );
  }
}
