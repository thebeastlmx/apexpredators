/**
 * DashboardPanel.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Main dashboard area showing:
 *   • KPI metric cards
 *   • Active chart-type rule banner
 *   • Interactive chart (line / bar / pie / scatter / area)
 *   • Tab toggle: Chart view ↔ LLM JSON view
 * ─────────────────────────────────────────────────────────────────────────────
 */
import React, { useMemo, useState } from "react";
import {
  RefreshCw, Eye, Bot, GitBranch, TrendingUp,
  TrendingDown, Minus, BarChart2,
} from "lucide-react";
import { QueryResult, QueryError } from "../utils/queryEngine";
import { profileDataset, buildSmartQueries, formatValue, safeNum as metricSafeNum } from "../utils/datasetHelpers";

import { DashboardChart } from "./DashboardChart";
import { LLMResponseCard } from "./LLMResponseCard";
import { ValidationErrorCard } from "./ValidationErrorCard";
// ComplexQueryBadge removed
import { MultiSeriesChart } from "./MultiSeriesChart";
import { ChartVariantsGallery } from "./ChartVariantsGallery";

// ── Types / constants ─────────────────────────────────────────────────────────
interface Props {
  result: QueryResult | null;
  queryError: QueryError | null;
  loading: boolean;
  loadStep: number;
  data: Record<string, unknown>[];
  lastQuery: string;
  onRefresh: () => void;
  onSuggestion: (q: string) => void;
}

const CHART_META: Record<string, { label: string; color: string; bg: string; border: string; emoji: string; gradFrom: string; gradTo: string }> = {
  line:    { label: "Line Chart",    color: "#6366f1", bg: "rgba(99,102,241,0.08)",    border: "rgba(99,102,241,0.25)",   emoji: "📈", gradFrom: "#6366f1", gradTo: "#818cf8" },
  bar:     { label: "Bar Chart",     color: "#8b5cf6", bg: "rgba(139,92,246,0.08)",    border: "rgba(139,92,246,0.25)",   emoji: "📊", gradFrom: "#8b5cf6", gradTo: "#a78bfa" },
  pie:     { label: "Pie Chart",     color: "#ec4899", bg: "rgba(236,72,153,0.08)",    border: "rgba(236,72,153,0.25)",   emoji: "🥧", gradFrom: "#ec4899", gradTo: "#f472b6" },
  scatter: { label: "Scatter Plot",  color: "#f59e0b", bg: "rgba(245,158,11,0.08)",    border: "rgba(245,158,11,0.25)",   emoji: "✦",  gradFrom: "#f59e0b", gradTo: "#fbbf24" },
  area:    { label: "Area Chart",    color: "#06b6d4", bg: "rgba(6,182,212,0.08)",     border: "rgba(6,182,212,0.25)",    emoji: "🌊", gradFrom: "#06b6d4", gradTo: "#22d3ee" },
  table:   { label: "Data Table",    color: "#6b7280", bg: "rgba(107,114,128,0.08)",   border: "rgba(107,114,128,0.25)",  emoji: "🗂️", gradFrom: "#6b7280", gradTo: "#9ca3af" },
};

const RULE_META: Record<string, { emoji: string; label: string; color: string; description: string }> = {
  time_series:            { emoji: "📈", label: "Time-series Rule",          color: "#6366f1", description: "Data grouped by time dimension → Line chart selected to show trends." },
  category_comparison:    { emoji: "📊", label: "Category Comparison Rule",  color: "#8b5cf6", description: "Discrete categories detected → Bar chart selected to compare values." },
  parts_of_whole:         { emoji: "🥧", label: "Parts-of-a-Whole Rule",     color: "#ec4899", description: "Breakdown/distribution detected → Pie chart selected for proportions." },
  relationship:           { emoji: "✦",  label: "Relationship Rule",         color: "#f59e0b", description: "Two metrics compared → Scatter plot selected to show correlation." },
  performance_comparison: { emoji: "🏆", label: "Performance Ranking Rule",  color: "#10b981", description: "Top/best/highest query → Bar chart sorted by value for ranking." },
};

const LOADING_STEPS = [
  { icon: "🧠", label: "Interpreting natural language…"       },
  { icon: "🔬", label: "Extracting metric, dimension & intent…" },
  { icon: "📐", label: "Applying chart-selection rules…"      },
  { icon: "⚙️", label: "Generating pandas query…"             },
  { icon: "📊", label: "Rendering interactive dashboard…"     },
];

// ── KPI Card ──────────────────────────────────────────────────────────────────
function KpiCard({ label, value, subValue, trend, color }: {
  label: string; value: string; subValue?: string;
  trend?: "up" | "down" | "flat"; color: string;
}) {
  const TrendIcon = trend === "up" ? TrendingUp : trend === "down" ? TrendingDown : Minus;
  const trendColor = trend === "up" ? "#10b981" : trend === "down" ? "#ef4444" : "#6b7280";
  return (
    <div className="metric-pill section-card px-4 py-3.5 flex flex-col gap-1.5 border" style={{ borderColor: `${color}20` }}>
      <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">{label}</p>
      <p className="text-xl font-bold font-mono" style={{ color }}>{value}</p>
      {(subValue || trend) && (
        <div className="flex items-center gap-1.5">
          {trend && <TrendIcon size={11} style={{ color: trendColor }} />}
          {subValue && <p className="text-[11px] text-slate-600">{subValue}</p>}
        </div>
      )}
    </div>
  );
}

// ── Loading pipeline animation ────────────────────────────────────────────────
function LoadingPipeline({ step }: { step: number }) {
  return (
    <div className="section-card flex flex-col items-center justify-center py-20 animate-fade-in">
      {/* Animated orb */}
      <div className="relative mb-8">
        <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-indigo-500/20 to-purple-500/20 border border-indigo-500/20 flex items-center justify-center">
          <BarChart2 size={32} className="text-indigo-400" style={{ animation: "pulse-ring 2s ease-in-out infinite" }} />
        </div>
        <div className="absolute inset-0 rounded-3xl border border-indigo-500/30 animate-ping opacity-20" />
        <div className="absolute -inset-2 rounded-[20px] border border-purple-500/15 animate-ping opacity-10" style={{ animationDelay: "0.5s" }} />
      </div>

      <p className="text-base font-semibold text-slate-200 mb-1">AI is analyzing your query</p>
      <p className="text-sm text-slate-600 mb-8">Applying LLM chart-selection pipeline</p>

      {/* Steps */}
      <div className="w-full max-w-md space-y-2.5 px-6">
        {LOADING_STEPS.map((s, i) => (
          <div
            key={i}
            className={`flex items-center gap-3 px-4 py-3 rounded-xl border transition-all duration-500 ${
              i < step
                ? "bg-emerald-500/8 border-emerald-500/20"
                : i === step
                ? "bg-indigo-500/12 border-indigo-500/25 shadow-lg shadow-indigo-500/10"
                : "opacity-20 bg-transparent border-transparent"
            }`}
          >
            <span className="text-lg w-6 text-center flex-shrink-0">{s.icon}</span>
            <span className={`text-sm font-medium flex-1 ${
              i < step ? "text-emerald-400" : i === step ? "text-indigo-300" : "text-slate-700"
            }`}>
              {s.label}
            </span>
            {i < step && <span className="text-emerald-400 text-xs font-bold">✓</span>}
            {i === step && (
              <span className="flex gap-0.5">
                {[0,1,2].map((d) => (
                  <span
                    key={d}
                    className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce-dot"
                    style={{ animationDelay: `${d * 0.15}s` }}
                  />
                ))}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Empty state — compact prompt to scroll down to example queries ────────────
function EmptyState({ data, onSuggestion }: { data: Record<string, unknown>[]; onSuggestion?: (q: string) => void }) {
  const smartQueries = buildSmartQueries(data as any);
  const STARTER_QUERIES = smartQueries.map((query, i) => ({
    emoji: ["📊", "📈", "🏆", "🥧", "✦", "🎯"][i] ?? "📌",
    label: query.length > 34 ? `${query.slice(0, 34)}…` : query,
    query,
    color: ["#8b5cf6", "#6366f1", "#10b981", "#ec4899", "#f59e0b", "#06b6d4"][i] ?? "#94a3b8",
  }));

  return (
    <div className="section-card overflow-hidden animate-fade-in">
      {/* Hero banner */}
      <div className="relative px-8 py-10 text-center overflow-hidden border-b border-white/[0.04]">
        <div className="absolute inset-0 bg-gradient-to-br from-indigo-600/[0.06] via-purple-600/[0.04] to-transparent pointer-events-none" />
        <div className="relative">
          <div className="flex items-center justify-center mb-5">
            <div className="relative">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500/25 to-purple-600/25 border border-indigo-500/20 flex items-center justify-center animate-float">
                <BarChart2 size={28} className="text-indigo-400" />
              </div>
              <div className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 border-2 border-[#07080d] flex items-center justify-center">
                <div className="w-2 h-2 rounded-full bg-white animate-pulse" />
              </div>
            </div>
          </div>
          <h2 className="text-xl font-bold text-slate-100 mb-2">
            Conversational Business Intelligence
          </h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
            Ask any business question in plain English. The AI interprets it,
            selects the perfect chart, and renders an interactive dashboard — instantly.
          </p>
        </div>
      </div>

      {/* Quick-start grid */}
      <div className="p-6">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-1 h-4 rounded-full bg-gradient-to-b from-indigo-500 to-purple-600" />
          <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            Quick Start — click any query to run it
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {STARTER_QUERIES.map((q, i) => (
            <button
              key={i}
              onClick={() => onSuggestion?.(q.query)}
              className="group flex items-start gap-3 p-3.5 rounded-xl border border-white/[0.07] hover:border-white/[0.14] bg-white/[0.02] hover:bg-white/[0.05] text-left transition-all duration-200 hover:-translate-y-0.5"
            >
              <span className="text-2xl flex-shrink-0">{q.emoji}</span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-300 mb-1 group-hover:text-white transition-colors">
                  {q.label}
                </p>
                <p className="text-[11px] text-slate-600 leading-relaxed italic line-clamp-2">
                  "{q.query}"
                </p>
              </div>
              <div
                className="flex-shrink-0 w-6 h-6 rounded-lg flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-200 mt-0.5"
                style={{ backgroundColor: `${q.color}25` }}
              >
                <svg viewBox="0 0 12 12" width="10" height="10" fill={q.color}>
                  <path d="M2 6h8M6 2l4 4-4 4" stroke={q.color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                </svg>
              </div>
            </button>
          ))}
        </div>

        {/* Rule reference chips */}
        <div className="mt-5 pt-4 border-t border-white/[0.04]">
          <p className="text-[10px] font-semibold text-slate-700 uppercase tracking-wider mb-3">
            AI Chart-Selection Rules (auto-applied)
          </p>
          <div className="flex flex-wrap gap-2">
            {[
              { emoji: "📈", label: "Time series → Line",         color: "#6366f1" },
              { emoji: "📊", label: "Categories → Bar",           color: "#8b5cf6" },
              { emoji: "🥧", label: "Proportions → Pie",          color: "#ec4899" },
              { emoji: "✦",  label: "Two metrics → Scatter",      color: "#f59e0b" },
              { emoji: "🏆", label: "Top/Best → Sorted Bar",      color: "#10b981" },
            ].map((r) => (
              <div
                key={r.label}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[10px] font-medium"
                style={{ color: r.color, borderColor: `${r.color}30`, backgroundColor: `${r.color}0f` }}
              >
                <span>{r.emoji}</span>
                {r.label}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Main panel ────────────────────────────────────────────────────────────────
export const DashboardPanel: React.FC<Props> = ({
  result, queryError, loading, loadStep, data, lastQuery, onRefresh, onSuggestion,
}) => {
  const [activeTab, setActiveTab] = useState<"chart" | "variants" | "json">("chart");

  const rows = data as unknown as Record<string, unknown>[];
  const datasetProfile = useMemo(() => profileDataset(rows as any), [rows]);
  const metricColumns = datasetProfile.schema.metricColumns;
  const primaryMetric = datasetProfile.schema.primaryMetricColumn;
  const secondaryMetric = metricColumns.find((c) => c.name !== primaryMetric?.name) ?? metricColumns[1] ?? null;
  const tertiaryMetric = metricColumns.find((c) => c.name !== primaryMetric?.name && c.name !== secondaryMetric?.name) ?? metricColumns[2] ?? null;

  const primaryTotal = primaryMetric ? datasetProfile.metricTotals[primaryMetric.name] ?? 0 : 0;
  const secondaryTotal = secondaryMetric ? datasetProfile.metricTotals[secondaryMetric.name] ?? 0 : 0;
  const tertiaryAverage = tertiaryMetric ? datasetProfile.metricAverages[tertiaryMetric.name] ?? 0 : 0;
  const rowCount = rows.length;
  const primaryDimCount = datasetProfile.primaryDimension ? new Set(rows.map((r) => String(r[datasetProfile.primaryDimension!] ?? '')).filter(Boolean)).size : 0;
  const primaryMetricValues = primaryMetric ? rows.map((r) => metricSafeNum(r[primaryMetric.name])).filter((v) => Number.isFinite(v)) : [];
  const primaryAverage = primaryMetricValues.length ? primaryMetricValues.reduce((a, b) => a + b, 0) / primaryMetricValues.length : 0;

  const chartMeta = result ? (CHART_META[result.chartType] ?? CHART_META.bar) : null;
  const ruleMeta  = result ? (RULE_META[result.ruleId] ?? null) : null;
  const hasVariantViews = useMemo(() => {
    if (!result) return false;
    if (result.isMultiSeries) return true;
    return result.data.length > 1;
  }, [result]);

  return (
    <div className="flex flex-col gap-4 min-h-0">

      {/* ── KPI cards row ──────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
        <KpiCard label={primaryMetric ? `Total ${primaryMetric.label}` : "Rows"} value={primaryMetric ? formatValue(primaryTotal, primaryMetric.unit) : rowCount.toLocaleString()} subValue={`${rowCount.toLocaleString()} records`} trend="up" color="#10b981" />
        <KpiCard label={secondaryMetric ? `Total ${secondaryMetric.label}` : "Columns"} value={secondaryMetric ? formatValue(secondaryTotal, secondaryMetric.unit) : datasetProfile.schema.columns.length.toLocaleString()} subValue={secondaryMetric ? "Across all records" : "Detected schema"} trend="up" color="#3b82f6" />
        <KpiCard label={tertiaryMetric ? `Avg ${tertiaryMetric.label}` : primaryMetric ? `Avg ${primaryMetric.label}` : "Average"} value={formatValue(tertiaryMetric ? tertiaryAverage : primaryAverage, tertiaryMetric?.unit ?? primaryMetric?.unit)} subValue="Mean value" trend="flat" color="#a855f7" />
        <KpiCard label={datasetProfile.schema.primaryDimensionColumn ? datasetProfile.schema.primaryDimensionColumn.label : "Unique groups"} value={primaryDimCount.toLocaleString()} subValue="Distinct categories" trend="flat" color="#f59e0b" />
        <KpiCard label={datasetProfile.schema.primaryDateColumn ? datasetProfile.schema.primaryDateColumn.label : "Columns"} value={datasetProfile.schema.primaryDateColumn ? "Detected" : datasetProfile.schema.columns.length.toLocaleString()} subValue={datasetProfile.schema.primaryDateColumn ? "Time field ready" : "Available fields"} trend="up" color="#ec4899" />
      </div>

      {/* ── Chart card ─────────────────────────────────────────────────────── */}
      {loading && <LoadingPipeline step={loadStep} />}
      {!loading && !result && !queryError && <EmptyState data={data} onSuggestion={onSuggestion} />}

      {/* ── Validation / execution error card ──────────────────────────────── */}
      {!loading && queryError && (
        <ValidationErrorCard
          validation={{
            status: "invalid" as const,
            message: queryError.message,
            suggestedQueries: buildSmartQueries(data as any),
            availableMetrics: datasetProfile.schema.metricColumns.map((c) => c.label),
            availableDimensions: datasetProfile.schema.columns.filter((c) => c.isDimension).map((c) => c.label),
            originalQuery: lastQuery,
            checkedAt: new Date(),
          }}
          errorType={queryError.type}
          onSuggestion={onSuggestion}
        />
      )}

      {!loading && result && (
        <div className="flex flex-col gap-3 animate-fade-up">

          {/* ── Complex query badge removed (no complexQuery in simplified result) */}

          <div className="section-card overflow-hidden">

            {/* ── Validation pass badge + Chart-type rule banner ────────────── */}
            <div className="flex flex-col">
              {/* Validation passed strip */}
              <div className="flex items-center gap-2 px-5 py-2 border-b border-emerald-500/10 bg-emerald-500/[0.04]">
                <svg viewBox="0 0 12 12" width="12" height="12" className="text-emerald-500 flex-shrink-0">
                  <circle cx="6" cy="6" r="5" fill="none" stroke="currentColor" strokeWidth="1.5"/>
                  <path d="M3.5 6l1.8 1.8L8.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
                </svg>
                <span className="text-[10px] font-semibold text-emerald-500">
                  Schema validated — all fields confirmed in dataset
                </span>
                <div className="ml-auto flex items-center gap-1.5 text-[10px] text-emerald-600 flex-wrap">
                  {result.isMultiSeries ? (
                    <>
                      <span className="font-mono">{result.xKey.replace(/_/g, " ")}</span>
                      <span className="text-emerald-800">×</span>
                      <span className="font-mono">{result.seriesKeys?.length} series</span>
                    </>
                  ) : (
                    <>
                      <span className="font-mono">{result.metric?.replace(/_/g, " ")}</span>
                      <span className="text-emerald-800">×</span>
                      <span className="font-mono">{result.groupBy?.replace(/_/g, " ")}</span>
                    </>
                  )}
                </div>
              </div>

              {/* Chart-type rule banner */}
              {ruleMeta && (
                <div
                  className="px-5 py-3 border-b flex items-center gap-3"
                  style={{
                    background: `linear-gradient(90deg, ${ruleMeta.color}10 0%, transparent 100%)`,
                    borderColor: `${ruleMeta.color}20`,
                  }}
                >
                  <span className="text-xl flex-shrink-0">{ruleMeta.emoji}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="text-xs font-bold px-2.5 py-0.5 rounded-full border"
                        style={{
                          color: ruleMeta.color,
                          backgroundColor: `${ruleMeta.color}15`,
                          borderColor: `${ruleMeta.color}30`,
                        }}
                      >
                        {ruleMeta.label}
                      </span>
                      <span
                        className="text-xs font-bold px-2.5 py-0.5 rounded-full border flex items-center gap-1.5"
                        style={{
                          color: chartMeta?.color,
                          backgroundColor: chartMeta ? `${chartMeta.color}15` : undefined,
                          borderColor: chartMeta ? `${chartMeta.color}30` : undefined,
                        }}
                      >
                        <span>{chartMeta?.emoji}</span> {chartMeta?.label}
                      </span>
                      {result.isMultiSeries && (
                        <span className="text-xs font-bold px-2.5 py-0.5 rounded-full border"
                          style={{ color: "#10b981", backgroundColor: "rgba(16,185,129,0.1)", borderColor: "rgba(16,185,129,0.3)" }}>
                          🔀 Multi-series ({result.seriesKeys?.length} series)
                        </span>
                      )}
                      <span className="text-xs text-slate-600 hidden sm:inline">{ruleMeta.description}</span>
                    </div>
                  </div>
                  <span className="text-xs text-slate-600 flex-shrink-0 hidden md:block">
                    {result.data.length} data points
                  </span>
                </div>
              )}
            </div>

            {/* ── Chart card header ─────────────────────────────────────────── */}
            <div className="flex items-start justify-between px-5 py-4 border-b border-white/[0.04]">
              <div className="flex-1 min-w-0 pr-4">
                <h2 className="text-base font-bold text-slate-100 leading-snug">{result.title}</h2>
                <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                  Query: <span className="text-slate-500 italic">"{lastQuery}"</span>
                </p>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                {/* Tab toggle */}
                <div className="flex items-center bg-white/[0.04] rounded-xl p-1 border border-white/[0.06] gap-0.5">
                  <button
                    onClick={() => setActiveTab("chart")}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      activeTab === "chart"
                        ? "bg-indigo-600 text-white shadow-sm"
                        : "text-slate-500 hover:text-slate-300"
                    }`}
                  >
                    <Eye size={11} /> Chart
                  </button>
                  <button
                    onClick={() => setActiveTab("variants")}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      activeTab === "variants"
                        ? "bg-indigo-600 text-white shadow-sm"
                        : "text-slate-500 hover:text-slate-300"
                    }`}
                  >
                    <BarChart2 size={11} /> Views
                  </button>
                  <button
                    onClick={() => setActiveTab("json")}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      activeTab === "json"
                        ? "bg-indigo-600 text-white shadow-sm"
                        : "text-slate-500 hover:text-slate-300"
                    }`}
                  >
                    <Bot size={11} /> LLM JSON
                  </button>
                </div>

                {/* Refresh */}
                <button
                  onClick={onRefresh}
                  title="Re-run query"
                  className="p-2 rounded-xl text-slate-600 hover:text-slate-300 hover:bg-white/[0.05] border border-white/[0.04] transition-all"
                >
                  <RefreshCw size={14} />
                </button>
              </div>
            </div>

            {/* ── Chart body ────────────────────────────────────────────────── */}
            <div className="p-5">
              {(activeTab === "chart" || activeTab === "variants") && (
                result.isMultiSeries && result.seriesKeys && result.seriesKeys.length > 1
                  ? (
                    <MultiSeriesChart
                      chartType={result.chartType === "line" ? "line" : "bar"}
                      data={result.data}
                      xKey={result.xKey}
                      seriesKeys={result.seriesKeys}
                      metricLabel={result.metric ?? result.yKeys[0]}
                      topPerformer={result.topPerformer}
                    />
                  )
                  : <DashboardChart result={result} />
              )}
              {activeTab === "variants" && (
                hasVariantViews ? <ChartVariantsGallery result={result} /> : <DashboardChart result={result} />
              )}
              {activeTab === "json" && <LLMResponseCard result={result} queryText={lastQuery} />}
            </div>

            {/* ── Axis metadata footer ──────────────────────────────────────── */}
            {(activeTab === "chart" || activeTab === "variants") && (
              <div className="px-5 pb-4 flex items-center gap-4 border-t border-white/[0.03] pt-3 flex-wrap">
                <div className="flex items-center gap-1.5 text-[11px]">
                  <GitBranch size={10} className="text-slate-600" />
                  <span className="text-slate-600">X-axis:</span>
                  <span className="text-slate-400 font-medium font-mono">{result.xKey.replace(/_/g, " ")}</span>
                </div>
                <div className="w-px h-3 bg-white/[0.06]" />
                <div className="flex items-center gap-1.5 text-[11px]">
                  <GitBranch size={10} className="text-slate-600" />
                  <span className="text-slate-600">Y-axis:</span>
                  <span className="text-slate-400 font-medium font-mono">
                    {result.isMultiSeries
                      ? `${result.seriesKeys?.length} series`
                      : result.yKeys[0].replace(/_/g, " ")}
                  </span>
                </div>
                <div className="w-px h-3 bg-white/[0.06]" />
                <div className="text-[11px] text-slate-600">
                  {result.data.length} data points · {data.length.toLocaleString()} records
                </div>
                {/* time-range label removed — complexQuery field no longer on QueryResult */}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
