import Link from "@/components/AlbumLink";
import { Lulu } from "@/components/Lulu";

export default function NotFound() {
  return (
    <div className="not-found">
      <Lulu variant="peek" />
      <p className="eyebrow">404 / NOT ON THE SETLIST</p>
      <h1>这一页还没登场</h1>
      <p>可能是内容已下线、链接写错了，或者噜噜把这张票藏起来了。</p>
      <Link className="button-link" href="/">回到首页 →</Link>
    </div>
  );
}
