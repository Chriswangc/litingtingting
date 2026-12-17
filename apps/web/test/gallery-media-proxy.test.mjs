import assert from "node:assert/strict";
import test from "node:test";
import {
  galleryMediaProxyPath,
  resolveGalleryMediaUrl,
} from "../src/lib/gallery-media-proxy.ts";

test("proxies gallery image hosts and accepts their safe redirects", () => {
  const source = resolveGalleryMediaUrl("https://iili.io/oADCbgj.png?retry=1");
  assert.equal(source?.hostname, "iili.io");
  assert.match(
    galleryMediaProxyPath(source?.href) ?? "",
    /^\/api\/gallery-media\?url=/,
  );
  assert.equal(
    resolveGalleryMediaUrl("https://freeimage.host/image.webp")?.hostname,
    "freeimage.host",
  );
});

test("rejects non-image URLs, credentials, insecure schemes and other hosts", () => {
  for (const source of [
    "http://iili.io/image.png",
    "https://user:secret@iili.io/image.png",
    "https://iili.io/redirect",
    "https://iili.io.evil.example/image.png",
    "https://example.com/image.png",
  ]) {
    assert.equal(resolveGalleryMediaUrl(source), null, source);
  }
});

test("keeps same-origin media paths unchanged", () => {
  assert.equal(
    galleryMediaProxyPath("/media/public/photo-depth/example.png"),
    "/media/public/photo-depth/example.png",
  );
});
