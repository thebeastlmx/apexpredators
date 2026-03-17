/**
 * complexQueryParser.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Parses COMPLEX multi-intent natural language queries such as:
 *
 *   "Show me the monthly sales revenue for Q3 broken down by region
 *    and highlight the top-performing product category"
 *
 * The parser extracts ALL intents simultaneously:
 *   • Primary metric       (revenue, clicks, ROI …)
 *   • Primary dimension    (channel, campaign type …)
 *   • Time grouping        (monthly, quarterly, yearly …)
 *   • Time range filter    (Q1–Q4, specific months, year ranges)
 *   • Secondary breakdown  (a second groupBy dimension)
 *   • Highlight intent     ("highlight top", "show best", "mark highest")
 *   • Comparison intent    ("vs", "versus", "compared to")
 *   • Sort / rank intent   ("top N", "bottom N", "ranked by")
 *   • Aggregation override ("average", "total", "sum", "max")
 *
 * Returns a ParsedComplexQuery that the queryEngine uses instead of
 * the single-field LLMResponse for complex multi-part queries.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { getFieldRegistry, FieldDefinition } from "./fieldRegistry";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export type TimeRange = {
  type: "quarter" | "month_range" | "year" | "ytd" | "none";
  quarters?: number[];          // [3] for Q3, [1,2] for H1
  months?: number[];            // [7,8,9] for Q3
  year?: number;                // 2024
  label: string;                // "Q3", "Jan–Mar 2024", "2023"
};

export type SortIntent = {
  direction: "top" | "bottom" | "none";
  n: number;                    // top 5, bottom 3 …
};

export type HighlightIntent = {
  active: boolean;
  targetField: string;          // which dimension to highlight
  metric: string;               // by which metric
  label: string;                // human text: "top-performing channel"
};

export type SecondaryBreakdown = {
  active: boolean;
  field: FieldDefinition | null;
  label: string;
};

export interface ParsedComplexQuery {
  // Is this actually complex (has 2+ intents)?
  isComplex: boolean;

  // Core fields (always present)
  metric: FieldDefinition;
  groupBy: FieldDefinition;
  aggregation: "sum" | "avg" | "count" | "max" | "min";
  timeGrouping?: "month" | "quarter" | "year" | "week";

  // Complex extras
  timeRange: TimeRange;
  secondaryBreakdown: SecondaryBreakdown;
  sortIntent: SortIntent;
  highlightIntent: HighlightIntent;

  // Chart type determined by ALL signals together
  chartType: "line" | "bar" | "pie" | "scatter" | "area";
  ruleId: string;
  reasoning: string;

  // Human-readable summary of parsed intents
  parsedIntents: string[];

  // Pandas code that handles ALL intents
  pandasQuery: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Quarter → month mapping
// ─────────────────────────────────────────────────────────────────────────────
const QUARTER_MONTHS: Record<number, number[]> = {
  1: [1, 2, 3],
  2: [4, 5, 6],
  3: [7, 8, 9],
  4: [10, 11, 12],
};

const MONTH_NAMES: Record<string, number> = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
  july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

// ─────────────────────────────────────────────────────────────────────────────
// 1. Time range extractor
// ─────────────────────────────────────────────────────────────────────────────
function extractTimeRange(q: string): TimeRange {
  // Quarter pattern: "Q1", "Q2", "Q3", "Q4", "q1" etc.
  const quarterMatch = q.match(/\bq([1-4])\b/gi);
  if (quarterMatch) {
    const quarters = quarterMatch.map((m) => parseInt(m.replace(/q/i, ""), 10));
    const months = quarters.flatMap((qt) => QUARTER_MONTHS[qt] ?? []);
    const label = quarters.map((qt) => `Q${qt}`).join(" + ");
    return { type: "quarter", quarters, months, label };
  }

  // Half-year: "H1", "H2", "first half", "second half"
  if (/\bh1\b|\bfirst half\b/i.test(q)) {
    return { type: "quarter", quarters: [1, 2], months: [1,2,3,4,5,6], label: "H1 (Jan–Jun)" };
  }
  if (/\bh2\b|\bsecond half\b/i.test(q)) {
    return { type: "quarter", quarters: [3, 4], months: [7,8,9,10,11,12], label: "H2 (Jul–Dec)" };
  }

  // Specific month: "in January", "for March", "during July"
  const monthMatch = q.match(/\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\b/i);
  if (monthMatch) {
    const m = MONTH_NAMES[monthMatch[1].toLowerCase()];
    if (m) {
      return {
        type: "month_range",
        months: [m],
        label: monthMatch[1].charAt(0).toUpperCase() + monthMatch[1].slice(1),
      };
    }
  }

  // Specific year: "in 2023", "for 2024"
  const yearMatch = q.match(/\b(20\d{2})\b/);
  if (yearMatch) {
    return { type: "year", year: parseInt(yearMatch[1], 10), label: yearMatch[1] };
  }

  // YTD
  if (/\byt[d]\b|\byear.to.date\b/i.test(q)) {
    return { type: "ytd", label: "Year-to-Date" };
  }

  return { type: "none", label: "All time" };
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Sort / rank intent extractor
// ─────────────────────────────────────────────────────────────────────────────
function extractSortIntent(q: string): SortIntent {
  // "top 5", "top-performing", "highest 3", "best 10"
  const topNMatch = q.match(/\btop[- ]?(\d+)\b|\bbest[- ]?(\d+)\b|\bhighest[- ]?(\d+)\b/i);
  if (topNMatch) {
    const n = parseInt(topNMatch[1] ?? topNMatch[2] ?? topNMatch[3] ?? "5", 10);
    return { direction: "top", n };
  }
  if (/\btop[- ]?performing\b|\bbest[- ]?performing\b|\bhighest\b|\bbest\b|\bleading\b/i.test(q)) {
    return { direction: "top", n: 5 };
  }

  // "bottom 5", "worst 3", "lowest"
  const bottomNMatch = q.match(/\bbottom[- ]?(\d+)\b|\bworst[- ]?(\d+)\b|\blowest[- ]?(\d+)\b/i);
  if (bottomNMatch) {
    const n = parseInt(bottomNMatch[1] ?? bottomNMatch[2] ?? bottomNMatch[3] ?? "5", 10);
    return { direction: "bottom", n };
  }
  if (/\bworst\b|\blowest\b|\bunderperform/i.test(q)) {
    return { direction: "bottom", n: 5 };
  }

  return { direction: "none", n: 0 };
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Highlight intent extractor
// ─────────────────────────────────────────────────────────────────────────────
function extractHighlightIntent(
  q: string,
  primaryMetric: FieldDefinition,
  registry: FieldDefinition[]
): HighlightIntent {
  const hasHighlight = /\bhighlight\b|\bmark\b|\bshow best\b|\bannotate\b|\bpoint out\b|\bidentify\b/i.test(q);
  if (!hasHighlight) return { active: false, targetField: "", metric: primaryMetric.column, label: "" };

  // Find what to highlight — look for a dimension mentioned after "highlight"
  const afterHighlight = q.replace(/.*?\bhighlight\b/i, "");
  const dims = registry.filter((f) => f.isDimension);
  let targetField = primaryMetric.column;
  let label = `top-performing ${primaryMetric.label}`;

  for (const dim of dims) {
    if (dim.aliases.some((a) => afterHighlight.includes(a))) {
      targetField = dim.column;
      label = `top-performing ${dim.label}`;
      break;
    }
  }

  return { active: true, targetField, metric: primaryMetric.column, label };
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Secondary breakdown extractor
//    Handles: "broken down by X", "split by X", "grouped by X and Y"
// ─────────────────────────────────────────────────────────────────────────────
function extractSecondaryBreakdown(
  q: string,
  primaryDimension: FieldDefinition,
  registry: FieldDefinition[]
): SecondaryBreakdown {
  // Patterns that introduce a secondary grouping
  const breakdownPhrases = [
    /broken\s+down\s+by\s+(.+?)(?:\s+and\b|\s+highlight|\s*$)/i,
    /split\s+by\s+(.+?)(?:\s+and\b|\s+highlight|\s*$)/i,
    /by\s+(\w[\w\s]*?)\s+and\s+by\s+(\w[\w\s]*?)(?:\s+|$)/i,
    /grouped\s+by\s+(.+?)\s+and\s+(.+?)(?:\s+highlight|\s*$)/i,
    /segmented\s+by\s+(.+?)(?:\s+and\b|\s+highlight|\s*$)/i,
  ];

  const dims = registry.filter((f) => f.isDimension && f.column !== primaryDimension.column);

  for (const phrase of breakdownPhrases) {
    const match = q.match(phrase);
    if (match) {
      const candidate = (match[2] ?? match[1] ?? "").toLowerCase().trim();
      for (const dim of dims) {
        if (dim.aliases.some((a) => candidate.includes(a)) || candidate.includes(dim.column.toLowerCase())) {
          return { active: true, field: dim, label: dim.label };
        }
      }
      // fuzzy: pick the closest dim to the candidate
      const scored = dims.map((d) => ({
        d,
        score: d.aliases.filter((a) => candidate.includes(a.split(" ")[0])).length,
      })).sort((a, b) => b.score - a.score);
      if (scored[0]?.score > 0) {
        return { active: true, field: scored[0].d, label: scored[0].d.label };
      }
    }
  }

  return { active: false, field: null, label: "" };
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Aggregation extractor
// ─────────────────────────────────────────────────────────────────────────────
function extractAggregation(q: string): "sum" | "avg" | "count" | "max" | "min" {
  if (/\baverage\b|\bavg\b|\bmean\b/i.test(q)) return "avg";
  if (/\bcount\b|\bnumber of\b|\bhow many\b/i.test(q)) return "count";
  if (/\bmaximum\b|\bmax\b/i.test(q)) return "max";
  if (/\bminimum\b|\bmin\b/i.test(q)) return "min";
  return "sum"; // default: total
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Metric resolver (from entire registry, with fallback)
// ─────────────────────────────────────────────────────────────────────────────
function resolveMetric(q: string, registry: FieldDefinition[]): FieldDefinition {
  const metrics = registry.filter((f) => f.isMetric);
  const sorted = [...metrics].sort((a, b) =>
    Math.max(...b.aliases.map((a2) => a2.length)) -
    Math.max(...a.aliases.map((a1) => a1.length))
  );
  for (const field of sorted) {
    if (field.aliases.some((a) => q.includes(a))) return field;
  }
  // Fallback: Revenue for "sales"/"revenue" context
  return metrics.find((f) => f.column === "Revenue") ?? metrics[0];
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. Dimension resolver — handles "region" as alias for Channel/Segment
// ─────────────────────────────────────────────────────────────────────────────

// Extended alias table for terms not in the static registry
// These map common English words to dataset columns
const EXTENDED_DIMENSION_ALIASES: Record<string, string[]> = {
  Channel_Used:      ["region", "area", "zone", "territory", "location", "medium", "platform", "channel", "network"],
  Campaign_Type:     ["category", "product category", "product", "type", "kind", "format", "campaign type", "campaign"],
  Customer_Segment:  ["segment", "tier", "group", "class", "division", "market"],
  Target_Audience:   ["audience", "demographic", "age group", "age range"],
  Language:          ["language", "locale", "country", "region language"],
};

function resolveDimension(
  q: string,
  registry: FieldDefinition[],
  excludeColumn?: string,
  preferTemporal?: boolean
): FieldDefinition | null {
  const dims = registry.filter(
    (f) => f.isDimension && (!excludeColumn || f.column !== excludeColumn)
  );

  // Time-related query — prefer temporal dimension
  const timeKws = ["monthly", "month", "quarterly", "quarter", "weekly", "week", "yearly", "annual", "trend", "over time", "time series"];
  if (preferTemporal || timeKws.some((kw) => q.includes(kw))) {
    const temporal = dims.find((f) => f.type === "temporal");
    if (temporal) return temporal;
  }

  // Extended alias match first (catches "region", "product category" etc.)
  for (const [colName, aliases] of Object.entries(EXTENDED_DIMENSION_ALIASES)) {
    if (excludeColumn && colName === excludeColumn) continue;
    if (aliases.some((a) => q.includes(a))) {
      const field = registry.find((f) => f.column === colName);
      if (field) return field;
    }
  }

  // Registry alias match
  const sorted = [...dims].sort((a, b) =>
    Math.max(...b.aliases.map((a2) => a2.length)) -
    Math.max(...a.aliases.map((a1) => a1.length))
  );
  for (const field of sorted) {
    if (field.aliases.some((a) => q.includes(a))) return field;
  }

  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// 8. Chart type selector for complex queries
// ─────────────────────────────────────────────────────────────────────────────
function selectComplexChartType(
  q: string,
  groupBy: FieldDefinition,
  secondaryBreakdown: SecondaryBreakdown,
  sortIntent: SortIntent,
  timeGrouping?: string
): { chartType: "line" | "bar" | "pie" | "scatter" | "area"; ruleId: string; reasoning: string } {

  // ── Explicit user override ────────────────────────────────────────────────
  if (/\bbar\s+chart\b|\bbar\s+graph\b|\bcolumn\s+chart\b/i.test(q))
    return { chartType: "bar",     ruleId: "explicit_override", reasoning: "User requested bar chart." };
  if (/\bpie\s+chart\b|\bdonut\s+chart\b/i.test(q))
    return { chartType: "pie",     ruleId: "explicit_override", reasoning: "User requested pie chart." };
  if (/\bscatter\s+plot\b|\bscatter\s+chart\b/i.test(q))
    return { chartType: "scatter", ruleId: "explicit_override", reasoning: "User requested scatter plot." };
  if (/\barea\s+chart\b|\barea\s+graph\b/i.test(q))
    return { chartType: "area",    ruleId: "explicit_override", reasoning: "User requested area chart." };
  if (/\bline\s+chart\b|\bline\s+graph\b/i.test(q))
    return { chartType: "line",    ruleId: "explicit_override", reasoning: "User requested line chart." };

  // ── Scatter: two numeric metrics compared ────────────────────────────────
  if (/\bvs\.?\b|\bversus\b|\bcorrelation\b|\bscatter\b|\bagainst\b/i.test(q)) {
    return {
      chartType: "scatter",
      ruleId: "relationship",
      reasoning: "Two metrics compared → Scatter plot selected to reveal correlation.",
    };
  }

  // ── Time-series rules ─────────────────────────────────────────────────────
  if (groupBy.type === "temporal" || timeGrouping) {
    if (secondaryBreakdown.active) {
      // Multi-dimensional time series: "monthly revenue by channel"
      // → Grouped Bar is cleaner than a spaghetti multi-line chart
      // UNLESS the query explicitly says "trend" or "over time"
      const wantsLine = /\btrend\b|\bover\s+time\b|\btimeline\b|\bevolut/i.test(q);
      if (wantsLine) {
        return {
          chartType: "line",
          ruleId: "time_series",
          reasoning: `Time-series trend with breakdown by ${secondaryBreakdown.label} → multi-line Line chart selected.`,
        };
      }
      return {
        chartType: "bar",
        ruleId: "time_series",
        reasoning: `Time-series data with secondary breakdown by ${secondaryBreakdown.label} → grouped Bar chart selected for clearer comparison per period.`,
      };
    }
    // Single time dimension → always Line
    return {
      chartType: "line",
      ruleId: "time_series",
      reasoning: `Time-series data grouped by ${timeGrouping ?? "time"} → Line chart selected to visualise trends.`,
    };
  }

  // ── Pie: composition keywords (no secondary dimension) ──────────────────
  const pieRe = /\bshare\b|\bproportion\b|\bpercentage\b|\bcomposition\b|\bmix\b|\bpie\b/i;
  const distRe = /\bdistribution\b/i;
  const byDimRe = /\bby\s+\w/i;
  if ((pieRe.test(q) || (distRe.test(q) && !byDimRe.test(q))) && !secondaryBreakdown.active) {
    return {
      chartType: "pie",
      ruleId: "parts_of_whole",
      reasoning: "Breakdown/distribution detected → Pie chart selected for proportional view.",
    };
  }

  // ── Performance ranking → sorted Bar ────────────────────────────────────
  if (sortIntent.direction !== "none" || /\btop\b|\bbest\b|\bhighest\b|\blowest\b|\bworst\b|\branking\b/i.test(q)) {
    return {
      chartType: "bar",
      ruleId: "performance_comparison",
      reasoning: `${sortIntent.direction === "bottom" ? "Bottom" : "Top"} ${sortIntent.n > 0 ? sortIntent.n : ""} ranking requested → sorted Bar chart selected.`.trim(),
    };
  }

  // ── Default: Bar for category comparison ─────────────────────────────────
  return {
    chartType: "bar",
    ruleId: "category_comparison",
    reasoning: `Categorical comparison across ${groupBy.label} → Bar chart selected.`,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 9. Time grouping resolver
// ─────────────────────────────────────────────────────────────────────────────
function extractTimeGrouping(q: string): "month" | "quarter" | "year" | "week" | undefined {
  if (/\bmonth\b|\bmonthly\b/i.test(q)) return "month";
  if (/\bquarter\b|\bquarterly\b/i.test(q)) return "quarter";
  if (/\byear\b|\byearly\b|\bannual\b/i.test(q)) return "year";
  if (/\bweek\b|\bweekly\b/i.test(q)) return "week";
  return undefined;
}

// ─────────────────────────────────────────────────────────────────────────────
// 10. Pandas query builder for complex multi-intent queries
// ─────────────────────────────────────────────────────────────────────────────
function buildComplexPandasQuery(parsed: Omit<ParsedComplexQuery, "pandasQuery">): string {
  const metric    = parsed.metric.column;
  const groupCol  = parsed.groupBy.column;
  const aggFn     = parsed.aggregation === "avg" ? "mean" : parsed.aggregation;
  const csvFile   = "dataset.csv";

  const lines: string[] = [
    "import pandas as pd",
    "",
    `df = pd.read_csv("${csvFile}")`,
    "",
  ];

  // Date parsing if temporal
  if (parsed.groupBy.type === "temporal") {
    lines.push(`# Parse date column`);
    lines.push(`df['${groupCol}'] = pd.to_datetime(df['${groupCol}'], errors='coerce')`);
    lines.push(`df = df.dropna(subset=['${groupCol}'])`);
    lines.push("");
  }

  // Time range filter
  if (parsed.timeRange.type === "quarter" && parsed.timeRange.months?.length) {
    lines.push(`# Filter to ${parsed.timeRange.label}`);
    const monthList = parsed.timeRange.months.join(", ");
    lines.push(`df = df[df['${groupCol}'].dt.month.isin([${monthList}])]`);
    lines.push("");
  } else if (parsed.timeRange.type === "month_range" && parsed.timeRange.months?.length) {
    lines.push(`# Filter to ${parsed.timeRange.label}`);
    lines.push(`df = df[df['${groupCol}'].dt.month == ${parsed.timeRange.months[0]}]`);
    lines.push("");
  } else if (parsed.timeRange.type === "year" && parsed.timeRange.year) {
    lines.push(`# Filter to year ${parsed.timeRange.year}`);
    lines.push(`df = df[df['${groupCol}'].dt.year == ${parsed.timeRange.year}]`);
    lines.push("");
  }

  // Time period column
  if (parsed.groupBy.type === "temporal" && parsed.timeGrouping) {
    const periodMap: Record<string, string> = {
      month:   `df['${groupCol}'].dt.to_period('M').astype(str)`,
      quarter: `df['${groupCol}'].dt.to_period('Q').astype(str)`,
      year:    `df['${groupCol}'].dt.year.astype(str)`,
      week:    `df['${groupCol}'].dt.to_period('W').astype(str)`,
    };
    lines.push(`df['period'] = ${periodMap[parsed.timeGrouping]}`);
    lines.push("");
  }

  // Secondary breakdown group keys
  const groupKeys = parsed.groupBy.type === "temporal" ? ["period"] : [`'${groupCol}'`];
  if (parsed.secondaryBreakdown.active && parsed.secondaryBreakdown.field) {
    groupKeys.push(`'${parsed.secondaryBreakdown.field.column}'`);
  }

  // Aggregation
  if (groupKeys.length > 1) {
    lines.push(`# Multi-dimensional aggregation`);
    lines.push(`result = (`);
    lines.push(`    df.groupby([${groupKeys.join(", ")}])['${metric}']`);
    lines.push(`      .${aggFn}()`);
    lines.push(`      .reset_index()`);
    lines.push(`      .rename(columns={'${metric}': '${metric}'})`);
    lines.push(`)`);
  } else {
    const gk = groupKeys[0].replace(/'/g, "");
    lines.push(`result = (`);
    lines.push(`    df.groupby('${gk}')['${metric}']`);
    lines.push(`      .${aggFn}()`);
    lines.push(`      .reset_index()`);
    if (parsed.groupBy.type !== "temporal") {
      lines.push(`      .sort_values('${metric}', ascending=False)`);
    }
    lines.push(`)`);
  }
  lines.push("");

  // Sort intent — top N / bottom N
  if (parsed.sortIntent.direction === "top") {
    lines.push(`# Top ${parsed.sortIntent.n} performers`);
    lines.push(`result = result.nlargest(${parsed.sortIntent.n}, '${metric}')`);
    lines.push("");
  } else if (parsed.sortIntent.direction === "bottom") {
    lines.push(`# Bottom ${parsed.sortIntent.n} performers`);
    lines.push(`result = result.nsmallest(${parsed.sortIntent.n}, '${metric}')`);
    lines.push("");
  }

  // Highlight annotation
  if (parsed.highlightIntent.active) {
    lines.push(`# Identify top-performing group (for annotation)`);
    lines.push(`top_row = result.loc[result['${metric}'].idxmax()]`);
    lines.push(`print(f"Top performer: {top_row}")`);
    lines.push("");
  }

  lines.push(`print(result.to_string(index=False))`);
  return lines.join("\n");
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN EXPORT — Parse a complex multi-intent query
// ─────────────────────────────────────────────────────────────────────────────
export function parseComplexQuery(userQuery: string): ParsedComplexQuery {
  const q        = userQuery.toLowerCase();
  const registry = getFieldRegistry();

  // ── 1. Extract all signals ──────────────────────────────────────────────
  const aggregation     = extractAggregation(q);
  const timeGrouping    = extractTimeGrouping(q);
  const timeRange       = extractTimeRange(q);
  const sortIntent      = extractSortIntent(q);

  // ── 2. Resolve metric ────────────────────────────────────────────────────
  const metric = resolveMetric(q, registry);

  // ── 3. Resolve primary dimension (prefer temporal if time keywords present)
  const primaryDim = resolveDimension(q, registry, undefined, !!timeGrouping)
    ?? registry.find((f) => f.isDimension)
    ?? { column: "Channel_Used", label: "Channel", type: "dimension" as const, aliases: ["channel"], examples: [], isMetric: false, isDimension: true };

  // ── 4. Resolve secondary breakdown ──────────────────────────────────────
  const secondaryBreakdown = extractSecondaryBreakdown(q, primaryDim, registry);

  // ── 5. Resolve highlight intent ─────────────────────────────────────────
  const highlightIntent = extractHighlightIntent(q, metric, registry);

  // ── 6. Determine complexity ─────────────────────────────────────────────
  // A query is "complex" only when it has TWO OR MORE of these STRONG signals.
  // Time grouping alone (e.g. "monthly revenue") is NOT complex — it is just
  // a standard time-series query handled by the normal LLM path.
  // "complex" means the query COMBINES multiple simultaneous intents that
  // require the multi-pass complex parser (time filter + breakdown, etc.).
  const complexitySignals = [
    timeRange.type !== "none",          // explicit period filter (Q3, 2023, Jan)
    secondaryBreakdown.active,          // second group-by dimension
    highlightIntent.active,             // "highlight top performer"
    sortIntent.direction !== "none",    // top N / bottom N ranking
  ].filter(Boolean).length;

  // isComplex requires ≥ 2 strong signals.
  // A plain time-series query ("show monthly revenue") has 0 strong signals
  // and should go through the normal LLM path → correct Line chart.
  const isComplex = complexitySignals >= 2;

  // ── 7. Select chart type ─────────────────────────────────────────────────
  const { chartType, ruleId, reasoning } = selectComplexChartType(
    q, primaryDim, secondaryBreakdown, sortIntent, timeGrouping
  );

  // ── 8. Build human-readable intent summary ──────────────────────────────
  const parsedIntents: string[] = [
    `📊 Metric: **${metric.label}** (${aggregation})`,
    `🗂️ Group by: **${primaryDim.label}**`,
  ];
  if (timeGrouping)               parsedIntents.push(`⏱ Time grouping: **${timeGrouping}**`);
  if (timeRange.type !== "none")  parsedIntents.push(`📅 Time filter: **${timeRange.label}**`);
  if (secondaryBreakdown.active)  parsedIntents.push(`🔀 Secondary breakdown: **${secondaryBreakdown.label}**`);
  if (highlightIntent.active)     parsedIntents.push(`⭐ Highlight: **${highlightIntent.label}**`);
  if (sortIntent.direction !== "none") parsedIntents.push(`🏆 Ranking: **${sortIntent.direction} ${sortIntent.n}**`);

  // ── 9. Build the full query object (without pandasQuery first) ──────────
  const partial: Omit<ParsedComplexQuery, "pandasQuery"> = {
    isComplex,
    metric,
    groupBy: primaryDim,
    aggregation,
    timeGrouping,
    timeRange,
    secondaryBreakdown,
    sortIntent,
    highlightIntent,
    chartType,
    ruleId,
    reasoning,
    parsedIntents,
  };

  const pandasQuery = buildComplexPandasQuery(partial);

  return { ...partial, pandasQuery };
}

// ─────────────────────────────────────────────────────────────────────────────
// Apply time range filter to data rows
// ─────────────────────────────────────────────────────────────────────────────
export function applyTimeRangeFilter(
  data: Record<string, unknown>[],
  dateCol: string,
  timeRange: TimeRange
): Record<string, unknown>[] {
  if (timeRange.type === "none") return data;

  return data.filter((row) => {
    const raw = row[dateCol];
    if (!raw) return false;

    const d = new Date(String(raw));
    if (isNaN(d.getTime())) return false;

    const month = d.getMonth() + 1;
    const year  = d.getFullYear();

    if (timeRange.type === "quarter" && timeRange.months) {
      return timeRange.months.includes(month);
    }
    if (timeRange.type === "month_range" && timeRange.months) {
      return timeRange.months.includes(month);
    }
    if (timeRange.type === "year" && timeRange.year) {
      return year === timeRange.year;
    }
    if (timeRange.type === "ytd") {
      const now = new Date();
      return year === now.getFullYear() && d <= now;
    }
    return true;
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Multi-dimensional aggregation
// Groups by primaryDim × secondaryDim, returns pivoted data for multi-series charts
// ─────────────────────────────────────────────────────────────────────────────
export function aggregateMultiDim(
  data: Record<string, unknown>[],
  primaryCol: string,
  secondaryCol: string,
  metricCol: string,
  aggregation: "sum" | "avg" | "count" | "max" | "min"
): { data: Record<string, unknown>[]; seriesKeys: string[] } {
  // Step 1: group by primary × secondary
  const groups: Map<string, Map<string, number[]>> = new Map();

  for (const row of data) {
    const pk = String(row[primaryCol] ?? "");
    const sk = String(row[secondaryCol] ?? "");
    if (!pk || pk === "null" || pk === "undefined") continue;
    if (!sk || sk === "null" || sk === "undefined") continue;

    if (!groups.has(pk)) groups.set(pk, new Map());
    const inner = groups.get(pk)!;
    if (!inner.has(sk)) inner.set(sk, []);

    const val = Number(row[metricCol]);
    if (!isNaN(val) && isFinite(val)) {
      inner.get(sk)!.push(val);
    }
  }

  // Step 2: collect all secondary keys (series names)
  const allSecondaryKeys = Array.from(
    new Set(Array.from(groups.values()).flatMap((inner) => Array.from(inner.keys())))
  ).sort();

  // Step 3: compute aggregated value for each primary × secondary cell
  const aggregate = (values: number[]): number => {
    if (!values.length) return 0;
    switch (aggregation) {
      case "sum":   return values.reduce((a, b) => a + b, 0);
      case "avg":   return values.reduce((a, b) => a + b, 0) / values.length;
      case "count": return values.length;
      case "max":   return Math.max(...values);
      case "min":   return Math.min(...values);
      default:      return values.reduce((a, b) => a + b, 0);
    }
  };

  // Step 4: build wide-format rows
  const result: Record<string, unknown>[] = [];
  for (const [pk, inner] of Array.from(groups.entries())) {
    const row: Record<string, unknown> = { [primaryCol]: pk };
    for (const sk of allSecondaryKeys) {
      const values = inner.get(sk) ?? [];
      row[sk] = Math.round(aggregate(values) * 100) / 100;
    }
    result.push(row);
  }

  // Sort by primary key (temporal: lexicographic; categorical: by total desc)
  result.sort((a, b) => {
    const aStr = String(a[primaryCol]);
    const bStr = String(b[primaryCol]);
    // Temporal: always sort ascending by label
    if (/^\d{4}/.test(aStr)) return aStr.localeCompare(bStr);
    // Categorical: sort by total of all series desc
    const aTotal = allSecondaryKeys.reduce((s, k) => s + Number(a[k] ?? 0), 0);
    const bTotal = allSecondaryKeys.reduce((s, k) => s + Number(b[k] ?? 0), 0);
    return bTotal - aTotal;
  });

  return { data: result, seriesKeys: allSecondaryKeys };
}

// ─────────────────────────────────────────────────────────────────────────────
// Find top performer for highlight annotation
// ─────────────────────────────────────────────────────────────────────────────
export function findTopPerformer(
  data: Record<string, unknown>[],
  xKey: string,
  seriesKeys: string[]
): { label: string; value: number; seriesKey: string } | null {
  let topLabel = "";
  let topValue = -Infinity;
  let topSeries = "";

  for (const row of data) {
    for (const sk of seriesKeys) {
      const val = Number(row[sk] ?? 0);
      if (val > topValue) {
        topValue  = val;
        topLabel  = String(row[xKey]);
        topSeries = sk;
      }
    }
  }

  return topLabel ? { label: topLabel, value: topValue, seriesKey: topSeries } : null;
}
