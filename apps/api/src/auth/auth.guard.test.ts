import test from "node:test";
import assert from "node:assert/strict";
import { AuthGuard, SESSION_COOKIE } from "./auth.guard.js";
import { ALLOW_TEMPORARY_PASSWORD_SESSION_KEY } from "./auth.decorators.js";

function context() {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ cookies: { [SESSION_COOKIE]: "session-token" } }),
    }),
    getHandler: () => ({}),
    getClass: () => ({}),
  };
}

test("a temporary-password session is rejected outside the password-change endpoints", async () => {
  const auth = {
    authenticate: async () => ({
      id: "user-id",
      email: "user@example.com",
      name: "王五",
      role: "ADMIN",
      mustChangePassword: true,
    }),
  };
  const reflector = {
    getAllAndOverride: (key: string) =>
      key === ALLOW_TEMPORARY_PASSWORD_SESSION_KEY ? false : undefined,
  };
  const guard = new AuthGuard(reflector as never, auth as never);

  await assert.rejects(() => guard.canActivate(context() as never), /请先修改临时密码/);
});

test("the password-change endpoint can authenticate a temporary-password session", async () => {
  const auth = {
    authenticate: async () => ({
      id: "user-id",
      email: "user@example.com",
      name: "王五",
      role: "ADMIN",
      mustChangePassword: true,
    }),
  };
  const reflector = {
    getAllAndOverride: (key: string) =>
      key === ALLOW_TEMPORARY_PASSWORD_SESSION_KEY ? true : undefined,
  };
  const guard = new AuthGuard(reflector as never, auth as never);

  assert.equal(await guard.canActivate(context() as never), true);
});
