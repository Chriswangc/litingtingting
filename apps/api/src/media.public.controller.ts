import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { Controller, Get, NotFoundException, Param, Res } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { FastifyReply } from "fastify";

const MIME: Record<string, string> = {
  ".avif": "image/avif",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
};

// Development fallback. In Docker, Caddy serves the public directory directly
// and the private originals are never mounted into the Caddy container.
@Controller("media")
export class MediaPublicController {
  constructor(private readonly config: ConfigService) {}

  @Get(":asset/:file")
  async file(@Param("asset") asset: string, @Param("file") file: string, @Res() reply: FastifyReply) {
    if (!/^[0-9a-f-]{36}$/i.test(asset) || !/^(?:avif|webp|jpeg)-\d+\.(?:avif|webp|jpg)$/.test(file)) {
      throw new NotFoundException("媒体文件不存在");
    }
    const root = this.config.get<string>("MEDIA_ROOT") || join(process.cwd(), "media");
    try {
      const buffer = await readFile(join(root, "public", asset, file));
      reply.header("content-type", MIME[extname(file)] || "application/octet-stream").header("cache-control", "public, max-age=300");
      return reply.send(buffer);
    } catch {
      throw new NotFoundException("媒体文件不存在");
    }
  }
}
