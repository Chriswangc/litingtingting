"use client";

import { useQuery } from "@tanstack/react-query";
import { Card, Table, Tag } from "antd";
import { adminFetch } from "@/lib/admin";

type Log = { id: string; action: string; entityType: string; entityId: string | null; createdAt: string; ip: string | null; actor: { name: string; email: string } | null };

export default function AuditPage() {
  const list = useQuery({ queryKey: ["admin-audit"], queryFn: () => adminFetch<Log[]>("/admin/audit") });
  return (
    <div>
      <div className="admin-page-head"><div><p>安全记录</p><h1>操作记录</h1><span>发布、下线、修改设置、创建账号与归档媒体都会留下记录。</span></div></div>
      <Card>
        <div className="admin-page-table">
          <Table<Log>
            rowKey="id"
            loading={list.isLoading}
            dataSource={list.data || []}
            pagination={{ pageSize: 20 }}
            scroll={{ x: 760 }}
            columns={[
              { title: "时间", dataIndex: "createdAt", render: (value) => new Date(value).toLocaleString("zh-CN") },
              { title: "操作者", render: (_, row) => row.actor?.name || "系统" },
              { title: "动作", dataIndex: "action", render: (action) => <Tag>{action}</Tag> },
              { title: "对象", render: (_, row) => `${row.entityType}${row.entityId ? ` · ${row.entityId}` : ""}` },
              { title: "IP", dataIndex: "ip" },
            ]}
          />
        </div>
        <div className="admin-mobile-list">
          {(list.data || []).map((log) => (
            <article className="admin-mobile-card" key={log.id}>
              <div className="admin-mobile-card-head">
                <div><strong>{log.actor?.name || "系统"}</strong><span>{new Date(log.createdAt).toLocaleString("zh-CN")}</span></div>
                <Tag>{log.action}</Tag>
              </div>
              <p>{log.entityType}{log.entityId ? ` · ${log.entityId}` : ""}</p>
              {log.ip && <small>IP {log.ip}</small>}
            </article>
          ))}
        </div>
      </Card>
    </div>
  );
}
