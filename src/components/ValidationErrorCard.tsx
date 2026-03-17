/**
 * ValidationErrorCard.tsx
 * Shown when the validator blocks a query or an execution error occurs.
 */
import React from "react";
import { ShieldX, AlertTriangle, Lightbulb, ArrowRight } from "lucide-react";
import { ValidationResult } from "../utils/queryEngine";

interface Props {
  validation: ValidationResult;
  errorType?: "validation" | "execution" | "empty_result";
  onSuggestion: (q: string) => void;
}

const ERROR_CONFIG = {
  validation:    { icon: <ShieldX size={20} className="text-red-400" />,      border: "border-red-500/20",    bg: "bg-red-500/[0.06]",    badge: "bg-red-500/15 text-red-400 border-red-500/25"    },
  execution:     { icon: <AlertTriangle size={20} className="text-amber-400" />, border: "border-amber-500/20", bg: "bg-amber-500/[0.06]", badge: "bg-amber-500/15 text-amber-400 border-amber-500/25" },
  empty_result:  { icon: <AlertTriangle size={20} className="text-blue-400" />,  border: "border-blue-500/20",  bg: "bg-blue-500/[0.06]",  badge: "bg-blue-500/15 text-blue-400 border-blue-500/25"   },
};

const ERROR_TITLES = {
  validation:   "Query Blocked — Field Not Found",
  execution:    "Execution Error",
  empty_result: "No Data Returned",
};

export const ValidationErrorCard: React.FC<Props> = ({ validation, errorType = "validation", onSuggestion }) => {
  const cfg = ERROR_CONFIG[errorType];

  return (
    <div className={`rounded-2xl border ${cfg.border} ${cfg.bg} overflow-hidden animate-fade-up`}>

      {/* ── Header ── */}
      <div className="flex items-start gap-4 p-5 border-b border-white/[0.04]">
        <div className="w-10 h-10 rounded-xl bg-white/[0.04] border border-white/[0.07] flex items-center justify-center flex-shrink-0">
          {cfg.icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${cfg.badge}`}>
              {errorType.replace("_", " ").toUpperCase()}
            </span>
            <h3 className="text-sm font-bold text-slate-200">{ERROR_TITLES[errorType]}</h3>
          </div>
          {/* Verbatim message from validator */}
          <p className="text-sm text-slate-400 leading-relaxed whitespace-pre-line">
            {validation.message}
          </p>
          <p className="text-[11px] text-slate-600 mt-2">
            Query: <span className="text-slate-500 italic">"{validation.originalQuery}"</span>
          </p>
        </div>
      </div>

      {/* ── What to do instead ── */}
      {validation.suggestedQueries.length > 0 && (
        <div className="p-5 border-b border-white/[0.04]">
          <div className="flex items-center gap-2 mb-3">
            <Lightbulb size={13} className="text-amber-400" />
            <p className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Try these instead</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {validation.suggestedQueries.map((q, i) => (
              <button
                key={i}
                onClick={() => onSuggestion(q)}
                className="group flex items-center gap-2.5 p-3 rounded-xl border border-white/[0.07] hover:border-indigo-500/30 bg-white/[0.02] hover:bg-indigo-500/[0.06] text-left transition-all duration-200"
              >
                <ArrowRight size={12} className="text-indigo-400 flex-shrink-0 group-hover:translate-x-0.5 transition-transform" />
                <span className="text-xs text-slate-400 group-hover:text-slate-200 transition-colors leading-snug">
                  {q}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Available fields reference ── */}
      {(validation.availableMetrics.length > 0 || validation.availableDimensions.length > 0) && (
        <div className="p-5">
          <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-wider mb-3">
            Available Fields in Dataset
          </p>
          <div className="grid grid-cols-2 gap-4">
            {validation.availableMetrics.length > 0 && (
              <div>
                <p className="text-[10px] font-semibold text-emerald-500 mb-2">📊 Metrics</p>
                <div className="flex flex-wrap gap-1.5">
                  {validation.availableMetrics.map((m) => (
                    <span
                      key={m}
                      className="text-[10px] px-2 py-0.5 rounded-full border bg-emerald-500/10 text-emerald-400 border-emerald-500/20 font-mono"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {validation.availableDimensions.length > 0 && (
              <div>
                <p className="text-[10px] font-semibold text-indigo-400 mb-2">🏷️ Dimensions</p>
                <div className="flex flex-wrap gap-1.5">
                  {validation.availableDimensions.map((d) => (
                    <span
                      key={d}
                      className="text-[10px] px-2 py-0.5 rounded-full border bg-indigo-500/10 text-indigo-400 border-indigo-500/20 font-mono"
                    >
                      {d}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
