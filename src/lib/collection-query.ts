import { z } from "zod";
import { buildFtsMatchQuery } from "@/lib/card-search-fts";

export {
  setsForBrandFilter,
  variationsForFilters,
} from "@/lib/reference-suggestions";

export const COLLECTION_PAGE_SIZE = 50;
const COLLECTION_MAX_PAGE_SIZE = 100;
export const ADMIN_CARDS_PAGE_SIZE = 30;

export type CollectionTagValue =
  | "rookie"
  | "autograph"
  | "memorabilia"
  | "numbered"
  | "tradable"
  | "nba"
  | "wnba"
  | "investment";

export const COLLECTION_TAG_VALUES: CollectionTagValue[] = [
  "rookie",
  "autograph",
  "memorabilia",
  "numbered",
  "tradable",
  "nba",
  "wnba",
  "investment",
];

export type CollectionSortKey =
  | "player"
  | "team"
  | "year"
  | "brand"
  | "set"
  | "variation"
  | "serialNumber"
  | "grading";

const sortKeySchema = z.enum([
  "player",
  "team",
  "year",
  "brand",
  "set",
  "variation",
  "serialNumber",
  "grading",
]);

const tagValueSchema = z.enum([
  "rookie",
  "autograph",
  "memorabilia",
  "numbered",
  "tradable",
  "nba",
  "wnba",
  "investment",
]);

const filterValueSchema = z.string().trim().max(128).catch("");

/** Upper bound accepted for a print-run filter (`serialMin` / `serialMax`). */
const SERIAL_FILTER_MAX = 100_000;

/**
 * Period on the date the card was added (`opening_date`): last 12 months, one calendar
 * year (`"2024"`), or all time (`""`).
 */
export type CollectionPeriod = "" | "12m" | `${number}`;

const PERIOD_YEAR_REGEX = /^(19|20)\d{2}$/;

/** Validates a period URL param (`12m` or a 4-digit year); anything else is all time. */
export function parseCollectionPeriod(raw: string | null | undefined): CollectionPeriod {
  const value = raw?.trim() ?? "";
  if (value === "12m") return "12m";
  if (PERIOD_YEAR_REGEX.test(value)) return value as `${number}`;
  return "";
}

/** `YYYYMMDD` integer of a date (local time), as stored in `opening_date_sort`. */
function toDateSortValue(date: Date): number {
  return date.getFullYear() * 10_000 + (date.getMonth() + 1) * 100 + date.getDate();
}

/**
 * Inclusive `opening_date_sort` bounds of a period, or null for all time. The last 12
 * months run from the same day one year ago up to today.
 */
export function periodDateSortRange(
  period: CollectionPeriod,
  now: Date = new Date()
): { from: number; to: number } | null {
  if (period === "") return null;
  if (period === "12m") {
    const start = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
    return { from: toDateSortValue(start), to: toDateSortValue(now) };
  }
  const year = Number(period);
  return { from: year * 10_000 + 101, to: year * 10_000 + 1231 };
}

/** Position of the card's serial in its print run (`first` = #1, `last` = #N of N). */
export type SerialPositionFilter = "" | "first" | "last";

const serialPositionSchema = z.enum(["first", "last"]);

/** Positive integer from a URL param, or null when missing / invalid. */
function parseSerialBound(raw: string | null): number | null {
  if (!raw || !/^\d+$/.test(raw.trim())) return null;
  const value = Number.parseInt(raw, 10);
  return value >= 1 && value <= SERIAL_FILTER_MAX ? value : null;
}

function parseCollectionTags(params: URLSearchParams): CollectionTagValue[] {
  const seen = new Set<CollectionTagValue>();
  const tags: CollectionTagValue[] = [];
  for (const raw of params.getAll("tag")) {
    const parsed = tagValueSchema.safeParse(raw);
    if (parsed.success && !seen.has(parsed.data)) {
      seen.add(parsed.data);
      tags.push(parsed.data);
    }
  }
  return tags;
}

export interface CollectionListQuery {
  search: string;
  player: string;
  team: string;
  year: string;
  brand: string;
  set: string;
  variation: string;
  /** Filtres cumulés (ET) : ex. rookie + autograph = RC et Auto. */
  tags: CollectionTagValue[];
  /** Minimum print run (`serial_total`), inclusive; null = no lower bound. */
  serialMin: number | null;
  /** Maximum print run (`serial_total`), inclusive; null = no upper bound. */
  serialMax: number | null;
  /** First (#1) or last (#N/N) serial of a numbered run, excluding 1/1. */
  serialPosition: SerialPositionFilter;
  /** Period on the date the card was added; cards without a date are left out. */
  period: CollectionPeriod;
  page: number;
  pageSize: number;
  sort: CollectionSortKey;
  sortDesc: boolean;
}

interface CollectionSqlClause {
  whereSql: string;
  params: (string | number)[];
}

export const COLLECTION_SORT_SQL: Record<CollectionSortKey, string> = {
  player: "player",
  team: "team",
  year: "year",
  brand: "brand",
  set: "set_name",
  variation: "variation",
  serialNumber: "serial_number",
  grading: "grading",
};

function escapeLike(value: string): string {
  return value.replace(/[%_\\]/g, "\\$&");
}

/**
 * Set (and its variation) filters are scoped to a brand: without a brand they
 * are dropped, whether they come from the URL or from a filter update.
 */
export function withBrandScopedFilters<T extends Pick<CollectionListQuery, "brand" | "set" | "variation">>(
  query: T
): T {
  if (query.brand.trim() || !query.set) return query;
  return { ...query, set: "", variation: "" };
}

/** Text filters a column combobox can set from the collection / admin tables. */
export type CollectionColumnFilterKey =
  | "player"
  | "team"
  | "year"
  | "brand"
  | "set"
  | "variation";

/**
 * Filter patch for one column, cascading down the catalog hierarchy:
 * changing the brand resets set and variation, clearing the set resets the variation.
 */
export function columnFilterPatch(
  key: CollectionColumnFilterKey,
  value: string
): Partial<CollectionListQuery> {
  if (key === "brand") return { brand: value, set: "", variation: "" };
  if (key === "set") return value.trim() ? { set: value } : { set: "", variation: "" };
  return { [key]: value };
}

/**
 * Short label of a print-run range: `1/1`, `/2–/10`, `≤ /99`, `≥ /200` (null without bounds).
 */
export function formatSerialRangeLabel(
  min: number | null,
  max: number | null
): string | null {
  if (min == null && max == null) return null;
  if (min === 1 && max === 1) return "1/1";
  if (min != null && max != null) return min === max ? `/${min}` : `/${min}–/${max}`;
  if (max != null) return `≤ /${max}`;
  return `≥ /${min}`;
}

/** Parses and validates collection filters from URL params, with safe defaults. */
export function parseCollectionSearchParams(
  params: URLSearchParams
): CollectionListQuery {
  const pageRaw = Number.parseInt(params.get("page") ?? "1", 10);
  const page = Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1;
  const pageSizeRaw = Number.parseInt(params.get("pageSize") ?? "", 10);
  const pageSize =
    Number.isFinite(pageSizeRaw) && pageSizeRaw > 0
      ? Math.min(pageSizeRaw, COLLECTION_MAX_PAGE_SIZE)
      : COLLECTION_PAGE_SIZE;

  const sort = sortKeySchema.catch("player").parse(params.get("sort") ?? "player");
  const sortDesc = params.get("sortDir") === "desc";

  return withBrandScopedFilters({
    search: filterValueSchema.parse(params.get("q") ?? ""),
    player: filterValueSchema.parse(params.get("player") ?? ""),
    team: filterValueSchema.parse(params.get("team") ?? ""),
    year: filterValueSchema.parse(params.get("year") ?? ""),
    brand: filterValueSchema.parse(params.get("brand") ?? ""),
    set: filterValueSchema.parse(params.get("set") ?? ""),
    variation: filterValueSchema.parse(params.get("variation") ?? ""),
    tags: parseCollectionTags(params),
    serialMin: parseSerialBound(params.get("serialMin")),
    serialMax: parseSerialBound(params.get("serialMax")),
    serialPosition: serialPositionSchema.safeParse(params.get("serialPosition")).data ?? "",
    period: parseCollectionPeriod(params.get("period")),
    page,
    pageSize,
    sort,
    sortDesc,
  });
}

/**
 * Serialises the filters only (search, columns, tags, print run, period) to URL params,
 * defaults omitted; pagination and sort are left out.
 */
export function collectionFiltersToSearchParams(
  query: CollectionListQuery
): URLSearchParams {
  const params = new URLSearchParams();
  if (query.search) params.set("q", query.search);
  if (query.player) params.set("player", query.player);
  if (query.team) params.set("team", query.team);
  if (query.year) params.set("year", query.year);
  if (query.brand) params.set("brand", query.brand);
  if (query.set) params.set("set", query.set);
  if (query.variation) params.set("variation", query.variation);
  for (const tag of query.tags) {
    params.append("tag", tag);
  }
  if (query.serialMin != null) params.set("serialMin", String(query.serialMin));
  if (query.serialMax != null) params.set("serialMax", String(query.serialMax));
  if (query.serialPosition) params.set("serialPosition", query.serialPosition);
  if (query.period) params.set("period", query.period);
  return params;
}

/** Parameterised SQL `WHERE` clause for the collection filters (full-text search included). */
export function buildCollectionWhereClause(
  query: CollectionListQuery,
  now: Date = new Date()
): CollectionSqlClause {
  const { clauses, params } = buildCollectionConditions(query, now);
  const whereSql = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  return { whereSql, params };
}

/**
 * SQL conditions (to be joined with `AND`) and their parameters for the collection
 * filters; shared by the collection list and the dashboard scope.
 */
export function buildCollectionConditions(
  query: CollectionListQuery,
  now: Date = new Date()
): { clauses: string[]; params: (string | number)[] } {
  const clauses: string[] = [];
  const params: (string | number)[] = [];

  const ftsMatch = buildFtsMatchQuery(query.search);
  if (ftsMatch) {
    clauses.push(
      "rowid IN (SELECT rowid FROM cards_fts WHERE cards_fts MATCH ?)"
    );
    params.push(ftsMatch);
  }

  if (query.player.trim()) {
    clauses.push("LOWER(player) LIKE ? ESCAPE '\\'");
    params.push(`%${escapeLike(query.player.trim().toLowerCase())}%`);
  }
  if (query.team.trim()) {
    clauses.push("LOWER(team) LIKE ? ESCAPE '\\'");
    params.push(`%${escapeLike(query.team.trim().toLowerCase())}%`);
  }
  if (query.year) {
    clauses.push("year = ?");
    params.push(query.year);
  }
  if (query.brand.trim()) {
    clauses.push("LOWER(brand) = ?");
    params.push(query.brand.trim().toLowerCase());
  }
  if (query.set.trim()) {
    clauses.push("LOWER(set_name) = ?");
    params.push(query.set.trim().toLowerCase());
  }
  if (query.variation.trim()) {
    clauses.push("LOWER(variation) = ?");
    params.push(query.variation.trim().toLowerCase());
  }

  if (query.serialMin != null) {
    clauses.push("serial_total >= ?");
    params.push(query.serialMin);
  }
  if (query.serialMax != null) {
    clauses.push("serial_total <= ?");
    params.push(query.serialMax);
  }
  if (query.serialPosition === "first") {
    clauses.push("serial_current = 1 AND serial_total > 1");
  } else if (query.serialPosition === "last") {
    clauses.push("serial_current = serial_total AND serial_total > 1");
  }

  for (const tag of query.tags) {
    switch (tag) {
      case "rookie":
        clauses.push("rookie = 1");
        break;
      case "autograph":
        clauses.push("autograph = 1");
        break;
      case "memorabilia":
        clauses.push("memorabilia = 1");
        break;
      case "numbered":
        clauses.push("serial_number IS NOT NULL AND serial_number != ''");
        break;
      case "tradable":
        clauses.push("tradable = 1");
        break;
      case "wnba":
        clauses.push("wnba = 1");
        break;
      case "nba":
        clauses.push("wnba = 0");
        break;
      case "investment":
        clauses.push("investment = 1");
        break;
      default:
        break;
    }
  }

  const range = periodDateSortRange(query.period, now);
  if (range) {
    clauses.push("opening_date_sort BETWEEN ? AND ?");
    params.push(range.from, range.to);
  }

  return { clauses, params };
}

