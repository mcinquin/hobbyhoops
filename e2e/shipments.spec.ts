import { expect, test } from "@playwright/test";
import { t } from "./support/i18n";
import { newAdminApi, uniqueToken } from "./support/seed";

const token = uniqueToken().toUpperCase();
const description = `Tracking parcel ${token}`;
const firstNumber = `EE${token}1234567890123456789`;
const secondNumber = "6A12345678901";

test("change a tracking number and keep the previous one (#364)", async ({ page, playwright }) => {
  const api = await newAdminApi(playwright);
  const created = await api.post("/api/shipments", {
    data: {
      platform: "ebay",
      orderId: `order-${token}`,
      description,
      orderedAt: "2026-11-20",
      trackingNumber: firstNumber,
      expectedDelivery: "2026-12-20",
    },
  });
  expect(created.status(), await created.text()).toBe(201);
  const { shipment } = (await created.json()) as { shipment: { id: string } };

  await page.goto("/shipments");
  const card = page.locator("article").filter({ hasText: description });
  await expect(card).toContainText(firstNumber);

  await card.getByRole("button", { name: t("shipments.updateTracking") }).click();
  // Saving the same number is refused without calling the API.
  await card.getByLabel(t("shipments.newTrackingNumber")).fill(firstNumber);
  await card.getByRole("button", { name: t("common.save") }).click();
  await expect(card.getByRole("alert")).toHaveText(t("shipments.trackingUnchanged"));

  await card.getByLabel(t("shipments.newTrackingNumber")).fill(secondNumber);
  await card.getByRole("button", { name: t("common.save") }).click();
  await expect(page.getByText(t("shipments.trackingUpdated"))).toBeVisible();

  await expect(card).toContainText(secondNumber);
  await expect(card).toContainText(t("shipments.previousTracking"));
  const previousLink = card.getByRole("link", { name: firstNumber });
  await expect(previousLink).toHaveAttribute("href", /^https:\/\//);

  const listed = (await (await api.get("/api/shipments?includeReceived=1")).json()) as {
    id: string;
    trackingNumber: string;
    trackingHistory: { trackingNumber: string }[];
  }[];
  const stored = listed.find((entry) => entry.id === shipment.id);
  expect(stored?.trackingNumber).toBe(secondNumber);
  expect(stored?.trackingHistory.map((entry) => entry.trackingNumber)).toEqual([firstNumber]);

  await api.delete(`/api/shipments?id=${shipment.id}`);
  await api.dispose();
});
