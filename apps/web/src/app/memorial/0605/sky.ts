export const sizes = [16, 19, 22, 26, 30, 36];

type Star = { name: string; tier: number };
type Label = Star & {
  x: number;
  y: number;
  size: number;
  width: number;
  delay: number;
};
type Lane = { age: number; labels: Label[] };

const lifetime = 9600;
const stagger = 0.32;
const font = (size: number) =>
  `500 ${size}px "PingFang SC", "Microsoft YaHei", sans-serif`;
const random = (min: number, max: number) => min + Math.random() * (max - min);

export function createSky(
  ctx: CanvasRenderingContext2D,
  stars: readonly Star[],
) {
  const canvas = ctx.canvas;
  let width = 0;
  let height = 0;
  let cursor = 0;
  let lanes: Lane[] = [];
  let particles: { x: number; y: number; phase: number; radius: number }[] = [];
  let elapsed = 0;
  let paused = false;
  let lastTime = 0;
  let frame = 0;

  // Pack measured names into a lane at their closest, largest apparent size.
  function nextGroup(rowHeight: number) {
    const mobile = width < 640;
    const gap = mobile ? 32 : 56;
    const available = width - (mobile ? 40 : 80);
    const labels: Label[] = [];
    let used = 0;
    while (
      labels.length < Math.max(1, Math.floor(available / (mobile ? 104 : 165)))
    ) {
      const star = stars[cursor]!;
      let size = Math.min(
        sizes[star.tier]! * (mobile ? 0.96 : 1),
        rowHeight * 0.62,
      );
      ctx.font = font(size);
      const measured = ctx.measureText(star.name).width;
      if (measured > available) size *= available / measured;
      const span = Math.min(available, measured);
      if (labels.length && used + gap + span > available) break;
      cursor = (cursor + 1) % stars.length;
      used += (labels.length ? gap : 0) + span;
      labels.push({
        ...star,
        size,
        width: span,
        x: used - span / 2,
        y: random(-1, 1) * (rowHeight * 0.35 - size / 2),
        delay: random(0, stagger),
      });
    }
    const slack = (available - used) / labels.length;
    labels.forEach((label, index) => {
      label.x += (width - available) / 2 + slack * (index + random(0.1, 0.9));
    });
    return labels;
  }

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    if (bounds.width < 60 || bounds.height < 20) return;
    const ratio = Math.min(window.devicePixelRatio, 2);
    canvas.width = Math.round(bounds.width * ratio);
    canvas.height = Math.round(bounds.height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (width !== bounds.width || height !== bounds.height) {
      // Replay the visible group after reflow so a resize never skips a name.
      const visible = lanes.reduce((n, lane) => n + lane.labels.length, 0);
      cursor =
        (cursor + stars.length - (visible % stars.length)) % stars.length;
      width = bounds.width;
      height = bounds.height;
      const count = Math.max(1, Math.floor(height / (width < 640 ? 62 : 76)));
      const phases = Array.from({ length: count }, (_, i) => (i + 0.5) / count);
      lanes = Array.from({ length: count }, () => ({
        age:
          phases.splice(Math.floor(Math.random() * phases.length), 1)[0]! *
          lifetime *
          0.58,
        labels: nextGroup(height / count),
      }));
      particles = Array.from(
        { length: Math.min(1800, (width * height) / 480) },
        () => ({
          x: random(-0.75, 0.75),
          y: random(-0.75, 0.75),
          phase: Math.random(),
          radius: random(0.45, 1.7),
        }),
      );
    }
    draw(0);
  }

  function draw(delta: number) {
    elapsed += delta;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#e7f4ff";
    for (const dot of particles) {
      const z = (dot.phase + elapsed / 42000) % 1;
      const zoom = 1 / (1.6 - 0.88 * z);
      const x = width * (0.5 + dot.x * zoom);
      const y = height * (0.5 + dot.y * zoom);
      if (x < 0 || x > width || y < 0 || y > height) continue;
      const r = dot.radius * zoom;
      ctx.globalAlpha =
        Math.sin(z * Math.PI) *
        (0.48 + 0.33 * Math.sin(dot.phase * 735 + elapsed / 1300));
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2 * Math.PI);
      ctx.fill();
      if (r > 1.58) {
        ctx.fillRect(x - 0.45, y - 3 * r, 0.9, 6 * r);
        ctx.fillRect(x - 3 * r, y - 0.45, 6 * r, 0.9);
      }
    }

    const rowHeight = height / lanes.length;
    lanes.forEach((lane, row) => {
      lane.age += delta;
      if (lane.age >= lifetime) {
        lane.age -= lifetime;
        lane.labels = nextGroup(rowHeight);
      }
      for (const label of lane.labels) {
        const t = (lane.age / lifetime - label.delay) / (1 - stagger);
        if (t <= 0 || t >= 1) continue;
        const depth = 1 / (1 + 0.88 * (1 - t) ** 2);
        const alpha = Math.min(1, t / 0.28, (1 - t) / 0.18);
        const x =
          label.x +
          (width / 2 - label.x) * (1 - depth) * Math.min(0.65, 110 / width);
        const y =
          (row + 0.5) * rowHeight +
          label.y +
          (t - 0.5) * 0.22 * rowHeight * (row < lanes.length / 2 ? -1 : 1);
        const light = label.tier >= 4;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(depth, depth);
        ctx.globalAlpha = alpha * Math.min(1, 0.43 + t);
        ctx.fillStyle = light ? "#ffe5a3" : "#fffdf4";
        ctx.font = font(label.size);
        if (light) {
          ctx.shadowColor = "#ffbf55a1";
          ctx.shadowBlur = 14;
        }
        ctx.fillText(label.name, 0, 0);
        ctx.translate(-label.width / 2 - 10, 0);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-1.8, -1.8, 3.6, 3.6);
        ctx.restore();
      }
    });
    ctx.globalAlpha = 1;
  }

  function tick(now: number) {
    if (now - lastTime >= 1000 / 40) {
      draw(lastTime ? Math.min(now - lastTime, 100) : 0);
      lastTime = now;
    }
    frame = requestAnimationFrame(tick);
  }

  function sync() {
    cancelAnimationFrame(frame);
    lastTime = 0;
    if (!paused && !document.hidden) frame = requestAnimationFrame(tick);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  document.addEventListener("visibilitychange", sync);
  resize();
  sync();
  return {
    setPaused(value: boolean) {
      paused = value;
      sync();
    },
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
    },
  };
}
