import type { CSSProperties } from "react";
import { LayeredPhoto } from "./LayeredPhoto";

// Editorial artwork only. These keys never stand in for gallery IDs or event records.
const portraits = {
  microphone: ["李婷身穿黄色格裙，手持话筒", "50% 35%", 1200, 1600],
  cherry: ["李婷身穿蓝色背带裙的舞台照", "42% 12%", 1200, 1800],
  amber: ["暖色侧光下的李婷抬起手臂起舞", "46% 14%", 1200, 1800],
  midnight: ["蓝色侧光下的李婷与飞扬的长发", "66% 19%", 1200, 1800],
  solo: ["李婷身穿黑色演出服站在幕布前", "53% 2%", 1200, 1800],
  hearts: ["李婷身穿红蓝演出服，身旁是玫瑰与红心", "57% 31%", 1200, 1830],
  rose: ["李婷戴着红玫瑰发饰", "52% 42%", 1200, 2133],
  sunlight: ["阳光下身穿绿色毛衣的李婷", "49% 18%", 1080, 1620],
  closeup: ["透过玻璃杯看向镜头的李婷", "62% 32%", 1080, 1620],
  cherries: ["李婷侧卧在窗边，手中拿着红樱桃", "57% 47%", 1200, 800],
  summer: ["蓝裙背包的李婷走在田野旁", "48% 46%", 1080, 1620],
  blue: ["李婷站在亮蓝色的舞台灯光下", "48% 12%", 1200, 1800],
  monochrome: ["李婷靠在拼贴画墙边的黑白肖像", "23% 58%", 1440, 960],
  studio: ["拼贴画和吉他旁的李婷，黑白写真", "36% 34%", 1200, 800],
  guitar: ["身穿黑裙的李婷手持电吉他，琴颈伸向黑胶唱片", "50% 50%", 1440, 1320],
  skirt: ["李婷身穿白衫蓝裙，举起一只手", "51% 47%", 1200, 2133],
  knit: ["李婷身着蓝色针织衫的近景肖像", "54% 25%", 1200, 1600],
  terrace: ["李婷在阳光下的湖边露台", "62% 38%", 1200, 900],
  pink: ["粉色蝴蝶结装扮的李婷", "63% 31%", 1200, 1597],
} as const;

export type PortraitName = keyof typeof portraits;

export function Portrait({
  name,
  className,
  eager = false,
  decorative = false,
  layered = false,
  sizes = "(max-width: 960px) 88vw, (max-width: 1440px) 44vw, 640px",
}: {
  name: PortraitName;
  className?: string;
  eager?: boolean;
  decorative?: boolean;
  layered?: boolean;
  sizes?: string;
}) {
  const [alt, focus, width, height] = portraits[name];
  const url = (size: number) => `/portraits/${name}-${size}.webp`;
  if (layered) {
    return (
      <LayeredPhoto
        className={className}
        src={url(800)}
        srcSet={[480, 800, width]
          .map((size) => `${url(size)} ${size}w`)
          .join(", ")}
        sizes={sizes}
        width={width}
        height={height}
        alt={decorative ? "" : alt}
        objectPosition={focus}
        depthUrl={`/portraits/${name}-800.depth.png`}
        depthStatus="READY"
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : "auto"}
        decoding="async"
      />
    );
  }
  return (
    <img
      className={className}
      data-source="client"
      src={url(800)}
      srcSet={[480, 800, width]
        .map((size) => `${url(size)} ${size}w`)
        .join(", ")}
      sizes={sizes}
      width={width}
      height={height}
      alt={decorative ? "" : alt}
      style={{ "--focus": focus } as CSSProperties}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : "auto"}
      decoding="async"
    />
  );
}
