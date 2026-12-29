#!/usr/bin/env node

import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

const args = process.argv.slice(2);
const valueAfter = (flag) => {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
};
const webRoot = path.resolve(valueAfter("--web-root") || "apps/web");
const base = (
  valueAfter("--base") ||
  process.env.RELEASE_BASE_URL ||
  ""
).replace(/\/$/, "");
const filesOnly = args.includes("--files-only");
const httpOnly = args.includes("--http-only");
const failures = [];

async function listFiles(root) {
  const files = new Map();
  async function walk(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) await walk(absolute);
      else if (entry.isFile()) {
        const relative = path
          .relative(root, absolute)
          .split(path.sep)
          .join("/");
        const bytes = await readFile(absolute);
        files.set(relative, {
          size: bytes.length,
          sha256: createHash("sha256").update(bytes).digest("hex"),
        });
      }
    }
  }
  await walk(root);
  return files;
}

async function verifyTree(label, source, runtime) {
  for (const directory of [source, runtime]) {
    const info = await stat(directory).catch(() => null);
    if (!info?.isDirectory()) {
      failures.push(`${label}: missing directory ${directory}`);
      return;
    }
  }
  const [expected, actual] = await Promise.all([
    listFiles(source),
    listFiles(runtime),
  ]);
  for (const [file, sourceInfo] of expected) {
    const runtimeInfo = actual.get(file);
    if (!runtimeInfo) failures.push(`${label}: runtime is missing ${file}`);
    else if (runtimeInfo.sha256 !== sourceInfo.sha256)
      failures.push(`${label}: content differs for ${file}`);
  }
  for (const file of actual.keys()) {
    if (!expected.has(file))
      failures.push(`${label}: runtime has unexpected file ${file}`);
  }
  console.log(
    `${label}: checked ${expected.size} source and ${actual.size} runtime files`,
  );
}

async function verifyFiles() {
  const next = path.join(webRoot, ".next");
  await verifyTree(
    "static",
    path.join(next, "static"),
    path.join(next, "standalone", "apps", "web", ".next", "static"),
  );
  await verifyTree(
    "public",
    path.join(webRoot, "public"),
    path.join(next, "standalone", "apps", "web", "public"),
  );
}

function expectedType(urlPath) {
  const extension = path.extname(urlPath).toLowerCase();
  if (extension === ".css") return /^text\/css$/;
  if (extension === ".js" || extension === ".mjs")
    return /^(?:application|text)\/(?:x-)?(?:java|ecma)script$/;
  if (extension === ".svg") return /^image\/svg\+xml$/;
  if (extension === ".json") return /^application\/json$/;
  if (extension === ".woff2") return /^font\/woff2$/;
  return undefined;
}

async function request(url) {
  const response = await fetch(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(30_000),
    headers: { "user-agent": "liting-release-gate/1.0" },
  });
  return { response, body: await response.arrayBuffer() };
}

async function verifyHttp() {
  if (!base) {
    failures.push(
      "HTTP: pass --base https://your-site or set RELEASE_BASE_URL",
    );
    return;
  }
  const pages = ["/", "/admin/login", "/stages", "/support"];
  const assets = new Set([
    "/lulu.svg",
    "/assets/motion/motion.css",
    "/assets/motion/motion.js",
    "/assets/moments/moments.js",
  ]);
  for (const page of pages) {
    const url = `${base}${page}`;
    try {
      const { response, body } = await request(url);
      const type = response.headers.get("content-type") || "";
      if (response.status !== 200 || !/^text\/html/i.test(type)) {
        failures.push(
          `${url}: expected HTML 200, got ${response.status} ${type}`,
        );
        continue;
      }
      const html = new TextDecoder().decode(body);
      if (!/<html[\s>]/i.test(html) || html.length < 1_000)
        failures.push(`${url}: response is not a rendered page`);
      for (const match of html.matchAll(/\/_next\/static\/[A-Za-z0-9_./~-]+/g))
        assets.add(match[0].replaceAll("\\", ""));
      console.log(`${page}: HTML ${response.status}, references collected`);
    } catch (error) {
      failures.push(
        `${url}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  for (const asset of [...assets].sort()) {
    const url = `${base}${asset}`;
    try {
      const { response, body } = await request(url);
      const type = (response.headers.get("content-type") || "")
        .split(";")[0]
        .trim()
        .toLowerCase();
      const expected = expectedType(asset);
      if (response.status !== 200)
        failures.push(`${url}: expected 200, got ${response.status} ${type}`);
      else if (body.byteLength === 0) failures.push(`${url}: empty response`);
      else if (expected && !expected.test(type))
        failures.push(`${url}: expected ${expected}, got ${type}`);
      else if (!expected && ["text/html", "text/plain"].includes(type))
        failures.push(`${url}: wrong MIME ${type}`);
    } catch (error) {
      failures.push(
        `${url}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  console.log(
    `HTTP: checked ${pages.length} pages and ${assets.size} referenced assets at ${base}`,
  );
}

if (!filesOnly && !httpOnly && !args.includes("--web-root") && !base) {
  failures.push("choose at least one check: --web-root PATH or --base URL");
}
if (
  (!httpOnly || args.includes("--web-root")) &&
  !(args.includes("--base") || httpOnly)
)
  await verifyFiles();
else if (args.includes("--web-root") || filesOnly) await verifyFiles();
if (!filesOnly) await verifyHttp();

if (failures.length) {
  console.error(`\nRelease gate failed (${failures.length}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}
console.log("\nRelease gate passed.");
