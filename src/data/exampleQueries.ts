/**
 * exampleQueries.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Single source of truth for all 10 example business queries.
 *
 * Each query includes:
 *   • The exact natural language string to run
 *   • Complexity tier: simple / intermediate / advanced
 *   • Which chart-selection rule fires
 *   • Which dataset fields are used (metric + dimension)
 *   • Business value explanation
 *   • Expected chart type
 *   • A colour theme for UI rendering
 *
 * These are used by:
 *   • ExampleQueriesPanel.tsx  — full query browser
 *   • TopQueryBar.tsx          — quick-query pills
 *   • DashboardPanel.tsx       — empty-state welcome screen
 * ─────────────────────────────────────────────────────────────────────────────
 */

export type Complexity  = "simple" | "intermediate" | "advanced";
export type ChartRule   = "time_series" | "category_comparison" | "parts_of_whole" | "relationship" | "performance_comparison";
export type ChartType   = "line" | "bar" | "pie" | "scatter";

export interface ExampleQuery {
  id:            number;
  query:         string;              // exact NL string fed to the system
  shortLabel:    string;              // compact pill label
  complexity:    Complexity;
  rule:          ChartRule;
  chartType:     ChartType;
  metric:        string;              // primary metric field
  dimension:     string;              // group-by / x-axis field
  emoji:         string;
  color:         string;              // tailwind text-* colour
  bgColor:       string;             // tailwind bg-* colour (low opacity)
  borderColor:   string;             // tailwind border-* colour
  accentHex:     string;             // raw hex for inline styles
  businessValue: string;             // one-sentence "why this matters"
  insight:       string;             // expected AI insight preview
  tags:          string[];
}

// ─────────────────────────────────────────────────────────────────────────────
// The 10 Example Queries — Simple → Intermediate → Advanced
// ─────────────────────────────────────────────────────────────────────────────
export const EXAMPLE_QUERIES: ExampleQuery[] = [

  // ── SIMPLE (1–3) ──────────────────────────────────────────────────────────

  {
    id: 1,
    query:       "Show total revenue by marketing channel",
    shortLabel:  "Revenue by Channel",
    complexity:  "simple",
    rule:        "category_comparison",
    chartType:   "bar",
    metric:      "Revenue",
    dimension:   "Channel_Used",
    emoji:       "📊",
    color:       "text-violet-400",
    bgColor:     "bg-violet-500/10",
    borderColor: "border-violet-500/25",
    accentHex:   "#8b5cf6",
    businessValue: "Identify which channels generate the most revenue to guide budget allocation.",
    insight:     "Bar chart shows revenue ranked across all 8 channels. Identifies top and bottom performers instantly.",
    tags:        ["revenue", "channel", "bar chart", "budget"],
  },

  {
    id: 2,
    query:       "Show monthly revenue trend over time",
    shortLabel:  "Monthly Revenue",
    complexity:  "simple",
    rule:        "time_series",
    chartType:   "line",
    metric:      "Revenue",
    dimension:   "Date",
    emoji:       "📈",
    color:       "text-indigo-400",
    bgColor:     "bg-indigo-500/10",
    borderColor: "border-indigo-500/25",
    accentHex:   "#6366f1",
    businessValue: "Track revenue growth or decline across time to spot seasonal patterns and trends.",
    insight:     "Line chart reveals monthly revenue trajectory, growth acceleration, and any seasonal dips over 2 years.",
    tags:        ["revenue", "monthly", "trend", "time series"],
  },

  {
    id: 3,
    query:       "Revenue breakdown by campaign type",
    shortLabel:  "Revenue Breakdown",
    complexity:  "simple",
    rule:        "parts_of_whole",
    chartType:   "pie",
    metric:      "Revenue",
    dimension:   "Campaign_Type",
    emoji:       "🥧",
    color:       "text-pink-400",
    bgColor:     "bg-pink-500/10",
    borderColor: "border-pink-500/25",
    accentHex:   "#ec4899",
    businessValue: "Understand the proportional revenue contribution of each campaign type to your total.",
    insight:     "Pie chart shows the percentage share of revenue from Email, Social, Search, Display, Influencer and Content campaigns.",
    tags:        ["revenue", "campaign type", "pie chart", "share"],
  },

  // ── INTERMEDIATE (4–7) ────────────────────────────────────────────────────

  {
    id: 4,
    query:       "Which campaign type has the highest average ROI",
    shortLabel:  "Best ROI by Type",
    complexity:  "intermediate",
    rule:        "performance_comparison",
    chartType:   "bar",
    metric:      "ROI",
    dimension:   "Campaign_Type",
    emoji:       "🏆",
    color:       "text-emerald-400",
    bgColor:     "bg-emerald-500/10",
    borderColor: "border-emerald-500/25",
    accentHex:   "#10b981",
    businessValue: "Find the campaign type that delivers the best return to prioritise investment.",
    insight:     "Sorted bar chart ranks all campaign types by average ROI. The top type shows where to double down spend.",
    tags:        ["ROI", "campaign type", "performance", "ranking"],
  },

  {
    id: 5,
    query:       "Compare average conversion rate by target audience",
    shortLabel:  "Conversions by Audience",
    complexity:  "intermediate",
    rule:        "category_comparison",
    chartType:   "bar",
    metric:      "Conversions",
    dimension:   "Target_Audience",
    emoji:       "🎯",
    color:       "text-cyan-400",
    bgColor:     "bg-cyan-500/10",
    borderColor: "border-cyan-500/25",
    accentHex:   "#06b6d4",
    businessValue: "Discover which age group converts best, enabling more precise audience targeting.",
    insight:     "Bar chart compares average conversions per audience segment (18-24, 25-34, 35-44, 45-54, 55+). Reveals the highest-value demographic.",
    tags:        ["conversions", "audience", "targeting", "age group"],
  },

  {
    id: 6,
    query:       "Show ROI vs acquisition cost correlation",
    shortLabel:  "ROI vs Cost",
    complexity:  "intermediate",
    rule:        "relationship",
    chartType:   "scatter",
    metric:      "ROI",
    dimension:   "Acquisition_Cost",
    emoji:       "✦",
    color:       "text-amber-400",
    bgColor:     "bg-amber-500/10",
    borderColor: "border-amber-500/25",
    accentHex:   "#f59e0b",
    businessValue: "Reveal whether higher acquisition costs produce better ROI — or if cheaper campaigns outperform.",
    insight:     "Scatter plot maps ROI against cost for each campaign. Clusters above the average line signal efficient spend.",
    tags:        ["ROI", "acquisition cost", "scatter", "correlation"],
  },

  {
    id: 7,
    query:       "Show quarterly ROI trend by channel",
    shortLabel:  "Quarterly ROI Trend",
    complexity:  "intermediate",
    rule:        "time_series",
    chartType:   "line",
    metric:      "ROI",
    dimension:   "Date",
    emoji:       "📈",
    color:       "text-indigo-400",
    bgColor:     "bg-indigo-500/10",
    borderColor: "border-indigo-500/25",
    accentHex:   "#6366f1",
    businessValue: "Track whether ROI is improving quarter-over-quarter to measure campaign efficiency over time.",
    insight:     "Line chart shows ROI grouped by quarter. Rising trend indicates improving campaign efficiency across all channels.",
    tags:        ["ROI", "quarterly", "trend", "time series"],
  },

  // ── ADVANCED (8–10) ───────────────────────────────────────────────────────

  {
    id: 8,
    query:       "Top 5 best performing channels by highest total revenue",
    shortLabel:  "Top Channels",
    complexity:  "advanced",
    rule:        "performance_comparison",
    chartType:   "bar",
    metric:      "Revenue",
    dimension:   "Channel_Used",
    emoji:       "🏆",
    color:       "text-emerald-400",
    bgColor:     "bg-emerald-500/10",
    borderColor: "border-emerald-500/25",
    accentHex:   "#10b981",
    businessValue: "Rank your top revenue-generating channels to focus budget where returns are highest.",
    insight:     "Sorted bar chart shows revenue descending from top channel. The gap between rank 1 and 5 reveals concentration risk.",
    tags:        ["revenue", "channel", "top performers", "ranking"],
  },

  {
    id: 9,
    query:       "Show clicks versus impressions relationship across campaigns",
    shortLabel:  "Clicks vs Impressions",
    complexity:  "advanced",
    rule:        "relationship",
    chartType:   "scatter",
    metric:      "Clicks",
    dimension:   "Impressions",
    emoji:       "✦",
    color:       "text-amber-400",
    bgColor:     "bg-amber-500/10",
    borderColor: "border-amber-500/25",
    accentHex:   "#f59e0b",
    businessValue: "Understand click-through efficiency — campaigns above the trend line punch above their impression weight.",
    insight:     "Scatter plot maps every campaign by impressions (x) and clicks (y). Outliers above the line are high-CTR opportunities to scale.",
    tags:        ["clicks", "impressions", "CTR", "scatter", "efficiency"],
  },

  {
    id: 10,
    query:       "Distribution of leads by customer segment and language",
    shortLabel:  "Leads Distribution",
    complexity:  "advanced",
    rule:        "parts_of_whole",
    chartType:   "pie",
    metric:      "Leads",
    dimension:   "Customer_Segment",
    emoji:       "🥧",
    color:       "text-pink-400",
    bgColor:     "bg-pink-500/10",
    borderColor: "border-pink-500/25",
    accentHex:   "#ec4899",
    businessValue: "See how leads are distributed across Premium, Mid-Market, Budget, Enterprise and SMB segments.",
    insight:     "Pie chart shows each segment's share of total leads. Dominant segments may indicate where your ICP lies.",
    tags:        ["leads", "segment", "distribution", "pie chart"],
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Derived helpers — used across multiple components
// ─────────────────────────────────────────────────────────────────────────────

export const QUERIES_BY_COMPLEXITY: Record<Complexity, ExampleQuery[]> = {
  simple:       EXAMPLE_QUERIES.filter((q) => q.complexity === "simple"),
  intermediate: EXAMPLE_QUERIES.filter((q) => q.complexity === "intermediate"),
  advanced:     EXAMPLE_QUERIES.filter((q) => q.complexity === "advanced"),
};

export const QUERIES_BY_RULE: Record<ChartRule, ExampleQuery[]> = {
  time_series:            EXAMPLE_QUERIES.filter((q) => q.rule === "time_series"),
  category_comparison:    EXAMPLE_QUERIES.filter((q) => q.rule === "category_comparison"),
  parts_of_whole:         EXAMPLE_QUERIES.filter((q) => q.rule === "parts_of_whole"),
  relationship:           EXAMPLE_QUERIES.filter((q) => q.rule === "relationship"),
  performance_comparison: EXAMPLE_QUERIES.filter((q) => q.rule === "performance_comparison"),
};

export const CHART_RULE_META: Record<ChartRule, { label: string; emoji: string; description: string; color: string }> = {
  time_series:            { label: "Time Series",          emoji: "📈", color: "#6366f1", description: "Data over time → Line chart" },
  category_comparison:    { label: "Category Comparison",  emoji: "📊", color: "#8b5cf6", description: "Metrics by category → Bar chart" },
  parts_of_whole:         { label: "Parts of a Whole",     emoji: "🥧", color: "#ec4899", description: "Proportional share → Pie chart" },
  relationship:           { label: "Correlation",          emoji: "✦",  color: "#f59e0b", description: "Two variables → Scatter plot" },
  performance_comparison: { label: "Performance Ranking",  emoji: "🏆", color: "#10b981", description: "Top / best → Sorted Bar chart" },
};

export const COMPLEXITY_META: Record<Complexity, { label: string; color: string; bg: string; border: string; dot: string }> = {
  simple:       { label: "Simple",       color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/25", dot: "bg-emerald-400" },
  intermediate: { label: "Intermediate", color: "text-amber-400",   bg: "bg-amber-500/10",   border: "border-amber-500/25",   dot: "bg-amber-400"   },
  advanced:     { label: "Advanced",     color: "text-rose-400",    bg: "bg-rose-500/10",    border: "border-rose-500/25",    dot: "bg-rose-400"    },
};
