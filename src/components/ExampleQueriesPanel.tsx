/**
 * ExampleQueriesPanel.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Full-featured interactive query browser showing all 10 business example
 * queries with:
 *
 *   • Complexity filter tabs (All / Simple / Intermediate / Advanced)
 *   • Rule filter tabs (All / Time Series / Category / Parts / Correlation / Performance)
 *   • Animated query cards with full metadata
 *   • One-click "Run this query" button per card
 *   • Chart-type badge and complexity badge per card
 *   • Business value tooltip / description
 *   • Expected fields (metric + dimension) shown inline
 *   • Summary stats header (10 queries, 5 rules, 3 complexity tiers)
 * ─────────────────────────────────────────────────────────────────────────────
 */
import React, { useState, useMemo } from "react";
import {
  Play, ChevronRight, BarChart2, TrendingUp, PieChart,
  Trophy, Lightbulb, Filter, Layers, Zap,
} from "lucide-react";
import {
  EXAMPLE_QUERIES,
  CHART_RULE_META,
  COMPLEXITY_META,
  ExampleQuery,
  Complexity,
  ChartRule,
} from "../data/exampleQueries";

// ── Types ─────────────────────────────────────────────────────────────────────
interface Props {
  onRunQuery: (query: string) => void;
  currentQuery?: string;
  isLoading?: boolean;
}

// ── Chart-type icon map ───────────────────────────────────────────────────────
const CHART_ICONS: Record<string, React.ReactNode> = {
  line:    <TrendingUp size={12} />,
  bar:     <BarChart2  size={12} />,
  pie:     <PieChart   size={12} />,
  scatter: <span className="text-[10px] font-bold leading-none">✦</span>,
};

// ── Rule filter options ───────────────────────────────────────────────────────
const RULE_FILTERS: { id: ChartRule | "all"; label: string; emoji: string }[] = [
  { id: "all",                    label: "All Rules",    emoji: "⚡" },
  { id: "time_series",            label: "Time Series",  emoji: "📈" },
  { id: "category_comparison",    label: "Category",     emoji: "📊" },
  { id: "parts_of_whole",         label: "Parts",        emoji: "🥧" },
  { id: "relationship",           label: "Correlation",  emoji: "✦"  },
  { id: "performance_comparison", label: "Performance",  emoji: "🏆" },
];

const COMPLEXITY_FILTERS: { id: Complexity | "all"; label: string }[] = [
  { id: "all",          label: "All"          },
  { id: "simple",       label: "Simple"       },
  { id: "intermediate", label: "Intermediate" },
  { id: "advanced",     label: "Advanced"     },
];

// ── Single query card ─────────────────────────────────────────────────────────
function QueryCard({
  query,
  index,
  onRun,
  isActive,
  isLoading,
}: {
  query:     ExampleQuery;
  index:     number;
  onRun:     (q: string) => void;
  isActive:  boolean;
  isLoading: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const complexityMeta = COMPLEXITY_META[query.complexity];
  const ruleMeta       = CHART_RULE_META[query.rule];

  return (
    <div
      className={`
        group relative rounded-2xl border transition-all duration-300 cursor-pointer overflow-hidden
        ${isActive
          ? "border-opacity-60 shadow-lg"
          : "border-white/[0.07] hover:border-white/[0.15]"
        }
      `}
      style={{
        borderColor: isActive ? query.accentHex + "60" : undefined,
        background:  isActive
          ? `linear-gradient(135deg, ${query.accentHex}10 0%, transparent 60%)`
          : "rgba(255,255,255,0.02)",
        boxShadow:   isActive ? `0 0 24px ${query.accentHex}20` : undefined,
        animationDelay: `${index * 60}ms`,
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => !isLoading && onRun(query.query)}
    >
      {/* Active glow edge */}
      {isActive && (
        <div
          className="absolute inset-y-0 left-0 w-0.5 rounded-full"
          style={{ background: `linear-gradient(180deg, ${query.accentHex}, transparent)` }}
        />
      )}

      <div className="p-4 flex flex-col gap-3">

        {/* ── Header row ─────────────────────────────────────────────────── */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            {/* Number badge */}
            <div
              className="flex-shrink-0 w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold border"
              style={{
                color:            query.accentHex,
                backgroundColor:  `${query.accentHex}18`,
                borderColor:      `${query.accentHex}35`,
              }}
            >
              {query.id}
            </div>
            {/* Emoji */}
            <span className="text-xl flex-shrink-0">{query.emoji}</span>
            {/* Short label */}
            <p className="text-sm font-semibold text-slate-200 leading-tight truncate">
              {query.shortLabel}
            </p>
          </div>

          {/* Complexity badge */}
          <span
            className={`
              flex-shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full border
              ${complexityMeta.color} ${complexityMeta.bg} ${complexityMeta.border}
            `}
          >
            {complexityMeta.label}
          </span>
        </div>

        {/* ── Query text ─────────────────────────────────────────────────── */}
        <p className="text-xs text-slate-400 leading-relaxed italic px-1">
          "{query.query}"
        </p>

        {/* ── Field pills ────────────────────────────────────────────────── */}
        <div className="flex flex-wrap gap-1.5 px-1">
          {/* Metric */}
          <span className="flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
            <span className="font-sans font-bold">Y</span>
            {query.metric.replace(/_/g, " ")}
          </span>
          {/* Dimension */}
          <span className="flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400">
            <span className="font-sans font-bold">X</span>
            {query.dimension.replace(/_/g, " ")}
          </span>
          {/* Chart type */}
          <span
            className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border font-medium"
            style={{
              color:           query.accentHex,
              backgroundColor: `${query.accentHex}12`,
              borderColor:     `${query.accentHex}30`,
            }}
          >
            {CHART_ICONS[query.chartType]}
            {query.chartType.charAt(0).toUpperCase() + query.chartType.slice(1)}
          </span>
        </div>

        {/* ── Business value ─────────────────────────────────────────────── */}
        <div
          className={`
            px-3 py-2.5 rounded-xl border transition-all duration-300
            ${hovered || isActive ? "opacity-100" : "opacity-60"}
          `}
          style={{
            backgroundColor: `${query.accentHex}08`,
            borderColor:     `${query.accentHex}20`,
          }}
        >
          <div className="flex items-start gap-2">
            <Lightbulb
              size={11}
              className="flex-shrink-0 mt-0.5"
              style={{ color: query.accentHex }}
            />
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {query.businessValue}
            </p>
          </div>
        </div>

        {/* ── Rule badge + CTA ───────────────────────────────────────────── */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="text-sm">{ruleMeta.emoji}</span>
            <span className="text-[10px] text-slate-600 font-medium">{ruleMeta.label} Rule</span>
          </div>
          <button
            onClick={(e) => { e.stopPropagation(); onRun(query.query); }}
            disabled={isLoading}
            className={`
              flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1.5 rounded-xl
              border transition-all duration-200
              ${isLoading
                ? "opacity-40 cursor-not-allowed border-white/[0.05] text-slate-600"
                : "hover:-translate-y-px active:translate-y-0 text-white"
              }
            `}
            style={{
              background:   isLoading ? undefined : `linear-gradient(135deg, ${query.accentHex}ee, ${query.accentHex}bb)`,
              borderColor:  `${query.accentHex}40`,
              boxShadow:    isLoading ? undefined : `0 2px 8px ${query.accentHex}30`,
            }}
          >
            <Play size={10} />
            Run
            <ChevronRight size={10} />
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Rule rule-info strip ──────────────────────────────────────────────────────
function RuleStrip({ ruleId }: { ruleId: ChartRule | "all" }) {
  if (ruleId === "all") return null;
  const meta = CHART_RULE_META[ruleId];
  return (
    <div
      className="flex items-center gap-3 px-4 py-3 rounded-2xl border mb-4"
      style={{
        backgroundColor: `${meta.color}08`,
        borderColor:     `${meta.color}20`,
      }}
    >
      <span className="text-xl">{meta.emoji}</span>
      <div>
        <p className="text-sm font-semibold" style={{ color: meta.color }}>{meta.label}</p>
        <p className="text-xs text-slate-500">{meta.description}</p>
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export const ExampleQueriesPanel: React.FC<Props> = ({
  onRunQuery, currentQuery = "", isLoading = false,
}) => {
  const [complexityFilter, setComplexityFilter] = useState<Complexity | "all">("all");
  const [ruleFilter,       setRuleFilter]       = useState<ChartRule  | "all">("all");

  const filtered = useMemo(() => {
    return EXAMPLE_QUERIES.filter((q) => {
      const matchComplexity = complexityFilter === "all" || q.complexity === complexityFilter;
      const matchRule       = ruleFilter       === "all" || q.rule       === ruleFilter;
      return matchComplexity && matchRule;
    });
  }, [complexityFilter, ruleFilter]);

  return (
    <div className="animate-fade-up">

      {/* ── Section header ─────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-3">
          <div className="w-1 h-6 rounded-full bg-gradient-to-b from-indigo-500 to-purple-600" />
          <div className="flex items-center gap-2">
            <Zap size={16} className="text-amber-400" />
            <h2 className="text-base font-bold text-slate-100">
              Example Business Queries
            </h2>
          </div>
        </div>

        {/* Summary stats */}
        <div className="hidden sm:flex items-center gap-3">
          {[
            { val: "10",  label: "Queries",   color: "text-indigo-400"  },
            { val: "5",   label: "Rules",     color: "text-purple-400"  },
            { val: "3",   label: "Tiers",     color: "text-amber-400"   },
          ].map((s) => (
            <div key={s.label} className="text-center">
              <p className={`text-sm font-bold font-mono ${s.color}`}>{s.val}</p>
              <p className="text-[10px] text-slate-600">{s.label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── Chart-rule selection rule reference ─────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 mb-5">
        {Object.entries(CHART_RULE_META).map(([ruleId, meta]) => (
          <button
            key={ruleId}
            onClick={() => setRuleFilter(ruleFilter === ruleId as ChartRule ? "all" : ruleId as ChartRule)}
            className={`
              flex flex-col items-center gap-2 p-3 rounded-2xl border text-center
              transition-all duration-200 hover:-translate-y-0.5
              ${ruleFilter === ruleId
                ? "border-opacity-60 shadow-lg"
                : "border-white/[0.07] hover:border-white/[0.12] bg-white/[0.02]"
              }
            `}
            style={{
              borderColor:     ruleFilter === ruleId ? `${meta.color}60` : undefined,
              backgroundColor: ruleFilter === ruleId ? `${meta.color}10` : undefined,
              boxShadow:       ruleFilter === ruleId ? `0 4px 16px ${meta.color}20` : undefined,
            }}
          >
            <span className="text-2xl">{meta.emoji}</span>
            <div>
              <p className="text-[11px] font-semibold text-slate-300">{meta.label}</p>
              <p className="text-[9px] text-slate-600 mt-0.5 leading-tight hidden sm:block">{meta.description}</p>
            </div>
          </button>
        ))}
      </div>

      {/* ── Filter bar ─────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-3 mb-5">

        {/* Complexity filter */}
        <div className="flex items-center gap-1.5">
          <Filter size={11} className="text-slate-600" />
          <span className="text-[11px] text-slate-600 font-medium">Complexity:</span>
        </div>
        <div className="flex items-center gap-1.5 p-1 bg-white/[0.03] rounded-xl border border-white/[0.06]">
          {COMPLEXITY_FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => setComplexityFilter(f.id)}
              className={`
                px-3 py-1 rounded-lg text-[11px] font-semibold transition-all duration-150
                ${complexityFilter === f.id
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-slate-500 hover:text-slate-300"
                }
              `}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Rule filter pills */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <Layers size={11} className="text-slate-600" />
          <span className="text-[11px] text-slate-600 font-medium">Rule:</span>
          {RULE_FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => setRuleFilter(f.id)}
              className={`
                flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold
                border transition-all duration-150
                ${ruleFilter === f.id
                  ? "bg-indigo-600/80 text-white border-indigo-500/60"
                  : "bg-white/[0.03] text-slate-500 border-white/[0.07] hover:text-slate-300 hover:border-white/[0.12]"
                }
              `}
            >
              <span>{f.emoji}</span>
              {f.label}
            </button>
          ))}
        </div>

        {/* Results count */}
        <div className="ml-auto flex-shrink-0">
          <span className="text-[11px] text-slate-600">
            {filtered.length}/{EXAMPLE_QUERIES.length} shown
          </span>
        </div>
      </div>

      {/* ── Rule info strip ────────────────────────────────────────────────── */}
      <RuleStrip ruleId={ruleFilter} />

      {/* ── Query cards grid ───────────────────────────────────────────────── */}
      {filtered.length === 0 ? (
        <div className="text-center py-12 text-slate-600 text-sm">
          No queries match the selected filters.{" "}
          <button
            onClick={() => { setComplexityFilter("all"); setRuleFilter("all"); }}
            className="text-indigo-400 hover:text-indigo-300 underline underline-offset-2"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3 animate-fade-in">
          {filtered.map((q, i) => (
            <QueryCard
              key={q.id}
              query={q}
              index={i}
              onRun={onRunQuery}
              isActive={currentQuery === q.query}
              isLoading={isLoading}
            />
          ))}
        </div>
      )}

      {/* ── Legend footer ──────────────────────────────────────────────────── */}
      <div className="mt-5 pt-4 border-t border-white/[0.04] flex flex-wrap items-center gap-x-5 gap-y-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-semibold text-slate-600 uppercase tracking-wider">Field Legend:</span>
        </div>
        {[
          { badge: "Y", label: "Metric (measured value)",    color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/20" },
          { badge: "X", label: "Dimension (group-by / axis)", color: "text-blue-400",    bg: "bg-blue-500/10",   border: "border-blue-500/20"    },
        ].map((l) => (
          <div key={l.badge} className="flex items-center gap-1.5">
            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${l.color} ${l.bg} border ${l.border}`}>
              {l.badge}
            </span>
            <span className="text-[11px] text-slate-600">{l.label}</span>
          </div>
        ))}
        <div className="flex items-center gap-1.5 ml-auto">
          <Trophy size={11} className="text-amber-500" />
          <span className="text-[11px] text-slate-600">Click any card or the Run button to execute</span>
        </div>
      </div>
    </div>
  );
};
