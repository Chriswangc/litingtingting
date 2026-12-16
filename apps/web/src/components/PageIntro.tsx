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
}: {
  index: string;
  eyebrow: string;
  title: ReactNode;
  lead: string;
  accent: "lemon" | "sky" | "silver";
  photo: PortraitName;
  aside?: ReactNode;
}) {
  return (
    <section className={`hero page-intro page-intro--${accent}`} data-enter="">
      <div className="page-intro-copy">
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="lead">{lead}</p>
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
