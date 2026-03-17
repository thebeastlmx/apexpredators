/**
 * fieldRegistry.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Single source of truth for dataset field definitions.
 *
 * DUAL-MODE OPERATION
 * ───────────────────
 * MODE 1 — Static (no CSV uploaded):
 *   Uses the hardcoded STATIC_FIELD_REGISTRY for the built-in sample dataset.
 *
 * MODE 2 — Dynamic (CSV uploaded):
 *   The schemaEngine runs detectSchema() → schemaToDynamicRegistry() and
 *   pushes the result here via setDynamicRegistry().
 *   ALL downstream consumers (validator, llmEngine, queryEngine) then read
 *   the dynamic schema via getFieldRegistry() — they NEVER see fields outside
 *   the uploaded CSV.
 *
 * The rest of the codebase calls getFieldRegistry() and is completely unaware
 * of whether it is in static or dynamic mode.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { DynamicFieldDef, DatasetSchema } from "./schemaEngine";

// ── Field type taxonomy ───────────────────────────────────────────────────────
export type FieldType =
  | "metric"       // numeric — can be aggregated (sum / avg / max / min)
  | "dimension"    // categorical — used as a grouping axis
  | "temporal"     // date/time — special time-series grouping
  | "identifier";  // row-level ID — not useful for analysis

export interface FieldDefinition {
  column:      string;
  label:       string;
  type:        FieldType;
  aliases:     string[];
  examples:    string[];
  unit?:       string;
  isMetric:    boolean;
  isDimension: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// STATIC REGISTRY — built-in sample dataset (16 campaign fields)
// ─────────────────────────────────────────────────────────────────────────────
export const STATIC_FIELD_REGISTRY: FieldDefinition[] = [
  {
    column: "Campaign_ID", label: "Campaign ID", type: "identifier",
    aliases: ["campaign id", "id", "campaign_id"],
    examples: ["C0001", "C0042", "C0199"], isMetric: false, isDimension: false,
  },
  {
    column: "Campaign_Type", label: "Campaign Type", type: "dimension",
    aliases: ["campaign type", "campaign types", "type", "types", "campaign", "campaigns", "kind", "category"],
    examples: ["Email", "Social Media", "Search", "Display", "Influencer", "Content"],
    isMetric: false, isDimension: true,
  },
  {
    column: "Target_Audience", label: "Target Audience", type: "dimension",
    aliases: ["target audience", "audience", "audiences", "age group", "age range", "age", "demographic"],
    examples: ["18-24", "25-34", "35-44", "45-54", "55+"], isMetric: false, isDimension: true,
  },
  {
    column: "Channel_Used", label: "Channel", type: "dimension",
    aliases: ["channel", "channels", "platform", "platforms", "medium", "media", "source", "sources", "network"],
    examples: ["Email", "Facebook", "Google Ads", "Instagram", "YouTube", "LinkedIn"],
    isMetric: false, isDimension: true,
  },
  {
    column: "Language", label: "Language", type: "dimension",
    aliases: ["language", "languages", "locale", "tongue", "lang"],
    examples: ["English", "Spanish", "French", "German", "Portuguese", "Mandarin"],
    isMetric: false, isDimension: true,
  },
  {
    column: "Customer_Segment", label: "Customer Segment", type: "dimension",
    aliases: ["customer segment", "customer segments", "segment", "segments", "tier", "tiers", "plan", "market segment"],
    examples: ["Premium", "Mid-Market", "Budget", "Enterprise", "SMB"],
    isMetric: false, isDimension: true,
  },
  {
    column: "Date", label: "Date", type: "temporal",
    aliases: [
      "date", "time", "period", "when", "month", "monthly", "months",
      "quarter", "quarterly", "quarters", "year", "yearly", "annual", "annually",
      "week", "weekly", "weeks", "trend", "over time", "timeline", "daily",
    ],
    examples: ["2023-01", "2023-Q1", "2023", "2023-W01"], isMetric: false, isDimension: true,
  },
  {
    column: "Duration", label: "Campaign Duration", type: "metric",
    aliases: ["duration", "length", "days", "campaign length", "campaign duration"],
    examples: ["7", "30", "90"], unit: "days", isMetric: true, isDimension: false,
  },
  {
    column: "Impressions", label: "Impressions", type: "metric",
    aliases: ["impressions", "impression", "reach", "views", "seen", "exposure"],
    examples: ["12,400", "250,000", "1.2M"], isMetric: true, isDimension: false,
  },
  {
    column: "Clicks", label: "Clicks", type: "metric",
    aliases: ["clicks", "click", "click-throughs", "clickthroughs", "ctr clicks", "link clicks"],
    examples: ["340", "4,200", "18,000"], isMetric: true, isDimension: false,
  },
  {
    column: "Leads", label: "Leads", type: "metric",
    aliases: ["leads", "lead", "lead count", "lead volume", "prospects"],
    examples: ["12", "340", "1,200"], isMetric: true, isDimension: false,
  },
  {
    column: "Conversions", label: "Conversions", type: "metric",
    aliases: ["conversions", "conversion", "converted", "converts", "conversion rate", "sales conversions", "outcomes"],
    examples: ["5", "120", "840"], isMetric: true, isDimension: false,
  },
  {
    column: "Revenue", label: "Revenue", type: "metric",
    aliases: ["revenue", "revenues", "sales", "income", "earnings", "money", "profit", "proceeds", "receipts", "total revenue", "gross revenue"],
    examples: ["$4,200", "$128,000", "$2.1M"], unit: "$", isMetric: true, isDimension: false,
  },
  {
    column: "Acquisition_Cost", label: "Acquisition Cost", type: "metric",
    aliases: ["acquisition cost", "cost", "costs", "spend", "spending", "budget", "expenditure", "cpa", "cost per acquisition", "ad spend", "investment"],
    examples: ["$120", "$3,400", "$28,000"], unit: "$", isMetric: true, isDimension: false,
  },
  {
    column: "ROI", label: "Return on Investment (ROI)", type: "metric",
    aliases: ["roi", "return on investment", "return", "returns", "profitability", "profit margin", "efficiency", "performance"],
    examples: ["45%", "120%", "320%"], unit: "%", isMetric: true, isDimension: false,
  },
  {
    column: "Engagement_Score", label: "Engagement Score", type: "metric",
    aliases: ["engagement score", "engagement", "engagements", "score", "interaction", "interactions", "engagement rate", "user engagement"],
    examples: ["3.2", "7.8", "9.1"], isMetric: true, isDimension: false,
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Dynamic registry state
// ─────────────────────────────────────────────────────────────────────────────
let _dynamicRegistry: FieldDefinition[] | null = null;
let _activeSchema:    DatasetSchema | null      = null;

/**
 * Called by the app after CSV upload + schema detection.
 * Converts DynamicFieldDef[] → FieldDefinition[] and activates dynamic mode.
 */
export function setDynamicRegistry(defs: DynamicFieldDef[], schema: DatasetSchema): void {
  _activeSchema    = schema;
  _dynamicRegistry = defs.map((d): FieldDefinition => ({
    column:      d.column,
    label:       d.label,
    type:        d.type as FieldType,
    aliases:     d.aliases,
    examples:    d.examples,
    unit:        d.unit,
    isMetric:    d.isMetric,
    isDimension: d.isDimension,
  }));
}

/** Clear dynamic registry (called on dataset reset → reverts to static mode) */
export function clearDynamicRegistry(): void {
  _dynamicRegistry = null;
  _activeSchema    = null;
}

/** Returns the currently active schema (null in static mode) */
export function getActiveSchema(): DatasetSchema | null {
  return _activeSchema;
}

/** True when operating on an uploaded CSV (dynamic mode) */
export function isDynamicMode(): boolean {
  return _dynamicRegistry !== null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Primary accessor — ALWAYS use this throughout the codebase
// Returns the dynamic registry when a CSV is uploaded, static otherwise.
// ─────────────────────────────────────────────────────────────────────────────
export function getFieldRegistry(): FieldDefinition[] {
  return _dynamicRegistry ?? STATIC_FIELD_REGISTRY;
}

// Backwards-compatible array alias — read live from active registry
// Components that imported FIELD_REGISTRY directly should use getFieldRegistry()
export const FIELD_REGISTRY: FieldDefinition[] = STATIC_FIELD_REGISTRY;

// ─────────────────────────────────────────────────────────────────────────────
// Dynamic computed column lists — always reflect active registry
// ─────────────────────────────────────────────────────────────────────────────
export function getMetricColumns(): string[] {
  return getFieldRegistry().filter((f) => f.isMetric).map((f) => f.column);
}
export function getDimensionColumns(): string[] {
  return getFieldRegistry().filter((f) => f.isDimension).map((f) => f.column);
}
export function getAllColumns(): string[] {
  return getFieldRegistry().map((f) => f.column);
}

// Backwards-compat shims (these read from static registry only — kept for validator)
export const METRIC_COLUMNS:    string[] = STATIC_FIELD_REGISTRY.filter((f) => f.isMetric).map((f) => f.column);
export const DIMENSION_COLUMNS: string[] = STATIC_FIELD_REGISTRY.filter((f) => f.isDimension).map((f) => f.column);

// ─────────────────────────────────────────────────────────────────────────────
// Lookup helpers — always query the ACTIVE registry
// ─────────────────────────────────────────────────────────────────────────────

/** Resolve a natural-language token → FieldDefinition using active registry */
export function resolveField(token: string): FieldDefinition | undefined {
  const t = token.toLowerCase().trim();
  return getFieldRegistry().find(
    (f) =>
      f.column.toLowerCase() === t ||
      f.label.toLowerCase() === t ||
      f.aliases.some((a) => a === t || t.includes(a) || a.includes(t))
  );
}

/** Suggest closest fields for an unrecognised token */
export function suggestFields(token: string, limit = 4): FieldDefinition[] {
  const t = token.toLowerCase();
  const scored = getFieldRegistry().map((f) => {
    const targets = [f.column.toLowerCase(), f.label.toLowerCase(), ...f.aliases];
    const best = Math.max(
      ...targets.map((tgt) => {
        const overlap = [...tgt].filter((c) => t.includes(c)).length;
        return overlap / Math.max(tgt.length, t.length);
      })
    );
    return { field: f, score: best };
  });
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.field);
}

/** Look up a field by its exact column name */
export function getFieldByColumn(column: string): FieldDefinition | undefined {
  return getFieldRegistry().find((f) => f.column === column);
}
