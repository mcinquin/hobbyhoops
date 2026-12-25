"use client";

import type { KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  teamCollectionHref,
  type TeamChartRow,
  type TeamLeague,
} from "@/lib/dashboard-chart-data";
import { withScopeHref, type DashboardScope } from "@/lib/dashboard-scope";
import { useTranslations } from "@/i18n/client";

const TEAM_COLORS: Record<TeamLeague | "others", string> = {
  nba: "hsl(199, 89%, 48%)",
  wnba: "hsl(24, 95%, 53%)",
  mixed: "hsl(38, 92%, 50%)",
  others: "hsl(220, 9%, 46%)",
};

const ROW_HEIGHT = 30;

interface TeamChartProps {
  rows: TeamChartRow[];
  scope: DashboardScope;
  isMobile: boolean;
}

type TeamDatum = TeamChartRow & { name: string };

function truncate(label: string, max: number): string {
  return label.length > max ? `${label.slice(0, max - 1)}…` : label;
}

/**
 * Horizontal "Cards by team" chart (long team names stay readable on mobile). Each team
 * bar opens the collection filtered on it; the "Others" bar is not a link.
 */
export function TeamChart({ rows, scope, isMobile }: TeamChartProps) {
  const t = useTranslations();
  const router = useRouter();
  const cardsLabel = t("common.cardsLabel");
  const othersLabel = t("dashboard.teams.others");

  const data: TeamDatum[] = rows.map((row) => ({
    ...row,
    name: row.kind === "team" ? row.name : othersLabel,
  }));
  const leagues = new Set(
    rows.flatMap((row) => (row.kind === "team" ? [row.league] : []))
  );

  function open(row: TeamDatum): void {
    if (row.kind === "team") router.push(withScopeHref(teamCollectionHref(row.name), scope));
  }

  function onKeyDown(event: KeyboardEvent<SVGElement>, row: TeamDatum): void {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    open(row);
  }

  return (
    <>
      <ResponsiveContainer width="100%" height={data.length * ROW_HEIGHT + 24}>
        <BarChart data={data} layout="vertical" margin={{ left: 0, right: 12 }}>
          <XAxis
            type="number"
            tick={{ fill: "hsl(0, 0%, 70%)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={isMobile ? 112 : 168}
            interval={0}
            tick={{ fill: "hsl(0, 0%, 70%)", fontSize: 11 }}
            tickFormatter={(label: string) => truncate(label, isMobile ? 16 : 26)}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: "hsl(38, 92%, 50%, 0.12)" }}
            content={({ active, payload }) => {
              const row = payload?.[0]?.payload as TeamDatum | undefined;
              if (!active || !row) return null;
              return (
                <div className="rounded-lg border border-[hsl(0,0%,20%)] bg-[hsl(0,0%,12%)] px-3 py-2 text-sm shadow-md">
                  <p className="mb-1 text-[hsl(0,0%,70%)]">{row.name}</p>
                  <p className="font-medium text-amber-500">
                    {cardsLabel} : {row.count}
                  </p>
                  {row.kind === "team" && row.topPlayer ? (
                    <p className="mt-1 text-xs text-[hsl(0,0%,80%)]">
                      {t("dashboard.teams.topPlayer", {
                        player: row.topPlayer.name,
                        count: row.topPlayer.count,
                      })}
                    </p>
                  ) : null}
                  {row.kind === "others" ? (
                    <p className="mt-1 text-xs text-[hsl(0,0%,80%)]">
                      {t("dashboard.teams.othersHint", { count: row.teamCount })}
                    </p>
                  ) : null}
                </div>
              );
            }}
          />
          <Bar dataKey="count" name={cardsLabel} radius={[0, 4, 4, 0]} className="cursor-pointer">
            {data.map((row) =>
              row.kind === "team" ? (
                <Cell
                  key={`team-${row.name}`}
                  fill={TEAM_COLORS[row.league]}
                  role="link"
                  tabIndex={0}
                  aria-label={`${row.name} - ${row.count} ${cardsLabel}`}
                  onClick={() => open(row)}
                  onKeyDown={(event) => onKeyDown(event, row)}
                />
              ) : (
                <Cell
                  key="others"
                  fill={TEAM_COLORS.others}
                  aria-label={`${othersLabel} - ${row.count} ${cardsLabel}`}
                  className="cursor-default"
                />
              )
            )}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      {leagues.size > 1 ? (
        <ul className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
          {(["nba", "wnba", "mixed"] as const)
            .filter((league) => leagues.has(league))
            .map((league) => (
              <li key={league} className="flex items-center gap-1.5">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: TEAM_COLORS[league] }}
                  aria-hidden
                />
                {t(`dashboard.teams.league.${league}`)}
              </li>
            ))}
        </ul>
      ) : null}
    </>
  );
}
