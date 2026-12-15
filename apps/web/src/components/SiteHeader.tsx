"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Drawer } from "antd";
import type { SiteData } from "@/lib/types";
import { Icon } from "./ArchiveArt";

export function SiteHeader({ site }: { site: SiteData }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const links = [{ href: "/", label: "首页" }, ...site.navigation.filter((item) => item.href !== "/")];
  const topic = site.activeTopic && `/topics/${site.activeTopic}`;
  const current = (href: string) => pathname === href || pathname.startsWith(href + "/") ? "page" : undefined;

  return (
    <>
      <header className="site-header nav nav--centre">
        <div className="wrap">
          <Link className="brand" href="/" aria-label="李婷个人站首页">
            <span className="brand-mark">听</span>
            <span>
              <b>李婷个人站</b>
              <small>LI TING FAN SITE</small>
            </span>
          </Link>
          <nav className="desktop-nav" aria-label="主导航">
            {links.map(({ href, label }) => <Link key={href} aria-current={current(href)} href={href}>{label}</Link>)}
          </nav>
          {topic && <Link href={topic} className="topic-link btn" aria-current={current(topic)}><Icon name="ticket" />纪念专题</Link>}
          <button className="menu-trigger btn" type="button" onClick={() => setOpen(true)} aria-label="打开导航菜单" aria-expanded={open}>
            <i /><i />
          </button>
        </div>
      </header>
      <Drawer open={open} onClose={() => setOpen(false)} placement="right" size="100%" className="mobile-drawer" title="档案目录">
        <nav className="drawer-nav" aria-label="移动端导航">
          {links.map(({ href, label }, index) => (
            <Link key={href} href={href} aria-current={current(href)} onClick={() => setOpen(false)}>
              <b>{String(index).padStart(2, "0")}</b>
              <span>{label}</span>
            </Link>
          ))}
          {topic && (
            <Link href={topic} aria-current={current(topic)} onClick={() => setOpen(false)}>
              <Icon name="ticket" />纪念专题
            </Link>
          )}
        </nav>
      </Drawer>
    </>
  );
}
