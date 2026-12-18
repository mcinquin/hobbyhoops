import { API_FETCH_OPTS, parseApiErrorMessage } from "@/lib/api-fetch";
import type { ShareLink } from "@/lib/share-links";

/** A link as listed to its owner, with the number of cards it currently shows. */
export type ShareLinkListItem = ShareLink & { cardCount: number };

/** Client: the owner's sale links, newest first. */
export async function fetchShareLinks(): Promise<ShareLinkListItem[]> {
  const res = await fetch("/api/share-links", API_FETCH_OPTS);
  if (!res.ok) {
    throw new Error(await parseApiErrorMessage(res, "Failed to load share links"));
  }
  return (await res.json()) as ShareLinkListItem[];
}

/** Client: creates a link; the returned URL is the only time the token is visible. */
export async function createShareLink(body: {
  title: string;
  filters: string;
  expiresInDays: number;
}): Promise<{ link: ShareLink; url: string }> {
  const res = await fetch("/api/share-links", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    ...API_FETCH_OPTS,
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(await parseApiErrorMessage(res, "Failed to create share link"));
  }
  return (await res.json()) as { link: ShareLink; url: string };
}

/** Client: revokes a link. */
export async function revokeShareLink(id: string): Promise<void> {
  const res = await fetch(`/api/share-links?id=${encodeURIComponent(id)}`, {
    method: "DELETE",
    ...API_FETCH_OPTS,
  });
  if (!res.ok) {
    throw new Error(await parseApiErrorMessage(res, "Failed to revoke share link"));
  }
}
