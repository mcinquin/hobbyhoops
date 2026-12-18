import { describe, expect, it } from "vitest";
import {
  createShareLinkId,
  createShareToken,
  hashShareToken,
  isShareTokenFormat,
} from "./share-link-token";

describe("share link tokens", () => {
  it("creates unique 43-character base64url tokens", () => {
    const tokens = new Set(Array.from({ length: 50 }, () => createShareToken()));
    expect(tokens.size).toBe(50);
    for (const token of tokens) expect(isShareTokenFormat(token)).toBe(true);
  });

  it("rejects malformed tokens before any lookup", () => {
    expect(isShareTokenFormat("")).toBe(false);
    expect(isShareTokenFormat("short")).toBe(false);
    expect(isShareTokenFormat(`${"a".repeat(42)}/`)).toBe(false);
    expect(isShareTokenFormat("a".repeat(44))).toBe(false);
  });

  it("hashes with SHA-256 (hex), never returning the token", () => {
    const token = createShareToken();
    const hash = hashShareToken(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(hashShareToken(token));
    expect(hash).not.toContain(token);
  });

  it("creates 12-character management ids", () => {
    expect(createShareLinkId()).toMatch(/^[A-Za-z0-9_-]{12}$/);
  });
});
