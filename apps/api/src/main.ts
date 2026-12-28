import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import fastifyMultipart from "@fastify/multipart";
import fastifyCookie from "@fastify/cookie";
import { ConfigService } from "@nestjs/config";
import { AppModule } from "./app.module.js";
import { AppExceptionFilter } from "./common/http-exception.filter.js";
import { TRUSTED_PROXY_RANGES } from "./trust-proxy.js";

const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter({ trustProxy: TRUSTED_PROXY_RANGES }), {
  bufferLogs: true,
});
const config = app.get(ConfigService);
const fastify = app.getHttpAdapter().getInstance();
fastify.addHook("onRequest", async (_request, reply) => {
  reply.headers({
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "no-referrer",
    "permissions-policy": "camera=(), microphone=(), geolocation=()",
  });
});
await app.register(fastifyMultipart as never, { limits: { fileSize: 20 * 1024 * 1024, files: 1, fields: 8 } });
await app.register(fastifyCookie as never);
app.enableCors({
  origin: (config.get<string>("WEB_ORIGIN") || "http://localhost:3000").split(",").map((value) => value.trim()),
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
});
app.useGlobalFilters(new AppExceptionFilter());
app.enableShutdownHooks();

const swaggerConfig = new DocumentBuilder()
  .setTitle("李婷个人站 API")
  .setDescription("公开只读内容接口与管理员/编辑后台接口")
  .setVersion("1.0")
  .addCookieAuth("liting_session")
  .build();
SwaggerModule.setup("api/docs", app, SwaggerModule.createDocument(app, swaggerConfig));

const port = Number(config.get("PORT") || 3001);
await app.listen(port, config.get<string>("HOST") || "0.0.0.0");
console.log(`API listening on http://localhost:${port}`);
