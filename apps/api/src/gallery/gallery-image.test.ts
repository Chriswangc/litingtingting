import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import {
  missingGalleryWidths,
  prepareGalleryMaster,
  renderGalleryVariant,
  requiredGalleryWidths,
} from "./gallery-image.js";
import { FreeimageHost } from "./gallery-image-host.js";
import { GalleryService } from "./gallery.service.js";

test("gallery variants keep small originals sharp and cap public widths", () => {
  assert.deepEqual(requiredGalleryWidths(320), [320]);
  assert.deepEqual(requiredGalleryWidths(1200), [480, 960, 1200]);
  assert.deepEqual(requiredGalleryWidths(4000), [480, 960, 1600, 2400]);
});

test("only missing gallery widths are queued for retry", () => {
  assert.deepEqual(missingGalleryWidths(1200, [480, 1200]), [960]);
  assert.deepEqual(missingGalleryWidths(1200, [480, 960, 1200]), []);
});

test("gallery masters are oriented, converted to WebP and stripped of source metadata", async () => {
  const input = await sharp({
    create: { width: 80, height: 40, channels: 3, background: "#d94865" },
  })
    .jpeg()
    .withExif({ IFD0: { ImageDescription: "private location" } })
    .toBuffer();
  assert.ok((await sharp(input).metadata()).exif);

  const master = await prepareGalleryMaster(input);
  const metadata = await sharp(master.buffer).metadata();
  assert.equal(metadata.format, "webp");
  assert.equal(metadata.exif, undefined);
  assert.equal(master.width, 80);
  assert.equal(master.height, 40);

  const variant = await renderGalleryVariant(master.buffer, 48);
  assert.equal(variant.width, 48);
  assert.equal(variant.height, 24);
  assert.equal(variant.mime, "image/webp");
});

test("an unconfigured image host fails without attempting a network request", async () => {
  const host = new FreeimageHost({ get: () => undefined } as never);
  await assert.rejects(
    host.upload({
      buffer: Buffer.from("image"),
      filename: "photo.webp",
      mime: "image/webp",
    }),
    /图床尚未配置/,
  );
});

test("the Freeimage adapter sends multipart uploads on the server and accepts returned HTTPS URLs", async () => {
  let received = "";
  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    request.on("end", () => {
      received = Buffer.concat(chunks).toString("utf8");
      response.setHeader("content-type", "application/json");
      response.end(
        JSON.stringify({
          status_code: 200,
          image: {
            id_encoded: "image-id",
            url: "https://iili.io/example.webp",
          },
        }),
      );
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");

  try {
    const host = new FreeimageHost({
      get: (key: string) =>
        ({
          FREEIMAGE_API_KEY: "test-only-key",
          FREEIMAGE_API_URL: `http://127.0.0.1:${address.port}/upload`,
          FREEIMAGE_ALLOW_HTTP: "true",
        })[key],
    } as never);
    const result = await host.upload({
      buffer: Buffer.from("webp"),
      filename: "photo.webp",
      mime: "image/webp",
    });
    assert.equal(result.url, "https://iili.io/example.webp");
    assert.equal(result.providerId, "image-id");
    assert.match(received, /name="key"/);
    assert.match(received, /name="source"/);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("partial gallery delivery stays private until a retry fills every missing width", async () => {
  const root = await mkdtemp(join(tmpdir(), "liting-gallery-test-"));
  const id = "833bb2c8-60e4-45ec-87f9-259bc09f87e5";
  const masterKey = `gallery-private/${id}.master.webp`;
  await mkdir(join(root, "gallery-private"), { recursive: true });
  const master = await prepareGalleryMaster(
    await sharp({
      create: { width: 1200, height: 800, channels: 3, background: "#d94865" },
    })
      .jpeg()
      .toBuffer(),
  );
  await writeFile(join(root, masterKey), master.buffer);

  const firstJob = {
    id: "11111111-1111-4111-8111-111111111111",
    status: "PROCESSING",
    total: 3,
    completed: 0,
    error: null as string | null,
    startedAt: new Date(),
  };
  const secondJob = {
    id: "22222222-2222-4222-8222-222222222222",
    status: "PROCESSING",
    total: 2,
    completed: 0,
    error: null as string | null,
    startedAt: new Date(),
  };
  const photo = {
    id,
    categoryId: "33333333-3333-4333-8333-333333333333",
    category: {
      id: "33333333-3333-4333-8333-333333333333",
      name: "舞台",
      active: true,
    },
    position: 0,
    status: "PROCESSING" as "PROCESSING" | "READY",
    filename: "photo.jpg",
    masterKey,
    masterMime: "image/webp",
    width: master.width,
    height: master.height,
    sha256: "hash",
    altText: "舞台照片",
    credit: null,
    source: null,
    tags: [],
    variants: [] as Array<{ width: number; format: string }>,
    uploadJobs: [firstJob],
  };
  const jobs = [firstJob, secondJob];
  const prisma = {
    galleryPhoto: {
      findUnique: async () => photo,
      update: async ({
        data,
      }: {
        data: { status?: "PROCESSING" | "READY" };
      }) => {
        if (data.status) photo.status = data.status;
        return photo;
      },
    },
    galleryImageVariant: {
      create: async ({
        data,
      }: {
        data: { width: number; format: string; [key: string]: unknown };
      }) => {
        photo.variants.push(data);
        return data;
      },
    },
    galleryUploadJob: {
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Record<string, unknown>;
      }) => {
        const job = jobs.find((item) => item.id === where.id)!;
        Object.assign(job, data);
        return job;
      },
    },
    $transaction: async (items: Array<Promise<unknown>>) => Promise.all(items),
  };
  let attempts = 0;
  const service = new GalleryService(
    prisma as never,
    {
      get: (key: string) => (key === "MEDIA_ROOT" ? root : undefined),
    } as never,
    {
      upload: async () => {
        attempts += 1;
        if (attempts === 2) throw new Error("图床连接中断");
        return {
          providerId: null,
          url: `https://iili.io/example-${attempts}.webp`,
        };
      },
    } as never,
    {} as never,
  );

  try {
    await (
      service as unknown as {
        deliver: (
          photoId: string,
          actor: unknown,
          jobId: string,
        ) => Promise<void>;
      }
    ).deliver(id, {}, firstJob.id);
    assert.equal(photo.status, "PROCESSING");
    assert.equal(firstJob.status, "FAILED");
    assert.deepEqual(
      photo.variants.map((item) => item.width),
      [480],
    );

    photo.uploadJobs = [secondJob];
    await (
      service as unknown as {
        deliver: (
          photoId: string,
          actor: unknown,
          jobId: string,
        ) => Promise<void>;
      }
    ).deliver(id, {}, secondJob.id);
    assert.equal(photo.status, "READY");
    assert.equal(secondJob.status, "READY");
    assert.equal(secondJob.completed, 2);
    assert.deepEqual(
      photo.variants.map((item) => item.width).sort((a, b) => a - b),
      [480, 960, 1200],
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
