export const ABSOLUTE_SESSION_TTL_MS = 72 * 60 * 60 * 1000;
export const APPLICATION_SESSION_TTL_MS = 30 * 60 * 1000;
export const QQ_FLOW_TTL_MS = 10 * 60 * 1000;

export function sessionExpiresAt(issuedAt: Date) {
  return new Date(issuedAt.getTime() + ABSOLUTE_SESSION_TTL_MS);
}

export function isSessionAlive(
  session: { createdAt: Date; expiresAt: Date },
  now = new Date(),
) {
  const absoluteDeadline = sessionExpiresAt(session.createdAt);
  return session.expiresAt > now && absoluteDeadline > now;
}

export function canUsePasswordLogin(user: {
  role: string;
  active: boolean;
  passwordHash: string | null;
}) {
  return user.active && user.role === "SUPER_ADMIN" && Boolean(user.passwordHash);
}
