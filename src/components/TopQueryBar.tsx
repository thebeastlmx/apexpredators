/**
 * TopQueryBar.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Full-width sticky top section containing:
 *   • Brand logo + title
 *   • Natural language query input (large, prominent)
 *   • Quick-query suggestion pills (grouped by rule)
 *   • Dataset info badge
 * ─────────────────────────────────────────────────────────────────────────────
 */
import React, { useRef, useEffect } from "react";
import {
  BarChart2, Send, Sparkles, Database, X, Zap, Loader2,
} from "lucide-react";
import { EXAMPLE_QUERIES } from "../data/exampleQueries";

// ── Quick-query pills derived from the 10 example queries ────────────────────
const QUICK_QUERIES = EXAMPLE_QUERIES.map((q) => ({
  label: q.shortLabel,
  query: q.query,
  emoji: q.emoji,
  color: q.color,
}));

interface Props {
  query: string;
  loading: boolean;
  dataLabel: string;
  hasError?: boolean;
  onQueryChange: (q: string) => void;
  onSubmit: () => void;
  onSuggestion: (q: string) => void;
}

export const TopQueryBar: React.FC<Props> = ({
  query, loading, dataLabel, hasError = false, onQueryChange, onSubmit, onSuggestion,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  // Focus on mount
  useEffect(() => { inputRef.current?.focus(); }, []);

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); onSubmit(); }
  };

  return (
    <div className="query-bar w-full px-4 py-4 lg:px-6 flex flex-col gap-4">

      {/* ── Row 1: Brand + input + button ──────────────────────────────────── */}
      <div className="flex items-center gap-4">

        {/* Logo */}
        <div className="hidden lg:flex items-center gap-3 flex-shrink-0">
          <div className="relative">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/30">
              <BarChart2 size={18} className="text-white" />
            </div>
            <div className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-[#07080d] flex items-center justify-center">
              <div className="w-1.5 h-1.5 rounded-full bg-white" />
            </div>
          </div>
          <div>
            <h1 className="text-base font-bold text-white leading-none tracking-tight">ConvoBI X</h1>
            <p className="text-[10px] text-slate-600 leading-none mt-0.5">Neural BI Copilot</p>
          </div>
        </div>

        {/* Divider */}
        <div className="hidden lg:block w-px h-8 bg-white/[0.06]" />

        {/* ── Query input ─────────────────────────────────────────────────── */}
        <div className="flex-1 relative group">
          {/* Sparkle icon left */}
          <div className="absolute left-4 top-1/2 -translate-y-1/2 flex items-center gap-2 pointer-events-none z-10">
            <Sparkles
              size={16}
              className={`transition-colors duration-300 ${
                loading ? "text-indigo-400 animate-pulse" : "text-slate-600 group-focus-within:text-indigo-400"
              }`}
            />
          </div>

          <input
            ref={inputRef}
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={handleKey}
            placeholder='Ask a business question… e.g. "Show monthly revenue trend by channel"'
            disabled={loading}
            className={`
              query-input w-full bg-white/[0.04]
              rounded-2xl pl-11 pr-14 py-3.5
              text-[15px] font-medium text-slate-100 placeholder-slate-600
              focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed
              transition-all duration-200
              ${hasError
                ? "border border-red-500/50 focus:border-red-400/70 bg-red-500/[0.03]"
                : "border border-white/[0.08] focus:border-indigo-500/50 focus:bg-white/[0.055]"
              }
            `}
          />

          {/* Clear button */}
          {query && !loading && (
            <button
              onClick={() => { onQueryChange(""); inputRef.current?.focus(); }}
              className="absolute right-14 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-600 hover:text-slate-400 transition-colors z-10"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* ── Submit button ────────────────────────────────────────────────── */}
        <button
          onClick={onSubmit}
          disabled={loading || !query.trim()}
          className="
            flex-shrink-0 flex items-center gap-2.5 px-5 py-3.5
            bg-gradient-to-r from-indigo-600 to-purple-600
            hover:from-indigo-500 hover:to-purple-500
            disabled:from-slate-700 disabled:to-slate-700 disabled:cursor-not-allowed
            text-white font-semibold text-sm rounded-2xl
            shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/30
            transition-all duration-200 hover:-translate-y-px active:translate-y-0
            border border-indigo-500/20
          "
        >
          {loading
            ? (<><Loader2 size={15} className="animate-spin" /><span>Analyzing…</span></>)
            : (<><Send size={15} /><span>Deploy</span></>)
          }
        </button>

        {/* Dataset badge */}
        <div className="hidden xl:flex items-center gap-2 bg-white/[0.03] border border-white/[0.06] rounded-xl px-3.5 py-2.5 flex-shrink-0">
          <Database size={13} className="text-indigo-400" />
          <span className="text-[12px] text-slate-400 max-w-[160px] truncate">{dataLabel}</span>
        </div>
      </div>

      {/* ── Row 2: Quick-query pills ────────────────────────────────────────── */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <Zap size={11} className="text-amber-500" />
          <span className="text-[10px] font-semibold text-slate-600 uppercase tracking-wider whitespace-nowrap">Launch:</span>
        </div>
        <div className="flex gap-2 flex-nowrap">
          {QUICK_QUERIES.map((q) => (
            <button
              key={q.query}
              onClick={() => onSuggestion(q.query)}
              disabled={loading}
              className="
                flex items-center gap-1.5 whitespace-nowrap
                text-[11px] font-medium px-3 py-1.5 rounded-full
                bg-white/[0.04] border border-white/[0.07]
                text-slate-400 hover:text-slate-200
                hover:bg-white/[0.07] hover:border-white/[0.12]
                disabled:opacity-40 disabled:cursor-not-allowed
                transition-all duration-150
              "
            >
              <span className={`text-sm ${q.color}`}>{q.emoji}</span>
              {q.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
