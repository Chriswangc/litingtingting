"use client";

import { PlusOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Form, Input, Modal, Select, Space, Table, Tag, message } from "antd";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { contentLabels, contentTypes, type ContentType } from "@liting/contracts";
import { adminFetch } from "@/lib/admin";

type Entry = {
  id: string;
  title: string;
  slug: string;
  type: ContentType;
  publishedRevisionId: string | null;
  updatedAt: string;
  revisions: Array<{ id: string; version: number; submittedAt: string | null }>;
};

const templates: Record<ContentType, Record<string, unknown>> = {
  PROFILE: { nameZh: "李婷", nameEn: "LI TING", nickname: "听听", birthDate: "2004-02-08", birthplace: "江西上饶", zodiac: "水瓶座", heightCm: 161, specialties: ["跳舞"], interests: ["跳舞", "看动漫", "玩小游戏"], debutDate: "2025-09-23", promotedDate: "2026-02-08", intro: "这里填写不少于二十字的人物介绍。", tags: [], sourceUrl: "https://www.snh48.com/", sourceCheckedAt: "2026-12-16", sourceNote: "官方来源说明" },
  TIMELINE: { date: "2026-01-01", year: 2026, category: "舞台", title: "节点标题", summary: "这里填写不少于十个字的节点说明。", tags: [], sourceUrl: "https://www.snh48.com/", sourceCheckedAt: "2026-12-16" },
  STAGE: { date: "2026-01-01", year: 2026, production: "公演名称", title: "舞台标题", songs: [], unit: "", summary: "这里填写不少于十个字的舞台说明。", appearance: "出演", mediaIds: [], videoIds: [], clips: [], tags: [], sourceUrl: "https://www.snh48.com/", sourceCheckedAt: "2026-12-16" },
  GALLERY: { date: "2026-01-01", year: 2026, event: "活动名", category: "公演返图", summary: "这里填写不少于十个字的图集说明。", items: [], tags: [], sourceUrl: "https://www.snh48.com/", sourceCheckedAt: "2026-12-16" },
  VIDEO: { date: "2026-01-01", year: 2026, title: "视频标题", kind: "官方直拍", platform: "bilibili", bvid: "BV1p5sm6vEJR", sourceUrl: "https://www.bilibili.com/video/BV1p5sm6vEJR", song: "", tags: [], sourceCheckedAt: "2026-12-16" },
  QUOTE: { date: "2026-01-01", year: 2026, text: "填写至少四个字的原话或明确标记的摘要", context: "出处场景", tags: [], sourceUrl: "https://www.snh48.com/", sourceCheckedAt: "2026-12-16" },
  GUIDE: { order: 10, eyebrow: "入坑指南", title: "指南标题", summary: "这里填写不少于十个字的指南说明。", steps: [{ title: "第一步", body: "填写至少五个字的步骤说明。" }], links: [], tags: [], sourceUrl: "https://www.snh48.com/", sourceCheckedAt: "2026-12-16" },
  SUPPORT: { date: "2026-01-01", year: 2026, kind: "应援公告", state: "进行中", title: "公告标题", summary: "这里填写不少于十个字的公开说明。", guide: "只填写公开安全指引，不填写付款或报名信息。", tags: [], sourceUrl: "https://www.snh48.com/", sourceCheckedAt: "2026-12-16" },
  TOPIC: { kind: "生日", date: "2026-02-08", year: 2026, headline: "专题标题", intro: "这里填写不少于二十字的专题介绍。", milestone: [{ date: "2026-02-08", title: "节点标题", text: "节点说明" }], mediaIds: [], tags: [], sourceUrl: "https://www.snh48.com/", sourceCheckedAt: "2026-12-16" },
};

export default function AdminContentPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm();
  const watchedType = Form.useWatch("type", form) as ContentType | undefined;
  const list = useQuery({ queryKey: ["admin-content"], queryFn: () => adminFetch<Entry[]>("/admin/content") });
  const create = useMutation({
    mutationFn: async (values: { type: ContentType; title: string; slug: string; data: string; note?: string }) => {
      let data: unknown;
      try { data = JSON.parse(values.data); } catch { throw new Error("结构化字段不是有效的 JSON"); }
      return adminFetch<Entry>(`/admin/content/${values.type.toLowerCase()}`, { method: "POST", body: JSON.stringify({ title: values.title, slug: values.slug, data, note: values.note }) });
    },
    onSuccess: (entry) => {
      message.success("草稿已创建");
      queryClient.invalidateQueries({ queryKey: ["admin-content"] });
      setOpen(false);
      router.push(`/admin/content/${entry.id}`);
    },
    onError: (error) => message.error(error.message),
  });
  return (
    <div>
      <div className="admin-page-head">
        <div><p>内容管理</p><h1>内容与发布</h1><span>所有修改先生成新的不可变修订版；公开页面只读取管理员发布的版本。</span></div>
        <Space wrap>
          <Button icon={<PlusOutlined />} href="/admin/content/stage">新建舞台直拍</Button>
          <Button icon={<PlusOutlined />} href="/admin/content/video">新建切片瞬间</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => { form.setFieldsValue({ type: "TIMELINE", data: JSON.stringify(templates.TIMELINE, null, 2) }); setOpen(true); }}>新建草稿</Button>
        </Space>
      </div>
      <div className="admin-card">
        <div className="admin-page-table">
          <Table<Entry>
            rowKey="id"
            loading={list.isLoading}
            dataSource={list.data || []}
            pagination={{ pageSize: 12 }}
            scroll={{ x: 760 }}
            columns={[
              { title: "标题", dataIndex: "title", render: (value, row) => <a className="admin-title-link" href={`/admin/content/${row.id}`}>{value}</a> },
              { title: "栏目", dataIndex: "type", render: (value: ContentType) => <Tag>{contentLabels[value]}</Tag> },
              { title: "最新修订", render: (_, row) => `v${row.revisions[0]?.version || 0}` },
              { title: "状态", render: (_, row) => row.publishedRevisionId ? <Tag color="success">已发布</Tag> : row.revisions[0]?.submittedAt ? <Tag color="processing">待管理员发布</Tag> : <Tag>草稿</Tag> },
              { title: "操作", render: (_, row) => <a href={`/admin/content/${row.id}`}>编辑与版本 →</a> },
            ]}
          />
        </div>
        <div className="admin-recent-list admin-page-list">
          {list.isLoading && <div className="admin-empty">正在读取内容记录…</div>}
          {(list.data || []).map((row) => (
            <a className="admin-recent-item" href={`/admin/content/${row.id}`} key={row.id}>
              <div><strong>{row.title}</strong><span>{contentLabels[row.type]} · v{row.revisions[0]?.version || 0}</span></div>
              {row.publishedRevisionId ? <Tag color="success">已发布</Tag> : row.revisions[0]?.submittedAt ? <Tag color="processing">待发布</Tag> : <Tag>草稿</Tag>}
            </a>
          ))}
        </div>
      </div>
      <Modal open={open} title="新建内容草稿" onCancel={() => setOpen(false)} onOk={() => form.submit()} okText="创建草稿" width={760} confirmLoading={create.isPending} destroyOnHidden>
        <Alert type="info" showIcon title="先保存草稿，再进入版本页提交与发布。编辑不能直接发布。" className="admin-alert" />
        <Form
          form={form}
          layout="vertical"
          onFinish={(values) => create.mutate(values)}
          onValuesChange={(changed) => { if (changed.type && !form.getFieldValue("data")) form.setFieldValue("data", JSON.stringify(templates[changed.type as ContentType], null, 2)); }}
        >
          <Form.Item name="type" label="内容栏目" rules={[{ required: true }]}><Select options={contentTypes.map((type) => ({ label: contentLabels[type], value: type }))} onChange={(type) => form.setFieldValue("data", JSON.stringify(templates[type as ContentType], null, 2))} /></Form.Item>
          <div className="admin-form-row"><Form.Item name="title" label="标题" rules={[{ required: true }]}><Input /></Form.Item><Form.Item name="slug" label="链接别名" rules={[{ required: true, pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/, message: "使用小写字母、数字和连字符" }]}><Input placeholder="example-story" /></Form.Item></div>
          <Form.Item name="data" label={`${watchedType ? contentLabels[watchedType] : "内容"} · 结构化字段`} rules={[{ required: true }]} extra="字段由共享契约校验；应援公告的 kind 可填「应援公告」「活动公告」「教程指引」或「公开成果」，并会拒绝金额、收款和个人名单字段。"><Input.TextArea rows={14} className="json-editor" /></Form.Item>
          <Form.Item name="note" label="修订说明"><Input placeholder="首次整理 / 补充来源 / 更新日期" /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
