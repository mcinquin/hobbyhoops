import {
  buildCollectionConditions,
  parseCollectionPeriod,
  parseCollectionSearchParams,
  type CollectionListQuery,
  type CollectionPeriod,
} from "./collection-query";

/** League shown on the dashboard. */
export type DashboardLeague = "all" | "nba" | "wnba";

/** Dashboard-wide filters, kept in the URL (`?league=wnba&period=12m`). */
export interface DashboardScope {
  league: DashboardLeague;
  /** Period on the date the card was added (`""` = all time). */
  period: CollectionPeriod;
}

/** SQL conditions restricting `cards` rows to a scope (joined with `AND`). */
export interface CardScopeSql {
  clauses: string[];
  params: (string | number)[];
}

export const ALL_TIME_SCOPE: DashboardScope = { league: "all", period: "" };

/** No restriction: every card. */
export const NO_CARD_SCOPE: CardScopeSql = { clauses: [], params: [] };

/** Parses the dashboard scope from URL params; invalid values fall back to "all". */
export function parseDashboardScope(params: URLSearchParams): DashboardScope {
  const league = params.get("league");
  return {
    league: league === "nba" || league === "wnba" ? league : "all",
    period: parseCollectionPeriod(params.get("period")),
  };
}

/** Dashboard URL params of a scope, defaults omitted. */
export function dashboardScopeToSearchParams(scope: DashboardScope): URLSearchParams {
  const params = new URLSearchParams();
  if (scope.league !== "all") params.set("league", scope.league);
  if (scope.period) params.set("period", scope.period);
  return params;
}

/** Whether the scope shows the whole collection. */
export function isAllTimeScope(scope: DashboardScope): boolean {
  return scope.league === "all" && scope.period === "";
}

/** Collection filters equivalent to a scope (league as an `nba` / `wnba` tag). */
export function scopeCollectionFilters(
  scope: DashboardScope
): Pick<CollectionListQuery, "tags" | "period"> {
  return {
    tags: scope.league === "all" ? [] : [scope.league],
    period: scope.period,
  };
}

/**
 * Merges a scope into collection filters: its league tag is added (once) and its
 * period applies.
 */
export function withScopeFilters(
  query: CollectionListQuery,
  scope: DashboardScope
): CollectionListQuery {
  const { tags, period } = scopeCollectionFilters(scope);
  return {
    ...query,
    tags: [...query.tags, ...tags.filter((tag) => !query.tags.includes(tag))],
    period: period || query.period,
  };
}

/** SQL conditions of a scope, built with the collection's own filter rules. */
export function dashboardScopeConditions(
  scope: DashboardScope,
  now: Date = new Date()
): CardScopeSql {
  if (isAllTimeScope(scope)) return NO_CARD_SCOPE;
  const base = parseCollectionSearchParams(new URLSearchParams());
  return buildCollectionConditions(withScopeFilters(base, scope), now);
}

/**
 * Adds the scope to a `/collection?…` drill-down link (league tag, period), so the
 * collection opens on the same cards the widget counted.
 */
export function withScopeHref(href: string, scope: DashboardScope): string {
  if (isAllTimeScope(scope)) return href;
  const url = new URL(href, "http://local");
  const { tags, period } = scopeCollectionFilters(scope);
  const current = url.searchParams.getAll("tag");
  for (const tag of tags) {
    if (!current.includes(tag)) url.searchParams.append("tag", tag);
  }
  if (period) url.searchParams.set("period", period);
  return `${url.pathname}?${url.searchParams.toString()}`;
}
