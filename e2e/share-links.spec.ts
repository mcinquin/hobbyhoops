import { expect, test } from "@playwright/test";
import { t } from "./support/i18n";
import { newAdminApi, seedCards, uniqueToken } from "./support/seed";

const token = uniqueToken();
const brand = `Share Brand ${token}`;

test.beforeAll(async ({ playwright }) => {
  const api = await newAdminApi(playwright);
  await seedCards(api, [
    {
      player: `Share Sold ${token}`,
      brand,
      tradable: true,
      askingPriceCents: 4_200,
      askingCurrency: "USD",
      purchasePriceCents: 123_456,
      purchaseCurrency: "EUR",
      notes: `secret-note-${token}`,
      storage: `secret-box-${token}`,
    },
    { player: `Share Offer ${token}`, brand, tradable: true },
    { player: `Share Kept ${token}`, brand, tradable: false },
  ]);
  await api.dispose();
});

test("share a selection publicly, then revoke it (#353)", async ({ page, browser }) => {
  await page.goto(`/collection?${new URLSearchParams({ brand })}`);
  await page.getByRole("button", { name: t("share.button") }).click();
  const dialog = page.getByRole("dialog", { name: t("share.dialogTitle") });
  await dialog.getByLabel(t("share.titleLabel")).fill(`Lot ${token}`);
  await dialog.getByRole("button", { name: t("share.create") }).click();
  const url = await dialog.getByLabel(t("share.linkLabel")).inputValue();
  expect(url).toMatch(/\/s\/[A-Za-z0-9_-]{43}$/);

  // A visitor without any session.
  const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const publicPage = await visitor.newPage();
  const response = await publicPage.goto(url);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["x-robots-tag"]).toContain("noindex");
  expect(response?.headers()["referrer-policy"]).toBe("no-referrer");

  const main = publicPage.locator("main");
  await expect(main).toContainText(`Lot ${token}`);
  await expect(main).toContainText(`Share Sold ${token}`);
  await expect(main).toContainText("$42.00");
  await expect(main).toContainText(`Share Offer ${token}`);
  await expect(main).toContainText("Make an offer");
  // Only tradable cards (default), never private fields.
  await expect(main).not.toContainText(`Share Kept ${token}`);
  const html = await publicPage.content();
  for (const secret of [`secret-note-${token}`, `secret-box-${token}`, "1,234.56", "1 234,56"]) {
    expect(html).not.toContain(secret);
  }
  // The visitor still cannot reach the app.
  const blocked = await publicPage.goto("/collection");
  expect(new URL(blocked!.url()).pathname).toBe("/");

  // Revoke from the account page: the link then answers 404.
  await page.goto("/account");
  const row = page.getByRole("listitem").filter({ hasText: `Lot ${token}` });
  await row.getByRole("button", { name: t("share.manager.revoke") }).click();
  await expect(row).toContainText(t("share.manager.status.revoked"));

  const revoked = await publicPage.goto(url);
  expect(revoked?.status()).toBe(404);
  await expect(publicPage.locator("body")).not.toContainText(`Share Sold ${token}`);
  await visitor.close();
});

test("unknown tokens answer 404 without revealing anything", async ({ browser }) => {
  const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const publicPage = await visitor.newPage();
  for (const path of [`/s/${"A".repeat(43)}`, "/s/not-a-token"]) {
    const response = await publicPage.goto(path);
    expect(response?.status(), path).toBe(404);
  }
  await visitor.close();
});
