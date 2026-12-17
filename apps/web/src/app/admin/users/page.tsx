"use client";

import { EditOutlined, QqOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Card, Form, Input, Modal, Select, Switch, Table, Tag, message } from "antd";
import { useState } from "react";
import { QqAuthDialog } from "@/components/QqAuthDialog";
import { adminFetch } from "@/lib/admin";

type Role = "SUPER_ADMIN" | "ADMIN" | "EDITOR";
type User = {
  id: string;
  name: string;
  email: string | null;
  role: Role;
  active: boolean;
  pocket48Id: string | null;
  qqIdentity: { id: string } | null;
  createdAt: string;
};

const roles: { label: string; value: Role }[] = [
  { label: "超级管理员", value: "SUPER_ADMIN" },
  { label: "管理员", value: "ADMIN" },
  { label: "编辑", value: "EDITOR" },
];
const roleLabels = Object.fromEntries(roles.map((role) => [role.value, role.label])) as Record<Role, string>;

export default function AdminUsersPage() {
  const [editing, setEditing] = useState<User | null>(null);
  const [profileForm] = Form.useForm<{ name: string; pocket48Id: string }>();
  const client = useQueryClient();
  const list = useQuery({ queryKey: ["admin-users"], queryFn: () => adminFetch<User[]>("/admin/users") });
  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      adminFetch(`/admin/users/${id}`, { method: "PUT", body: JSON.stringify(body) }),
    onSuccess: () => {
      message.success("账号权限已更新");
      client.invalidateQueries({ queryKey: ["admin-users"] });
      client.invalidateQueries({ queryKey: ["admin-me"] });
    },
    onError: (error) => message.error(error.message),
  });
  const updateProfile = useMutation({
    mutationFn: ({ id, body }: { id: string; body: { name: string; pocket48Id: string } }) =>
      adminFetch(`/admin/users/${id}`, { method: "PUT", body: JSON.stringify(body) }),
    onSuccess: () => {
      message.success("审批资料已更新");
      setEditing(null);
      client.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (error) => message.error(error.message),
  });

  return (
    <div>
      <div className="admin-page-head">
        <div>
          <p>账号管理</p>
          <h1>账号与权限</h1>
          <span>普通账号只能通过 QQ 申请并由超级管理员批准。这里不再创建密码账号。</span>
        </div>
        <QqAuthDialog startPath="/auth/qq/bind/start" label="给我的超管账号绑定 QQ" type="default" />
      </div>
      <Alert
        className="admin-alert"
        type="warning"
        showIcon
        title="密码只属于超级管理员"
        description="超级管理员可以审批人员、修改角色和使用密码登录。普通管理员与编辑只能使用已批准的 QQ，停用账号会立即阻止后续后台请求。系统不会停用、降级最后一个启用的超级管理员。"
      />
      <Card>
        <div className="admin-page-table">
          <Table<User>
            rowKey="id"
            loading={list.isLoading}
            dataSource={list.data || []}
            pagination={false}
            scroll={{ x: 820 }}
            columns={[
              {
                title: "成员",
                render: (_, row) => (
                  <div className="approval-person">
                    <strong>{row.name}</strong>
                    <span>{row.pocket48Id ? `口袋 48 ID：${row.pocket48Id}` : row.email || "无外部资料"}</span>
                  </div>
                ),
              },
              {
                title: "QQ",
                render: (_, row) =>
                  row.qqIdentity ? <Tag color="blue"><QqOutlined /> 已绑定</Tag> : <Tag>未绑定</Tag>,
              },
              {
                title: "角色",
                dataIndex: "role",
                render: (role, row) => (
                  <Select
                    value={role}
                    options={roles}
                    loading={update.isPending}
                    onChange={(value) => update.mutate({ id: row.id, body: { role: value } })}
                  />
                ),
              },
              {
                title: "状态",
                dataIndex: "active",
                render: (active, row) => (
                  <Switch
                    checked={active}
                    checkedChildren="启用"
                    unCheckedChildren="停用"
                    loading={update.isPending}
                    onChange={(value) => update.mutate({ id: row.id, body: { active: value } })}
                  />
                ),
              },
              { title: "创建时间", dataIndex: "createdAt", render: (value) => new Date(value).toLocaleDateString("zh-CN") },
              {
                title: "资料",
                render: (_, row) => (
                  <Button
                    size="small"
                    icon={<EditOutlined />}
                    onClick={() => {
                      setEditing(row);
                    }}
                  >
                    编辑
                  </Button>
                ),
              },
            ]}
          />
        </div>
        <div className="admin-mobile-list">
          {(list.data || []).map((user) => (
            <article className="admin-mobile-card" key={user.id}>
              <div className="admin-mobile-card-head">
                <div>
                  <strong>{user.name}</strong>
                  <span>{user.pocket48Id || user.email || "无外部资料"}</span>
                </div>
                <Tag color={user.role === "SUPER_ADMIN" ? "volcano" : "blue"}>{roleLabels[user.role]}</Tag>
              </div>
              <div className="admin-mobile-card-actions">
                <label>
                  <span>角色</span>
                  <Select
                    value={user.role}
                    options={roles}
                    onChange={(value) => update.mutate({ id: user.id, body: { role: value } })}
                  />
                </label>
                <label>
                  <span>账号状态</span>
                  <Switch
                    checked={user.active}
                    checkedChildren="启用"
                    unCheckedChildren="停用"
                    onChange={(value) => update.mutate({ id: user.id, body: { active: value } })}
                  />
                </label>
              </div>
              <small>
                {user.qqIdentity ? "QQ 已绑定" : "未绑定 QQ"} · 创建于 {new Date(user.createdAt).toLocaleDateString("zh-CN")}
              </small>
              <Button
                className="admin-mobile-card-edit"
                size="small"
                icon={<EditOutlined />}
                onClick={() => {
                  setEditing(user);
                }}
              >
                编辑审批资料
              </Button>
            </article>
          ))}
        </div>
      </Card>
      <Modal
        open={Boolean(editing)}
        title={`编辑 ${editing?.name || ""} 的审批资料`}
        okText="保存资料"
        onCancel={() => setEditing(null)}
        onOk={() => profileForm.submit()}
        confirmLoading={updateProfile.isPending}
        destroyOnHidden
      >
        <Alert
          type="info"
          showIcon
          title="这里修改的是已批准账号的当前资料"
          description="历史申请记录不会改变。口袋 48 ID 仍不会被用来自动合并账号；如果与其他账号重复，服务器会拒绝保存。"
        />
        <Form
          form={profileForm}
          layout="vertical"
          initialValues={{ name: editing?.name || "", pocket48Id: editing?.pocket48Id || "" }}
          onFinish={(values) => editing && updateProfile.mutate({ id: editing.id, body: values })}
        >
          <Form.Item
            name="name"
            label="姓名"
            rules={[{ required: true, whitespace: true, message: "请填写姓名" }, { max: 80 }]}
          >
            <Input maxLength={80} />
          </Form.Item>
          <Form.Item
            name="pocket48Id"
            label="口袋 48 ID"
            rules={[{ required: true, whitespace: true, message: "请填写口袋 48 ID" }, { max: 80 }]}
          >
            <Input maxLength={80} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
