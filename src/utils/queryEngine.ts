/**
 * queryEngine.ts — Execution layer between LLM response and chart renderer.
 *
 * Flow:
 *   userQuery → validate → callLLM → aggregate → enrich → QueryResult
 */

import Papa from "papaparse";
import { callLLM, LLMResponse, LLMChartType, CHART_RULES, getRegistry, FieldDef } from "./llmEngine";
import { parseFlexibleDate } from "./dateParsing";
import { parseComplexQuery, applyTimeRangeFilter, aggregateMultiDim, findTopPerformer } from "./complexQueryParser";
import type { DataRow } from "./types";

// Re-exports
export type { LLMChartType };
export { CHART_RULES };

// ── Types ─────────────────────────────────────────────────────────────────────
export type ChartType = LLMChartType | "table";

export interface QueryError {
  type:    "validation" | "execution" | "empty_result";
  message: string;
}

export interface QueryResult {
  llmJson: {
    pandas_query: string;
    chart_type:   LLMChartType;
    x:            string;
    y:            string;
    insight:      string;
  };
  chartType:   ChartType;
  data:        DataRow[];
  xKey:        string;
  yKeys:       string[];
  title:       string;
  description: string;
  insight:     string;
  rawQuery:    string;
  groupBy?:    string;
  metric?:     string;
  ruleId:      string;
  ruleLabel:   string;
  reasoning:   string;
  seriesKeys?: string[];
  isMultiSeries?: boolean;
  topPerformer?:  { label: string; value: number; seriesKey: string } | null;
}

export type ExecuteResult =
  | { ok: true;  result: QueryResult }
  | { ok: false; error:  QueryError  };

// ── Conversation memory (simple session store) ────────────────────────────────
export interface ConversationTurn {
  id:           string;
  turnNumber:   number;
  rawQuery:     string;
  resolvedQuery:string;
  timestamp:    Date;
  metric:       string;
  dimension:    string;
  chartType:    LLMChartType;
}

const _turns: ConversationTurn[] = [];

export function getConversationTurns(): ConversationTurn[] {
  return [..._turns];
}

export function clearConversation(): void {
  _turns.length = 0;
}

// ── Validation ────────────────────────────────────────────────────────────────
export interface ValidationResult {
  status:              "valid" | "invalid" | "warning";
  message:             string;
  suggestedQueries:    string[];
  availableMetrics:    string[];
  availableDimensions: string[];
  originalQuery:       string;
  checkedAt:           Date;
}
export type { FieldDef };

// Fields we never want to invent (only in static mode)
const HALLUCINATED_PATTERNS: { re: RegExp; label: string; note: string }[] = [
  { re: /\bprofit\b/i,               label: "Profit",         note: "Use 'Revenue' or 'ROI'." },
  { re: /\bgross\s*margin\b/i,        label: "Gross Margin",   note: "Use 'ROI'." },
  { re: /\bchurn\b/i,                 label: "Churn",          note: "Try: Conversions, Leads." },
  { re: /\bretention\b/i,             label: "Retention",      note: "Try: Conversions, Engagement_Score." },
  { re: /\bnps\b/i,                   label: "NPS",            note: "Try: Engagement_Score." },
  { re: /\bopen rate\b/i,             label: "Open Rate",      note: "Try: Clicks, Impressions." },
  { re: /\bbounce rate\b/i,           label: "Bounce Rate",    note: "Try: Clicks." },
  { re: /\bsession\b/i,               label: "Sessions",       note: "Try: Impressions, Clicks." },
  { re: /\btraffic\b/i,               label: "Traffic",        note: "Try: Impressions, Clicks." },
  { re: /\bgeography\b|\bcountry\b|\bregion\b|\bcity\b/i, label: "Geography", note: "Try: Channel_Used, Language." },
  { re: /\bproduct\b/i,               label: "Product",        note: "Try: Campaign_Type." },
  { re: /\bgender\b/i,                label: "Gender",         note: "Try: Target_Audience." },
  { re: /\bweather\b/i,               label: "Weather",        note: "Not in dataset." },
];

export function validateQuery(query: string, uploadedColumns?: string[]): ValidationResult {
  const checkedAt = new Date();
  const q = query.trim();
  const registry = getRegistry();

  if (!q) {
    return {
      status: "invalid",
      message: "Please enter a question.",
      suggestedQueries: [],
      availableMetrics:    registry.filter((f) => f.isMetric).map((f) => f.label),
      availableDimensions: registry.filter((f) => f.isDimension).map((f) => f.label),
      originalQuery: query,
      checkedAt,
    };
  }

  // Dynamic mode: validate against detected schema and reject vague / unsupported requests
  if (uploadedColumns && uploadedColumns.length > 0) {
    const metrics = registry.filter((f) => f.isMetric);
    const dims = registry.filter((f) => f.isDimension);
    const aliases = registry.flatMap((f) => [f.column, f.label, ...f.aliases]).map((x) => x.toLowerCase());
    const hasKnownField = aliases.some((a) => a && q.toLowerCase().includes(a));
    const hasAnalyticIntent = /\b(show|plot|chart|graph|trend|compare|breakdown|distribution|average|avg|sum|total|count|max|min|top|highest|lowest|by|over time|versus|vs|correlation)\b/i.test(q);
    const obviouslyUnsupported = ["weather","stock","employee","salary","profit","churn","retention","country","city","region"].filter((term) => new RegExp(`\\b${term}\\b`, "i").test(q));

    if (obviouslyUnsupported.length > 0) {
      return {
        status: "invalid",
        message: `I cannot answer this query with the uploaded dataset. These terms do not match detected columns: ${obviouslyUnsupported.join(", ")}.`,
        suggestedQueries: [
          `Show total ${metrics[0]?.label ?? "value"} by ${dims[0]?.label ?? "category"}`,
          dims[1] ? `Compare ${metrics[0]?.label ?? "value"} by ${dims[1].label}` : `Show ${metrics[0]?.label ?? "value"} over time`,
          registry.find((f) => f.type === "temporal") ? `Show ${metrics[0]?.label ?? "value"} trend over time` : `Show distribution of ${metrics[0]?.label ?? "value"}`,
        ].filter(Boolean) as string[],
        availableMetrics: metrics.map((f) => f.label),
        availableDimensions: dims.map((f) => f.label),
        originalQuery: query,
        checkedAt,
      };
    }

    if (!hasKnownField && !hasAnalyticIntent) {
      return {
        status: "invalid",
        message: "Your question is too vague for this dataset. Mention at least one detected column or ask for a comparison, trend, distribution, or breakdown.",
        suggestedQueries: [
          `Show total ${metrics[0]?.label ?? "value"} by ${dims[0]?.label ?? "category"}`,
          registry.find((f) => f.type === "temporal") ? `Show ${metrics[0]?.label ?? "value"} trend over time` : `Compare ${metrics[0]?.label ?? "value"} across ${dims[0]?.label ?? "categories"}`,
          dims[1] ? `Break down ${metrics[0]?.label ?? "value"} by ${dims[1].label}` : `Show distribution of ${metrics[0]?.label ?? "value"}`,
        ].filter(Boolean) as string[],
        availableMetrics: metrics.map((f) => f.label),
        availableDimensions: dims.map((f) => f.label),
        originalQuery: query,
        checkedAt,
      };
    }

    return {
      status: "valid",
      message: "Query validated against uploaded dataset.",
      suggestedQueries: [],
      availableMetrics: metrics.map((f) => f.label),
      availableDimensions: dims.map((f) => f.label),
      originalQuery: query,
      checkedAt,
    };
  }

  // Static mode: check for hallucinated fields
  for (const { re, label, note } of HALLUCINATED_PATTERNS) {
    if (re.test(q)) {
      const metrics    = registry.filter((f) => f.isMetric).map((f) => f.label);
      const dims       = registry.filter((f) => f.isDimension).map((f) => f.label);
      const mFallback  = registry.find((f) => f.isMetric)?.label ?? "Revenue";
      const dFallback  = registry.find((f) => f.isDimension)?.label ?? "Channel";
      return {
        status: "invalid",
        message: `I cannot answer this query because the dataset does not contain the required fields.\n\n"${label}" is not in the dataset. ${note}`,
        suggestedQueries: [
          `Show total ${mFallback} by ${dFallback}`,
          `Show monthly ${mFallback} trend over time`,
          `Top ${dFallback}s by ${mFallback}`,
          `Average ROI by Campaign Type`,
          `Clicks vs Impressions scatter`,
          `Distribution of Leads by Customer Segment`,
        ],
        availableMetrics: metrics,
        availableDimensions: dims,
        originalQuery: query,
        checkedAt,
      };
    }
  }

  return {
    status: "valid",
    message: "Query validated successfully.",
    suggestedQueries: [],
    availableMetrics:    registry.filter((f) => f.isMetric).map((f) => f.label),
    availableDimensions: registry.filter((f) => f.isDimension).map((f) => f.label),
    originalQuery: query,
    checkedAt,
  };
}

export function isQueryValid(v: ValidationResult): boolean {
  return v.status !== "invalid";
}

// ── Date parsing ──────────────────────────────────────────────────────────────
function bucketDate(raw: unknown, grouping: "month" | "quarter" | "year" | "week"): string | null {
  const d = parseFlexibleDate(raw);
  if (!d) return null;
  const yr = d.getFullYear();
  const mo = d.getMonth() + 1;
  if (yr < 1970 || yr > 2099) return null;
  if (grouping === "month")   return `${yr}-${String(mo).padStart(2,"0")}`;
  if (grouping === "quarter") return `${yr}-Q${Math.ceil(mo/3)}`;
  if (grouping === "year")    return `${yr}`;
  if (grouping === "week") {
    const soy  = new Date(yr, 0, 1);
    const week = Math.ceil(((d.getTime() - soy.getTime()) / 86400000 + soy.getDay() + 1) / 7);
    return `${yr}-W${String(week).padStart(2,"0")}`;
  }
  return `${yr}-${String(mo).padStart(2,"0")}`;
}

// ── Aggregation ───────────────────────────────────────────────────────────────
function aggregate(
  data:         DataRow[],
  groupByCol:   string,
  metricCol:    string,
  aggregation:  "sum" | "avg" | "count" | "max" | "min",
  timeGrouping?: "month" | "quarter" | "year" | "week",
  dateColName   = "Date"
): DataRow[] {

  const isTemporal =
    !!timeGrouping &&
    groupByCol.toLowerCase() === dateColName.toLowerCase();

  const xKey = isTemporal ? (timeGrouping ?? "month") : groupByCol;
  const groups: Record<string, number[]> = {};

  for (const row of data) {
    let key: string | null;
    if (isTemporal) {
      key = bucketDate(row[groupByCol], timeGrouping!);
    } else {
      const raw = row[groupByCol];
      key = (raw === null || raw === undefined || raw === "") ? null : String(raw);
    }

    // Skip bad/sentinel keys
    if (!key) continue;
    const kl = key.toLowerCase();
    if (kl === "unknown" || kl === "undefined" || kl === "null" || kl === "nan" || kl === "n/a" || kl === "na") continue;

    if (!groups[key]) groups[key] = [];

    if (aggregation === "count") {
      groups[key].push(1);
    } else {
      // coerceNum handles: number, numeric string, "$1,200", "1,234.5", "45%"
      const raw = row[metricCol];
      let val: number;
      if (typeof raw === "number") {
        val = raw;
      } else {
        const cleaned = String(raw ?? "")
          .replace(/^\$/, "")
          .replace(/,/g, "")
          .replace(/%$/, "")
          .trim();
        val = parseFloat(cleaned);
      }
      if (!isNaN(val) && isFinite(val)) groups[key].push(val);
    }
  }

  const result: DataRow[] = [];
  for (const [key, values] of Object.entries(groups)) {
    if (values.length === 0) continue;
    let agg: number;
    switch (aggregation) {
      case "sum": agg = values.reduce((a, b) => a + b, 0); break;
      case "avg": {
        // Average over ALL valid values — do NOT filter zeros.
        // Zeros are valid data points (e.g. a campaign with 0 revenue).
        // The previous zero-filter was only appropriate for integer count
        // metrics but was incorrectly applied to Revenue, ROI, etc.
        agg = values.reduce((a, b) => a + b, 0) / values.length;
        break;
      }
      case "count": agg = values.length; break;
      case "max":   agg = Math.max(...values); break;
      case "min":   agg = Math.min(...values); break;
      default:      agg = values.reduce((a, b) => a + b, 0);
    }
    const isInt = ["Clicks","Leads","Conversions","Impressions","Duration"].includes(metricCol);
    result.push({ [xKey]: key, [metricCol]: isInt ? Math.round(agg) : Math.round(agg * 100) / 100 });
  }

  if (isTemporal) {
    result.sort((a, b) => String(a[xKey]).localeCompare(String(b[xKey])));
  } else {
    result.sort((a, b) => Number(b[metricCol]) - Number(a[metricCol]));
  }

  return result;
}

function buildScatterData(data: DataRow[], xCol: string, yCol: string): DataRow[] {
  const labelCol = Object.keys(data[0] ?? {}).find((k) => {
    const uniq = new Set(data.slice(0, 50).map((r) => r[k])).size;
    return typeof data[0]?.[k] === "string" && uniq <= 20;
  }) ?? "";

  return data
    .map((row) => ({
      [xCol]: Number(row[xCol]),
      [yCol]: Number(row[yCol]),
      label: labelCol ? String(row[labelCol]) : "",
    }))
    .filter((r) => !isNaN(Number(r[xCol])) && !isNaN(Number(r[yCol])))
    .slice(0, 200);
}


function limitSeriesCount(
  rows: DataRow[],
  seriesKeys: string[],
  maxSeries = 8
): { rows: DataRow[]; seriesKeys: string[] } {
  if (seriesKeys.length <= maxSeries) return { rows, seriesKeys };

  const ranked = [...seriesKeys]
    .map((key) => ({
      key,
      total: rows.reduce((sum, row) => sum + Number(row[key] ?? 0), 0),
    }))
    .sort((a, b) => b.total - a.total);

  const kept = ranked.slice(0, maxSeries - 1).map((entry) => entry.key);
  const dropped = ranked.slice(maxSeries - 1).map((entry) => entry.key);
  const nextRows = rows.map((row) => ({
    ...row,
    Other: Math.round(dropped.reduce((sum, key) => sum + Number(row[key] ?? 0), 0) * 100) / 100,
  }));

  return { rows: nextRows, seriesKeys: [...kept, "Other"] };
}

function limitCategoryCount(
  rows: DataRow[],
  xKey: string,
  yKey: string,
  chartType: ChartType,
  isTemporal = false
): DataRow[] {
  const limit = chartType === "line" || chartType === "area" ? 24 : chartType === "pie" ? 10 : 18;
  if (rows.length <= limit) return rows;
  if (isTemporal) return rows.slice(-limit);

  const ranked = [...rows].sort((a, b) => Number(b[yKey] ?? 0) - Number(a[yKey] ?? 0));
  const kept = ranked.slice(0, limit - 1);
  const remainder = ranked.slice(limit - 1);
  const otherTotal = remainder.reduce((sum, row) => sum + Number(row[yKey] ?? 0), 0);

  return [
    ...kept,
    { [xKey]: "Other", [yKey]: Math.round(otherTotal * 100) / 100 },
  ];
}

function aggregateComplexResult(
  data: DataRow[],
  userQuery: string,
  dateColName: string
): QueryResult | null {
  const parsed = parseComplexQuery(userQuery);
  if (!parsed.isComplex) return null;

  let working = [...data];
  working = applyTimeRangeFilter(working, dateColName, parsed.timeRange) as DataRow[];
  if (!working.length) return null;

  const primaryIsTemporal = parsed.groupBy.type === "temporal";
  const xKey = primaryIsTemporal ? (parsed.timeGrouping ?? "month") : parsed.groupBy.column;
  const metricKey = parsed.metric.column;

  if (parsed.secondaryBreakdown.active && parsed.secondaryBreakdown.field) {
    const normalized = working.map((row) => ({
      ...row,
      [xKey]: primaryIsTemporal ? bucketDate(row[dateColName], parsed.timeGrouping ?? "month") : row[parsed.groupBy.column],
    })).filter((row) => row[xKey] !== null && row[xKey] !== undefined && row[xKey] !== "");

    let { data: multiRows, seriesKeys } = aggregateMultiDim(
      normalized,
      xKey,
      parsed.secondaryBreakdown.field.column,
      metricKey,
      parsed.aggregation
    ) as { data: DataRow[]; seriesKeys: string[] };

    ({ rows: multiRows, seriesKeys } = limitSeriesCount(multiRows, seriesKeys));
    const topPerformer = findTopPerformer(multiRows, xKey, seriesKeys);

    const titleParts = [
      `${parsed.aggregation === "avg" ? "Average" : parsed.aggregation === "sum" ? "Total" : parsed.aggregation.charAt(0).toUpperCase() + parsed.aggregation.slice(1)} ${parsed.metric.label}`,
      `by ${primaryIsTemporal ? (parsed.timeGrouping ?? parsed.groupBy.label) : parsed.groupBy.label}`,
      `split by ${parsed.secondaryBreakdown.label}`,
    ];
    if (parsed.timeRange.type !== "none") titleParts.push(`(${parsed.timeRange.label})`);

    return {
      llmJson: {
        pandas_query: parsed.pandasQuery,
        chart_type: parsed.chartType === 'pie' || parsed.chartType === 'scatter' ? 'bar' : parsed.chartType,
        x: xKey,
        y: metricKey,
        insight: parsed.parsedIntents.join(' · '),
      },
      chartType: parsed.chartType === 'pie' || parsed.chartType === 'scatter' ? 'bar' : parsed.chartType,
      data: multiRows,
      xKey,
      yKeys: seriesKeys,
      title: titleParts.join(' '),
      description: `${parsed.metric.label} across ${multiRows.length} ${primaryIsTemporal ? (parsed.timeGrouping ?? 'time') : parsed.groupBy.label.toLowerCase()} points and ${seriesKeys.length} ${parsed.secondaryBreakdown.label.toLowerCase()} series.`,
      insight: `${parsed.parsedIntents.join('\n')}\n\n${topPerformer ? `⭐ Top performer: **${topPerformer.seriesKey.replace(/_/g, ' ')}** at **${topPerformer.label}** with **${topPerformer.value.toLocaleString()}**.` : ''}`.trim(),
      rawQuery: parsed.pandasQuery,
      groupBy: xKey,
      metric: metricKey,
      ruleId: parsed.ruleId,
      ruleLabel: parsed.ruleId,
      reasoning: parsed.reasoning,
      seriesKeys,
      isMultiSeries: true,
      topPerformer,
    };
  }

  let aggregated = aggregate(
    working,
    primaryIsTemporal ? dateColName : parsed.groupBy.column,
    metricKey,
    parsed.aggregation,
    primaryIsTemporal ? (parsed.timeGrouping ?? 'month') : undefined,
    dateColName
  );

  aggregated = limitCategoryCount(aggregated, xKey, metricKey, parsed.chartType, primaryIsTemporal);

  if (parsed.sortIntent.direction === 'top') {
    aggregated = [...aggregated].sort((a, b) => Number(b[metricKey] ?? 0) - Number(a[metricKey] ?? 0)).slice(0, parsed.sortIntent.n || 5);
  } else if (parsed.sortIntent.direction === 'bottom') {
    aggregated = [...aggregated].sort((a, b) => Number(a[metricKey] ?? 0) - Number(b[metricKey] ?? 0)).slice(0, parsed.sortIntent.n || 5);
  }

  const topPerformer = aggregated.length ? {
    label: String(aggregated[0][xKey]),
    value: Number(aggregated[0][metricKey] ?? 0),
    seriesKey: metricKey,
  } : null;

  return {
    llmJson: {
      pandas_query: parsed.pandasQuery,
      chart_type: parsed.chartType,
      x: xKey,
      y: metricKey,
      insight: parsed.parsedIntents.join(' · '),
    },
    chartType: parsed.chartType,
    data: aggregated,
    xKey,
    yKeys: [metricKey],
    title: `${parsed.metric.label} by ${primaryIsTemporal ? (parsed.timeGrouping ?? parsed.groupBy.label) : parsed.groupBy.label}${parsed.timeRange.type !== 'none' ? ` (${parsed.timeRange.label})` : ''}`,
    description: `${parsed.metric.label} grouped by ${primaryIsTemporal ? (parsed.timeGrouping ?? parsed.groupBy.label) : parsed.groupBy.label}${parsed.timeRange.type !== 'none' ? ` for ${parsed.timeRange.label}` : ''}.`,
    insight: parsed.parsedIntents.join('\n'),
    rawQuery: parsed.pandasQuery,
    groupBy: xKey,
    metric: metricKey,
    ruleId: parsed.ruleId,
    ruleLabel: parsed.ruleId,
    reasoning: parsed.reasoning,
    seriesKeys: [metricKey],
    isMultiSeries: false,
    topPerformer,
  };
}

// ── Insight enrichment ────────────────────────────────────────────────────────
function enrichInsight(base: string, data: DataRow[], xKey: string, yKey: string, metric: string): string {
  if (!data.length) return base + "\n\n⚠️ No data found for this query.";
  const values = data.map((d) => Number(d[yKey])).filter((v) => !isNaN(v) && isFinite(v));
  if (!values.length) return base;

  const labels = data.map((d) => String(d[xKey]));

  const fmt = (n: number): string => {
    if (!isFinite(n) || isNaN(n)) return "0";
    const m = metric.toLowerCase();
    // Currency metrics
    if (m === "revenue" || m === "acquisition_cost" || m.includes("cost") || m.includes("revenue") || m.includes("spend") || m.includes("sales")) {
      if (n >= 1_000_000_000) return `$${(n/1_000_000_000).toFixed(2)}B`;
      if (n >= 1_000_000)     return `$${(n/1_000_000).toFixed(2)}M`;
      if (n >= 1_000)         return `$${(n/1_000).toFixed(1)}K`;
      return `$${Math.round(n).toLocaleString()}`;
    }
    // Percentage metrics
    if (m === "roi" || m.includes("rate") || m.includes("percent") || m.includes("ratio")) return `${n.toFixed(1)}%`;
    // Decimal score metrics
    if (m === "engagement_score" || m.includes("score") || m.includes("rating")) return n.toFixed(2);
    // Integer / count metrics
    if (n >= 1_000_000_000) return `${(n/1_000_000_000).toFixed(2)}B`;
    if (n >= 1_000_000)     return `${(n/1_000_000).toFixed(2)}M`;
    if (n >= 1_000)         return `${(n/1_000).toFixed(1)}K`;
    return Math.round(n).toLocaleString();
  };

  const maxVal   = Math.max(...values);
  const minVal   = Math.min(...values);
  const avg      = values.reduce((a, b) => a + b, 0) / values.length;
  const maxLabel = labels[values.indexOf(maxVal)] ?? "—";
  const minLabel = labels[values.indexOf(minVal)] ?? "—";
  const aboveAvg = values.filter((v) => v > avg).length;
  const spread   = minVal > 0 ? (((maxVal - minVal) / minVal) * 100).toFixed(0) : "∞";
  const metricLabel = metric.replace(/_/g, " ").toLowerCase();

  const stats = [
    `📈 **${maxLabel}** leads with ${fmt(maxVal)} ${metricLabel}.`,
    `📉 **${minLabel}** is lowest at ${fmt(minVal)} ${metricLabel}.`,
    `📊 Average ${metricLabel}: **${fmt(avg)}** · ${aboveAvg} of ${values.length} groups exceed the average.`,
    maxVal / (minVal || 1) > 2
      ? `⚡ Top group is **${spread}% higher** than lowest — significant variance.`
      : `✅ Performance is relatively consistent (spread: ${spread}%).`,
  ].join("\n");

  return base + "\n\n" + stats;
}

// ── Main execute ──────────────────────────────────────────────────────────────
export function executeQuery(
  userQuery:        string,
  data:             DataRow[],
  uploadedColumns?: string[]
): ExecuteResult {

  // STEP 1: Validate
  const validation = validateQuery(userQuery, uploadedColumns);
  if (!isQueryValid(validation)) {
    return {
      ok: false,
      error: { type: "validation", message: validation.message },
    };
  }

  // STEP 2: Call LLM
  let llm: LLMResponse;
  try {
    llm = callLLM(userQuery);
  } catch (e) {
    return {
      ok: false,
      error: { type: "execution", message: `LLM processing failed: ${e instanceof Error ? e.message : "Unknown error"}` },
    };
  }

  // STEP 3: Resolve column names from active registry
  const registry    = getRegistry();
  const dateField   = registry.find((f) => f.type === "temporal");
  const dateColName = dateField?.column ?? "Date";

  const complexResult = aggregateComplexResult(data, userQuery, dateColName);
  if (complexResult) {
    const turn: ConversationTurn = {
      id:            `turn-${Date.now()}`,
      turnNumber:    _turns.length + 1,
      rawQuery:      userQuery,
      resolvedQuery: userQuery,
      timestamp:     new Date(),
      metric:        complexResult.metric ?? complexResult.yKeys[0],
      dimension:     complexResult.groupBy ?? complexResult.xKey,
      chartType:     complexResult.chartType === 'table' ? 'bar' : complexResult.chartType,
    };
    _turns.push(turn);

    return { ok: true, result: complexResult };
  }

  const timeLabels  = ["month", "quarter", "year", "week"];
  const isTimeSeries =
    (llm.chart_type === "line" || llm.chart_type === "area") &&
    (timeLabels.includes(llm.x) || llm.timeGrouping !== undefined);

  // xField: for time-series use the actual date column, otherwise use the x field directly
  const xField: string = isTimeSeries ? dateColName : llm.x;
  const yField: string = llm.y;

  const genericData = data;

  // STEP 4: Aggregate data
  let aggregatedData: DataRow[];
  let xKey:  string;
  let yKeys: string[];

  try {
    if (llm.chart_type === "scatter") {
      aggregatedData = buildScatterData(genericData, xField, yField);
      xKey  = xField;
      yKeys = [yField];
    } else {
      aggregatedData = aggregate(
        genericData,
        xField,
        yField,
        llm.aggregation,
        isTimeSeries ? (llm.timeGrouping ?? "month") : undefined,
        dateColName
      );
      xKey  = isTimeSeries ? (llm.timeGrouping ?? "month") : xField;
      yKeys = [yField];
      aggregatedData = limitCategoryCount(aggregatedData, xKey, yField, llm.chart_type, isTimeSeries);
    }
  } catch (e) {
    return {
      ok: false,
      error: { type: "execution", message: `Aggregation failed: ${e instanceof Error ? e.message : "Unknown error"}` },
    };
  }

  if (aggregatedData.length === 0) {
    return {
      ok: false,
      error: { type: "empty_result", message: "The query returned no data. Try adjusting your filters or query." },
    };
  }

  // STEP 5: Enrich insight + build metadata
  const enrichedInsight =
    llm.chart_type === "scatter"
      ? llm.insight
      : enrichInsight(llm.insight, aggregatedData, xKey, yKeys[0], yField);

  const rule      = CHART_RULES.find((r) => r.id === llm.ruleId) ?? CHART_RULES[1];
  const aggLabel  = llm.aggregation === "avg" ? "Average" : llm.aggregation === "sum" ? "Total" : llm.aggregation.charAt(0).toUpperCase() + llm.aggregation.slice(1);
  const metricLabel = yField.replace(/_/g, " ");
  const groupLabel  = isTimeSeries ? (llm.timeGrouping ?? "month") : xField.replace(/_/g, " ");

  const title = `${aggLabel} ${metricLabel} by ${groupLabel.charAt(0).toUpperCase() + groupLabel.slice(1)}`;
  const description = llm.chart_type === "scatter"
    ? `Scatter plot: relationship between **${xField.replace(/_/g," ")}** and **${yField.replace(/_/g," ")}** across ${aggregatedData.length} points.`
    : `${aggLabel} **${metricLabel}** grouped by **${groupLabel}** — ${aggregatedData.length} data points from ${data.length} records.`;

  // STEP 6: Record conversation turn
  const turn: ConversationTurn = {
    id:            `turn-${Date.now()}`,
    turnNumber:    _turns.length + 1,
    rawQuery:      userQuery,
    resolvedQuery: userQuery,
    timestamp:     new Date(),
    metric:        yField,
    dimension:     xField,
    chartType:     llm.chart_type,
  };
  _turns.push(turn);

  return {
    ok: true,
    result: {
      llmJson: {
        pandas_query: llm.pandas_query,
        chart_type:   llm.chart_type,
        x:            llm.x,
        y:            llm.y,
        insight:      llm.insight,
      },
      chartType:     llm.chart_type,
      data:          aggregatedData,
      xKey,
      yKeys,
      title,
      description,
      insight:       enrichedInsight,
      rawQuery:      llm.pandas_query,
      groupBy:       xKey,
      metric:        yField,
      ruleId:        llm.ruleId,
      ruleLabel:     rule.label,
      reasoning:     llm.reasoning,
      seriesKeys:    yKeys,
      isMultiSeries: false,
      topPerformer:  null,
    },
  };
}

// ── CSV parsers ───────────────────────────────────────────────────────────────
function normalizeParsedRow(row: DataRow): DataRow {
  const normalized: DataRow = {};
  for (const [key, value] of Object.entries(row)) {
    if (typeof value !== "string") {
      normalized[key] = value;
      continue;
    }

    const raw = value.trim();
    if (raw === "") {
      normalized[key] = raw;
      continue;
    }

    const cleaned = raw.replace(/^\$/, "").replace(/,/g, "").replace(/%$/, "");
    const n = Number(cleaned);
    normalized[key] = !isNaN(n) && isFinite(n) && cleaned !== "" ? n : raw;
  }
  return normalized;
}

function parseCsvText(text: string) {
  const parsed = Papa.parse<DataRow>(text, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header) => header.trim(),
  });

  if (parsed.errors.length > 0) {
    const fatalError = parsed.errors.find((error) => error.code !== "UndetectableDelimiter");
    if (fatalError) {
      throw new Error(fatalError.message);
    }
  }

  return parsed;
}

export function parseCSV(text: string): DataRow[] {
  return parseCsvText(text).data
    .map((row) => normalizeParsedRow(row))
    .filter((row) => Object.keys(row).length > 0);
}

export function parseCSVWithHeaders(text: string): { records: DataRow[]; columns: string[] } {
  const parsed = parseCsvText(text);
  const records = parsed.data
    .map((row) => normalizeParsedRow(row))
    .filter((row) => Object.keys(row).length > 0);
  const columns = parsed.meta.fields?.map((field) => field.trim()).filter(Boolean) ?? [];
  return { records, columns };
}
