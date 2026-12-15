"use client";

import {
  AppstoreOutlined,
  AuditOutlined,
  FileTextOutlined,
  LogoutOutlined,
  PictureOutlined,
  SettingOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Button, Layout, Menu, Spin, Tag } from "antd";
import { usePathname, useRouter } from "next/navigation";
import { adminFetch, type AdminUser } from "@/lib/admin";

const { Sider, Header, Content } = Layout;

const menu = [
  { key: "/admin", icon: <AppstoreOutlined />, label: "工作台" },
  { key: "/admin/content", icon: <FileTextOutlined />, label: "内容与发布" },
  { key: "/admin/media", icon: <PictureOutlined />, label: "授权媒体库" },
  { key: "/admin/settings", icon: <SettingOutlined />, label: "站点配置" },
  { key: "/admin/users", icon: <TeamOutlined />, label: "账号与权限" },
  { key: "/admin/audit", icon: <AuditOutlined />, label: "操作记录" },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const login = pathname === "/admin/login";
  const me = useQuery({ queryKey: ["admin-me"], queryFn: () => adminFetch<{ user: AdminUser }>("/auth/me"), enabled: !login });
  if (login) return <main className="admin-login-page">{children}</main>;
  if (me.isLoading) return <div className="admin-loading"><Spin size="large" /></div>;
  const user = me.data?.user;
  if (!user) return <div className="admin-loading">请重新登录。</div>;
  const selected = menu.find((item) => item.key !== "/admin" && pathname.startsWith(item.key))?.key || "/admin";
  const logout = async () => {
    await adminFetch("/auth/logout", { method: "POST" });
    router.push("/admin/login");
  };
  return (
    <Layout className="admin-layout">
      <Sider breakpoint="lg" collapsedWidth="0" width={236} theme="light">
        <div className="admin-brand"><span>听</span><div><b>李婷个人站</b><small>CONTENT STUDIO</small></div></div>
        <Menu mode="inline" selectedKeys={[selected]} items={menu.map((item) => ({ ...item, disabled: (item.key === "/admin/users" || item.key === "/admin/audit") && user.role !== "ADMIN" }))} onClick={({ key }) => router.push(key)} />
        <div className="admin-side-note"><b>发布规则</b><p>草稿与公开版本完全隔离。只有管理员可以发布、下线和调整站点配置。</p></div>
      </Sider>
      <Layout>
        <Header className="admin-header">
          <div><Tag color={user.role === "ADMIN" ? "gold" : "blue"}>{user.role === "ADMIN" ? "管理员" : "编辑"}</Tag><span>{user.name} · {user.email}</span></div>
          <Button icon={<LogoutOutlined />} onClick={logout}>退出</Button>
        </Header>
        <Content className="admin-content">{children}</Content>
      </Layout>
    </Layout>
  );
}
