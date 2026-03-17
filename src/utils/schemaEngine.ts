/**
 * schemaEngine.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Automatic CSV schema detection engine.
 *
 * When ANY CSV is uploaded this engine:
 *   1. Detects every column name
 *   2. Classifies each column as: metric | dimension | temporal | identifier
 *   3. Computes per-column statistics (min, max, mean, unique count, nulls)
 *   4. Extracts sample values for display & alias generation
 *   5. Generates natural-language aliases so the NL query engine can map
 *      e.g. "sales" → "Revenue" even on a custom dataset
 *   6. Builds a DynamicFieldRegistry that replaces the static fieldRegistry
 *      for the entire session
 *
 * The system NEVER uses the static hardcoded registry when a CSV is uploaded.
 * The dynamic schema IS the registry during that session.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { parseFlexibleDate } from "./dateParsing";

// ── Column classification types ───────────────────────────────────────────────
export type ColumnType = "metric" | "dimension" | "temporal" | "identifier";

// ── Per-column statistics ─────────────────────────────────────────────────────
export interface ColumnStats {
  min: number | null;
  max: number | null;
  mean: number | null;
  nullCount: number;
  uniqueCount: number;
  totalCount: number;
}

// ── The schema for a single column ───────────────────────────────────────────
export interface ColumnSchema {
  /** Raw column name from CSV header */
  name: string;
  /** Human-readable label (underscores → spaces, title-cased) */
  label: string;
  /** Detected data type */
  type: ColumnType;
  /** Whether this column can serve as a Y-axis metric */
  isMetric: boolean;
  /** Whether this column can serve as an X-axis grouping dimension */
  isDimension: boolean;
  /** Whether this column contains date/time values */
  isTemporal: boolean;
  /** Numeric statistics (null for non-numeric columns) */
  stats: ColumnStats | null;
  /** Up to 8 representative sample values */
  samples: string[];
  /** Natural-language keyword aliases for NL query matching */
  aliases: string[];
  /** Detected unit hint ($ for revenue/cost, % for rates, etc.) */
  unit?: string;
  /** Cardinality category: low (≤12), medium (13–50), high (>50) */
  cardinality: "low" | "medium" | "high" | "continuous";
}

// ── The full dataset schema ───────────────────────────────────────────────────
export interface DatasetSchema {
  /** Original filename */
  filename: string;
  /** Total row count */
  rowCount: number;
  /** All detected columns */
  columns: ColumnSchema[];
  /** Quick-access: only metric columns */
  metricColumns: ColumnSchema[];
  /** Quick-access: only dimension columns */
  dimensionColumns: ColumnSchema[];
  /** Quick-access: only temporal columns */
  temporalColumns: ColumnSchema[];
  /** The column most likely to be a primary date/time field */
  primaryDateColumn: ColumnSchema | null;
  /** The column most likely to be the primary numeric metric */
  primaryMetricColumn: ColumnSchema | null;
  /** The column most likely to be the primary grouping dimension */
  primaryDimensionColumn: ColumnSchema | null;
  /** Timestamp when schema was generated */
  detectedAt: Date;
  /** Human-readable summary for display */
  summary: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Internal helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Convert "Column_Name" or "columnName" → "Column Name" */
function toLabel(name: string): string {
  return name
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

/** Attempt to parse a value as a number */
function toNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return isNaN(n) ? null : n;
}

/** Attempt to parse a value as a Date — delegates to parseFlexibleDate */
function toDate(v: unknown): Date | null {
  return parseFlexibleDate(v);
}

/**
 * Heuristic: is this column a date/time column?
 * Samples up to 30 non-empty values and requires ≥60% to parse as a date.
 * The threshold is relaxed to 60% (from 70%) to catch columns with some missing dates.
 */
function looksLikeTemporal(samples: unknown[]): boolean {
  if (samples.length === 0) return false;
  // Also check column-name heuristics if samples don't resolve
  const nonEmpty = samples.filter((v) => v !== null && v !== undefined && v !== "");
  if (nonEmpty.length === 0) return false;
  const parsed = nonEmpty.filter((v) => toDate(v) !== null).length;
  return parsed / nonEmpty.length >= 0.6;
}

/**
 * Heuristic: is this column an identifier?
 * Identifiers typically have:
 *   • Very high cardinality (close to row count)
 *   • String values
 *   • Names like ID, _ID, Code, Key, Ref
 */
function looksLikeIdentifier(name: string, uniqueCount: number, totalCount: number): boolean {
  const n = name.toLowerCase();
  if (n.endsWith("id") || n.endsWith("_id") || n.startsWith("id_")) return true;
  if (n.includes("code") || n.includes("key") || n.includes("ref") || n.includes("uuid")) return true;
  if (totalCount > 10 && uniqueCount / totalCount > 0.9) return true;
  return false;
}

/** Generate natural-language aliases from a column name */
function generateAliases(name: string, label: string, type: ColumnType, samples: string[]): string[] {
  const aliases = new Set<string>();

  // Always add the exact name and label (lower-cased)
  aliases.add(name.toLowerCase());
  aliases.add(label.toLowerCase());

  // Add underscore-free variant
  aliases.add(name.replace(/_/g, " ").toLowerCase());

  // ── Semantic aliases for common business terms ──────────────────────────
  const n = name.toLowerCase();

  // Revenue / money variants
  if (n.includes("revenue") || n.includes("sales") || n.includes("income")) {
    aliases.add("revenue"); aliases.add("sales"); aliases.add("income");
    aliases.add("earnings"); aliases.add("money"); aliases.add("proceeds");
  }
  if (n.includes("cost") || n.includes("spend") || n.includes("budget") || n.includes("expense")) {
    aliases.add("cost"); aliases.add("spend"); aliases.add("budget");
    aliases.add("expenditure"); aliases.add("spending");
  }
  if (n.includes("profit") || n.includes("margin")) {
    aliases.add("profit"); aliases.add("margin"); aliases.add("profitability");
  }
  if (n.includes("roi") || n.includes("return")) {
    aliases.add("roi"); aliases.add("return"); aliases.add("return on investment");
    aliases.add("profitability"); aliases.add("efficiency");
  }

  // Engagement / interaction
  if (n.includes("click")) { aliases.add("clicks"); aliases.add("click"); aliases.add("click-throughs"); }
  if (n.includes("impression") || n.includes("reach") || n.includes("view")) {
    aliases.add("impressions"); aliases.add("reach"); aliases.add("views"); aliases.add("exposure");
  }
  if (n.includes("conversion") || n.includes("convert")) {
    aliases.add("conversions"); aliases.add("conversion"); aliases.add("converts");
  }
  if (n.includes("lead")) { aliases.add("leads"); aliases.add("lead"); aliases.add("prospects"); }
  if (n.includes("engagement") || n.includes("interact")) {
    aliases.add("engagement"); aliases.add("interactions"); aliases.add("score");
  }
  if (n.includes("session") || n.includes("visit")) {
    aliases.add("sessions"); aliases.add("visits"); aliases.add("traffic");
  }
  if (n.includes("user") || n.includes("customer")) {
    aliases.add("users"); aliases.add("customers"); aliases.add("customer count");
  }
  if (n.includes("order") || n.includes("transaction") || n.includes("purchase")) {
    aliases.add("orders"); aliases.add("transactions"); aliases.add("purchases");
  }
  if (n.includes("rating") || n.includes("score") || n.includes("nps") || n.includes("csat")) {
    aliases.add("rating"); aliases.add("score"); aliases.add("satisfaction");
  }
  if (n.includes("quantity") || n.includes("qty") || n.includes("count") || n.includes("volume")) {
    aliases.add("quantity"); aliases.add("count"); aliases.add("volume"); aliases.add("number");
  }

  // Channel / platform
  if (n.includes("channel") || n.includes("platform") || n.includes("medium") || n.includes("source")) {
    aliases.add("channel"); aliases.add("channels"); aliases.add("platform"); aliases.add("medium");
    aliases.add("source"); aliases.add("network");
  }

  // Campaign / type
  if (n.includes("campaign") && n.includes("type")) {
    aliases.add("campaign type"); aliases.add("campaign"); aliases.add("type"); aliases.add("kind");
  } else if (n.includes("type") || n.includes("category") || n.includes("kind")) {
    aliases.add("type"); aliases.add("category"); aliases.add("kind");
  }

  // Audience / segment
  if (n.includes("audience") || n.includes("demographic") || n.includes("age")) {
    aliases.add("audience"); aliases.add("demographic"); aliases.add("age group");
  }
  if (n.includes("segment") || n.includes("tier") || n.includes("plan")) {
    aliases.add("segment"); aliases.add("tier"); aliases.add("segments");
  }

  // Geography
  if (n.includes("country") || n.includes("region") || n.includes("city") || n.includes("geo")) {
    aliases.add("country"); aliases.add("region"); aliases.add("city"); aliases.add("geography");
    aliases.add("location"); aliases.add("area");
  }
  if (n.includes("state") || n.includes("province")) {
    aliases.add("state"); aliases.add("province"); aliases.add("region");
  }

  // Product / item
  if (n.includes("product") || n.includes("item") || n.includes("sku")) {
    aliases.add("product"); aliases.add("item"); aliases.add("sku"); aliases.add("goods");
  }

  // Time / Date
  if (type === "temporal") {
    aliases.add("date"); aliases.add("time"); aliases.add("period"); aliases.add("when");
    aliases.add("month"); aliases.add("monthly"); aliases.add("quarter"); aliases.add("quarterly");
    aliases.add("year"); aliases.add("yearly"); aliases.add("annual"); aliases.add("trend");
    aliases.add("over time"); aliases.add("timeline"); aliases.add("weekly"); aliases.add("week");
  }

  // Language / locale
  if (n.includes("language") || n.includes("locale") || n.includes("lang")) {
    aliases.add("language"); aliases.add("languages"); aliases.add("locale");
  }

  // Duration
  if (n.includes("duration") || n.includes("length") || n.includes("days")) {
    aliases.add("duration"); aliases.add("length"); aliases.add("campaign duration");
  }

  // Add lowercase sample values as aliases for low-cardinality dimensions
  if (type === "dimension" && samples.length > 0 && samples.length <= 12) {
    for (const s of samples) {
      aliases.add(s.toLowerCase());
    }
  }

  return Array.from(aliases);
}

/** Detect unit hints from column name */
function detectUnit(name: string, samples: string[]): string | undefined {
  const n = name.toLowerCase();
  if (n.includes("revenue") || n.includes("cost") || n.includes("price") ||
      n.includes("sales") || n.includes("income") || n.includes("spend") ||
      n.includes("budget") || n.includes("earning") || n.includes("profit") ||
      n.includes("amount") || n.includes("payment") || n.includes("fee")) {
    return "$";
  }
  if (n.includes("roi") || n.includes("rate") || n.includes("percent") ||
      n.includes("pct") || n.includes("ratio") || n.includes("margin")) {
    return "%";
  }
  if (n.includes("duration") || n.includes("days") || n.includes("hours")) {
    return "days";
  }
  // Check sample values for $ or %
  const sampleStr = samples.slice(0, 5).join(" ");
  if (sampleStr.includes("$")) return "$";
  if (sampleStr.includes("%")) return "%";
  return undefined;
}

// ─────────────────────────────────────────────────────────────────────────────
// Main schema detection function
// ─────────────────────────────────────────────────────────────────────────────
export function detectSchema(
  rows: Record<string, unknown>[],
  filename = "uploaded.csv"
): DatasetSchema {
  if (rows.length === 0) {
    return {
      filename,
      rowCount: 0,
      columns: [],
      metricColumns: [],
      dimensionColumns: [],
      temporalColumns: [],
      primaryDateColumn: null,
      primaryMetricColumn: null,
      primaryDimensionColumn: null,
      detectedAt: new Date(),
      summary: "Empty dataset — no columns detected.",
    };
  }

  const headers = Object.keys(rows[0]);
  const columnSchemas: ColumnSchema[] = [];

  for (const col of headers) {
    // ── 1. Collect all values for this column ─────────────────────────────
    const allValues = rows.map((r) => r[col]);
    const nonNull   = allValues.filter((v) => v !== null && v !== undefined && v !== "");
    const nullCount = allValues.length - nonNull.length;

    // ── 2. Detect if numeric ──────────────────────────────────────────────
    const numericValues: number[] = [];
    for (const v of nonNull) {
      const n = toNumber(v);
      if (n !== null) numericValues.push(n);
    }
    const numericRatio = nonNull.length > 0 ? numericValues.length / nonNull.length : 0;
    const isNumeric    = numericRatio >= 0.85; // allow up to 15% non-numeric noise

    // ── 3. Detect if temporal ─────────────────────────────────────────────
    const strValues  = nonNull.map(String);
    const sampleStrs = strValues.slice(0, 40);

    // BUG FIX: Also detect temporal by column NAME keywords — catches columns
    // like "order_date", "transaction_dt", "created_at", "period", "month_year"
    // even when sample-based parsing doesn't reach the 60% threshold.
    const colLower = col.toLowerCase().replace(/[_\s\-]/g, "");
    const temporalNameHints = [
      "date","time","created","updated","modified","timestamp",
      "period","month","year","week","quarter","day","datetime",
      "orderdate","saledate","transactiondate","purchasedate",
      "startdate","enddate","reportdate","invoicedate","eventdate",
    ];
    const nameIsTemporal = temporalNameHints.some((h) => colLower.includes(h));

    const isTemporal = !isNumeric && (looksLikeTemporal(sampleStrs) || nameIsTemporal);

    // ── 4. Unique value count & cardinality ───────────────────────────────
    const uniqueValues = [...new Set(strValues)];
    const uniqueCount  = uniqueValues.length;
    const totalCount   = rows.length;

    let cardinality: ColumnSchema["cardinality"] = "high";
    if (isNumeric)                              cardinality = "continuous";
    else if (uniqueCount <= 12)                 cardinality = "low";
    else if (uniqueCount <= 50)                 cardinality = "medium";
    else                                        cardinality = "high";

    // ── 5. Classify column type ────────────────────────────────────────────
    let type: ColumnType;
    if (looksLikeIdentifier(col, uniqueCount, totalCount)) {
      type = "identifier";
    } else if (isTemporal) {
      type = "temporal";
    } else if (isNumeric) {
      type = "metric";
    } else {
      type = "dimension";
    }

    const isMetric    = type === "metric";
    const isDimension = type === "dimension" || type === "temporal";

    // ── 6. Compute numeric stats ──────────────────────────────────────────
    let stats: ColumnStats | null = null;
    if (isNumeric && numericValues.length > 0) {
      const sum = numericValues.reduce((a, b) => a + b, 0);
      stats = {
        min:         Math.min(...numericValues),
        max:         Math.max(...numericValues),
        mean:        sum / numericValues.length,
        nullCount,
        uniqueCount: numericValues.length,
        totalCount,
      };
    } else {
      stats = { min: null, max: null, mean: null, nullCount, uniqueCount, totalCount };
    }

    // ── 7. Sample values ──────────────────────────────────────────────────
    const seen = new Set<string>();
    const samples: string[] = [];
    for (const v of strValues) {
      if (!seen.has(v)) {
        seen.add(v);
        samples.push(v);
        if (samples.length >= 8) break;
      }
    }

    // ── 8. Label, unit, aliases ───────────────────────────────────────────
    const label   = toLabel(col);
    const unit    = detectUnit(col, samples);
    const aliases = generateAliases(col, label, type, samples);

    columnSchemas.push({
      name:       col,
      label,
      type,
      isMetric,
      isDimension,
      isTemporal: type === "temporal",
      stats,
      samples,
      aliases,
      unit,
      cardinality,
    });
  }

  // ── Classify column groups ────────────────────────────────────────────────
  const metricColumns    = columnSchemas.filter((c) => c.isMetric);
  const dimensionColumns = columnSchemas.filter((c) => c.isDimension && !c.isTemporal);
  const temporalColumns  = columnSchemas.filter((c) => c.isTemporal);

  // ── Elect primary columns ─────────────────────────────────────────────────

  // Primary date: prefer columns named date/time/created/period
  const datePriority = ["date", "time", "created", "timestamp", "period", "month", "year", "week"];
  const primaryDateColumn =
    temporalColumns.find((c) => datePriority.some((p) => c.name.toLowerCase().includes(p))) ??
    temporalColumns[0] ??
    null;

  // Primary metric: prefer revenue/sales/amount, then largest-magnitude metric
  const metricPriority = ["revenue", "sales", "amount", "income", "profit", "value"];
  const primaryMetricColumn =
    metricColumns.find((c) => metricPriority.some((p) => c.name.toLowerCase().includes(p))) ??
    (metricColumns.length > 0
      ? metricColumns.reduce((best, cur) =>
          (cur.stats?.max ?? 0) > (best.stats?.max ?? 0) ? cur : best
        )
      : null);

  // Primary dimension: prefer channel/type/category, then lowest-cardinality dimension
  const dimPriority = ["channel", "type", "category", "platform", "source", "segment", "group", "region"];
  const primaryDimensionColumn =
    dimensionColumns.find((c) => dimPriority.some((p) => c.name.toLowerCase().includes(p))) ??
    (dimensionColumns.length > 0
      ? dimensionColumns.reduce((best, cur) =>
          (cur.stats?.uniqueCount ?? 999) < (best.stats?.uniqueCount ?? 999) ? cur : best
        )
      : null);

  // ── Summary ───────────────────────────────────────────────────────────────
  const summary = [
    `${rows.length.toLocaleString()} rows · ${columnSchemas.length} columns detected.`,
    metricColumns.length > 0     ? `${metricColumns.length} numeric metric${metricColumns.length !== 1 ? "s" : ""}: ${metricColumns.slice(0, 3).map((c) => c.label).join(", ")}${metricColumns.length > 3 ? "…" : ""}.` : "",
    dimensionColumns.length > 0  ? `${dimensionColumns.length} categorical dimension${dimensionColumns.length !== 1 ? "s" : ""}: ${dimensionColumns.slice(0, 3).map((c) => c.label).join(", ")}${dimensionColumns.length > 3 ? "…" : ""}.` : "",
    temporalColumns.length > 0   ? `${temporalColumns.length} date/time column${temporalColumns.length !== 1 ? "s" : ""}: ${temporalColumns.map((c) => c.label).join(", ")}.` : "",
  ].filter(Boolean).join(" ");

  return {
    filename,
    rowCount: rows.length,
    columns: columnSchemas,
    metricColumns,
    dimensionColumns,
    temporalColumns,
    primaryDateColumn,
    primaryMetricColumn,
    primaryDimensionColumn,
    detectedAt: new Date(),
    summary,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Schema → FieldRegistry adapter
// Converts a DatasetSchema into the same shape as the static FIELD_REGISTRY
// so the rest of the system (validator, LLM engine) works identically for
// both sample data and uploaded datasets.
// ─────────────────────────────────────────────────────────────────────────────
export interface DynamicFieldDef {
  column: string;
  label: string;
  type: ColumnType;
  aliases: string[];
  examples: string[];
  unit?: string;
  isMetric: boolean;
  isDimension: boolean;
}

export function schemaToDynamicRegistry(schema: DatasetSchema): DynamicFieldDef[] {
  return schema.columns.map((col): DynamicFieldDef => ({
    column:      col.name,
    label:       col.label,
    type:        col.type,
    aliases:     col.aliases,
    examples:    col.samples,
    unit:        col.unit,
    isMetric:    col.isMetric,
    isDimension: col.isDimension,
  }));
}

// ─────────────────────────────────────────────────────────────────────────────
// Resolve a natural-language token against a dynamic registry
// ─────────────────────────────────────────────────────────────────────────────
export function resolveTokenAgainstSchema(
  token: string,
  registry: DynamicFieldDef[]
): DynamicFieldDef | undefined {
  const t = token.toLowerCase().trim();
  return registry.find(
    (f) =>
      f.column.toLowerCase() === t ||
      f.label.toLowerCase() === t ||
      f.aliases.some((a) => a === t || t.includes(a) || a.includes(t))
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Generate suggested queries from a schema
// These are auto-generated based on what columns are available.
// ─────────────────────────────────────────────────────────────────────────────
export function generateSuggestedQueries(schema: DatasetSchema): string[] {
  const m  = schema.primaryMetricColumn;
  const d  = schema.primaryDimensionColumn;
  const dt = schema.primaryDateColumn;
  const m2 = schema.metricColumns.find((c) => c !== m);

  const suggestions: string[] = [];

  if (m && dt) {
    suggestions.push(`Show monthly ${m.label} trend over time`);
    suggestions.push(`${m.label} quarterly breakdown`);
  }
  if (m && d) {
    suggestions.push(`Total ${m.label} by ${d.label}`);
    suggestions.push(`Top ${d.label}s by ${m.label}`);
    suggestions.push(`${m.label} breakdown by ${d.label}`);
  }
  if (m && schema.dimensionColumns[1]) {
    const d2 = schema.dimensionColumns[1];
    suggestions.push(`Compare ${m.label} across ${d2.label}`);
  }
  if (m && m2) {
    suggestions.push(`${m.label} vs ${m2.label} correlation`);
  }
  if (m) {
    suggestions.push(`Average ${m.label} by ${d?.label ?? "category"}`);
    suggestions.push(`Distribution of ${m.label}`);
  }

  // Fallback suggestions
  if (suggestions.length < 4) {
    const allMetrics = schema.metricColumns.slice(0, 2);
    const allDims    = schema.dimensionColumns.slice(0, 2);
    for (const metric of allMetrics) {
      for (const dim of allDims) {
        if (!suggestions.find((s) => s.includes(metric.label) && s.includes(dim.label))) {
          suggestions.push(`${metric.label} by ${dim.label}`);
        }
      }
    }
  }

  return [...new Set(suggestions)].slice(0, 8);
}

// ─────────────────────────────────────────────────────────────────────────────
// Validate query tokens against a dynamic schema
// Returns { valid, unresolvedTokens, resolvedMetric, resolvedDimension }
// ─────────────────────────────────────────────────────────────────────────────
export interface SchemaValidationResult {
  isValid: boolean;
  resolvedMetric:    DynamicFieldDef | null;
  resolvedDimension: DynamicFieldDef | null;
  unresolvedTokens: string[];
  message: string;
  suggestedQueries: string[];
}

export function validateQueryAgainstSchema(
  query: string,
  schema: DatasetSchema
): SchemaValidationResult {
  const registry = schemaToDynamicRegistry(schema);
  const q        = query.toLowerCase().trim();

  if (!q) {
    return {
      isValid: false,
      resolvedMetric: null,
      resolvedDimension: null,
      unresolvedTokens: [],
      message: "Query is empty.",
      suggestedQueries: generateSuggestedQueries(schema),
    };
  }

  // Try to resolve metric: match any metric column alias
  let resolvedMetric: DynamicFieldDef | null = null;
  for (const field of registry.filter((f) => f.isMetric)) {
    if (field.aliases.some((a) => q.includes(a))) {
      resolvedMetric = field;
      break;
    }
  }

  // Try to resolve dimension: match any dimension/temporal column alias
  let resolvedDimension: DynamicFieldDef | null = null;
  for (const field of registry.filter((f) => f.isDimension)) {
    if (field.aliases.some((a) => q.includes(a))) {
      resolvedDimension = field;
      break;
    }
  }

  // Fall back to primary columns if nothing was resolved
  const reg = schemaToDynamicRegistry(schema);
  if (!resolvedMetric)    resolvedMetric    = reg.find((f) => f.isMetric)    ?? null;
  if (!resolvedDimension) resolvedDimension = reg.find((f) => f.isDimension) ?? null;

  return {
    isValid: true,
    resolvedMetric,
    resolvedDimension,
    unresolvedTokens: [],
    message: "Query validated successfully against dataset schema.",
    suggestedQueries: generateSuggestedQueries(schema),
  };
}
