"use client";

import { CopyOutlined } from "@ant-design/icons";
import {
  supportCenterPlatformLabels,
  type SupportCenterAccount,
} from "@liting/contracts";
import { useRef, useState } from "react";

const platformIcons = {
  QQ_GROUP: "/platform-icons/qq.jpg",
  WEIBO: "/platform-icons/weibo.jpg",
  DOUYIN: "/platform-icons/douyin.jpg",
  BILIBILI: "/platform-icons/bilibili.jpg",
} as const;

function checkedDate(value: string) {
  return value.replaceAll("-", ".");
}

function AccountTop({ account }: { account: SupportCenterAccount }) {
  const icon =
    account.platform in platformIcons
      ? platformIcons[account.platform as keyof typeof platformIcons]
      : null;

  return (
    <div className="matrix-account__top">
      <div className="matrix-platform">
        {icon && (
          <img
            className="matrix-platform-icon"
            src={icon}
            alt=""
            width={30}
            height={30}
            loading="lazy"
            decoding="async"
          />
        )}
        <span>{supportCenterPlatformLabels[account.platform]}</span>
      </div>
      {account.isPrimary && <b>一号链接</b>}
    </div>
  );
}

export function SupportAccountCard({
  account,
}: {
  account: SupportCenterAccount;
}) {
  const [copyStatus, setCopyStatus] = useState<
    "idle" | "copied" | "failed"
  >("idle");
  const numberRef = useRef<HTMLElement>(null);

  if (account.platform === "QQ_GROUP") {
    const statusId = `qq-copy-status-${account.id}`;
    const copyGroupNumber = async () => {
      const value =
        numberRef.current?.textContent?.trim() || account.handle.trim();
      try {
        if (!navigator.clipboard?.writeText) throw new Error("clipboard");
        await navigator.clipboard.writeText(value);
        setCopyStatus("copied");
      } catch {
        if (numberRef.current && window.getSelection) {
          const range = document.createRange();
          range.selectNodeContents(numberRef.current);
          const selection = window.getSelection();
          selection?.removeAllRanges();
          selection?.addRange(range);
        }
        setCopyStatus("failed");
      }
    };

    return (
      <article
        className={`matrix-account matrix-account--qq${
          account.isPrimary ? " matrix-account--primary" : ""
        }`}
      >
        <AccountTop account={account} />
        <strong className="matrix-account__name">{account.name}</strong>
        {account.note && <p>{account.note}</p>}
        <div className="matrix-qq-copy">
          <code ref={numberRef}>{account.handle}</code>
          <button
            className="matrix-copy-button"
            type="button"
            aria-describedby={statusId}
            aria-label={`复制 QQ 群号 ${account.handle}`}
            onClick={() => void copyGroupNumber()}
          >
            <CopyOutlined aria-hidden="true" />
            {copyStatus === "copied" ? "再次复制" : "复制群号"}
          </button>
        </div>
        <div className="matrix-account__foot">
          <span>核对于 {checkedDate(account.checkedAt)}</span>
          <span
            className={`matrix-copy-status is-${copyStatus}`}
            id={statusId}
            role="status"
            aria-live="polite"
          >
            {copyStatus === "copied"
              ? "已复制群号"
              : copyStatus === "failed"
                ? "复制失败，请长按群号复制"
                : ""}
          </span>
        </div>
      </article>
    );
  }

  if (!account.url) return null;
  const platform = supportCenterPlatformLabels[account.platform];
  return (
    <a
      className={`matrix-account matrix-account--link${
        account.isPrimary ? " matrix-account--primary" : ""
      }`}
      href={account.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${account.name}，${platform}，打开外部链接`}
    >
      <AccountTop account={account} />
      <strong className="matrix-account__name">{account.name}</strong>
      {account.handle && (
        <span className="matrix-handle">{account.handle}</span>
      )}
      {account.note && <p>{account.note}</p>}
      <div className="matrix-account__foot">
        <span>核对于 {checkedDate(account.checkedAt)}</span>
        <span className="matrix-account__action">
          打开{platform}
          <i aria-hidden="true">↗</i>
        </span>
      </div>
    </a>
  );
}
