import { BadRequestException, Injectable } from "@nestjs/common";
import argon2 from "argon2";
import { PrismaService } from "../prisma.service.js";
import { hashPassword } from "./auth.service.js";
import { toAuthUser, type AuthUser } from "./auth.types.js";
import { issueSession } from "./session.js";

@Injectable()
export class AccountService {
  constructor(private readonly prisma: PrismaService) {}

  async updateName(userId: string, name: string): Promise<AuthUser> {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { name },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        mustChangePassword: true,
      },
    });
    return toAuthUser(user);
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (
      !user ||
      !user.active ||
      !user.email ||
      !user.passwordHash ||
      !(await argon2.verify(user.passwordHash, currentPassword))
    ) {
      throw new BadRequestException("当前密码不正确");
    }
    if (await argon2.verify(user.passwordHash, newPassword)) {
      throw new BadRequestException("新密码不能与当前密码相同");
    }

    const passwordHash = await hashPassword(newPassword);
    const result = await this.prisma.$transaction(async (tx) => {
      const account = await tx.user.update({
        where: { id: userId },
        data: { passwordHash, mustChangePassword: false },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          mustChangePassword: true,
        },
      });
      await tx.session.deleteMany({ where: { userId } });
      const session = await issueSession(
        (data) => tx.session.create({ data }),
        userId,
      );
      return { account, ...session };
    });
    return {
      token: result.token,
      expiresAt: result.expiresAt,
      user: toAuthUser(result.account),
    };
  }
}
