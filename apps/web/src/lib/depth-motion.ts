export type TouchDepthMode =
  "prompt" | "automatic" | "active" | "paused" | "manual";

type Listener = () => void;
type Stage = {
  element: HTMLElement;
  visible: boolean;
  activate: (active: boolean) => void;
};

const modeListeners = new Set<Listener>();
const stages = new Map<HTMLElement, Stage>();
let touchDepthMode: TouchDepthMode = "prompt";
let activeStage: HTMLElement | null = null;
let preferredStage: HTMLElement | null = null;
let scheduled = 0;
let listening = false;
let automaticStarted = false;

function emitMode() {
  modeListeners.forEach((listener) => listener());
}

function setMode(mode: TouchDepthMode) {
  if (touchDepthMode === mode) return;
  touchDepthMode = mode;
  emitMode();
}

export function getTouchDepthMode() {
  return touchDepthMode;
}

export function subscribeTouchDepthMode(listener: Listener) {
  modeListeners.add(listener);
  return () => modeListeners.delete(listener);
}

function receivesTilt(timeout = 2400) {
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (received: boolean) => {
      if (settled) return;
      settled = true;
      removeEventListener("deviceorientation", onReading);
      window.clearTimeout(timer);
      resolve(received);
    };
    const onReading = (event: DeviceOrientationEvent) => {
      if (Number.isFinite(event.beta) && Number.isFinite(event.gamma)) {
        finish(true);
      }
    };
    const timer = window.setTimeout(() => finish(false), timeout);
    addEventListener("deviceorientation", onReading);
  });
}

export async function autoEnableTouchDepth() {
  if (automaticStarted) return;
  automaticStarted = true;
  try {
    const parallax = await import("img-auto-parallax");
    const permission = parallax.getGyroPermission();
    if (permission !== "not-required" && permission !== "granted") {
      automaticStarted = false;
      return;
    }
    setMode("automatic");
    if (!(await receivesTilt())) setMode("manual");
  } catch {
    automaticStarted = false;
  }
}

export async function enableTouchDepth() {
  try {
    const parallax = await import("img-auto-parallax");
    const permission = await parallax.requestGyroPermission();
    const allowed = ["granted", "not-required"].includes(permission);
    setMode(allowed && (await receivesTilt()) ? "active" : "manual");
  } catch {
    setMode("manual");
  }
}

export function toggleTouchDepth() {
  if (touchDepthMode === "active") setMode("paused");
  else if (touchDepthMode === "paused") setMode("active");
}

function modalGroup() {
  const dialogs = Array.from(
    document.querySelectorAll<HTMLElement>('dialog[open], [role="dialog"]'),
  );
  return dialogs.find((dialog) => {
    if (
      dialog.getAttribute("aria-hidden") === "true" ||
      dialog.hasAttribute("inert")
    ) {
      return false;
    }
    const rect = dialog.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
}

function chooseStage() {
  scheduled = 0;
  if (!document.visibilityState || document.hidden) {
    if (activeStage) stages.get(activeStage)?.activate(false);
    activeStage = null;
    return;
  }

  const dialog = modalGroup();
  let candidates = Array.from(stages.values()).filter((stage) => {
    if (!stage.visible) return false;
    return dialog ? dialog.contains(stage.element) : !dialog;
  });
  if (preferredStage) {
    const preferred = stages.get(preferredStage);
    if (preferred?.visible && candidates.includes(preferred)) {
      candidates = [preferred];
    }
  }
  const center = window.innerHeight / 2;
  candidates.sort((left, right) => {
    const distance = (stage: Stage) => {
      const rect = stage.element.getBoundingClientRect();
      const visible =
        Math.max(
          0,
          Math.min(rect.bottom, innerHeight) - Math.max(rect.top, 0),
        ) / Math.max(1, rect.height);
      return Math.abs(rect.top + rect.height / 2 - center) - visible * 100;
    };
    return distance(left) - distance(right);
  });
  const next = candidates[0]?.element ?? null;
  if (next === activeStage) return;
  if (activeStage) stages.get(activeStage)?.activate(false);
  activeStage = next;
  if (next) stages.get(next)?.activate(true);
}

function scheduleChoose() {
  if (scheduled) return;
  scheduled = requestAnimationFrame(chooseStage);
}

function startListening() {
  if (listening) return;
  listening = true;
  addEventListener("scroll", scheduleChoose, { passive: true });
  addEventListener("resize", scheduleChoose);
  document.addEventListener("visibilitychange", scheduleChoose);
}

function stopListeningIfIdle() {
  if (stages.size) return;
  listening = false;
  removeEventListener("scroll", scheduleChoose);
  removeEventListener("resize", scheduleChoose);
  document.removeEventListener("visibilitychange", scheduleChoose);
  cancelAnimationFrame(scheduled);
  scheduled = 0;
}

export function registerDepthStage(
  element: HTMLElement,
  activate: (active: boolean) => void,
) {
  const stage: Stage = { element, visible: false, activate };
  stages.set(element, stage);
  startListening();
  const observer = new IntersectionObserver(([entry]) => {
    stage.visible = Boolean(entry?.isIntersecting);
    element.dataset.depthVisible = stage.visible ? "" : "false";
    scheduleChoose();
  });
  observer.observe(element);
  return () => {
    observer.disconnect();
    if (activeStage === element) {
      activeStage = null;
      activate(false);
    }
    if (preferredStage === element) preferredStage = null;
    stages.delete(element);
    stopListeningIfIdle();
  };
}

export function preferDepthStage(element: HTMLElement) {
  preferredStage = element;
  scheduleChoose();
}

export function releaseDepthPreference(element: HTMLElement) {
  if (preferredStage === element) preferredStage = null;
  scheduleChoose();
}
