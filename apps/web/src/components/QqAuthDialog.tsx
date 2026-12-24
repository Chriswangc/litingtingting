"use client";

import { QqOutlined } from "@ant-design/icons";
import { Alert, Button } from "antd";
import { useState } from "react";
import { adminFetch } from "@/lib/admin";

type QqAuthorization = {
  appId: string;
  state: string;
  redirectUri: string;
};

function authorizationUrl(config: QqAuthorization) {
  const url = new URL("https://graph.qq.com/oauth2.0/authorize");
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: config.appId,
    redirect_uri: config.redirectUri,
    state: config.state,
    scope: "get_user_info",
    display: "pc",
  }).toString();
  return url.toString();
}

export function QqAuthDialog({
  startPath = "/auth/qq/start",
  label = "使用 QQ 登录",
  disabled = false,
  block = false,
  type = "primary",
  variant = "button",
}: {
  startPath?: string;
  label?: string;
  disabled?: boolean;
  block?: boolean;
  type?: "primary" | "default";
  /** official: 登录页专用腾讯标准「QQ登录」长图标（230×48 原图，不修改图标外观） */
  variant?: "button" | "official";
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const begin = async () => {
    setError("");
    setLoading(true);
    try {
      const config = await adminFetch<QqAuthorization>(startPath, {
        method: "POST",
      });
      window.location.assign(authorizationUrl(config));
    } catch (value) {
      setError(value instanceof Error ? value.message : "暂时无法发起 QQ 登录");
      setLoading(false);
    }
  };

  return (
    <>
      {variant === "official" ? (
        <div className="qq-official-entry">
          <button
            type="button"
            className="qq-official-btn"
            aria-label="QQ登录"
            disabled={disabled || loading}
            onClick={() => void begin()}
          >
            <img
              src="/qq/Connect_logo_5.png"
              width={230}
              height={48}
              alt="QQ登录"
            />
          </button>
          {loading && (
            <span className="qq-official-status" role="status">
              正在前往 QQ 登录…
            </span>
          )}
        </div>
      ) : (
        <Button
          type={type}
          block={block}
          size="large"
          icon={<QqOutlined />}
          loading={loading}
          disabled={disabled}
          onClick={() => void begin()}
        >
          {label}
        </Button>
      )}
      {error && (
        <Alert
          className="qq-inline-error"
          type="error"
          showIcon
          title={error}
        />
      )}
    </>
  );
}
