// What POST /api/toggle-action accepts, and the change it makes.
//
// Anyone with a share link can call the route, so its body is untrusted, and
// so is the recording document, which its owner can edit.
//
// This file only imports types, so `node --experimental-strip-types --test` can
// load it directly (see action-items.test.mjs).

import type { ActionItem } from "../firebase/recording/@types";

export type ToggleRequest = {
  shareId: string;
  actionItemId: string;
  checked: boolean;
};

/** The request when `body` is well formed, or null. */
export function parseToggleRequest(body: unknown): ToggleRequest | null {
  if (typeof body !== "object" || body === null) return null;
  const { shareId, actionItemId, checked } = body as Record<string, unknown>;

  // A "/" would address a different Firestore document.
  if (typeof shareId !== "string" || !shareId || shareId.includes("/")) {
    return null;
  }
  if (typeof actionItemId !== "string" || !actionItemId) return null;
  if (typeof checked !== "boolean") return null;

  return { shareId, actionItemId, checked };
}

/**
 * `actionItems` with the item `actionItemId` set to `checked`, or null when
 * that changes nothing, so the caller writes nothing.
 */
export function withActionItemChecked(
  actionItems: unknown,
  actionItemId: string,
  checked: boolean
): ActionItem[] | null {
  if (!Array.isArray(actionItems)) return null;

  let changed = false;
  const updated = actionItems.map((item) => {
    if (item?.id !== actionItemId || (item.isDone ?? false) === checked) {
      return item;
    }
    changed = true;
    return { ...item, isDone: checked };
  });
  return changed ? updated : null;
}
