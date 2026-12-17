"use client";

import {
  ArrowDownOutlined,
  ArrowLeftOutlined,
  ArrowRightOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  HolderOutlined,
  InboxOutlined,
  PlusOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Empty,
  Input,
  Modal,
  Popconfirm,
  Select,
  Switch,
  Tag,
  Upload,
  message,
} from "antd";
import type { UploadFile } from "antd";
import { useEffect, useMemo, useRef, useState } from "react";
import { adminFetch } from "@/lib/admin";

type GalleryCategory = {
  id: string;
  name: string;
  active: boolean;
  position: number;
  _count: { photos: number };
};

type GalleryPhoto = {
  id: string;
  categoryId: string | null;
  categoryName: string | null;
  position: number;
  status: "PROCESSING" | "READY" | "HIDDEN";
  filename: string;
  width: number;
  height: number;
  altText: string;
  credit: string | null;
  source: string | null;
  tags: string[];
  hasMaster: boolean;
  variants: Array<{
    id: string;
    width: number;
    height: number;
    url: string;
    provider: string;
  }>;
  latestJob: {
    id: string;
    status: "PROCESSING" | "READY" | "FAILED";
    total: number;
    completed: number;
    error: string | null;
  } | null;
  createdAt: string;
};

type GalleryAdminData = {
  categories: GalleryCategory[];
  photos: GalleryPhoto[];
};

type UploadProgress = {
  uid: string;
  name: string;
  state: "waiting" | "uploading" | "done" | "failed";
  error?: string;
};

const statusText: Record<GalleryPhoto["status"], string> = {
  PROCESSING: "尚未完成",
  READY: "公开中",
  HIDDEN: "已隐藏",
};

const statusColor: Record<GalleryPhoto["status"], string> = {
  PROCESSING: "warning",
  READY: "success",
  HIDDEN: "default",
};

function move<T>(items: T[], from: number, to: number) {
  if (to < 0 || to >= items.length || from === to) return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  if (item === undefined) return items;
  next.splice(to, 0, item);
  return next;
}

export default function AdminGalleryPage() {
  const client = useQueryClient();
  const gallery = useQuery({
    queryKey: ["admin-gallery"],
    queryFn: () => adminFetch<GalleryAdminData>("/admin/gallery"),
  });
  const refresh = () =>
    client.invalidateQueries({ queryKey: ["admin-gallery"] });
  const categories = gallery.data?.categories || [];
  const allPhotos = gallery.data?.photos || [];

  const [newCategory, setNewCategory] = useState("");
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [categoryReturnToUpload, setCategoryReturnToUpload] = useState(false);
  const [editingCategory, setEditingCategory] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [draggedCategory, setDraggedCategory] = useState<string | null>(null);
  const [photoFilter, setPhotoFilter] = useState("all");
  const [draggedPhoto, setDraggedPhoto] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editPhoto, setEditPhoto] = useState<GalleryPhoto | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const categorySaving = useRef(false);
  const categoryAdding = useRef(false);

  const visiblePhotos = useMemo(
    () =>
      allPhotos
        .filter(
          (photo) => photoFilter === "all" || photo.categoryId === photoFilter,
        )
        .sort((left, right) => left.position - right.position),
    [allPhotos, photoFilter],
  );

  const act = async (
    key: string,
    action: () => Promise<unknown>,
    success?: string,
  ) => {
    setBusy(key);
    try {
      await action();
      await refresh();
      if (success) void message.success(success);
      return true;
    } catch (error) {
      void message.error(error instanceof Error ? error.message : "操作失败");
      return false;
    } finally {
      setBusy(null);
    }
  };

  const addCategory = async () => {
    const name = newCategory.trim();
    if (!name || categoryAdding.current) return;
    categoryAdding.current = true;
    try {
      const added = await act(
        "category:add",
        () =>
          adminFetch("/admin/gallery/categories", {
            method: "POST",
            body: JSON.stringify({ name }),
          }),
        "分类已添加",
      );
      if (added) {
        setNewCategory("");
        setCategoryModalOpen(false);
        setCategoryReturnToUpload(false);
        if (categoryReturnToUpload) setUploadOpen(true);
      }
    } finally {
      categoryAdding.current = false;
    }
  };

  const openCategoryDialog = (returnToUpload = false) => {
    setNewCategory("");
    setCategoryReturnToUpload(returnToUpload);
    setCategoryModalOpen(true);
  };

  const saveCategory = async () => {
    if (!editingCategory?.name.trim() || categorySaving.current) return;
    const current = categories.find((item) => item.id === editingCategory.id);
    if (!current) return;
    categorySaving.current = true;
    try {
      const saved = await act(
        `category:${current.id}`,
        () =>
          adminFetch(`/admin/gallery/categories/${current.id}`, {
            method: "PUT",
            body: JSON.stringify({
              name: editingCategory.name,
              active: current.active,
            }),
          }),
        "分类名称已更新",
      );
      if (saved) setEditingCategory(null);
    } finally {
      categorySaving.current = false;
    }
  };

  const reorderCategories = (ordered: GalleryCategory[]) =>
    act("categories:order", () =>
      adminFetch("/admin/gallery/categories/reorder", {
        method: "PUT",
        body: JSON.stringify({ ids: ordered.map((item) => item.id) }),
      }),
    );

  const reorderPhotos = (ordered: GalleryPhoto[]) => {
    const categoryId = ordered[0]?.categoryId;
    if (!categoryId || photoFilter === "all") return;
    return act("photos:order", () =>
      adminFetch("/admin/gallery/photos/reorder", {
        method: "PUT",
        body: JSON.stringify({
          categoryId,
          ids: ordered.map((item) => item.id),
        }),
      }),
    );
  };

  return (
    <div className="gallery-admin">
      <div className="admin-page-head gallery-admin__head">
        <div>
          <p>影像与分类</p>
          <h1>影像收藏</h1>
          <span>
            分类、照片顺序和图墙展示都在这里管理。处理完成的照片会直接公开。
          </span>
        </div>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setUploadOpen(true)}
        >
          上传照片
        </Button>
      </div>

      <Alert
        className="admin-alert"
        type="info"
        showIcon
        title="图床交付与站内下架"
        description="公开图片只从 Freeimage 加载。上传会先清除位置等元数据并生成网页尺寸；只有全部尺寸成功后才公开。永久移除站内记录不会保证删除图床上的副本。"
      />

      {gallery.error && (
        <Alert
          type="error"
          showIcon
          title="影像收藏暂时无法读取"
          description={gallery.error.message}
          action={<Button onClick={() => gallery.refetch()}>重新读取</Button>}
        />
      )}

      <div className="gallery-admin__layout">
        <Card
          className="gallery-admin__categories"
          title="分类与顺序"
          extra={
            <div className="gallery-admin__categories-extra">
              <span className="gallery-admin__count">
                {categories.length} 个分类
              </span>
              <Button
                size="small"
                icon={<PlusOutlined />}
                onClick={() => openCategoryDialog()}
              >
                新建分类
              </Button>
            </div>
          }
        >
          <p className="gallery-admin__hint">
            拖动调整公开顺序；停用后分类中的照片仍会保留，但不会显示。分类中还有照片时不能删除。
          </p>
          <div className="gallery-admin__category-list">
            {categories.map((category, index) => (
              <article
                draggable
                key={category.id}
                className={`gallery-admin__category${draggedCategory === category.id ? " is-dragging" : ""}`}
                onDragStart={() => setDraggedCategory(category.id)}
                onDragEnd={() => setDraggedCategory(null)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => {
                  if (!draggedCategory || draggedCategory === category.id)
                    return;
                  const from = categories.findIndex(
                    (item) => item.id === draggedCategory,
                  );
                  void reorderCategories(move(categories, from, index));
                  setDraggedCategory(null);
                }}
              >
                <HolderOutlined
                  className="gallery-admin__grip"
                  aria-hidden="true"
                />
                <div className="gallery-admin__category-name">
                  {editingCategory?.id === category.id ? (
                    <Input
                      size="small"
                      autoFocus
                      value={editingCategory.name}
                      maxLength={24}
                      aria-label={`编辑${category.name}名称`}
                      onChange={(event) =>
                        setEditingCategory({
                          id: category.id,
                          name: event.target.value,
                        })
                      }
                      onPressEnter={() => void saveCategory()}
                      onBlur={() => void saveCategory()}
                    />
                  ) : (
                    <>
                      <strong>{category.name}</strong>
                      <small>{category._count.photos} 张照片</small>
                    </>
                  )}
                </div>
                <Switch
                  size="small"
                  checked={category.active}
                  aria-label={`${category.active ? "停用" : "启用"}${category.name}`}
                  loading={busy === `category:${category.id}:active`}
                  onChange={(checked) =>
                    void act(
                      `category:${category.id}:active`,
                      () =>
                        adminFetch(`/admin/gallery/categories/${category.id}`, {
                          method: "PUT",
                          body: JSON.stringify({
                            name: category.name,
                            active: checked,
                          }),
                        }),
                      checked ? "分类已启用" : "分类已停用",
                    )
                  }
                />
                <div className="gallery-admin__row-actions">
                  <Button
                    type="text"
                    size="small"
                    icon={<ArrowUpOutlined />}
                    aria-label={`上移${category.name}`}
                    disabled={index === 0}
                    onClick={() =>
                      void reorderCategories(move(categories, index, index - 1))
                    }
                  />
                  <Button
                    type="text"
                    size="small"
                    icon={<ArrowDownOutlined />}
                    aria-label={`下移${category.name}`}
                    disabled={index === categories.length - 1}
                    onClick={() =>
                      void reorderCategories(move(categories, index, index + 1))
                    }
                  />
                  <Button
                    type="text"
                    size="small"
                    icon={<EditOutlined />}
                    aria-label={`修改${category.name}名称`}
                    onClick={() =>
                      setEditingCategory({
                        id: category.id,
                        name: category.name,
                      })
                    }
                  />
                  <Popconfirm
                    title="删除这个分类？"
                    description="只有空分类可以删除。"
                    okText="删除"
                    cancelText="取消"
                    onConfirm={() =>
                      act(
                        `category:${category.id}:delete`,
                        () =>
                          adminFetch(
                            `/admin/gallery/categories/${category.id}`,
                            {
                              method: "DELETE",
                            },
                          ),
                        "分类已删除",
                      )
                    }
                  >
                    <Button
                      type="text"
                      danger
                      size="small"
                      icon={<DeleteOutlined />}
                      aria-label={`删除${category.name}`}
                      title={
                        category._count.photos > 0
                          ? "分类中还有照片，请先移动或移除照片"
                          : `删除${category.name}`
                      }
                      disabled={category._count.photos > 0}
                    />
                  </Popconfirm>
                </div>
              </article>
            ))}
            {!categories.length && !gallery.isLoading && (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="先建立第一个分类"
              />
            )}
          </div>
        </Card>

        <Card
          className="gallery-admin__photos"
          title="照片图墙"
          extra={
            <Select
              className="gallery-admin__filter"
              value={photoFilter}
              aria-label="按分类整理照片"
              options={[
                { value: "all", label: "全部照片" },
                ...categories.map((item) => ({
                  value: item.id,
                  label: `排序：${item.name}`,
                })),
              ]}
              onChange={setPhotoFilter}
            />
          }
        >
          {photoFilter === "all" ? (
            <p className="gallery-admin__hint">
              选择具体分类后可拖动照片。公开页会按该顺序展示。
            </p>
          ) : (
            <p className="gallery-admin__hint">
              拖动照片或使用左右按钮调整顺序；新上传会排在末尾。
            </p>
          )}
          <div className="gallery-admin__photo-grid">
            {visiblePhotos.map((photo, index) => {
              const image =
                photo.variants.find((item) => item.width === 960) ||
                photo.variants[0];
              const failed = photo.latestJob?.status === "FAILED";
              const categoryActive =
                categories.find((category) => category.id === photo.categoryId)
                  ?.active ?? true;
              const effectiveStatus =
                photo.status === "READY" && !categoryActive
                  ? "分类已停用"
                  : statusText[photo.status];
              return (
                <article
                  key={photo.id}
                  draggable={photoFilter !== "all"}
                  className={`gallery-admin__photo${draggedPhoto === photo.id ? " is-dragging" : ""}`}
                  onDragStart={() => setDraggedPhoto(photo.id)}
                  onDragEnd={() => setDraggedPhoto(null)}
                  onDragOver={(event) => {
                    if (photoFilter !== "all") event.preventDefault();
                  }}
                  onDrop={() => {
                    if (
                      photoFilter === "all" ||
                      !draggedPhoto ||
                      draggedPhoto === photo.id
                    )
                      return;
                    const from = visiblePhotos.findIndex(
                      (item) => item.id === draggedPhoto,
                    );
                    void reorderPhotos(move(visiblePhotos, from, index));
                    setDraggedPhoto(null);
                  }}
                >
                  <div className="gallery-admin__thumbnail">
                    {image ? (
                      <img src={image.url} alt={photo.altText} loading="lazy" />
                    ) : (
                      <div>
                        {failed ? <ReloadOutlined /> : <InboxOutlined />}
                        <span>
                          {failed ? "图床上传未完成" : "正在处理图片"}
                        </span>
                      </div>
                    )}
                    {photoFilter !== "all" && (
                      <span
                        className="gallery-admin__drag-handle"
                        aria-hidden="true"
                      >
                        <HolderOutlined />
                      </span>
                    )}
                  </div>
                  <div className="gallery-admin__photo-copy">
                    <div className="gallery-admin__photo-state">
                      <Tag color={failed ? "error" : statusColor[photo.status]}>
                        {failed ? "上传失败" : effectiveStatus}
                      </Tag>
                      {photo.categoryName && <span>{photo.categoryName}</span>}
                    </div>
                    <strong>{photo.altText}</strong>
                    {failed && photo.latestJob?.error && (
                      <small>{photo.latestJob.error}</small>
                    )}
                    {!failed && (
                      <small>
                        {photo.latestJob
                          ? `${photo.latestJob.completed} / ${photo.latestJob.total}`
                          : photo.variants.length}{" "}
                        个公开尺寸
                        {photo.credit ? ` · ${photo.credit}` : ""}
                      </small>
                    )}
                  </div>
                  <div className="gallery-admin__photo-actions">
                    {photoFilter !== "all" && (
                      <>
                        <Button
                          type="text"
                          size="small"
                          icon={<ArrowLeftOutlined />}
                          aria-label={`${photo.altText}向前移动`}
                          disabled={index === 0}
                          onClick={() =>
                            void reorderPhotos(
                              move(visiblePhotos, index, index - 1),
                            )
                          }
                        />
                        <Button
                          type="text"
                          size="small"
                          icon={<ArrowRightOutlined />}
                          aria-label={`${photo.altText}向后移动`}
                          disabled={index === visiblePhotos.length - 1}
                          onClick={() =>
                            void reorderPhotos(
                              move(visiblePhotos, index, index + 1),
                            )
                          }
                        />
                      </>
                    )}
                    {failed ? (
                      <Button
                        type="text"
                        size="small"
                        icon={<ReloadOutlined />}
                        aria-label={`重试上传${photo.altText}`}
                        loading={busy === `photo:${photo.id}:retry`}
                        onClick={() =>
                          void act(
                            `photo:${photo.id}:retry`,
                            () =>
                              adminFetch(
                                `/admin/gallery/photos/${photo.id}/retry`,
                                { method: "POST" },
                              ),
                            "缺失的图片尺寸已重新上传",
                          )
                        }
                      />
                    ) : photo.status !== "PROCESSING" ? (
                      <Button
                        type="text"
                        size="small"
                        icon={
                          photo.status === "READY" ? (
                            <EyeInvisibleOutlined />
                          ) : (
                            <EyeOutlined />
                          )
                        }
                        aria-label={`${photo.status === "READY" ? "隐藏" : "恢复公开"}${photo.altText}`}
                        onClick={() =>
                          void act(
                            `photo:${photo.id}:visibility`,
                            () =>
                              adminFetch(
                                `/admin/gallery/photos/${photo.id}/visibility`,
                                {
                                  method: "PUT",
                                  body: JSON.stringify({
                                    visible: photo.status !== "READY",
                                  }),
                                },
                              ),
                            photo.status === "READY"
                              ? "照片已隐藏"
                              : "照片已恢复公开",
                          )
                        }
                      />
                    ) : null}
                    <Button
                      type="text"
                      size="small"
                      icon={<EditOutlined />}
                      aria-label={`编辑${photo.altText}`}
                      onClick={() => setEditPhoto(photo)}
                    />
                    <Popconfirm
                      title="永久移除站内记录？"
                      description="网站会立即停止展示。图床上的副本可能继续存在，本地母版会被删除。"
                      okText="移除"
                      cancelText="取消"
                      okButtonProps={{ danger: true }}
                      onConfirm={() =>
                        act(
                          `photo:${photo.id}:remove`,
                          () =>
                            adminFetch(`/admin/gallery/photos/${photo.id}`, {
                              method: "DELETE",
                            }),
                          "站内记录已移除；图床副本仍可能继续存在",
                        )
                      }
                    >
                      <Button
                        type="text"
                        danger
                        size="small"
                        icon={<DeleteOutlined />}
                        aria-label={`永久移除${photo.altText}`}
                      />
                    </Popconfirm>
                  </div>
                </article>
              );
            })}
          </div>
          {!visiblePhotos.length && !gallery.isLoading && (
            <div className="gallery-admin__empty">
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  photoFilter === "all" ? "还没有照片" : "这个分类还没有照片"
                }
              >
                <Button type="primary" onClick={() => setUploadOpen(true)}>
                  上传照片
                </Button>
              </Empty>
            </div>
          )}
        </Card>
      </div>

      <UploadDialog
        open={uploadOpen}
        categories={categories.filter((item) => item.active)}
        onClose={() => setUploadOpen(false)}
        onChanged={refresh}
        onCreateCategory={() => {
          setUploadOpen(false);
          openCategoryDialog(true);
        }}
      />
      <Modal
        open={categoryModalOpen}
        title="新建分类"
        okText="添加分类"
        cancelText="取消"
        confirmLoading={busy === "category:add"}
        okButtonProps={{ disabled: !newCategory.trim() }}
        onOk={() => void addCategory()}
        onCancel={() => {
          if (busy !== "category:add") {
            setCategoryModalOpen(false);
            setCategoryReturnToUpload(false);
          }
        }}
        destroyOnHidden
      >
        <div className="gallery-create-category">
          <p>为照片建立一个新的公开分类。稍后可以调整顺序、名称或停用分类。</p>
          <label>
            <span>分类名称</span>
            <Input
              value={newCategory}
              maxLength={24}
              showCount
              autoFocus
              disabled={busy === "category:add"}
              placeholder="例如：舞台、日常、见面会"
              aria-label="新分类名称"
              onChange={(event) => setNewCategory(event.target.value)}
              onPressEnter={() => void addCategory()}
            />
          </label>
        </div>
      </Modal>
      <EditDialog
        photo={editPhoto}
        categories={categories}
        onClose={() => setEditPhoto(null)}
        onSaved={async () => {
          setEditPhoto(null);
          await refresh();
        }}
      />
    </div>
  );
}

function UploadDialog({
  open,
  categories,
  onClose,
  onChanged,
  onCreateCategory,
}: {
  open: boolean;
  categories: GalleryCategory[];
  onClose: () => void;
  onChanged: () => Promise<unknown>;
  onCreateCategory: () => void;
}) {
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [alts, setAlts] = useState<Record<string, string>>({});
  const [categoryId, setCategoryId] = useState<string>();
  const [tags, setTags] = useState<string[]>([]);
  const [credit, setCredit] = useState("");
  const [source, setSource] = useState("");
  const [progress, setProgress] = useState<Record<string, UploadProgress>>({});
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFiles([]);
    setAlts({});
    setCategoryId(categories[0]?.id);
    setTags([]);
    setCredit("");
    setSource("");
    setProgress({});
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (!categoryId || !categories.some((item) => item.id === categoryId)) {
      setCategoryId(categories[0]?.id);
    }
  }, [categories, categoryId, open]);

  const submit = async () => {
    if (!categoryId) {
      void message.error("请选择分类");
      return;
    }
    if (!files.length) {
      void message.error("请选择至少一张照片");
      return;
    }
    const missing = files.find(
      (file) => (alts[file.uid]?.trim().length || 0) < 2,
    );
    if (missing) {
      void message.error(`请为「${missing.name}」填写替代文本`);
      return;
    }
    setUploading(true);
    let failed = 0;
    const nextProgress: Record<string, UploadProgress> = {};
    for (const file of files) {
      nextProgress[file.uid] = {
        uid: file.uid,
        name: file.name,
        state: "uploading",
      };
      setProgress({ ...nextProgress });
      try {
        if (!file.originFileObj) throw new Error("无法读取本地文件");
        const data = new FormData();
        data.append(
          "metadata",
          JSON.stringify({
            categoryId,
            altText: alts[file.uid]?.trim(),
            credit: credit.trim() || undefined,
            source: source.trim() || undefined,
            tags,
          }),
        );
        data.append("file", file.originFileObj);
        const result = await adminFetch<GalleryPhoto>("/admin/gallery/photos", {
          method: "POST",
          body: data,
        });
        if (result.latestJob?.status === "FAILED") {
          failed += 1;
          nextProgress[file.uid] = {
            uid: file.uid,
            name: file.name,
            state: "failed",
            error: result.latestJob.error || "图床上传失败",
          };
        } else {
          nextProgress[file.uid] = {
            uid: file.uid,
            name: file.name,
            state: "done",
          };
        }
      } catch (error) {
        failed += 1;
        nextProgress[file.uid] = {
          uid: file.uid,
          name: file.name,
          state: "failed",
          error: error instanceof Error ? error.message : "上传失败",
        };
      }
      setProgress({ ...nextProgress });
      await onChanged();
    }
    setUploading(false);
    if (failed) {
      void message.warning(
        `${files.length - failed} 张已公开，${failed} 张需要重试`,
      );
    } else {
      void message.success(`${files.length} 张照片已公开`);
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      width={760}
      title="上传照片"
      okText="上传并公开"
      cancelText="取消"
      confirmLoading={uploading}
      maskClosable={!uploading}
      closable={!uploading}
      okButtonProps={{ disabled: !categories.length }}
      cancelButtonProps={{ disabled: uploading }}
      onOk={() => void submit()}
      onCancel={onClose}
    >
      {!categories.length && (
        <Alert
          type="warning"
          showIcon
          title="还没有可用分类"
          description="请先添加并启用一个分类，再上传照片。"
          action={
            <Button size="small" onClick={onCreateCategory}>
              新建分类
            </Button>
          }
        />
      )}
      <div className="gallery-upload__grid">
        <label>
          <span>主分类</span>
          <Select
            value={categoryId}
            disabled={uploading}
            placeholder="选择分类"
            options={categories.map((item) => ({
              value: item.id,
              label: item.name,
            }))}
            onChange={setCategoryId}
          />
        </label>
        <label>
          <span>摄影署名（可选）</span>
          <Input
            value={credit}
            maxLength={160}
            disabled={uploading}
            placeholder="只显示在照片查看器中"
            onChange={(event) => setCredit(event.target.value)}
          />
        </label>
        <label>
          <span>来源地址（可选）</span>
          <Input
            value={source}
            maxLength={500}
            disabled={uploading}
            placeholder="https://…"
            onChange={(event) => setSource(event.target.value)}
          />
        </label>
        <label>
          <span>后台标签（可选）</span>
          <Select
            mode="tags"
            value={tags}
            disabled={uploading}
            maxCount={12}
            placeholder="输入后回车；标签不会显示在公开页"
            onChange={setTags}
          />
        </label>
      </div>
      <Upload.Dragger
        accept="image/jpeg,image/png,image/webp,image/avif"
        multiple
        disabled={uploading}
        beforeUpload={() => false}
        fileList={files}
        onChange={({ fileList }) => {
          setFiles(fileList);
          setAlts((current) => {
            const names = Object.fromEntries(
              fileList.map((file) => [file.uid, current[file.uid] || ""]),
            );
            return names;
          });
        }}
      >
        <p className="ant-upload-drag-icon">
          <InboxOutlined />
        </p>
        <p>拖入照片，或点击选择多个文件</p>
        <p className="ant-upload-hint">
          JPEG、PNG、WebP、AVIF；单张最大 20 MB。上传成功即公开。
        </p>
      </Upload.Dragger>
      <div className="gallery-upload__files">
        {files.map((file, index) => {
          const state = progress[file.uid];
          return (
            <div className="gallery-upload__file" key={file.uid}>
              <div>
                <strong>
                  {index + 1}. {file.name}
                </strong>
                {state && (
                  <span data-state={state.state}>
                    {state.state === "waiting" && "等待上传"}
                    {state.state === "uploading" && "正在处理与上传"}
                    {state.state === "done" && "已公开"}
                    {state.state === "failed" && (state.error || "上传失败")}
                  </span>
                )}
              </div>
              <Input
                value={alts[file.uid] || ""}
                maxLength={240}
                disabled={uploading || state?.state === "done"}
                placeholder="替代文本：简述照片内容，供读屏使用"
                aria-label={`${file.name}的替代文本`}
                onChange={(event) =>
                  setAlts((current) => ({
                    ...current,
                    [file.uid]: event.target.value,
                  }))
                }
              />
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

function EditDialog({
  photo,
  categories,
  onClose,
  onSaved,
}: {
  photo: GalleryPhoto | null;
  categories: GalleryCategory[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [categoryId, setCategoryId] = useState("");
  const [altText, setAltText] = useState("");
  const [credit, setCredit] = useState("");
  const [source, setSource] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!photo) return;
    setCategoryId(photo.categoryId || "");
    setAltText(photo.altText);
    setCredit(photo.credit || "");
    setSource(photo.source || "");
    setTags(photo.tags);
  }, [photo]);

  const save = async () => {
    if (!photo || !categoryId) return;
    setSaving(true);
    try {
      await adminFetch(`/admin/gallery/photos/${photo.id}`, {
        method: "PUT",
        body: JSON.stringify({
          categoryId,
          altText: altText.trim(),
          credit: credit.trim() || undefined,
          source: source.trim() || undefined,
          tags,
        }),
      });
      void message.success("照片信息已更新");
      await onSaved();
    } catch (error) {
      void message.error(error instanceof Error ? error.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(photo)}
      width={620}
      title="编辑照片"
      okText="保存更改"
      cancelText="取消"
      confirmLoading={saving}
      onOk={() => void save()}
      onCancel={onClose}
    >
      <div className="gallery-edit">
        <label>
          <span>主分类</span>
          <Select
            value={categoryId}
            options={categories
              .filter((item) => item.active || item.id === categoryId)
              .map((item) => ({ value: item.id, label: item.name }))}
            onChange={setCategoryId}
          />
        </label>
        <label>
          <span>替代文本</span>
          <Input
            value={altText}
            maxLength={240}
            onChange={(event) => setAltText(event.target.value)}
          />
        </label>
        <label>
          <span>摄影署名（可选）</span>
          <Input
            value={credit}
            maxLength={160}
            onChange={(event) => setCredit(event.target.value)}
          />
        </label>
        <label>
          <span>来源地址（可选）</span>
          <Input
            value={source}
            maxLength={500}
            placeholder="https://…"
            onChange={(event) => setSource(event.target.value)}
          />
        </label>
        <label>
          <span>后台标签（可选）</span>
          <Select
            mode="tags"
            value={tags}
            maxCount={12}
            placeholder="输入后回车"
            onChange={setTags}
          />
        </label>
      </div>
    </Modal>
  );
}
