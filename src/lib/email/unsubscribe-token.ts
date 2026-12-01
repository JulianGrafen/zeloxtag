import { createHmac, timingSafeEqual } from "node:crypto";

import { UNSUBSCRIBE_API_PATH } from "@/lib/email/unsubscribe-path";

/**
 * Signed, non-expiring unsubscribe tokens: `<base64url(userId)>.<base64url(hmac)>`.
 * Unsubscribe links must keep working forever (UWG §7 / DSGVO Art. 21), so
 * there is no expiry — the HMAC alone prevents opting out other users.
 */

const TOKEN_PURPOSE = "zelox-tag:unsubscribe:v1";
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export { UNSUBSCRIBE_API_PATH };

export function readUnsubscribeSecret(): string | null {
  const secret = process.env.EMAIL_UNSUBSCRIBE_SECRET?.trim() ?? "";
  return secret.length >= 32 ? secret : null;
}

function sign(userId: string, secret: string): Buffer {
  return createHmac("sha256", secret)
    .update(`${TOKEN_PURPOSE}:${userId.toLowerCase()}`)
    .digest();
}

export function createUnsubscribeToken(userId: string, secret: string): string {
  if (!UUID_RE.test(userId)) throw new Error("Invalid user id for unsubscribe token");
  const payload = Buffer.from(userId.toLowerCase(), "utf8").toString("base64url");
  return `${payload}.${sign(userId, secret).toString("base64url")}`;
}

/** Returns the user id when the token is authentic, otherwise null. */
export function verifyUnsubscribeToken(
  token: string | null | undefined,
  secret: string,
): string | null {
  if (!token || token.length > 256) return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;

  let userId: string;
  try {
    userId = Buffer.from(payload, "base64url").toString("utf8");
  } catch {
    return null;
  }
  if (!UUID_RE.test(userId)) return null;

  const expected = sign(userId, secret);
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length) return null;
  return timingSafeEqual(given, expected) ? userId.toLowerCase() : null;
}

export function buildUnsubscribeUrl(
  siteOrigin: string,
  userId: string,
  secret: string,
): string {
  const url = new URL(UNSUBSCRIBE_API_PATH, siteOrigin);
  url.searchParams.set("token", createUnsubscribeToken(userId, secret));
  return url.toString();
}
