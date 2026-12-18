import assert from "node:assert/strict";
import test from "node:test";
import { parallaxMultiplier } from "../src/lib/parallax-multiplier.ts";

const galleryGyroBackground = {
  depthMode: "gallery",
  layer: "background",
  touch: true,
  trigger: "gyro",
};

test("boosts gyro sensitivity only for READY gallery backgrounds", () => {
  assert.deepEqual(
    parallaxMultiplier({
      ...galleryGyroBackground,
      depthStatus: "READY",
    }),
    { gyro: { x: 1.5, y: 1.35 } },
  );
});

test("uses a conservative boost for LIMITED gallery backgrounds", () => {
  assert.deepEqual(
    parallaxMultiplier({
      ...galleryGyroBackground,
      depthStatus: "LIMITED",
    }),
    { gyro: { x: 1.25, y: 1.2 } },
  );
});

test("keeps safe, foreground, desktop, hover and manual motion unchanged", () => {
  for (const settings of [
    { ...galleryGyroBackground, depthStatus: "READY", depthMode: "safe" },
    { ...galleryGyroBackground, depthStatus: "READY", layer: "foreground" },
    { ...galleryGyroBackground, depthStatus: "READY", touch: false },
    { ...galleryGyroBackground, depthStatus: "READY", trigger: "hover" },
    { ...galleryGyroBackground, depthStatus: "READY", trigger: "manual" },
    { ...galleryGyroBackground, depthStatus: "FAILED" },
    { ...galleryGyroBackground },
  ]) {
    assert.equal(parallaxMultiplier(settings), 1);
  }
});
