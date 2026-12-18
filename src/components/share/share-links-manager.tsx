"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { shareLinkStatus } from "@/lib/share-links";
import {
  fetchShareLinks,
  revokeShareLink,
  type ShareLinkListItem,
} from "@/lib/share-links-client";
import { useI18n, useTranslations } from "@/i18n/client";

interface ShareLinksManagerProps {
  /** Links loaded by the account page (server side). */
  initialLinks: ShareLinkListItem[];
}

/** Account section listing the public sale links, with their status and a revoke button. */
export function ShareLinksManager({ initialLinks }: ShareLinksManagerProps) {
  const t = useTranslations();
  const { locale } = useI18n();
  const [links, setLinks] = useState<ShareLinkListItem[]>(initialLinks);
  const [error, setError] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  async function handleRevoke(id: string) {
    setRevokingId(id);
    try {
      await revokeShareLink(id);
      setLinks(await fetchShareLinks());
      setError(null);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t("errors.updateFailed"));
    } finally {
      setRevokingId(null);
    }
  }

  const formatDate = (ms: number) =>
    new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-US", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(ms);

  return (
    <section className="space-y-3 rounded-lg border border-border bg-card p-4 sm:p-6">
      <div>
        <h2 className="text-sm font-medium">{t("share.manager.title")}</h2>
        <p className="text-xs text-muted-foreground">{t("share.manager.subtitle")}</p>
      </div>
      {error ? <p role="alert" className="text-sm text-red-500">{error}</p> : null}
      {links.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("share.manager.empty")}</p>
      ) : (
        <ul className="divide-y divide-border/70 rounded-lg border border-border/70">
          {links.map((link) => {
            const status = shareLinkStatus(link);
            return (
              <li
                key={link.id}
                className="flex min-w-0 flex-col gap-2 px-3 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="truncate font-medium">
                    {link.title || t("share.manager.untitled")}
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      {t(`share.manager.status.${status}`)}
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("share.manager.cards", { count: link.cardCount })}
                    {" · "}
                    {t("share.manager.expires", { date: formatDate(link.expiresAt) })}
                    {" · "}
                    {link.lastViewedAt
                      ? t("share.manager.viewed", {
                          count: link.viewCount,
                          date: formatDate(link.lastViewedAt),
                        })
                      : t("share.manager.neverViewed")}
                  </p>
                  {link.filters ? (
                    <p className="truncate text-xs text-muted-foreground" title={link.filters}>
                      {decodeURIComponent(link.filters.replace(/\+/g, " "))}
                    </p>
                  ) : null}
                </div>
                {status === "active" ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={revokingId === link.id}
                    onClick={() => void handleRevoke(link.id)}
                  >
                    {t("share.manager.revoke")}
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
