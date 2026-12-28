# Changelog

## 0.2.1 — 2026-12-28

Fixed

- A calculation row or fit readout whose text is empty no longer stops the sim from starting; it has no accessible paragraph until it has text.

## 0.2.0 — 2026-12-28

Fixed

- Clicks and drags at the axis origin work from the first press. The hidden keyboard marker no longer takes them, and a click on the origin handle (a press released without dragging) marks a point there.
- Reset All and choosing another clip return the keyboard marker to the origin.
- The step-back button is named "Step Backward".
- The frame slider's spoken value is the video's counter number and time, not the file frame.
- Delete and Clear are enabled only while there is something to remove.
- The horizontal axis label no longer overlaps the last tick label.

Changed

- `fitProperties` and `accelerationProperties` are null for a line through velocities with fewer than three marks (four for a parabola), since two marks always give a flat line. A sinusoid is not fitted to marks that differ only by rounding.
- Fit readouts give an uncertainty only when the marks can support one, drop rounding residue, and take their decimals from the uncertainty when it exceeds the value (`formatWithUncertainty` too).
- The data table shows θ or r while the graph shows θ, ω or r. Positions in the table and in Copy Data have enough decimals to resolve one clip pixel.
- Scale and ruler read in metres on clips whose scale is 2 m or longer.
- The message for a video that does not load mentions the connection.

Added

- Calculation rows and fit readouts are accessible paragraphs.
- `trackColors` option of `VideoAnalysisScreenView`.
- `model/measuredFit.js` (`measureFit`, `getMinimumFitMarks`), `VideoAnalysisModel.getPositionDecimals` and `toPlainText` in `view/formatNumber.js`.

## 0.1.1 — 2026-12-17

- Tailor video keyboard help to tracking, timing and profile screens and optional spinners.
- Announce frame changes, timer readings and point edits in English, French and Spanish. Hosts with their own point announcements can set `announcePointPlacement: false`.
- Share video panel typography and spacing and dispose dynamic control names with their buttons.

## 0.1.0 — 2026-12-17

Initial public release of Keystone for OpenLyceum SceneryStack simulations.

- Added `TimeModel` for playback, elapsed time and speed control.
- Added `disposeChildren` for cleaning up owned node trees.
- Added the Direct Measurement Video engine with tracking, graphing, curve fitting, keyboard controls and English, French and Spanish strings.
