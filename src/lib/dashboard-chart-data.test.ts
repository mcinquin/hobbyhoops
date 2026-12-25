import { describe, expect, it } from "vitest";
import {
  buildTeamChartData,
  teamCollectionHref,
  buildPrintRunTierData,
  buildSetChartData,
  PRINT_RUN_TIERS,
  printRunCollectionHref,
  printRunTierLabel,
  serialPositionCollectionHref,
  referenceBrandSets,
  setCollectionHref,
} from "./dashboard-chart-data";
import { parseCollectionSearchParams } from "./collection-query";
import type { References } from "./types";

describe("referenceBrandSets", () => {
  it("lists trimmed brand + set pairs and skips blanks", () => {
    const references = {
      brandSets: { " Panini ": [" Prizm ", ""], "": ["Orphan"] },
    } as unknown as References;
    expect(referenceBrandSets(references)).toEqual([
      { brand: "Panini", set: "Prizm" },
    ]);
  });
});

describe("buildSetChartData", () => {
  it("keeps raw brand and set next to the display label", () => {
    const data = buildSetChartData(
      [
        { brand: "Panini", set: "Prizm" },
        { brand: "Topps", set: "Chrome" },
      ],
      [{ brand: "Panini", set: "Prizm", count: 3 }]
    );
    expect(data).toEqual([
      { name: "Panini · Prizm", brand: "Panini", set: "Prizm", count: 3 },
      { name: "Topps · Chrome", brand: "Topps", set: "Chrome", count: 0 },
    ]);
  });

  it("adds pairs found only in the cards", () => {
    const data = buildSetChartData(
      [],
      [{ brand: " Upper Deck ", set: " SP ", count: 2 }]
    );
    expect(data).toEqual([
      { name: "Upper Deck · SP", brand: "Upper Deck", set: "SP", count: 2 },
    ]);
  });
});

describe("setCollectionHref", () => {
  it("links to the collection filtered on both brand and set", () => {
    const href = setCollectionHref({ brand: "Panini", set: "Prizm" });
    const params = new URL(href, "http://localhost").searchParams;
    expect(href.startsWith("/collection?")).toBe(true);
    expect(parseCollectionSearchParams(params)).toMatchObject({
      brand: "Panini",
      set: "Prizm",
    });
  });

  it("encodes special characters", () => {
    const href = setCollectionHref({ brand: "Panini", set: "Hoops & Co" });
    expect(href).toBe("/collection?brand=Panini&set=Hoops+%26+Co");
  });
});

describe("buildPrintRunTierData", () => {
  it("buckets print runs into inclusive tiers, zero tiers included", () => {
    const tiers = buildPrintRunTierData([
      { serialTotal: 1, count: 2 },
      { serialTotal: 5, count: 1 },
      { serialTotal: 10, count: 3 },
      { serialTotal: 25, count: 4 },
      { serialTotal: 99, count: 7 },
      { serialTotal: 199, count: 1 },
      { serialTotal: 200, count: 2 },
      { serialTotal: 5000, count: 1 },
    ]);
    expect(tiers.map((row) => [row.tier, row.count])).toEqual([
      ["oneOfOne", 2],
      ["upTo10", 4],
      ["upTo25", 4],
      ["upTo99", 7],
      ["upTo199", 1],
      ["over199", 3],
    ]);
    expect(buildPrintRunTierData([]).every((row) => row.count === 0)).toBe(true);
  });

  it("covers every print run exactly once", () => {
    for (let total = 1; total <= 1000; total += 1) {
      const matches = PRINT_RUN_TIERS.filter(
        ({ min, max }) => total >= min && (max === null || total <= max)
      );
      expect(matches).toHaveLength(1);
    }
  });
});

describe("print-run drill-down", () => {
  it("links each tier to the matching collection filter", () => {
    for (const tier of PRINT_RUN_TIERS) {
      const href = printRunCollectionHref(tier);
      const query = parseCollectionSearchParams(
        new URL(href, "http://localhost").searchParams
      );
      expect(query.serialMin).toBe(tier.min);
      expect(query.serialMax).toBe(tier.max);
    }
  });

  it("links the special serial tiles", () => {
    const query = parseCollectionSearchParams(
      new URL(serialPositionCollectionHref("last"), "http://localhost").searchParams
    );
    expect(query.serialPosition).toBe("last");
  });

  it("labels the tiers", () => {
    expect(PRINT_RUN_TIERS.map(printRunTierLabel)).toEqual([
      "1/1",
      "≤ /10",
      "≤ /25",
      "≤ /99",
      "≤ /199",
      "> /199",
    ]);
  });
});

describe("buildTeamChartData", () => {
  const counts = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ team: `Team ${String(i).padStart(2, "0")}`, count: 100 - i, wnba: 0 }));

  it("keeps the top teams and sums the rest into one Others bar", () => {
    const rows = buildTeamChartData(counts(14), [], 10);
    expect(rows).toHaveLength(11);
    expect(rows.slice(0, 10).every((row) => row.kind === "team")).toBe(true);
    expect(rows[10]).toEqual({ kind: "others", count: 90 + 89 + 88 + 87, teamCount: 4 });
    const total = rows.reduce((sum, row) => sum + row.count, 0);
    expect(total).toBe(counts(14).reduce((sum, row) => sum + row.count, 0));
  });

  it("shows a single remaining team instead of an Others bar", () => {
    const rows = buildTeamChartData(counts(11), [], 10);
    expect(rows).toHaveLength(11);
    expect(rows.some((row) => row.kind === "others")).toBe(false);
  });

  it("sorts by count then name, and drops empty teams", () => {
    const rows = buildTeamChartData(
      [
        { team: "Spurs", count: 3, wnba: 0 },
        { team: "Fever", count: 5, wnba: 5 },
        { team: "Hawks", count: 3, wnba: 0 },
        { team: "  ", count: 9, wnba: 0 },
      ],
      []
    );
    expect(rows.map((row) => (row.kind === "team" ? row.name : "others"))).toEqual([
      "Fever",
      "Hawks",
      "Spurs",
    ]);
  });

  it("flags each team's league and attaches its most collected player", () => {
    const rows = buildTeamChartData(
      [
        { team: "Fever", count: 4, wnba: 4 },
        { team: "Spurs", count: 3, wnba: 0 },
        { team: "Mixed", count: 2, wnba: 1 },
      ],
      [{ team: "Fever", player: "Caitlin Clark", count: 3 }]
    );
    expect(rows[0]).toEqual({
      kind: "team",
      name: "Fever",
      count: 4,
      league: "wnba",
      topPlayer: { name: "Caitlin Clark", count: 3 },
    });
    expect(rows[1]).toMatchObject({ league: "nba", topPlayer: null });
    expect(rows[2]).toMatchObject({ league: "mixed" });
  });

  it("links a team to the collection team filter", () => {
    const query = parseCollectionSearchParams(
      new URL(teamCollectionHref("San Antonio Spurs"), "http://localhost").searchParams
    );
    expect(query.team).toBe("San Antonio Spurs");
  });
});
