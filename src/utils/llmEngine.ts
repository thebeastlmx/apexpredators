/**
 * llmEngine.ts — Deterministic LLM simulation.
 * Returns a structured JSON response for any natural-language query.
 */

export type LLMChartType = "line" | "bar" | "pie" | "scatter" | "area";

export interface LLMResponse {
  pandas_query:  string;
  chart_type:    LLMChartType;
  x:             string;
  y:             string;
  insight:       string;
  aggregation:   "sum" | "avg" | "count" | "max" | "min";
  timeGrouping?: "month" | "quarter" | "year" | "week";
  reasoning:     string;
  ruleId:        string;
}

export const CHART_RULES = [
  { id: "time_series",            label: "Time-series data",              chartType: "line"    as LLMChartType, emoji: "📈", color: "#6366f1", description: "Data grouped by time → Line chart." },
  { id: "category_comparison",    label: "Category comparison",           chartType: "bar"     as LLMChartType, emoji: "📊", color: "#8b5cf6", description: "Metrics by category → Bar chart." },
  { id: "parts_of_whole",         label: "Parts of a whole",             chartType: "pie"     as LLMChartType, emoji: "🥧", color: "#ec4899", description: "Proportional share → Pie chart." },
  { id: "relationship",           label: "Relationship between variables",chartType: "scatter" as LLMChartType, emoji: "✦",  color: "#f59e0b", description: "Two numeric metrics → Scatter plot." },
  { id: "performance_comparison", label: "Performance comparisons",       chartType: "bar"     as LLMChartType, emoji: "🏆", color: "#10b981", description: "Top/best/highest → sorted Bar chart." },
];

// ── Field registries (updated dynamically when CSV is uploaded) ───────────────
export interface FieldDef {
  column:      string;
  label:       string;
  type:        "metric" | "dimension" | "temporal" | "identifier";
  aliases:     string[];
  isMetric:    boolean;
  isDimension: boolean;
  unit?:       string;
  examples:    string[];
}

// Static registry for the built-in sample dataset
const STATIC_REGISTRY: FieldDef[] = [
  { column: "Campaign_ID",       label: "Campaign ID",        type: "identifier", aliases: ["campaign id","id"],                                                   isMetric: false, isDimension: false, examples: ["C001"] },
  { column: "Campaign_Type",     label: "Campaign Type",      type: "dimension",  aliases: ["campaign type","type","types","campaign","kind"],                      isMetric: false, isDimension: true,  examples: ["Email","Social Media","Search"] },
  { column: "Target_Audience",   label: "Target Audience",    type: "dimension",  aliases: ["target audience","audience","demographic","age group","age"],           isMetric: false, isDimension: true,  examples: ["18-24","25-34","35-44"] },
  { column: "Channel_Used",      label: "Channel",            type: "dimension",  aliases: ["channel","channels","platform","medium","source","network"],            isMetric: false, isDimension: true,  examples: ["Email","Facebook","YouTube"] },
  { column: "Language",          label: "Language",           type: "dimension",  aliases: ["language","languages","locale","lang"],                                 isMetric: false, isDimension: true,  examples: ["English","Spanish","French"] },
  { column: "Customer_Segment",  label: "Customer Segment",   type: "dimension",  aliases: ["customer segment","segment","segments","tier"],                         isMetric: false, isDimension: true,  examples: ["Premium","Mid-Market","Budget"] },
  { column: "Date",              label: "Date",               type: "temporal",   aliases: ["date","month","monthly","quarter","quarterly","year","yearly","trend","weekly","week","over time","time","period","timeline"], isMetric: false, isDimension: true, examples: ["2024-01","2024-Q1"] },
  { column: "Duration",          label: "Campaign Duration",  type: "metric",     aliases: ["duration","days","length"],                                             isMetric: true,  isDimension: false, unit: "days", examples: ["30","60","90"] },
  { column: "Impressions",       label: "Impressions",        type: "metric",     aliases: ["impressions","impression","reach","views","exposure"],                  isMetric: true,  isDimension: false, examples: ["12,400","250,000"] },
  { column: "Clicks",            label: "Clicks",             type: "metric",     aliases: ["clicks","click","click-throughs"],                                      isMetric: true,  isDimension: false, examples: ["340","4,200"] },
  { column: "Leads",             label: "Leads",              type: "metric",     aliases: ["leads","lead","prospects"],                                             isMetric: true,  isDimension: false, examples: ["12","340"] },
  { column: "Conversions",       label: "Conversions",        type: "metric",     aliases: ["conversions","conversion","converted"],                                 isMetric: true,  isDimension: false, examples: ["5","120"] },
  { column: "Revenue",           label: "Revenue",            type: "metric",     aliases: ["revenue","sales","income","earnings","money","receipts","total revenue"], isMetric: true, isDimension: false, unit: "$", examples: ["$4,200","$128,000"] },
  { column: "Acquisition_Cost",  label: "Acquisition Cost",   type: "metric",     aliases: ["acquisition cost","cost","spend","spending","budget","cpa","ad spend"], isMetric: true,  isDimension: false, unit: "$", examples: ["$120","$3,400"] },
  { column: "ROI",               label: "ROI",                type: "metric",     aliases: ["roi","return on investment","return","profitability","efficiency"],     isMetric: true,  isDimension: false, unit: "%", examples: ["45%","120%"] },
  { column: "Engagement_Score",  label: "Engagement Score",   type: "metric",     aliases: ["engagement score","engagement","score","interactions"],                 isMetric: true,  isDimension: false, examples: ["3.2","7.8"] },
];

let _dynamicRegistry: FieldDef[] | null = null;
let _csvFilename     = "dataset.csv";

export function setDynamicRegistry(fields: FieldDef[], filename = "dataset.csv"): void {
  _dynamicRegistry = fields;
  _csvFilename     = filename;
}
export function clearDynamicRegistry(): void {
  _dynamicRegistry = null;
  _csvFilename     = "dataset.csv";
}
export function getRegistry(): FieldDef[] {
  return _dynamicRegistry ?? STATIC_REGISTRY;
}
export function isDynamicMode(): boolean {
  return _dynamicRegistry !== null;
}
export function getCsvFilename(): string {
  return _csvFilename;
}

// ── Aggregation keyword map ───────────────────────────────────────────────────
const AGG_MAP: Record<string, "sum" | "avg" | "count" | "max" | "min"> = {
  total: "sum", sum: "sum",
  average: "avg", avg: "avg", mean: "avg",
  count: "count", number: "count", "how many": "count",
  maximum: "max", max: "max", highest: "max", top: "max", best: "max",
  minimum: "min", min: "min", lowest: "min", bottom: "min", worst: "min",
};

function resolveAggregation(q: string): "sum" | "avg" | "count" | "max" | "min" {
  for (const [kw, agg] of Object.entries(AGG_MAP)) {
    if (q.includes(kw)) return agg;
  }
  return "sum";
}

function resolveMetric(q: string): FieldDef {
  const registry = getRegistry();
  const metrics  = registry.filter((f) => f.isMetric);
  // Greedy longest-alias match
  const sorted = metrics.flatMap((f) => f.aliases.map((a) => ({ field: f, alias: a })))
    .sort((a, b) => b.alias.length - a.alias.length);
  for (const { field, alias } of sorted) {
    if (q.includes(alias)) return field;
  }
  // Default to first metric
  return metrics[0] ?? registry[0];
}

function resolveDimension(q: string, forceCategory = false): FieldDef {
  const registry   = getRegistry();
  const dimensions = registry.filter((f) => f.isDimension);

  // Time keywords — checked with word-boundary to avoid false matches
  const timeKws = ["monthly","quarterly","yearly","weekly","daily","over time","timeline","trend","time series"];
  const timeBoundaryKws = ["month","quarter","year","week","date"];

  const isTimeQuery =
    !forceCategory && (
      timeKws.some((kw) => q.includes(kw)) ||
      timeBoundaryKws.some((kw) => new RegExp(`\\b${kw}\\b`).test(q))
    );

  if (isTimeQuery) {
    const temporal = dimensions.find((f) => f.type === "temporal");
    if (temporal) return temporal;
  }

  // Greedy longest-alias match
  const sorted = dimensions
    .filter((f) => f.type !== "temporal")
    .flatMap((f) => f.aliases.map((a) => ({ field: f, alias: a })))
    .sort((a, b) => b.alias.length - a.alias.length);

  for (const { field, alias } of sorted) {
    if (q.includes(alias)) return field;
  }

  // Fallback: first non-temporal dimension
  const fallback = dimensions.find((f) => f.type !== "temporal") ?? dimensions[0];
  return fallback ?? registry.find((f) => f.isDimension) ?? registry[0];
}

function resolveTimeGrouping(q: string): "month" | "quarter" | "year" | "week" | undefined {
  if (/\bweekly\b|\bweek\b|\bweeks\b/i.test(q))   return "week";
  if (/\bquarterly\b|\bquarter\b|\bq[1-4]\b/i.test(q)) return "quarter";
  if (/\byearly\b|\bannual\b|\bannually\b|\bby year\b/i.test(q)) return "year";
  if (/\bmonthly\b|\bmonth\b|\bmonths\b|\bby month\b/i.test(q)) return "month";
  if (/\bover time\b|\btrend\b|\btimeline\b|\btime series\b/i.test(q)) return "month";
  return undefined;
}

function selectChartType(q: string, dim: FieldDef, agg: "sum" | "avg" | "count" | "max" | "min"): { chartType: LLMChartType; ruleId: string; reasoning: string } {
  // 0. Explicit override
  const overrides: [RegExp, LLMChartType][] = [
    [/\bbar\s+chart\b|\bbar\s+graph\b|\bcolumn\s+chart\b/i, "bar"],
    [/\bpie\s+chart\b|\bdonut\s+chart\b/i,                  "pie"],
    [/\bscatter\s+plot\b|\bscatter\s+chart\b/i,             "scatter"],
    [/\barea\s+chart\b|\barea\s+graph\b/i,                  "area"],
    [/\bline\s+chart\b|\bline\s+graph\b/i,                  "line"],
  ];
  for (const [re, ct] of overrides) {
    if (re.test(q)) return { chartType: ct, ruleId: "explicit_override", reasoning: `User requested a ${ct} chart.` };
  }

  // 1. Time series → Line
  if (dim.type === "temporal") {
    return { chartType: "line", ruleId: "time_series", reasoning: "Temporal dimension detected — Line chart shows trends over time." };
  }

  // 4. Relationship → Scatter
  if (/\bvs\.?\b|\bversus\b|\bcorrelation\b|\bscatter\b|\bagainst\b|\bcompared\s+to\b/i.test(q)) {
    return { chartType: "scatter", ruleId: "relationship", reasoning: "Correlation/relationship query — Scatter plot selected." };
  }

  // 3. Parts of whole → Pie
  if (/\bshare\b|\bproportion\b|\bpercentage\b|\bcomposition\b|\bmix\b|\bpie\b/i.test(q)) {
    return { chartType: "pie", ruleId: "parts_of_whole", reasoning: "Composition query — Pie chart selected." };
  }

  // 5. Performance → sorted Bar
  if (/\btop\b|\bbest\b|\bworst\b|\bhighest\b|\blowest\b|\branking\b|\bperformance\b/i.test(q) || agg === "max" || agg === "min") {
    return { chartType: "bar", ruleId: "performance_comparison", reasoning: "Performance ranking — sorted Bar chart selected." };
  }

  // 2. Default → Bar
  return { chartType: "bar", ruleId: "category_comparison", reasoning: `Category comparison by ${dim.label} — Bar chart selected.` };
}

// ── Main LLM call ─────────────────────────────────────────────────────────────
export function callLLM(query: string): LLMResponse {
  const q   = query.toLowerCase().trim();
  const agg = resolveAggregation(q);

  // Detect scatter (two metrics)
  const isScatter = /\bvs\.?\b|\bversus\b|\bcorrelation\b|\bscatter\b|\bagainst\b|\bcompared\s+to\b/i.test(q);

  let metric: FieldDef;
  let dim:    FieldDef;
  let scatterY: FieldDef | null = null;

  if (isScatter) {
    const registry = getRegistry();
    const metrics  = registry.filter((f) => f.isMetric);
    const vsPatterns = [/ vs\.? /, / versus /, / against /, / compared to /, / and /];
    let m1: FieldDef | null = null;
    let m2: FieldDef | null = null;
    for (const pat of vsPatterns) {
      const parts = q.split(pat);
      if (parts.length >= 2) {
        const sorted = metrics.flatMap((f) => f.aliases.map((a) => ({ field: f, alias: a }))).sort((a, b) => b.alias.length - a.alias.length);
        for (const { field, alias } of sorted) {
          if (!m1 && parts[0].includes(alias)) { m1 = field; continue; }
          if (!m2 && parts[1]?.includes(alias)) { m2 = field; continue; }
        }
        break;
      }
    }
    metric   = m1 ?? metrics[0] ?? STATIC_REGISTRY[8];
    scatterY = m2 ?? metrics.find((f) => f !== metric) ?? metrics[1] ?? STATIC_REGISTRY[9];
    dim      = metric;
  } else {
    metric = resolveMetric(q);
    dim    = resolveDimension(q);
  }

  const timeGrouping = dim.type === "temporal" ? resolveTimeGrouping(q) ?? "month" : undefined;
  const { chartType, ruleId, reasoning } = selectChartType(q, dim, agg);

  // Build pandas query string
  const csv    = getCsvFilename();
  const aggFn  = agg === "avg" ? "mean" : agg;
  let pandasQ: string;
  if (isScatter && scatterY) {
    pandasQ = `import pandas as pd\ndf = pd.read_csv("${csv}")\nresult = df[["${metric.column}", "${scatterY.column}"]].dropna()\nprint(result)`;
  } else if (dim.type === "temporal") {
    const tg = timeGrouping ?? "month";
    pandasQ = `import pandas as pd\ndf = pd.read_csv("${csv}")\ndf["${dim.column}"] = pd.to_datetime(df["${dim.column}"])\ndf["_period"] = df["${dim.column}"].dt.to_period("${tg[0].toUpperCase()}")\nresult = df.groupby("_period")["${metric.column}"].${aggFn}()\nprint(result)`;
  } else {
    pandasQ = `import pandas as pd\ndf = pd.read_csv("${csv}")\nresult = df.groupby("${dim.column}")["${metric.column}"].${aggFn}().sort_values(ascending=False)\nprint(result)`;
  }

  const insight = `Showing ${agg} of ${metric.label} grouped by ${dim.type === "temporal" ? (timeGrouping ?? "month") : dim.label}. ${reasoning}`;

  return {
    pandas_query: pandasQ,
    chart_type:   chartType,
    x:            isScatter ? metric.column : (dim.type === "temporal" ? (timeGrouping ?? "month") : dim.column),
    y:            isScatter ? (scatterY?.column ?? metric.column) : metric.column,
    insight,
    aggregation:  agg,
    timeGrouping,
    reasoning,
    ruleId,
  };
}
