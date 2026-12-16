"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Card, Form, Input, message } from "antd";
import { memorialTitle } from "@/lib/memorial";
import { adminFetch } from "@/lib/admin";

export default function AdminSettingsPage() {
  const client = useQueryClient();
  const settings = useQuery({ queryKey: ["admin-settings"], queryFn: () => adminFetch<Record<string, { value: { activeTopic?: string }; isPublic: boolean }>>("/admin/settings") });
  const current = settings.data?.activeTopic?.value?.activeTopic || "team-sii-promotion";
  const save = useMutation({
    mutationFn: (slug: string) => adminFetch("/admin/settings/activeTopic", { method: "PUT", body: JSON.stringify({ value: { activeTopic: slug }, isPublic: true }) }),
    onSuccess: () => { message.success("常规专题设置已更新"); client.invalidateQueries({ queryKey: ["admin-settings"] }); },
    onError: (error) => message.error(error.message),
  });
  return (
    <div>
      <div className="admin-page-head"><div><p>站点设置</p><h1>站点配置</h1><span>站点名称、导航和专题入口。只有管理员能修改此处。</span></div></div>
      <Alert type="info" showIcon title="纪念专题入口" description={`首页、唱片菜单和页尾固定展示「${memorialTitle}」。此设置仅用于常规专题数据，不会改变这些入口。已发布专题仍可通过原链接访问。`} className="admin-alert" />
      <Card title="常规专题设置" className="admin-settings-card">
        <Form layout="vertical" initialValues={{ activeTopic: current }} key={current} onFinish={(values) => save.mutate(values.activeTopic)}>
          <Form.Item name="activeTopic" label="已发布专题的 slug" rules={[{ required: true, pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ }]}><Input placeholder="team-sii-promotion" /></Form.Item>
          <Button type="primary" htmlType="submit" loading={save.isPending}>保存设置</Button>
        </Form>
      </Card>
    </div>
  );
}
