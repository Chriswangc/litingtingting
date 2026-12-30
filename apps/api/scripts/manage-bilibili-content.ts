import { PrismaClient } from "@prisma/client";
import { parseContentData } from "@liting/contracts";
import {
  managedSlugsForBvid,
  managedTypeForSlug,
  planManagedAction,
  type ManagedOperation,
} from "../src/content/bilibili-managed.js";

const prisma = new PrismaClient();
const bvidPattern = /^BV[1-9A-HJ-NP-Za-km-z]{10}$/;

type ParsedArgs = {
  help: boolean;
  apply: boolean;
  operation?: ManagedOperation;
  targets: string[];
};

function parseArgs(argv: string[]): ParsedArgs {
  const parsed: ParsedArgs = { help: false, apply: false, targets: [] };
  for (const argument of argv) {
    if (argument === "--") continue;
    if (argument === "--help" || argument === "-h") parsed.help = true;
    else if (argument === "--apply") parsed.apply = true;
    else if (argument.startsWith("-")) throw new Error(`未知参数：${argument}`);
    else if (
      argument === "unpublish" ||
      argument === "archive" ||
      argument === "restore"
    ) {
      if (parsed.operation) throw new Error("一次只能执行一个操作");
      parsed.operation = argument;
    } else {
      parsed.targets.push(argument);
    }
  }
  if (!parsed.help) {
    if (!parsed.operation)
      throw new Error("请指定操作：unpublish、archive 或 restore");
    if (!parsed.targets.length)
      throw new Error("请提供受管条目的 slug 或 BV 号");
  }
  return parsed;
}

function helpText() {
  return `李婷站 B 站受管内容管理

用法：
  pnpm --filter @liting/api bilibili:manage -- unpublish <slug|BV号...> [--apply]
  pnpm --filter @liting/api bilibili:manage -- archive <slug|BV号...> [--apply]
  pnpm --filter @liting/api bilibili:manage -- restore <slug|BV号...> [--apply]

默认只展示计划，不写数据库；确认后使用 --apply。
只接受 bilibili-focus-*、bilibili-live-*、bilibili-clip-* 受管条目。
restore 只重新发布已有的历史发布修订，不修改人工录入的其他内容。
unpublish 和 archive 需在用户明确确认后执行；不提供永久删除。`;
}

async function resolveEntry(target: string) {
  if (managedTypeForSlug(target)) {
    const type = managedTypeForSlug(target)!;
    const entry = await prisma.contentEntry.findUnique({
      where: { type_slug: { type, slug: target } },
      include: { revisions: { orderBy: { version: "desc" } } },
    });
    if (!entry) throw new Error(`找不到受管条目：${target}`);
    return entry;
  }
  if (!bvidPattern.test(target.trim())) {
    throw new Error(`只接受受管 slug 或 BV 号，拒绝处理：${target}`);
  }
  const candidates = managedSlugsForBvid(target.trim());
  const entries = await prisma.contentEntry.findMany({
    where: {
      OR: candidates.map((candidate) => ({
        type: candidate.type,
        slug: candidate.slug,
      })),
    },
    include: { revisions: { orderBy: { version: "desc" } } },
  });
  if (!entries.length) throw new Error(`找不到 BV ${target} 对应的受管条目`);
  if (entries.length > 1) {
    throw new Error(
      `BV ${target} 同时对应多个受管条目：${entries.map((entry) => entry.slug).join("、")}；请改用明确 slug`,
    );
  }
  return entries[0]!;
}

function pathsForEntry(entry: { type: "STAGE" | "VIDEO"; slug: string }) {
  return entry.type === "STAGE"
    ? ["/", "/stages", `/stages/${entry.slug}`, "/sitemap.xml"]
    : ["/", "/videos", `/videos/${entry.slug}`, "/sitemap.xml"];
}

async function revalidate(paths: string[]) {
  const url = process.env.REVALIDATE_URL;
  if (!url) return { ok: true, message: "未配置缓存刷新地址，跳过主动刷新" };
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${process.env.REVALIDATE_SECRET || ""}`,
      },
      body: JSON.stringify({ paths }),
      signal: AbortSignal.timeout(5000),
    });
    return response.ok
      ? { ok: true, message: `缓存刷新成功（${paths.length} 个路径）` }
      : { ok: false, message: `缓存刷新返回 HTTP ${response.status}` };
  } catch (error) {
    return {
      ok: false,
      message: `缓存刷新失败：${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(helpText());
    return;
  }
  const operation = args.operation!;
  const now = new Date();
  const records = [];
  for (const target of args.targets) {
    const entry = await resolveEntry(target);
    const type = managedTypeForSlug(entry.slug);
    if (type !== "STAGE" && type !== "VIDEO") {
      throw new Error(`条目 ${entry.slug} 不是受管内容`);
    }
    const plan = planManagedAction(
      {
        id: entry.id,
        type,
        slug: entry.slug,
        archivedAt: entry.archivedAt,
        publishedRevisionId: entry.publishedRevisionId,
        revisions: entry.revisions,
      },
      operation,
      now,
    );
    if (plan.status === "update" && plan.revisionId) {
      const revision = entry.revisions.find(
        (item) => item.id === plan.revisionId,
      );
      if (!revision) throw new Error(`${entry.slug} 找不到待恢复的修订`);
      parseContentData(type, revision.data);
    }
    records.push({ entry, plan });
  }

  for (const { entry, plan } of records) {
    const detail =
      plan.status === "update"
        ? plan.revisionId
          ? `恢复修订 ${plan.revisionId}`
          : "更新发布状态"
        : plan.reason;
    console.log(
      `${args.apply ? "执行" : "计划"} | ${operation} | ${entry.type} ${entry.slug} | ${entry.title} | ${plan.status} | ${detail}`,
    );
  }
  if (records.some(({ plan }) => plan.status === "error")) {
    process.exitCode = 1;
    if (args.apply) console.error("存在无法执行的条目，本次不写入任何数据。");
    return;
  }
  const mutations = records.filter(
    (
      record,
    ): record is typeof record & {
      plan: Extract<typeof record.plan, { status: "update" }>;
    } => record.plan.status === "update",
  );
  if (!args.apply) {
    console.log(
      `试运行完成：将更新 ${mutations.length} 条，无变化 ${records.length - mutations.length} 条。`,
    );
    return;
  }
  if (!mutations.length) {
    console.log("没有需要变更的条目。");
    return;
  }
  const admin = await prisma.user.findFirst({
    where: { role: { in: ["OWNER", "ADMIN"] }, active: true },
    orderBy: { createdAt: "asc" },
  });
  if (!admin) throw new Error("数据库中还没有可用管理员，无法记录管理操作");

  await prisma.$transaction(async (transaction) => {
    for (const { entry, plan } of mutations) {
      await transaction.contentEntry.update({
        where: { id: entry.id },
        data: plan.data,
      });
      await transaction.auditLog.create({
        data: {
          actorId: admin.id,
          action: `content.bilibili_managed.${operation}`,
          entityType: "ContentEntry",
          entityId: entry.id,
          metadata: {
            type: entry.type,
            slug: entry.slug,
            operation,
            revisionId: plan.revisionId ?? null,
          },
        },
      });
    }
  });

  const paths = [
    ...new Set(
      mutations.flatMap(({ entry }) =>
        pathsForEntry({
          type: entry.type as "STAGE" | "VIDEO",
          slug: entry.slug,
        }),
      ),
    ),
  ];
  const status = await revalidate(paths);
  console.log(status.message);
  const labels: Record<ManagedOperation, string> = {
    unpublish: "下架",
    archive: "归档",
    restore: "恢复",
  };
  console.log(
    `执行完成：${labels[operation]} ${mutations.length} 条，无变化 ${records.length - mutations.length} 条。`,
  );
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
