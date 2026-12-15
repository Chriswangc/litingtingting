import Link from "next/link";
import { getHome } from "@/lib/api";
import { asRecord, formatDate, itemHref, list, text } from "@/lib/data";
import { Arrow, Icon } from "@/components/ArchiveArt";
import { Lulu } from "@/components/Lulu";
import { findMedia } from "@/lib/media";
import { MediaImage } from "@/components/MediaImage";

export const revalidate = 60;

const chapters = [
  ["time", "成长时间轴", "从二十三期生到 Team SII", "/timeline"],
  ["stage", "公演与舞台", "查找公演、曲目和演出日期", "/stages"],
  ["gallery", "图库", "翻看演出返图、活动照和饭绘", "/gallery"],
  ["video", "视频索引", "从歌名找到 B 站舞台视频", "/videos"],
  ["words", "她说", "回看语录、资料摘要与出处", "/quotes"],
  ["book", "入坑指南", "第一次认识听听，从这里开始", "/guide"],
] as const;

export default async function HomePage() {
  const home = await getHome();
  const profile = home.profile ? asRecord(home.profile.data) : {};
  const portrait = home.profile && findMedia(home.profile, text(profile.portraitMediaId));
  const topic = home.activeTopic;
  const topicData = topic ? asRecord(topic.data) : null;
  const stage = home.stages[0];
  const stageData = stage ? asRecord(stage.data) : null;
  const quote = home.quotes[0];
  const quoteData = quote ? asRecord(quote.data) : null;
  const dates = [
    ["cake", "生日", "Birthday", text(profile.birthDate, "2004-02-08")],
    ["star", "出道", "Debut", text(profile.debutDate, "2025-09-23")],
    ["flag", "升格", "Team SII", text(profile.promotedDate, "2026-02-08")],
  ] as const;

  return (
    <>
      <section className="hero home-hero" data-enter="" aria-labelledby="hero-h">
        <div className="wrap">
          <div className="hero-spread">
            <div className="hero-text">
              <p className="team"><i aria-hidden="true" />SNH48 <span /> Team SII</p>
              <h1 id="hero-h" data-enter-whole="">李婷 <span lang="en">Li Ting</span></h1>
              <p className="hero__lead">听听，SNH48 二十三期生。</p>
              <p className="hero-summary">一份由粉丝整理的个人档案，<br />记录她从初次登场到今天的舞台与成长。</p>
              <div className="btn-row">
                <Link className="btn btn--primary" href="#profile-number">认识听听 <Arrow /></Link>
                <Link className="btn btn--secondary" href="/stages"><Icon name="stage" /> 查看舞台</Link>
              </div>
            </div>
            <img className="hero__art" src="/lulu.svg" width="760" height="640" fetchPriority="high" alt="本站吉祥物噜噜戴着蓝色耳机，坐在云端的黑胶唱片上" />
          </div>
          <div className="ticket">
            <dl>
              {dates.map(([icon, label, english, date]) => (
                <div key={icon}>
                  <dt><Icon name={icon} />{label} <span>{english}</span></dt>
                  <dd><time dateTime={date}>{date.replaceAll("-", ".")}</time></dd>
                </div>
              ))}
            </dl>
            <div className="ticket-stub" aria-hidden="true">
              <i />
              <span>LI TING · 23RD GEN</span>
            </div>
          </div>
        </div>
      </section>

      <section className="home-section profile-number" id="profile-number" data-moment="word-highlight">
        <div className="wrap split">
          <div>
            <h2>听听的个人档案</h2>
            <p className="mo-wh__text">
              {text(profile.intro, "听听是 SNH48 Team SII 成员。").split(/(?<=[，。])/).map((part, index) => <span key={index}>{part}</span>)}
            </p>
            <dl className="fact-line">
              {[
                ["昵称", text(profile.nickname, "听听")],
                ["队伍", "Team SII"],
                ["特长", list(profile.specialties).join("、") || "跳舞"],
                ["兴趣", list(profile.interests).join("、")],
              ].map(([key, value]) => value && <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}
            </dl>
            <Link className="link" href="/about">完整人物档案 <Arrow /></Link>
          </div>
          <div className="portrait">
            {home.profile && portrait?.derivatives.length ? (
              <MediaImage item={home.profile} mediaId={portrait.id} />
            ) : (
              <div className="portrait-art"><Lulu /></div>
            )}
            {quoteData && (
              <figure>
                <blockquote>{text(quoteData.text)}</blockquote>
                <figcaption>
                  <span>{text(quoteData.context)} · {formatDate(text(quoteData.date))}</span>
                  <Link className="m-link" href="/quotes">更多记录</Link>
                </figcaption>
              </figure>
            )}
          </div>
        </div>
      </section>

      <section className="home-section" id="directory">
        <div className="wrap">
          <h2>档案目录</h2>
          <div className="chapter-cards">
            {chapters.map(([icon, title, copy, href]) => (
              <Link href={href} className="card chapter-card" key={href}>
                <Icon name={icon} />
                <h3>{title}</h3>
                <p>{copy}</p>
                <Arrow />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {home.timeline.length > 0 && (
        <section className="home-section timeline-home" id="timeline">
          <div className="wrap">
            <header className="section-header">
              <h2>成长时间轴</h2>
              <Link className="link" href="/timeline">完整时间轴 <Arrow /></Link>
            </header>
            <div className="home-timeline">
              {home.timeline.map((entry) => {
                const data = asRecord(entry.data);
                return (
                  <article key={entry.id}>
                    <time>{formatDate(text(data.date))}</time>
                    <span>{text(data.category)}</span>
                    <div><h3>{text(data.title, entry.title)}</h3><p>{text(data.summary)}</p></div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {stage && stageData && (
        <section className="home-section stage-spotlight" id="stage">
          <div className="wrap split">
            <div>
              <h2>{stage.title}</h2>
              <time>{formatDate(text(stageData.date))}</time>
              <p className="large-copy">{text(stageData.summary)}</p>
              <dl className="fact-line">
                <div><dt>公演</dt><dd>{text(stageData.production, "舞台档案")}</dd></div>
                <div><dt>歌曲</dt><dd>{list(stageData.songs).join(" / ") || "曲目待核对"}</dd></div>
              </dl>
              <Link className="btn btn--primary" href={itemHref(stage)}>查看舞台记录 <Arrow /></Link>
            </div>
            <div className="stage-visual">
              <MediaImage item={stage} mediaId={text(stageData.coverMediaId)} />
            </div>
          </div>
        </section>
      )}

      {topic && topicData && (
        <section className="home-section memory-topic" id="topic">
          <div className="wrap split">
            <div>
              <h2>{text(topicData.headline)}</h2>
              <p className="topic-date">{text(topicData.kind)} · {formatDate(text(topicData.date))}</p>
              <p className="large-copy">{text(topicData.intro)}</p>
              <Link className="btn btn--primary" href={itemHref(topic)}>进入纪念专题 <Arrow /></Link>
            </div>
            <ol className="topic-mini-line">
              {list(topicData.milestone).map((entry) => {
                const milestone = entry as Record<string, unknown>;
                return (
                  <li key={text(milestone.date) + text(milestone.title)}>
                    <time>{formatDate(text(milestone.date))}</time>
                    <h3>{text(milestone.title)}</h3>
                    <p>{text(milestone.text)}</p>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>
      )}
    </>
  );
}
