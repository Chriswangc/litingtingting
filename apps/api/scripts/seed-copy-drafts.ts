import { archivalCopyValues, copyPageIds } from "@liting/contracts";
import type { AuthUser } from "../src/auth/auth.types.js";
import { AuditService } from "../src/audit.service.js";
import { CopyService } from "../src/copy/copy.service.js";
import { PrismaService } from "../src/prisma.service.js";

const prisma = new PrismaService();

async function main() {
  if (process.argv.includes("--dry-run")) {
    for (const page of copyPageIds) {
      console.log(`\n[${page}]`);
      for (const [key, value] of Object.entries(archivalCopyValues(page))) {
        console.log(`${key}: ${value.replaceAll("\n", " / ")}`);
      }
    }
    return;
  }
  const owner = await prisma.user.findFirst({
    where: { role: "OWNER", active: true, mustChangePassword: false },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      mustChangePassword: true,
    },
  });
  if (!owner)
    throw new Error("需要一个已完成密码设置的站长账号来记录待审文案的来源");
  const service = new CopyService(prisma, new AuditService(prisma), {
    revalidate: async () => true,
  } as never);
  const created = await service.seedArchivalDrafts(owner as AuthUser);
  console.log(
    created.length
      ? `已提交待审文案：${created.join("、")}`
      : "每页都已有工作草稿或同样的待审版本，没有新增内容。",
  );
}

if (process.argv.includes("--dry-run")) {
  await main();
} else {
  try {
    await prisma.$connect();
    await main();
  } finally {
    await prisma.$disconnect();
  }
}
