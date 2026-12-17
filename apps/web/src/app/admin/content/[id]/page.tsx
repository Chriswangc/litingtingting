"use client";

import { ArrowLeftOutlined, CheckCircleOutlined, SendOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Card, Descriptions, Form, Input, Popconfirm, Space, Tag, message } from "antd";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { contentLabels } from "@liting/contracts";
import { adminFetch, type AdminUser } from "@/lib/admin";
import { StageAdminEditor } from "@/components/StageAdminEditor";
import { VideoAdminEditor } from "@/components/VideoAdminEditor";

type Detail = {
  id: string;
  type: keyof typeof contentLabels;
  slug: string;
  title: string;
  publishedRevisionId: string | null;
  revisions: Array<{ id: string; version: number; data: unknown; note: string | null; submittedAt: string | null; publishedAt: string | null; createdAt: string; createdBy: string }>;
};

export default function ContentEditorPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const client = useQueryClient();
  const [dataText, setDataText] = useState("");
  const detail = useQuery({ queryKey: ["admin-content", params.id], queryFn: () => adminFetch<Detail>(`/admin/content/${params.id}`) });
  const me = useQuery({ queryKey: ["admin-me"], queryFn: () => adminFetch<{ user: AdminUser }>("/auth/me") });
  const latest = detail.data?.revisions[0];
  useEffect(() => { if (latest) setDataText(JSON.stringify(latest.data, null, 2)); }, [latest?.id]);
  const refresh = () => { client.invalidateQueries({ queryKey: ["admin-content", params.id] }); client.invalidateQueries({ queryKey: ["admin-content"] }); };
  const save = useMutation({
    mutationFn: async () => {
      let data: unknown;
      try { data = JSON.parse(dataText); } catch { throw new Error("结构化字段不是有效的 JSON"); }
      return adminFetch(`/admin/content/${params.id}/revisions`, { method: "POST", body: JSON.stringify({ data, note: "后台编辑保存的新修订" }) });
    },
    onSuccess: () => { message.success("已保存为新修订版，公开内容未改变"); refresh(); },
    onError: (error) => message.error(error.message),
  });
  const action = useMutation({
    mutationFn: async (kind: "submit" | "publish" | "unpublish") => {
      if (!latest) throw new Error("没有修订版");
      if (kind === "submit") return adminFetch(`/admin/content/${params.id}/revisions/${latest.id}/submit`, { method: "POST" });
      if (kind === "publish") return adminFetch(`/admin/content/${params.id}/publish`, { method: "POST", body: JSON.stringify({ revisionId: latest.id }) });
      return adminFetch(`/admin/content/${params.id}/unpublish`, { method: "POST" });
    },
    onSuccess: (_, kind) => { message.success(kind === "publish" ? "已发布并请求刷新缓存" : kind === "unpublish" ? "已下线" : "已提交给管理员"); refresh(); },
    onError: (error) => message.error(error.message),
  });
  if (detail.isLoading || !detail.data) return <div className="admin-card">正在读取修订版…</div>;
  const item = detail.data;
  if (item.type === "STAGE") return <StageAdminEditor id={params.id} />;
  if (item.type === "VIDEO") return <VideoAdminEditor id={params.id} />;
  return (
    <div>
      <Button className="admin-back-button" type="text" icon={<ArrowLeftOutlined />} onClick={() => router.push("/admin/content")}>返回内容列表</Button>
      <div className="admin-page-head"><div><p>修订工作区</p><h1>{item.title}</h1><span>{contentLabels[item.type]} · /{item.slug}</span></div><Space wrap><Button icon={<SendOutlined />} loading={action.isPending} onClick={() => action.mutate("submit")}>提交此修订版</Button>{me.data?.user.role !== "EDITOR" && (item.publishedRevisionId ? <Popconfirm title="确定下线当前公开版本？" onConfirm={() => action.mutate("unpublish")}><Button danger>下线公开版本</Button></Popconfirm> : <Button type="primary" icon={<CheckCircleOutlined />} loading={action.isPending} onClick={() => action.mutate("publish")}>发布最新修订版</Button>)}</Space></div>
      {!item.publishedRevisionId && <Alert type="info" showIcon title="当前仍为草稿或已下线。只有管理员点击发布后，公开 API 才会返回该修订版。" className="admin-alert" />}
      <div className="admin-editor-grid">
        <Card title={`最新修订 v${latest?.version} · 结构化内容`} extra={<span className="admin-muted">{latest?.submittedAt ? "已提交" : "草稿"}</span>}>
          <Input.TextArea value={dataText} onChange={(event) => setDataText(event.target.value)} rows={28} className="json-editor" aria-label="结构化内容 JSON" />
          <div className="admin-editor-actions"><span>保存会生成新的不可变版本，不会覆盖历史。</span><Button type="primary" loading={save.isPending} onClick={() => save.mutate()}>保存为新修订版</Button></div>
        </Card>
        <div>
          <Card title="当前公开指针">
            <Descriptions column={1} size="small">
              <Descriptions.Item label="状态">{item.publishedRevisionId ? <Tag color="success">已发布</Tag> : <Tag>未发布</Tag>}</Descriptions.Item>
              <Descriptions.Item label="公开版本">{item.publishedRevisionId ? `v${item.revisions.find((r) => r.id === item.publishedRevisionId)?.version || "?"}` : "无"}</Descriptions.Item>
              <Descriptions.Item label="内容类型">{contentLabels[item.type]}</Descriptions.Item>
            </Descriptions>
          </Card>
          <Card title="修订历史" className="admin-history">
            {item.revisions.map((revision) => (
              <div className="revision-row" key={revision.id}>
                <b>v{revision.version}</b>
                <div><strong>{revision.note || "无说明"}</strong><small>{revision.createdBy} · {new Date(revision.createdAt).toLocaleString("zh-CN")}</small><span>{revision.publishedAt ? "公开过" : revision.submittedAt ? "已提交" : "草稿"}</span></div>
              </div>
            ))}
          </Card>
          <Alert type="warning" showIcon title="发布校验" description="引用媒体必须为 AUTHORIZED 且未归档；应援 schema 会拒绝任何金额、付款、报名或个人名单字段。" />
        </div>
      </div>
    </div>
  );
}
