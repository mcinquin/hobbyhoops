import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { createTranslator } from "@/i18n/translator";
import { getPublicSalePage } from "@/lib/data";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import type { PublicSaleCard } from "@/lib/share-links";

export const dynamic = "force-dynamic";

/** Public pages are never indexed, cached or sent as referrer (also set in `proxy.ts`). */
export const metadata: Metadata = {
  title: "Cards for sale",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

/** Views allowed per visitor IP and window, against token guessing and scraping. */
const VIEW_RATE_LIMIT = { limit: 60, windowMs: 15 * 60 * 1000 };

const t = createTranslator("en");

/** Public read-only sale page of a share link (English only, whitelisted fields only). */
export default async function PublicSalePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const ip = getClientIp(new Request("http://local", { headers: await headers() }));
  if (!checkRateLimit(`share:view:${ip}`, VIEW_RATE_LIMIT).allowed) {
    return (
      <PublicShell>
        <p className="text-sm text-muted-foreground">{t("share.public.rateLimited")}</p>
      </PublicShell>
    );
  }

  const page = getPublicSalePage(token);
  if (!page) notFound();

  const expiresOn = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(
    page.expiresAt
  );

  return (
    <PublicShell>
      <header className="space-y-1">
        <h1 className="text-xl font-semibold sm:text-2xl">
          {page.title || t("share.public.defaultTitle")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("share.public.count", { count: page.totalCount })}
          {" · "}
          {t("share.public.validUntil", { date: expiresOn })}
        </p>
        {page.totalCount > page.cards.length ? (
          <p className="text-xs text-muted-foreground">
            {t("share.public.truncated", { shown: page.cards.length })}
          </p>
        ) : null}
      </header>

      {page.cards.length === 0 ? (
        <p className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
          {t("share.public.empty")}
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {page.cards.map((card, index) => (
            <SaleCardRow key={index} card={card} />
          ))}
        </ul>
      )}

      <p className="text-xs text-muted-foreground">{t("share.public.footer")}</p>
    </PublicShell>
  );
}

function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <main lang="en" className="mx-auto w-full max-w-3xl space-y-4 px-4 py-6 sm:py-10">
      {children}
    </main>
  );
}

function SaleCardRow({ card }: { card: PublicSaleCard }) {
  const badges = [
    card.rookie ? "RC" : null,
    card.autograph ? "AUTO" : null,
    card.memorabilia ? "PATCH" : null,
  ].filter(Boolean);
  const details = [
    card.cardNumber ? `#${card.cardNumber}` : null,
    card.serialNumber ? card.serialNumber : null,
    card.grading && card.grading !== "Ungraded" ? card.grading : null,
  ].filter(Boolean);

  return (
    <li className="flex min-w-0 items-start justify-between gap-3 px-3 py-3 sm:px-4">
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
          <span className="min-w-0">{card.player}</span>
          {badges.map((badge) => (
            <span
              key={badge}
              className="rounded border border-amber-500/40 px-1 text-[10px] font-semibold text-amber-500"
            >
              {badge}
            </span>
          ))}
        </p>
        <p className="text-xs text-muted-foreground">
          {[card.year, card.brand, card.set].filter(Boolean).join(" ")}
          {card.variation ? ` · ${card.variation}` : ""}
        </p>
        {details.length > 0 || card.team ? (
          <p className="text-xs text-muted-foreground">
            {[card.team, ...details].filter(Boolean).join(" · ")}
          </p>
        ) : null}
      </div>
      <p className="shrink-0 text-right text-sm font-semibold tabular-nums">
        {card.askingPrice ?? (
          <span className="font-normal text-muted-foreground">
            {t("share.public.makeOffer")}
          </span>
        )}
      </p>
    </li>
  );
}
