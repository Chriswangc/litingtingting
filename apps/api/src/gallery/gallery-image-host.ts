import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

export type GalleryHostUpload = {
  buffer: Buffer;
  filename: string;
  mime: string;
};

export type GalleryHostResult = {
  providerId: string | null;
  url: string;
};

export abstract class GalleryImageHost {
  abstract upload(input: GalleryHostUpload): Promise<GalleryHostResult>;
}

@Injectable()
export class FreeimageHost implements GalleryImageHost {
  constructor(private readonly config: ConfigService) {}

  async upload(input: GalleryHostUpload): Promise<GalleryHostResult> {
    const key = this.config.get<string>("FREEIMAGE_API_KEY")?.trim();
    if (!key) throw new Error("图床尚未配置，请设置服务端 FREEIMAGE_API_KEY");

    const endpoint =
      this.config.get<string>("FREEIMAGE_API_URL")?.trim() ||
      "https://freeimage.host/api/1/upload";
    const timeout = Math.max(
      5_000,
      Number(this.config.get<string>("FREEIMAGE_UPLOAD_TIMEOUT_MS") || 45_000),
    );
    const form = new FormData();
    form.set("key", key);
    form.set("action", "upload");
    form.set("format", "json");
    form.set(
      "source",
      new Blob([new Uint8Array(input.buffer)], { type: input.mime }),
      input.filename,
    );

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(timeout),
      });
    } catch {
      throw new Error("无法连接图床，请稍后重试");
    }
    if (!response.ok)
      throw new Error(`图床暂时无法接收图片（HTTP ${response.status}）`);

    const payload = (await response.json().catch(() => null)) as {
      status_code?: number;
      image?: { id_encoded?: string; url?: string };
    } | null;
    if (
      !payload ||
      (payload.status_code !== undefined && payload.status_code !== 200) ||
      !payload.image?.url
    ) {
      throw new Error("图床没有返回可用的图片地址");
    }

    let url: URL;
    try {
      url = new URL(payload.image.url);
    } catch {
      throw new Error("图床返回的图片地址无效");
    }
    if (
      url.protocol !== "https:" &&
      this.config.get<string>("FREEIMAGE_ALLOW_HTTP") !== "true"
    ) {
      throw new Error("图床返回的图片地址不是 HTTPS");
    }
    return {
      providerId: payload.image.id_encoded || null,
      url: url.toString(),
    };
  }
}
