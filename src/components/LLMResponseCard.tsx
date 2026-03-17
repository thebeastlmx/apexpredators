/**
 * LLMResponseCard.tsx
 * Shows the raw LLM JSON response the system received, and highlights
 * which chart-selection rule was triggered.
 */
import React, { useState } from "react";
import { Bot, ChevronDown, ChevronUp, Copy, Check, Cpu, Braces } from "lucide-react";
import { QueryResult, CHART_RULES } from "../utils/queryEngine";

interface Props {
  result: QueryResult;
  queryText: string;
}

const CHART_TYPE_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  line:    { bg: "bg-indigo-500/15",  text: "text-indigo-400",  border: "border-indigo-500/30" },
  bar:     { bg: "bg-violet-500/15",  text: "text-violet-400",  border: "border-violet-500/30" },
  pie:     { bg: "bg-pink-500/15",    text: "text-pink-400",    border: "border-pink-500/30"   },
  scatter: { bg: "bg-amber-500/15",   text: "text-amber-400",   border: "border-amber-500/30"  },
  area:    { bg: "bg-cyan-500/15",    text: "text-cyan-400",    border: "border-cyan-500/30"   },
  table:   { bg: "bg-gray-500/15",    text: "text-gray-400",    border: "border-gray-500/30"   },
};

const CHART_EMOJIS: Record<string, string> = {
  line: "📈", bar: "📊", pie: "🥧", scatter: "✦", area: "🌊", table: "🗂️",
};

function JsonToken({ keyName, value }: { keyName: string; value: string }) {
  const isLong = value.length > 60;
  return (
    <div className={`flex ${isLong ? "flex-col gap-1" : "items-start gap-2"} py-1.5 border-b border-gray-800/60 last:border-0`}>
      <span className="text-pink-400 font-mono text-xs flex-shrink-0 min-w-[120px]">
        &quot;{keyName}&quot;:
      </span>
      <span className={`text-green-300 font-mono text-xs break-all ${isLong ? "pl-4" : ""}`}>
        &quot;{value}&quot;
      </span>
    </div>
  );
}

export const LLMResponseCard: React.FC<Props> = ({ result, queryText }) => {
  const [expanded, setExpanded] = useState(true);
  const [showRules, setShowRules] = useState(false);
  const [copied, setCopied] = useState(false);

  const { llmJson, ruleId, reasoning } = result;
  const matchedRule = CHART_RULES.find((r) => r.id === ruleId);
  const colors = CHART_TYPE_COLORS[llmJson.chart_type] ?? CHART_TYPE_COLORS.bar;

  const jsonString = JSON.stringify(llmJson, null, 2);

  const handleCopy = () => {
    navigator.clipboard.writeText(jsonString);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="bg-gray-900/70 border border-gray-700/50 rounded-2xl overflow-hidden">
      {/* ── Header ── */}
      <button
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between px-5 py-4 hover:bg-gray-800/30 transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500/20 to-purple-500/20 border border-indigo-500/20 flex items-center justify-center flex-shrink-0">
            <Cpu size={15} className="text-indigo-400" />
          </div>
          <div className="text-left">
            <p className="text-sm font-semibold text-gray-200">LLM Response JSON</p>
            <p className="text-xs text-gray-500 mt-0.5 truncate max-w-xs">
              Query: &ldquo;{queryText.length > 50 ? queryText.slice(0, 50) + "…" : queryText}&rdquo;
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${colors.bg} ${colors.text} ${colors.border} flex items-center gap-1.5`}>
            <span>{CHART_EMOJIS[llmJson.chart_type] ?? "📊"}</span>
            {llmJson.chart_type}
          </span>
          {expanded ? <ChevronUp size={16} className="text-gray-500" /> : <ChevronDown size={16} className="text-gray-500" />}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-gray-800/60">
          {/* ── Chart Rule Trigger Banner ── */}
          {matchedRule && (
            <div
              className="mx-4 mt-4 rounded-xl p-3.5 border flex items-start gap-3"
              style={{
                backgroundColor: `${matchedRule.color}12`,
                borderColor: `${matchedRule.color}30`,
              }}
            >
              <span className="text-2xl flex-shrink-0 mt-0.5">{matchedRule.emoji}</span>
              <div>
                <p className="text-sm font-semibold" style={{ color: matchedRule.color }}>
                  Rule Triggered: {matchedRule.label}
                </p>
                <p className="text-xs text-gray-400 mt-1 leading-relaxed">
                  {reasoning}
                </p>
              </div>
            </div>
          )}

          {/* ── JSON Display ── */}
          <div className="mx-4 mt-4 rounded-xl border border-gray-700/50 overflow-hidden bg-gray-950/60">
            <div className="flex items-center justify-between px-4 py-2.5 bg-gray-800/50 border-b border-gray-700/50">
              <div className="flex items-center gap-2">
                <Braces size={13} className="text-gray-500" />
                <span className="text-xs text-gray-400 font-medium">LLM JSON Output</span>
              </div>
              <button
                onClick={handleCopy}
                className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-300 transition-colors px-2 py-1 rounded-lg hover:bg-gray-700/50"
              >
                {copied
                  ? <><Check size={11} className="text-green-400" /> Copied!</>
                  : <><Copy size={11} /> Copy JSON</>}
              </button>
            </div>

            {/* Formatted key/value view */}
            <div className="px-4 py-3 space-y-0">
              <JsonToken keyName="pandas_query" value={llmJson.pandas_query.split("\n")[0] + "…"} />
              <JsonToken keyName="chart_type" value={llmJson.chart_type} />
              <JsonToken keyName="x" value={llmJson.x} />
              <JsonToken keyName="y" value={llmJson.y} />
              <JsonToken keyName="insight" value={llmJson.insight.slice(0, 80) + "…"} />
            </div>

            {/* Raw JSON pre block */}
            <details className="border-t border-gray-700/40">
              <summary className="px-4 py-2 text-xs text-gray-600 hover:text-gray-400 cursor-pointer transition-colors select-none">
                View full JSON →
              </summary>
              <pre className="px-4 pb-4 text-xs text-green-400 font-mono overflow-x-auto leading-relaxed whitespace-pre-wrap">
                {jsonString}
              </pre>
            </details>
          </div>

          {/* ── All Rules Reference ── */}
          <div className="mx-4 mt-3 mb-4">
            <button
              onClick={() => setShowRules((v) => !v)}
              className="flex items-center gap-2 text-xs text-gray-500 hover:text-gray-300 transition-colors py-1"
            >
              <Bot size={12} />
              {showRules ? "Hide" : "Show"} all chart-selection rules
              {showRules ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            </button>

            {showRules && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {CHART_RULES.map((rule) => {
                  const active = rule.id === ruleId;
                  return (
                    <div
                      key={rule.id}
                      className={`rounded-xl p-3 border transition-all ${
                        active
                          ? "ring-1"
                          : "opacity-50"
                      }`}
                      style={
                        active
                          ? {
                              backgroundColor: `${rule.color}15`,
                              borderColor: `${rule.color}40`,
                            }
                          : { backgroundColor: "#1f2937", borderColor: "#374151" }
                      }
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-lg">{rule.emoji}</span>
                        <div>
                          <p
                            className="text-xs font-semibold"
                            style={{ color: active ? rule.color : "#9ca3af" }}
                          >
                            {rule.label}
                          </p>
                          <span
                            className="text-xs font-mono px-1.5 py-0.5 rounded"
                            style={
                              active
                                ? { backgroundColor: `${rule.color}20`, color: rule.color }
                                : { backgroundColor: "#374151", color: "#6b7280" }
                            }
                          >
                            → {rule.chartType}
                          </span>
                        </div>
                        {active && (
                          <span className="ml-auto text-xs font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: `${rule.color}25`, color: rule.color }}>
                            ✓ Active
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 leading-relaxed mt-1.5">
                        {rule.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
