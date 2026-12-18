export type ParallaxMultiplier = number | { gyro: { x: number; y: number } };

export function parallaxMultiplier({
  depthMode,
  depthStatus,
  layer,
  touch,
  trigger,
}: {
  depthMode: "safe" | "gallery";
  depthStatus?: "PROCESSING" | "READY" | "LIMITED" | "FAILED";
  layer: "image" | "background" | "foreground";
  touch: boolean;
  trigger: "hover" | "gyro" | "manual";
}): ParallaxMultiplier {
  if (
    depthMode !== "gallery" ||
    layer !== "background" ||
    !touch ||
    trigger !== "gyro"
  ) {
    return 1;
  }
  if (depthStatus === "READY") {
    return { gyro: { x: 1.5, y: 1.35 } };
  }
  if (depthStatus === "LIMITED") {
    return { gyro: { x: 1.25, y: 1.2 } };
  }
  return 1;
}
