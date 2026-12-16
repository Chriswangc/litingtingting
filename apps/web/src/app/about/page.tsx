import type { Metadata } from "next";
import { getList } from "@/lib/api";
import { asRecord, formatDate, list, number, text } from "@/lib/data";
import { Portrait } from "@/components/Portrait";
import { MediaImage } from "@/components/MediaImage";
import { PageIntro } from "@/components/PageIntro";

export const metadata: Metadata = {
  title: "人物档案",
  description:
    "认识 SNH48 Team SII 成员李婷（听听）：基础资料、成长坐标与舞台方向。",
};

export const revalidate = 600;

export default async function AboutPage() {
  const { items } = await getList("profile");
  const profile = items[0];
  const data = profile ? asRecord(profile.data) : {};
  return (
    <>
      <PageIntro
        photo="rose"
        index="01"
        eyebrow="ABOUT TING / 人物档案"
        title={
          <>
            听听，
            <br />
            把喜欢跳成光。
          </>
        }
        lead="2004 年出生的水瓶座女孩，来自江西上饶。从 SNH48 二十三期生到 Team SII，她把“擅长跳舞”写进每一次自我介绍。"
        accent="lemon"
      />
      {!profile ? (
        <div className="empty-state">人物档案正在整理。</div>
      ) : (
        <>
          <section className="about-spread section-pad">
            <div className="about-poster tone-sky">
              <MediaImage
                item={profile}
                mediaId={String(data.portraitMediaId || "")}
                fallback={<Portrait name="knit" />}
              />
            </div>
            <div className="about-copy">
              <p className="eyebrow">PROFILE / 01</p>
              <h2>
                {text(data.nameZh, "李婷")}{" "}
                <small>{text(data.nameEn, "LI TING")}</small>
              </h2>
              <p className="large-copy">{text(data.intro)}</p>
              <div className="profile-table">
                {[
                  ["昵称", text(data.nickname)],
                  ["生日", formatDate(text(data.birthDate))],
                  ["出生地", text(data.birthplace)],
                  ["星座", text(data.zodiac)],
                  ["身高", `${number(data.heightCm)} cm`],
                  ["特长", list(data.specialties).join(" / ")],
                  ["兴趣", list(data.interests).join(" / ")],
                ].map(([label, value]) => (
                  <div key={label}>
                    <span>{label}</span>
                    <strong>{value}</strong>
                  </div>
                ))}
              </div>
            </div>
          </section>
          <section className="identity-dates section-pad">
            <article className="identity-date identity-date--debut">
              <span>01 / DEBUT</span>
              <strong>{text(data.debutDate).slice(5).replace("-", ".")}</strong>
              <h2>
                二十三期生
                <br />
                正式出道
              </h2>
              <p>2025 年。名字从这一天开始被更多人记住。</p>
            </article>
            <article className="identity-date identity-date--promotion">
              <span>02 / TEAM SII</span>
              <strong>
                {text(data.promotedDate).slice(5).replace("-", ".")}
              </strong>
              <h2>
                升格加入
                <br />
                Team SII
              </h2>
              <p>生日与升格重合，成长有了新的队伍坐标。</p>
            </article>
            <div className="identity-photo">
              <Portrait
                name="microphone"
                sizes="(max-width: 680px) 64vw, 280px"
              />
              <p>
                “菜园里新长出来的一颗星。”
                <small>—— 本站视觉寄语，非成员语录</small>
              </p>
            </div>
          </section>
          <section className="source-note section-pad">
            <span>资料来源</span>
            <p>
              {text(
                data.sourceNote,
                "公开成员信息由站长提供，具体公告链接持续核对。",
              )}
            </p>
            <a
              href={text(data.sourceUrl, "https://www.snh48.com/")}
              target="_blank"
              rel="noreferrer"
            >
              查看官方来源 ↗
            </a>
          </section>
        </>
      )}
    </>
  );
}
