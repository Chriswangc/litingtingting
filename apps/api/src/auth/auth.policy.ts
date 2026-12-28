export const ABSOLUTE_SESSION_TTL_MS = 15 * 24 * 60 * 60 * 1000;
export const ABSOLUTE_SESSION_TTL_SECONDS = Math.floor(
  ABSOLUTE_SESSION_TTL_MS / 1000,
);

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
  email: string | null;
  passwordHash: string | null;
}) {
  return user.active && Boolean(user.email) && Boolean(user.passwordHash);
}
