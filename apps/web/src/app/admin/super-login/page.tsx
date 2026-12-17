"use client";

import { LockOutlined, MailOutlined } from "@ant-design/icons";
import { Alert, Button, Card, Form, Input } from "antd";
import Link from "next/link";
import { useState } from "react";
import { Lulu } from "@/components/Lulu";
import { adminFetch } from "@/lib/admin";

export default function SuperAdminLogin() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (values: { email: string; password: string }) => {
    setBusy(true);
    setError("");
    try {
      await adminFetch("/auth/login", { method: "POST", body: JSON.stringify(values) });
      window.location.replace("/admin");
    } catch (value) {
      if (value instanceof TypeError) setError("无法连接后台服务，请稍后重试。");
      else setError(value instanceof Error ? value.message : "登录失败");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="admin-login">
      <section className="admin-login-art">
        <Lulu variant="walking" />
        <p>受限运维入口</p>
        <h1>只给超级管理员，<br />保留一条密码退路。</h1>
        <span>普通管理员和编辑不能使用密码登录。登录状态最长保留三天，不会自动续期。</span>
      </section>
      <Card className="admin-login-card" title="超级管理员登录">
        <p className="admin-muted">此入口只在服务端接受启用中的超级管理员。首次创建和密码重置需要服务器运维命令。</p>
        {error && <Alert type="error" showIcon title={error} />}
        <Form layout="vertical" onFinish={submit} requiredMark={false} size="large">
          <Form.Item label="邮箱" name="email" rules={[{ required: true, type: "email", message: "请输入有效邮箱" }]}>
            <Input prefix={<MailOutlined />} autoComplete="username" />
          </Form.Item>
          <Form.Item label="密码" name="password" rules={[{ required: true, min: 12, message: "密码至少 12 位" }]}>
            <Input.Password prefix={<LockOutlined />} autoComplete="current-password" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={busy}>进入编辑台</Button>
        </Form>
        <div className="admin-login-alternative">
          <span>普通成员与已绑定 QQ 的超级管理员</span>
          <Link href="/admin/login">返回 QQ 登录</Link>
        </div>
      </Card>
    </div>
  );
}
