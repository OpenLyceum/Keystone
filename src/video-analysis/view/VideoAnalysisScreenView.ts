/**
 * VideoAnalysisScreenView.ts
 *
 * Layout shared by every video screen: the video stage at top left with its transport bar and
 * the graph/table panel underneath; the clip chooser (when a screen has variants), Mark
 * Positions, Tools and Check Your Calculation panels in a column on the right; Reset All at the
 * bottom right. Timing-only clips drop the marking and data panels.
 *
 * Global keys follow the handout's instructions for the original videos: Space plays and
 * pauses, ← / → step one frame (Shift for ten). They act only when no control has keyboard
 * focus, so they never steal arrow keys from a slider or a dragged handle.
 */

import type { TReadOnlyProperty } from "scenerystack/axon";
import { type Color, getPDOMFocusedNode, KeyboardListener, Node, VBox } from "scenerystack/scenery";
import { ResetAllButton } from "scenerystack/scenery-phet";
import { ScreenView, type ScreenViewOptions } from "scenerystack/sim";
import type { VideoAnalysisModel } from "../model/VideoAnalysisModel.js";
import { isTimingOnly } from "../model/VideoClip.js";
import { FLAT_RESET_ALL_BUTTON_OPTIONS } from "../VideoAnalysisButtonOptions.js";
import VideoAnalysisColors from "../VideoAnalysisColors.js";
import {
  CONTROL_COLUMN_WIDTH,
  LARGE_FRAME_STEP,
  LAYOUT_MARGIN,
  STAGE_SPACING,
  VIDEO_STAGE_WIDTH,
} from "../VideoAnalysisConstants.js";
import { VIDEO_SPACING } from "../VideoAnalysisViewConstants.js";
import { type CalculationRow, CalculationsAccordionBox } from "./CalculationsAccordionBox.js";
import { ClipVariantPanel } from "./ClipVariantPanel.js";
import { DataPanel } from "./DataPanel.js";
import { MarkingPanel } from "./MarkingPanel.js";
import { type Reading, ReadingsPanel } from "./ReadingsPanel.js";
import { ToolsPanel } from "./ToolsPanel.js";
import { VideoStageNode } from "./VideoStageNode.js";
import { VideoTransportNode } from "./VideoTransportNode.js";

export type VideoAnalysisScreenViewOptions = ScreenViewOptions & {
  /** Disable when the host already announces point placement per track. */
  readonly announcePointPlacement?: boolean;
  /** Display name of each tracked object, index-aligned with model.tracks. */
  readonly trackNames: readonly TReadOnlyProperty<string>[];
  /** Rows of the screen's "Check Your Calculation" box. */
  readonly calculationRows: readonly CalculationRow[];
  /** Preference: whether the "Check Your Calculation" box is shown. */
  readonly showCalculationsProperty: TReadOnlyProperty<boolean>;
  /** Names of the clip variants (index-aligned with model.clips); needed when there are several. */
  readonly clipNames?: readonly TReadOnlyProperty<string>[];
  /** Values the student reads off the video and types in ("Your Readings"). */
  readonly readings?: readonly Reading[];
  /** Colour of each track's marks and curves, index-aligned with model.tracks; replaces the default. */
  readonly trackColors?: readonly TReadOnlyProperty<Color>[];
};

/** Default track colours, index-aligned with model.tracks. */
const TRACK_COLORS: readonly TReadOnlyProperty<Color>[] = [
  VideoAnalysisColors.trackAColorProperty,
  VideoAnalysisColors.trackBColorProperty,
  VideoAnalysisColors.trackCColorProperty,
];

export class VideoAnalysisScreenView extends ScreenView {
  private readonly stage: VideoStageNode;
  private readonly dataPanel: DataPanel;
  private readonly calculationsBox: CalculationsAccordionBox;

  public constructor(model: VideoAnalysisModel, options: VideoAnalysisScreenViewOptions) {
    const {
      trackNames,
      calculationRows,
      showCalculationsProperty,
      clipNames,
      readings,
      announcePointPlacement,
      trackColors = TRACK_COLORS,
      ...screenViewOptions
    } = options;
    super(screenViewOptions);

    const stage = new VideoStageNode(model, trackColors, announcePointPlacement);
    this.stage = stage;
    stage.left = LAYOUT_MARGIN;
    stage.top = LAYOUT_MARGIN;

    const transport = new VideoTransportNode(model, trackColors);
    transport.left = stage.left;
    transport.top = stage.bottom + STAGE_SPACING;

    this.dataPanel = new DataPanel(model, trackNames, trackColors, VIDEO_STAGE_WIDTH);
    this.dataPanel.left = stage.left;
    this.dataPanel.top = transport.bottom + STAGE_SPACING;

    const timingOnly = isTimingOnly(model.clip);
    this.dataPanel.visible = !timingOnly;

    const clipPanel = model.clips.length > 1 && clipNames ? new ClipVariantPanel(model, clipNames) : null;
    const markingPanel = timingOnly ? null : new MarkingPanel(model, trackNames, trackColors);
    // Readings sit under the video when there is no data panel there, else in the right column.
    const readingsPanel =
      readings && readings.length > 0
        ? new ReadingsPanel(model, readings, timingOnly ? VIDEO_STAGE_WIDTH : CONTROL_COLUMN_WIDTH)
        : null;
    if (readingsPanel && timingOnly) {
      readingsPanel.left = stage.left;
      readingsPanel.top = transport.bottom + STAGE_SPACING;
    }
    const toolsPanel = new ToolsPanel(model);
    this.calculationsBox = new CalculationsAccordionBox(calculationRows, showCalculationsProperty);
    const controlColumn = new VBox({
      align: "left",
      spacing: VIDEO_SPACING.sections,
      children: [
        ...(clipPanel ? [clipPanel] : []),
        ...(markingPanel ? [markingPanel] : []),
        ...(readingsPanel && !timingOnly ? [readingsPanel] : []),
        toolsPanel,
        this.calculationsBox,
      ],
    });
    controlColumn.left = stage.right + LAYOUT_MARGIN;
    controlColumn.top = LAYOUT_MARGIN;

    const resetAllButton = new ResetAllButton({
      ...FLAT_RESET_ALL_BUTTON_OPTIONS,
      radius: 20,
      listener: () => {
        this.interruptSubtreeInput();
        model.reset();
        this.reset();
      },
      right: this.layoutBounds.maxX - LAYOUT_MARGIN,
      bottom: this.layoutBounds.maxY - LAYOUT_MARGIN,
    });

    // A tall column (marking, readings, tools, an expanded calculation box) scales down rather than
    // run under the Reset All button.
    controlColumn.maxHeight = resetAllButton.top - LAYOUT_MARGIN - controlColumn.top;

    this.children = [
      stage,
      transport,
      this.dataPanel,
      ...(readingsPanel && timingOnly ? [readingsPanel] : []),
      controlColumn,
      resetAllButton,
    ];

    // ── Global video keys ───────────────────────────────────────────────────────
    // ScreenViews live for the whole sim, so this global listener is never disposed.
    KeyboardListener.createGlobal(this, {
      keys: ["space", "arrowLeft", "arrowRight", "shift+arrowLeft", "shift+arrowRight"],
      fire: (_event, keysPressed) => {
        if (getPDOMFocusedNode() !== null) {
          return;
        }
        if (keysPressed === "space") {
          model.togglePlaying();
        } else {
          const size = keysPressed.startsWith("shift") ? LARGE_FRAME_STEP : 1;
          model.stepFrames(keysPressed.endsWith("Left") ? -size : size);
        }
      },
    });

    // ── Traversal order: video tools, transport, marking, tools, data, calc, reset ──
    this.addChild(
      new Node({
        pdomOrder: [
          ...(clipPanel ? clipPanel.traversalNodes : []),
          ...transport.traversalNodes,
          ...(markingPanel ? markingPanel.traversalNodes : []),
          ...(readingsPanel ? readingsPanel.traversalNodes : []),
          ...stage.traversalNodes,
          ...toolsPanel.traversalNodes,
          ...(timingOnly ? [] : this.dataPanel.traversalNodes),
          this.calculationsBox,
          resetAllButton,
        ],
      }),
    );
  }

  /** Resets view-only state (keyboard marker, graph/table choice, calculation box expansion). */
  public reset(): void {
    this.stage.reset();
    this.dataPanel.dataViewProperty.reset();
    this.calculationsBox.reset();
  }
}
