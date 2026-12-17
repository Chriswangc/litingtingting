"use client";

import { CheckOutlined, CloseOutlined, WarningOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Card, Form, Input, Modal, Select, Table, Tag, Timeline, message } from "antd";
import { useState } from "react";
import { adminFetch } from "@/lib/admin";

type Application = {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  name: string;
  pocket48Id: string;
  revision: number;
  decisionReason: string | null;
  createdAt: string;
  reviewedAt: string | null;
  reviewedBy: { name: string } | null;
  possibleDuplicate: boolean;
  events: {
    id: string;
    type: "SUBMITTED" | "RESUBMITTED" | "APPROVED" | "REJECTED";
    name: string;
    pocket48Id: string;
    note: string | null;
    createdAt: string;
  }[];
};

const statusLabels = {
  PENDING: { label: "待审核", color: "gold" },
  APPROVED: { label: "已批准", color: "green" },
  REJECTED: { label: "已拒绝", color: "red" },
} as const;

const eventLabels = {
  SUBMITTED: "首次提交",
  RESUBMITTED: "修改后重新提交",
  APPROVED: "批准",
  REJECTED: "拒绝",
} as const;

export default function AccessApprovalsPage() {
  const [status, setStatus] = useState<"PENDING" | "APPROVED" | "REJECTED">("PENDING");
  const [approved, setApproved] = useState<Application | null>(null);
  const [rejected, setRejected] = useState<Application | null>(null);
  const [approveForm] = Form.useForm<{ role: "ADMIN" | "EDITOR" }>();
  const [rejectForm] = Form.useForm<{ reason: string }>();
  const client = useQueryClient();
  const list = useQuery({
    queryKey: ["access-applications", status],
    queryFn: () => adminFetch<Application[]>(`/admin/access-applications?status=${status}`),
  });
  const complete = () => {
    setApproved(null);
    setRejected(null);
    client.invalidateQueries({ queryKey: ["access-applications"] });
  };
  const approve = useMutation({
    mutationFn: ({ id, role }: { id: string; role: "ADMIN" | "EDITOR" }) =>
      adminFetch(`/admin/access-applications/${id}/approve`, {
        method: "POST",
        body: JSON.stringify({ role }),
      }),
    onSuccess: () => {
      message.success("申请已批准，对方需要重新使用 QQ 登录");
      approveForm.resetFields();
      complete();
    },
    onError: (error) => message.error(error.message),
  });
  const reject = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      adminFetch(`/admin/access-applications/${id}/reject`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      }),
    onSuccess: () => {
      message.success("申请已拒绝");
      rejectForm.resetFields();
      complete();
    },
    onError: (error) => message.error(error.message),
  });

  return (
    <div>
      <div className="admin-page-head">
        <div>
          <p>准入审核</p>
          <h1>QQ 访问申请</h1>
          <span>只有做过 QQ 验证的申请会出现在这里。姓名与口袋 48 ID 仅用于人工核对，不会自动合并账号。</span>
        </div>
        <Select
          value={status}
          onChange={setStatus}
          options={[
            { label: "待审核", value: "PENDING" },
            { label: "已批准", value: "APPROVED" },
            { label: "已拒绝", value: "REJECTED" },
          ]}
        />
      </div>
      <Alert
        className="admin-alert"
        type="info"
        showIcon
        title="批准不会改变对方当前页面"
        description="批准只建立账号和 QQ 关联。申请人必须重新完成 QQ 登录，才能得到最长 72 小时的正式后台会话。"
      />
      <Card>
        <div className="admin-page-table">
          <Table<Application>
            rowKey="id"
            loading={list.isLoading}
            dataSource={list.data || []}
            pagination={false}
            scroll={{ x: 980 }}
            expandable={{
              expandedRowRender: (row) => (
                <Timeline
                  items={row.events.map((event) => ({
                    children: (
                      <div>
                        <strong>{eventLabels[event.type]}</strong>
                        <span className="approval-event-meta">
                          · {new Date(event.createdAt).toLocaleString("zh-CN")}
                        </span>
                        <div>姓名：{event.name}；口袋 48 ID：{event.pocket48Id}</div>
                        {event.note && <div>{event.note}</div>}
                      </div>
                    ),
                  }))}
                />
              ),
            }}
            columns={[
              {
                title: "申请人",
                render: (_, row) => (
                  <div className="approval-person">
                    <strong>{row.name}</strong>
                    <span>口袋 48 ID：{row.pocket48Id}</span>
                    {row.possibleDuplicate && (
                      <Tag icon={<WarningOutlined />} color="orange">可能重复，请核对</Tag>
                    )}
                  </div>
                ),
              },
              { title: "提交版本", dataIndex: "revision", render: (value) => `第 ${value} 次` },
              { title: "提交时间", dataIndex: "createdAt", render: (value) => new Date(value).toLocaleString("zh-CN") },
              {
                title: "状态",
                dataIndex: "status",
                render: (value: Application["status"]) => (
                  <Tag color={statusLabels[value].color}>{statusLabels[value].label}</Tag>
                ),
              },
              {
                title: "结果",
                render: (_, row) =>
                  row.status === "PENDING" ? (
                    <div className="approval-actions">
                      <Button type="primary" icon={<CheckOutlined />} onClick={() => setApproved(row)}>批准</Button>
                      <Button danger icon={<CloseOutlined />} onClick={() => setRejected(row)}>拒绝</Button>
                    </div>
                  ) : (
                    <span className="admin-muted">
                      {row.reviewedBy?.name || "超级管理员"}
                      {row.decisionReason ? `：${row.decisionReason}` : ""}
                    </span>
                  ),
              },
            ]}
          />
        </div>
      </Card>
      <Modal
        open={Boolean(approved)}
        title={`批准 ${approved?.name || ""}`}
        okText="确认批准"
        onCancel={() => setApproved(null)}
        onOk={() => approveForm.submit()}
        confirmLoading={approve.isPending}
        destroyOnHidden
      >
        {approved?.possibleDuplicate && (
          <Alert
            type="warning"
            showIcon
            title="发现与现有成员相同或相似的资料"
            description="批准已关联账号的口袋 48 ID 会被服务端阻止。同名或正在审核的相似记录不会被自动合并，请先核对这些记录是否属于同一人。"
          />
        )}
        <Form
          form={approveForm}
          layout="vertical"
          initialValues={{ role: "EDITOR" }}
          onFinish={(values) => approved && approve.mutate({ id: approved.id, role: values.role })}
        >
          <Form.Item name="role" label="授予角色" rules={[{ required: true }]}>
            <Select
              options={[
                { value: "EDITOR", label: "编辑：创建、编辑与提交内容" },
                { value: "ADMIN", label: "管理员：可以发布与调整站点" },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>
      <Modal
        open={Boolean(rejected)}
        title={`拒绝 ${rejected?.name || ""}`}
        okText="确认拒绝"
        okButtonProps={{ danger: true }}
        onCancel={() => setRejected(null)}
        onOk={() => rejectForm.submit()}
        confirmLoading={reject.isPending}
        destroyOnHidden
      >
        <Form
          form={rejectForm}
          layout="vertical"
          onFinish={(values) => rejected && reject.mutate({ id: rejected.id, reason: values.reason })}
        >
          <Form.Item
            name="reason"
            label="拒绝原因"
            extra="申请人会看到这段文字，并可以修改后重新提交。"
            rules={[
              { required: true, whitespace: true, message: "请填写拒绝原因" },
              { min: 2, max: 500, message: "拒绝原因需为 2–500 个字符" },
            ]}
          >
            <Input.TextArea rows={4} maxLength={500} showCount />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
