const DEFAULT_HOSTS = ["iili.io", "freeimage.host"];
const IMAGE_EXTENSIONS = /\.(?:avif|jpe?g|png|webp)$/i;

function allowedHosts() {
  const configured = process.env.GALLERY_MEDIA_PROXY_HOSTS?.trim();
  return new Set(
    (configured ? configured.split(",") : DEFAULT_HOSTS)
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function resolveGalleryMediaUrl(
  input: string | null | undefined,
): URL | null {
  if (!input) return null;
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return null;
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    !IMAGE_EXTENSIONS.test(url.pathname) ||
    !allowedHosts().has(url.hostname.toLowerCase())
  ) {
    return null;
  }
  return url;
}

export function galleryMediaProxyPath(
  input: string | null | undefined,
): string | null {
  if (!input) return null;
  const url = resolveGalleryMediaUrl(input);
  return url
    ? `/api/gallery-media?url=${encodeURIComponent(url.href)}`
    : input.startsWith("/")
      ? input
      : null;
}
