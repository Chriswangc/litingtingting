import type { ReactNode } from "react";

export function PageIntro({
  index,
  eyebrow,
  title,
  lead,
  accent,
  aside,
}: {
  index: string;
  eyebrow: string;
  title: ReactNode;
  lead: string;
  accent: "lemon" | "sky" | "silver";
  aside?: ReactNode;
}) {
  return (
    <section className={`page-intro page-intro--${accent}`}>
      <div className="page-index">{index}</div>
      <div className="page-intro-copy">
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="lead">{lead}</p>
      </div>
      {aside && <div className="page-intro-aside">{aside}</div>}
    </section>
  );
}
