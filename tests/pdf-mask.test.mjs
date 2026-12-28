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
