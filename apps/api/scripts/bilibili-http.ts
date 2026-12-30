const baseHeaders = {
  "user-agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  accept: "application/json, text/plain, */*",
  "accept-language": "zh-CN,zh;q=0.9",
};

const sleep = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

let anonymousCookie: { value: string; expiresAt: number } | null = null;
let lastCookieRefreshAt = 0;
let rateLimitedUntil = 0;

async function requestAnonymousCookie() {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(
        "https://api.bilibili.com/x/frontend/finger/spi",
        {
          headers: { ...baseHeaders, referer: "https://www.bilibili.com/" },
          signal: AbortSignal.timeout(15_000),
        },
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = (await response.json()) as {
        code: number;
        message: string;
        data?: { b_3?: unknown; b_4?: unknown };
      };
      if (body.code !== 0) throw new Error(`${body.code}: ${body.message}`);
      if (
        typeof body.data?.b_3 !== "string" ||
        typeof body.data.b_4 !== "string"
      ) {
        throw new Error("Bilibili fingerprint response is missing b_3/b_4");
      }
      return `buvid3=${body.data.b_3}; buvid4=${body.data.b_4}`;
    } catch (error) {
      lastError = error;
      if (attempt < 3) await sleep(attempt * 500);
    }
  }
  throw lastError;
}

async function getAnonymousCookie(forceRefresh = false) {
  if (forceRefresh) anonymousCookie = null;
  if (!anonymousCookie || anonymousCookie.expiresAt <= Date.now()) {
    anonymousCookie = {
      value: await requestAnonymousCookie(),
      expiresAt: Date.now() + 10 * 60 * 1000,
    };
  }
  return anonymousCookie.value;
}

export async function fetchBilibiliJson<T>(
  url: string,
  referer = "https://space.bilibili.com/",
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const cooldown = rateLimitedUntil - Date.now();
    if (cooldown > 0) await sleep(cooldown);
    try {
      const response = await fetch(url, {
        headers: {
          ...baseHeaders,
          referer,
          cookie: await getAnonymousCookie(),
        },
        signal: AbortSignal.timeout(15_000),
      });
      if (response.status === 412) {
        const retryAfter =
          Math.min(30_000, 2_000 * 2 ** (attempt - 1)) +
          Math.floor(Math.random() * 500);
        rateLimitedUntil = Math.max(rateLimitedUntil, Date.now() + retryAfter);
        if (Date.now() - lastCookieRefreshAt > 10_000) {
          lastCookieRefreshAt = Date.now();
          await getAnonymousCookie(true).catch(() => undefined);
        }
        lastError = new Error(`HTTP 412 from ${url}`);
        continue;
      }
      if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
      const body = (await response.json()) as {
        code: number;
        message: string;
        data: T;
      };
      if (body.code !== 0) {
        throw new Error(`${body.code}: ${body.message} (${url})`);
      }
      return body.data;
    } catch (error) {
      lastError = error;
      if (attempt < 5) await sleep(Math.min(4_000, 500 * 2 ** (attempt - 1)));
    }
  }
  throw lastError;
}
