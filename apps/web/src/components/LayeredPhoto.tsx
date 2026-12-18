"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  autoEnableTouchDepth,
  enableTouchDepth,
  getTouchDepthMode,
  preferDepthStage,
  registerDepthStage,
  releaseDepthPreference,
  subscribeTouchDepthMode,
  toggleTouchDepth,
  type TouchDepthMode,
} from "@/lib/depth-motion";
import { parallaxMultiplier } from "@/lib/parallax-multiplier";

type Engine = typeof import("img-auto-parallax");
type ParallaxElement = HTMLElement & {
  setPointer: (x: number | null, y?: number) => void;
};

let engine: Promise<Engine> | undefined;
function loadEngine() {
  engine ??= import("img-auto-parallax").then((module) => {
    module.defineImgAutoParallax();
    return module;
  });
  return engine;
}

export type LayeredPhotoProps = {
  src: string;
  srcSet?: string;
  sizes?: string;
  alt: string;
  width: number;
  height: number;
  className?: string;
  depthUrl?: string | null;
  depthStrength?: number | null;
  depthCutoff?: number | null;
  depthStatus?: "PROCESSING" | "READY" | "LIMITED" | "FAILED";
  loading?: "eager" | "lazy";
  fetchPriority?: "high" | "low" | "auto";
  decoding?: "async" | "sync" | "auto";
  objectPosition?: string;
  fit?: "cover" | "contain";
  depthMode?: "safe" | "gallery";
  fallback?: ReactNode;
  onImageLoad?: (source: string) => void;
  onImageError?: (source: string) => void;
};

export function LayeredPhoto({
  src,
  srcSet,
  sizes,
  alt,
  width,
  height,
  className,
  depthUrl,
  depthStrength,
  depthCutoff,
  depthStatus,
  loading = "lazy",
  fetchPriority = "auto",
  decoding = "async",
  objectPosition,
  fit = "cover",
  depthMode = "safe",
  fallback,
  onImageLoad,
  onImageError,
}: LayeredPhotoProps) {
  const stageId = `photo-depth-${useId().replaceAll(":", "")}`;
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const layers = useRef<ParallaxElement[]>([]);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const [active, setActive] = useState(false);
  const [ready, setReady] = useState(false);
  const [engaged, setEngaged] = useState(false);
  const [touch, setTouch] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [failed, setFailed] = useState(false);
  const [checkingTilt, setCheckingTilt] = useState(false);
  const touchMode = useSyncExternalStore<TouchDepthMode>(
    subscribeTouchDepthMode,
    getTouchDepthMode,
    () => "prompt",
  );
  const usable =
    Boolean(depthUrl) &&
    depthStatus !== "PROCESSING" &&
    depthStatus !== "FAILED";

  useEffect(() => {
    const coarse = matchMedia("(hover: none), (pointer: coarse)");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setTouch(
        coarse.matches ||
          matchMedia("(hover: none) and (pointer: coarse)").matches,
      );
      setReducedMotion(reduced.matches);
    };
    sync();
    coarse.addEventListener("change", sync);
    reduced.addEventListener("change", sync);
    return () => {
      coarse.removeEventListener("change", sync);
      reduced.removeEventListener("change", sync);
    };
  }, []);

  useEffect(() => {
    const element = stage.current;
    if (!element || !usable || reducedMotion) {
      setActive(false);
      setEngaged(false);
      return;
    }
    return registerDepthStage(element, setActive);
  }, [usable, reducedMotion]);

  useEffect(() => {
    if (!touch || !usable || reducedMotion || touchMode !== "prompt") return;
    void autoEnableTouchDepth();
  }, [reducedMotion, touch, touchMode, usable]);

  const applyPointer = (x: number | null, y = 0) => {
    layers.current.forEach((layer) => layer.setPointer(x, y));
  };

  useEffect(() => {
    if (
      !active ||
      !usable ||
      reducedMotion ||
      !depthUrl ||
      (touch && (touchMode === "prompt" || touchMode === "paused"))
    ) {
      layers.current = [];
      scene.current?.replaceChildren();
      setReady(false);
      if (!touch || !active) setEngaged(false);
      return;
    }

    let disposed = false;
    let observer: MutationObserver | undefined;
    void (async () => {
      const module = await loadEngine();
      if (disposed || !scene.current) return;
      const trigger = touch
        ? touchMode === "manual"
          ? "manual"
          : "gyro"
        : "hover";
      const separate = depthMode === "gallery" && Boolean(module.hasWebGpu());
      const definitions: Array<{
        layer: "image" | "background" | "foreground";
        strength: number;
      }> = separate
        ? [
            {
              layer: "background",
              strength: touch ? 0.01 : 0.012,
            },
            {
              layer: "foreground",
              strength: touch ? 0.0022 : 0.003,
            },
          ]
        : [
            {
              layer: "image",
              strength: Math.min(depthStrength ?? 0.006, touch ? 0.005 : 0.006),
            },
          ];
      const next = definitions.map(({ layer, strength }) => {
        const element = document.createElement(
          "img-auto-parallax",
        ) as ParallaxElement;
        element.setAttribute("src", src);
        element.setAttribute("src-depth", depthUrl);
        element.setAttribute("layer", layer);
        element.setAttribute("renderer", "auto");
        element.setAttribute("trigger", trigger);
        element.setAttribute("trigger-hover-target", `#${stageId}`);
        element.setAttribute("strength", String(strength));
        element.setAttribute(
          "multiplier",
          JSON.stringify(
            parallaxMultiplier({
              depthMode,
              depthStatus,
              layer,
              touch,
              trigger,
            }),
          ),
        );
        // A low gallery threshold keeps the complete subject in front.
        element.setAttribute(
          "cutoff",
          String(separate ? 0.28 : Math.min(depthCutoff ?? 0.56, 0.56)),
        );
        element.setAttribute("focus-depth", separate ? "0.34" : "0.5");
        element.setAttribute("smoothing", separate ? "170" : "190");
        element.setAttribute("aria-hidden", "true");
        return element;
      });
      layers.current = next;
      scene.current.replaceChildren(...next);
      const markReady = () => {
        if (next.some((element) => element.dataset.state !== "ready")) return;
        setReady(true);
        if (!touch || touchMode === "active" || touchMode === "automatic") {
          setEngaged(true);
        }
      };
      observer = new MutationObserver(() => {
        markReady();
      });
      next.forEach((element) => {
        observer?.observe(element, {
          attributes: true,
          attributeFilter: ["data-state"],
        });
      });
      markReady();
    })();

    return () => {
      disposed = true;
      observer?.disconnect();
      layers.current = [];
      scene.current?.replaceChildren();
      setReady(false);
      setEngaged(false);
    };
  }, [
    active,
    depthCutoff,
    depthMode,
    depthStatus,
    depthStrength,
    depthUrl,
    reducedMotion,
    src,
    stageId,
    touch,
    touchMode,
    usable,
  ]);

  const moveManual = (event: PointerEvent<HTMLDivElement>) => {
    if (!touch || touchMode !== "manual" || !drag.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.max(
      -1,
      Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2),
    );
    const y = Math.max(
      -1,
      Math.min(1, ((event.clientY - rect.top) / rect.height - 0.5) * 2),
    );
    drag.current.x = x;
    drag.current.y = y;
    setEngaged(true);
    applyPointer(x, y);
  };

  const keyMove = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!touch || touchMode !== "manual" || !ready) return;
    const position: Record<string, [number, number]> = {
      ArrowLeft: [-0.7, 0],
      ArrowRight: [0.7, 0],
      ArrowUp: [0, -0.7],
      ArrowDown: [0, 0.7],
    };
    const next = position[event.key];
    if (!next) return;
    event.preventDefault();
    setEngaged(true);
    applyPointer(next[0], next[1]);
  };

  const keyRest = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!event.key.startsWith("Arrow")) return;
    applyPointer(null);
    setEngaged(false);
  };

  const style = {
    "--photo-object-position": objectPosition ?? "50% 50%",
    "--focus": objectPosition ?? "50% 50%",
    "--photo-fit": fit,
  } as CSSProperties;

  if (failed) return fallback ?? null;

  return (
    <div
      ref={stage}
      id={stageId}
      className={`layered-photo${className ? ` ${className}` : ""}`}
      style={style}
      data-depth-ready={ready ? "" : undefined}
      data-depth-active={active ? "" : undefined}
      data-depth-engaged={engaged && ready ? "" : undefined}
      data-touch={touch ? "" : undefined}
      tabIndex={touch && touchMode === "manual" && ready ? 0 : undefined}
      role={touch && touchMode === "manual" && ready ? "group" : undefined}
      aria-label={
        touch && touchMode === "manual" && ready
          ? "照片；拖动上下文，或使用方向键改变观看角度"
          : undefined
      }
      onTouchStart={(event) => {
        if (touch && touchMode === "manual" && ready) {
          event.stopPropagation();
        }
      }}
      onPointerEnter={() => {
        if (!touch && usable && !reducedMotion) {
          preferDepthStage(stage.current!);
          setEngaged(true);
        }
      }}
      onPointerLeave={() => {
        if (!touch) {
          releaseDepthPreference(stage.current!);
          setEngaged(false);
        }
      }}
      onPointerDown={(event) => {
        if (!touch || touchMode !== "manual" || !ready) return;
        drag.current = { id: event.pointerId, x: 0, y: 0 };
        event.currentTarget.setPointerCapture(event.pointerId);
        moveManual(event);
      }}
      onPointerMove={moveManual}
      onPointerUp={(event) => {
        if (!drag.current || drag.current.id !== event.pointerId) return;
        drag.current = null;
        applyPointer(null);
        setEngaged(false);
      }}
      onPointerCancel={(event) => {
        if (!drag.current || drag.current.id !== event.pointerId) return;
        drag.current = null;
        applyPointer(null);
        setEngaged(false);
      }}
      onKeyDown={keyMove}
      onKeyUp={keyRest}
      onBlur={() => {
        applyPointer(null);
        setEngaged(false);
      }}
    >
      <img
        className="layered-photo__still"
        src={src}
        srcSet={srcSet}
        sizes={sizes}
        width={width}
        height={height}
        alt={alt}
        loading={loading}
        fetchPriority={fetchPriority}
        decoding={decoding}
        onLoad={(event) => onImageLoad?.(event.currentTarget.currentSrc)}
        onError={(event) => {
          onImageError?.(event.currentTarget.currentSrc);
          setFailed(true);
        }}
      />
      <div ref={scene} className="layered-photo__scene" aria-hidden="true" />
      {touch && usable && !reducedMotion && touchMode !== "automatic" && (
        <div
          className="layered-photo__controls"
          onTouchStart={(event) => event.stopPropagation()}
          onPointerDown={(event) => event.stopPropagation()}
        >
          {touchMode === "manual" ? (
            <span role="status">晃动手机</span>
          ) : (
            <button
              type="button"
              disabled={checkingTilt}
              onClick={() => {
                if (touchMode === "prompt") {
                  setCheckingTilt(true);
                  void enableTouchDepth().finally(() => setCheckingTilt(false));
                } else {
                  toggleTouchDepth();
                }
              }}
            >
              {touchMode === "prompt"
                ? checkingTilt
                  ? "正在检查…"
                  : "启用倾动"
                : touchMode === "active"
                  ? "暂停动态"
                  : "继续倾动"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
