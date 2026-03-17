/**
 * ContextBadge.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Compact inline badge row displayed in the TopQueryBar.
 *
 * Shows the current conversation context so users know exactly what the AI
 * remembers:
 *   📊 Revenue  ·  🗂 by Channel  ·  🔍 1 filter  ·  Turn 3
 *
 * Individual context "pills" are coloured by category:
 *   • Metric      — indigo
 *   • Dimension   — purple
 *   • Filter      — emerald
 *   • Chart type  — pink
 *   • Aggregation — amber
 *
 * Clicking "Clear" resets the full session context.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import React from "react";
import {
  Brain, TrendingUp, BarChart2, PieChart, Activity,
  Filter, X, GitBranch, Clock, Layers, RefreshCw,
} from "lucide-react";
import { ConversationContext } from "../utils/conversationMemory";

// ── Types ─────────────────────────────────────────────────────────────────────
interface Props {
  context: ConversationContext;
  turnCount: number;
  onClear: () => void;
}

// ── Chart icon map ─────────────────────────────────────────────────────────────
const CHART_ICONS: Record<string, React.ReactNode> = {
  line:    <TrendingUp size={10} />,
  bar:     <BarChart2  size={10} />,
  pie:     <PieChart   size={10} />,
  scatter: <Activity   size={10} />,
  area:    <Activity   size={10} />,
};

const CHART_COLORS: Record<string, string> = {
  line:    "#6366f1",
  bar:     "#8b5cf6",
  pie:     "#ec4899",
  scatter: "#f59e0b",
  area:    "#06b6d4",
};

// ── Pill sub-component ─────────────────────────────────────────────────────────
function Pill({
  icon,
  label,
  color,
  dim = false,
}: {
  icon: React.ReactNode;
  label: string;
  color: string;
  dim?: boolean;
}) {
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold transition-all"
      style={{
        color: dim ? "#475569" : color,
        backgroundColor: dim ? "rgba(255,255,255,0.02)" : `${color}15`,
        borderColor: dim ? "rgba(255,255,255,0.05)" : `${color}30`,
      }}
    >
      {icon}
      {label}
    </span>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────
export const ContextBadge: React.FC<Props> = ({ context, turnCount, onClear }) => {
  const metricLabel   = String(context.metric).replace(/_/g, " ");
  const dimLabel      = context.dimension === "Date" && context.timeGrouping
    ? `by ${context.timeGrouping}`
    : `by ${String(context.dimension).replace(/_/g, " ")}`;
  const chartColor    = CHART_COLORS[context.chartType] ?? "#6366f1";
  const chartIcon     = CHART_ICONS[context.chartType];

  const activeFilters = [
    ...context.activeFilters.channels,
    ...context.activeFilters.campaignTypes,
    ...context.activeFilters.segments,
  ];

  const aggLabel =
    context.aggregation === "avg" ? "avg"
    : context.aggregation === "sum" ? "sum"
    : context.aggregation;

  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {/* Memory indicator */}
      <div className="flex items-center gap-1 mr-0.5">
        <Brain size={10} className="text-indigo-400" />
        <span className="text-[10px] font-bold text-indigo-400">Memory</span>
        <span className="text-[10px] font-bold px-1.5 py-0 rounded-full bg-indigo-500/20 text-indigo-400 border border-indigo-500/25">
          T{turnCount}
        </span>
      </div>

      <span className="text-slate-700 text-[10px]">·</span>

      {/* Aggregation + Metric */}
      <Pill
        icon={<Layers size={10} />}
        label={`${aggLabel} ${metricLabel}`}
        color="#6366f1"
      />

      {/* Dimension */}
      <Pill
        icon={<GitBranch size={10} />}
        label={dimLabel}
        color="#8b5cf6"
      />

      {/* Time grouping (if not already in dim) */}
      {context.timeGrouping && context.dimension !== "Date" && (
        <Pill
          icon={<Clock size={10} />}
          label={context.timeGrouping}
          color="#a855f7"
        />
      )}

      {/* Chart type */}
      <Pill
        icon={chartIcon}
        label={context.chartType}
        color={chartColor}
      />

      {/* Active filters */}
      {activeFilters.map((f) => (
        <Pill
          key={f}
          icon={<Filter size={10} />}
          label={f}
          color="#10b981"
        />
      ))}

      {/* Clear button */}
      <button
        onClick={onClear}
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold transition-all text-slate-600 border-white/[0.06] hover:text-red-400 hover:bg-red-500/8 hover:border-red-500/20"
        title="Clear conversation memory"
      >
        <RefreshCw size={9} />
        Clear
      </button>
    </div>
  );
};

// ── Minimal "follow-up hint" strip (shown on the second+ turn) ────────────────
export const FollowUpHint: React.FC<{ onUse: (q: string) => void }> = ({ onUse }) => {
  const hints = [
    "Now filter only YouTube",
    "Show ROI instead",
    "Make it a pie chart",
    "Switch to monthly view",
    "Average instead of total",
    "Clear filters",
  ];

  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <span className="text-[10px] text-slate-600 mr-0.5 flex items-center gap-1">
        <X size={9} className="text-slate-700" /> Follow-up:
      </span>
      {hints.map((h) => (
        <button
          key={h}
          onClick={() => onUse(h)}
          className="text-[10px] font-medium px-2 py-0.5 rounded-full border border-white/[0.06] bg-white/[0.02] text-slate-500 hover:text-indigo-300 hover:bg-indigo-500/10 hover:border-indigo-500/20 transition-all"
        >
          {h}
        </button>
      ))}
    </div>
  );
};
