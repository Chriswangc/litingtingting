import Link from "next/link";
import type { SiteData } from "@/lib/types";
import { Arrow } from "./ArchiveArt";
import { Lulu } from "./Lulu";

export function SiteFooter({ site }: { site: SiteData }) {
  return (
    <footer className="site-footer closing">
      <div className="wrap">
        <div className="footer-invite">
          <div>
            <h2>听听入坑指南</h2>
            <p>从人物档案读起，再选一场公演，看看听听在舞台上的样子。</p>
            <Link className="btn btn--primary" href="/guide">打开入坑指南 <Arrow /></Link>
          </div>
          <Lulu variant="peek" />
        </div>
        <div className="footer-info">
          <nav aria-label="页尾导航">
            <Link href="/" className="m-link m-link--bare">首页</Link>
            {site.navigation.map((item) => <Link className="m-link m-link--bare" key={item.href} href={item.href}>{item.label}</Link>)}
          </nav>
          <div className="footer-bottom">
            <p>{site.disclaimer}</p>
            <p>© 2026 {site.name} · 资料更新 {site.updatedAt}</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
