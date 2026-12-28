"use client";

import { EditOutlined, KeyOutlined, PlusOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Card, Form, Input, Modal, Popconfirm, Select, Switch, Table, Tag, message } from "antd";
import { useState } from "react";
import { adminFetch } from "@/lib/admin";

type Role = "OWNER" | "ADMIN" | "EDITOR";
type User = {
  id: string;
  email: string | null;
  name: string;
  role: Role;
  active: boolean;
  mustChangePassword: boolean;
  _count: { sessions: number };
  createdAt: string;
};

const roleLabels: Record<Role, string> = {
  OWNER: "最高管理员",
  ADMIN: "管理员",
  EDITOR: "编辑",
};
const assignableRoles = [
  { label: "管理员", value: "ADMIN" },
  { label: "编辑", value: "EDITOR" },
];

export default function AdminUsersPage() {
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [resetting, setResetting] = useState<User | null>(null);
  const [createForm] = Form.useForm();
  const [editForm] = Form.useForm();
  const [resetForm] = Form.useForm();
  const client = useQueryClient();
  const list = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => adminFetch<User[]>("/admin/users"),
  });
  const refresh = () => client.invalidateQueries({ queryKey: ["admin-users"] });
  const create = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      adminFetch("/admin/users", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      message.success("账号已创建，请将临时密码私下交给本人");
      setCreateOpen(false);
      createForm.resetFields();
      refresh();
    },
    onError: (error) => message.error(error.message),
  });
  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      adminFetch(`/admin/users/${id}`, { method: "PUT", body: JSON.stringify(body) }),
    onSuccess: () => {
      message.success("账号已更新");
      setEditing(null);
      editForm.resetFields();
      refresh();
    },
    onError: (error) => message.error(error.message),
  });
  const resetPassword = useMutation({
    mutationFn: ({ id, temporaryPassword }: { id: string; temporaryPassword: string }) =>
      adminFetch(`/admin/users/${id}/reset-password`, {
        method: "POST",
        body: JSON.stringify({ temporaryPassword }),
      }),
    onSuccess: () => {
      message.success("临时密码已设置，请私下交给本人");
      setResetting(null);
      resetForm.resetFields();
      refresh();
    },
    onError: (error) => message.error(error.message),
  });
  const revoke = useMutation({
    mutationFn: (id: string) =>
      adminFetch(`/admin/users/${id}/sessions`, { method: "DELETE" }),
    onSuccess: () => {
      message.success("该成员的全部登录会话已撤销");
      refresh();
    },
    onError: (error) => message.error(error.message),
  });

  return (
    <div>
      <div className="admin-page-head">
        <div>
          <p>账号管理</p>
          <h1>账号与权限</h1>
          <span>只有最高管理员可以创建账号、修改登录邮箱、重置临时密码和停用成员。</span>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>
          创建账号
        </Button>
      </div>
      <Alert
        className="admin-alert"
        type="info"
        showIcon
        title="首次登录和密码重置后必须先改密"
        description="成员使用邮箱和临时密码登录，改密前只能访问“账号与安全”页面。登录状态固定为十五天，不会自动续期。"
      />
      <Card>
        <div className="admin-page-table">
          <Table<User>
            rowKey="id"
            loading={list.isLoading}
            dataSource={list.data || []}
            pagination={false}
            scroll={{ x: 1000 }}
            columns={[
              {
                title: "成员",
                render: (_, row) => (
                  <div className="approval-person">
                    <strong>{row.name}</strong>
                    <span>{row.email || "尚未设置登录邮箱"}</span>
                  </div>
                ),
              },
              {
                title: "角色",
                dataIndex: "role",
                render: (role: Role, row) =>
                  role === "OWNER" ? (
                    <Tag color="volcano">{roleLabels[role]}</Tag>
                  ) : (
                    <Select
                      value={role}
                      options={assignableRoles}
                      onChange={(value) => update.mutate({ id: row.id, body: { role: value } })}
                    />
                  ),
              },
              {
                title: "状态",
                render: (_, row) =>
                  row.role === "OWNER" ? (
                    <Tag color="success">启用</Tag>
                  ) : (
                    <Switch
                      checked={row.active}
                      checkedChildren="启用"
                      unCheckedChildren="停用"
                      onChange={(value) => update.mutate({ id: row.id, body: { active: value } })}
                    />
                  ),
              },
              {
                title: "密码",
                render: (_, row) => row.mustChangePassword ? <Tag color="gold">需修改临时密码</Tag> : <Tag>正常</Tag>,
              },
              { title: "会话", dataIndex: "_count", render: (value: User["_count"]) => value.sessions },
              {
                title: "操作",
                render: (_, row) =>
                  row.role === "OWNER" ? (
                    <span className="admin-muted">请到“账号与安全”修改</span>
                  ) : (
                    <div className="approval-actions">
                      <Button size="small" icon={<EditOutlined />} onClick={() => setEditing(row)}>编辑</Button>
                      <Button size="small" icon={<KeyOutlined />} onClick={() => setResetting(row)}>重置密码</Button>
                      <Popconfirm
                        title="撤销该成员的全部登录会话？"
                        onConfirm={() => revoke.mutate(row.id)}
                      >
                        <Button size="small" danger>撤销会话</Button>
                      </Popconfirm>
                    </div>
                  ),
              },
            ]}
          />
        </div>
      </Card>

      <Modal
        open={createOpen}
        title="创建后台账号"
        okText="创建账号"
        onCancel={() => {
          setCreateOpen(false);
          createForm.resetFields();
        }}
        onOk={() => createForm.submit()}
        confirmLoading={create.isPending}
        destroyOnHidden
      >
        <Form
          form={createForm}
          layout="vertical"
          initialValues={{ role: "EDITOR" }}
          onFinish={(values) => create.mutate(values)}
        >
          <Form.Item name="email" label="登录邮箱" rules={[{ required: true, type: "email" }]}>
            <Input autoComplete="off" />
          </Form.Item>
          <Form.Item name="name" label="显示姓名" rules={[{ required: true, whitespace: true }, { max: 80 }]}>
            <Input maxLength={80} />
          </Form.Item>
          <Form.Item name="role" label="角色">
            <Select options={assignableRoles} />
          </Form.Item>
          <Form.Item
            name="temporaryPassword"
            label="临时密码"
            extra="至少 12 位，成员首次登录后必须先修改。"
            rules={[{ required: true }, { min: 12 }]}
          >
            <Input.Password autoComplete="new-password" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={Boolean(editing)}
        title={`编辑 ${editing?.name || ""}`}
        okText="保存更改"
        onCancel={() => {
          setEditing(null);
          editForm.resetFields();
        }}
        onOk={() => editForm.submit()}
        confirmLoading={update.isPending}
        destroyOnHidden
      >
        {editing && (
          <Form
            form={editForm}
            layout="vertical"
            initialValues={{
              email: editing.email || "",
              name: editing.name,
              role: editing.role === "OWNER" ? undefined : editing.role,
            }}
            onFinish={(values) => {
              const body: Record<string, unknown> = {
                name: values.name,
                role: values.role,
              };
              if (values.email && values.email !== editing.email) {
                body.email = values.email;
                body.currentPassword = values.currentPassword;
              }
              update.mutate({ id: editing.id, body });
            }}
          >
            <Form.Item name="email" label="登录邮箱" rules={[{ required: true, type: "email" }]}>
              <Input autoComplete="off" />
            </Form.Item>
            <Form.Item
              noStyle
              shouldUpdate={(previous, current) => previous.email !== current.email}
            >
              {({ getFieldValue }) =>
                getFieldValue("email") !== editing.email ? (
                  <Form.Item
                    name="currentPassword"
                    label="你的当前密码"
                    extra="修改登录邮箱需要再次验证最高管理员密码，修改后该成员需要重新登录。"
                    rules={[{ required: true, message: "请输入当前密码" }]}
                  >
                    <Input.Password autoComplete="current-password" />
                  </Form.Item>
                ) : null
              }
            </Form.Item>
            <Form.Item name="name" label="显示姓名" rules={[{ required: true, whitespace: true }, { max: 80 }]}>
              <Input maxLength={80} />
            </Form.Item>
            <Form.Item name="role" label="角色">
              <Select options={assignableRoles} />
            </Form.Item>
          </Form>
        )}
      </Modal>

      <Modal
        open={Boolean(resetting)}
        title={`重置 ${resetting?.name || ""} 的密码`}
        okText="设置临时密码"
        onCancel={() => {
          setResetting(null);
          resetForm.resetFields();
        }}
        onOk={() => resetForm.submit()}
        confirmLoading={resetPassword.isPending}
        destroyOnHidden
      >
        <Alert
          type="warning"
          showIcon
          title="旧密码和全部登录会话会立即失效"
          description="成员下次登录必须先用临时密码改密。"
        />
        <Form
          form={resetForm}
          layout="vertical"
          onFinish={(values) =>
            resetting &&
            resetPassword.mutate({ id: resetting.id, temporaryPassword: values.temporaryPassword })
          }
        >
          <Form.Item
            name="temporaryPassword"
            label="新的临时密码"
            rules={[{ required: true }, { min: 12 }]}
          >
            <Input.Password autoComplete="new-password" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
