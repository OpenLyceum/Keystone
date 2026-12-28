/**
 * DataTableNode.ts
 *
 * The marked data as a table: frame (numbered like the video's counter), real time, and one
 * column per track: the measured quantity behind the graph (x for x–t and v–t, θ for θ–t and ω–t,
 * r for r–t). It shows a window of rows centred on the current frame, so
 * stepping through the video scrolls the table; clicking a row jumps to that frame.
 * Profile tables show numbered x/y samples and page independently of the current video frame.
 */

import { DerivedProperty, Multilink, type TReadOnlyProperty } from "scenerystack/axon";
import { StringUtils } from "scenerystack/phetcommon";
import { type Color, Node, Rectangle, Text, VBox } from "scenerystack/scenery";
import { TextPushButton } from "scenerystack/sun";
import { VideoAnalysisStrings } from "../i18n/VideoAnalysisStrings.js";
import type { Track } from "../model/Track.js";
import type { PositionSample, VideoAnalysisModel } from "../model/VideoAnalysisModel.js";
import { FLAT_PANEL_PUSH_BUTTON_OPTIONS, LIGHT_SURFACE_TEXT_FILL } from "../VideoAnalysisButtonOptions.js";
import VideoAnalysisColors from "../VideoAnalysisColors.js";
import { TABLE_VISIBLE_ROWS } from "../VideoAnalysisConstants.js";
import { VIDEO_FONTS, VIDEO_MARGINS, VIDEO_SPACING } from "../VideoAnalysisViewConstants.js";
import { formatFixed, formatSignedInteger } from "./formatNumber.js";

const FONT = VIDEO_FONTS.small;
const HEADER_FONT = VIDEO_FONTS.smallBold;
/** Decimal places of an angle, rad, and the fewest of a position, m. */
const VALUE_DECIMALS = 3;
const PAGE_BUTTONS_WIDTH = 118;
const PAGE_BUTTONS_MARGIN = VIDEO_MARGINS.buttonX;

export class DataTableNode extends Node {
  private readonly disposeDataTableNode: () => void;
  public readonly toTabSeparated: () => string;

  public constructor(
    model: VideoAnalysisModel,
    trackNames: readonly TReadOnlyProperty<string>[],
    trackColors: readonly TReadOnlyProperty<Color>[],
    viewWidth: number,
    viewHeight: number,
  ) {
    super();
    const strings = VideoAnalysisStrings.getInstance().getData();

    const columnWidth = () =>
      model.isProfileMode
        ? (viewWidth - PAGE_BUTTONS_WIDTH) / (1 + 2 * model.tracks.length)
        : viewWidth / (2 + model.tracks.length);
    const rowHeight = viewHeight / (TABLE_VISIBLE_ROWS + 1);

    const background = new Rectangle(0, 0, viewWidth, viewHeight, {
      fill: VideoAnalysisColors.graphBackgroundColorProperty,
      stroke: VideoAnalysisColors.panelBorderColorProperty,
    });
    const highlight = new Rectangle(0, 0, viewWidth, rowHeight, {
      fill: VideoAnalysisColors.tableHighlightColorProperty,
      visible: false,
      pickable: false,
    });

    const cellText = (column: number, row: number, text: string | TReadOnlyProperty<string>, header: boolean) => {
      const trackIndex = model.isProfileMode ? Math.floor((column - 1) / 2) : column - 2;
      const color = header && trackIndex >= 0 ? trackColors[trackIndex] : undefined;
      const node = new Text(text, {
        font: header ? HEADER_FONT : FONT,
        fill: color ?? VideoAnalysisColors.textColorProperty,
        maxWidth: columnWidth() - 8,
      });
      node.centerX = columnWidth() * (column + 0.5);
      node.centerY = rowHeight * (row + 0.5);
      return node;
    };

    const positionHeaders = model.tracks.map(
      (track) =>
        new DerivedProperty(
          [strings.positionHeaderStringProperty, trackNames[track.index] ?? strings.positionAxisStringProperty],
          (pattern: string, name: string) => StringUtils.fillIn(pattern, { name }),
        ),
    );
    const yHeaders = model.tracks.map(
      (track) =>
        new DerivedProperty(
          [strings.yHeaderStringProperty, trackNames[track.index] ?? strings.profileYAxisStringProperty],
          (pattern, name) => StringUtils.fillIn(pattern, { name }),
        ),
    );
    this.toTabSeparated = () =>
      model.toTabSeparated({
        frame: strings.frameHeaderStringProperty.value,
        time: strings.timeHeaderStringProperty.value,
        point: strings.pointHeaderStringProperty.value,
        x: positionHeaders.map((property) => property.value),
        y: yHeaders.map((property) => property.value),
      });
    const createHeaders = (patternProperty: TReadOnlyProperty<string>, axisProperty: TReadOnlyProperty<string>) =>
      model.tracks.map(
        (track) =>
          new DerivedProperty([patternProperty, trackNames[track.index] ?? axisProperty], (pattern, name) =>
            StringUtils.fillIn(pattern, { name }),
          ),
      );
    const angleHeaders = createHeaders(strings.angleHeaderStringProperty, strings.angleAxisStringProperty);
    const radiusHeaders = createHeaders(strings.radiusHeaderStringProperty, strings.radiusAxisStringProperty);
    /** Column headers and values (by frame) of the measured quantity behind the graph. */
    const measuredColumn = () => {
      const quantity = model.graphQuantityProperty.value;
      if (quantity === "angle" || quantity === "angularVelocity") {
        return {
          headers: angleHeaders,
          decimals: VALUE_DECIMALS,
          points: (track: Track) => model.getAnglePoints(track),
        };
      }
      const decimals = model.getPositionDecimals(VALUE_DECIMALS);
      return quantity === "radius"
        ? { headers: radiusHeaders, decimals, points: (track: Track) => model.getRadiusPoints(track) }
        : { headers: positionHeaders, decimals, points: null };
    };
    const headers = new Node();
    const updateHeaders = () => {
      for (const child of headers.children) {
        child.dispose();
      }
      headers.children = model.isProfileMode
        ? [
            cellText(0, 0, strings.pointHeaderStringProperty, true),
            ...positionHeaders.flatMap((property, i) => [
              cellText(1 + 2 * i, 0, property, true),
              cellText(2 + 2 * i, 0, yHeaders[i] ?? "", true),
            ]),
          ]
        : [
            cellText(0, 0, strings.frameHeaderStringProperty, true),
            cellText(1, 0, strings.timeHeaderStringProperty, true),
            ...measuredColumn().headers.map((property, i) => cellText(2 + i, 0, property, true)),
          ];
      // Keep header text centred as translations change its width.
      for (const [column, child] of headers.children.entries()) {
        child.boundsProperty.lazyLink(() => {
          child.centerX = columnWidth() * (column + 0.5);
        });
      }
      background.cursor = model.isProfileMode ? null : "pointer";
    };
    model.clipProperty.link(updateHeaders);
    model.graphQuantityProperty.lazyLink(updateHeaders);

    const rowsLayer = new Node();
    const noDataText = new Text(strings.noDataStringProperty, {
      font: FONT,
      fill: VideoAnalysisColors.hintTextColorProperty,
      maxWidth: viewWidth * 0.8,
    });

    // A null offset follows the latest marks until the student pages back.
    let profileOffset: number | null = null;
    let firstVisibleRow = 0;
    let lastProfileOffset = 0;
    const createPageButton = (label: TReadOnlyProperty<string>, delta: number) =>
      new TextPushButton(label, {
        ...FLAT_PANEL_PUSH_BUTTON_OPTIONS,
        font: FONT,
        textFill: LIGHT_SURFACE_TEXT_FILL,
        maxTextWidth: PAGE_BUTTONS_WIDTH - 4 * PAGE_BUTTONS_MARGIN,
        accessibleName: label,
        listener: () => {
          const offset = Math.max(0, Math.min(firstVisibleRow + delta, lastProfileOffset));
          profileOffset = offset === lastProfileOffset ? null : offset;
          update();
        },
      });
    const previousPage = createPageButton(strings.previousTablePageStringProperty, -TABLE_VISIBLE_ROWS);
    const nextPage = createPageButton(strings.nextTablePageStringProperty, TABLE_VISIBLE_ROWS);
    const pageButtons = new VBox({
      children: [previousPage, nextPage],
      spacing: VIDEO_SPACING.choices,
      left: viewWidth - PAGE_BUTTONS_WIDTH + PAGE_BUTTONS_MARGIN,
      centerY: viewHeight / 2,
      visible: false,
    });
    this.children = [background, highlight, headers, rowsLayer, noDataText, pageButtons];
    noDataText.center = background.center.plusXY(0, rowHeight / 2);

    // Rows currently shown, so a click can jump to the right frame.
    let visibleFrames: number[] = [];
    background.addInputListener({
      down: (event) => {
        if (model.isProfileMode || !event.canStartPress()) {
          return;
        }
        const row = Math.floor(background.globalToLocalPoint(event.pointer.point).y / rowHeight) - 1;
        const frame = visibleFrames[row];
        if (frame !== undefined) {
          model.isPlayingProperty.value = false;
          model.setFrame(frame);
        }
      },
    });

    const update = () => {
      const byTrack: Map<number, PositionSample>[] = model.tracks.map(
        (track) => new Map(model.getSamples(track).map((sample) => [sample.frameIndex, sample])),
      );
      const { decimals, points } = measuredColumn();
      // Points come one per mark in frame order, like the samples.
      const valuesByTrack = model.tracks.map((track, trackIndex) => {
        const values = points?.(track).map((point) => point.value);
        return new Map([...(byTrack[trackIndex] ?? [])].map(([frame, sample], i) => [frame, values?.[i] ?? sample.x]));
      });
      const frames = [...new Set(byTrack.flatMap((map) => [...map.keys()]))].sort((a, b) => a - b);
      noDataText.visible = frames.length === 0;

      // Centre the window on the current frame (or the nearest marked frame before it).
      const current = model.frameIndexProperty.value;
      let anchor = frames.findIndex((frame) => frame >= current);
      if (anchor === -1) {
        anchor = frames.length - 1;
      }
      lastProfileOffset = Math.max(0, frames.length - TABLE_VISIBLE_ROWS);
      if (profileOffset !== null && profileOffset >= lastProfileOffset) {
        profileOffset = null;
      }
      firstVisibleRow = model.isProfileMode
        ? (profileOffset ?? lastProfileOffset)
        : Math.max(0, Math.min(anchor - Math.floor(TABLE_VISIBLE_ROWS / 2), lastProfileOffset));
      visibleFrames = frames.slice(firstVisibleRow, firstVisibleRow + TABLE_VISIBLE_ROWS);
      pageButtons.visible = model.isProfileMode && lastProfileOffset > 0;
      previousPage.enabled = firstVisibleRow > 0;
      nextPage.enabled = firstVisibleRow < lastProfileOffset;

      const cells: Node[] = [];
      highlight.visible = false;
      visibleFrames.forEach((frame, i) => {
        const row = i + 1;
        if (!model.isProfileMode && frame === current) {
          highlight.visible = true;
          highlight.y = row * rowHeight;
        }
        if (model.isProfileMode) {
          cells.push(cellText(0, row, String(frame + 1), false));
          byTrack.forEach((map, trackIndex) => {
            const sample = map.get(frame);
            cells.push(cellText(1 + 2 * trackIndex, row, sample ? formatFixed(sample.x, decimals) : "", false));
            cells.push(cellText(2 + 2 * trackIndex, row, sample ? formatFixed(sample.y, decimals) : "", false));
          });
        } else {
          cells.push(cellText(0, row, formatSignedInteger(frame - model.clip.zeroFrameIndex), false));
          cells.push(cellText(1, row, formatFixed(model.frameToTime(frame), 4), false));
          valuesByTrack.forEach((map, trackIndex) => {
            const value = map.get(frame);
            cells.push(cellText(2 + trackIndex, row, value === undefined ? "" : formatFixed(value, decimals), false));
          });
        }
      });
      for (const child of rowsLayer.children) {
        child.dispose();
      }
      rowsLayer.children = cells;
    };

    const multilink = Multilink.multilink(
      [model.samplesVersionProperty, model.frameIndexProperty, model.clipProperty, model.graphQuantityProperty],
      update,
    );

    this.disposeDataTableNode = () => {
      multilink.dispose();
      model.clipProperty.unlink(updateHeaders);
      model.graphQuantityProperty.unlink(updateHeaders);
      headers.disposeSubtree();
      rowsLayer.disposeSubtree();
      noDataText.dispose();
      pageButtons.dispose();
      previousPage.dispose();
      nextPage.dispose();
      for (const property of [...positionHeaders, ...yHeaders, ...angleHeaders, ...radiusHeaders]) {
        property.dispose();
      }
    };
  }

  public override dispose(): void {
    this.disposeDataTableNode();
    super.dispose();
  }
}
