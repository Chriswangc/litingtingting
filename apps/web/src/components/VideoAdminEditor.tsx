"use client";

import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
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
  Popconfirm,
  Select,
  Space,
  message,
} from "antd";
import {
  normalizeBilibiliPlayerUrl,
  parseContentData,
  type ContentDataMap,
} from "@liting/contracts";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { adminFetch, type AdminUser } from "@/lib/admin";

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
  title: string;
  publishedRevisionId: string | null;
  revisions: Revision[];
};

type FormValues = {
  slug?: string;
  title: string;
  date: string;
  kind: ContentDataMap["VIDEO"]["kind"];
  bvid?: string;
  playerCode?: string;
  sourceUrl: string;
  song?: string;
  production?: string;
  creator?: string;
  summary?: string;
  tags?: string[];
  sourceCheckedAt: string;
  sourceNote?: string;
  changeNote?: string;
};

const videoKinds: FormValues["kind"][] = [
  "直播回放",
  "直播切片",
  "官方直拍",
  "官方切片",
  "粉丝二创",
];

function today() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10);
}

function toFormValues(data: unknown): FormValues {
  const value = (data || {}) as Partial<ContentDataMap["VIDEO"]>;
  return {
    title: value.title || "",
    date: value.date || today(),
    kind: value.kind || "官方切片",
    bvid: value.bvid || "",
    playerCode: value.playerUrl || "",
    sourceUrl: value.sourceUrl || "",
    song: value.song || "",
    production: value.production || "",
    creator: value.creator || "",
    summary: value.summary || "",
    tags: value.tags || [],
    sourceCheckedAt: value.sourceCheckedAt || today(),
    sourceNote: value.sourceNote || "",
    changeNote: "",
  };
}

function playerUrlFor(values: FormValues) {
  if (values.playerCode?.trim()) {
    const normalized = normalizeBilibiliPlayerUrl(values.playerCode);
    if (!normalized) {
      throw new Error("请粘贴 player.bilibili.com 的播放器 iframe 或地址");
    }
    return normalized;
  }
  const bvid = values.bvid?.trim() || "";
  if (!/^BV[1-9A-HJ-NP-Za-km-z]{10}$/.test(bvid)) {
    throw new Error("请填写有效 BV 号，或粘贴 B 站播放器 iframe");
  }
  const normalized = normalizeBilibiliPlayerUrl(
    `https://player.bilibili.com/player.html?bvid=${bvid}`,
  );
  if (!normalized) throw new Error("无法生成 B 站播放器地址");
  return normalized;
}

export function VideoAdminEditor({ id }: { id?: string }) {
  const router = useRouter();
  const client = useQueryClient();
  const [form] = Form.useForm<FormValues>();
  const defaults = useRef<FormValues>(toFormValues(undefined)).current;
  const baseData = useRef<Record<string, unknown>>({});
  const [dirty, setDirty] = useState(false);
  const [activeRevisionId, setActiveRevisionId] = useState<string | null>(null);
  const watched = Form.useWatch([], form) as FormValues | undefined;
  const detail = useQuery({
    queryKey: ["admin-video", id],
    queryFn: () => adminFetch<Detail>(`/admin/content/${id}`),
    enabled: Boolean(id),
  });
  const me = useQuery({
    queryKey: ["admin-me"],
    queryFn: () => adminFetch<{ user: AdminUser }>("/auth/me"),
  });
  const latest = detail.data?.revisions[0];

  useEffect(() => {
    if (!latest) return;
    baseData.current = (latest.data || {}) as Record<string, unknown>;
    form.setFieldsValue(toFormValues(latest.data));
    setActiveRevisionId(latest.id);
    setDirty(false);
  }, [form, latest?.id]);

  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ["admin-video", id] }),
      client.invalidateQueries({ queryKey: ["admin-content", id] }),
      client.invalidateQueries({ queryKey: ["admin-content"] }),
    ]);

  const buildData = (values: FormValues) => {
    const playerUrl = playerUrlFor(values);
    const player = new URL(playerUrl);
    const bvid = player.searchParams.get("bvid") || values.bvid?.trim() || "";
    return parseContentData("VIDEO", {
      ...baseData.current,
      date: values.date,
      year: Number.parseInt(values.date.slice(0, 4), 10),
      month: values.date.slice(0, 7),
      title: values.title.trim(),
      kind: values.kind,
      platform: "bilibili",
      bvid,
      playerUrl,
      sourceUrl: values.sourceUrl.trim(),
      song: values.song?.trim() || undefined,
      production: values.production?.trim() || undefined,
      creator: values.creator?.trim() || undefined,
      summary: values.summary?.trim() || undefined,
      tags: (values.tags || []).map((tag) => tag.trim()).filter(Boolean),
      sourceCheckedAt: values.sourceCheckedAt,
      sourceNote: values.sourceNote?.trim() || undefined,
    });
  };

  const save = useMutation({
    mutationFn: async (values: FormValues) => {
      const data = buildData(values);
      const note =
        values.changeNote?.trim() || (id ? "后台更新切片瞬间" : "新建切片瞬间");
      if (!id) {
        return adminFetch<Detail>("/admin/content/video", {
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
        message.success("切片瞬间草稿已创建");
        router.replace(`/admin/content/${created.id}`);
        return;
      }
      setActiveRevisionId((result as Revision).id);
      message.success("已保存为新的切片瞬间修订版");
      await refresh();
    },
    onError: (error) => message.error(error.message),
  });

  const action = useMutation({
    mutationFn: async (kind: "submit" | "publish" | "unpublish") => {
      if (!id || !activeRevisionId) throw new Error("请先保存草稿");
      if (kind === "submit") {
        return adminFetch(
          `/admin/content/${id}/revisions/${activeRevisionId}/submit`,
          { method: "POST" },
        );
      }
      if (kind === "publish") {
        return adminFetch(`/admin/content/${id}/publish`, {
          method: "POST",
          body: JSON.stringify({ revisionId: activeRevisionId }),
        });
      }
      return adminFetch(`/admin/content/${id}/unpublish`, { method: "POST" });
    },
    onSuccess: async (_, kind) => {
      message.success(
        kind === "publish"
          ? "切片瞬间已发布"
          : kind === "unpublish"
            ? "已从公开页面下线"
            : "修订版已提交",
      );
      await refresh();
    },
    onError: (error) => message.error(error.message),
  });

  if (id && (detail.isLoading || !detail.data)) {
    return <div className="admin-card">正在读取切片瞬间…</div>;
  }
  const initial = latest ? toFormValues(latest.data) : defaults;
  const values = { ...initial, ...watched };
  const admin = me.data?.user.role !== "EDITOR";

  return (
    <div>
      <Button
        className="admin-back-button"
        type="text"
        icon={<ArrowLeftOutlined />}
        onClick={() => router.push("/admin/content")}
      >
        返回内容与发布
      </Button>
      <div className="admin-page-head">
        <div>
          <p>切片瞬间</p>
          <h1>{values.title || "新建切片瞬间"}</h1>
          <span>{dirty ? "有尚未保存的修改" : "内容已保存"}</span>
        </div>
        <Space wrap>
          {id && (
            <Button
              icon={<SendOutlined />}
              disabled={dirty || !activeRevisionId}
              onClick={() => action.mutate("submit")}
            >
              提交此版本
            </Button>
          )}
          {id && admin && detail.data?.publishedRevisionId && (
            <Popconfirm
              title="确定从公开页面下线？"
              onConfirm={() => action.mutate("unpublish")}
            >
              <Button danger icon={<StopOutlined />} disabled={dirty}>
                下线公开版本
              </Button>
            </Popconfirm>
          )}
          {id &&
            admin &&
            activeRevisionId &&
            detail.data?.publishedRevisionId !== activeRevisionId && (
              <Button
                type="primary"
                icon={<CheckCircleOutlined />}
                disabled={dirty}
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
        />
      )}
      <Form
        form={form}
        layout="vertical"
        initialValues={initial}
        onValuesChange={() => setDirty(true)}
        onFinish={(formValues) => save.mutate(formValues)}
      >
        <Card title="视频信息" className="stage-admin-card">
          {!id && (
            <Form.Item
              name="slug"
              label="链接别名"
              rules={[
                { required: true },
                {
                  pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
                  message: "使用小写字母、数字和连字符",
                },
              ]}
            >
              <Input placeholder="clip-2026-12-15" />
            </Form.Item>
          )}
          <Form.Item
            name="title"
            label="标题"
            rules={[{ required: true }, { min: 2, max: 120 }]}
          >
            <Input showCount maxLength={120} />
          </Form.Item>
          <div className="admin-form-row">
            <Form.Item
              name="date"
              label="日期（自动归入对应月份）"
              rules={[{ required: true }]}
            >
              <Input type="date" />
            </Form.Item>
            <Form.Item name="kind" label="类型" rules={[{ required: true }]}>
              <Select
                options={videoKinds.map((value) => ({ label: value, value }))}
              />
            </Form.Item>
          </div>
          <div className="admin-form-row">
            <Form.Item name="bvid" label="BV 号">
              <Input placeholder="BV1..." />
            </Form.Item>
            <Form.Item
              name="sourceUrl"
              label="原视频地址"
              rules={[{ required: true }, { type: "url" }]}
            >
              <Input placeholder="https://www.bilibili.com/video/BV..." />
            </Form.Item>
          </div>
          <Form.Item
            name="playerCode"
            label="B 站 iframe 代码或播放器地址"
            extra="可从 B 站嵌入代码直接粘贴；保存时仅保留安全的 player.bilibili.com 播放参数。"
          >
            <Input.TextArea
              rows={5}
              className="stage-admin-code"
              placeholder={
                '<iframe src="//player.bilibili.com/player.html?bvid=BV..."></iframe>'
              }
            />
          </Form.Item>
        </Card>
        <Card title="旁注与归档" className="stage-admin-card">
          <div className="admin-form-row">
            <Form.Item name="production" label="公演 / 栏目">
              <Input maxLength={100} />
            </Form.Item>
            <Form.Item name="creator" label="UP 主 / 拍摄署名">
              <Input maxLength={100} />
            </Form.Item>
          </div>
          <Form.Item name="song" label="歌曲 / 主题">
            <Input maxLength={80} />
          </Form.Item>
          <Form.Item name="summary" label="旁注介绍">
            <Input.TextArea rows={4} maxLength={800} showCount />
          </Form.Item>
          <Form.Item name="tags" label="标签">
            <Select mode="tags" tokenSeparators={[",", "，"]} />
          </Form.Item>
          <div className="admin-form-row">
            <Form.Item
              name="sourceCheckedAt"
              label="核对日期"
              rules={[{ required: true }]}
            >
              <Input type="date" />
            </Form.Item>
            <Form.Item name="changeNote" label="修订说明">
              <Input maxLength={300} />
            </Form.Item>
          </div>
          <Form.Item name="sourceNote" label="来源备注">
            <Input.TextArea rows={2} maxLength={500} />
          </Form.Item>
          <div className="admin-editor-actions">
            <span>保存会生成新的不可变修订版。</span>
            <Button
              type="primary"
              htmlType="submit"
              icon={<SaveOutlined />}
              loading={save.isPending}
              disabled={!dirty && Boolean(id)}
            >
              {id ? "保存为新修订版" : "保存草稿"}
            </Button>
          </div>
        </Card>
      </Form>
    </div>
  );
}
