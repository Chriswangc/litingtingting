import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

@Injectable()
export class RevalidationService {
  private readonly logger = new Logger(RevalidationService.name);

  constructor(private readonly config: ConfigService) {}

  async revalidate(paths: string[]): Promise<boolean> {
    const url = this.config.get<string>("REVALIDATE_URL");
    if (!url) return true;
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${this.config.get<string>("REVALIDATE_SECRET") || ""}`,
        },
        body: JSON.stringify({ paths }),
        signal: AbortSignal.timeout(3500),
      });
      if (!response.ok) {
        this.logger.warn(`Cache revalidation returned HTTP ${response.status}`);
        return false;
      }
      return true;
    } catch (error) {
      // Public pages also refresh on a short interval; a failed webhook must not roll back a publish.
      this.logger.warn(`Cache revalidation failed: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  }
}
