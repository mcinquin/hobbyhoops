import dynamic from "next/dynamic";
import {
  getCollectionStats,
  getDashboardChartData,
  getHitCounts,
  getOpeningYears,
  getInvestmentPortfolio,
  getRarityStats,
  getRecentCards,
  getReferences,
  getShipments,
} from "@/lib/data";
import { buildCardBadgeLabels } from "@/lib/card-badge-labels";
import { getTranslations } from "@/i18n/server";
import { PageHeader } from "@/components/page-header";
import { StatsCards } from "@/components/stats-cards";
import { HitsTiles } from "@/components/hits-tiles";
import { LeagueSummary } from "@/components/league-summary";
import { RecentCards } from "@/components/recent-cards";
import { IncomingShipmentsWidget } from "@/components/incoming-shipments-widget";
import { InvestmentSummaryTile } from "@/components/investments/investment-summary-tile";
import { ChartSkeleton } from "@/components/skeletons/page-skeletons";
import { RaritySection } from "@/components/rarity/rarity-section";
import { DashboardScopeControls } from "@/components/dashboard-scope-controls";
import { parseDashboardScope } from "@/lib/dashboard-scope";

type DashboardSearchParams = Record<string, string | string[] | undefined>;

/** First value of each search param, as `URLSearchParams`. */
function toSearchParams(params: DashboardSearchParams): URLSearchParams {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first) searchParams.set(key, first);
  }
  return searchParams;
}

const DashboardCharts = dynamic(
  () =>
    import("@/components/dashboard-charts").then((mod) => mod.DashboardCharts),
  { loading: () => <ChartSkeleton /> }
);

export default async function DashboardPage({
  searchParams,
}: {
  searchParams?: Promise<DashboardSearchParams>;
}) {
  const scope = parseDashboardScope(toSearchParams((await searchParams) ?? {}));
  const references = getReferences();
  const [stats, recentCards, activeShipments] = await Promise.all([
    Promise.resolve(getCollectionStats(scope)),
    Promise.resolve(getRecentCards(8, scope)),
    Promise.resolve(getShipments(false)),
  ]);
  const { t, locale } = await getTranslations();
  const badgeLabels = buildCardBadgeLabels(t);

  return (
    <div className="min-w-0 space-y-6 sm:space-y-8">
      <PageHeader
        title={t("dashboard.title")}
        subtitle={t("dashboard.subtitle")}
      />
      <DashboardScopeControls scope={scope} years={getOpeningYears()} />

      <StatsCards
        stats={stats}
        scope={scope}
        labels={{
          total: t("dashboard.stats.total"),
          autographs: t("dashboard.stats.autographs"),
          memorabilia: t("dashboard.stats.memorabilia"),
          numbered: t("dashboard.stats.numbered"),
          rookies: t("dashboard.stats.rookies"),
          tradable: t("dashboard.stats.tradable"),
        }}
      />
      <HitsTiles counts={getHitCounts(scope)} scope={scope} />
      <LeagueSummary
        nba={stats.total - stats.wnba}
        wnba={stats.wnba}
        scope={scope}
        labels={{
          title: t("dashboard.league.title"),
          nba: t("dashboard.league.nba"),
          wnba: t("dashboard.league.wnba"),
        }}
      />
      <IncomingShipmentsWidget
        shipments={activeShipments}
        labels={{
          title: t("dashboard.incoming.title"),
          activeCount: t("dashboard.incoming.activeCount", {
            count: activeShipments.length,
          }),
          viewAll: t("dashboard.incoming.viewAll"),
          alertOne: t("dashboard.incoming.alertOne"),
          alertMany: t("dashboard.incoming.alertMany"),
          empty: t("dashboard.incoming.empty"),
          protectionDays: t("dashboard.incoming.protectionDays"),
          protectionDay: t("dashboard.incoming.protectionDay"),
          protectionExpired: t("dashboard.incoming.protectionExpired"),
          protectionAwaiting: t("dashboard.incoming.protectionAwaiting"),
          overdueOne: t("dashboard.incoming.overdueOne"),
          overdueMany: t("dashboard.incoming.overdueMany"),
          overdueDays: t("dashboard.incoming.overdueDays"),
        }}
      />
      <InvestmentSummaryTile portfolio={getInvestmentPortfolio(locale, scope)} />
      <RaritySection rarity={getRarityStats(10, scope)} scope={scope} />
      <DashboardCharts
        chartData={getDashboardChartData(references, locale, scope)}
        scope={scope}
      />
      <RecentCards
        cards={recentCards}
        title={t("dashboard.recentAdditions")}
        badgeLabels={badgeLabels}
        locale={locale}
        emptyLabel={t("dashboard.noRecent")}
      />
    </div>
  );
}
