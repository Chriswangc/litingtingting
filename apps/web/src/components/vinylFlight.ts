type Position = { x: number; y: number; diameter: number; rotation: number };

function center(element: HTMLElement, rotation = 0): Position {
  const { x, y, width, height } = element.getBoundingClientRect();
  return { x: x + width / 2, y: y + height / 2, diameter: width, rotation };
}

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const glide = "cubic-bezier(.22,.72,.18,1)";

export function createFlight(root: HTMLDivElement) {
  const find = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  const disc = find(".record-flight");
  disc.dataset.mounted = "";
  const panel = find("#album-menu");
  const veil = find(".album-curtain");
  const dock = () => center(find(".record-trigger i"));
  const slot = () => center(find(".record-slot"), -360);
  const size = () => Math.hypot(innerWidth, innerHeight) * 1.11;
  const pivot = (rotation: number) => ({ x: innerWidth / 2, y: innerHeight / 2, diameter: size(), rotation });
  const active = new Set<Animation>();
  let token = 0;
  let opened = false;
  let endAngle = 0;
  function transform(point: Position) {
    return (
      "translate3d(" +
      point.x +
      "px," +
      point.y +
      "px,0) translate(-50%,-50%) rotate(" +
      point.rotation +
      "deg) scale(" +
      point.diameter / disc.offsetWidth +
      ")"
    );
  }
  function move(element: HTMLElement, frames: Keyframe[], ms: number, easing = glide) {
    const last = frames[frames.length - 1]!;
    if (last.transform != null) element.style.transform = String(last.transform);
    if (last.opacity != null) element.style.opacity = String(last.opacity);
    if (reduced() || !ms || !element.animate) return Promise.resolve();
    const a = element.animate(frames, { duration: ms, easing });
    active.add(a);
    return a.finished.catch(() => {}).finally(() => active.delete(a));
  }
  function travel(points: Position[], duration: number, easing = glide) {
    return move(
      disc,
      points.map((p) => ({ transform: transform(p) })),
      duration,
      easing,
    );
  }
  // Sample the same quadratic path for translation, spin and size. All frames stay on the compositor.
  function arc(start: Position, control: Position, end: Position, span = 1): Keyframe[] {
    return Array.from({ length: 21 }, (_, i) => {
      const t = i / 20;
      const at = (key: keyof Position) =>
        (1 - t) ** 2 * start[key] + 2 * t * (1 - t) * control[key] + t * t * end[key];
      return {
        offset: t * span,
        transform: transform({ x: at("x"), y: at("y"), diameter: at("diameter"), rotation: at("rotation") }),
      };
    });
  }
  function cancel() {
    token++;
    for (const a of active) {
      if (a.effect instanceof KeyframeEffect && a.effect.target instanceof HTMLElement) {
        const target = a.effect.target;
        target.style.transform = getComputedStyle(target).transform;
        target.style.opacity = getComputedStyle(target).opacity;
      }
      a.cancel();
    }
    active.clear();
    return token;
  }
  function reset() {
    opened = false;
    disc.style.transform = transform(dock());
    disc.style.opacity = "1";
    panel.style.opacity = "0";
    panel.style.transform = "none";
    veil.style.opacity = "0";
  }
  function refit() {
    if (!active.size) disc.style.transform = transform(opened ? slot() : dock());
  }
  const resize = new ResizeObserver(refit);
  resize.observe(find(".record-slot"));
  resize.observe(find(".record-trigger i"));
  window.addEventListener("resize", refit);
  reset();
  const b = dock();
  if (root.dataset.away !== "true") void travel([{ ...b, x: b.x + 120, rotation: 90 }, b], 850);
  return {
    cancel,
    reset,
    get token() {
      return token;
    },
    async open() {
      cancel();
      opened = true;
      const id = token;
      const start = dock(),
        finish = slot();
      await Promise.all([
        move(
          disc,
          arc(
            start,
            { x: innerWidth * 0.54, y: innerHeight * 0.11, diameter: finish.diameter * 0.8, rotation: -195 },
            finish,
          ),
          650,
          "cubic-bezier(.36,.02,.16,1)",
        ),
        move(veil, [{ opacity: 0 }, { opacity: 1 }], 500),
        move(
          panel,
          [
            { opacity: 0, transform: "translateY(24px)" },
            { opacity: 0, offset: 0.23 },
            { opacity: 1, transform: "none" },
          ],
          620,
        ),
      ]);
      if (id === token) refit();
    },
    async close() {
      const initial = active.size ? getComputedStyle(disc).transform : transform(slot());
      const opacity = getComputedStyle(veil).opacity;
      cancel();
      opened = false;
      const id = token;
      await Promise.all([
        move(disc, [{ transform: initial }, { transform: transform(dock()) }], 500, "cubic-bezier(.46,0,.16,1)"),
        move(veil, [{ opacity }, { opacity: 0 }], 470),
        move(
          panel,
          [{ opacity: getComputedStyle(panel).opacity }, { opacity: 0, transform: "translateY(14px)" }],
          240,
        ),
      ]);
      if (id === token) reset();
    },
    async leave(menu: boolean, reverse: boolean, ms: number, pop: boolean) {
      opened = false;
      const dir = reverse ? 1 : -1;
      const start = menu ? slot() : dock();
      endAngle = dir * 195;
      const cover = pivot(endAngle);
      const mid = {
        x: innerWidth * (reverse ? 0.64 : 0.44),
        y: innerHeight * 0.35,
        diameter: size() * 0.44,
        rotation: dir * 90,
      };
      const time = pop ? ms * 0.33 : ms * 0.44;
      const frames = arc({ ...start, rotation: 0 }, mid, cover);
      if (disc.style.transform.startsWith("matrix")) frames[0]!.transform = disc.style.transform;
      await Promise.all([
        move(disc, frames, time, "cubic-bezier(.4,0,.68,.77)"),
        move(veil, [{ opacity: pop ? 1 : getComputedStyle(veil).opacity }, { opacity: 1 }], time),
        move(
          panel,
          [{ opacity: getComputedStyle(panel).opacity }, { opacity: 0, transform: "translateY(-18px)" }],
          time * 0.55,
        ),
      ]);
    },
    async arrive(reverse: boolean, ms: number, pop: boolean) {
      const id = token;
      const dir = reverse ? 1 : -1;
      const end = { ...dock(), rotation: 360 * dir };
      const start = pivot(endAngle);
      const mid = { x: innerWidth * 0.77, y: innerHeight * 0.68, diameter: size() * 0.23, rotation: dir * 298 };
      const time = pop ? ms * 0.67 : ms * 0.56;
      await Promise.all([
        move(
          disc,
          [
            ...arc(start, mid, { ...end, y: end.y + 3, diameter: end.diameter * 0.95 }, 0.91),
            { transform: transform(end) },
          ],
          time,
          "cubic-bezier(.23,.44,.28,1)",
        ),
        move(veil, [{ opacity: 1 }, { opacity: 0 }], time * 0.72),
      ]);
      if (id === token) reset();
    },
    destroy() {
      cancel();
      resize.disconnect();
      window.removeEventListener("resize", refit);
    },
  };
}
