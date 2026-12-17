import { PrismaClient, type Prisma } from "@prisma/client";
import { parseContentData } from "@liting/contracts";
import { isDeepStrictEqual } from "node:util";
import { timelineStories } from "../prisma/timeline-stories.js";

const prisma = new PrismaClient();
const note = "补充李婷成长时间轴：公开舞台与作品节点";

async function revalidateTimeline() {
  const revalidateUrl = process.env.REVALIDATE_URL;
  if (!revalidateUrl) return;

  try {
    const response = await fetch(revalidateUrl, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${process.env.REVALIDATE_SECRET || ""}`,
      },
      body: JSON.stringify({ paths: ["/", "/timeline", "/sitemap.xml"] }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      console.warn(
        `公开页面缓存刷新返回 HTTP ${response.status}；当前部署会按短周期自动刷新。`,
      );
    }
  } catch (error) {
    console.warn(
      `公开页面缓存刷新失败：${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const admin = dryRun
    ? null
    : await prisma.user.findFirst({
        where: { role: { in: ["SUPER_ADMIN", "ADMIN"] }, active: true },
        orderBy: { createdAt: "asc" },
      });
  if (!dryRun && !admin) {
    throw new Error("数据库中还没有可用管理员，无法记录导入修订");
  }

  const counts = { validated: 0, created: 0, updated: 0, unchanged: 0 };

  for (const story of timelineStories) {
    const data = parseContentData("TIMELINE", story.data);
    const year = data.year;
    const kind = data.category;
    const tags = data.tags;
    counts.validated += 1;

    if (dryRun) {
      console.log(`${data.date} | ${data.category} | ${data.title}`);
      continue;
    }

    const outcome = await prisma.$transaction(async (transaction) => {
      const existing = await transaction.contentEntry.findUnique({
        where: { type_slug: { type: "TIMELINE", slug: story.slug } },
        include: { revisions: { orderBy: { version: "desc" }, take: 1 } },
      });
      const latest = existing?.revisions[0];

      if (
        existing &&
        latest &&
        existing.publishedRevisionId === latest.id &&
        isDeepStrictEqual(latest.data, data)
      ) {
        return "unchanged" as const;
      }

      if (!existing) {
        const entry = await transaction.contentEntry.create({
          data: { type: "TIMELINE", slug: story.slug, title: data.title },
        });
        const revision = await transaction.contentRevision.create({
          data: {
            entryId: entry.id,
            version: 1,
            data: data as Prisma.InputJsonValue,
            note,
            year,
            kind,
            tags,
            submittedAt: new Date(),
            publishedAt: new Date(),
            createdById: admin!.id,
          },
        });
        await transaction.contentEntry.update({
          where: { id: entry.id },
          data: {
            publishedRevisionId: revision.id,
            publishedYear: year,
            publishedKind: kind,
            publishedTags: tags,
          },
        });
        await transaction.auditLog.create({
          data: {
            actorId: admin!.id,
            action: "content.timeline_story_import.create",
            entityType: "ContentEntry",
            entityId: entry.id,
            metadata: { slug: story.slug, date: data.date },
          },
        });
        return "created" as const;
      }

      if (latest && isDeepStrictEqual(latest.data, data)) {
        await transaction.contentEntry.update({
          where: { id: existing.id },
          data: {
            title: data.title,
            publishedRevisionId: latest.id,
            publishedYear: year,
            publishedKind: kind,
            publishedTags: tags,
            archivedAt: null,
          },
        });
        await transaction.auditLog.create({
          data: {
            actorId: admin!.id,
            action: "content.timeline_story_import.publish",
            entityType: "ContentEntry",
            entityId: existing.id,
            metadata: { slug: story.slug, date: data.date, version: latest.version },
          },
        });
        return "updated" as const;
      }

      const revision = await transaction.contentRevision.create({
        data: {
          entryId: existing.id,
          version: (latest?.version || 0) + 1,
          data: data as Prisma.InputJsonValue,
          note,
          year,
          kind,
          tags,
          submittedAt: new Date(),
          publishedAt: new Date(),
          createdById: admin!.id,
        },
      });
      await transaction.contentEntry.update({
        where: { id: existing.id },
        data: {
          title: data.title,
          publishedRevisionId: revision.id,
          publishedYear: year,
          publishedKind: kind,
          publishedTags: tags,
          archivedAt: null,
        },
      });
      await transaction.auditLog.create({
        data: {
          actorId: admin!.id,
          action: "content.timeline_story_import.update",
          entityType: "ContentEntry",
          entityId: existing.id,
          metadata: { slug: story.slug, date: data.date, version: revision.version },
        },
      });
      return "updated" as const;
    });

    counts[outcome] += 1;
  }

  if (!dryRun) await revalidateTimeline();
  console.log(
    `时间轴故事导入完成：校验 ${counts.validated} 条，新增 ${counts.created} 条，更新 ${counts.updated} 条，未变化 ${counts.unchanged} 条。`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
