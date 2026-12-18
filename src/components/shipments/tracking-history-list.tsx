"use client";

import { ExternalLink } from "lucide-react";
import type { ShipmentTrackingEntry } from "@/lib/types";
import { buildTrackingUrl, detectCarrier } from "@/lib/shipment-utils";
import { useI18n, useTranslations } from "@/i18n/client";

interface TrackingHistoryListProps {
  entries: ShipmentTrackingEntry[];
}

/** Previous tracking numbers of a shipment, most recent first, each with its tracking link. */
export function TrackingHistoryList({ entries }: TrackingHistoryListProps) {
  const t = useTranslations();
  const { locale } = useI18n();
  if (entries.length === 0) return null;

  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-US", {
      dateStyle: "short",
    }).format(new Date(iso));

  return (
    <div className="mt-3 border-t border-border/70 pt-2">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {t("shipments.previousTracking")}
      </p>
      <ul className="mt-1 space-y-1">
        {entries.map((entry) => {
          // Re-detected like the current number: stored carriers may predate better heuristics.
          const carrier = detectCarrier(entry.trackingNumber);
          return (
            <li
              key={`${entry.trackingNumber}-${entry.replacedAt}`}
              className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs"
            >
              <a
                href={buildTrackingUrl(entry.trackingNumber, carrier, locale)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-w-0 items-center gap-1 font-mono text-foreground hover:underline"
              >
                <span className="break-all">{entry.trackingNumber}</span>
                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
              </a>
              <span className="text-muted-foreground">
                {carrier !== "unknown" ? `${t(`shipments.carrier.${carrier}`)} · ` : ""}
                {t("shipments.replacedOn", { date: formatDate(entry.replacedAt) })}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
