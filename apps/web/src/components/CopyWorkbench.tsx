"use client";

import {
  ArrowLeftOutlined,
  DesktopOutlined,
  MobileOutlined,
  ReloadOutlined,
  SaveOutlined,
  SendOutlined,
} from "@ant-design/icons";
import {
  changedCopySlots,
  validateCopySlot,
  type CopyPageDefinition,
  type CopyValues,
} from "@liting/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Input,
  Popconfirm,
  Segmented,
  Tag,
  message,
} from "antd";
import { useEffect, useMemo, useRef, useState } from "react";
import { adminFetch, type AdminUser } from "@/lib/admin";

type Revision = {
  id: string;
  version: number;
  lockVersion: number;
  values: CopyValues;
  status: string;
  statusLabel?: string;
  createdByName?: string | null;
  submittedAt?: string | null;
  publishedAt?: string | null;
  updatedAt: string;
};

type Candidate = Revision & {
  changes: Array<{ id: string; label: string; before: string; after: string }>;
};

type Detail = {
  page: string;
  definition: CopyPageDefinition;
  previewPath: string;
  baselineValues: CopyValues;
  published: Revision | null;
  draft: Revision | null;
  submitted: Candidate[];
  history: Revision[];
  refreshPending?: boolean;
};

const serialize = (values: CopyValues) => JSON.stringify(values);

export function CopyWorkbench({ page }: { page: string }) {
  const client = useQueryClient();
  const key = ["admin-copy-detail", page];
  const detail = useQuery({
    queryKey: key,
    queryFn: () => adminFetch<Detail>(`/admin/copy/${page}`),
  });
  const me = useQuery({
    queryKey: ["admin-me"],
    queryFn: () => adminFetch<{ user: AdminUser }>("/auth/me"),
  });
  const canPublish = ["OWNER", "ADMIN"].includes(me.data?.user.role || "");
  const frame = useRef<HTMLIFrameElement>(null);
  const initializedFor = useRef<string | null>(null);
  const valuesRef = useRef<CopyValues>({});
  const [values, setValues] = useState<CopyValues>({});
  const [savedValues, setSavedValues] = useState<CopyValues>({});
  const [lockVersion, setLockVersion] = useState(0);
  const [saveError, setSaveError] = useState("");
  const [viewport, setViewport] = useState<string>("desktop");
  const [frameKey, setFrameKey] = useState(0);
  const [previewing, setPreviewing] = useState<Candidate | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    valuesRef.current = values;
  }, [values]);

  useEffect(() => {
    const data = detail.data;
    if (!data) return;
    const identity = data.draft?.id || data.published?.id || "baseline";
    if (initializedFor.current === identity) return;
    initializedFor.current = identity;
    const next =
      data.draft?.values || data.published?.values || data.baselineValues;
    setValues(next);
    setSavedValues(next);
    setLockVersion(data.draft?.lockVersion || 0);
    setSaveError("");
    setPreviewing(null);
  }, [detail.data]);

  const dirty = detail.data?.draft
    ? serialize(values) !== serialize(savedValues)
    : false;

  const previewPayload = useMemo(() => {
    if (previewing) return previewing.values;
    if (detail.data?.draft) return savedValues;
    return null;
  }, [detail.data?.draft, previewing, savedValues]);

  const sendPreview = (next = previewPayload) => {
    if (!next || !frame.current?.contentWindow) return;
    const metaTitle = next.metaTitle || next.shareTitle;
    frame.current.contentWindow.postMessage(
      {
        type: "liting-copy-preview",
        slots: next,
        meta: {
          title: next.metaTitle || metaTitle,
          description: next.metaDescription,
          shareTitle: next.shareTitle,
          shareDescription: next.shareDescription,
        },
      },
      window.location.origin,
    );
  };

  useEffect(() => {
    if (!previewing) return;
    sendPreview(previewing.values);
  }, [previewing, viewport]);

  const save = useMutation({
    mutationFn: (payload: {
      values: CopyValues;
      expectedLockVersion: number;
    }) =>
      adminFetch<Revision>(`/admin/copy/${page}/draft`, {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
    onSuccess: (revision, payload) => {
      setLockVersion(revision.lockVersion);
      setSavedValues(payload.values);
      setSaveError("");
      sendPreview(payload.values);
      if (
        valuesRef.current &&
        serialize(valuesRef.current) === serialize(payload.values)
      ) {
        setValues(payload.values);
      }
      client.setQueryData<Detail>(key, (current) =>
        current && current.draft
          ? {
              ...current,
              draft: { ...current.draft, ...revision },
            }
          : current,
      );
    },
    onError: (error) => setSaveError(error.message),
  });

  useEffect(() => {
    if (!dirty || save.isPending || saveError || !detail.data?.draft) return;
    const timer = window.setTimeout(() => {
      save.mutate({
        values: valuesRef.current,
        expectedLockVersion: lockVersion,
      });
    }, 650);
    return () => window.clearTimeout(timer);
  }, [
    dirty,
    lockVersion,
    saveError,
    save.isPending,
    detail.data?.draft,
    values,
  ]);

  const createDraft = useMutation({
    mutationFn: (fromRevisionId?: string) =>
      adminFetch<Detail>(`/admin/copy/${page}/draft`, {
        method: "POST",
        body: JSON.stringify(fromRevisionId ? { fromRevisionId } : {}),
      }),
    onSuccess: (data) => {
      initializedFor.current = null;
      client.setQueryData(key, data);
      message.success("已创建可编辑草稿");
    },
    onError: (error) => message.error(error.message),
  });

  const submit = useMutation({
    mutationFn: () => {
      if (!detail.data?.draft) throw new Error("没有可提交的草稿");
      return adminFetch<Detail>(`/admin/copy/${page}/submit`, {
        method: "POST",
        body: JSON.stringify({
          revisionId: detail.data.draft.id,
          expectedLockVersion: lockVersion,
        }),
      });
    },
    onSuccess: (data) => {
      initializedFor.current = null;
      client.setQueryData(key, data);
      setPreviewing(null);
      setFrameKey((value) => value + 1);
      setNotice("文案已提交，公开页面尚未改变。管理员确认后才会发布。");
    },
    onError: (error) => message.error(error.message),
  });

  const publish = useMutation({
    mutationFn: (revisionId: string) =>
      adminFetch<Detail>(`/admin/copy/${page}/${revisionId}/publish`, {
        method: "POST",
      }),
    onSuccess: (data) => {
      initializedFor.current = null;
      client.setQueryData(key, data);
      setFrameKey((value) => value + 1);
      setNotice(
        data.refreshPending
          ? "文案已发布。页面刷新请求尚未完成，访客最迟会在下一次页面刷新时看到新版。"
          : "文案已发布，公开页面已请求刷新。",
      );
      client.invalidateQueries({ queryKey: ["admin-copy"] });
    },
    onError: (error) => message.error(error.message),
  });

  const discard = useMutation({
    mutationFn: () =>
      adminFetch<Detail>(`/admin/copy/${page}/draft`, {
        method: "DELETE",
        body: JSON.stringify({ expectedLockVersion: lockVersion }),
      }),
    onSuccess: (data) => {
      initializedFor.current = null;
      client.setQueryData(key, data);
      setFrameKey((value) => value + 1);
      message.success("工作草稿已放弃");
    },
    onError: (error) => message.error(error.message),
  });

  if (detail.isLoading)
    return <div className="admin-empty">正在读取文案工作区…</div>;
  if (detail.isError || !detail.data) {
    return (
      <Alert
        type="error"
        showIcon
        title="无法读取文案"
        description={detail.error?.message}
      />
    );
  }

  const data = detail.data;
  const publishedValues = data.published?.values || data.baselineValues;
  const visiblePreviewValues = previewPayload || publishedValues;
  const changed = changedCopySlots(
    page,
    publishedValues,
    detail.data.draft?.values || publishedValues,
  );
  const sections = new Map<string, CopyPageDefinition["slots"]>();
  for (const item of data.definition.slots) {
    sections.set(item.section, [...(sections.get(item.section) || []), item]);
  }

  const changeValue = (slotId: string, value: string) => {
    setPreviewing(null);
    setSaveError("");
    setNotice("");
    setValues((current) => ({ ...current, [slotId]: value }));
  };

  const state = save.isPending
    ? "正在保存…"
    : saveError
      ? "保存未完成"
      : dirty
        ? "等待自动保存"
        : detail.data.draft
          ? "草稿已保存"
          : "当前显示公开版本";

  return (
    <div className="copy-workbench">
      <div className="admin-page-head copy-workbench-head">
        <div>
          <a href="/admin/copy" className="copy-back">
            <ArrowLeftOutlined /> 全部页面文案
          </a>
          <h1>{data.definition.label}</h1>
          <span>{data.definition.description}</span>
        </div>
        <div className="copy-head-actions">
          <Tag
            color={
              detail.data.draft
                ? saveError
                  ? "error"
                  : dirty
                    ? "processing"
                    : "success"
                : "default"
            }
          >
            {state}
          </Tag>
          {detail.data.draft ? (
            <>
              <Popconfirm
                title="放弃这份工作草稿？已保存但未提交的输入会删除。"
                onConfirm={() => discard.mutate()}
              >
                <Button disabled={save.isPending}>放弃草稿</Button>
              </Popconfirm>
              <Button
                type="primary"
                icon={<SendOutlined />}
                disabled={dirty || save.isPending || Boolean(saveError)}
                loading={submit.isPending}
                onClick={() => submit.mutate()}
              >
                提交待审版本
              </Button>
            </>
          ) : (
            <Button
              type="primary"
              loading={createDraft.isPending}
              onClick={() => createDraft.mutate(undefined)}
            >
              基于公开版创建草稿
            </Button>
          )}
        </div>
      </div>

      {notice && (
        <Alert
          type="info"
          showIcon
          title={notice}
          closable
          onClose={() => setNotice("")}
          className="admin-alert"
        />
      )}
      {saveError && (
        <Alert
          type="error"
          showIcon
          title="这次输入还没有保存"
          description={saveError}
          action={
            <Button
              size="small"
              icon={<ReloadOutlined />}
              onClick={async () => {
                initializedFor.current = null;
                await detail.refetch();
              }}
            >
              载入最新草稿
            </Button>
          }
          className="admin-alert"
        />
      )}
      {!detail.data.draft && !detail.data.published && (
        <Alert
          type="info"
          showIcon
          title="这一页目前使用程序内置文字"
          description="开始编辑时会先把现网文字保存成可恢复的初始版本，再建立工作草稿。"
          className="admin-alert"
        />
      )}

      <div className="copy-workbench-grid">
        <section className="copy-fields" aria-label="可编辑文案">
          {detail.data.draft ? (
            Array.from(sections.entries()).map(([section, items]) => (
              <div className="copy-field-section" key={section}>
                <h2>{section}</h2>
                {items.map((item) => {
                  const value = values[item.id] || "";
                  const checked = validateCopySlot(page, item.id, value);
                  const wasChanged = changed.some(
                    (entry) => entry.id === item.id,
                  );
                  const error =
                    !checked.ok && serialize(values) !== serialize(savedValues);
                  return (
                    <label
                      className={`copy-field ${wasChanged ? "is-changed" : ""}`}
                      key={item.id}
                      htmlFor={`copy-${item.id}`}
                    >
                      <span className="copy-field-label">
                        <strong>{item.label}</strong>
                        <button
                          type="button"
                          onClick={() => {
                            const target =
                              frame.current?.contentDocument?.querySelector(
                                `[data-copy-slot="${item.id}"]`,
                              );
                            target?.scrollIntoView({
                              behavior: "smooth",
                              block: "center",
                            });
                          }}
                        >
                          在预览中定位
                        </button>
                      </span>
                      {item.kind === "single" ? (
                        <Input
                          id={`copy-${item.id}`}
                          value={value}
                          maxLength={item.maxLength}
                          showCount
                          onChange={(event) =>
                            changeValue(item.id, event.target.value)
                          }
                        />
                      ) : (
                        <Input.TextArea
                          id={`copy-${item.id}`}
                          value={value}
                          maxLength={item.maxLength}
                          showCount
                          autoSize={{
                            minRows: item.kind === "lines" ? 2 : 3,
                            maxRows: 8,
                          }}
                          onChange={(event) =>
                            changeValue(item.id, event.target.value)
                          }
                        />
                      )}
                      <small>
                        {/empty/i.test(item.id)
                          ? "仅在对应区域没有记录时出现 · "
                          : ""}
                        {item.help} · 最多 {item.maxLength} 字
                        {item.maxLines ? `、${item.maxLines} 行` : ""}
                        {item.required ? "" : " · 可留空"}
                      </small>
                      {error && <em>{checked.message}</em>}
                    </label>
                  );
                })}
              </div>
            ))
          ) : (
            <div className="copy-public-values">
              <Alert
                type="info"
                showIcon
                title="现在看到的是访客版本"
                description="创建草稿后可逐项修改；也可以先从下面的待审版本或历史版本继续编辑。"
              />
              {data.definition.slots.map((item) => (
                <div key={item.id}>
                  <span>{item.label}</span>
                  <p className="copy-lines">{publishedValues[item.id]}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="copy-preview" aria-label="真实页面预览">
          <header>
            <div>
              <strong>页面预览</strong>
              <span>
                {previewing
                  ? `待审 v${previewing.version}`
                  : detail.data.draft
                    ? `草稿 v${detail.data.draft.version}`
                    : "当前公开版"}
              </span>
            </div>
            <Segmented
              value={viewport}
              onChange={(value) => setViewport(String(value))}
              options={[
                { label: "桌面", value: "desktop", icon: <DesktopOutlined /> },
                { label: "手机", value: "mobile", icon: <MobileOutlined /> },
              ]}
            />
          </header>
          {page === "site" && (
            <div className="copy-share-card">
              <span>分享卡片预览</span>
              <strong>
                {visiblePreviewValues.shareTitle ||
                  visiblePreviewValues.metaTitle ||
                  "分享标题"}
              </strong>
              <p>
                {visiblePreviewValues.shareDescription ||
                  visiblePreviewValues.metaDescription ||
                  "分享说明会显示在这里。"}
              </p>
            </div>
          )}
          <div className={`copy-preview-stage is-${viewport}`}>
            <iframe
              key={frameKey}
              ref={frame}
              title={`${data.definition.label}真实页面预览`}
              src={data.previewPath}
              onLoad={() => window.setTimeout(() => sendPreview(), 80)}
            />
          </div>
          <footer>
            <SaveOutlined />{" "}
            预览显示最近一次成功保存的文字；输入停顿约一秒后自动保存并从真实页面更新。
          </footer>
        </section>
      </div>

      <section className="copy-review-section">
        <div className="copy-section-title">
          <div>
            <p>版本</p>
            <h2>待审与历史</h2>
          </div>
        </div>
        {detail.data.submitted.length === 0 && (
          <div className="admin-empty">还没有待管理员发布的版本。</div>
        )}
        {detail.data.submitted.map((candidate) => (
          <article className="copy-candidate" key={candidate.id}>
            <header>
              <div>
                <strong>待审 v{candidate.version}</strong>
                <span>
                  {candidate.createdByName || "后台成员"} ·{" "}
                  {new Date(
                    candidate.submittedAt || candidate.updatedAt,
                  ).toLocaleString("zh-CN")}
                </span>
              </div>
              <div>
                <Button onClick={() => setPreviewing(candidate)}>
                  预览此版本
                </Button>
                {!detail.data.draft && (
                  <Button
                    loading={createDraft.isPending}
                    onClick={() => createDraft.mutate(candidate.id)}
                  >
                    继续修改
                  </Button>
                )}
                {canPublish && (
                  <Button
                    type="primary"
                    loading={publish.isPending}
                    onClick={() => publish.mutate(candidate.id)}
                  >
                    发布到前台
                  </Button>
                )}
              </div>
            </header>
            <div className="copy-diff">
              {candidate.changes.length === 0 ? (
                <p>与当前公开版没有文字差异。</p>
              ) : (
                candidate.changes.map((change) => (
                  <div key={change.id}>
                    <strong>{change.label}</strong>
                    <del>{change.before}</del>
                    <ins>{change.after}</ins>
                  </div>
                ))
              )}
            </div>
          </article>
        ))}
        <div className="copy-history">
          {detail.data.history
            .filter((revision) => revision.status !== "SUBMITTED")
            .map((revision) => (
              <div key={revision.id}>
                <span>
                  <b>v{revision.version}</b> · {revision.statusLabel} ·{" "}
                  {revision.createdByName || "系统初始版本"} ·{" "}
                  {new Date(
                    revision.publishedAt || revision.updatedAt,
                  ).toLocaleString("zh-CN")}
                </span>
                {!detail.data.draft && revision.status !== "PUBLISHED" && (
                  <Button
                    size="small"
                    loading={createDraft.isPending}
                    onClick={() => createDraft.mutate(revision.id)}
                  >
                    从此版本继续修改
                  </Button>
                )}
              </div>
            ))}
        </div>
      </section>
    </div>
  );
}
