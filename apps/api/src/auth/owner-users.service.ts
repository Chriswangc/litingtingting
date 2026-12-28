import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import argon2 from "argon2";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma.service.js";
import { hashPassword } from "./auth.service.js";
import type { AuthUser } from "./auth.types.js";

const publicSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  active: true,
  mustChangePassword: true,
  createdAt: true,
} as const;

@Injectable()
export class OwnerUsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    return this.prisma.user.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        ...publicSelect,
        _count: { select: { sessions: true } },
      },
    });
  }

  async create(input: {
    email: string;
    name: string;
    role: "ADMIN" | "EDITOR";
    temporaryPassword: string;
  }) {
    try {
      return await this.prisma.user.create({
        data: {
          email: input.email,
          name: input.name,
          role: input.role,
          passwordHash: await hashPassword(input.temporaryPassword),
          mustChangePassword: true,
        },
        select: publicSelect,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException("该登录邮箱已被使用");
      }
      throw error;
    }
  }

  async update(
    id: string,
    input: {
      email?: string;
      name?: string;
      role?: "ADMIN" | "EDITOR";
      active?: boolean;
      currentPassword?: string;
    },
    actor: AuthUser,
  ) {
    const existing = await this.prisma.user.findUnique({
      where: { id },
      select: { role: true },
    });
    if (!existing) throw new NotFoundException("账号不存在");
    if (existing.role === "OWNER") {
      throw new ForbiddenException("最高管理员账号只能通过个人页面或服务器命令修改");
    }

    if (input.email) {
      const owner = await this.prisma.user.findUnique({
        where: { id: actor.id },
        select: { passwordHash: true },
      });
      if (
        !owner?.passwordHash ||
        !(await argon2.verify(owner.passwordHash, input.currentPassword || ""))
      ) {
        throw new BadRequestException("当前最高管理员密码不正确");
      }
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const target = await tx.user.findUnique({ where: { id } });
        if (!target) throw new NotFoundException("账号不存在");
        if (target.role === "OWNER") {
          throw new ForbiddenException("最高管理员账号只能通过个人页面或服务器命令修改");
        }
        const nextActive = input.active ?? target.active;
        if (
          nextActive &&
          (!(input.email ?? target.email) || !target.passwordHash)
        ) {
          throw new BadRequestException("请先设置登录邮箱并重置临时密码");
        }
        const user = await tx.user.update({
          where: { id },
          data: {
            ...(input.email ? { email: input.email } : {}),
            ...(input.name ? { name: input.name } : {}),
            ...(input.role ? { role: input.role } : {}),
            ...(input.active !== undefined ? { active: input.active } : {}),
          },
          select: publicSelect,
        });
        if (input.email || input.active === false) {
          await tx.session.deleteMany({ where: { userId: id } });
        }
        return user;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException("该登录邮箱已被使用");
      }
      throw error;
    }
  }

  async resetPassword(id: string, temporaryPassword: string) {
    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target) throw new NotFoundException("账号不存在");
    if (target.role === "OWNER") {
      throw new ForbiddenException("最高管理员密码只能通过个人页面或服务器命令重置");
    }
    const passwordHash = await hashPassword(temporaryPassword);
    return await this.prisma.$transaction(async (tx) => {
      const current = await tx.user.findUnique({
        where: { id },
        select: { role: true },
      });
      if (!current) throw new NotFoundException("账号不存在");
      if (current.role === "OWNER") {
        throw new ForbiddenException("最高管理员密码只能通过个人页面或服务器命令重置");
      }
      const updated = await tx.user.update({
        where: { id },
        data: { passwordHash, mustChangePassword: true },
        select: publicSelect,
      });
      await tx.session.deleteMany({ where: { userId: id } });
      return updated;
    });
  }

  async revokeSessions(id: string) {
    return this.prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id },
        select: { role: true },
      });
      if (!target) throw new NotFoundException("账号不存在");
      if (target.role === "OWNER") {
        throw new ForbiddenException("最高管理员会话请在个人页面修改密码或退出");
      }
      const deleted = await tx.session.deleteMany({ where: { userId: id } });
      return { deleted: deleted.count };
    });
  }
}
