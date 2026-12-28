import { PrismaClient } from "@prisma/client";
import { hashPassword } from "./auth/auth.service.js";

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const userId = process.env.ADMIN_USER_ID?.trim();
const password = process.env.ADMIN_PASSWORD;
const name = process.env.ADMIN_NAME?.trim() || "站长";
if ((!email && !userId) || !password || password.length < 12) {
  console.error(
    "Set ADMIN_EMAIL or ADMIN_USER_ID, plus ADMIN_PASSWORD (at least 12 characters), to create or recover the owner account.",
  );
  process.exit(1);
}

const prisma = new PrismaClient();
try {
  const credentials = {
    passwordHash: await hashPassword(password),
    active: true,
    role: "OWNER" as const,
    mustChangePassword: false,
  };
  const currentOwner = await prisma.user.findFirst({
    where: { role: "OWNER" },
    select: { id: true, email: true },
  });
  if (
    currentOwner &&
    (userId
      ? currentOwner.id !== userId
      : currentOwner.email?.toLowerCase() !== email)
  ) {
    throw new Error(
      `An owner already exists (${currentOwner.id}). Use ADMIN_USER_ID to recover that account.`,
    );
  }
  const user = userId
    ? await prisma.user
        .update({
          where: { id: userId },
          data: {
            ...credentials,
            ...(email ? { email } : {}),
            ...(process.env.ADMIN_NAME?.trim() ? { name } : {}),
          },
          select: { id: true, email: true, name: true, role: true },
        })
        .catch((error) => {
          if (error?.code === "P2025") {
            throw new Error("ADMIN_USER_ID does not match an existing account");
          }
          throw error;
        })
    : await prisma.user.upsert({
        where: { email: email! },
        update: {
          ...credentials,
          ...(process.env.ADMIN_NAME?.trim() ? { name } : {}),
        },
        create: { email: email!, name, ...credentials },
        select: { id: true, email: true, name: true, role: true },
      });
  await prisma.session.deleteMany({ where: { userId: user.id } });
  console.log(`Owner ready: ${user.email} (${user.id})`);
} finally {
  await prisma.$disconnect();
}
