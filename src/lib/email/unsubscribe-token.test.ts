import { describe, expect, it } from "vitest";

import {
  buildUnsubscribeUrl,
  createUnsubscribeToken,
  verifyUnsubscribeToken,
} from "./unsubscribe-token";

const SECRET = "test-secret-that-is-at-least-32-characters-long";
const USER_ID = "3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b";

describe("unsubscribe token", () => {
  it("round-trips a user id", () => {
    const token = createUnsubscribeToken(USER_ID, SECRET);
    expect(verifyUnsubscribeToken(token, SECRET)).toBe(USER_ID);
  });

  it("rejects tokens signed with another secret", () => {
    const token = createUnsubscribeToken(USER_ID, SECRET);
    expect(verifyUnsubscribeToken(token, `${SECRET}-other`)).toBeNull();
  });

  it("rejects a swapped user id with the original signature", () => {
    const token = createUnsubscribeToken(USER_ID, SECRET);
    const [, signature] = token.split(".");
    const otherUser = Buffer.from(
      "00000000-0000-4000-8000-000000000000",
    ).toString("base64url");
    expect(verifyUnsubscribeToken(`${otherUser}.${signature}`, SECRET)).toBeNull();
  });

  it("rejects malformed input", () => {
    expect(verifyUnsubscribeToken(null, SECRET)).toBeNull();
    expect(verifyUnsubscribeToken("", SECRET)).toBeNull();
    expect(verifyUnsubscribeToken("abc", SECRET)).toBeNull();
    expect(verifyUnsubscribeToken("a.b.c", SECRET)).toBeNull();
  });

  it("builds an absolute URL with the token", () => {
    const url = new URL(buildUnsubscribeUrl("https://app.example.com", USER_ID, SECRET));
    expect(url.pathname).toBe("/api/email/unsubscribe");
    expect(verifyUnsubscribeToken(url.searchParams.get("token"), SECRET)).toBe(USER_ID);
  });
});
