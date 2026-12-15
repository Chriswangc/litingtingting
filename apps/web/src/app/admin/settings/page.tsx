"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Card, Form, Input, message } from "antd";
import { adminFetch } from "@/lib/admin";

export default function AdminSettingsPage() {
  const client = useQueryClient();
  const settings = useQuery({ queryKey: ["admin-settings"], queryFn: () => adminFetch<Record<string, { value: { activeTopic?: string }; isPublic: boolean }>>("/admin/settings") });
  const current = settings.data?.activeTopic?.value?.activeTopic || "team-sii-promotion";
  const save = useMutation({
    mutationFn: (slug: string) => adminFetch("/admin/settings/activeTopic", { method: "PUT", body: JSON.stringify({ value: { activeTopic: slug }, isPublic: true }) }),
    onSuccess: () => { message.success("当前纪念专题已更新"); client.invalidateQueries({ queryKey: ["admin-settings"] }); },
    onError: (error) => message.error(error.message),
  });
  return (
    <div>
      <div className="admin-page-head"><div><p>SITE SETTINGS</p><h1>站点配置</h1><span>站点名称、导航和专题入口。只有管理员能修改此处。</span></div></div>
      <Alert type="info" showIcon title="纪念专题入口" description="这里填写已经发布的专题 slug。发布缓存刷新后，首页会优先展示该专题；找不到时自动回退到“升格纪念”或最新专题。" className="admin-alert" />
      <Card title="当前启用的纪念专题" className="admin-settings-card">
        <Form layout="vertical" initialValues={{ activeTopic: current }} key={current} onFinish={(values) => save.mutate(values.activeTopic)}>
          <Form.Item name="activeTopic" label="已发布专题的 slug" rules={[{ required: true, pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ }]}><Input placeholder="team-sii-promotion" /></Form.Item>
          <Button type="primary" htmlType="submit" loading={save.isPending}>保存并更新首页</Button>
        </Form>
      </Card>
    </div>
  );
}
