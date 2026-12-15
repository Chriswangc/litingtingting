import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from "@nestjs/common";
import type { FastifyReply } from "fastify";

@Catch()
export class AppExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(AppExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      reply.status(status).send(
        typeof body === "string"
          ? { error: body }
          : { error: (body as { message?: string }).message || "请求失败", ...(typeof body === "object" ? body : {}) },
      );
      return;
    }
    const message = exception instanceof Error ? exception.message : "服务器暂时无法处理请求";
    const known = /[一-龥]/.test(message) || message.includes("Unique constraint");
    if (!known) this.logger.error(exception);
    reply.status(known ? HttpStatus.BAD_REQUEST : HttpStatus.INTERNAL_SERVER_ERROR).send({
      error: known ? message : "服务器暂时无法处理请求",
    });
  }
}
