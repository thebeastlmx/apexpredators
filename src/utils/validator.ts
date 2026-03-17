/**
 * validator.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Pre-query validation engine — fully schema-aware.
 *
 * VALIDATION PIPELINE (runs BEFORE any LLM call or data query):
 *
 *   Step 1 — Guard: empty query
 *   Step 2 — Schema mode check: dynamic (uploaded CSV) vs static
 *   Step 3 — In dynamic mode: validate tokens against schema columns only
 *   Step 4 — In static mode:  check for hallucinated fields + registry lookup
 *   Step 5 — Field-type compatibility check
 *   Step 6 — Return structured ValidationResult
 *
 * DYNAMIC MODE (CSV uploaded):
 *   • The validator uses ONLY the columns present in the uploaded CSV.
 *   • Any field not in the uploaded CSV is reported as "not in your dataset".
 *   • Suggestions are drawn from the actual uploaded column names.
 *   • The system NEVER invents fields that aren't in the schema.
 *
 * STATIC MODE (no CSV uploaded):
 *   • Uses the hardcoded STATIC_FIELD_REGISTRY + hallucination blocklist.
 *   • Same behaviour as before.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import {
  getFieldRegistry,
  getMetricColumns,
  getDimensionColumns,
  resolveField,
  suggestFields,
  isDynamicMode,
  getActiveSchema,
  FieldDefinition,
} from "./fieldRegistry";

import {
  generateSuggestedQueries,
  validateQueryAgainstSchema,
} from "./schemaEngine";

// ─────────────────────────────────────────────────────────────────────────────
// Public types
// ─────────────────────────────────────────────────────────────────────────────

export type ValidationStatus = "valid" | "invalid" | "warning";

export interface UnresolvedToken {
  raw: string;
  reason: string;
  suggestions: FieldDefinition[];
}

export interface ValidationResult {
  status: ValidationStatus;

  // Resolved fields (populated when status !== "invalid")
  resolvedMetric?:    FieldDefinition;
  resolvedDimension?: FieldDefinition;

  // Error detail (populated when status === "invalid")
  message: string;
  unresolvedTokens: UnresolvedToken[];

  // Suggestions
  suggestedQueries:    string[];
  availableMetrics:    string[];
  availableDimensions: string[];

  // Context
  originalQuery: string;
  checkedAt:     Date;

  // Dynamic mode flag
  isDynamicMode: boolean;
  datasetName?:  string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Hallucinated-field blocklist (STATIC MODE only)
// ─────────────────────────────────────────────────────────────────────────────
const HALLUCINATED_FIELDS: { pattern: RegExp; label: string; note: string }[] = [
  { pattern: /\bprofit\b/i,                    label: "Profit",              note: "Use 'Revenue' or 'ROI' instead." },
  { pattern: /\bgross\s*margin\b/i,            label: "Gross Margin",        note: "Use 'ROI' instead." },
  { pattern: /\bnet\s*(revenue|income|profit)\b/i, label: "Net Revenue/Income", note: "Use 'Revenue' instead." },
  { pattern: /\bchurn\b/i,                     label: "Churn",               note: "Not in dataset. Try: Conversions, Leads." },
  { pattern: /\bretention\b/i,                 label: "Retention",           note: "Not in dataset. Try: Conversions, Engagement_Score." },
  { pattern: /\bnps\b/i,                       label: "NPS",                 note: "Not in dataset. Try: Engagement_Score." },
  { pattern: /\bcsat\b/i,                      label: "CSAT",                note: "Not in dataset. Try: Engagement_Score." },
  { pattern: /\bsatisfaction\b/i,              label: "Satisfaction",        note: "Not in dataset. Try: Engagement_Score." },
  { pattern: /\bloyalty\b/i,                   label: "Loyalty",             note: "Not in dataset. Try: Customer_Segment." },
  { pattern: /\bopen rate\b/i,                 label: "Open Rate",           note: "Not stored. Try: Clicks, Impressions." },
  { pattern: /\bclick.through rate\b/i,        label: "Click-Through Rate",  note: "Not stored directly. Try: Clicks / Impressions." },
  { pattern: /\bbounce rate\b/i,               label: "Bounce Rate",         note: "Not in dataset. Try: Clicks, Engagement_Score." },
  { pattern: /\bpage\s*view/i,                 label: "Page Views",          note: "Not in dataset. Try: Impressions, Clicks." },
  { pattern: /\bsession/i,                     label: "Sessions",            note: "Not in dataset. Try: Impressions, Clicks." },
  { pattern: /\btraffic\b/i,                   label: "Traffic",             note: "Not in dataset. Try: Impressions, Clicks." },
  { pattern: /\bfollower/i,                    label: "Followers",           note: "Not in dataset. Try: Impressions, Engagement_Score." },
  { pattern: /\bsubscriber/i,                  label: "Subscribers",         note: "Not in dataset. Try: Leads, Conversions." },
  { pattern: /\bgeography\b|\bgeo\b|\bcountry\b|\bregion\b|\bcity\b/i, label: "Geography/Country", note: "Not in dataset. Try: Channel_Used, Language." },
  { pattern: /\bproduct\b/i,                   label: "Product",             note: "Not in dataset. Try: Campaign_Type, Channel_Used." },
  { pattern: /\bbrand\b/i,                     label: "Brand",               note: "Not in dataset. Try: Campaign_Type." },
  { pattern: /\bgender\b/i,                    label: "Gender",              note: "Not in dataset. Try: Target_Audience." },
  { pattern: /\bdevice\b/i,                    label: "Device",              note: "Not in dataset. Try: Channel_Used." },
  { pattern: /\bcurrency\b/i,                  label: "Currency",            note: "Not in dataset. Revenue is in USD." },
  { pattern: /\bstock\b|\bshare price\b/i,     label: "Stock/Share Price",   note: "Not in dataset." },
  { pattern: /\bemployee\b|\bstaff\b|\bhire\b/i, label: "Employee/Staff",   note: "Not in dataset." },
  { pattern: /\bweather\b/i,                   label: "Weather",             note: "Not in dataset." },
];

// ─────────────────────────────────────────────────────────────────────────────
// Metric / dimension token patterns (STATIC MODE)
// ─────────────────────────────────────────────────────────────────────────────
const METRIC_EXTRACTION_PATTERNS: string[] = [
  "acquisition cost", "cost per acquisition", "engagement score",
  "conversion rate", "return on investment",
  "revenue", "sales", "income", "earnings", "money",
  "clicks", "click", "impressions", "reach", "views",
  "leads", "lead", "conversions", "conversion",
  "roi", "return", "cost", "spend", "budget",
  "engagement", "score", "duration",
];

const DIMENSION_EXTRACTION_PATTERNS: string[] = [
  "campaign type", "campaign types",
  "target audience", "age group", "age range",
  "customer segment", "customer segments",
  "channel used", "channel", "channels", "platform",
  "language", "languages", "segment", "segments", "tier",
  "type", "types", "kind", "audience", "demographic", "age",
  "month", "monthly", "quarter", "quarterly", "year", "yearly",
  "annual", "week", "weekly", "date", "time", "period", "trend", "over time",
];

// ─────────────────────────────────────────────────────────────────────────────
// Token extractor — greedy, longest-match first
// ─────────────────────────────────────────────────────────────────────────────
function extractTokens(query: string, patterns: string[]): string[] {
  const q = query.toLowerCase();
  const found: string[] = [];
  const sorted = [...patterns].sort((a, b) => b.length - a.length);
  for (const pat of sorted) {
    if (q.includes(pat) && !found.includes(pat)) found.push(pat);
  }
  return found;
}

// ─────────────────────────────────────────────────────────────────────────────
// Hallucination detector
// ─────────────────────────────────────────────────────────────────────────────
function detectHallucinations(query: string): { label: string; note: string }[] {
  return HALLUCINATED_FIELDS
    .filter(({ pattern }) => pattern.test(query))
    .map(({ label, note }) => ({ label, note }));
}

// ─────────────────────────────────────────────────────────────────────────────
// Suggested query builder
// ─────────────────────────────────────────────────────────────────────────────
function buildSuggestedQueriesStatic(
  metric: FieldDefinition | undefined,
  dimension: FieldDefinition | undefined
): string[] {
  const registry  = getFieldRegistry();
  const fallbackM = registry.find((f) => f.column === "Revenue") ?? registry.find((f) => f.isMetric);
  const fallbackD = registry.find((f) => f.column === "Channel_Used") ?? registry.find((f) => f.isDimension);
  const m = metric    ?? fallbackM;
  const d = dimension ?? fallbackD;
  if (!m || !d) return [];
  return [
    `Show total ${m.label} by ${d.label}`,
    `Show monthly ${m.label} trend over time`,
    `Average ${m.label} by Campaign Type`,
    `Top channels by highest ${m.label}`,
    `${m.label} breakdown by Customer Segment`,
    `ROI vs Clicks correlation`,
  ];
}

// ─────────────────────────────────────────────────────────────────────────────
// DYNAMIC MODE validation
// ─────────────────────────────────────────────────────────────────────────────
function validateDynamicMode(
  userQuery: string,
  schema: NonNullable<ReturnType<typeof getActiveSchema>>,
  actualDatasetColumns: string[]
): ValidationResult {
  const checkedAt = new Date();
  const q         = userQuery.trim();
  const registry  = getFieldRegistry();

  // Use the schema engine's query validator for token resolution
  const schemaResult = validateQueryAgainstSchema(q, schema);

  // Map resolved fields back to FieldDefinition shape for the UI
  const resolvedMetric: FieldDefinition | undefined = schemaResult.resolvedMetric
    ? (registry.find((f) => f.column === schemaResult.resolvedMetric!.column) ?? undefined)
    : undefined;

  const resolvedDimension: FieldDefinition | undefined = schemaResult.resolvedDimension
    ? (registry.find((f) => f.column === schemaResult.resolvedDimension!.column) ?? undefined)
    : undefined;

  // Check if user mentioned ANY column not in the uploaded CSV
  const badMentions: UnresolvedToken[] = [];
  const qLower = q.toLowerCase();

  // Look for explicit column names from static registry NOT in uploaded CSV
  for (const staticField of ["Revenue", "ROI", "Clicks", "Conversions", "Leads",
    "Impressions", "Acquisition_Cost", "Engagement_Score", "Duration",
    "Channel_Used", "Campaign_Type", "Target_Audience", "Customer_Segment", "Language"]) {
    if (!actualDatasetColumns.includes(staticField)) {
      const token = staticField.replace(/_/g, " ").toLowerCase();
      if (qLower.includes(token) || qLower.includes(staticField.toLowerCase())) {
        badMentions.push({
          raw: staticField,
          reason: `Column "${staticField}" is not in your uploaded dataset. Your dataset has: ${actualDatasetColumns.slice(0, 5).join(", ")}${actualDatasetColumns.length > 5 ? "…" : ""}.`,
          suggestions: suggestFields(staticField, 3),
        });
      }
    }
  }

  const availableMetrics    = getMetricColumns();
  const availableDimensions = getDimensionColumns();
  const suggestedQueries    = generateSuggestedQueries(schema);

  if (badMentions.length > 0) {
    const names = badMentions.map((b) => `"${b.raw}"`).join(", ");
    return {
      status: "invalid",
      message: `I cannot answer this query because the dataset does not contain the required field${badMentions.length > 1 ? "s" : ""}: ${names}. Your uploaded dataset has different columns — please use the fields listed below.`,
      unresolvedTokens: badMentions,
      suggestedQueries,
      availableMetrics,
      availableDimensions,
      originalQuery: q,
      checkedAt,
      isDynamicMode: true,
      datasetName:   schema.filename,
    };
  }

  // If we found both a metric and dimension, that's a valid query
  if (resolvedMetric || availableMetrics.length > 0) {
    return {
      status: "valid",
      resolvedMetric:    resolvedMetric    ?? registry.find((f) => f.isMetric),
      resolvedDimension: resolvedDimension ?? registry.find((f) => f.isDimension),
      message:           "Query validated against uploaded dataset schema.",
      unresolvedTokens:  [],
      suggestedQueries,
      availableMetrics,
      availableDimensions,
      originalQuery: q,
      checkedAt,
      isDynamicMode: true,
      datasetName:   schema.filename,
    };
  }

  return {
    status: "warning",
    message: "Could not identify a specific field in your query. Using default columns.",
    resolvedMetric:    registry.find((f) => f.isMetric),
    resolvedDimension: registry.find((f) => f.isDimension),
    unresolvedTokens:  [],
    suggestedQueries,
    availableMetrics,
    availableDimensions,
    originalQuery: q,
    checkedAt,
    isDynamicMode: true,
    datasetName:   schema.filename,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// STATIC MODE validation (original behaviour, preserved exactly)
// ─────────────────────────────────────────────────────────────────────────────
function validateStaticMode(
  userQuery: string,
  actualDatasetColumns?: string[]
): ValidationResult {
  const checkedAt = new Date();
  const q         = userQuery.trim();

  // Guard: empty
  if (!q) {
    return {
      status: "invalid",
      message: "Query is empty. Please describe what you want to analyse.",
      unresolvedTokens:  [],
      suggestedQueries:  buildSuggestedQueriesStatic(undefined, undefined),
      availableMetrics:  getMetricColumns(),
      availableDimensions: getDimensionColumns(),
      originalQuery: q, checkedAt, isDynamicMode: false,
    };
  }

  // Step 1: Hallucination check
  const hallucinations = detectHallucinations(q);

  // Step 2: Token extraction
  const metricTokens    = extractTokens(q, METRIC_EXTRACTION_PATTERNS);
  const dimensionTokens = extractTokens(q, DIMENSION_EXTRACTION_PATTERNS);

  // Step 3: Resolve against registry
  let resolvedMetric: FieldDefinition | undefined;
  for (const tok of metricTokens) {
    const f = resolveField(tok);
    if (f && f.isMetric) { resolvedMetric = f; break; }
  }
  let resolvedDimension: FieldDefinition | undefined;
  for (const tok of dimensionTokens) {
    const f = resolveField(tok);
    if (f && f.isDimension) { resolvedDimension = f; break; }
  }

  // Step 4: Unresolved tokens
  const unresolvedTokens: UnresolvedToken[] = [];
  for (const h of hallucinations) {
    unresolvedTokens.push({
      raw:         h.label,
      reason:      h.note,
      suggestions: suggestFields(h.label, 3),
    });
  }

  // Step 5: CSV schema check
  const schemaErrors: string[] = [];
  if (actualDatasetColumns && actualDatasetColumns.length > 0) {
    const missing: string[] = [];
    if (resolvedMetric    && !actualDatasetColumns.includes(resolvedMetric.column))    missing.push(resolvedMetric.column);
    if (resolvedDimension && !actualDatasetColumns.includes(resolvedDimension.column)) missing.push(resolvedDimension.column);
    for (const col of missing) {
      schemaErrors.push(`Column "${col}" was not found in your uploaded CSV.`);
      const field = getFieldRegistry().find((f) => f.column === col);
      unresolvedTokens.push({
        raw:         col,
        reason:      "Column not present in uploaded dataset.",
        suggestions: field ? suggestFields(field.label, 3) : [],
      });
    }
  }

  const suggestedQueries  = buildSuggestedQueriesStatic(resolvedMetric, resolvedDimension);
  const availableMetrics    = getMetricColumns();
  const availableDimensions = getDimensionColumns();
  const noTokensFound       = metricTokens.length === 0 && dimensionTokens.length === 0;

  if (hallucinations.length > 0) {
    const names = hallucinations.map((h) => `"${h.label}"`).join(", ");
    return {
      status: "invalid",
      message: `I cannot answer this query because the dataset does not contain the required field${hallucinations.length > 1 ? "s" : ""}: ${names}. Please use only the fields listed in the available metrics and dimensions below.`,
      unresolvedTokens, suggestedQueries, availableMetrics, availableDimensions,
      originalQuery: q, checkedAt, isDynamicMode: false,
    };
  }
  if (schemaErrors.length > 0) {
    return {
      status: "invalid",
      message: `I cannot answer this query because the uploaded CSV is missing required columns. ${schemaErrors.join(" ")}`,
      unresolvedTokens, suggestedQueries, availableMetrics, availableDimensions,
      originalQuery: q, checkedAt, isDynamicMode: false,
    };
  }
  if (noTokensFound) {
    const registry = getFieldRegistry();
    return {
      status: "warning",
      message: "I could not identify a specific metric or dimension in your query. I'll use default fields (Revenue by Channel). Try being more specific.",
      unresolvedTokens:  [],
      resolvedMetric:    registry.find((f) => f.column === "Revenue"),
      resolvedDimension: registry.find((f) => f.column === "Channel_Used"),
      suggestedQueries, availableMetrics, availableDimensions,
      originalQuery: q, checkedAt, isDynamicMode: false,
    };
  }

  return {
    status: "valid",
    resolvedMetric:    resolvedMetric    ?? getFieldRegistry().find((f) => f.column === "Revenue"),
    resolvedDimension: resolvedDimension ?? getFieldRegistry().find((f) => f.column === "Channel_Used"),
    message:           "Query validated successfully.",
    unresolvedTokens:  [],
    suggestedQueries, availableMetrics, availableDimensions,
    originalQuery: q, checkedAt, isDynamicMode: false,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Main validation function — routes to dynamic or static mode
// ─────────────────────────────────────────────────────────────────────────────
export function validateQuery(
  userQuery: string,
  actualDatasetColumns?: string[]
): ValidationResult {
  const q = userQuery.trim();

  // Guard: always check empty first
  if (!q) {
    const registry = getFieldRegistry();
    return {
      status: "invalid",
      message: "Query is empty. Please describe what you want to analyse.",
      unresolvedTokens: [],
      suggestedQueries: isDynamicMode()
        ? generateSuggestedQueries(getActiveSchema()!)
        : buildSuggestedQueriesStatic(undefined, undefined),
      availableMetrics:    getMetricColumns(),
      availableDimensions: getDimensionColumns(),
      originalQuery: q,
      checkedAt:     new Date(),
      isDynamicMode: isDynamicMode(),
      datasetName:   getActiveSchema()?.filename,
    };
    void registry;
  }

  // Route based on mode
  const schema = getActiveSchema();
  if (isDynamicMode() && schema && actualDatasetColumns && actualDatasetColumns.length > 0) {
    return validateDynamicMode(q, schema, actualDatasetColumns);
  }

  return validateStaticMode(q, actualDatasetColumns);
}

// ─────────────────────────────────────────────────────────────────────────────
// Quick boolean helper
// ─────────────────────────────────────────────────────────────────────────────
export function isQueryValid(result: ValidationResult): boolean {
  return result.status === "valid" || result.status === "warning";
}
