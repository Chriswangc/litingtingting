"use client";

import { FileTextOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Tag } from "antd";
import { adminFetch } from "@/lib/admin";

type PageSummary = {
  id: string;
  label: string;
  description: string;
  previewPath: string;
  publishedVersion: number;
  draft: { id: string; updatedAt: string } | null;
  revisionCount: number;
  submittedCount: number;
  status: "DRAFT" | "PENDING" | "PUBLISHED" | "DEFAULT";
};

export default function AdminCopyPage() {
  const pages = useQuery({
    queryKey: ["admin-copy"],
    queryFn: () => adminFetch<PageSummary[]>("/admin/copy"),
  });
  const drafts = (pages.data || []).filter(
    (page) => page.status === "DRAFT",
  ).length;
  const pending = (pages.data || []).reduce(
    (count, page) => count + page.submittedCount,
    0,
  );
  return (
    <div>
      <div className="admin-page-head">
        <div>
          <p>页面文案</p>
          <h1>文案工作区</h1>
          <span>
            改字后先在真实页面查看桌面和手机效果。编辑提交版本，管理员确认后发布。
          </span>
        </div>
      </div>
      <Alert
        type="info"
        showIcon
        title={`${pages.data?.length || 0} 组公开文案${drafts ? ` · ${drafts} 份工作草稿` : ""}${pending ? ` · ${pending} 个待审版本` : ""}`}
        description="这里只维护页面固定的标题、导语、说明和空状态。人物资料、时间轴事件、语录和公告正文仍在「内容与发布」中修改。"
        className="admin-alert"
      />
      {pages.isLoading && <div className="admin-empty">正在读取文案页面…</div>}
      {pages.isError && (
        <Alert
          type="error"
          showIcon
          title="无法读取文案页面"
          description={pages.error.message}
        />
      )}
      <div className="copy-page-grid">
        {(pages.data || []).map((page) => (
          <a
            className="copy-page-card"
            href={`/admin/copy/${page.id}`}
            key={page.id}
          >
            <div>
              <FileTextOutlined />
              <Tag
                color={
                  page.status === "DRAFT" || page.status === "PENDING"
                    ? "processing"
                    : page.status === "PUBLISHED"
                      ? "success"
                      : "default"
                }
              >
                {page.status === "DRAFT"
                  ? "有工作草稿"
                  : page.status === "PENDING"
                    ? `${page.submittedCount} 个待审版本`
                    : page.status === "PUBLISHED"
                      ? `公开 v${page.publishedVersion}`
                      : "现网默认文字"}
              </Tag>
            </div>
            <h2>{page.label}</h2>
            <p>{page.description}</p>
            <footer>
              <span>
                {page.revisionCount
                  ? `${page.revisionCount} 个版本`
                  : "尚未建立版本"}
              </span>
              <Button type="link">编辑与预览 →</Button>
            </footer>
          </a>
        ))}
      </div>
    </div>
  );
}
