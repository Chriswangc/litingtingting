"use client";

import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  EyeOutlined,
  SaveOutlined,
  SendOutlined,
  StopOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Tag,
  message,
} from "antd";
import { parseContentData, type ContentDataMap } from "@liting/contracts";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { adminFetch, type AdminUser } from "@/lib/admin";

type AdminMedia = {
  id: string;
  filename: string;
  width: number;
  height: number;
  rightsStatus: string;
  altText: string;
  derivatives: Array<{ format: string; width: number; url: string }>;
};

type Revision = {
  id: string;
  version: number;
  data: unknown;
  note: string | null;
  submittedAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  createdBy: string;
};

type Detail = {
  id: string;
  type: string;
  slug: string;
  title: string;
  publishedRevisionId: string | null;
  revisions: Revision[];
};

type FormValues = {
  slug?: string;
  date: string;
  dayOrder?: number;
  category: ContentDataMap["TIMELINE"]["category"];
  title: string;
  summary: string;
  mediaId?: string | null;
  tags?: string[];
  sourceUrl: string;
  sourceCheckedAt: string;
  sourceNote?: string;
  changeNote?: string;
};

const categories: Array<{ label: string; value: FormValues["category"] }> = [
  "出道",
  "舞台",
  "升格",
  "荣誉",
  "作品",
  "活动",
].map((value) => ({ label: value, value: value as FormValues["category"] }));

function toFormValues(data: unknown): FormValues {
  const value = (data || {}) as Partial<ContentDataMap["TIMELINE"]>;
  return {
    date: value.date || "",
    dayOrder: value.dayOrder ?? 0,
    category: value.category || "舞台",
    title: value.title || "",
    summary: value.summary || "",
    mediaId: value.mediaId || null,
    tags: value.tags || [],
    sourceUrl: value.sourceUrl || "https://www.snh48.com/",
    sourceCheckedAt: value.sourceCheckedAt || new Date().toISOString().slice(0, 10),
    sourceNote: value.sourceNote || "",
    changeNote: "",
  };
}

function imageUrl(media?: AdminMedia) {
  return media?.derivatives.find((variant) => variant.format === "webp")?.url || media?.derivatives[0]?.url;
}

function TimelinePreview({
  values,
  media,
  side,
}: {
  values: FormValues;
  media?: AdminMedia;
  side: "left" | "right";
}) {
  const src = imageUrl(media);
  const date = values.date ? values.date.replaceAll("-", ".") : "日期待填写";
  const milestone = values.category === "出道" || values.category === "升格";
  return (
    <div className="timeline-admin-preview">
      <span className="timeline-admin-preview__axis" aria-hidden="true" />
      <div className={`timeline-admin-preview__event timeline-admin-preview__event--${side}${milestone ? " is-milestone" : ""}`}>
        <span className="timeline-admin-preview__node" aria-hidden="true" />
        <span className="timeline-admin-preview__connector" aria-hidden="true" />
        <div className="timeline-admin-preview__article">
          <div className="timeline-admin-preview__meta"><span>{date}</span><b>{values.category || "类型"}</b></div>
          <strong>{values.title || "事件标题"}</strong>
          <p>{values.summary || "事件说明会显示在这里，编辑左侧内容即可即时预览。"}</p>
          {src && (
            <div className="timeline-admin-preview__image">
              <img src={src} alt={media?.altText || ""} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function TimelineAdminEditor({ id }: { id?: string }) {
  const router = useRouter();
  const client = useQueryClient();
  const [form] = Form.useForm<FormValues>();
  const newDefaults = useRef(toFormValues(undefined)).current;
  const [dirty, setDirty] = useState(false);
  const [activeRevisionId, setActiveRevisionId] = useState<string | null>(null);
  const [previewSide, setPreviewSide] = useState<"left" | "right">("left");
  const watched = Form.useWatch([], form) as FormValues | undefined;

  const detail = useQuery({
    queryKey: ["admin-timeline", id],
    queryFn: () => adminFetch<Detail>(`/admin/content/${id}`),
    enabled: Boolean(id),
  });
  const mediaList = useQuery({
    queryKey: ["admin-media"],
    queryFn: () => adminFetch<AdminMedia[]>("/admin/media"),
  });
  const me = useQuery({
    queryKey: ["admin-me"],
    queryFn: () => adminFetch<{ user: AdminUser }>("/auth/me"),
  });
  const latest = detail.data?.revisions[0];

  useEffect(() => {
    if (!latest) return;
    form.setFieldsValue(toFormValues(latest.data));
    setActiveRevisionId(latest.id);
    setDirty(false);
  }, [form, latest?.id]);

  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["admin-timeline", id] }),
      client.invalidateQueries({ queryKey: ["admin-content"] }),
      client.invalidateQueries({ queryKey: ["admin-timeline-list"] }),
    ]);
  };

  const parsedData = (values: FormValues): ContentDataMap["TIMELINE"] => {
    const year = Number.parseInt(values.date.slice(0, 4), 10);
    return parseContentData("TIMELINE", {
      date: values.date,
      year,
      dayOrder: values.dayOrder ?? 0,
      category: values.category,
      title: values.title,
      summary: values.summary,
      mediaId: values.mediaId || null,
      tags: values.tags || [],
      sourceUrl: values.sourceUrl,
      sourceCheckedAt: values.sourceCheckedAt,
      ...(values.sourceNote?.trim() ? { sourceNote: values.sourceNote.trim() } : {}),
    });
  };

  const save = useMutation({
    mutationFn: async (values: FormValues) => {
      const data = parsedData(values);
      const note = values.changeNote?.trim() || (id ? "后台编辑更新的事件内容" : "新建时间轴事件");
      if (!id) {
        return adminFetch<Detail>("/admin/content/timeline", {
          method: "POST",
          body: JSON.stringify({
            title: data.title,
            slug: values.slug,
            data,
            note,
          }),
        });
      }
      return adminFetch<Revision>(`/admin/content/${id}/revisions`, {
        method: "POST",
        body: JSON.stringify({ data, note }),
      });
    },
    onSuccess: async (result) => {
      setDirty(false);
      if (!id) {
        const created = result as Detail;
        message.success("草稿已保存，新的内容仍不会公开显示");
        router.replace(`/admin/timeline/${created.id}`);
        return;
      }
      setActiveRevisionId((result as Revision).id);
      message.success("已保存为新的修订版，公开内容暂未改变");
      await refresh();
    },
    onError: (error) => message.error(error.message),
  });

  const action = useMutation({
    mutationFn: async (kind: "submit" | "publish" | "unpublish") => {
      if (!id || !activeRevisionId) throw new Error("请先保存事件草稿");
      if (kind === "submit") {
        return adminFetch(`/admin/content/${id}/revisions/${activeRevisionId}/submit`, { method: "POST" });
      }
      if (kind === "publish") {
        return adminFetch(`/admin/content/${id}/publish`, {
          method: "POST",
          body: JSON.stringify({ revisionId: activeRevisionId, note: "后台发布时间轴修订" }),
        });
      }
      return adminFetch(`/admin/content/${id}/unpublish`, { method: "POST" });
    },
    onSuccess: async (_, kind) => {
      message.success(kind === "publish" ? "已发布并请求刷新公开页面" : kind === "unpublish" ? "已从公开时间轴下线" : "已提交给管理员审核");
      await refresh();
    },
    onError: (error) => message.error(error.message),
  });

  if (id && (detail.isLoading || !detail.data)) return <div className="admin-card">正在读取时间轴事件…</div>;

  const initialValues = latest ? toFormValues(latest.data) : newDefaults;
  const previewValues: FormValues = { ...initialValues, ...watched };
  const previewMedia = (mediaList.data || []).find((media) => media.id === previewValues.mediaId);
  const activeRevision = detail.data?.revisions.find((revision) => revision.id === activeRevisionId);
  const admin = me.data?.user.role !== "EDITOR";
  const mediaOptions = (mediaList.data || []).map((media) => ({
    value: media.id,
    label: `${media.filename} · ${media.rightsStatus === "AUTHORIZED" ? "已授权" : "不可公开"}`,
    disabled: media.rightsStatus !== "AUTHORIZED",
  }));

  return (
    <div>
      <Button className="admin-back-button" type="text" icon={<ArrowLeftOutlined />} onClick={() => router.push("/admin/timeline")}>
        返回成长时间轴
      </Button>
      <div className="admin-page-head">
        <div>
          <p>成长时间轴</p>
          <h1>{previewValues.title || "新建时间节点"}</h1>
          <span>
            {id ? `最新修订 v${latest?.version || 1}` : "新事件"} · {dirty ? "有尚未保存的修改" : "内容已保存"}
          </span>
        </div>
        <Space wrap>
          {id && (
            <Button
              icon={<SendOutlined />}
              disabled={dirty || !activeRevisionId}
              loading={action.isPending}
              onClick={() => action.mutate("submit")}
            >
              提交此版本
            </Button>
          )}
          {id && admin && detail.data?.publishedRevisionId && (
            <Popconfirm title="确定把这篇事件从公开时间轴下线？" onConfirm={() => action.mutate("unpublish")}>
              <Button danger icon={<StopOutlined />} disabled={dirty} loading={action.isPending}>下线公开版本</Button>
            </Popconfirm>
          )}
          {id && admin && activeRevisionId && detail.data?.publishedRevisionId !== activeRevisionId && (
            <Button
              type="primary"
              icon={<CheckCircleOutlined />}
              disabled={dirty || !activeRevisionId}
              loading={action.isPending}
              onClick={() => action.mutate("publish")}
            >
              发布此版本
            </Button>
          )}
        </Space>
      </div>
      {dirty && (
        <Alert
          className="admin-alert"
          type="info"
          showIcon
          title="先保存，再提交或发布"
          description="当前表单尚未形成修订版。保存不会改变公开页面；发布、下线或调整顺序后才会触发公开页面刷新。"
        />
      )}
      {id && !detail.data?.publishedRevisionId && !dirty && (
        <Alert
          className="admin-alert"
          type="warning"
          showIcon
          title="当前事件尚未公开"
          description={admin ? "检查预览和资料依据后，可以把当前修订版发布到时间轴。" : "修订版已可供管理员检查；发布需要管理员权限。"}
        />
      )}
      <div className="timeline-admin-workspace">
        <Form
          form={form}
          layout="vertical"
          initialValues={initialValues}
          onValuesChange={() => setDirty(true)}
          onFinish={(values) => save.mutate(values)}
        >
          <Card title="事件信息" className="timeline-admin-form-card">
            {!id && (
              <Form.Item
                name="slug"
                label="链接别名"
                rules={[
                  { required: true, message: "请填写链接别名" },
                  { pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/, message: "使用小写字母、数字和连字符" },
                ]}
              >
                <Input placeholder="例如 debut-on-stage" />
              </Form.Item>
            )}
            <div className="admin-form-row timeline-admin-form-row">
              <Form.Item name="date" label="事件日期" rules={[{ required: true, message: "请选择事件日期" }]}>
                <Input type="date" />
              </Form.Item>
              <Form.Item name="category" label="节点类型" rules={[{ required: true }]}>
                <Select options={categories} />
              </Form.Item>
              <Form.Item name="dayOrder" label="同日顺序" extra="数字越小越靠前">
                <InputNumber min={-999} max={999} precision={0} />
              </Form.Item>
            </div>
            <Form.Item
              name="title"
              label="事件标题"
              rules={[{ required: true, message: "请填写事件标题" }, { min: 2, max: 100 }]}
            >
              <Input showCount maxLength={100} />
            </Form.Item>
            <Form.Item
              name="summary"
              label="事件说明"
              rules={[{ required: true, message: "请填写事件说明" }, { min: 10, max: 800 }]}
            >
              <Input.TextArea rows={6} showCount maxLength={800} />
            </Form.Item>
            <Form.Item
              name="mediaId"
              label="事件图片"
              extra="可不配图。只能选用授权媒体库中已确认可公开的图片，替代文本沿用素材登记。"
              rules={[
                {
                  validator: async (_, value) => {
                    if (!value) return;
                    const media = (mediaList.data || []).find((item) => item.id === value);
                    if (!media || media.rightsStatus !== "AUTHORIZED") {
                      throw new Error("这张图片尚未确认可公开，请先到授权媒体库处理");
                    }
                  },
                },
              ]}
            >
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                options={mediaOptions}
                placeholder="不配图也可以完整呈现"
                notFoundContent="没有可用图片"
              />
            </Form.Item>
            <Form.Item name="tags" label="内部标签">
              <Select mode="tags" tokenSeparators={[",", "，"]} />
            </Form.Item>
          </Card>
          <Card title="资料依据" className="timeline-admin-form-card">
            <div className="admin-form-row">
              <Form.Item
                name="sourceUrl"
                label="公开资料地址"
                rules={[{ required: true }, { type: "url", message: "请填写完整的 http(s) 地址" }]}
              >
                <Input placeholder="https://www.snh48.com/" />
              </Form.Item>
              <Form.Item name="sourceCheckedAt" label="核对日期" rules={[{ required: true }]}>
                <Input type="date" />
              </Form.Item>
            </div>
            <Form.Item name="sourceNote" label="内部核对备注" extra="只供后台核对，不会出现在完整时间轴接口。">
              <Input.TextArea rows={2} maxLength={500} />
            </Form.Item>
            <Form.Item name="changeNote" label="本次修订说明" extra="保存后留在修订历史中。">
              <Input maxLength={300} placeholder="例如：补充升格当天的公开信息" />
            </Form.Item>
            <div className="admin-editor-actions">
              <span>保存会生成不可变版本；日期决定先后，同日顺序只在同一天内生效。</span>
              <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={save.isPending} disabled={!dirty && Boolean(id)}>
                {id ? "保存为新修订版" : "保存草稿"}
              </Button>
            </div>
          </Card>
        </Form>
        <aside className="timeline-admin-side">
          <Card
            title={<span><EyeOutlined /> 即时预览</span>}
            extra={
              <Segmented
                size="small"
                value={previewSide}
                onChange={(value) => setPreviewSide(value as "left" | "right")}
                options={[{ label: "左侧", value: "left" }, { label: "右侧", value: "right" }]}
              />
            }
          >
            <p className="timeline-admin-side__hint">位置预览不会保存；公开页面会按时间自动左右交替。</p>
            <TimelinePreview values={previewValues} media={previewMedia} side={previewSide} />
            {previewMedia && (
              <div className="timeline-admin-media">
                <Tag color={previewMedia.rightsStatus === "AUTHORIZED" ? "success" : "error"}>
                  {previewMedia.rightsStatus === "AUTHORIZED" ? "已授权" : "不可公开"}
                </Tag>
                <span>{previewMedia.altText}</span>
              </div>
            )}
          </Card>
          {id && (
            <Card title="公开版本与修订" className="admin-history">
              <div className="timeline-admin-status">
                <span>当前公开</span>
                <strong>
                  {detail.data?.publishedRevisionId
                    ? `v${detail.data.revisions.find((revision) => revision.id === detail.data?.publishedRevisionId)?.version || "?"}`
                    : "尚未发布"}
                </strong>
              </div>
              {detail.data?.revisions.map((revision) => (
                <div className="revision-row" key={revision.id}>
                  <b>v{revision.version}</b>
                  <div>
                    <strong>{revision.note || "无说明"}</strong>
                    <small>{revision.createdBy} · {new Date(revision.createdAt).toLocaleString("zh-CN")}</small>
                    <span>{revision.publishedAt ? "公开过" : revision.submittedAt ? "已提交" : "草稿"}</span>
                  </div>
                </div>
              ))}
              {activeRevision && activeRevision.id !== latest?.id && (
                <Alert type="info" title={`当前操作版本为 v${activeRevision.version}`} />
              )}
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
