/**
 * linkAccessibleParagraph.ts
 *
 * Gives a RichText an accessible paragraph with the same words, without the markup. While the
 * string is empty the node has no paragraph at all: SceneryStack builds no element for an empty
 * paragraph and then fails to place it. Passing a Property with an empty or null value fails the
 * same way, so the node's own option is set instead.
 */

import type { TReadOnlyProperty } from "scenerystack/axon";
import type { RichText } from "scenerystack/scenery";
import { toPlainText } from "./formatNumber.js";

/** Follows `stringProperty` until `text` is disposed. */
export function linkAccessibleParagraph(text: RichText, stringProperty: TReadOnlyProperty<string>): void {
  const update = (string: string) => {
    text.accessibleParagraph = toPlainText(string) || null;
  };
  stringProperty.link(update);
  text.disposeEmitter.addListener(() => stringProperty.unlink(update));
}
