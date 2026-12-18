function sendToServiceWorker(message: {
  type: "CACHE_IMAGE" | "PURGE_IMAGE";
  url: string;
}) {
  if (
    typeof navigator === "undefined" ||
    !("serviceWorker" in navigator)
  ) {
    return;
  }
  if (navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage(message);
    return;
  }
  void navigator.serviceWorker.ready
    .then((registration) => registration.active?.postMessage(message))
    .catch(() => undefined);
}

export function rememberCachedImage(url: string) {
  sendToServiceWorker({ type: "CACHE_IMAGE", url });
}

export function forgetCachedImage(url: string) {
  sendToServiceWorker({ type: "PURGE_IMAGE", url });
}
