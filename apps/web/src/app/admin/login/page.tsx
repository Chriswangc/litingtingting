"use client";

import { LockOutlined, MailOutlined } from "@ant-design/icons";
import { Alert, Button, Card, Form, Input } from "antd";
import { useState } from "react";
import { Lulu } from "@/components/Lulu";
import { adminFetch, type AdminUser } from "@/lib/admin";

type LoginResult = { user: AdminUser; expiresAt: string };

export default function AdminLogin() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (values: { email: string; password: string }) => {
    setBusy(true);
    setError("");
    try {
      const result = await adminFetch<LoginResult>("/auth/login", {
        method: "POST",
        body: JSON.stringify(values),
      });
      window.location.replace(
        result.user.mustChangePassword ? "/admin/account" : "/admin",
      );
    } catch (value) {
      if (value instanceof TypeError) {
        setError("无法连接后台服务，请稍后重试。");
      } else {
        setError(value instanceof Error ? value.message : "登录失败");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-login">
      <section className="admin-login-art">
        <Lulu variant="walking" />
        <p>内容创作与发布后台</p>
        <h1>
          把每一次登场，
          <br />
          认真放进档案。
        </h1>
        <span>后台账号由最高管理员创建。登录状态最长保留十五天，到期后需要重新输入密码。</span>
      </section>
      <Card className="admin-login-card" title="运营后台登录">
        <p className="admin-muted">
          使用最高管理员分配的邮箱和密码登录。首次登录需要先修改临时密码。
        </p>
        {error && <Alert type="error" showIcon title={error} />}
        <Form layout="vertical" onFinish={submit} requiredMark={false} size="large">
          <Form.Item
            label="登录邮箱"
            name="email"
            rules={[{ required: true, type: "email", message: "请输入有效邮箱" }]}
          >
            <Input prefix={<MailOutlined />} autoComplete="username" />
          </Form.Item>
          <Form.Item
            label="密码"
            name="password"
            rules={[{ required: true, message: "请输入密码" }]}
          >
            <Input.Password prefix={<LockOutlined />} autoComplete="current-password" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={busy}>
            登录后台
          </Button>
        </Form>
      </Card>
    </div>
  );
}
