"use client";

import { ArrowLeftOutlined, LockOutlined, LogoutOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Card, Form, Input, Spin, Tag, message } from "antd";
import { adminFetch, type AdminUser } from "@/lib/admin";

type MeResponse = { user: AdminUser };
type PasswordResponse = { user: AdminUser };

export default function AdminAccountPage() {
  const client = useQueryClient();
  const [profileForm] = Form.useForm<{ name: string }>();
  const [passwordForm] = Form.useForm<{
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }>();
  const me = useQuery({
    queryKey: ["admin-me"],
    queryFn: () => adminFetch<MeResponse>("/auth/me"),
    retry: false,
  });
  const profile = useMutation({
    mutationFn: (name: string) =>
      adminFetch<MeResponse>("/account/profile", {
        method: "PATCH",
        body: JSON.stringify({ name }),
      }),
    onSuccess: (result) => {
      message.success("姓名已更新");
      client.setQueryData(["admin-me"], result);
      profileForm.setFieldsValue({ name: result.user.name });
    },
    onError: (error) => message.error(error.message),
  });
  const password = useMutation({
    mutationFn: (values: {
      currentPassword: string;
      newPassword: string;
    }) =>
      adminFetch<PasswordResponse>("/account/password", {
        method: "POST",
        body: JSON.stringify(values),
      }),
    onSuccess: () => {
      message.success("密码已更新，其他设备需要使用新密码重新登录");
      window.location.replace("/admin");
    },
    onError: (error) => message.error(error.message),
  });
  const logout = async () => {
    await adminFetch("/auth/logout", { method: "POST" }).catch(() => undefined);
    window.location.replace("/admin/login");
  };

  if (me.isLoading) {
    return <div className="admin-loading"><Spin size="large" /></div>;
  }
  if (!me.data?.user) {
    return (
      <div className="admin-account-shell">
        <Alert
          type="error"
          showIcon
          title="无法读取账号信息"
          description={me.error?.message || "请重新登录后再试。"}
        />
      </div>
    );
  }

  const user = me.data.user;
  const forced = user.mustChangePassword;
  const roleName =
    user.role === "OWNER" ? "最高管理员" : user.role === "ADMIN" ? "管理员" : "编辑";

  return (
    <div className="admin-account-shell">
      <header className="admin-account-head">
        <div>
          <p>{forced ? "首次登录 / 密码已重置" : "个人账号"}</p>
          <h1>{forced ? "先设置你的正式密码" : "账号与安全"}</h1>
        </div>
        <div className="approval-actions">
          {!forced && <Button icon={<ArrowLeftOutlined />} href="/admin">返回工作台</Button>}
          <Button icon={<LogoutOutlined />} onClick={logout}>退出登录</Button>
        </div>
      </header>

      {forced && (
        <Alert
          type="warning"
          showIcon
          title="修改密码前不能进入其他后台页面"
          description="当前是最高管理员分配的临时密码。设置新密码后，其他设备上的旧登录都会失效。"
        />
      )}

      {!forced && (
        <Card title="个人资料">
          <dl className="admin-account-identity">
            <div><dt>登录邮箱</dt><dd>{user.email}</dd></div>
            <div><dt>角色</dt><dd><Tag>{roleName}</Tag></dd></div>
          </dl>
          <p className="admin-muted">登录邮箱和角色只能由最高管理员修改。</p>
          <Form
            form={profileForm}
            layout="vertical"
            initialValues={{ name: user.name }}
            onFinish={(values) => profile.mutate(values.name)}
          >
            <Form.Item
              name="name"
              label="显示姓名"
              rules={[
                { required: true, whitespace: true, message: "请填写姓名" },
                { max: 80, message: "姓名不能超过 80 个字符" },
              ]}
            >
              <Input maxLength={80} />
            </Form.Item>
            <Button type="primary" htmlType="submit" loading={profile.isPending}>
              保存姓名
            </Button>
          </Form>
        </Card>
      )}

      <Card title={forced ? "设置正式密码" : "修改密码"}>
        <Form
          form={passwordForm}
          layout="vertical"
          requiredMark={false}
          onFinish={({ currentPassword, newPassword }) =>
            password.mutate({ currentPassword, newPassword })
          }
        >
          <Form.Item
            name="currentPassword"
            label="当前密码"
            rules={[{ required: true, message: "请输入当前密码" }]}
          >
            <Input.Password prefix={<LockOutlined />} autoComplete="current-password" />
          </Form.Item>
          <Form.Item
            name="newPassword"
            label="新密码"
            extra="至少 12 位，不能与当前密码相同。修改后只保留当前设备的登录状态。"
            rules={[
              { required: true, message: "请输入新密码" },
              { min: 12, message: "新密码至少 12 位" },
            ]}
          >
            <Input.Password prefix={<LockOutlined />} autoComplete="new-password" />
          </Form.Item>
          <Form.Item
            name="confirmPassword"
            label="再次输入新密码"
            dependencies={["newPassword"]}
            rules={[
              { required: true, message: "请再次输入新密码" },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  return !value || getFieldValue("newPassword") === value
                    ? Promise.resolve()
                    : Promise.reject(new Error("两次输入的新密码不一致"));
                },
              }),
            ]}
          >
            <Input.Password prefix={<LockOutlined />} autoComplete="new-password" />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={password.isPending}>
            {forced ? "修改并进入后台" : "修改密码"}
          </Button>
        </Form>
      </Card>
    </div>
  );
}
