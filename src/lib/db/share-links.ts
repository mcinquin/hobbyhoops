/** Public sale links (`share_links`). */
import "server-only";

import type { ShareLink } from "../share-links";
import { getDb } from "./connection";

const SHARE_LINK_COLUMNS =
  "id, title, filters, created_at, expires_at, revoked_at, last_viewed_at, view_count";

function rowToShareLink(row: Record<string, unknown>): ShareLink {
  return {
    id: String(row.id),
    title: String(row.title ?? ""),
    filters: String(row.filters ?? ""),
    createdAt: Number(row.created_at),
    expiresAt: Number(row.expires_at),
    revokedAt: row.revoked_at == null ? null : Number(row.revoked_at),
    lastViewedAt: row.last_viewed_at == null ? null : Number(row.last_viewed_at),
    viewCount: Number(row.view_count ?? 0),
  };
}

/** Stores a new link (by token hash) and returns it. */
export function insertShareLink(input: {
  id: string;
  tokenHash: string;
  title: string;
  filters: string;
  createdAt: number;
  expiresAt: number;
}): ShareLink {
  getDb()
    .prepare(
      `INSERT INTO share_links (id, token_hash, title, filters, created_at, expires_at)
       VALUES (@id, @tokenHash, @title, @filters, @createdAt, @expiresAt)`
    )
    .run(input);
  return {
    id: input.id,
    title: input.title,
    filters: input.filters,
    createdAt: input.createdAt,
    expiresAt: input.expiresAt,
    revokedAt: null,
    lastViewedAt: null,
    viewCount: 0,
  };
}

/** Every link, newest first. */
export function readShareLinks(): ShareLink[] {
  const rows = getDb()
    .prepare(`SELECT ${SHARE_LINK_COLUMNS} FROM share_links ORDER BY created_at DESC`)
    .all() as Record<string, unknown>[];
  return rows.map(rowToShareLink);
}

/** The link matching a token hash if it is neither revoked nor expired at `now`. */
export function readActiveShareLinkByHash(tokenHash: string, now: number): ShareLink | null {
  const row = getDb()
    .prepare(
      `SELECT ${SHARE_LINK_COLUMNS} FROM share_links
       WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > ?`
    )
    .get(tokenHash, now) as Record<string, unknown> | undefined;
  return row ? rowToShareLink(row) : null;
}

/** Records a visit of a link. */
export function recordShareLinkView(id: string, now: number): void {
  getDb()
    .prepare(
      "UPDATE share_links SET last_viewed_at = ?, view_count = view_count + 1 WHERE id = ?"
    )
    .run(now, id);
}

/** Revokes a link; returns false when it does not exist or was already revoked. */
export function revokeShareLink(id: string, now: number): boolean {
  const result = getDb()
    .prepare("UPDATE share_links SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL")
    .run(now, id);
  return result.changes > 0;
}
