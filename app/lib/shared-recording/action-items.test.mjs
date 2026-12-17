// Run with `npm test` (node --experimental-strip-types --test).
import assert from "node:assert/strict";
import { test } from "node:test";

import { parseToggleRequest, withActionItemChecked } from "./action-items.ts";

const BODY = { shareId: "AbC12xYz", actionItemId: "a1", checked: true };

const ITEMS = [
  { id: "a1", title: "Send the report", description: "By Friday", actor: "speaker_0", isDone: false },
  { id: "a2", title: "Book a room", description: "", actor: "speaker_1", isDone: true, checkedAt: 5 },
];

test("a well-formed request is accepted, and only its three fields", () => {
  assert.deepEqual(parseToggleRequest({ ...BODY, userId: "u1" }), BODY);
  assert.deepEqual(parseToggleRequest({ ...BODY, checked: false }), { ...BODY, checked: false });
});

test("a body that is not an object is refused", () => {
  for (const body of [null, undefined, "x", 1, true, []]) {
    assert.equal(parseToggleRequest(body), null, JSON.stringify(body));
  }
});

test("a missing or mistyped field is refused", () => {
  for (const change of [
    { shareId: undefined },
    { shareId: "" },
    { shareId: 7 },
    { shareId: { id: "x" } },
    { shareId: ["AbC12xYz"] },
    { actionItemId: undefined },
    { actionItemId: "" },
    { actionItemId: 1 },
    { checked: undefined },
    { checked: "true" },
    { checked: 1 },
  ]) {
    assert.equal(parseToggleRequest({ ...BODY, ...change }), null, JSON.stringify(change));
  }
});

test("a share id with a slash is refused: it would address another document", () => {
  assert.equal(parseToggleRequest({ ...BODY, shareId: "a/b/c" }), null);
  assert.equal(parseToggleRequest({ ...BODY, shareId: "/" }), null);
});

test("the item is checked and nothing else changes", () => {
  const result = withActionItemChecked(ITEMS, "a1", true);
  assert.deepEqual(result, [{ ...ITEMS[0], isDone: true }, ITEMS[1]]);
  // The stored list is not modified in place.
  assert.equal(ITEMS[0].isDone, false);
});

test("the item is unchecked and keeps its other fields", () => {
  const result = withActionItemChecked(ITEMS, "a2", false);
  assert.deepEqual(result, [ITEMS[0], { ...ITEMS[1], isDone: false }]);
});

test("nothing to write when the item already has that value", () => {
  assert.equal(withActionItemChecked(ITEMS, "a1", false), null);
  assert.equal(withActionItemChecked(ITEMS, "a2", true), null);
  // An item never ticked has no isDone yet.
  assert.equal(withActionItemChecked([{ id: "a3" }], "a3", false), null);
});

test("nothing to write when no item has that id", () => {
  assert.equal(withActionItemChecked(ITEMS, "missing", true), null);
});

test("nothing to write when the recording has no usable action items", () => {
  for (const actionItems of [undefined, null, [], "a1", { a1: ITEMS[0] }]) {
    assert.equal(withActionItemChecked(actionItems, "a1", true), null, JSON.stringify(actionItems));
  }
});

test("malformed entries are kept as they are", () => {
  const result = withActionItemChecked([null, "x", ITEMS[0]], "a1", true);
  assert.deepEqual(result, [null, "x", { ...ITEMS[0], isDone: true }]);
});
