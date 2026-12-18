"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { Loader2 } from "lucide-react";
import {
  dashboardScopeToSearchParams,
  isAllTimeScope,
  type DashboardLeague,
  type DashboardScope,
} from "@/lib/dashboard-scope";
import { useTranslations } from "@/i18n/client";
import { cn } from "@/lib/utils";

const LEAGUES: DashboardLeague[] = ["all", "nba", "wnba"];

interface DashboardScopeControlsProps {
  scope: DashboardScope;
  /** Years in which cards were added, newest first. */
  years: number[];
}

function scopeHref(pathname: string, scope: DashboardScope): string {
  const qs = dashboardScopeToSearchParams(scope).toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

/** Dashboard-wide league and period filters, stored in the URL. */
export function DashboardScopeControls({ scope, years }: DashboardScopeControlsProps) {
  const t = useTranslations();
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  // Keep a year from a shared URL selectable even if no card was added that year.
  const yearOptions =
    scope.period && scope.period !== "12m" && !years.includes(Number(scope.period))
      ? [Number(scope.period), ...years]
      : years;

  return (
    <div
      role="group"
      aria-label={t("dashboard.scope.aria")}
      className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-3 sm:flex-row sm:flex-wrap sm:items-end sm:gap-4"
    >
      <div className="min-w-0 space-y-1">
        <span id="dashboard-league-label" className="text-xs text-muted-foreground">
          {t("dashboard.scope.league")}
        </span>
        <div
          role="group"
          aria-labelledby="dashboard-league-label"
          className="grid grid-cols-3 rounded-md border border-input p-0.5 sm:inline-grid"
        >
          {LEAGUES.map((league) => {
            const isActive = scope.league === league;
            return (
              <Link
                key={league}
                href={scopeHref(pathname, { ...scope, league })}
                scroll={false}
                aria-current={isActive ? "true" : undefined}
                className={cn(
                  "rounded px-3 py-1.5 text-center text-sm font-medium transition-colors sm:min-w-16",
                  isActive
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                )}
              >
                {t(`dashboard.scope.leagues.${league}`)}
              </Link>
            );
          })}
        </div>
      </div>

      <div className="min-w-0 space-y-1">
        <label htmlFor="dashboard-period" className="text-xs text-muted-foreground">
          {t("dashboard.scope.period")}
        </label>
        <select
          id="dashboard-period"
          value={scope.period}
          onChange={(event) => {
            const next = { ...scope, period: event.target.value as DashboardScope["period"] };
            startTransition(() => router.push(scopeHref(pathname, next), { scroll: false }));
          }}
          className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm sm:w-56"
        >
          <option value="">{t("dashboard.scope.periods.all")}</option>
          <option value="12m">{t("dashboard.scope.periods.last12Months")}</option>
          {yearOptions.map((year) => (
            <option key={year} value={String(year)}>
              {year}
            </option>
          ))}
        </select>
      </div>

      <div className="flex min-h-9 items-center gap-3 text-xs sm:ml-auto">
        {isPending ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-hidden />
        ) : null}
        {!isAllTimeScope(scope) ? (
          <>
            <span className="text-muted-foreground">{t("dashboard.scope.periodHint")}</span>
            <Link
              href={pathname}
              scroll={false}
              className="font-medium text-amber-500 hover:underline"
            >
              {t("dashboard.scope.reset")}
            </Link>
          </>
        ) : null}
      </div>
    </div>
  );
}
