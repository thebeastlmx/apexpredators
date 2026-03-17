/**
 * ComplexQueryBadge.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Shown above the chart when a complex multi-intent query was processed.
 * Displays each parsed intent as a colour-coded pill and a collapsible
 * pandas code panel.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import React, { useState } from "react";
import { ChevronDown, ChevronUp, Cpu, Clock, Filter, Star, ArrowUpDown, Layers, Copy, Check } from "lucide-react";
import { ParsedComplexQuery } from "../utils/complexQueryParser";

interface Props {
  parsed: ParsedComplexQuery;
  topPerformer?: { label: string; value: number; seriesKey: string } | null;
}

// ── Intent pill metadata ──────────────────────────────────────────────────────
const INTENT_CONFIG: Record<string, { icon: React.ReactNode; color: string; bg: string; border: string }> = {
  "📊": { icon: <Layers size={11} />,      color: "#6366f1", bg: "rgba(99,102,241,0.1)",   border: "rgba(99,102,241,0.3)"  },
  "🗂️": { icon: <Layers size={11} />,      color: "#8b5cf6", bg: "rgba(139,92,246,0.1)",  border: "rgba(139,92,246,0.3)" },
  "⏱":  { icon: <Clock size={11} />,       color: "#06b6d4", bg: "rgba(6,182,212,0.1)",   border: "rgba(6,182,212,0.3)"  },
  "📅": { icon: <Filter size={11} />,      color: "#f59e0b", bg: "rgba(245,158,11,0.1)",  border: "rgba(245,158,11,0.3)" },
  "🔀": { icon: <ArrowUpDown size={11} />, color: "#ec4899", bg: "rgba(236,72,153,0.1)",  border: "rgba(236,72,153,0.3)" },
  "⭐": { icon: <Star size={11} />,        color: "#10b981", bg: "rgba(16,185,129,0.1)",  border: "rgba(16,185,129,0.3)" },
  "🏆": { icon: <Star size={11} />,        color: "#f97316", bg: "rgba(249,115,22,0.1)",  border: "rgba(249,115,22,0.3)" },
};

function IntentPill({ label }: { label: string }) {
  const emoji  = label.slice(0, 2).trim();
  const text   = label.slice(2).trim();
  const config = INTENT_CONFIG[emoji] ?? {
    icon: null, color: "#6b7280", bg: "rgba(107,114,128,0.1)", border: "rgba(107,114,128,0.3)",
  };

  // Split on ":" to colour the key vs value differently
  const [key, ...rest] = text.split(":");
  const value = rest.join(":").trim();

  return (
    <div
      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-medium border flex-shrink-0"
      style={{ color: config.color, backgroundColor: config.bg, borderColor: config.border }}
    >
      <span className="opacity-70">{config.icon}</span>
      <span className="text-white/50 font-normal">{key}:</span>
      <span
        className="font-semibold"
        dangerouslySetInnerHTML={{
          __html: value.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>'),
        }}
      />
    </div>
  );
}

// ── Formatted value helper ────────────────────────────────────────────────────
function fmtValue(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000)     return `$${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString(undefined, { maximumFractionDigits: 1 });
}

// ── Main component ────────────────────────────────────────────────────────────
export const ComplexQueryBadge: React.FC<Props> = ({ parsed, topPerformer }) => {
  const [showCode, setShowCode] = useState(false);
  const [copied,   setCopied]   = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(parsed.pandasQuery);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const intentCount = parsed.parsedIntents.length;

  return (
    <div
      className="rounded-2xl border overflow-hidden mb-0"
      style={{
        background: "linear-gradient(135deg, rgba(99,102,241,0.06) 0%, rgba(139,92,246,0.04) 100%)",
        borderColor: "rgba(99,102,241,0.2)",
        boxShadow: "0 0 30px rgba(99,102,241,0.06)",
      }}
    >
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: "rgba(99,102,241,0.15)" }}>
        <div className="flex items-center gap-2.5">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ background: "rgba(99,102,241,0.15)", border: "1px solid rgba(99,102,241,0.3)" }}
          >
            <Cpu size={14} style={{ color: "#818cf8" }} />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-200">Complex Multi-Intent Query Parsed</p>
            <p className="text-[10px] text-slate-500">
              {intentCount} signals detected &amp; resolved simultaneously
            </p>
          </div>
        </div>

        {/* Signal count badge */}
        <div
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold"
          style={{ background: "rgba(99,102,241,0.15)", color: "#818cf8", border: "1px solid rgba(99,102,241,0.3)" }}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
          {intentCount} intents
        </div>
      </div>

      {/* ── Intent pills row ────────────────────────────────────────────────── */}
      <div className="px-4 py-3 flex flex-wrap gap-2">
        {parsed.parsedIntents.map((intent, i) => (
          <IntentPill key={i} label={intent} />
        ))}
      </div>

      {/* ── Highlight annotation ─────────────────────────────────────────────── */}
      {parsed.highlightIntent.active && topPerformer && (
        <div
          className="mx-4 mb-3 px-4 py-3 rounded-xl border flex items-center gap-3"
          style={{
            background: "rgba(16,185,129,0.06)",
            borderColor: "rgba(16,185,129,0.2)",
          }}
        >
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ background: "rgba(16,185,129,0.15)", border: "1px solid rgba(16,185,129,0.3)" }}
          >
            <Star size={15} style={{ color: "#34d399" }} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-emerald-300">
              ⭐ Top Performer Identified
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              <span className="text-white font-semibold">{topPerformer.seriesKey.replace(/_/g, " ")}</span>
              {" "}peaks in{" "}
              <span className="text-emerald-300 font-semibold">{topPerformer.label}</span>
              {" "}with{" "}
              <span className="text-white font-semibold font-mono">{fmtValue(topPerformer.value)}</span>
            </p>
          </div>
          <div
            className="flex-shrink-0 px-2.5 py-1 rounded-full text-[10px] font-bold"
            style={{ background: "rgba(16,185,129,0.15)", color: "#34d399", border: "1px solid rgba(16,185,129,0.3)" }}
          >
            HIGHLIGHTED
          </div>
        </div>
      )}

      {/* ── Time range badge ─────────────────────────────────────────────────── */}
      {parsed.timeRange.type !== "none" && (
        <div className="px-4 pb-3 flex items-center gap-2">
          <div
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-medium border"
            style={{ color: "#fbbf24", background: "rgba(245,158,11,0.08)", borderColor: "rgba(245,158,11,0.25)" }}
          >
            <Filter size={10} />
            <span>Time filter active:</span>
            <span className="font-bold">{parsed.timeRange.label}</span>
            {parsed.timeRange.months?.length && (
              <span className="text-amber-600">
                (months: {parsed.timeRange.months.join(", ")})
              </span>
            )}
          </div>
          {parsed.secondaryBreakdown.active && (
            <div
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-medium border"
              style={{ color: "#f472b6", background: "rgba(236,72,153,0.08)", borderColor: "rgba(236,72,153,0.25)" }}
            >
              <Layers size={10} />
              <span>Breakdown:</span>
              <span className="font-bold">{parsed.secondaryBreakdown.label}</span>
            </div>
          )}
        </div>
      )}

      {/* ── Pandas code toggle ───────────────────────────────────────────────── */}
      <div className="border-t" style={{ borderColor: "rgba(99,102,241,0.1)" }}>
        <button
          onClick={() => setShowCode((v) => !v)}
          className="w-full flex items-center justify-between px-4 py-2.5 text-[11px] text-slate-500 hover:text-slate-300 transition-colors hover:bg-white/[0.02]"
        >
          <div className="flex items-center gap-2">
            <span className="text-indigo-400 font-mono text-[10px] font-bold">PY</span>
            <span>View generated pandas query ({parsed.pandasQuery.split("\n").length} lines)</span>
          </div>
          {showCode ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>

        {showCode && (
          <div className="border-t" style={{ borderColor: "rgba(99,102,241,0.1)" }}>
            {/* Toolbar */}
            <div className="flex items-center justify-between px-4 py-2 bg-white/[0.02]">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-red-500/50" />
                <span className="w-2 h-2 rounded-full bg-yellow-500/50" />
                <span className="w-2 h-2 rounded-full bg-green-500/50" />
                <span className="text-[10px] text-slate-600 ml-1 font-mono">complex_query.py</span>
              </div>
              <button
                onClick={handleCopy}
                className="flex items-center gap-1.5 text-[11px] text-slate-500 hover:text-slate-300 transition-colors px-2 py-1 rounded-lg hover:bg-white/[0.05]"
              >
                {copied
                  ? <><Check size={10} className="text-emerald-400" /><span className="text-emerald-400">Copied!</span></>
                  : <><Copy size={10} /><span>Copy</span></>
                }
              </button>
            </div>
            {/* Code */}
            <pre className="px-4 py-4 text-[11px] text-emerald-400 font-mono overflow-x-auto leading-relaxed whitespace-pre max-h-64">
              {parsed.pandasQuery}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
};
