/**
 * conversationMemory.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Session-level conversation memory for ConvoBI.
 *
 * Maintains a turn-by-turn conversation history so that follow-up queries
 * like:
 *   Turn 1: "Show revenue by channel"
 *   Turn 2: "Now filter only YouTube campaigns"
 *   Turn 3: "Show ROI instead"
 *
 * …are resolved by merging the new intent with the accumulated context from
 * all previous turns in the session.
 *
 * CONTEXT THAT IS REMEMBERED:
 *   • metric          — the Y-axis field (Revenue, ROI, Clicks …)
 *   • dimension       — the X-axis / groupBy field (Channel_Used, Date …)
 *   • timeGrouping    — month / quarter / year / week
 *   • chartType       — line / bar / pie / scatter
 *   • aggregation     — sum / avg / count / max / min
 *   • activeFilters   — channel, campaignType, segment restrictions
 *   • lastQuery       — the previous raw user query string
 *
 * FOLLOW-UP RESOLUTION RULES:
 *   • "show ROI instead"          → change metric, keep everything else
 *   • "now filter YouTube"        → add channel filter, keep metric+dimension
 *   • "as a pie chart"            → change chartType, keep metric+dimension
 *   • "show by campaign type"     → change dimension, keep metric
 *   • "quarterly"                 → change timeGrouping, keep metric
 *   • "clear filters" / "reset"   → clear activeFilters only
 *   • "start over" / "new query"  → full context reset
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { CampaignRecord } from "../data/sampleData";
import { LLMChartType } from "./llmEngine";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface ActiveFilters {
  channels: string[];
  campaignTypes: string[];
  segments: string[];
  audiences: string[];
}

export interface ConversationContext {
  metric: string;
  dimension: string;
  timeGrouping?: "month" | "quarter" | "year" | "week";
  chartType: LLMChartType;
  aggregation: "sum" | "avg" | "count" | "max" | "min";
  activeFilters: ActiveFilters;
}

export type DeltaKey =
  | "metric"
  | "dimension"
  | "timeGrouping"
  | "chartType"
  | "aggregation"
  | "activeFilters"
  | "none";

export interface ConversationTurn {
  id: string;
  turnNumber: number;
  rawQuery: string;
  resolvedQuery: string; // fully expanded query with context filled in
  timestamp: Date;

  // What the LLM produced
  resultContext: ConversationContext;

  // What changed from the previous turn (for UI diff display)
  deltas: DeltaKey[];
  deltaDescriptions: string[]; // human-readable description of what changed

  // Whether this was a follow-up or a fresh query
  isFollowUp: boolean;
  followUpType?: FollowUpType;

  // How context was inherited
  inherited: Partial<ConversationContext>;
  overridden: Partial<ConversationContext>;
}

export type FollowUpType =
  | "change_metric"
  | "change_dimension"
  | "change_chart"
  | "add_filter"
  | "remove_filter"
  | "change_aggregation"
  | "change_time"
  | "clear_filters"
  | "full_reset"
  | "refinement";

export interface ConversationSession {
  id: string;
  startedAt: Date;
  turns: ConversationTurn[];
  currentContext: ConversationContext | null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Default context
// ─────────────────────────────────────────────────────────────────────────────

export const DEFAULT_CONTEXT: ConversationContext = {
  metric: "Revenue",
  dimension: "Channel_Used",
  timeGrouping: undefined,
  chartType: "bar",
  aggregation: "sum",
  activeFilters: {
    channels: [],
    campaignTypes: [],
    segments: [],
    audiences: [],
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Follow-up keyword detection
// ─────────────────────────────────────────────────────────────────────────────

// Phrases that strongly indicate a follow-up (not a new query)
const FOLLOW_UP_TRIGGERS = [
  "now", "instead", "also", "but", "change", "switch", "update",
  "make it", "show me", "use", "only", "just", "filter",
  "exclude", "remove filter", "add filter", "for only",
  "what about", "how about", "as a", "as pie", "as bar", "as line",
  "quarterly", "monthly", "weekly", "yearly", "annually",
  "by month", "by quarter", "by year", "by week",
];

const RESET_TRIGGERS = [
  "start over", "new query", "reset", "fresh", "clear all",
  "forget", "new chart", "start fresh",
];

const CLEAR_FILTER_TRIGGERS = [
  "clear filters", "remove filters", "all channels", "all types",
  "no filter", "without filter", "all data",
];

// Channel names for filter detection
const CHANNEL_VALUES = [
  "email", "facebook", "google ads", "instagram", "youtube",
  "twitter", "linkedin", "tiktok",
];

const CAMPAIGN_TYPE_VALUES = [
  "email", "social media", "search", "display", "influencer", "content",
];

const SEGMENT_VALUES = [
  "premium", "mid-market", "budget", "enterprise", "smb",
];

const _AUDIENCE_VALUES = [
  "18-24", "25-34", "35-44", "45-54", "55+",
];
void _AUDIENCE_VALUES; // reserved for future audience-filter expansion

// Metric keyword map
const METRIC_KEYWORDS: Record<string, keyof CampaignRecord> = {
  revenue: "Revenue", sales: "Revenue", income: "Revenue", earnings: "Revenue",
  clicks: "Clicks", click: "Clicks",
  impressions: "Impressions", impression: "Impressions", reach: "Impressions",
  leads: "Leads", lead: "Leads",
  conversions: "Conversions", conversion: "Conversions",
  roi: "ROI", "return on investment": "ROI",
  cost: "Acquisition_Cost", "acquisition cost": "Acquisition_Cost",
  spend: "Acquisition_Cost", spending: "Acquisition_Cost",
  engagement: "Engagement_Score", "engagement score": "Engagement_Score",
  score: "Engagement_Score",
};

// Dimension keyword map
const DIMENSION_KEYWORDS: Record<string, keyof CampaignRecord> = {
  channel: "Channel_Used", channels: "Channel_Used", platform: "Channel_Used",
  "campaign type": "Campaign_Type", "campaign types": "Campaign_Type", type: "Campaign_Type",
  audience: "Target_Audience", audiences: "Target_Audience",
  language: "Language", languages: "Language",
  segment: "Customer_Segment", segments: "Customer_Segment",
  month: "Date", monthly: "Date",
  quarter: "Date", quarterly: "Date",
  year: "Date", yearly: "Date", annual: "Date", annually: "Date",
  week: "Date", weekly: "Date",
  time: "Date", date: "Date", trend: "Date", "over time": "Date",
};

// Chart-type keyword map
const CHART_KEYWORDS: Record<string, LLMChartType> = {
  "line chart": "line", "line graph": "line", "trend chart": "line",
  "bar chart": "bar", "bar graph": "bar", "column chart": "bar",
  "pie chart": "pie", "pie": "pie", "donut": "pie", "breakdown": "pie",
  "scatter": "scatter", "scatter plot": "scatter", "scatter chart": "scatter",
  "area chart": "area", "area graph": "area",
};

// Aggregation keyword map
const AGG_KEYWORDS: Record<string, "sum" | "avg" | "count" | "max" | "min"> = {
  total: "sum", sum: "sum",
  average: "avg", avg: "avg", mean: "avg",
  count: "count", "how many": "count", number: "count",
  maximum: "max", max: "max", highest: "max", top: "max", best: "max",
  minimum: "min", min: "min", lowest: "min", bottom: "min", worst: "min",
};

// Time-grouping keyword map
const TIME_KEYWORDS: Record<string, "month" | "quarter" | "year" | "week"> = {
  month: "month", monthly: "month", "by month": "month",
  quarter: "quarter", quarterly: "quarter", "by quarter": "quarter",
  year: "year", yearly: "year", annual: "year", annually: "year", "by year": "year",
  week: "week", weekly: "week", "by week": "week",
};

// ─────────────────────────────────────────────────────────────────────────────
// Intent extraction helpers
// ─────────────────────────────────────────────────────────────────────────────

function extractMetric(q: string): keyof CampaignRecord | null {
  // Longest match first
  const sorted = Object.keys(METRIC_KEYWORDS).sort((a, b) => b.length - a.length);
  for (const kw of sorted) {
    if (q.includes(kw)) return METRIC_KEYWORDS[kw];
  }
  return null;
}

function extractDimension(q: string): keyof CampaignRecord | null {
  const sorted = Object.keys(DIMENSION_KEYWORDS).sort((a, b) => b.length - a.length);
  for (const kw of sorted) {
    if (q.includes(kw)) return DIMENSION_KEYWORDS[kw];
  }
  return null;
}

function extractChartType(q: string): LLMChartType | null {
  const sorted = Object.keys(CHART_KEYWORDS).sort((a, b) => b.length - a.length);
  for (const kw of sorted) {
    if (q.includes(kw)) return CHART_KEYWORDS[kw];
  }
  return null;
}

function extractAggregation(q: string): "sum" | "avg" | "count" | "max" | "min" | null {
  const sorted = Object.keys(AGG_KEYWORDS).sort((a, b) => b.length - a.length);
  for (const kw of sorted) {
    if (q.includes(kw)) return AGG_KEYWORDS[kw];
  }
  return null;
}

function extractTimeGrouping(q: string): "month" | "quarter" | "year" | "week" | null {
  const sorted = Object.keys(TIME_KEYWORDS).sort((a, b) => b.length - a.length);
  for (const kw of sorted) {
    if (q.includes(kw)) return TIME_KEYWORDS[kw];
  }
  return null;
}

function extractFilters(q: string, existing: ActiveFilters): {
  filters: ActiveFilters;
  added: string[];
  removed: string[];
} {
  const added: string[] = [];
  const removed: string[] = [];
  const filters: ActiveFilters = {
    channels: [...existing.channels],
    campaignTypes: [...existing.campaignTypes],
    segments: [...existing.segments],
    audiences: [...existing.audiences],
  };

  // Check "exclude/remove X" patterns
  const removePattern = /(?:exclude|remove|without|not)\s+([a-z\s\-]+)/gi;
  const removeMatches = [...q.matchAll(removePattern)];
  for (const m of removeMatches) {
    const val = m[1].trim();
    for (const ch of CHANNEL_VALUES) {
      if (val.includes(ch)) {
        const canonical = ch.charAt(0).toUpperCase() + ch.slice(1);
        const idx = filters.channels.indexOf(canonical);
        if (idx > -1) { filters.channels.splice(idx, 1); removed.push(ch); }
      }
    }
  }

  // Check "only/filter/for X" patterns (add filter)
  const addPattern = /(?:only|filter|for|just|from|show)\s+([a-z\s\-]+?)(?:\s+campaigns?|\s+channel|\s+type|$)/gi;
  const addMatches = [...q.matchAll(addPattern)];
  for (const m of addMatches) {
    const val = m[1].trim().toLowerCase();
    // Channels
    for (const ch of CHANNEL_VALUES) {
      if (val.includes(ch) && !filters.channels.includes(ch)) {
        const canonical = canonicalChannel(ch);
        if (!filters.channels.includes(canonical)) {
          filters.channels.push(canonical);
          added.push(`channel: ${canonical}`);
        }
      }
    }
    // Campaign types
    for (const ct of CAMPAIGN_TYPE_VALUES) {
      if (val.includes(ct) && ct !== "email") { // email is ambiguous
        const canonical = ct.charAt(0).toUpperCase() + ct.slice(1).replace(" ", " ");
        if (!filters.campaignTypes.includes(canonical)) {
          filters.campaignTypes.push(canonical);
          added.push(`type: ${canonical}`);
        }
      }
    }
    // Segments
    for (const seg of SEGMENT_VALUES) {
      if (val.includes(seg)) {
        const canonical = seg.charAt(0).toUpperCase() + seg.slice(1);
        if (!filters.segments.includes(canonical)) {
          filters.segments.push(canonical);
          added.push(`segment: ${canonical}`);
        }
      }
    }
  }

  // Also directly scan for channel names in the full query
  for (const ch of CHANNEL_VALUES) {
    if (q.includes(ch)) {
      const canonical = canonicalChannel(ch);
      if (!filters.channels.includes(canonical) && !removed.includes(ch)) {
        // Only add if there's an "only/filter" intent nearby
        const nearbyIntent = /(?:only|filter|just|for|from)\s/.test(q);
        if (nearbyIntent) {
          filters.channels.push(canonical);
          added.push(`channel: ${canonical}`);
        }
      }
    }
  }

  // Deduplicate
  filters.channels = [...new Set(filters.channels)];
  filters.campaignTypes = [...new Set(filters.campaignTypes)];
  filters.segments = [...new Set(filters.segments)];

  return { filters, added, removed };
}

function canonicalChannel(ch: string): string {
  const map: Record<string, string> = {
    "email": "Email",
    "facebook": "Facebook",
    "google ads": "Google Ads",
    "instagram": "Instagram",
    "youtube": "YouTube",
    "twitter": "Twitter",
    "linkedin": "LinkedIn",
    "tiktok": "TikTok",
  };
  return map[ch] ?? (ch.charAt(0).toUpperCase() + ch.slice(1));
}

// ─────────────────────────────────────────────────────────────────────────────
// Follow-up type detector
// ─────────────────────────────────────────────────────────────────────────────

function detectFollowUpType(
  q: string,
  newMetric: keyof CampaignRecord | null,
  newDimension: keyof CampaignRecord | null,
  newChartType: LLMChartType | null,
  newAgg: "sum" | "avg" | "count" | "max" | "min" | null,
  newTime: "month" | "quarter" | "year" | "week" | null,
  filterAdded: string[],
  filterRemoved: string[]
): FollowUpType {
  if (RESET_TRIGGERS.some((t) => q.includes(t))) return "full_reset";
  if (CLEAR_FILTER_TRIGGERS.some((t) => q.includes(t))) return "clear_filters";
  if (filterAdded.length > 0 && filterRemoved.length === 0) return "add_filter";
  if (filterRemoved.length > 0) return "remove_filter";
  if (newChartType) return "change_chart";
  if (newMetric) return "change_metric";
  if (newTime) return "change_time";
  if (newDimension) return "change_dimension";
  if (newAgg) return "change_aggregation";
  return "refinement";
}

// ─────────────────────────────────────────────────────────────────────────────
// Main context resolver: merges new query intent with existing context
// ─────────────────────────────────────────────────────────────────────────────

export interface ResolvedQuery {
  context: ConversationContext;
  resolvedQuery: string;
  isFollowUp: boolean;
  followUpType?: FollowUpType;
  deltas: DeltaKey[];
  deltaDescriptions: string[];
  inherited: Partial<ConversationContext>;
  overridden: Partial<ConversationContext>;
}

export function resolveQueryWithContext(
  rawQuery: string,
  existingContext: ConversationContext | null
): ResolvedQuery {
  const q = rawQuery.toLowerCase().trim();

  // ── Detect full reset ────────────────────────────────────────────────────
  if (RESET_TRIGGERS.some((t) => q.includes(t))) {
    return {
      context: { ...DEFAULT_CONTEXT },
      resolvedQuery: rawQuery,
      isFollowUp: false,
      followUpType: "full_reset",
      deltas: ["none"],
      deltaDescriptions: ["Context reset — starting a fresh conversation."],
      inherited: {},
      overridden: { ...DEFAULT_CONTEXT },
    };
  }

  // ── No existing context → treat as fresh query ───────────────────────────
  if (!existingContext) {
    const metric    = extractMetric(q) ?? "Revenue";
    const dimension = extractDimension(q) ?? "Channel_Used";
    const chartType = extractChartType(q) ?? "bar";
    const aggregation = extractAggregation(q) ?? "sum";
    const timeGrouping = extractTimeGrouping(q) ?? undefined;

    const context: ConversationContext = {
      metric,
      dimension: timeGrouping ? "Date" : dimension,
      timeGrouping,
      chartType,
      aggregation,
      activeFilters: { channels: [], campaignTypes: [], segments: [], audiences: [] },
    };

    return {
      context,
      resolvedQuery: rawQuery,
      isFollowUp: false,
      deltas: ["none"],
      deltaDescriptions: [],
      inherited: {},
      overridden: context,
    };
  }

  // ── Existing context: detect follow-up intent ────────────────────────────
  const isFollowUp = FOLLOW_UP_TRIGGERS.some((t) => q.includes(t)) ||
    // short queries with no obvious "starting" words are likely follow-ups
    (q.split(" ").length <= 6 && !q.startsWith("show me a") && !q.startsWith("generate"));

  // Extract new intents
  const newMetric    = extractMetric(q);
  const newDimension = extractDimension(q);
  const newChartType = extractChartType(q);
  const newAgg       = extractAggregation(q);
  const newTime      = extractTimeGrouping(q);
  const { filters: newFilters, added: filterAdded, removed: filterRemoved } =
    extractFilters(q, existingContext.activeFilters);

  // Check for clear-filters
  const clearFilters = CLEAR_FILTER_TRIGGERS.some((t) => q.includes(t));

  // ── Build merged context ─────────────────────────────────────────────────
  const deltas: DeltaKey[] = [];
  const deltaDescriptions: string[] = [];
  const inherited: Partial<ConversationContext> = {};
  const overridden: Partial<ConversationContext> = {};

  // Metric
  let metric: string;
  if (newMetric && newMetric !== existingContext.metric) {
    metric = newMetric;
    deltas.push("metric");
    deltaDescriptions.push(
      `Metric changed: **${String(existingContext.metric).replace(/_/g," ")}** → **${String(newMetric).replace(/_/g," ")}**`
    );
    overridden.metric = newMetric;
  } else {
    metric = existingContext.metric;
    inherited.metric = existingContext.metric;
  }

  // Time grouping
  let timeGrouping: "month" | "quarter" | "year" | "week" | undefined;
  if (newTime && newTime !== existingContext.timeGrouping) {
    timeGrouping = newTime;
    deltas.push("timeGrouping");
    deltaDescriptions.push(
      `Time grouping changed: **${existingContext.timeGrouping ?? "none"}** → **${newTime}**`
    );
    overridden.timeGrouping = newTime;
  } else {
    timeGrouping = existingContext.timeGrouping;
    inherited.timeGrouping = existingContext.timeGrouping;
  }

  // Dimension
  let dimension: string;
  if (timeGrouping) {
    // Time grouping always forces dimension to Date
    dimension = "Date";
    if (existingContext.dimension !== "Date") {
      deltas.push("dimension");
      deltaDescriptions.push(
        `Dimension changed: **${String(existingContext.dimension).replace(/_/g," ")}** → **Date** (time grouping applied)`
      );
      overridden.dimension = "Date";
    } else {
      inherited.dimension = "Date";
    }
  } else if (newDimension && newDimension !== existingContext.dimension) {
    dimension = newDimension;
    deltas.push("dimension");
    deltaDescriptions.push(
      `Grouping changed: **${String(existingContext.dimension).replace(/_/g," ")}** → **${String(newDimension).replace(/_/g," ")}**`
    );
    overridden.dimension = newDimension;
  } else {
    dimension = existingContext.dimension;
    inherited.dimension = existingContext.dimension;
  }

  // Chart type
  let chartType: LLMChartType;
  if (newChartType && newChartType !== existingContext.chartType) {
    chartType = newChartType;
    deltas.push("chartType");
    deltaDescriptions.push(
      `Chart type changed: **${existingContext.chartType}** → **${newChartType}**`
    );
    overridden.chartType = newChartType;
  } else {
    chartType = existingContext.chartType;
    inherited.chartType = existingContext.chartType;
  }

  // Aggregation
  let aggregation: "sum" | "avg" | "count" | "max" | "min";
  if (newAgg && newAgg !== existingContext.aggregation) {
    aggregation = newAgg;
    deltas.push("aggregation");
    deltaDescriptions.push(
      `Aggregation changed: **${existingContext.aggregation}** → **${newAgg}**`
    );
    overridden.aggregation = newAgg;
  } else {
    aggregation = existingContext.aggregation;
    inherited.aggregation = existingContext.aggregation;
  }

  // Filters
  let activeFilters: ActiveFilters;
  if (clearFilters) {
    activeFilters = { channels: [], campaignTypes: [], segments: [], audiences: [] };
    deltas.push("activeFilters");
    deltaDescriptions.push("Filters cleared — showing all data.");
    overridden.activeFilters = activeFilters;
  } else if (
    filterAdded.length > 0 ||
    filterRemoved.length > 0 ||
    JSON.stringify(newFilters) !== JSON.stringify(existingContext.activeFilters)
  ) {
    activeFilters = newFilters;
    deltas.push("activeFilters");
    if (filterAdded.length > 0) {
      deltaDescriptions.push(`Filter added: **${filterAdded.join(", ")}**`);
    }
    if (filterRemoved.length > 0) {
      deltaDescriptions.push(`Filter removed: **${filterRemoved.join(", ")}**`);
    }
    overridden.activeFilters = newFilters;
  } else {
    activeFilters = existingContext.activeFilters;
    inherited.activeFilters = existingContext.activeFilters;
  }

  if (deltas.length === 0) deltas.push("none");

  // ── Build the follow-up type ─────────────────────────────────────────────
  const followUpType = detectFollowUpType(
    q, newMetric, newDimension, newChartType, newAgg, newTime,
    filterAdded, filterRemoved
  );

  // ── Build the expanded resolved query (for LLM input) ───────────────────
  const filterDesc =
    activeFilters.channels.length > 0
      ? ` (filtered to: ${activeFilters.channels.join(", ")})`
      : activeFilters.campaignTypes.length > 0
      ? ` (filtered to: ${activeFilters.campaignTypes.join(", ")})`
      : activeFilters.segments.length > 0
      ? ` (filtered to: ${activeFilters.segments.join(", ")})`
      : "";

  const timeDesc = timeGrouping ? ` ${timeGrouping}ly` : "";

  const resolvedQuery = `Show ${aggregation === "avg" ? "average" : aggregation} ${
    String(metric).replace(/_/g, " ")
  }${timeDesc} by ${
    dimension === "Date" ? (timeGrouping ?? "month") : String(dimension).replace(/_/g, " ")
  }${filterDesc}`;

  const context: ConversationContext = {
    metric,
    dimension,
    timeGrouping,
    chartType,
    aggregation,
    activeFilters,
  };

  return {
    context,
    resolvedQuery,
    isFollowUp,
    followUpType,
    deltas,
    deltaDescriptions,
    inherited,
    overridden,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Session manager
// ─────────────────────────────────────────────────────────────────────────────

let _session: ConversationSession = createSession();

function createSession(): ConversationSession {
  return {
    id: `session_${Date.now()}`,
    startedAt: new Date(),
    turns: [],
    currentContext: null,
  };
}

export function getSession(): ConversationSession {
  return _session;
}

export function resetSession(): ConversationSession {
  _session = createSession();
  return _session;
}

export function getCurrentContext(): ConversationContext | null {
  return _session.currentContext;
}

export function addTurn(
  rawQuery: string,
  resultContext: ConversationContext,
  resolved: ResolvedQuery
): ConversationTurn {
  const turn: ConversationTurn = {
    id: `turn_${Date.now()}`,
    turnNumber: _session.turns.length + 1,
    rawQuery,
    resolvedQuery: resolved.resolvedQuery,
    timestamp: new Date(),
    resultContext,
    deltas: resolved.deltas,
    deltaDescriptions: resolved.deltaDescriptions,
    isFollowUp: resolved.isFollowUp,
    followUpType: resolved.followUpType,
    inherited: resolved.inherited,
    overridden: resolved.overridden,
  };

  _session.turns.push(turn);
  _session.currentContext = resultContext;

  return turn;
}

export function clearTurns(): void {
  _session.turns = [];
  _session.currentContext = null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Utility: apply conversation filters to the dataset
// ─────────────────────────────────────────────────────────────────────────────

export function applyConversationFilters(
  data: CampaignRecord[],
  filters: ActiveFilters
): CampaignRecord[] {
  let d = data;
  if (filters.channels.length > 0) {
    d = d.filter((r) => filters.channels.includes(r.Channel_Used));
  }
  if (filters.campaignTypes.length > 0) {
    d = d.filter((r) => filters.campaignTypes.includes(r.Campaign_Type));
  }
  if (filters.segments.length > 0) {
    d = d.filter((r) => filters.segments.includes(r.Customer_Segment));
  }
  if (filters.audiences.length > 0) {
    d = d.filter((r) => filters.audiences.includes(r.Target_Audience));
  }
  return d;
}

// ─────────────────────────────────────────────────────────────────────────────
// Utility: format context summary for display
// ─────────────────────────────────────────────────────────────────────────────

export function formatContextSummary(ctx: ConversationContext): string {
  const parts: string[] = [];
  parts.push(`📊 ${String(ctx.metric).replace(/_/g, " ")}`);
  if (ctx.dimension === "Date" && ctx.timeGrouping) {
    parts.push(`⏱ by ${ctx.timeGrouping}`);
  } else {
    parts.push(`🗂 by ${String(ctx.dimension).replace(/_/g, " ")}`);
  }
  const totalFilters =
    ctx.activeFilters.channels.length +
    ctx.activeFilters.campaignTypes.length +
    ctx.activeFilters.segments.length;
  if (totalFilters > 0) {
    parts.push(`🔍 ${totalFilters} filter${totalFilters > 1 ? "s" : ""} active`);
  }
  return parts.join(" · ");
}
