import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Card } from "@/lib/types";
import { getDb, insertCard } from "@/lib/db";
import {
  createSaleShareLink,
  getPublicSalePage,
  listSaleShareLinks,
  parseCollectionSearchParams,
  revokeSaleShareLink,
} from "@/lib/data";
import { resetDatabaseCacheForTests } from "@/lib/test/db-test-helper";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 5);

const sampleCard = (overrides: Partial<Card> = {}): Card => ({
  id: "card-0001",
  player: "Caitlin Clark",
  team: "Fever",
  year: "2024",
  brand: "Panini",
  set: "Prizm",
  variation: "Base",
  autograph: false,
  memorabilia: false,
  serialNumber: null,
  serialCurrent: null,
  serialTotal: null,
  cardNumber: "22",
  grading: "Ungraded",
  openingDate: "01/03/2024",
  protection: "Top loader",
  storage: "Box SECRET-STORAGE",
  photoFront: null,
  photoBack: null,
  tradable: true,
  rookie: true,
  wnba: true,
  notes: "SECRET-NOTE",
  purchasePriceCents: 123_456,
  purchaseCurrency: "EUR",
  investment: false,
  purchaseFeesCents: null,
  soldAt: null,
  salePriceCents: null,
  saleFeesCents: null,
  askingPriceCents: 25_000,
  askingCurrency: "EUR",
  ...overrides,
});

const filtersOf = (qs: string) => parseCollectionSearchParams(new URLSearchParams(qs));

describe("public sale links", () => {
  let dbPath: string;

  beforeEach(() => {
    resetDatabaseCacheForTests();
    dbPath = path.join("data", `test-${randomUUID()}.db`);
    process.env.HOBBYHOOPS_DB_PATH = dbPath;
    insertCard(sampleCard());
    insertCard(sampleCard({ id: "card-0002", player: "Topps Guy", brand: "Topps" }));
    insertCard(sampleCard({ id: "card-0003", player: "Kept Card", tradable: false }));
  });

  afterEach(() => {
    resetDatabaseCacheForTests();
    for (const file of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) {
      if (fs.existsSync(file)) fs.unlinkSync(file);
    }
    delete process.env.HOBBYHOOPS_DB_PATH;
  });

  it("shows exactly the cards of the saved filters, whitelisted fields only", () => {
    const { token } = createSaleShareLink({
      title: "Panini for sale",
      filters: filtersOf("tag=tradable&brand=Panini"),
      expiresInDays: 7,
      now: NOW,
    });

    const page = getPublicSalePage(token, NOW + DAY);
    expect(page?.title).toBe("Panini for sale");
    expect(page?.totalCount).toBe(1);
    expect(page?.cards.map((card) => card.player)).toEqual(["Caitlin Clark"]);
    expect(page?.cards[0]?.askingPrice).toBe("€250.00");

    const json = JSON.stringify(page);
    for (const secret of ["card-0001", "SECRET-STORAGE", "SECRET-NOTE", "1,234", "1234", "Top loader"]) {
      expect(json).not.toContain(secret);
    }
  });

  it("stores only the token hash", () => {
    const { token, link } = createSaleShareLink({
      title: "",
      filters: filtersOf("tag=tradable"),
      expiresInDays: 7,
      now: NOW,
    });
    const rows = JSON.stringify(getDb().prepare("SELECT * FROM share_links").all());
    expect(rows).not.toContain(token);
    expect(link).not.toHaveProperty("tokenHash");
    expect(listSaleShareLinks()[0]).not.toHaveProperty("tokenHash");
  });

  it("returns the same null for unknown, malformed, expired and revoked tokens", () => {
    const { token, link } = createSaleShareLink({
      title: "",
      filters: filtersOf("tag=tradable"),
      expiresInDays: 7,
      now: NOW,
    });

    expect(getPublicSalePage("not-a-token", NOW)).toBeNull();
    expect(getPublicSalePage("A".repeat(43), NOW)).toBeNull();
    expect(getPublicSalePage(token, NOW + 7 * DAY)).toBeNull();
    expect(getPublicSalePage(token, NOW + DAY)).not.toBeNull();

    expect(revokeSaleShareLink(link.id, NOW + DAY)).toBe(true);
    expect(revokeSaleShareLink(link.id, NOW + DAY)).toBe(false);
    expect(getPublicSalePage(token, NOW + DAY)).toBeNull();
  });

  it("replays the filters on each visit and records views", () => {
    const { token } = createSaleShareLink({
      title: "",
      filters: filtersOf("tag=tradable"),
      expiresInDays: 7,
      now: NOW,
    });
    expect(getPublicSalePage(token, NOW + 1)?.totalCount).toBe(2);

    // A card no longer tradable disappears from the link.
    getDb().prepare("UPDATE cards SET tradable = 0 WHERE id = 'card-0002'").run();
    expect(getPublicSalePage(token, NOW + 2)?.totalCount).toBe(1);

    const [listed] = listSaleShareLinks();
    expect(listed?.viewCount).toBe(2);
    expect(listed?.lastViewedAt).toBe(NOW + 2);
    expect(listed?.cardCount).toBe(1);
  });

  it("normalises the stored filters", () => {
    const { link } = createSaleShareLink({
      title: "  Lot  ",
      filters: filtersOf("tag=tradable&page=3&sort=year&bogus=1"),
      expiresInDays: 1,
      now: NOW,
    });
    expect(link.title).toBe("Lot");
    expect(link.filters).toBe("tag=tradable");
    expect(link.expiresAt).toBe(NOW + DAY);
  });
});
