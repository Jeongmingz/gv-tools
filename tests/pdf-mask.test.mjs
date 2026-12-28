import assert from "node:assert/strict";
import { test } from "node:test";
import { pixelBounds, rectangle, relativePoint } from "../lib/pdf-mask.ts";

test("a reverse drag selects the same area after scrolling and zooming", () => {
  const first = { left: 100, top: 50, width: 400, height: 800 };
  const enlarged = { left: -200, top: -120, width: 800, height: 1600 };
  const area = rectangle(relativePoint(400, 450, first), relativePoint(200, 250, first));
  assert.deepEqual(area, { left: 0.25, top: 0.25, width: 0.5, height: 0.25 });
  assert.deepEqual(rectangle(relativePoint(0, 280, enlarged), relativePoint(400, 680, enlarged)), area);
});

test("pointer capture outside the page stops the mask at the edge", () => {
  const page = { left: 25, top: 40, width: 600, height: 800 };
  const area = rectangle(relativePoint(-5, 920, page), relativePoint(720, 0, page));
  assert.deepEqual(pixelBounds(area, 1500, 2000), { left: 0, top: 0, width: 1500, height: 2000 });
});

test("export covers every partial pixel on all four sides", () => {
  const mask = { left: 0.125, top: 0.25, width: 0.25, height: 0.5 };
  assert.deepEqual(pixelBounds(mask, 101, 103), { left: 12, top: 25, width: 26, height: 53 });
});

import { editorReducer, initialEditor, pageLayout } from "../lib/pdf-editor.ts";

test("page fit contains both portrait and landscape sheets with room for the page edges", () => {
  for (const viewport of [
    { width: 1100, height: 550 },
    { width: 358, height: 660 },
  ]) {
    for (const page of [
      { width: 600, height: 800 },
      { width: 820, height: 580 },
    ]) {
      const fit = pageLayout(page, viewport, "page");
      assert.ok(fit.width + 2 * fit.padding <= viewport.width);
      assert.ok(fit.height + 2 * fit.padding <= viewport.height);
      const full = pageLayout(page, viewport, "width");
      assert.equal(full.width + 2 * full.padding, viewport.width);
    }
  }
});

test("undo follows document history across pages and a new mask clears redo", () => {
  const mask = { left: 0.1, top: 0.2, width: 0.3, height: 0.4 };
  const first = editorReducer(initialEditor, { type: "add", mask });
  const second = editorReducer(editorReducer(first, { type: "navigate", page: 3 }), { type: "add", mask });
  const undo = editorReducer(second, { type: "undo" });
  assert.equal(undo.masks[3].length, 0);
  const empty = editorReducer(undo, { type: "undo" });
  assert.equal(empty.page, 1);
  assert.equal(empty.past.length, 0);
  const restored = editorReducer(editorReducer(empty, { type: "redo" }), { type: "redo" });
  assert.deepEqual(restored, second);
  assert.equal(editorReducer(undo, { type: "add", mask }).future.length, 0);
});
