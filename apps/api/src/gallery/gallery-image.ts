import sharp from "sharp";

const ALLOWED_INPUT = new Set(["jpeg", "png", "webp", "avif"]);
export const MAX_GALLERY_IMAGE_BYTES = 20 * 1024 * 1024;
const PUBLIC_WIDTHS = [480, 960, 1600, 2400] as const;

export type PreparedGalleryMaster = {
  buffer: Buffer;
  width: number;
  height: number;
};

export type PreparedGalleryVariant = {
  buffer: Buffer;
  width: number;
  height: number;
  format: "webp";
  mime: "image/webp";
};

export async function prepareGalleryMaster(
  input: Buffer,
): Promise<PreparedGalleryMaster> {
  if (!input.length || input.length > MAX_GALLERY_IMAGE_BYTES) {
    throw new Error("图片大小必须在 20 MB 以内");
  }

  try {
    const source = sharp(input, {
      failOn: "error",
      limitInputPixels: 80_000_000,
    });
    const metadata = await source.metadata();
    if (
      !metadata.format ||
      !ALLOWED_INPUT.has(metadata.format) ||
      (metadata.pages || 1) > 1
    ) {
      throw new Error("仅支持静态 JPEG、PNG、WebP 或 AVIF 图片");
    }
    const rendered = await sharp(input, { failOn: "error" })
      .rotate()
      .webp({ quality: 94, effort: 4 })
      .toBuffer({ resolveWithObject: true });
    return {
      buffer: rendered.data,
      width: rendered.info.width,
      height: rendered.info.height,
    };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("仅支持"))
      throw error;
    throw new Error(
      error instanceof Error
        ? `无法解码图片：${error.message}`
        : "无法解码图片",
    );
  }
}

export function requiredGalleryWidths(sourceWidth: number) {
  if (!Number.isFinite(sourceWidth) || sourceWidth < 1)
    throw new Error("图片宽度无效");
  const largestWidth = PUBLIC_WIDTHS[PUBLIC_WIDTHS.length - 1]!;
  const widths: number[] = PUBLIC_WIDTHS.filter((width) => width < sourceWidth);
  if (sourceWidth <= largestWidth) widths.push(sourceWidth);
  if (!widths.length) widths.push(largestWidth);
  return [...new Set(widths)].sort((left, right) => left - right);
}

export function missingGalleryWidths(
  sourceWidth: number,
  deliveredWidths: Iterable<number>,
) {
  const delivered = new Set(deliveredWidths);
  return requiredGalleryWidths(sourceWidth).filter(
    (width) => !delivered.has(width),
  );
}

export async function renderGalleryVariant(
  master: Buffer,
  targetWidth: number,
): Promise<PreparedGalleryVariant> {
  const rendered = await sharp(master, { failOn: "error" })
    .resize({ width: targetWidth, withoutEnlargement: true })
    .webp({ quality: targetWidth >= 1600 ? 88 : 84, effort: 4 })
    .toBuffer({ resolveWithObject: true });
  return {
    buffer: rendered.data,
    width: rendered.info.width,
    height: rendered.info.height,
    format: "webp",
    mime: "image/webp",
  };
}
