"use client";

import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  EyeOutlined,
  PlusOutlined,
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
  Tag,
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
  type: string;
  slug: string;
  title: string;
  publishedRevisionId: string | null;
  revisions: Revision[];
};

type StageClipForm = {
  title?: string;
  code?: string;
  credit?: string;
  note?: string;
  sourceUrl?: string;
};

type FormValues = {
  slug?: string;
  date: string;
  production: string;
  title: string;
  venue?: string;
  songs?: string[];
  unit?: string;
  summary: string;
  appearance: ContentDataMap["STAGE"]["appearance"];
  clips?: StageClipForm[];
  tags?: string[];
  sourceUrl: string;
  sourceCheckedAt: string;
  sourceNote?: string;
  changeNote?: string;
};

function today() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10);
}

function toFormValues(data: unknown): FormValues {
  const value = (data || {}) as Partial<ContentDataMap["STAGE"]>;
  return {
    date: value.date || today(),
    production: value.production || "",
    title: value.title || "",
    venue: value.venue || "",
    songs: value.songs || [],
    unit: value.unit || "",
    summary: value.summary || "",
    appearance: value.appearance || "出演",
    clips: (value.clips || []).map((clip) => ({
      title: clip.title,
      code: clip.playerUrl,
      credit: clip.credit || "",
      note: clip.note || "",
      sourceUrl: clip.sourceUrl || "",
    })),
    tags: value.tags || [],
    sourceUrl: value.sourceUrl || "https://www.snh48.com/",
    sourceCheckedAt: value.sourceCheckedAt || today(),
    sourceNote: value.sourceNote || "",
    changeNote: "",
  };
}

function firstValidationMessage(error: unknown) {
  if (error && typeof error === "object" && "issues" in error) {
    const issues = (error as { issues?: Array<{ message?: string }> }).issues;
    if (issues?.[0]?.message) return issues[0].message;
  }
  return error instanceof Error ? error.message : "舞台内容校验失败";
}

function previewClips(clips: StageClipForm[] | undefined) {
  return (clips || []).flatMap((clip) => {
    const playerUrl = clip.code ? normalizeBilibiliPlayerUrl(clip.code) : null;
    return playerUrl
      ? [
          {
            url: playerUrl,
            title: clip.title?.trim() || "舞台直拍预览",
            credit: clip.credit?.trim() || "",
            note: clip.note?.trim() || "",
          },
        ]
      : [];
  });
}

export function StageAdminEditor({ id }: { id?: string }) {
  const router = useRouter();
  const client = useQueryClient();
  const [form] = Form.useForm<FormValues>();
  const newDefaults = useRef<FormValues>(toFormValues(undefined)).current;
  const baseData = useRef<Record<string, unknown>>({});
  const [dirty, setDirty] = useState(false);
  const [activeRevisionId, setActiveRevisionId] = useState<string | null>(null);
  const watched = Form.useWatch([], form) as FormValues | undefined;

  const detail = useQuery({
    queryKey: ["admin-stage", id],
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

  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["admin-stage", id] }),
      client.invalidateQueries({ queryKey: ["admin-content", id] }),
      client.invalidateQueries({ queryKey: ["admin-content"] }),
    ]);
  };

  const buildStageData = (values: FormValues): ContentDataMap["STAGE"] => {
    const clips = (values.clips || [])
      .filter((clip) =>
        Object.values(clip || {}).some((value) => String(value || "").trim()),
      )
      .map((clip, index) => {
        const code = clip.code?.trim() || "";
        if (!code) throw new Error(`第 ${index + 1} 段直拍缺少 B 站内嵌代码`);
        const playerUrl = normalizeBilibiliPlayerUrl(code);
        if (!playerUrl) {
          throw new Error(
            `第 ${index + 1} 段直拍不是有效的哔哩哔哩播放器 iframe 或地址`,
          );
        }
        const title = clip.title?.trim() || "";
        if (!title) throw new Error(`第 ${index + 1} 段直拍缺少标题`);
        return {
          title,
          playerUrl,
          ...(clip.credit?.trim() ? { credit: clip.credit.trim() } : {}),
          ...(clip.note?.trim() ? { note: clip.note.trim() } : {}),
          ...(clip.sourceUrl?.trim()
            ? { sourceUrl: clip.sourceUrl.trim() }
            : {}),
        };
      });

    try {
      return parseContentData("STAGE", {
        ...baseData.current,
        date: values.date,
        year: Number.parseInt(values.date.slice(0, 4), 10),
        production: values.production.trim(),
        title: values.title.trim(),
        venue: values.venue?.trim() || undefined,
        songs: (values.songs || []).map((song) => song.trim()).filter(Boolean),
        unit: values.unit?.trim() || undefined,
        summary: values.summary.trim(),
        appearance: values.appearance,
        clips,
        tags: (values.tags || []).map((tag) => tag.trim()).filter(Boolean),
        sourceUrl: values.sourceUrl.trim(),
        sourceCheckedAt: values.sourceCheckedAt,
        sourceNote: values.sourceNote?.trim() || undefined,
      });
    } catch (error) {
      throw new Error(firstValidationMessage(error));
    }
  };

  const save = useMutation({
    mutationFn: async (values: FormValues) => {
      const data = buildStageData(values);
      const note =
        values.changeNote?.trim() ||
        (id ? "后台编辑更新的舞台信息" : "新建舞台记录");
      if (!id) {
        return adminFetch<Detail>("/admin/content/stage", {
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
        message.success("舞台草稿已创建，发布前不会出现在公开页面");
        router.replace(`/admin/content/${created.id}`);
        return;
      }
      setActiveRevisionId((result as Revision).id);
      message.success("已保存为新的舞台修订版，当前公开内容未改变");
      await refresh();
    },
    onError: (error) => message.error(error.message),
  });

  const action = useMutation({
    mutationFn: async (kind: "submit" | "publish" | "unpublish") => {
      if (!id || !activeRevisionId) throw new Error("请先保存舞台草稿");
      if (kind === "submit") {
        return adminFetch(
          `/admin/content/${id}/revisions/${activeRevisionId}/submit`,
          { method: "POST" },
        );
      }
      if (kind === "publish") {
        return adminFetch(`/admin/content/${id}/publish`, {
          method: "POST",
          body: JSON.stringify({
            revisionId: activeRevisionId,
            note: "后台发布舞台修订",
          }),
        });
      }
      return adminFetch(`/admin/content/${id}/unpublish`, { method: "POST" });
    },
    onSuccess: async (_, kind) => {
      message.success(
        kind === "publish"
          ? "舞台已发布并请求刷新公开页面"
          : kind === "unpublish"
            ? "舞台已从公开页面下线"
            : "舞台修订已提交给管理员",
      );
      await refresh();
    },
    onError: (error) => message.error(error.message),
  });

  if (id && (detail.isLoading || !detail.data))
    return <div className="admin-card">正在读取舞台记录…</div>;

  const initialValues = latest ? toFormValues(latest.data) : newDefaults;
  const values: FormValues = { ...initialValues, ...watched };
  const clips = previewClips(values.clips);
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
          <p>舞台直拍</p>
          <h1>{values.title || "新建舞台直拍"}</h1>
          <span>
            {id ? `最新修订 v${latest?.version || 1}` : "新舞台"} ·{" "}
            {dirty ? "有尚未保存的修改" : "内容已保存"}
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
            <Popconfirm
              title="确定把这页舞台从公开页面下线？"
              onConfirm={() => action.mutate("unpublish")}
            >
              <Button
                danger
                icon={<StopOutlined />}
                disabled={dirty}
                loading={action.isPending}
              >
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
          description="当前表单尚未形成修订版。保存不会改变公开页面；发布后才会更新舞台档案与内嵌播放器。"
        />
      )}
      <div className="admin-editor-grid stage-admin-workspace">
        <Form
          form={form}
          layout="vertical"
          initialValues={initialValues}
          onValuesChange={() => setDirty(true)}
          onFinish={(formValues) => save.mutate(formValues)}
        >
          <Card title="舞台信息" className="stage-admin-card">
            {!id && (
              <Form.Item
                name="slug"
                label="链接别名"
                rules={[
                  { required: true, message: "请填写链接别名" },
                  {
                    pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
                    message: "使用小写字母、数字和连字符",
                  },
                ]}
              >
                <Input placeholder="例如 birthday-live-2026" />
              </Form.Item>
            )}
            <div className="admin-form-row">
              <Form.Item
                name="date"
                label="演出日期"
                rules={[{ required: true, message: "请选择演出日期" }]}
              >
                <Input type="date" />
              </Form.Item>
              <Form.Item
                name="appearance"
                label="出演类型"
                rules={[{ required: true }]}
              >
                <Select
                  options={["出演", "首演", "特邀", "其他"].map((value) => ({
                    label: value,
                    value,
                  }))}
                />
              </Form.Item>
            </div>
            <Form.Item
              name="production"
              label="公演 / 活动"
              rules={[{ required: true, message: "请填写公演或活动名称" }]}
            >
              <Input showCount maxLength={80} />
            </Form.Item>
            <Form.Item
              name="title"
              label="舞台标题"
              rules={[{ required: true, message: "请填写舞台标题" }]}
            >
              <Input
                showCount
                maxLength={100}
                placeholder="例如《Bee With U》舞台直拍"
              />
            </Form.Item>
            <div className="admin-form-row">
              <Form.Item name="venue" label="场地">
                <Input showCount maxLength={100} />
              </Form.Item>
              <Form.Item name="unit" label="Unit / 分组">
                <Input showCount maxLength={80} />
              </Form.Item>
            </div>
            <Form.Item
              name="summary"
              label="舞台说明"
              rules={[{ required: true }, { min: 10, max: 1500 }]}
            >
              <Input.TextArea rows={5} showCount maxLength={1500} />
            </Form.Item>
            <Form.Item
              name="songs"
              label="曲目"
              extra="输入一首后按回车；也可以粘贴逗号分隔的曲目。"
            >
              <Select
                mode="tags"
                tokenSeparators={[",", "，", "、"]}
                placeholder="添加曲目"
              />
            </Form.Item>
            <Form.Item name="tags" label="舞台标签">
              <Select
                mode="tags"
                tokenSeparators={[",", "，"]}
                placeholder="例如 Team SII、生日公演"
              />
            </Form.Item>
          </Card>

          <Card
            title="哔哩哔哩舞台直拍"
            className="stage-admin-card"
          >
            <Alert
              className="stage-admin-clip-help"
              type="info"
              showIcon
              title="粘贴 B 站播放器 iframe 或播放器地址"
              description="支持 player.bilibili.com/player.html 地址。后台会只保留 BV/AV、分P 等播放参数，并关闭自动播放；无需填写 width、height 或其他 HTML 属性。"
            />
            <Form.List name="clips">
              {(fields, { add, remove }) => (
                <>
                  {fields.map((field, index) => (
                    <div className="stage-admin-clip" key={field.key}>
                      <div className="stage-admin-clip__head">
                        <strong>
                          直拍 {String(index + 1).padStart(2, "0")}
                        </strong>
                        <Button
                          type="text"
                          danger
                          onClick={() => {
                            remove(field.name);
                            setDirty(true);
                          }}
                        >
                          移除此段
                        </Button>
                      </div>
                      <Form.Item
                        name={[field.name, "title"]}
                        label="直拍标题"
                        rules={[
                          { required: true, message: "请填写这段直拍的标题" },
                        ]}
                      >
                        <Input
                          showCount
                          maxLength={120}
                          placeholder="例如：全曲舞台直拍"
                        />
                      </Form.Item>
                      <Form.Item
                        name={[field.name, "code"]}
                        label="B 站代码或播放器地址"
                        rules={[
                          {
                            required: true,
                            message: "请粘贴 B 站 iframe 代码或播放器地址",
                          },
                        ]}
                      >
                        <Input.TextArea
                          rows={4}
                          className="stage-admin-code"
                          placeholder={
                            '<iframe src="//player.bilibili.com/player.html?bvid=BV..." allowfullscreen="true"></iframe>'
                          }
                        />
                      </Form.Item>
                      <div className="admin-form-row">
                        <Form.Item
                          name={[field.name, "credit"]}
                          label="出镜 / 拍摄署名"
                        >
                          <Input
                            showCount
                            maxLength={120}
                            placeholder="可留空"
                          />
                        </Form.Item>
                        <Form.Item
                          name={[field.name, "sourceUrl"]}
                          label="B 站原视频链接"
                          rules={[
                            {
                              type: "url",
                              message: "请填写完整的 http(s) 地址",
                            },
                          ]}
                        >
                          <Input placeholder="https://www.bilibili.com/video/BV..." />
                        </Form.Item>
                      </div>
                      <Form.Item name={[field.name, "note"]} label="直拍备注">
                        <Input.TextArea
                          rows={2}
                          showCount
                          maxLength={500}
                          placeholder="机位、版本或其他公开说明"
                        />
                      </Form.Item>
                    </div>
                  ))}
                  <Button
                    icon={<PlusOutlined />}
                    onClick={() => {
                      add({
                        title: "",
                        code: "",
                        credit: "",
                        note: "",
                        sourceUrl: "",
                      });
                      setDirty(true);
                    }}
                  >
                    添加一段舞台直拍
                  </Button>
                </>
              )}
            </Form.List>
          </Card>

          <Card title="资料依据与修订" className="stage-admin-card">
            <div className="admin-form-row">
              <Form.Item
                name="sourceUrl"
                label="公开资料地址"
                rules={[
                  { required: true },
                  { type: "url", message: "请填写完整的 http(s) 地址" },
                ]}
              >
                <Input placeholder="https://www.snh48.com/" />
              </Form.Item>
              <Form.Item
                name="sourceCheckedAt"
                label="核对日期"
                rules={[{ required: true }]}
              >
                <Input type="date" />
              </Form.Item>
            </div>
            <Form.Item name="sourceNote" label="资料来源说明">
              <Input.TextArea
                rows={2}
                maxLength={500}
                placeholder="例如：官方公演曲目单与成员公开资料"
              />
            </Form.Item>
            <Form.Item name="changeNote" label="本次修订说明">
              <Input maxLength={300} placeholder="例如：补充第二机位直拍" />
            </Form.Item>
            <div className="admin-editor-actions">
              <span>保存会生成不可变版本。媒体引用等高级字段会原样保留。</span>
              <Button
                type="primary"
                htmlType="submit"
                icon={<SaveOutlined />}
                loading={save.isPending}
                disabled={!dirty && Boolean(id)}
              >
                {id ? "保存为新修订版" : "保存舞台草稿"}
              </Button>
            </div>
          </Card>
        </Form>

        <aside className="stage-admin-side">
          <Card
            title={
              <span>
                <EyeOutlined /> 舞台预览
              </span>
            }
          >
            <div className="stage-admin-preview__meta">
              <Tag color="blue">{values.date || "日期待填写"}</Tag>
              <span>
                {values.appearance || "出演"} ·{" "}
                {values.production || "公演 / 活动待填写"}
              </span>
            </div>
            <h2>{values.title || "舞台标题"}</h2>
            <p>{values.summary || "舞台说明会显示在这里。"}</p>
            {clips.length ? (
              <>
                <div className="stage-admin-preview__frame">
                  <iframe
                    src={clips[0]!.url}
                    title={`舞台直拍预览：${clips[0]!.title}`}
                    allow="fullscreen; picture-in-picture"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                  />
                </div>
                <strong className="stage-admin-preview__clip-title">
                  {clips[0]!.title}
                </strong>
                {clips.length > 1 && (
                  <small>
                    另有 {clips.length - 1} 段直拍会依次显示在公开页
                  </small>
                )}
              </>
            ) : (
              <div className="stage-admin-preview__empty">
                粘贴有效的 B 站播放器代码后，这里会出现实时预览。
              </div>
            )}
          </Card>
          {id && (
            <Card title="公开版本与修订" className="admin-history">
              {(detail.data?.revisions || []).map((revision) => (
                <div className="revision-row" key={revision.id}>
                  <b>v{revision.version}</b>
                  <div>
                    <strong>{revision.note || "无说明"}</strong>
                    <small>
                      {revision.createdBy} ·{" "}
                      {new Date(revision.createdAt).toLocaleString("zh-CN")}
                    </small>
                    <span>
                      {revision.publishedAt
                        ? "公开过"
                        : revision.submittedAt
                          ? "已提交"
                          : "草稿"}
                    </span>
                  </div>
                </div>
              ))}
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
