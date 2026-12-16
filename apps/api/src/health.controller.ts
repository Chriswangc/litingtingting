import { Controller, Get } from "@nestjs/common";
import { PrismaService } from "./prisma.service.js";

@Controller("api/v1/health")
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async health() {
    const startedAt = performance.now();
    await this.prisma.$queryRaw`SELECT 1`;
    const memory = process.memoryUsage();
    return {
      ok: true,
      service: "liting-api",
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      databaseLatencyMs: Math.round((performance.now() - startedAt) * 10) / 10,
      memoryRssMb: Math.round(memory.rss / 1024 / 1024),
    };
  }
}
