import test from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { TRUSTED_PROXY_RANGES } from "../trust-proxy.js";

test("trusted proxy ranges keep the proxy-reported client address instead of a spoofed header", async () => {
  const app = Fastify({ trustProxy: TRUSTED_PROXY_RANGES });
  app.get("/", async (request) => request.ip);

  const viaNginx = await app.inject({
    method: "GET",
    url: "/",
    remoteAddress: "127.0.0.1",
    headers: { "x-forwarded-for": "203.0.113.250, 198.51.100.40" },
  });
  assert.equal(viaNginx.body, "198.51.100.40");

  const direct = await app.inject({
    method: "GET",
    url: "/",
    remoteAddress: "203.0.113.250",
    headers: { "x-forwarded-for": "192.0.2.1" },
  });
  assert.equal(direct.body, "203.0.113.250");

  await app.close();
});
