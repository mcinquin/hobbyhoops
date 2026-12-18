import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  deleteShipment,
  getDb,
  insertShipment,
  readShipmentById,
  readShipments,
  updateShipment,
} from "@/lib/db";
import { resetDatabaseCacheForTests } from "@/lib/test/db-test-helper";

const newShipment = (trackingNumber: string | null) =>
  insertShipment({
    platform: "ebay",
    orderId: "12-34567-89012",
    seller: "seller",
    description: "Caitlin Clark 2024 Prizm",
    priceCents: 4_200,
    currency: "EUR",
    orderedAt: "2026-11-20",
    trackingNumber,
    carrier: trackingNumber ? "speedpak" : null,
    expectedDelivery: "2026-12-10",
    notes: "",
  });

describe("shipment tracking history", () => {
  let dbPath: string;

  beforeEach(() => {
    resetDatabaseCacheForTests();
    dbPath = path.join("data", `test-${randomUUID()}.db`);
    process.env.HOBBYHOOPS_DB_PATH = dbPath;
  });

  afterEach(() => {
    resetDatabaseCacheForTests();
    for (const file of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) {
      if (fs.existsSync(file)) fs.unlinkSync(file);
    }
    delete process.env.HOBBYHOOPS_DB_PATH;
  });

  it("keeps the previous number and its carrier when the tracking number changes", () => {
    const shipment = newShipment("EE123456789012345678901234");
    expect(shipment.trackingHistory).toEqual([]);

    const updated = updateShipment(
      shipment.id,
      { trackingNumber: " 6A12345678901 " },
      new Date("2026-12-01T10:00:00Z")
    );
    expect(updated?.trackingNumber).toBe("6A12345678901");
    expect(updated?.carrier).toBe("laposte");
    expect(updated?.trackingHistory).toEqual([
      {
        trackingNumber: "EE123456789012345678901234",
        carrier: "speedpak",
        replacedAt: "2026-12-01T10:00:00.000Z",
      },
    ]);
  });

  it("lists successive numbers, most recent first", () => {
    const { id } = newShipment("AAA111");
    updateShipment(id, { trackingNumber: "BBB222" }, new Date("2026-12-01T10:00:00Z"));
    updateShipment(id, { trackingNumber: "CCC333" }, new Date("2026-12-03T10:00:00Z"));

    const shipment = readShipments(true).find((entry) => entry.id === id);
    expect(shipment?.trackingNumber).toBe("CCC333");
    expect(shipment?.trackingHistory.map((entry) => entry.trackingNumber)).toEqual([
      "BBB222",
      "AAA111",
    ]);
  });

  it("adds no entry for the same number, a first number or other updates", () => {
    const { id } = newShipment("AAA111");
    updateShipment(id, { trackingNumber: "AAA111" });
    updateShipment(id, { trackingNumber: "  AAA111  " });
    updateShipment(id, { status: "in_transit", expectedDelivery: "2026-12-12" });
    expect(readShipmentById(id)?.trackingHistory).toEqual([]);

    const pending = newShipment(null);
    const withFirst = updateShipment(pending.id, { trackingNumber: "6A12345678901" });
    expect(withFirst?.trackingHistory).toEqual([]);
    expect(withFirst?.status).toBe("shipped");
  });

  it("keeps an explicit carrier instead of re-detecting it", () => {
    const { id } = newShipment("AAA111");
    expect(updateShipment(id, { trackingNumber: "ZZZ999", carrier: "dhl" })?.carrier).toBe(
      "dhl"
    );
  });

  it("deletes the history with its shipment", () => {
    const { id } = newShipment("AAA111");
    updateShipment(id, { trackingNumber: "BBB222" });
    expect(deleteShipment(id)).toBe(true);
    const { count } = getDb()
      .prepare("SELECT COUNT(*) as count FROM shipment_tracking_history WHERE shipment_id = ?")
      .get(id) as { count: number };
    expect(count).toBe(0);
  });

  it("returns null for an unknown shipment without writing history", () => {
    expect(updateShipment("missing", { trackingNumber: "BBB222" })).toBeNull();
    const { count } = getDb()
      .prepare("SELECT COUNT(*) as count FROM shipment_tracking_history")
      .get() as { count: number };
    expect(count).toBe(0);
  });
});
