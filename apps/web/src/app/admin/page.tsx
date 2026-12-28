"use client";

import {
  ArrowRightOutlined,
  ArrowUpOutlined,
  BarChartOutlined,
  FileDoneOutlined,
  FileTextOutlined,
  PictureOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import { contentLabels, type ContentType } from "@liting/contracts";
import { useQuery } from "@tanstack/react-query";
import { Button, Table, Tag } from "antd";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { adminFetch, type AdminUser } from "@/lib/admin";

type Entry = {
  id: string;
  title: string;
  type: string;
  publishedRevisionId: string | null;
  updatedAt: string;
  revisions: Array<{ version: number; submittedAt: string | null }>;
};

function EntryStatus({ entry }: { entry: Entry }) {
  if (entry.publishedRevisionId) return <Tag color="success">已发布</Tag>;
  if (entry.revisions[0]?.submittedAt) return <Tag color="processing">待发布</Tag>;
  return <Tag>草稿</Tag>;
}

function VisitStatisticsWidget() {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    container.replaceChildren();
    setFailed(false);

    const script = document.createElement("script");
    script.id = "LA-DATA-WIDGET";
    script.src = "https://v6-widget.51.la/v6/LPs3B6rZ89CtCi0I/quote.js?theme=4&col=true&f=12";
    script.crossOrigin = "anonymous";
    script.charset = "UTF-8";
    script.onerror = () => setFailed(true);
    container.appendChild(script);

    return () => {
      script.onerror = null;
      container.replaceChildren();
    };
  }, []);

  return (
    <div className="admin-statistics-widget" aria-live="polite">
      {failed && (
        <p className="admin-statistics-fallback">
          访问统计挂件暂时无法加载，可点击右上方“更多统计”查看完整数据。
        </p>
      )}
      <div ref={host} />
    </div>
  );
}

export default function AdminDashboard() {
  const content = useQuery({ queryKey: ["admin-content"], queryFn: () => adminFetch<Entry[]>("/admin/content") });
  const media = useQuery({ queryKey: ["admin-media"], queryFn: () => adminFetch<unknown[]>("/admin/media") });
  const me = useQuery({ queryKey: ["admin-me"], queryFn: () => adminFetch<{ user: AdminUser }>("/auth/me") });
  const entries = content.data || [];
  const published = entries.filter((entry) => entry.publishedRevisionId).length;
  const submitted = entries.filter((entry) => entry.revisions[0]?.submittedAt && !entry.publishedRevisionId).length;
  const categories = new Set(entries.map((entry) => entry.type)).size;
  const publishedShare = entries.length ? Math.round((published / entries.length) * 100) : 0;
  const stats = [
    { label: "全部内容", value: entries.length, hint: `覆盖 ${categories} 个内容栏目`, href: "/admin/content", icon: <FileTextOutlined />, tone: "blue" },
    { label: "已发布", value: published, hint: `占全部条目 ${publishedShare}%`, href: "/admin/content", icon: <FileDoneOutlined />, tone: "green" },
    { label: "待管理员发布", value: submitted, hint: submitted ? "等待管理员确认后发布" : "当前没有待发布内容", href: "/admin/content", icon: <FileTextOutlined />, tone: "amber" },
    { label: "授权媒体素材", value: media.data?.length || 0, hint: "图片、授权与署名记录", href: "/admin/media", icon: <PictureOutlined />, tone: "slate" },
  ];

  return (
    <div>
      <div className="admin-page-head">
        <div>
          <p>工作台总览</p>
          <h1>内容工作台</h1>
          <span>查看草稿、已发布内容与待处理修订。</span>
        </div>
      </div>

      <div className="admin-stat-grid">
        {stats.map((stat) => (
          <Link className={`admin-stat-card admin-stat-card--${stat.tone}`} href={stat.href} key={stat.label}>
            <span className="admin-stat-icon" aria-hidden="true">{stat.icon}</span>
            <span className="admin-stat-copy">
              <span className="admin-stat-label">{stat.label}</span>
              <strong>{stat.value}</strong>
              <small>{stat.hint}</small>
            </span>
            <ArrowUpOutlined className="admin-stat-arrow" aria-hidden="true" />
          </Link>
        ))}
      </div>

      <section className="admin-analytics-panel" aria-labelledby="admin-analytics-title">
        <div className="admin-analytics-head">
          <div>
            <h2 id="admin-analytics-title">访问统计</h2>
            <p>网站访问概况</p>
          </div>
          <Button
            icon={<BarChartOutlined />}
            href="https://v6.51.la/report/overview?comId=3179584"
            target="_blank"
            rel="noopener noreferrer"
          >
            更多统计
          </Button>
        </div>
        <VisitStatisticsWidget />
      </section>

      <section className="admin-panel admin-recent-panel">
        <div className="admin-panel-head">
          <div>
            <h2>最近更新的内容</h2>
            <p>展示最近 8 条记录</p>
          </div>
          <Link className="admin-panel-link" href="/admin/content">查看全部内容 <ArrowRightOutlined /></Link>
        </div>

        <div className="admin-recent-table">
          <Table<Entry>
            rowKey="id"
            loading={content.isLoading}
            dataSource={entries.slice(0, 8)}
            pagination={false}
            columns={[
              { title: "标题", dataIndex: "title", render: (value, row) => <Link className="admin-title-link" href={`/admin/content/${row.id}`}>{value}</Link> },
              { title: "栏目", dataIndex: "type", render: (value: string) => <Tag>{contentLabels[value as ContentType] || value}</Tag> },
              { title: "最新版", render: (_, row) => `v${row.revisions[0]?.version || "-"}` },
              { title: "状态", render: (_, row) => <EntryStatus entry={row} /> },
            ]}
          />
        </div>

        <div className="admin-recent-list">
          {content.isLoading && <div className="admin-empty">正在读取内容记录…</div>}
          {!content.isLoading && !entries.length && <div className="admin-empty">还没有内容记录。</div>}
          {entries.slice(0, 8).map((entry) => (
            <Link className="admin-recent-item" href={`/admin/content/${entry.id}`} key={entry.id}>
              <div>
                <strong>{entry.title}</strong>
                <span>{contentLabels[entry.type as ContentType] || entry.type} · v{entry.revisions[0]?.version || "-"}</span>
              </div>
              <EntryStatus entry={entry} />
            </Link>
          ))}
        </div>
      </section>

      {me.data?.user.role !== "EDITOR" && (
        <div className="admin-tip">
          <span className="admin-tip-icon" aria-hidden="true"><TeamOutlined /></span>
          <div>
            <b>权限提醒</b>
            <p>编辑可以保存草稿和上传授权素材；管理员可以发布、下线与配置站点；账号权限只由最高管理员调整。</p>
          </div>
        </div>
      )}
    </div>
  );
}
