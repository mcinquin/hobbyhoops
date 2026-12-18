import { describe, expect, it } from "vitest";
import { shareLinkExpiry, shareLinkStatus, toPublicSaleCard, type ShareLink } from "./share-links";
import { shareLinkCreateSchema } from "./share-link-schema";
import type { CardListItem } from "./types";

const link = (overrides: Partial<ShareLink> = {}): ShareLink => ({
  id: "abcdefghijkl",
  title: "",
  filters: "tag=tradable",
  createdAt: 1_000,
  expiresAt: 10_000,
  revokedAt: null,
  lastViewedAt: null,
  viewCount: 0,
  ...overrides,
});

const card: CardListItem = {
  id: "card-0042",
  player: "Caitlin Clark",
  team: "Fever",
  year: "2024",
  brand: "Panini",
  set: "Prizm",
  variation: "Silver",
  autograph: true,
  memorabilia: false,
  serialNumber: "5/25",
  serialCurrent: 5,
  serialTotal: 25,
  cardNumber: "22",
  grading: "PSA, 10",
  openingDate: "01/03/2024",
  protection: "Top loader SECRET-PROTECTION",
  storage: "Safe SECRET-STORAGE",
  tradable: true,
  rookie: true,
  wnba: true,
  notes: "Bought from SECRET-SELLER",
  purchasePriceCents: 777_777,
  purchaseCurrency: "USD",
  investment: true,
  purchaseFeesCents: 66_666,
  soldAt: null,
  salePriceCents: null,
  saleFeesCents: null,
  askingPriceCents: 25_000,
  askingCurrency: "USD",
};

describe("shareLinkStatus", () => {
  it("is active until expiry, then expired; revoked wins", () => {
    expect(shareLinkStatus(link(), 9_999)).toBe("active");
    expect(shareLinkStatus(link(), 10_000)).toBe("expired");
    expect(shareLinkStatus(link({ revokedAt: 5_000 }), 6_000)).toBe("revoked");
  });

  it("computes the expiry in days", () => {
    expect(shareLinkExpiry(7, 0)).toBe(7 * 86_400_000);
  });
});

describe("toPublicSaleCard", () => {
  it("only exposes whitelisted fields", () => {
    expect(Object.keys(toPublicSaleCard(card)).sort()).toEqual(
      [
        "askingPrice",
        "autograph",
        "brand",
        "cardNumber",
        "grading",
        "memorabilia",
        "player",
        "rookie",
        "serialNumber",
        "set",
        "team",
        "variation",
        "year",
      ].sort()
    );
  });

  it("never leaks private values", () => {
    const json = JSON.stringify(toPublicSaleCard(card));
    for (const secret of [
      "card-0042",
      "SECRET-PROTECTION",
      "SECRET-STORAGE",
      "SECRET-SELLER",
      "7777",
      "7,777",
      "666",
      "01/03/2024",
    ]) {
      expect(json).not.toContain(secret);
    }
  });

  it("formats the asking price in English, or null for an offer", () => {
    expect(toPublicSaleCard(card).askingPrice).toBe("$250.00");
    expect(
      toPublicSaleCard({ ...card, askingPriceCents: null, askingCurrency: null }).askingPrice
    ).toBeNull();
  });
});

describe("shareLinkCreateSchema", () => {
  it("accepts the offered lifetimes only", () => {
    expect(shareLinkCreateSchema.safeParse({ expiresInDays: 7 }).success).toBe(true);
    expect(shareLinkCreateSchema.safeParse({ expiresInDays: 365 }).success).toBe(false);
  });

  it("rejects unknown fields", () => {
    expect(
      shareLinkCreateSchema.safeParse({ expiresInDays: 7, tokenHash: "x" }).success
    ).toBe(false);
  });
});
