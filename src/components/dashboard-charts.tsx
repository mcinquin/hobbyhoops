"use client";

import type { DashboardChartData, SetChartCountRow } from "@/lib/types";
import { setCollectionHref } from "@/lib/dashboard-chart-data";
import { withScopeHref, type DashboardScope } from "@/lib/dashboard-scope";
import type { KeyboardEvent } from "react";
import { useMemo, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "@/i18n/client";
import { TeamChart } from "@/components/team-chart";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie,
} from "recharts";

interface DashboardChartsProps {
  chartData: DashboardChartData;
  /** Active dashboard scope, carried by the drill-down links. */
  scope: DashboardScope;
}

/** Couleur des barres « par année » — aussi utilisée pour le libellé du tooltip au survol. */
const CHART_COUNT_COLOR = "hsl(38, 92%, 50%)";

const COLORS = [
  CHART_COUNT_COLOR,
  "hsl(220, 70%, 50%)",
  "hsl(142, 71%, 45%)",
  "hsl(0, 72%, 51%)",
  "hsl(262, 83%, 58%)",
  "hsl(38, 92%, 60%)",
  "hsl(220, 70%, 60%)",
  "hsl(142, 71%, 55%)",
];

const tooltipCursor = { fill: "hsl(38, 92%, 50%, 0.12)" };

const LEAGUE_COLORS: Record<"nba" | "wnba", string> = {
  nba: "hsl(199, 89%, 48%)",
  wnba: "hsl(24, 95%, 53%)",
};

type DrillDownKey = "brand" | "year" | "player";

function collectionHref(
  key: DrillDownKey,
  value: string
): string {
  const params = new URLSearchParams({ [key]: value });
  return `/collection?${params.toString()}`;
}

function getDatumName(entry: unknown): string | null {
  if (typeof entry !== "object" || entry === null) return null;
  const candidate = entry as { name?: unknown; payload?: { name?: unknown } };
  const name = candidate.name ?? candidate.payload?.name;
  return typeof name === "string" && name ? name : null;
}

function ChartTooltipContent({
  active,
  payload,
  label,
  cardsLabel,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ value?: number | string }>;
  label?: string | number;
  cardsLabel: string;
}) {
  if (!active || !payload?.length) return null;
  const value = payload[0]?.value;
  return (
    <div className="rounded-lg border border-[hsl(0,0%,20%)] bg-[hsl(0,0%,12%)] px-3 py-2 text-sm shadow-md">
      {label ? (
        <p className="mb-1 text-[hsl(0,0%,70%)]">{label}</p>
      ) : null}
      <p className="font-medium" style={{ color: CHART_COUNT_COLOR }}>
        {cardsLabel} : {value}
      </p>
    </div>
  );
}

const MOBILE_SET_LIMIT = 8;
const MOBILE_MQ = "(max-width: 767px)";

function subscribeMobile(cb: () => void) {
  const mq = window.matchMedia(MOBILE_MQ);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
const getMobileSnapshot = () => window.matchMedia(MOBILE_MQ).matches;
const getMobileServerSnapshot = () => false;

/** Dashboard charts (brands, years, teams, sets, top players, acquisitions). */
export function DashboardCharts({ chartData, scope }: DashboardChartsProps) {
  const t = useTranslations();
  const router = useRouter();
  const cardsLabel = t("common.cardsLabel");

  const isMobile = useSyncExternalStore(
    subscribeMobile,
    getMobileSnapshot,
    getMobileServerSnapshot
  );

  function drillDown(key: DrillDownKey, entry: unknown): void {
    const name = getDatumName(entry);
    if (name) router.push(withScopeHref(collectionHref(key, name), scope));
  }

  function openCollectionFilter(key: DrillDownKey, value: string): void {
    router.push(withScopeHref(collectionHref(key, value), scope));
  }

  function openSetFilter(entry: SetChartCountRow): void {
    router.push(withScopeHref(setCollectionHref(entry), scope));
  }

  /** Set bars carry their label only: resolve back to the raw brand + set. */
  function drillDownSet(entry: unknown): void {
    const name = getDatumName(entry);
    const match = name ? setData.find((row) => row.name === name) : undefined;
    if (match) openSetFilter(match);
  }

  function isActivationKey(event: KeyboardEvent<SVGElement>): boolean {
    if (event.key !== "Enter" && event.key !== " ") return false;
    event.preventDefault();
    return true;
  }

  function handleChartKeyDown(
    event: KeyboardEvent<SVGElement>,
    key: DrillDownKey,
    value: string
  ): void {
    if (isActivationKey(event)) openCollectionFilter(key, value);
  }

  const { brandData, yearData, setData, playerData, acquisitionData, leagueData } =
    chartData;

  const leagueLabels: Record<"nba" | "wnba", string> = {
    nba: t("badges.nba"),
    wnba: t("badges.wnba"),
  };
  const leagueTotal = leagueData.reduce((sum, entry) => sum + entry.count, 0);
  const leagueChartData = leagueData
    .filter((entry) => entry.count > 0)
    .map((entry) => ({ ...entry, name: leagueLabels[entry.league] }));

  const displaySetData = useMemo(
    () => (isMobile ? setData.slice(0, MOBILE_SET_LIMIT) : setData),
    [isMobile, setData]
  );
  const setDataTruncated = isMobile && setData.length > MOBILE_SET_LIMIT;

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-6">
      <div className="min-w-0 rounded-lg border border-border bg-card p-4 sm:p-6">
        <h3 className="text-sm font-medium text-muted-foreground mb-4">
          {t("dashboard.byBrand")}
        </h3>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={brandData} margin={{ left: -20, right: 4 }}>
            <XAxis
              dataKey="name"
              tick={{ fill: "hsl(0, 0%, 70%)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: "hsl(0, 0%, 70%)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              content={(props) => (
                <ChartTooltipContent
                  active={props.active}
                  payload={
                    props.payload as
                      | ReadonlyArray<{ value?: number | string }>
                      | undefined
                  }
                  label={props.label}
                  cardsLabel={cardsLabel}
                />
              )}
              cursor={tooltipCursor}
            />
            <Bar
              dataKey="count"
              name={cardsLabel}
              radius={[4, 4, 0, 0]}
              className="cursor-pointer"
              onClick={(entry) => drillDown("brand", entry)}
            >
              {brandData.map((entry, i) => (
                <Cell
                  key={entry.name}
                  fill={COLORS[i % COLORS.length]}
                  role="link"
                  tabIndex={0}
                  aria-label={`${entry.name} - ${entry.count} ${cardsLabel}`}
                  onClick={() => openCollectionFilter("brand", entry.name)}
                  onKeyDown={(event) =>
                    handleChartKeyDown(event, "brand", entry.name)
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="min-w-0 rounded-lg border border-border bg-card p-4 sm:p-6">
        <h3 className="text-sm font-medium text-muted-foreground mb-4">
          {t("dashboard.byYear")}
        </h3>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={yearData} margin={{ left: -20, right: 4 }}>
            <XAxis
              dataKey="name"
              tick={{ fill: "hsl(0, 0%, 70%)", fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              angle={-45}
              textAnchor="end"
              height={50}
            />
            <YAxis
              tick={{ fill: "hsl(0, 0%, 70%)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              content={(props) => (
                <ChartTooltipContent
                  active={props.active}
                  payload={
                    props.payload as
                      | ReadonlyArray<{ value?: number | string }>
                      | undefined
                  }
                  label={props.label}
                  cardsLabel={cardsLabel}
                />
              )}
              cursor={tooltipCursor}
            />
            <Bar
              dataKey="count"
              name={cardsLabel}
              fill={CHART_COUNT_COLOR}
              radius={[4, 4, 0, 0]}
              className="cursor-pointer"
              onClick={(entry) => drillDown("year", entry)}
            >
              {yearData.map((entry) => (
                <Cell
                  key={entry.name}
                  fill={CHART_COUNT_COLOR}
                  role="link"
                  tabIndex={0}
                  aria-label={`${entry.name} - ${entry.count} ${cardsLabel}`}
                  onClick={() => openCollectionFilter("year", entry.name)}
                  onKeyDown={(event) =>
                    handleChartKeyDown(event, "year", entry.name)
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {chartData.teamData.length > 0 ? (
        <div className="min-w-0 rounded-lg border border-border bg-card p-4 sm:p-6 lg:col-span-2">
          <h3 className="mb-4 text-sm font-medium text-muted-foreground">
            {t("dashboard.byTeam")}
          </h3>
          <TeamChart rows={chartData.teamData} scope={scope} isMobile={isMobile} />
        </div>
      ) : null}

      <div className="min-w-0 rounded-lg border border-border bg-card p-4 sm:p-6 lg:col-span-2">
        <div className="mb-4 flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-medium text-muted-foreground">
            {t("dashboard.bySet")}
          </h3>
          {setDataTruncated && (
            <span className="text-xs text-muted-foreground">
              Top {MOBILE_SET_LIMIT} / {setData.length}
            </span>
          )}
        </div>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart
            data={displaySetData}
            margin={{ left: -20, right: 4, bottom: 8 }}
          >
            <XAxis
              dataKey="name"
              tick={{ fill: "hsl(0, 0%, 70%)", fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              angle={-35}
              textAnchor="end"
              height={56}
              interval={0}
            />
            <YAxis
              tick={{ fill: "hsl(0, 0%, 70%)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              content={(props) => (
                <ChartTooltipContent
                  active={props.active}
                  payload={
                    props.payload as
                      | ReadonlyArray<{ value?: number | string }>
                      | undefined
                  }
                  label={props.label}
                  cardsLabel={cardsLabel}
                />
              )}
              cursor={tooltipCursor}
            />
            <Bar
              dataKey="count"
              name={cardsLabel}
              radius={[4, 4, 0, 0]}
              className="cursor-pointer"
              onClick={(entry) => drillDownSet(entry)}
            >
              {displaySetData.map((entry, i) => (
                <Cell
                  key={entry.name}
                  fill={COLORS[(i + 2) % COLORS.length]}
                  role="link"
                  tabIndex={0}
                  aria-label={`${entry.name} - ${entry.count} ${cardsLabel}`}
                  onClick={() => openSetFilter(entry)}
                  onKeyDown={(event) => {
                    if (isActivationKey(event)) openSetFilter(entry);
                  }}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {acquisitionData.length > 0 ? (
        <div className="min-w-0 rounded-lg border border-border bg-card p-4 sm:p-6 lg:col-span-2">
          <h3 className="text-sm font-medium text-muted-foreground mb-4">
            {t("dashboard.acquisitionTimeline")}
          </h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart
              data={acquisitionData}
              margin={{ left: -20, right: 4, bottom: 8 }}
            >
              <XAxis
                dataKey="name"
                tick={{ fill: "hsl(0, 0%, 70%)", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                angle={-35}
                textAnchor="end"
                height={56}
                interval={isMobile ? "preserveStartEnd" : 0}
              />
              <YAxis
                tick={{ fill: "hsl(0, 0%, 70%)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip
                content={(props) => (
                  <ChartTooltipContent
                    active={props.active}
                    payload={
                      props.payload as
                        | ReadonlyArray<{ value?: number | string }>
                        | undefined
                    }
                    label={props.label}
                    cardsLabel={cardsLabel}
                  />
                )}
                cursor={tooltipCursor}
              />
              <Bar
                dataKey="count"
                name={cardsLabel}
                fill="hsl(262, 83%, 58%)"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : null}

      <div className="min-w-0 rounded-lg border border-border bg-card p-4 sm:p-6 lg:col-span-2">
        <h3 className="text-sm font-medium text-muted-foreground mb-4">
          {t("dashboard.byLeague")}
        </h3>
        {leagueChartData.length > 0 ? (
          <div className="flex flex-col items-center gap-6 sm:flex-row sm:justify-center">
            <ResponsiveContainer width="100%" height={220} className="max-w-[280px]">
              <PieChart>
                <Pie
                  data={leagueChartData}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={90}
                  paddingAngle={2}
                  stroke="none"
                >
                  {leagueChartData.map((entry) => (
                    <Cell
                      key={entry.league}
                      fill={LEAGUE_COLORS[entry.league]}
                      role="link"
                      tabIndex={0}
                      aria-label={`${entry.name} - ${entry.count} ${cardsLabel}`}
                      className="cursor-pointer focus:outline-none"
                      onClick={() =>
                        router.push(withScopeHref(`/collection?tag=${entry.league}`, scope))
                      }
                    />
                  ))}
                </Pie>
                <Tooltip
                  content={(props) => (
                    <ChartTooltipContent
                      active={props.active}
                      payload={
                        props.payload as
                          | ReadonlyArray<{ value?: number | string }>
                          | undefined
                      }
                      label={getDatumName(props.payload?.[0]) ?? undefined}
                      cardsLabel={cardsLabel}
                    />
                  )}
                />
              </PieChart>
            </ResponsiveContainer>
            <ul className="flex flex-col gap-2 text-sm">
              {leagueChartData.map((entry) => {
                const pct =
                  leagueTotal > 0
                    ? Math.round((entry.count / leagueTotal) * 100)
                    : 0;
                return (
                  <li key={entry.league}>
                    <button
                      type="button"
                      onClick={() =>
                        router.push(withScopeHref(`/collection?tag=${entry.league}`, scope))
                      }
                      className="flex items-center gap-2 rounded-md px-1 py-0.5 transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: LEAGUE_COLORS[entry.league] }}
                        aria-hidden
                      />
                      <span className="font-medium">{entry.name}</span>
                      <span className="text-muted-foreground">
                        {entry.count.toLocaleString()} · {pct}%
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {t("dashboard.league.empty")}
          </p>
        )}
      </div>

      <div className="min-w-0 rounded-lg border border-border bg-card p-4 sm:p-6 lg:col-span-2">
        <h3 className="text-sm font-medium text-muted-foreground mb-4">
          {t("dashboard.topPlayers")}
        </h3>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart
            data={playerData}
            layout="vertical"
            margin={{ left: 0, right: 4 }}
          >
            <XAxis
              type="number"
              tick={{ fill: "hsl(0, 0%, 70%)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              tick={{ fill: "hsl(0, 0%, 70%)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={96}
            />
            <Tooltip
              content={(props) => (
                <ChartTooltipContent
                  active={props.active}
                  payload={
                    props.payload as
                      | ReadonlyArray<{ value?: number | string }>
                      | undefined
                  }
                  label={props.label}
                  cardsLabel={cardsLabel}
                />
              )}
              cursor={tooltipCursor}
            />
            <Bar
              dataKey="count"
              name={cardsLabel}
              radius={[0, 4, 4, 0]}
              className="cursor-pointer"
              onClick={(entry) => drillDown("player", entry)}
            >
              {playerData.map((entry, i) => (
                <Cell
                  key={entry.name}
                  fill={COLORS[i % COLORS.length]}
                  role="link"
                  tabIndex={0}
                  aria-label={`${entry.name} - ${entry.count} ${cardsLabel}`}
                  onClick={() => openCollectionFilter("player", entry.name)}
                  onKeyDown={(event) =>
                    handleChartKeyDown(event, "player", entry.name)
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
