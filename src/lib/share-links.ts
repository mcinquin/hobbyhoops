import { formatMoney } from "./money";
import type { CardListItem } from "./types";

/** Lifetimes offered when creating a link, in days. */
export const SHARE_LINK_EXPIRY_DAYS = [1, 7, 30] as const;
export const DEFAULT_SHARE_LINK_EXPIRY_DAYS = 7;
export const SHARE_LINK_TITLE_MAX = 120;
/** Upper bound of cards rendered on a public page. */
export const SHARE_LINK_MAX_CARDS = 2_000;

const DAY_MS = 86_400_000;

/** A sale link as listed to its owner (the token itself is never stored). */
export interface ShareLink {
  id: string;
  title: string;
  /** Collection filters as a URL query string (`tag=tradable&brand=Panini`). */
  filters: string;
  createdAt: number;
  expiresAt: number;
  revokedAt: number | null;
  lastViewedAt: number | null;
  viewCount: number;
}

export type ShareLinkStatus = "active" | "expired" | "revoked";

/** Whether a link can still be opened at `now`. */
export function shareLinkStatus(link: ShareLink, now: number = Date.now()): ShareLinkStatus {
  if (link.revokedAt != null) return "revoked";
  if (link.expiresAt <= now) return "expired";
  return "active";
}

/** Expiry timestamp `days` after `now`. */
export function shareLinkExpiry(days: number, now: number = Date.now()): number {
  return now + days * DAY_MS;
}

/**
 * Card fields a public page may show. Explicit whitelist: anything not listed here
 * (purchase price, fees, notes, storage, protection, id, photos, valuations…) never
 * leaves the server.
 */
export interface PublicSaleCard {
  player: string;
  team: string;
  year: string | null;
  brand: string;
  set: string;
  variation: string;
  cardNumber: string;
  serialNumber: string | null;
  grading: string;
  rookie: boolean;
  autograph: boolean;
  memorabilia: boolean;
  /** Formatted asking price (`$25.00`), or null for "Make an offer". */
  askingPrice: string | null;
}

/** Projects a card onto the public whitelist (prices formatted in English). */
export function toPublicSaleCard(card: CardListItem): PublicSaleCard {
  return {
    player: card.player,
    team: card.team,
    year: card.year,
    brand: card.brand,
    set: card.set,
    variation: card.variation,
    cardNumber: card.cardNumber,
    serialNumber: card.serialNumber,
    grading: card.grading,
    rookie: card.rookie,
    autograph: card.autograph,
    memorabilia: card.memorabilia,
    askingPrice: formatMoney(card.askingPriceCents, card.askingCurrency, "en"),
  };
}
