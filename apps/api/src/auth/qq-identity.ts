export type QqIdentity = {
  appId: string;
  openId: string;
};

function parseJsonOrJsonp(value: string) {
  const trimmed = value.trim();
  if (trimmed.startsWith("callback(") && trimmed.endsWith(");")) {
    return JSON.parse(trimmed.slice("callback(".length, -2));
  }
  return JSON.parse(trimmed);
}

export function parseQqIdentity(responseText: string, expectedAppId: string): QqIdentity {
  const value = parseJsonOrJsonp(responseText) as {
    client_id?: unknown;
    openid?: unknown;
    error?: unknown;
  };
  if (value.error) throw new Error("QQ 身份授权失败");
  if (value.client_id !== expectedAppId || typeof value.openid !== "string" || !value.openid.trim()) {
    throw new Error("QQ 返回的身份与应用不匹配");
  }
  return { appId: expectedAppId, openId: value.openid };
}

export function parseQqAccessToken(responseText: string) {
  let value: unknown;
  try {
    value = JSON.parse(responseText);
  } catch {
    const params = new URLSearchParams(responseText);
    const token = params.get("access_token");
    if (!token) throw new Error("QQ 未返回访问凭据");
    return token;
  }
  const record = value as { access_token?: unknown; error?: unknown };
  if (record.error || typeof record.access_token !== "string" || !record.access_token) {
    throw new Error("QQ 未返回访问凭据");
  }
  return record.access_token;
}
