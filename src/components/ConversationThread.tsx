/**
 * ConversationThread.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Renders the full conversation history as a chat thread.
 *
 * Each turn shows:
 *   • User bubble — the raw query they typed
 *   • Resolution badge — "Follow-up" | "Fresh query" + follow-up type
 *   • Context diff — what was inherited vs what changed (delta pills)
 *   • Resolved query — the fully expanded query sent to the LLM
 *   • Active filters strip — what filters are active at that turn
 *   • Chart-type badge — what chart was selected
 *   • "Use this query" — re-run button
 *
 * The component also renders a "Context Chain" vertical connector between
 * turns so users can see how context flows turn-to-turn.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import React, { useState } from "react";
import {
  MessageCircle, ChevronDown, ChevronUp, ArrowRight,
  RefreshCw, Filter, GitBranch, Sparkles,
  TrendingUp, BarChart2, PieChart, Activity,
  X, Brain, Link, Zap, Clock,
} from "lucide-react";
import {
  ConversationTurn,
  ConversationSession,
  FollowUpType,
  formatContextSummary,
} from "../utils/conversationMemory";
import { clearTurns } from "../utils/conversationMemory";

// ── Types ─────────────────────────────────────────────────────────────────────
interface Props {
  session: ConversationSession;
  onRerun: (query: string) => void;
  onClearSession: () => void;
}

// ── Constants ─────────────────────────────────────────────────────────────────
const CHART_ICONS: Record<string, React.ReactNode> = {
  line:    <TrendingUp size={12} />,
  bar:     <BarChart2  size={12} />,
  pie:     <PieChart   size={12} />,
  scatter: <Activity   size={12} />,
  area:    <Activity   size={12} />,
};

const CHART_COLORS: Record<string, string> = {
  line:    "#6366f1",
  bar:     "#8b5cf6",
  pie:     "#ec4899",
  scatter: "#f59e0b",
  area:    "#06b6d4",
};

const FOLLOW_UP_META: Record<FollowUpType, { label: string; color: string; icon: React.ReactNode }> = {
  change_metric:    { label: "Changed metric",     color: "#6366f1", icon: <TrendingUp size={10} />  },
  change_dimension: { label: "Changed grouping",   color: "#8b5cf6", icon: <GitBranch  size={10} />  },
  change_chart:     { label: "Changed chart type", color: "#ec4899", icon: <BarChart2  size={10} />  },
  add_filter:       { label: "Added filter",       color: "#10b981", icon: <Filter     size={10} />  },
  remove_filter:    { label: "Removed filter",     color: "#f59e0b", icon: <X          size={10} />  },
  change_aggregation: { label: "Changed aggregation", color: "#06b6d4", icon: <Zap    size={10} />  },
  change_time:      { label: "Changed time period", color: "#a855f7", icon: <Clock    size={10} />  },
  clear_filters:    { label: "Cleared all filters", color: "#ef4444", icon: <X        size={10} />  },
  full_reset:       { label: "Fresh start",         color: "#6b7280", icon: <RefreshCw size={10} /> },
  refinement:       { label: "Refinement",           color: "#64748b", icon: <Sparkles size={10} /> },
};

const DELTA_LABELS: Record<string, { label: string; color: string }> = {
  metric:       { label: "Metric",      color: "#6366f1" },
  dimension:    { label: "Grouping",    color: "#8b5cf6" },
  timeGrouping: { label: "Time",        color: "#a855f7" },
  chartType:    { label: "Chart",       color: "#ec4899" },
  aggregation:  { label: "Aggregation", color: "#06b6d4" },
  activeFilters:{ label: "Filters",     color: "#10b981" },
  none:         { label: "No change",   color: "#374151" },
};

// ── InlineMarkdown ─────────────────────────────────────────────────────────────
function MD({ text }: { text: string }) {
  const html = text.replace(/\*\*(.*?)\*\*/g, '<strong class="text-white">$1</strong>');
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}

// ── Single Turn Card ───────────────────────────────────────────────────────────
function TurnCard({
  turn,
  isLast,
  onRerun,
}: {
  turn: ConversationTurn;
  isLast: boolean;
  onRerun: (q: string) => void;
}) {
  const [expanded, setExpanded] = useState(isLast);

  const followUpMeta = turn.followUpType ? FOLLOW_UP_META[turn.followUpType] : null;
  const chartColor   = CHART_COLORS[turn.resultContext.chartType] ?? "#6366f1";
  const chartIcon    = CHART_ICONS[turn.resultContext.chartType];

  const hasFilters =
    turn.resultContext.activeFilters.channels.length > 0 ||
    turn.resultContext.activeFilters.campaignTypes.length > 0 ||
    turn.resultContext.activeFilters.segments.length > 0;

  const allFilters = [
    ...turn.resultContext.activeFilters.channels.map((c) => ({ label: c, type: "channel" })),
    ...turn.resultContext.activeFilters.campaignTypes.map((c) => ({ label: c, type: "type" })),
    ...turn.resultContext.activeFilters.segments.map((c) => ({ label: c, type: "segment" })),
  ];

  return (
    <div className="relative">
      {/* Vertical connector line (not on last turn) */}
      {!isLast && (
        <div
          className="absolute left-[19px] top-full w-0.5 h-4 z-0"
          style={{ background: "linear-gradient(180deg, rgba(99,102,241,0.4) 0%, rgba(99,102,241,0.1) 100%)" }}
        />
      )}

      <div
        className={`relative z-10 rounded-2xl border overflow-hidden transition-all duration-300 ${
          isLast
            ? "border-indigo-500/25 bg-indigo-500/[0.04] shadow-lg shadow-indigo-500/5"
            : "border-white/[0.06] bg-white/[0.02]"
        }`}
      >
        {/* ── Header row ──────────────────────────────────────────────────────── */}
        <div className="flex items-start gap-3 p-4">

          {/* Turn number avatar */}
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 font-bold text-sm border"
            style={{
              background: isLast
                ? `linear-gradient(135deg, ${chartColor}30, ${chartColor}15)`
                : "rgba(255,255,255,0.03)",
              borderColor: isLast ? `${chartColor}40` : "rgba(255,255,255,0.06)",
              color: isLast ? chartColor : "#64748b",
            }}
          >
            {turn.turnNumber}
          </div>

          <div className="flex-1 min-w-0">
            {/* Raw user query */}
            <div className="flex items-start justify-between gap-2">
              <p
                className={`text-sm font-semibold leading-snug ${
                  isLast ? "text-slate-100" : "text-slate-400"
                }`}
              >
                {turn.rawQuery}
              </p>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                {/* Re-run button */}
                <button
                  onClick={() => onRerun(turn.rawQuery)}
                  className="p-1.5 rounded-lg text-slate-600 hover:text-indigo-400 hover:bg-indigo-500/10 transition-all"
                  title="Re-run this query"
                >
                  <RefreshCw size={12} />
                </button>
                {/* Expand/collapse */}
                <button
                  onClick={() => setExpanded((v) => !v)}
                  className="p-1.5 rounded-lg text-slate-600 hover:text-slate-300 hover:bg-white/[0.05] transition-all"
                >
                  {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                </button>
              </div>
            </div>

            {/* Meta row: follow-up badge + chart badge + timestamp */}
            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
              {/* Follow-up type badge */}
              {followUpMeta && (
                <span
                  className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border"
                  style={{
                    color: followUpMeta.color,
                    backgroundColor: `${followUpMeta.color}18`,
                    borderColor: `${followUpMeta.color}35`,
                  }}
                >
                  {followUpMeta.icon}
                  {turn.isFollowUp ? followUpMeta.label : "Fresh query"}
                </span>
              )}

              {/* Chart type badge */}
              <span
                className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border"
                style={{
                  color: chartColor,
                  backgroundColor: `${chartColor}18`,
                  borderColor: `${chartColor}35`,
                }}
              >
                {chartIcon}
                {turn.resultContext.chartType}
              </span>

              {/* Filter badge */}
              {hasFilters && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
                  <Filter size={9} />
                  {allFilters.length} filter{allFilters.length > 1 ? "s" : ""}
                </span>
              )}

              {/* Timestamp */}
              <span className="text-[10px] text-slate-700 ml-auto">
                {turn.timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
              </span>
            </div>
          </div>
        </div>

        {/* ── Expanded detail panel ─────────────────────────────────────────── */}
        {expanded && (
          <div className="border-t border-white/[0.04] px-4 pb-4 pt-3 space-y-3 animate-fade-in">

            {/* Context deltas */}
            {turn.deltas.length > 0 && turn.deltas[0] !== "none" && (
              <div>
                <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <GitBranch size={10} /> What changed
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {turn.deltas.filter((d) => d !== "none").map((delta) => {
                    const meta = DELTA_LABELS[delta] ?? DELTA_LABELS.none;
                    return (
                      <span
                        key={delta}
                        className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border"
                        style={{
                          color: meta.color,
                          backgroundColor: `${meta.color}18`,
                          borderColor: `${meta.color}35`,
                        }}
                      >
                        ↗ {meta.label}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Delta descriptions */}
            {turn.deltaDescriptions.length > 0 && (
              <div className="space-y-1">
                {turn.deltaDescriptions.map((desc, i) => (
                  <div key={i} className="flex items-start gap-2 text-xs text-slate-500">
                    <ArrowRight size={11} className="text-indigo-500/60 flex-shrink-0 mt-0.5" />
                    <MD text={desc} />
                  </div>
                ))}
              </div>
            )}

            {/* Resolved query */}
            <div className="bg-white/[0.02] rounded-xl border border-white/[0.05] p-3">
              <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <Brain size={10} className="text-indigo-400" /> Resolved query sent to LLM
              </p>
              <p className="text-xs text-indigo-300 font-mono leading-relaxed">
                {turn.resolvedQuery}
              </p>
            </div>

            {/* Context summary */}
            <div className="bg-white/[0.02] rounded-xl border border-white/[0.05] p-3">
              <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <Link size={10} className="text-purple-400" /> Context at this turn
              </p>
              <p className="text-xs text-slate-400">
                {formatContextSummary(turn.resultContext)}
              </p>
            </div>

            {/* Active filters */}
            {hasFilters && (
              <div>
                <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                  <Filter size={10} className="text-emerald-400" /> Active conversation filters
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {allFilters.map((f) => (
                    <span
                      key={f.label}
                      className="inline-flex items-center gap-1 text-[10px] font-medium px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                    >
                      <Filter size={8} />
                      {f.label}
                      <span className="text-emerald-600 text-[9px]">({f.type})</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Inherited context */}
            {Object.keys(turn.inherited).length > 0 && (
              <div>
                <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                  <Link size={10} /> Inherited from previous turn
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {Object.keys(turn.inherited).map((k) => (
                    <span
                      key={k}
                      className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-800/60 text-slate-500 border border-white/[0.05]"
                    >
                      {DELTA_LABELS[k]?.label ?? k} ✓
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Context Chain connector between turns ─────────────────────────────────────
function TurnConnector({ fromTurn, toTurn }: {
  fromTurn: ConversationTurn;
  toTurn: ConversationTurn;
}) {
  const changedKeys = toTurn.deltas.filter((d) => d !== "none");
  if (changedKeys.length === 0) return (
    <div className="flex items-center justify-center py-1">
      <div className="h-6 w-0.5 bg-white/[0.06] mx-auto" />
    </div>
  );

  return (
    <div className="relative flex items-center gap-2 py-1 px-4 my-0.5">
      {/* Line */}
      <div className="flex-1 h-px bg-gradient-to-r from-transparent via-indigo-500/20 to-transparent" />
      {/* Changed keys pill */}
      <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-500/8 border border-indigo-500/15 flex-shrink-0">
        <ArrowRight size={9} className="text-indigo-500/60" />
        <span className="text-[9px] font-semibold text-indigo-400/80">
          {changedKeys.map((k) => DELTA_LABELS[k]?.label ?? k).join(", ")} changed
        </span>
        <span className="text-[9px] text-slate-600">
          {fromTurn.turnNumber}→{toTurn.turnNumber}
        </span>
      </div>
      <div className="flex-1 h-px bg-gradient-to-r from-transparent via-indigo-500/20 to-transparent" />
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────
export const ConversationThread: React.FC<Props> = ({
  session,
  onRerun,
  onClearSession,
}) => {
  const { turns, currentContext } = session;

  if (turns.length === 0) return null;

  const handleClear = () => {
    clearTurns();
    onClearSession();
  };

  return (
    <div className="animate-fade-up">

      {/* ── Section header ───────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 mb-4">
        <div className="flex items-center gap-2">
          <div className="w-1 h-5 rounded-full bg-gradient-to-b from-indigo-500 to-purple-600" />
          <MessageCircle size={15} className="text-indigo-400" />
          <h3 className="text-sm font-bold text-slate-200">Conversation Memory</h3>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-400 border border-indigo-500/20">
            {turns.length} turn{turns.length > 1 ? "s" : ""}
          </span>
        </div>
        <div className="flex-1 h-px bg-white/[0.04]" />

        {/* Session context summary */}
        {currentContext && (
          <span className="text-[11px] text-slate-600 hidden md:block">
            {formatContextSummary(currentContext)}
          </span>
        )}

        {/* Clear session */}
        <button
          onClick={handleClear}
          className="flex items-center gap-1.5 text-[11px] text-slate-600 hover:text-red-400 transition-colors px-2.5 py-1.5 rounded-xl border border-white/[0.05] hover:border-red-500/20 hover:bg-red-500/5"
        >
          <X size={11} />
          Clear session
        </button>
      </div>

      {/* ── Conversation context banner ──────────────────────────────────────── */}
      {currentContext && (
        <div className="mb-4 flex items-center gap-3 px-4 py-3 rounded-xl border border-indigo-500/15 bg-indigo-500/[0.04]">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/15 border border-indigo-500/20 flex items-center justify-center flex-shrink-0">
            <Brain size={14} className="text-indigo-400" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Active Session Context</p>
            <p className="text-xs text-slate-300 mt-0.5">{formatContextSummary(currentContext)}</p>
          </div>
          {/* Active filter chips */}
          {(currentContext.activeFilters.channels.length > 0 ||
            currentContext.activeFilters.campaignTypes.length > 0) && (
            <div className="flex gap-1.5">
              {[
                ...currentContext.activeFilters.channels,
                ...currentContext.activeFilters.campaignTypes,
              ].map((f) => (
                <span
                  key={f}
                  className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                >
                  {f}
                </span>
              ))}
            </div>
          )}
          <Sparkles size={14} className="text-indigo-400/50 flex-shrink-0" />
        </div>
      )}

      {/* ── How to use tip (shown only when 1 turn) ─────────────────────────── */}
      {turns.length === 1 && (
        <div className="mb-4 px-4 py-3 rounded-xl border border-amber-500/15 bg-amber-500/[0.04] flex items-start gap-2.5">
          <Sparkles size={13} className="text-amber-400 flex-shrink-0 mt-0.5" />
          <div className="text-xs text-amber-300/80 leading-relaxed">
            <strong className="text-amber-300">Tip:</strong> Try follow-up queries like{" "}
            <em>"now filter only YouTube"</em>, <em>"show ROI instead"</em>, or{" "}
            <em>"make it a pie chart"</em> — the AI will remember your context!
          </div>
        </div>
      )}

      {/* ── Turn list with connectors ────────────────────────────────────────── */}
      <div className="space-y-1.5">
        {turns.map((turn, i) => (
          <React.Fragment key={turn.id}>
            <TurnCard
              turn={turn}
              isLast={i === turns.length - 1}
              onRerun={onRerun}
            />
            {i < turns.length - 1 && (
              <TurnConnector fromTurn={turn} toTurn={turns[i + 1]} />
            )}
          </React.Fragment>
        ))}
      </div>

      {/* ── Example follow-up queries ────────────────────────────────────────── */}
      {turns.length > 0 && currentContext && (
        <div className="mt-4 p-4 rounded-xl border border-white/[0.05] bg-white/[0.015]">
          <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
            <Sparkles size={10} className="text-amber-400" />
            Suggested follow-up queries
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {[
              "Now filter only YouTube campaigns",
              "Show ROI instead",
              "Make it a pie chart",
              "Show by campaign type",
              "Switch to quarterly view",
              "Average instead of total",
              "Add LinkedIn filter",
              "Clear filters",
            ].map((q) => (
              <button
                key={q}
                onClick={() => onRerun(q)}
                className="flex items-center gap-2 px-3 py-2 rounded-xl border border-white/[0.06] bg-white/[0.02] hover:bg-indigo-500/8 hover:border-indigo-500/20 text-left transition-all group"
              >
                <ArrowRight size={10} className="text-slate-600 group-hover:text-indigo-400 flex-shrink-0 transition-colors" />
                <span className="text-xs text-slate-500 group-hover:text-slate-300 transition-colors">{q}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
