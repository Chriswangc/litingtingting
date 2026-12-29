import type { ReactNode } from "react";
import { PhotoDepth } from "./PhotoDepth";
import { Portrait, type PortraitName } from "./Portrait";

export function PageIntro({
  index,
  eyebrow,
  title,
  lead,
  accent,
  photo,
  aside,
  copySlots,
}: {
  index: string;
  eyebrow: string;
  title: ReactNode;
  lead: string;
  accent: "lemon" | "sky" | "silver";
  photo: PortraitName;
  aside?: ReactNode;
  copySlots?: { eyebrow?: string; title?: string; lead?: string };
}) {
  return (
    <section className={`hero page-intro page-intro--${accent}`} data-enter="">
      <div className="page-intro-copy">
        <p className="eyebrow" data-copy-slot={copySlots?.eyebrow}>{eyebrow}</p>
        <h1 className="copy-lines" data-copy-slot={copySlots?.title}>{title}</h1>
        <p className="lead" data-copy-slot={copySlots?.lead}>{lead}</p>
        {aside}
      </div>
      <PhotoDepth className="intro-photo" enter>
        <Portrait name={photo} eager />
        <span className="page-index" aria-hidden="true">
          {index}
        </span>
      </PhotoDepth>
    </section>
  );
}
