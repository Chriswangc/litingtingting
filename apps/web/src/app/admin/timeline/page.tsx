"use client";

import { ArrowRightOutlined, PlusOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Button, Tag } from "antd";
import Link from "next/link";
import { adminFetch } from "@/lib/admin";

type TimelineAdminEntry = {
  id: string;
  publishedRevisionId: string | null;
  revisions: Array<{
    id: string;
    version: number;
    data: {
      date?: string;
      year?: number;
      dayOrder?: number;
      category?: string;
      title?: string;
    };
    note: string | null;
    submittedAt: string | null;
    publishedAt: string | null;
    createdAt: string;
  }>;
};

function statusOf(entry: TimelineAdminEntry) {
  const latest = entry.revisions[0];
  if (entry.publishedRevisionId === latest?.id) return { label: "已发布", color: "success" as const };
  if (entry.publishedRevisionId) return { label: "有新版待发布", color: "processing" as const };
  if (latest?.submittedAt) return { label: "待管理员发布", color: "processing" as const };
  return { label: "草稿", color: "default" as const };
}

function yearOf(entry: TimelineAdminEntry) {
  const data = entry.revisions[0]?.data;
  return Number(data?.date?.slice(0, 4)) || Number(data?.year) || 0;
}

export default function AdminTimelinePage() {
  const list = useQuery({
    queryKey: ["admin-timeline-list"],
    queryFn: () => adminFetch<TimelineAdminEntry[]>("/admin/content?type=timeline"),
  });
  const entries = [...(list.data || [])].sort((a, b) => {
    const left = a.revisions[0]?.data || {};
    const right = b.revisions[0]?.data || {};
    return (
      String(left.date || "").localeCompare(String(right.date || "")) ||
      Number(left.dayOrder || 0) - Number(right.dayOrder || 0) ||
      a.id.localeCompare(b.id)
    );
  });
  const years = [...new Set(entries.map(yearOf))];
  const published = entries.filter((entry) => entry.publishedRevisionId).length;

  return (
    <div>
      <div className="admin-page-head">
        <div>
          <p>成长时间轴</p>
          <h1>编排每一步</h1>
          <span>事件按日期从最早读到最近。公开页面左右交替，后台只设置内容与同日顺序。</span>
        </div>
        <Button type="primary" icon={<PlusOutlined />} href="/admin/timeline/new">新建事件</Button>
      </div>
      <div className="timeline-admin-summary">
        <div><strong>{entries.length}</strong><span>全部事件</span></div>
        <div><strong>{published}</strong><span>公开中</span></div>
        <div><strong>{years.filter(Boolean).length}</strong><span>收录年份</span></div>
      </div>
      {list.isLoading && <div className="admin-card">正在读取时间轴事件…</div>}
      {!list.isLoading && entries.length === 0 && (
        <div className="timeline-admin-empty">
          <strong>时间轴还没有事件</strong>
          <p>先保存草稿，再由管理员检查并发布。</p>
          <Button type="primary" icon={<PlusOutlined />} href="/admin/timeline/new">创建第一条记录</Button>
        </div>
      )}
      <div className="timeline-admin-list">
        {years.map((year) => {
          const items = entries.filter((entry) => yearOf(entry) === year);
          return (
            <section key={year} aria-labelledby={`admin-year-${year}`}>
              <header>
                <h2 id={`admin-year-${year}`}>{year || "日期待填写"}</h2>
                <span>{items.length} 条</span>
              </header>
              <div>
                {items.map((entry) => {
                  const latest = entry.revisions[0];
                  const data = latest?.data || {};
                  const status = statusOf(entry);
                  return (
                    <Link href={`/admin/timeline/${entry.id}`} key={entry.id}>
                      <time dateTime={data.date || undefined}>{(data.date || "日期待填写").replaceAll("-", ".")}</time>
                      <div>
                        <span>{data.category || "未分类"} · v{latest?.version || 1}</span>
                        <strong>{data.title || "未填写标题"}</strong>
                        <small>{latest?.note || "没有修订说明"}</small>
                      </div>
                      <Tag color={status.color}>{status.label}</Tag>
                      <ArrowRightOutlined aria-hidden="true" />
                    </Link>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
