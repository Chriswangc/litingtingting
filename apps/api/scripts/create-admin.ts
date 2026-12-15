import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/auth/auth.service.js";

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
const name = process.env.ADMIN_NAME?.trim() || "站长";
if (!email || !password || password.length < 12) {
  console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters) to create the first administrator.");
  process.exit(1);
}
const prisma = new PrismaClient();
try {
  const user = await prisma.user.upsert({
    where: { email },
    update: { name, passwordHash: await hashPassword(password), active: true, role: "ADMIN" },
    create: { email, name, passwordHash: await hashPassword(password), role: "ADMIN" },
    select: { id: true, email: true, name: true, role: true },
  });
  console.log(`Administrator ready: ${user.email} (${user.id})`);
} finally {
  await prisma.$disconnect();
}
