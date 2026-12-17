import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import * as ort from "onnxruntime-node";
import sharp from "sharp";

const MODEL_FILE = "depth-anything-v2-small-q4f16.onnx";
const MODEL_SIDE = 448;
const PATCH_SIZE = 14;
const MEAN = [0.485, 0.456, 0.406] as const;
const STD = [0.229, 0.224, 0.225] as const;

export type PhotoDepth = {
  buffer: Buffer;
  width: number;
  height: number;
  status: "READY" | "LIMITED";
  strength: number;
  cutoff: number;
};

let session: Promise<ort.InferenceSession> | undefined;

function modelPath() {
  const require = createRequire(import.meta.url);
  const packagePath = require.resolve("img-auto-parallax/package.json");
  return join(dirname(packagePath), "models", MODEL_FILE);
}

function getSession() {
  session ??= ort.InferenceSession.create(modelPath(), {
    executionProviders: ["cpu"],
    graphOptimizationLevel: "all",
  });
  return session;
}

function modelSize(width: number, height: number): [number, number] {
  const scale = Math.min(1, MODEL_SIDE / Math.max(width, height));
  const fit = (value: number) =>
    Math.max(PATCH_SIZE, Math.floor((value * scale) / PATCH_SIZE) * PATCH_SIZE);
  return [fit(width), fit(height)];
}

function otsu(values: Float32Array) {
  const bins = new Uint32Array(256);
  for (const value of values) {
    bins[Math.max(0, Math.min(255, Math.round(value * 255)))]! += 1;
  }
  let total = values.length;
  let sum = 0;
  for (let index = 0; index < bins.length; index += 1) {
    sum += index * bins[index]!;
  }
  let backgroundCount = 0;
  let backgroundSum = 0;
  let bestVariance = -1;
  let threshold = 0.56;
  for (let index = 0; index < bins.length; index += 1) {
    backgroundCount += bins[index]!;
    if (!backgroundCount) continue;
    const foregroundCount = total - backgroundCount;
    if (!foregroundCount) break;
    backgroundSum += index * bins[index]!;
    const backgroundMean = backgroundSum / backgroundCount;
    const foregroundMean = (sum - backgroundSum) / foregroundCount;
    const variance =
      backgroundCount *
      foregroundCount *
      (backgroundMean - foregroundMean) ** 2;
    if (variance > bestVariance) {
      bestVariance = variance;
      threshold = index / 255;
    }
  }
  return Math.max(0.48, Math.min(0.64, threshold));
}

/**
 * Produces the grayscale format consumed by img-auto-parallax: white is near.
 * The original image is never modified or replaced by this derivative.
 */
export async function createPhotoDepth(input: Buffer): Promise<PhotoDepth> {
  const metadata = await sharp(input, {
    failOn: "error",
    limitInputPixels: 80_000_000,
  })
    .rotate()
    .metadata();
  if (!metadata.width || !metadata.height) {
    throw new Error("无法读取照片尺寸");
  }
  const [width, height] = modelSize(metadata.width, metadata.height);
  const { data, info } = await sharp(input, { failOn: "error" })
    .rotate()
    .resize(width, height, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (info.width !== width || info.height !== height || info.channels !== 3) {
    throw new Error("无法准备深度模型输入");
  }

  const pixels = width * height;
  const tensor = new Float32Array(pixels * 3);
  for (let index = 0; index < pixels; index += 1) {
    for (let channel = 0; channel < 3; channel += 1) {
      tensor[channel * pixels + index] =
        (data[index * 3 + channel]! / 255 - MEAN[channel]!) / STD[channel]!;
    }
  }

  const inference = await (
    await getSession()
  ).run({
    pixel_values: new ort.Tensor("float32", tensor, [1, 3, height, width]),
  });
  const output = inference.predicted_depth;
  if (!output || output.type !== "float32") {
    throw new Error("深度模型没有返回有效结果");
  }
  const depth = output.data as Float32Array;

  let minimum = Number.POSITIVE_INFINITY;
  let maximum = Number.NEGATIVE_INFINITY;
  for (const value of depth) {
    if (!Number.isFinite(value)) continue;
    minimum = Math.min(minimum, value);
    maximum = Math.max(maximum, value);
  }
  if (
    !Number.isFinite(minimum) ||
    !Number.isFinite(maximum) ||
    maximum <= minimum
  ) {
    throw new Error("照片中缺少可用的深度层次");
  }

  const range = maximum - minimum;
  const normalized = new Float32Array(depth.length);
  const mono = Buffer.alloc(depth.length);
  let square = 0;
  for (let index = 0; index < depth.length; index += 1) {
    const raw = depth[index]!;
    const value = Number.isFinite(raw)
      ? Math.max(0, Math.min(1, (raw - minimum) / range))
      : 0.5;
    normalized[index] = value;
    mono[index] = Math.round(value * 255);
    square += value * value;
  }
  const mean = normalized.reduce((sum, value) => sum + value, 0) / pixels;
  const deviation = Math.sqrt(Math.max(0, square / pixels - mean * mean));
  const limited = deviation < 0.085;

  const depthWidth = Math.min(720, width);
  const rendered = await sharp(mono, {
    raw: { width, height, channels: 1 },
  })
    .resize({ width: depthWidth, withoutEnlargement: true })
    .png({ compressionLevel: 9 })
    .toBuffer({ resolveWithObject: true });

  return {
    buffer: rendered.data,
    width: rendered.info.width,
    height: rendered.info.height,
    status: limited ? "LIMITED" : "READY",
    strength: limited ? 0.011 : 0.02,
    cutoff: otsu(normalized),
  };
}
