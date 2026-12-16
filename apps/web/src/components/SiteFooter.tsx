import Link from "./AlbumLink";
import type { SiteData } from "@/lib/types";
import { memorialPath, memorialTitle } from "@/lib/memorial";
import { Lulu } from "./Lulu";

export function SiteFooter({ site }: { site: SiteData }) {
  return (
    <footer className="site-footer closing">
      <div className="wrap">
        <div className="footer-index">
          <Link href="/#top" className="lg-home" aria-label="返回首页">
            <Lulu variant="peek" />
            李婷个人站
          </Link>
          <nav aria-label="页尾导航">
            {site.navigation.map((item) => (
              <Link className="m-link m-link--bare" href={item.href} key={item.href}>
                {item.label}
              </Link>
            ))}
            <Link className="m-link m-link--bare" href={memorialPath}>
              {memorialTitle}
            </Link>
          </nav>
        </div>
        <div className="footer-legal">
          <p>{site.disclaimer}</p>
          <p>资料更新 {site.updatedAt}</p>
        </div>
      </div>
    </footer>
  );
}
