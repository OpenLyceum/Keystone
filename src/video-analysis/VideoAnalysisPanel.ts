/**
 * VideoAnalysisPanel.ts
 *
 * A pre-themed Panel that automatically uses VideoAnalysisColors for background and
 * border. Use this for all control panels and info boxes in the sim so that
 * default / projector mode switching is handled automatically.
 *
 * ── Basic usage ───────────────────────────────────────────────────────────────
 *
 *   import { VideoAnalysisPanel } from "@openlyceum/keystone/video-analysis/VideoAnalysisPanel.js";
 *   import { VBox, Text } from "scenerystack/scenery";
 *
 *   const content = new VBox({
 *     children: [ new Text("label"), slider ],
 *     spacing: 8,
 *   });
 *   const panel = new VideoAnalysisPanel(content);
 *
 * ── Overriding defaults ───────────────────────────────────────────────────────
 *
 *   // Wider margins, sharper corners, custom stroke
 *   const panel = new VideoAnalysisPanel(content, { xMargin: 20, cornerRadius: 0 });
 *
 *   // Transparent background (decorative border only)
 *   const panel = new VideoAnalysisPanel(content, { fill: "transparent" });
 */

import { type EmptySelfOptions, optionize } from "scenerystack/phet-core";
import type { Node } from "scenerystack/scenery";
import { Panel, type PanelOptions } from "scenerystack/sun";
import VideoAnalysisColors from "./VideoAnalysisColors.js";
import { PANEL_CORNER_RADIUS } from "./VideoAnalysisConstants.js";

import { VIDEO_MARGINS } from "./VideoAnalysisViewConstants.js";

export type VideoAnalysisPanelOptions = PanelOptions;

export class VideoAnalysisPanel extends Panel {
  /** The content node, disposed with the panel. */
  private readonly panelContent: Node;

  public constructor(content: Node, providedOptions?: VideoAnalysisPanelOptions) {
    const options = optionize<VideoAnalysisPanelOptions, EmptySelfOptions, PanelOptions>()(
      {
        fill: VideoAnalysisColors.panelBackgroundColorProperty,
        stroke: VideoAnalysisColors.panelBorderColorProperty,
        cornerRadius: PANEL_CORNER_RADIUS,
        xMargin: VIDEO_MARGINS.panelX,
        yMargin: VIDEO_MARGINS.panelY,
      },
      providedOptions,
    );
    super(content, options);
    this.panelContent = content;
  }

  /**
   * Disposes the panel, then every node of its content. Node.dispose() only
   * detaches children, so labels, readouts and buttons linked to global string, colour or model
   * Properties would otherwise keep the panel reachable through those links.
   */
  public override dispose(): void {
    const content = this.panelContent;
    super.dispose();
    // Top-down: a composite control (spinner, button) disposes its own parts, which are then
    // skipped; plain containers leave their children, which are visited next.
    const disposeTree = (node: Node) => {
      const children = [...node.children];
      if (!node.isDisposed) {
        node.dispose();
      }
      for (const child of children) {
        if (!child.isDisposed) {
          disposeTree(child);
        }
      }
    };
    disposeTree(content);
  }
}
