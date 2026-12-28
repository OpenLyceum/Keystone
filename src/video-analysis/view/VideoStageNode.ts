/**
 * VideoStageNode.ts
 *
 * The video and everything drawn on it. A DOM <video> element shows the clip; a content layer
 * scaled from clip pixels to the stage size carries the marking surface, the marked points,
 * the axis, scale stick, ruler and a keyboard marker.
 *
 * Time sync is one-way: the model's frame index is authoritative and the element is seeked to
 * the middle of that frame whenever it changes (the same approach as TrackLab's
 * VideoPlayerNode). The element never plays on its own, so playback is frame-exact.
 */

import { BooleanProperty, DerivedProperty, Property, type TReadOnlyProperty } from "scenerystack/axon";
import { Bounds2, type Vector2, Vector2Property } from "scenerystack/dot";
import { Shape } from "scenerystack/kite";
import { StringUtils } from "scenerystack/phetcommon";
import {
  Circle,
  type Color,
  DOM,
  KeyboardDragListener,
  KeyboardListener,
  Node,
  Path,
  Rectangle,
  type SceneryEvent,
  Text,
} from "scenerystack/scenery";
import { Utterance } from "scenerystack/utterance-queue";
import { VideoAnalysisStrings } from "../i18n/VideoAnalysisStrings.js";
import type { VideoAnalysisModel } from "../model/VideoAnalysisModel.js";
import { isTimingOnly, type VideoClip } from "../model/VideoClip.js";
import VideoAnalysisColors from "../VideoAnalysisColors.js";
import {
  KEYBOARD_DRAG_DELTA,
  KEYBOARD_SHIFT_DRAG_DELTA,
  VIDEO_STAGE_HEIGHT,
  VIDEO_STAGE_WIDTH,
} from "../VideoAnalysisConstants.js";
import { VIDEO_FONTS } from "../VideoAnalysisViewConstants.js";
import { formatInteger, formatSignedInteger } from "./formatNumber.js";
import { TrackMarksNode } from "./TrackMarksNode.js";
import { AxisOverlayNode, RulerOverlayNode, ScaleOverlayNode } from "./VideoOverlayNodes.js";

/** Half-size of the keyboard marker's crosshair, on-screen px. */
const MARKER_HALF_SIZE = 12;

export class VideoStageNode extends Node {
  /** Interactive children in traversal order, for the screen's pdomOrder. */
  public readonly traversalNodes: Node[];

  private readonly disposeVideoStageNode: () => void;

  /** Puts the keyboard marker back on the current clip's origin. */
  private readonly resetMarker: () => void;

  public constructor(
    model: VideoAnalysisModel,
    trackColors: readonly TReadOnlyProperty<Color>[],
    announcePointPlacement = true,
  ) {
    super();

    const clip = model.clip;
    const a11yStrings = VideoAnalysisStrings.getInstance().getA11yStrings();
    const a11y = a11yStrings.controls;
    const responses = a11yStrings.responses;
    const markUtterance = new Utterance();
    const markAt = (point: Vector2) => {
      if (model.activeTrackProperty.value === null) {
        return;
      }
      const markedFrame = model.frameNumberProperty.value;
      model.markPoint(point);
      if (!announcePointPlacement) {
        return;
      }
      const totalCount = model.tracks.reduce((sum, track) => sum + track.count, 0);
      markUtterance.alert = StringUtils.fillIn(responses.pointMarkedStringProperty.value, {
        frame: formatSignedInteger(markedFrame),
        count: formatInteger(totalCount),
      });
      this.addAccessibleContextResponse(markUtterance);
    };
    const contentScale = VIDEO_STAGE_WIDTH / clip.pixelWidth;
    const clipBounds = new Bounds2(0, 0, clip.pixelWidth, clip.pixelHeight);
    const dragBoundsProperty = new Property<Bounds2>(clipBounds);

    // ── Video element ───────────────────────────────────────────────────────────
    const video = document.createElement("video");
    video.width = clip.pixelWidth;
    video.height = clip.pixelHeight;
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.disablePictureInPicture = true;
    video.style.display = "block";
    video.setAttribute("aria-hidden", "true");
    // Sources follow the selected clip (variants share one frame size, so nothing else moves).
    const base = import.meta.env.BASE_URL;
    const setSources = (stem: string) => {
      video.replaceChildren();
      for (const [extension, type] of [
        ["webm", "video/webm"],
        ["mp4", "video/mp4"],
      ] as const) {
        const source = document.createElement("source");
        source.src = `${base}videos/${stem}.${extension}`;
        source.type = type;
        video.appendChild(source);
      }
      video.load();
    };
    const clipListener = (newClip: VideoClip) => {
      loadFailedText.visible = false;
      setSources(newClip.fileStem);
    };
    const videoBackgroundListener = (color: Color) => {
      video.style.background = color.toCSS();
    };
    VideoAnalysisColors.videoBackgroundColorProperty.link(videoBackgroundListener);
    const videoNode = new DOM(video, { allowInput: false });

    const loadFailedText = new Text(VideoAnalysisStrings.getInstance().getVideo().loadFailedStringProperty, {
      font: VIDEO_FONTS.stageMessage,
      fill: VideoAnalysisColors.videoLabelTextColorProperty,
      maxWidth: clip.pixelWidth * 0.8,
      scale: 1 / contentScale,
      center: clipBounds.center,
      visible: false,
    });

    const seek = () => {
      const target = model.frameToMediaTime(model.frameIndexProperty.value);
      if (Math.abs(video.currentTime - target) > 1e-4) {
        video.currentTime = target;
      }
    };
    const showLoadFailed = () => {
      loadFailedText.visible = true;
    };
    // A <source> failure fires on the source element and does not bubble; catch it while it
    // travels down (capture). The video only fails for real once every source has failed.
    const sourceErrorListener = (event: Event) => {
      if (event.target === video || event.target === video.lastElementChild) {
        showLoadFailed();
      }
    };
    video.addEventListener("loadedmetadata", seek);
    video.addEventListener("error", sourceErrorListener, true);
    model.clipProperty.link(clipListener);
    model.frameIndexProperty.link(seek);

    // ── Marking surface ─────────────────────────────────────────────────────────
    const markingEnabledProperty = new DerivedProperty([model.activeTrackProperty], (track) => track !== null);
    const surface = new Rectangle(clipBounds, {
      cursor: "crosshair",
      pickableProperty: markingEnabledProperty,
    });
    surface.addInputListener({
      down: (event: SceneryEvent<MouseEvent | PointerEvent | TouchEvent>) => {
        if (!event.canStartPress()) {
          return;
        }
        const domEvent = event.domEvent;
        if (domEvent && "button" in domEvent && domEvent.button !== 0) {
          return;
        }
        markAt(surface.globalToLocalPoint(event.pointer.point));
      },
    });

    const trackMarks = model.tracks.map(
      (track) =>
        new TrackMarksNode(
          model,
          track,
          trackColors[track.index] ?? VideoAnalysisColors.trackAColorProperty,
          contentScale,
        ),
    );

    const axisNode = new AxisOverlayNode(model, contentScale, dragBoundsProperty);
    // The object often starts on the origin, so a click on its handle marks like one beside it.
    axisNode.originHandle.onTap = (globalPoint) => markAt(surface.globalToLocalPoint(globalPoint));
    // Timing-only clips have nothing to mark: hide the marking surface, axis and marks (and the
    // scale and ruler too when the picture has no scale).
    const timingOnly = isTimingOnly(clip);
    const hasScale = clip.hasScale !== false;
    const scaleNode = new ScaleOverlayNode(model, contentScale, dragBoundsProperty);
    const rulerNode = new RulerOverlayNode(model, contentScale, dragBoundsProperty);

    // ── Keyboard marker ─────────────────────────────────────────────────────────
    // A crosshair that keyboard users steer onto the object and mark with Enter. It is only
    // drawn while focused, so it never clutters the video for pointer users. Its shapes ignore the
    // pointer, or it would take clicks and drags unseen; the marker itself must stay pickable to
    // receive keys.
    const markerPositionProperty = new Vector2Property(clip.origin, { valueComparisonStrategy: "equalsFunction" });
    const markerFocusedProperty = new BooleanProperty(false);
    const markerHalf = MARKER_HALF_SIZE / contentScale;
    const markerColorProperty = DerivedProperty.deriveAny([model.activeTrackProperty, ...trackColors], () => {
      const track = model.activeTrackProperty.value;
      const colorProperty = trackColors[track?.index ?? 0] ?? VideoAnalysisColors.trackAColorProperty;
      return colorProperty.value;
    });
    const marker = new Node({
      children: [
        new Circle(markerHalf * 0.75, {
          stroke: markerColorProperty,
          lineWidth: 2 / contentScale,
          pickable: false,
        }),
        new Path(
          new Shape().moveTo(-markerHalf, 0).lineTo(markerHalf, 0).moveTo(0, -markerHalf).lineTo(0, markerHalf),
          { stroke: markerColorProperty, lineWidth: 1.5 / contentScale, pickable: false },
        ),
      ],
      tagName: "div",
      focusable: true,
      visibleProperty: markingEnabledProperty,
      accessibleName: a11y.markerStringProperty,
      accessibleHelpText: a11y.markerHelpStringProperty,
      opacity: 0,
    });
    marker.addInputListener({
      focus: () => {
        markerFocusedProperty.value = true;
      },
      blur: () => {
        markerFocusedProperty.value = false;
      },
    });
    markerFocusedProperty.link((focused) => {
      marker.opacity = focused ? 1 : 0;
    });
    markerPositionProperty.link((position) => {
      marker.translation = position;
    });
    const resetMarker = () => {
      markerPositionProperty.value = model.clip.origin;
    };
    model.clipProperty.lazyLink(resetMarker);
    this.resetMarker = resetMarker;
    const markerDragListener = new KeyboardDragListener({
      positionProperty: markerPositionProperty,
      dragBoundsProperty,
      dragDelta: KEYBOARD_DRAG_DELTA / contentScale,
      shiftDragDelta: KEYBOARD_SHIFT_DRAG_DELTA / contentScale,
    });
    marker.addInputListener(markerDragListener);
    const markerKeyListener = new KeyboardListener({
      keys: ["enter", "space"],
      fire: () => markAt(markerPositionProperty.value),
    });
    marker.addInputListener(markerKeyListener);

    // ── Assemble ────────────────────────────────────────────────────────────────
    const contentLayer = new Node({
      children: timingOnly
        ? [videoNode, loadFailedText, ...(hasScale ? [scaleNode, rulerNode] : [])]
        : [videoNode, loadFailedText, surface, axisNode, scaleNode, rulerNode, ...trackMarks, marker],
      scale: contentScale,
      // Overlay labels may poke past the frame; clip so they never cover the panels.
      clipArea: Shape.bounds(clipBounds),
    });
    const backdrop = new Rectangle(0, 0, VIDEO_STAGE_WIDTH, VIDEO_STAGE_HEIGHT, {
      fill: VideoAnalysisColors.videoBackgroundColorProperty,
    });
    contentLayer.centerY = VIDEO_STAGE_HEIGHT / 2;
    this.children = [backdrop, contentLayer];

    const measuringNodes = [
      scaleNode.startHandle,
      scaleNode.endHandle,
      rulerNode.body,
      rulerNode.startHandle,
      rulerNode.endHandle,
    ];
    this.traversalNodes = timingOnly
      ? hasScale
        ? measuringNodes
        : []
      : [
          marker,
          axisNode.originHandle,
          axisNode.directionHandle,
          scaleNode.startHandle,
          scaleNode.endHandle,
          rulerNode.body,
          rulerNode.startHandle,
          rulerNode.endHandle,
        ];

    this.disposeVideoStageNode = () => {
      video.removeEventListener("loadedmetadata", seek);
      video.removeEventListener("error", sourceErrorListener, true);
      model.clipProperty.unlink(clipListener);
      model.clipProperty.unlink(resetMarker);
      model.frameIndexProperty.unlink(seek);
      VideoAnalysisColors.videoBackgroundColorProperty.unlink(videoBackgroundListener);
      markingEnabledProperty.dispose();
      markerColorProperty.dispose();
      markerDragListener.dispose();
      markerKeyListener.dispose();
      markerPositionProperty.dispose();
      markerFocusedProperty.dispose();
      dragBoundsProperty.dispose();
      // Nodes linked to global strings or colours must be disposed, or those links keep them alive.
      for (const node of [...trackMarks, axisNode, scaleNode, rulerNode, marker, surface, loadFailedText, backdrop]) {
        node.dispose();
      }
      video.removeAttribute("src");
      video.load();
    };
  }

  /** Restores view-only state: where the keyboard marker sits. */
  public reset(): void {
    this.resetMarker();
  }

  public override dispose(): void {
    this.disposeVideoStageNode();
    super.dispose();
  }
}
