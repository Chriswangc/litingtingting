"use client";

import { QqOutlined, ReloadOutlined } from "@ant-design/icons";
import { Alert, Button, Modal, Spin } from "antd";
import { useEffect, useRef, useState } from "react";
import { adminFetch } from "@/lib/admin";

type QqSdkConfig = { appId: string; state: string; redirectUri: string };

type QqLoginInstance = {
  show: () => void;
  destroy: () => void;
};

type QqLoginSdk = {
  init: (config: {
    appid: string;
    redirect_uri: string;
    state: string;
    element: HTMLElement;
    onMessage: (event: string, payload: unknown) => void;
    redirect_type: "parent";
    scope: string[];
  }) => QqLoginInstance;
};

declare global {
  interface Window {
    QQLogin?: QqLoginSdk;
  }
}

let sdkPromise: Promise<QqLoginSdk> | null = null;

function loadQqSdk() {
  if (window.QQLogin) return Promise.resolve(window.QQLogin);
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise<QqLoginSdk>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-qq-login-sdk="true"]');
    const script = existing || document.createElement("script");
    const loaded = () => {
      if (window.QQLogin) resolve(window.QQLogin);
      else reject(new Error("QQ 登录组件没有正确加载"));
    };
    script.addEventListener("load", loaded, { once: true });
    script.addEventListener("error", () => reject(new Error("无法加载 QQ 登录组件，请检查网络后重试")), { once: true });
    if (existing) {
      if (existing.dataset.loaded === "true") loaded();
      return;
    }
    if (!existing) {
      script.src = "https://res.connect.qq.com/jssdk/index.js";
      script.async = true;
      script.dataset.qqLoginSdk = "true";
      script.addEventListener("load", () => {
        script.dataset.loaded = "true";
      }, { once: true });
      document.head.appendChild(script);
    }
  }).catch((error) => {
    sdkPromise = null;
    throw error;
  });
  return sdkPromise;
}

function QqSdkFrame({
  config,
  onError,
}: {
  config: QqSdkConfig;
  onError: (message: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let instance: QqLoginInstance | null = null;
    loadQqSdk()
      .then((sdk) => {
        if (cancelled || !container.current) return;
        instance = sdk.init({
          appid: config.appId,
          redirect_uri: config.redirectUri,
          state: config.state,
          element: container.current,
          redirect_type: "parent",
          scope: [],
          onMessage: (event, payload) => {
            if (event === "app:page_ready") {
              setReady(true);
              return;
            }
            if (event !== "app:page_error") return;
            const reason =
              payload && typeof payload === "object" && "reason" in payload
                ? String(payload.reason)
                : "";
            onError(
              reason === "qr_load_failed"
                ? "二维码没有加载成功，请关闭后重试。"
                : "QQ 登录组件暂时不可用，请关闭后重试。",
            );
          },
        });
        instance.show();
      })
      .catch((error) => {
        if (!cancelled) onError(error instanceof Error ? error.message : "QQ 登录组件加载失败");
      });
    return () => {
      cancelled = true;
      instance?.destroy();
    };
  }, [config, onError]);

  return (
    <div className="qq-sdk-wrap">
      <div ref={container} className="qq-sdk-frame" aria-label="QQ 登录组件" />
      {!ready && <div className="qq-loading"><Spin /></div>}
    </div>
  );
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
  const [config, setConfig] = useState<QqSdkConfig | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  const begin = async () => {
    setError("");
    setLoading(true);
    try {
      setConfig(await adminFetch<QqSdkConfig>(startPath, { method: "POST" }));
    } catch (value) {
      setError(value instanceof Error ? value.message : "暂时无法发起 QQ 登录");
    } finally {
      setLoading(false);
    }
  };

  const close = () => {
    setConfig(null);
    setError("");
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
            onClick={begin}
          >
            <img src="/qq/Connect_logo_5.png" width={230} height={48} alt="QQ登录" />
          </button>
          {loading && (
            <span className="qq-official-status" role="status">
              正在准备 QQ 登录…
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
          onClick={begin}
        >
          {label}
        </Button>
      )}
      {error && !config && <Alert className="qq-inline-error" type="error" showIcon title={error} />}
      <Modal
        open={Boolean(config)}
        title="使用 QQ 验证身份"
        footer={null}
        width={440}
        centered
        destroyOnHidden
        onCancel={close}
      >
        <p className="admin-muted qq-dialog-note">可扫码，或在电脑已登录 QQ 时直接确认。授权仅用于确认同一 QQ 身份。</p>
        {error && (
          <Alert
            type="error"
            showIcon
            title={error}
            action={
              <Button
                size="small"
                icon={<ReloadOutlined />}
                onClick={() => {
                  setError("");
                  setAttempt((value) => value + 1);
                }}
              >
                重试
              </Button>
            }
          />
        )}
        {config ? (
          <QqSdkFrame key={attempt} config={config} onError={setError} />
        ) : null}
      </Modal>
    </>
  );
}
