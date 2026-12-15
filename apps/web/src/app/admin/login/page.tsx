"use client";

import { LockOutlined, MailOutlined } from "@ant-design/icons";
import { Alert, Button, Card, Form, Input } from "antd";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { adminFetch } from "@/lib/admin";
import { Lulu } from "@/components/Lulu";

export default function AdminLogin() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (values: { email: string; password: string }) => {
    setBusy(true);
    setError("");
    try {
      await adminFetch("/auth/login", { method: "POST", body: JSON.stringify(values) });
      router.push("/admin");
      router.refresh();
    } catch (value) {
      setError(value instanceof Error ? value.message : "登录失败");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="admin-login">
      <section className="admin-login-art">
        <Lulu variant="walking" />
        <p>CONTENT STUDIO / LU LU IS WATCHING THE DRAFTS</p>
        <h1>把每一次登场，<br />认真放进档案。</h1>
        <span>公开端没有登录。这里只供站长与内容编辑使用。</span>
      </section>
      <Card className="admin-login-card" title="运营后台登录">
        <p className="admin-muted">账号由管理员在后台或命令行创建，不开放公开注册。</p>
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
      </Card>
    </div>
  );
}
