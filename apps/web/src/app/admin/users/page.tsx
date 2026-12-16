"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Card, Form, Input, Modal, Select, Switch, Table, Tag, message } from "antd";
import { useState } from "react";
import { adminFetch } from "@/lib/admin";

type User = { id: string; name: string; email: string; role: "ADMIN" | "EDITOR"; active: boolean; createdAt: string };

export default function AdminUsersPage() {
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm();
  const client = useQueryClient();
  const list = useQuery({ queryKey: ["admin-users"], queryFn: () => adminFetch<User[]>("/admin/users") });
  const create = useMutation({
    mutationFn: (values: Record<string, unknown>) => adminFetch("/admin/users", { method: "POST", body: JSON.stringify(values) }),
    onSuccess: () => { message.success("账号已创建"); setOpen(false); form.resetFields(); client.invalidateQueries({ queryKey: ["admin-users"] }); },
    onError: (error) => message.error(error.message),
  });
  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) => adminFetch(`/admin/users/${id}`, { method: "PUT", body: JSON.stringify(body) }),
    onSuccess: () => { message.success("权限已更新"); client.invalidateQueries({ queryKey: ["admin-users"] }); },
    onError: (error) => message.error(error.message),
  });
  return (
    <div>
      <div className="admin-page-head"><div><p>账号管理</p><h1>账号与权限</h1><span>不开放公开注册。管理员负责账号、角色与停用。</span></div><Button type="primary" onClick={() => setOpen(true)}>创建账号</Button></div>
      <Alert type="info" showIcon title="编辑不能发布" description="编辑可创建草稿、保存修订版、上传已登记授权的素材并提交；发布、下线、站点配置、素材归档和账号权限只属于管理员。" className="admin-alert" />
      <Card>
        <div className="admin-page-table">
          <Table<User>
            rowKey="id"
            loading={list.isLoading}
            dataSource={list.data || []}
            pagination={false}
            scroll={{ x: 720 }}
            columns={[
              { title: "姓名", dataIndex: "name" },
              { title: "邮箱", dataIndex: "email" },
              { title: "角色", dataIndex: "role", render: (role, row) => <Select value={role} options={[{ label: "管理员", value: "ADMIN" }, { label: "编辑", value: "EDITOR" }]} onChange={(value) => update.mutate({ id: row.id, body: { role: value } })} /> },
              { title: "状态", dataIndex: "active", render: (active, row) => <Switch checked={active} checkedChildren="启用" unCheckedChildren="停用" onChange={(value) => update.mutate({ id: row.id, body: { active: value } })} /> },
              { title: "创建时间", dataIndex: "createdAt", render: (value) => new Date(value).toLocaleDateString("zh-CN") },
            ]}
          />
        </div>
        <div className="admin-mobile-list">
          {(list.data || []).map((user) => (
            <article className="admin-mobile-card" key={user.id}>
              <div className="admin-mobile-card-head">
                <div><strong>{user.name}</strong><span>{user.email}</span></div>
                <Tag>{user.role === "ADMIN" ? "管理员" : "编辑"}</Tag>
              </div>
              <div className="admin-mobile-card-actions">
                <label><span>角色</span><Select value={user.role} options={[{ label: "管理员", value: "ADMIN" }, { label: "编辑", value: "EDITOR" }]} onChange={(value) => update.mutate({ id: user.id, body: { role: value } })} /></label>
                <label><span>账号状态</span><Switch checked={user.active} checkedChildren="启用" unCheckedChildren="停用" onChange={(value) => update.mutate({ id: user.id, body: { active: value } })} /></label>
              </div>
              <small>创建于 {new Date(user.createdAt).toLocaleDateString("zh-CN")}</small>
            </article>
          ))}
        </div>
      </Card>
      <Modal open={open} title="创建运营账号" onCancel={() => setOpen(false)} onOk={() => form.submit()} confirmLoading={create.isPending} destroyOnHidden>
        <Form form={form} layout="vertical" initialValues={{ role: "EDITOR" }} onFinish={(values) => create.mutate(values)}>
          <Form.Item name="name" label="姓名" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="email" label="登录邮箱" rules={[{ required: true, type: "email" }]}><Input /></Form.Item>
          <Form.Item name="role" label="角色"><Select options={[{ label: "编辑", value: "EDITOR" }, { label: "管理员", value: "ADMIN" }]} /></Form.Item>
          <Form.Item name="password" label="初始密码" rules={[{ required: true, min: 12 }]}><Input.Password /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
