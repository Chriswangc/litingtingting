import { resolveGalleryMediaUrl } from "@/lib/gallery-media-proxy";

const MAX_REDIRECTS = 2;

function errorResponse(message: string, status: number) {
  return Response.json(
    { error: message },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

async function fetchAllowedImage(source: URL) {
  let current = source;
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    const response = await fetch(current, {
      redirect: "manual",
      cache: "no-store",
      headers: {
        Accept: "image/avif,image/webp,image/png,image/jpeg",
      },
      signal: AbortSignal.timeout(20_000),
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || redirects === MAX_REDIRECTS) return null;
      const next = resolveGalleryMediaUrl(new URL(location, current).href);
      if (!next) return null;
      current = next;
      continue;
    }
    if (!response.ok || !response.body) return null;
    const contentType = response.headers.get("content-type")?.split(";")[0];
    if (!contentType?.startsWith("image/")) return null;
    return { response, contentType };
  }
  return null;
}

export async function GET(request: Request) {
  const source = resolveGalleryMediaUrl(
    new URL(request.url).searchParams.get("url"),
  );
  if (!source) return errorResponse("不支持该图片地址", 400);

  try {
    const result = await fetchAllowedImage(source);
    if (!result) return errorResponse("图片暂时无法读取", 502);
    return new Response(result.response.body, {
      status: 200,
      headers: {
        "Content-Type": result.contentType,
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
        "Cross-Origin-Resource-Policy": "same-origin",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return errorResponse("图片暂时无法读取", 502);
  }
}
