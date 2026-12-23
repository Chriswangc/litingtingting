"use client";

import { KeyOutlined, SafetyCertificateOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Alert, Card } from "antd";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Lulu } from "@/components/Lulu";
import { QqAuthDialog } from "@/components/QqAuthDialog";
import { adminFetch } from "@/lib/admin";

const errorMessages: Record<string, string> = {
  request: "QQ 登录请求已失效，请重新发起。",
  conflict: "该 QQ 当前不能绑定或登录，请确认账号状态后重试。",
  forbidden: "当前登录账号不能执行 QQ 绑定。",
  provider: "暂时无法向 QQ 确认身份，请稍后重试。",
  failed: "QQ 登录没有完成，请重新发起。",
};

export default function AdminLogin() {
  const [callbackError, setCallbackError] = useState("");
  const providers = useQuery({
    queryKey: ["auth-providers"],
    queryFn: () =>
      adminFetch<{ qqEnabled: boolean; passwordForSuperAdmin: boolean }>("/auth/providers"),
    retry: false,
  });

  useEffect(() => {
    const error = new URLSearchParams(window.location.search).get("qq_error");
    if (error) {
      setCallbackError(errorMessages[error] || "QQ 登录没有完成，请重新发起。");
      window.history.replaceState({}, "", "/admin/login");
    }
  }, []);

  const qqReady = Boolean(providers.data?.qqEnabled);
  return (
    <div className="admin-login">
      <section className="admin-login-art">
        <Lulu variant="walking" />
        <p>内容创作与发布后台</p>
        <h1>把每一次登场，<br />认真放进档案。</h1>
        <span>后台只向审核通过的成员开放。首次使用 QQ 登录后，请提交姓名与口袋 48 ID。</span>
      </section>
      <Card className="admin-login-card" title="运营后台登录">
        <p className="admin-muted">
          使用 QQ 确认身份。已批准的成员会直接进入后台；尚未批准的成员只能填写申请并等待超级管理员审核。
        </p>
        <div className="qq-official-block">
          <QqAuthDialog block variant="official" disabled={!qqReady} />
          <p className="qq-official-hint">使用「QQ登录」确认身份，仅审核通过的成员可进入后台。</p>
        </div>
        {callbackError && <Alert type="error" showIcon title={callbackError} />}
        {providers.isError && (
          <Alert type="error" showIcon title="暂时无法确认 QQ 登录是否可用，请检查后台服务后重试。" />
        )}
        {providers.data && !qqReady && (
          <Alert
            type="info"
            showIcon
            icon={<SafetyCertificateOutlined />}
            title="QQ 登录暂未开放"
            description="当前尚未完成 QQ 互联应用配置。审核通过的超级管理员仍可使用独立密码入口维护后台。"
          />
        )}
        <div className="admin-login-alternative">
          <span>仅限超级管理员</span>
          <Link href="/admin/super-login">
            <KeyOutlined /> 使用账号密码
          </Link>
        </div>
      </Card>
    </div>
  );
}
