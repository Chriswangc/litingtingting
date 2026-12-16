import assert from "node:assert/strict";
import test from "node:test";

const origin = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

async function publicPage(path) {
  const response = await fetch(new URL(path, origin));
  assert.equal(response.status, 200, path);
  return (await response.text()).split("</main>")[0];
}

test("首页在照片封套上保留黑胶，并区分站内配图与授权图库", async () => {
  const html = await publicPage("/");
  assert.match(html, /class="sleeve-disc"/);
  assert.match(html, /class="(?:guitar-cutout|cover-photo)"/);
  assert.match(html, /class="contact-sheet"/);
  assert.doesNotMatch(html, /(?:amber|footlights|encore|spotlight)\.webp/);
  const photos = html.match(/<img [^>]*data-source="client"[^>]*>/g) || [];
  assert.ok(photos.length >= 6);
  for (const photo of photos) {
    const variants = [...photo.matchAll(/(\/portraits\/[a-z]+-\d+\.webp) \d+w/g)];
    assert.equal(variants.length, 3, photo);
    for (const [, url] of variants) {
      const response = await fetch(new URL(url, origin), { method: "HEAD" });
      assert.equal(response.status, 200, url);
      assert.equal(response.headers.get("content-type"), "image/webp", url);
    }
  }
});

test("栏目头图不依赖后台记录或筛选结果", async () => {
  for (const page of ["about", "timeline", "stages", "gallery", "videos", "quotes", "guide", "support"]) {
    const html = await publicPage("/" + page);
    assert.match(html, /class="intro-photo photo-depth"/, page);
    assert.match(html, /data-source="client"/, page);
  }
  const empty = await publicPage("/gallery?year=1900");
  assert.doesNotMatch(empty, /class="gallery-tile /);
  const ticket = await publicPage("/memorial/0605");
  assert.match(ticket, /\/portraits\/midnight-/);
  assert.match(ticket, /\/memorial-ticket.svg/);
});
