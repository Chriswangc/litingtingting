"use client";

import {
  AppstoreOutlined,
  AuditOutlined,
  CheckSquareOutlined,
  CloseOutlined,
  FileTextOutlined,
  HistoryOutlined,
  LogoutOutlined,
  MenuOutlined,
  PictureOutlined,
  PictureFilled,
  SettingOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Button, Layout, Menu, Result, Spin } from "antd";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { adminFetch, type AdminUser } from "@/lib/admin";

const { Sider, Header, Content } = Layout;

const menu = [
  { key: "/admin", icon: <AppstoreOutlined />, label: "工作台" },
  { key: "/admin/content", icon: <FileTextOutlined />, label: "内容与发布" },
  { key: "/admin/timeline", icon: <HistoryOutlined />, label: "成长时间轴" },
  { key: "/admin/media", icon: <PictureOutlined />, label: "授权媒体库" },
  { key: "/admin/gallery", icon: <PictureFilled />, label: "影像收藏" },
  { key: "/admin/settings", icon: <SettingOutlined />, label: "站点配置" },
  { key: "/admin/approvals", icon: <CheckSquareOutlined />, label: "准入审核" },
  { key: "/admin/users", icon: <TeamOutlined />, label: "账号与权限" },
  { key: "/admin/audit", icon: <AuditOutlined />, label: "操作记录" },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [isCompact, setIsCompact] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const publicPage = ["/admin/login", "/admin/super-login", "/admin/access"].includes(pathname);
  const me = useQuery({
    queryKey: ["admin-me"],
    queryFn: () => adminFetch<{ user: AdminUser }>("/auth/me"),
    enabled: !publicPage,
    retry: false,
  });

  useEffect(() => {
    const query = window.matchMedia("(max-width: 991px)");
    const sync = () => {
      setIsCompact(query.matches);
      if (!query.matches) setMenuOpen(false);
    };
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  if (publicPage) return <div className={pathname === "/admin/access" ? "admin-access-shell" : "admin-login-page"}>{children}</div>;
  if (me.isLoading) return <div className="admin-loading"><Spin size="large" /></div>;
  const user = me.data?.user;
  if (!user) {
    return (
      <div className="admin-loading">
        <Result
          status="warning"
          title="暂时无法确认登录状态"
          subTitle="请检查后台服务是否已启动，然后重试。"
          extra={[
            <Button key="retry" type="primary" onClick={() => me.refetch()}>重试</Button>,
            <Button key="login" href="/admin/login">前往登录</Button>,
          ]}
        />
      </div>
    );
  }
  const selected = menu.find((item) => item.key !== "/admin" && pathname.startsWith(item.key))?.key || "/admin";
  const logout = async () => {
    await adminFetch("/auth/logout", { method: "POST" });
    window.location.replace("/admin/login");
  };
  return (
    <Layout className={`admin-layout${menuOpen ? " admin-layout--menu-open" : ""}`}>
      {isCompact && menuOpen && (
        <button className="admin-sidebar-scrim" type="button" aria-label="关闭导航" onClick={() => setMenuOpen(false)} />
      )}
      <Sider
        className="admin-sider"
        breakpoint="lg"
        collapsed={isCompact && !menuOpen}
        collapsedWidth={0}
        trigger={null}
        width={252}
        theme="dark"
      >
        <a className="admin-brand" href="/admin" aria-label="返回工作台">
          <span>听</span>
          <span>
            <b>李婷个人站</b>
            <small>内容管理后台</small>
          </span>
        </a>
        <Menu
          mode="inline"
          theme="dark"
          selectedKeys={[selected]}
          items={menu.map((item) => ({
            ...item,
            disabled:
              (item.key === "/admin/users" || item.key === "/admin/approvals") &&
              user.role !== "SUPER_ADMIN",
          }))}
          onClick={({ key }) => {
            setMenuOpen(false);
            router.push(key);
          }}
        />
        <div className="admin-side-note">
          <b>发布规则</b>
          <p>通用内容使用草稿与公开版本；影像收藏在上传完成后直接公开，可随时隐藏。</p>
        </div>
      </Sider>
      <Layout className="admin-main">
        <Header className="admin-header">
          <div className="admin-header__context">
            {isCompact && (
              <Button
                className="admin-menu-button"
                icon={menuOpen ? <CloseOutlined /> : <MenuOutlined />}
                aria-label={menuOpen ? "关闭导航" : "打开导航"}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((open) => !open)}
              />
            )}
            <span className="admin-avatar" aria-hidden="true">{user.name.slice(0, 1)}</span>
            <div className="admin-user">
              <div>
                <b>{user.name}</b>
                <span className="admin-role">
                  {user.role === "SUPER_ADMIN" ? "超级管理员" : user.role === "ADMIN" ? "管理员" : "编辑"}
                </span>
              </div>
              <small>{user.email || "QQ 已验证"}</small>
            </div>
          </div>
          <Button className="admin-logout" icon={<LogoutOutlined />} aria-label="退出登录" onClick={logout}>
            <span className="admin-logout-label">退出登录</span>
          </Button>
        </Header>
        <Content className="admin-content">{children}</Content>
      </Layout>
    </Layout>
  );
}
