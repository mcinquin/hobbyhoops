import { describe, expect, it } from "vitest";
import {
  dashboardScopeConditions,
  dashboardScopeToSearchParams,
  parseDashboardScope,
  withScopeFilters,
  withScopeHref,
} from "./dashboard-scope";
import { parseCollectionSearchParams } from "./collection-query";

const NOW = new Date(2026, 10, 29, 12, 0, 0);

describe("parseDashboardScope", () => {
  it("parses league and period", () => {
    expect(parseDashboardScope(new URLSearchParams("league=wnba&period=12m"))).toEqual({
      league: "wnba",
      period: "12m",
    });
    expect(parseDashboardScope(new URLSearchParams("period=2024")).period).toBe("2024");
  });

  it("falls back to the whole collection on invalid values", () => {
    expect(parseDashboardScope(new URLSearchParams("league=nhl&period=last-week"))).toEqual({
      league: "all",
      period: "",
    });
  });

  it("round-trips through the URL, defaults omitted", () => {
    const scope = { league: "nba", period: "2025" } as const;
    expect(parseDashboardScope(dashboardScopeToSearchParams(scope))).toEqual(scope);
    expect(dashboardScopeToSearchParams({ league: "all", period: "" }).toString()).toBe("");
  });
});

describe("dashboardScopeConditions", () => {
  it("adds nothing for the whole collection", () => {
    expect(dashboardScopeConditions({ league: "all", period: "" }, NOW)).toEqual({
      clauses: [],
      params: [],
    });
  });

  it("uses the collection rules for league and period", () => {
    expect(dashboardScopeConditions({ league: "wnba", period: "12m" }, NOW)).toEqual({
      clauses: ["wnba = 1", "opening_date_sort BETWEEN ? AND ?"],
      params: [20251129, 20261129],
    });
    expect(dashboardScopeConditions({ league: "nba", period: "2024" }, NOW)).toEqual({
      clauses: ["wnba = 0", "opening_date_sort BETWEEN ? AND ?"],
      params: [20240101, 20241231],
    });
  });
});

describe("withScopeFilters", () => {
  it("adds the league tag once and the period", () => {
    const base = parseCollectionSearchParams(new URLSearchParams("tag=wnba&tag=rookie"));
    const merged = withScopeFilters(base, { league: "wnba", period: "12m" });
    expect(merged.tags).toEqual(["wnba", "rookie"]);
    expect(merged.period).toBe("12m");
  });
});

describe("withScopeHref", () => {
  it("leaves links untouched for the whole collection", () => {
    expect(withScopeHref("/collection?tag=rookie", { league: "all", period: "" })).toBe(
      "/collection?tag=rookie"
    );
  });

  it("carries league and period into collection links", () => {
    const href = withScopeHref("/collection?brand=Panini&set=Prizm", {
      league: "wnba",
      period: "2025",
    });
    const query = parseCollectionSearchParams(new URL(href, "http://x").searchParams);
    expect(query.brand).toBe("Panini");
    expect(query.set).toBe("Prizm");
    expect(query.tags).toEqual(["wnba"]);
    expect(query.period).toBe("2025");
  });

  it("does not duplicate a league tag already in the link", () => {
    const href = withScopeHref("/collection?tag=nba", { league: "nba", period: "" });
    expect(new URL(href, "http://x").searchParams.getAll("tag")).toEqual(["nba"]);
  });
});
