import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { createPhotoDepth } from "./photo-depth.js";

test("creates a near-white depth derivative without changing the source", async () => {
  const source = await sharp({
    create: {
      width: 280,
      height: 360,
      channels: 3,
      background: { r: 183, g: 204, b: 220 },
    },
  })
    .composite([
      {
        input: Buffer.from(
          '<svg width="280" height="360"><circle cx="140" cy="150" r="80" fill="#e6b39a"/></svg>',
        ),
      },
    ])
    .png()
    .toBuffer();
  const before = source.toString("base64");
  const depth = await createPhotoDepth(source);
  const metadata = await sharp(depth.buffer).metadata();
  const decoded = await sharp(depth.buffer)
    .raw()
    .toBuffer({ resolveWithObject: true });

  assert.equal(source.toString("base64"), before);
  assert.equal(metadata.format, "png");
  for (let index = 0; index < decoded.data.length; index += 3) {
    assert.equal(decoded.data[index], decoded.data[index + 1]);
    assert.equal(decoded.data[index], decoded.data[index + 2]);
  }
  assert.ok(depth.width >= 200 && depth.width <= 720);
  assert.ok(depth.height >= 200);
  assert.ok(["READY", "LIMITED"].includes(depth.status));
  assert.ok(depth.strength >= 0.011 && depth.strength <= 0.02);
  assert.ok(depth.cutoff >= 0.48 && depth.cutoff <= 0.64);
});
