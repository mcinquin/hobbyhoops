import "server-only";

import {
  Card,
  FrNbaPlayer,
  FrNbaPlayerWrite,
  References,
  WantedBlock,
  type CardsPageResult,
  type CollectionStats,
  type DashboardChartData,
  type RarityStats,
  type DuplicateCardGroup,
  type PlayerCardGroup,
  type PlayerPageSummary,
  type PlayerSummaryRow,
  type ReferencesFilterIndex,
} from "./types";
import { getCachedReferences } from "./references-cache";
import {
  insertShareLink,
  readActiveShareLinkByHash,
  readShareLinks,
  recordShareLinkView,
  revokeShareLink,
} from "./db";
import {
  SHARE_LINK_MAX_CARDS,
  shareLinkExpiry,
  toPublicSaleCard,
  type PublicSaleCard,
  type ShareLink,
} from "./share-links";
import {
  createShareLinkId,
  createShareToken,
  hashShareToken,
  isShareTokenFormat,
} from "./share-link-token";
import {
  ALL_TIME_SCOPE,
  dashboardScopeConditions,
  withScopeFilters,
  type DashboardScope,
} from "./dashboard-scope";
import {
  COLLECTION_HITS,
  hitCollectionQuery,
  type CollectionHitId,
} from "./collection-hits";
import {
  buildCollectionSpending,
  type CollectionSpending,
} from "./collection-spending";
import {
  buildInvestmentPortfolio,
  type CardValuation,
  type InvestmentPortfolio,
} from "./investment-portfolio";
import { DEFAULT_CURRENCY } from "./money";
import { MANUAL_VALUATION_SOURCE } from "./valuation/provider";
import { deleteAllCardPhotos, deleteLocalPhotoIfStored } from "./card-photo-storage";
import {
  buildCollectionWhereClause,
  collectionFiltersToSearchParams,
  COLLECTION_SORT_SQL,
  parseCollectionSearchParams,
  type CollectionListQuery,
} from "./collection-query";
import {
  countCards,
  deleteCard,
  getDatabaseHealth,
  getNextCardId,
  insertCard,
  queryAllCards,
  queryCardsPage,
  readCardById,
  readAcquisitionTimeline,
  readPrintRunCounts,
  readOpeningYears,
  readRarestCards,
  readSpecialSerialCounts,
  readSpendingByMonth,
  readSpendingGroups,
  readCardCountsByBrand,
  readCardCountsBySet,
  readCardCountsByTeam,
  readTopPlayerByTeam,
  readCardCountsByYear,
  readCardsByIds,
  readDuplicateGroupRows,
  readLeagueCounts,
  readPlayerCardGroups,
  readPlayerPageSummary,
  readCollectionStats,
  readFrNbaPlayers,
  readPlayerSummaries,
  readRecentCards,
  readReferencesState,
  readTopPlayerCounts,
  readWantedBlocks,
  readWantedEntryById,
  readShipmentById,
  deleteWantedEntry,
  deleteShipment,
  insertFrNbaPlayer,
  insertShipment,
  insertWantedEntry,
  readShipments,
  updateCard,
  updateFrNbaPlayer,
  updateShipment,
  writeReferencesState,
  readInvestmentCards,
  readInvestmentValuations,
  readCardValuations,
  insertCardValuation,
  deleteCardValuation,
} from "./db";
import {
  buildChartCountData,
  chartDataWithCards,
  referenceBrandSets,
  buildSetChartData,
  buildPrintRunTierData,
  buildTeamChartData,
} from "./dashboard-chart-data";
import {
  CARD_CSV_MAX_ROWS,
  type CardCsvImportMode,
  type CardCsvImportResult,
  cardsToCsv,
  csvRowToWritePayload,
  parseCardCsv,
} from "./card-csv";
import { normalizeCardSerialFields } from "./card-serial";
import {
  cardCreateSchema,
  cardUpdateSchema,
  formatZodError,
} from "./card-schema";
import { formatTodayOpeningDateFr } from "./opening-date";
import { syncReferencesFromCard } from "./reference-mutations";
import type { Translator } from "@/i18n/translator";
import { mapAcquisitionTimelineRows } from "./acquisition-timeline";
import { buildDuplicateGroups } from "./card-duplicates";
import type { Locale } from "@/i18n/config";

function toReferencesFilterIndex(refs: References): ReferencesFilterIndex {
  return {
    players: refs.players,
    teams: refs.teams,
    years: refs.years,
    brands: refs.brands,
    brandSets: refs.brandSets,
    setVariations: refs.setVariations,
  };
}

/** One page of the filtered collection; the requested page is clamped to the last page. */
export function getCollectionPage(query: CollectionListQuery): CardsPageResult {
  const { whereSql, params } = buildCollectionWhereClause(query);
  const totalCount = countCards(whereSql, params);
  const pageCount = Math.max(1, Math.ceil(totalCount / query.pageSize));
  const page = Math.min(query.page, pageCount);
  const offset = (page - 1) * query.pageSize;
  const sortColumn = COLLECTION_SORT_SQL[query.sort];
  const cards = queryCardsPage(whereSql, params, {
    sortColumn,
    sortDesc: query.sortDesc,
    limit: query.pageSize,
    offset,
  });

  return { cards, totalCount, pageCount, page, pageSize: query.pageSize };
}

/** Collection-wide totals for the dashboard. */
export function getCollectionStats(scope: DashboardScope = ALL_TIME_SCOPE): CollectionStats {
  return readCollectionStats(dashboardScopeConditions(scope));
}

/** The most recently opened cards. */
export function getRecentCards(limit = 8, scope: DashboardScope = ALL_TIME_SCOPE) {
  return readRecentCards(limit, dashboardScopeConditions(scope));
}

/** Years in which cards were added, newest first (dashboard period picker). */
export function getOpeningYears(): number[] {
  return readOpeningYears();
}

/** One aggregated row per player for the players index. */
export function getPlayerSummaries(): PlayerSummaryRow[] {
  return readPlayerSummaries();
}

/** Summary counters and grouped cards for a player's page. */
export function getPlayerPageData(player: string): {
  summary: PlayerPageSummary | null;
  groups: PlayerCardGroup[];
} {
  return {
    summary: readPlayerPageSummary(player),
    groups: readPlayerCardGroups(player),
  };
}

/** Lookup tables derived from the references, used by the collection filters. */
export function getReferencesFilterIndex(): ReferencesFilterIndex {
  return toReferencesFilterIndex(getReferences());
}

/** All dashboard chart series, with labels resolved against the references and locale. */
export function getDashboardChartData(
  references: References,
  locale: Locale,
  scope: DashboardScope = ALL_TIME_SCOPE
): DashboardChartData {
  const cardScope = dashboardScopeConditions(scope);
  const brandCounts = readCardCountsByBrand(cardScope);
  const yearCounts = readCardCountsByYear(cardScope);
  const setCounts = readCardCountsBySet(cardScope);
  const playerCounts = readTopPlayerCounts(10, cardScope);
  const teamData = buildTeamChartData(
    readCardCountsByTeam(cardScope),
    readTopPlayerByTeam(cardScope)
  );

  const brandData = chartDataWithCards(
    buildChartCountData(references.brands, brandCounts)
  ).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const yearData = chartDataWithCards(
    buildChartCountData(references.years, yearCounts)
  ).sort((a, b) => a.name.localeCompare(b.name));

  const setData = chartDataWithCards(
    buildSetChartData(referenceBrandSets(references), setCounts)
  ).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const acquisitionData = mapAcquisitionTimelineRows(
    readAcquisitionTimeline(cardScope).map((row) => ({
      month_key: Number(row.name),
      count: row.count,
    })),
    locale
  );

  const { nba, wnba } = readLeagueCounts(cardScope);
  const leagueData = [
    { league: "nba" as const, count: nba },
    { league: "wnba" as const, count: wnba },
  ];

  return {
    brandData,
    yearData,
    setData,
    playerData: playerCounts,
    acquisitionData,
    leagueData,
    teamData,
  };
}

/** Card count of each dashboard hit (RPA, RC auto, numbered auto, /10 or less). */
export function getHitCounts(scope: DashboardScope = ALL_TIME_SCOPE): Record<CollectionHitId, number> {
  return Object.fromEntries(
    COLLECTION_HITS.map((hit) => {
      const { whereSql, params } = buildCollectionWhereClause(
        withScopeFilters(hitCollectionQuery(hit), scope)
      );
      return [hit.id, countCards(whereSql, params)];
    })
  ) as Record<CollectionHitId, number>;
}

/** Rarity stats for the dashboard: print-run tiers, #1 / last-of-run counts, rarest cards. */
export function getRarityStats(rarestLimit = 10, scope: DashboardScope = ALL_TIME_SCOPE): RarityStats {
  const cardScope = dashboardScopeConditions(scope);
  const { first, last } = readSpecialSerialCounts(cardScope);
  return {
    tiers: buildPrintRunTierData(readPrintRunCounts(cardScope)),
    firstOfRun: first,
    lastOfRun: last,
    rarest: readRarestCards(rarestLimit, cardScope),
  };
}

/** Purchase spending summary for the dashboard (totals per currency, monthly, averages). */
export function getCollectionSpending(
  totalCards: number,
  locale: Locale
): CollectionSpending {
  return buildCollectionSpending(
    {
      totalCards,
      groups: readSpendingGroups(),
      months: readSpendingByMonth(),
    },
    locale
  );
}

/** Investment cards with their cost, latest value and gains (investments page, dashboard tile). */
export function getInvestmentPortfolio(
  locale: Locale,
  scope: DashboardScope = ALL_TIME_SCOPE
): InvestmentPortfolio {
  const cardScope = dashboardScopeConditions(scope);
  return buildInvestmentPortfolio(
    {
      cards: readInvestmentCards(cardScope),
      valuations: readInvestmentValuations(cardScope),
    },
    locale
  );
}

/** Readings of a card, latest first. */
export function getCardValuations(cardId: string): CardValuation[] {
  return readCardValuations(cardId);
}

/**
 * Adds a manual reading to a card, in the card's currency.
 *
 * @returns the reading, or null when the card does not exist.
 */
export function addCardValuation(
  cardId: string,
  input: { valueCents: number; valuedAt: string; note: string }
): CardValuation | null {
  const card = readCardById(cardId);
  if (!card) return null;
  return insertCardValuation({
    cardId,
    valueCents: input.valueCents,
    currency: card.purchaseCurrency ?? DEFAULT_CURRENCY,
    valuedAt: input.valuedAt,
    source: MANUAL_VALUATION_SOURCE,
    note: input.note,
  });
}

/** Removes a reading of a card; false when it does not exist. */
export function removeCardValuation(cardId: string, valuationId: number): boolean {
  return deleteCardValuation(cardId, valuationId);
}

/**
 * Records (or clears, with `null`) the sale of an investment card. The card currency is
 * kept, or set to the default one when the card had no amount yet.
 *
 * @returns the saved card, or null when it does not exist.
 */
export function recordCardSale(
  cardId: string,
  sale: { soldAt: string; salePriceCents: number; saleFeesCents: number | null } | null
): Card | null {
  const card = readCardById(cardId);
  if (!card) return null;
  return updateCard({
    ...card,
    investment: sale ? true : card.investment,
    soldAt: sale?.soldAt ?? null,
    salePriceCents: sale?.salePriceCents ?? null,
    saleFeesCents: sale?.saleFeesCents ?? null,
    purchaseCurrency: card.purchaseCurrency ?? (sale ? DEFAULT_CURRENCY : null),
  });
}

/** Groups of cards that look like duplicates, with their list items. */
export function getDuplicateCardGroups(): DuplicateCardGroup[] {
  const rows = readDuplicateGroupRows();
  const ids = [
    ...new Set(
      rows.flatMap((row) =>
        row.ids
          .split(",")
          .map((id) => id.trim())
          .filter(Boolean)
      )
    ),
  ];
  const cards = readCardsByIds(ids);
  const cardsById = new Map(cards.map((card) => [card.id, card]));
  return buildDuplicateGroups(rows, cardsById);
}

/** Creates a card with the next sequential id. */
export function createCardRecord(card: Omit<Card, "id">): Card {
  const created = insertCard({ ...card, id: getNextCardId() });
  return created;
}

/** Updates a card and deletes stored photo files that were removed from it. */
export function editCardRecord(card: Card): Card | null {
  const existing = readCardById(card.id);
  const saved = updateCard(card);
  if (saved && existing) {
    if (!saved.photoFront && existing.photoFront) {
      deleteLocalPhotoIfStored(existing.photoFront);
    }
    if (!saved.photoBack && existing.photoBack) {
      deleteLocalPhotoIfStored(existing.photoBack);
    }
  }
  return saved;
}

/** Deletes a card and its stored photos. */
export function removeCardRecord(id: string): boolean {
  const removed = deleteCard(id);
  if (removed) {
    deleteAllCardPhotos(id);
  }
  return removed;
}

const EMPTY_COLLECTION_QUERY: CollectionListQuery = {
  search: "",
  player: "",
  team: "",
  year: "",
  brand: "",
  set: "",
  variation: "",
  tags: [],
  serialMin: null,
  serialMax: null,
  serialPosition: "",
  period: "",
  page: 1,
  pageSize: 50,
  sort: "player",
  sortDesc: false,
};

function resolveExportQuery(
  query: CollectionListQuery,
  scope: "filtered" | "all"
): CollectionListQuery {
  if (scope === "all") {
    return {
      ...EMPTY_COLLECTION_QUERY,
      sort: query.sort,
      sortDesc: query.sortDesc,
    };
  }
  return query;
}

/** Exports the filtered (or whole) collection as CSV. */
export function exportCardsCsv(
  query: CollectionListQuery,
  scope: "filtered" | "all"
): string {
  const resolved = resolveExportQuery(query, scope);
  const { whereSql, params } = buildCollectionWhereClause(resolved);
  const sortColumn = COLLECTION_SORT_SQL[resolved.sort];
  const cards = queryAllCards(whereSql, params, {
    sortColumn,
    sortDesc: resolved.sortDesc,
  });
  return cardsToCsv(cards);
}

/** Imports cards from CSV (`create` or `upsert` by id); returns counts and per-row errors. */
export function importCardsCsv(
  csv: string,
  mode: CardCsvImportMode,
  t: Translator
): CardCsvImportResult {
  const rows = parseCardCsv(csv);
  if (rows.length === 0) {
    return {
      created: 0,
      updated: 0,
      errors: [{ row: 0, message: t("errors.csvEmpty") }],
    };
  }
  if (rows.length > CARD_CSV_MAX_ROWS) {
    return {
      created: 0,
      updated: 0,
      errors: [
        {
          row: 0,
          message: t("errors.csvTooManyRows", { max: CARD_CSV_MAX_ROWS }),
        },
      ],
    };
  }

  const result: CardCsvImportResult = {
    created: 0,
    updated: 0,
    errors: [],
  };

  const refs = readReferencesState();

  const pushError = (row: number, message: string) => {
    result.errors.push({ row, message });
  };

  /** Creates a new card (fresh id, default opening date) from a CSV row payload. */
  const createFromPayload = (rowNumber: number, payload: unknown) => {
    const parsed = cardCreateSchema.safeParse(payload);
    if (!parsed.success) {
      pushError(rowNumber, formatZodError(parsed.error, t));
      return;
    }

    const card = normalizeCardSerialFields({
      ...parsed.data,
      openingDate: parsed.data.openingDate ?? formatTodayOpeningDateFr(),
    });
    const created = insertCard({ ...card, id: getNextCardId() });
    syncReferencesFromCard(refs, created);
    result.created += 1;
  };

  for (const row of rows) {
    const payload = csvRowToWritePayload(row.values, mode);
    const hasId = typeof payload.id === "string" && payload.id.trim().length > 0;

    if (mode === "create") {
      delete payload.id;
      createFromPayload(row.rowNumber, payload);
      continue;
    }

    if (!hasId) {
      createFromPayload(row.rowNumber, payload);
      continue;
    }

    // Upsert with an explicit id: update when it exists, otherwise insert as-is.
    const parsed = cardUpdateSchema.safeParse(payload);
    if (!parsed.success) {
      pushError(row.rowNumber, formatZodError(parsed.error, t));
      continue;
    }

    const card = normalizeCardSerialFields(parsed.data);
    if (readCardById(card.id)) {
      const saved = updateCard(card);
      if (!saved) {
        pushError(row.rowNumber, t("errors.cardNotFound"));
        continue;
      }
      syncReferencesFromCard(refs, saved);
      result.updated += 1;
      continue;
    }

    const created = insertCard(card);
    syncReferencesFromCard(refs, created);
    result.created += 1;
  }

  writeReferencesState(refs);
  return result;
}

export { parseCollectionSearchParams } from "./collection-query";

/** The whole Wanted board. */
export function getWantedBlocks(): WantedBlock[] {
  return readWantedBlocks();
}

/** All FR-NBA checklist players. */
export function getFrNbaPlayers(): FrNbaPlayer[] {
  return readFrNbaPlayers();
}

/** Reads the references, applies `mutator` to them in place, saves and returns them. */
export async function mutateReferences(
  mutator: (refs: References) => void
): Promise<References> {
  const refs = readReferencesState();
  mutator(refs);
  writeReferencesState(refs);
  return refs;
}

/** References catalogue (cached). */
export function getReferences(): References {
  return getCachedReferences();
}

/** Adds a Wanted board entry. */
export function createWantedEntry(input: {
  brand: string;
  set: string;
  variation: string;
  slot: number | null;
  player: string;
}) {
  return insertWantedEntry(input);
}

/** Removes a Wanted board entry. */
export function removeWantedEntry(id: number): boolean {
  return deleteWantedEntry(id);
}

/** A Wanted board entry by id, or null. */
export function readWantedEntry(id: number) {
  return readWantedEntryById(id);
}

/** A shipment by id, or null. */
export function readShipment(id: string) {
  return readShipmentById(id);
}

/** A full card by id, or null. */
export function readCard(id: string) {
  return readCardById(id);
}

/** Shipments, optionally including received ones. */
export function getShipments(includeReceived = false) {
  return readShipments(includeReceived);
}

/** Creates a shipment. */
export function createShipment(
  input: Parameters<typeof insertShipment>[0]
) {
  return insertShipment(input);
}

/** Applies a partial update to a shipment. */
export function editShipment(
  id: string,
  patch: Parameters<typeof updateShipment>[1]
) {
  return updateShipment(id, patch);
}

/** Deletes a shipment. */
export function removeShipment(id: string): boolean {
  return deleteShipment(id);
}

/** Adds a FR-NBA checklist player. */
export function createFrNbaPlayer(player: FrNbaPlayerWrite): FrNbaPlayer {
  return insertFrNbaPlayer(player);
}

/** Updates a FR-NBA checklist player and its holdings. */
export function editFrNbaPlayer(
  id: number,
  player: FrNbaPlayerWrite
): FrNbaPlayer | null {
  return updateFrNbaPlayer(id, player);
}

/** Health probe for the data layer. */
export function getDataHealth(): { ok: boolean } {
  return getDatabaseHealth();
}

/** Collection filters saved on a share link. */
function shareLinkWhere(filters: string) {
  return buildCollectionWhereClause(parseCollectionSearchParams(new URLSearchParams(filters)));
}

/**
 * Creates a public sale link for collection filters. The token is returned once (only
 * its hash is stored), to build the URL given to the owner.
 */
export function createSaleShareLink(input: {
  title: string;
  filters: CollectionListQuery;
  expiresInDays: number;
  now?: number;
}): { link: ShareLink; token: string } {
  const now = input.now ?? Date.now();
  const token = createShareToken();
  const link = insertShareLink({
    id: createShareLinkId(),
    tokenHash: hashShareToken(token),
    title: input.title.trim(),
    filters: collectionFiltersToSearchParams(input.filters).toString(),
    createdAt: now,
    expiresAt: shareLinkExpiry(input.expiresInDays, now),
  });
  return { link, token };
}

/** The owner's links, newest first, each with the number of cards it currently shows. */
export function listSaleShareLinks(): (ShareLink & { cardCount: number })[] {
  return readShareLinks().map((link) => {
    const { whereSql, params } = shareLinkWhere(link.filters);
    return { ...link, cardCount: Math.min(countCards(whereSql, params), SHARE_LINK_MAX_CARDS) };
  });
}

/** Revokes a link; false when unknown or already revoked. */
export function revokeSaleShareLink(id: string, now: number = Date.now()): boolean {
  return revokeShareLink(id, now);
}

/** What a public sale page shows: whitelisted card fields only. */
export interface PublicSalePage {
  title: string;
  expiresAt: number;
  cards: PublicSaleCard[];
  totalCount: number;
}

/**
 * Resolves a public token to its sale page and records the visit. Unknown, malformed,
 * expired and revoked tokens all return null (same 404 for the visitor).
 */
export function getPublicSalePage(
  token: string,
  now: number = Date.now()
): PublicSalePage | null {
  if (!isShareTokenFormat(token)) return null;
  const link = readActiveShareLinkByHash(hashShareToken(token), now);
  if (!link) return null;

  recordShareLinkView(link.id, now);
  const { whereSql, params } = shareLinkWhere(link.filters);
  const cards = queryCardsPage(whereSql, params, {
    sortColumn: "player",
    sortDesc: false,
    limit: SHARE_LINK_MAX_CARDS,
    offset: 0,
  });
  return {
    title: link.title,
    expiresAt: link.expiresAt,
    cards: cards.map(toPublicSaleCard),
    totalCount: countCards(whereSql, params),
  };
}
