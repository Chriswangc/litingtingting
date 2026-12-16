import type { Metadata } from "next";
import {
  supportCenterPlatformLabels,
  type SupportCenterAccount,
} from "@liting/contracts";
import {
  SupportArchiveClient,
  type SupportArchiveEntry,
} from "@/components/SupportArchiveClient";
import { getAllContent, getSupportCenter } from "@/lib/api";
import { asRecord, formatDate, text } from "@/lib/data";

export const metadata: Metadata = {
  title: "应援中心与公开账号",
  description:
    "核对应援会与李婷的公开媒体账号，并查看有来源的公告、活动与应援档案。",
};
export const revalidate = 600;

function AccountCard({ account }: { account: SupportCenterAccount }) {
  return (
    <a
      className="matrix-account"
      href={account.url}
      target="_blank"
      rel="noreferrer"
      aria-label={`${account.name}，${supportCenterPlatformLabels[account.platform]}，打开外部链接`}
    >
      <div className="matrix-account__top">
        <span className="matrix-platform">
          {supportCenterPlatformLabels[account.platform]}
        </span>
        {account.isPrimary && <b>一号链接</b>}
      </div>
      <strong>{account.name}</strong>
      {account.handle && (
        <span className="matrix-handle">{account.handle}</span>
      )}
      {account.note && <p>{account.note}</p>}
      <div className="matrix-account__foot">
        <span>核对于 {formatDate(account.checkedAt)}</span>
        <i aria-hidden="true">↗</i>
      </div>
    </a>
  );
}

export default async function SupportPage() {
  const [entries, supportCenter] = await Promise.all([
    getAllContent("support"),
    getSupportCenter(),
  ]);
  const items: SupportArchiveEntry[] = entries.map((entry) => {
    const data = asRecord(entry.data);
    return {
      id: entry.id,
      slug: entry.slug,
      title: text(data.title, entry.title),
      date: text(data.date),
      kind: text(data.kind),
      state: text(data.state),
      summary: text(data.summary),
    };
  });
  const groups = [...supportCenter.groups].sort((a, b) => {
    const order = { fanclub: 0, idol: 1 };
    return order[a.id] - order[b.id];
  });
  const entryCount = groups.reduce(
    (total, group) => total + group.accounts.length,
    0,
  );

  return (
    <>
      <section className="support-center-hero" data-enter="">
        <div className="support-center-hero__main">
          <div className="support-center-hero__copy">
            <p className="eyebrow">SUPPORT CENTER / {supportCenter.eyebrow}</p>
            <h1>{supportCenter.title}</h1>
            <p className="support-center-hero__lead">{supportCenter.lead}</p>
            <div className="support-center-hero__actions">
              <a className="btn btn--primary" href="#media-matrix">
                {supportCenter.primaryActionLabel}
                <span aria-hidden="true">↓</span>
              </a>
              <a className="link" href="#announcements">
                查看公告与活动
                <span aria-hidden="true">↘</span>
              </a>
            </div>
          </div>

          <aside className="support-check" aria-label="公开入口核对顺序">
            <div className="support-check__head">
              <span>入口核对</span>
              <b>3 步</b>
            </div>
            <ol>
              <li>
                <span>01</span>
                <div>
                  <strong>认平台</strong>
                  <p>先看账号所属平台，不通过头像或昵称判断身份。</p>
                </div>
              </li>
              <li>
                <span>02</span>
                <div>
                  <strong>对账号名</strong>
                  <p>把账号名与已发布公告里的写法逐字核对。</p>
                </div>
              </li>
              <li>
                <span>03</span>
                <div>
                  <strong>看目标链接</strong>
                  <p>确认跳转后的页面与当前入口名称一致。</p>
                </div>
              </li>
            </ol>
            <div className="support-check__foot">
              {entryCount
                ? `本页已收录 ${entryCount} 个公开入口`
                : "公开入口完成核对后列出"}
            </div>
          </aside>
        </div>
        <div className="safety-banner">
          <span>PUBLIC NOTICE / 安全提示</span>
          <p>{supportCenter.notice}</p>
        </div>
      </section>

      <section
        className="support-matrix section-pad"
        id="media-matrix"
        aria-labelledby="media-matrix-title"
      >
        <div className="section-header support-section-head">
          <div>
            <p className="eyebrow">MEDIA MATRIX / 媒体入口</p>
            <h2 id="media-matrix-title">媒体矩阵</h2>
          </div>
          <p>
            应援会与偶像分组展示。每组最多标记一个一号链接，其余账号按平台和排序展示。
          </p>
        </div>
        <div className="matrix-groups">
          {groups.map((group, groupIndex) => (
            <article className="matrix-group" key={group.id}>
              <header className="matrix-group__head">
                <span>{String(groupIndex + 1).padStart(2, "0")}</span>
                <div>
                  <h3>{group.title}</h3>
                  <p>{group.description}</p>
                </div>
                <b>
                  {group.accounts.length
                    ? `${group.accounts.length} 个入口`
                    : "尚未收录"}
                </b>
              </header>
              {group.accounts.length ? (
                <div className="matrix-account-grid">
                  {group.accounts.map((account) => (
                    <AccountCard account={account} key={account.id} />
                  ))}
                </div>
              ) : (
                <div className="matrix-empty">
                  <span>入口核对中</span>
                  <p>
                    该组公开账号尚未完成核对。平台、账号名和目标链接确认后，会在这里列出。
                  </p>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      <section
        className="support-archive section-pad"
        id="announcements"
        aria-labelledby="support-archive-title"
      >
        <div className="section-header support-section-head">
          <div>
            <p className="eyebrow">NOTICES & EVENTS / 公告档案</p>
            <h2 id="support-archive-title">公告与活动</h2>
          </div>
          <p>
            这里保存已公开发布的应援公告、活动说明与完成记录。参与前请回到原公告核对。
          </p>
        </div>
        <SupportArchiveClient items={items} />
      </section>
    </>
  );
}
