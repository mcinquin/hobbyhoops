import "server-only";

import { createHash, randomBytes } from "node:crypto";

/** 32 random bytes in base64url: 43 characters. */
const TOKEN_REGEX = /^[A-Za-z0-9_-]{43}$/;

/** New unguessable link token (shown once to the owner, never stored). */
export function createShareToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Short random id used to manage a link (list, revoke); not a secret. */
export function createShareLinkId(): string {
  return randomBytes(9).toString("base64url");
}

/** SHA-256 of a token (hex), the only form stored in the database. */
export function hashShareToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Whether a string has the shape of a link token (checked before any database access). */
export function isShareTokenFormat(value: string): boolean {
  return TOKEN_REGEX.test(value);
}
