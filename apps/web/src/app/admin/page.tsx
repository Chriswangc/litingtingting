"use client";

import { FileDoneOutlined, FileTextOutlined, PictureOutlined, TeamOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Card, Col, Row, Statistic, Table, Tag } from "antd";
import { adminFetch, type AdminUser } from "@/lib/admin";

type Entry = { id: string; title: string; type: string; publishedRevisionId: string | null; updatedAt: string; revisions: Array<{ version: number; submittedAt: string | null }> };

export default function AdminDashboard() {
  const content = useQuery({ queryKey: ["admin-content"], queryFn: () => adminFetch<Entry[]>("/admin/content") });
  const media = useQuery({ queryKey: ["admin-media"], queryFn: () => adminFetch<unknown[]>("/admin/media") });
  const me = useQuery({ queryKey: ["admin-me"], queryFn: () => adminFetch<{ user: AdminUser }>("/auth/me") });
  const entries = content.data || [];
  const published = entries.filter((entry) => entry.publishedRevisionId).length;
  const submitted = entries.filter((entry) => entry.revisions[0]?.submittedAt && !entry.publishedRevisionId).length;
  return (
    <div>
      <div className="admin-page-head"><div><p>OVERVIEW</p><h1>下午好，{me.data?.user.name || "编辑"}</h1><span>今天也让事实、授权与发布版本保持清楚。</span></div></div>
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} xl={6}><Card><Statistic title="全部内容" value={entries.length} prefix={<FileTextOutlined />} /></Card></Col>
        <Col xs={24} sm={12} xl={6}><Card><Statistic title="已发布" value={published} prefix={<FileDoneOutlined />} /></Card></Col>
        <Col xs={24} sm={12} xl={6}><Card><Statistic title="待管理员发布" value={submitted} prefix={<FileTextOutlined />} /></Card></Col>
        <Col xs={24} sm={12} xl={6}><Card><Statistic title="授权媒体素材" value={media.data?.length || 0} prefix={<PictureOutlined />} /></Card></Col>
      </Row>
      <Card title="最近更新的内容" className="admin-table-card" extra={<a href="/admin/content">管理全部 →</a>}>
        <Table<Entry>
          rowKey="id"
          loading={content.isLoading}
          dataSource={entries.slice(0, 8)}
          pagination={false}
          columns={[
            { title: "标题", dataIndex: "title", render: (value, row) => <a href={`/admin/content/${row.id}`}>{value}</a> },
            { title: "栏目", dataIndex: "type", render: (value) => <Tag>{value}</Tag> },
            { title: "最新版", render: (_, row) => `v${row.revisions[0]?.version || "-"}` },
            { title: "状态", render: (_, row) => row.publishedRevisionId ? <Tag color="success">已发布</Tag> : row.revisions[0]?.submittedAt ? <Tag color="processing">待发布</Tag> : <Tag>草稿</Tag> },
          ]}
        />
      </Card>
      {me.data?.user.role === "ADMIN" && <div className="admin-tip"><TeamOutlined /><div><b>权限提醒</b><p>编辑可以保存草稿和上传授权素材，但只有管理员能发布、下线、配置站点或调整账号权限。</p></div></div>}
    </div>
  );
}
