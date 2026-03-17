/**
 * InsightPanel.tsx
 * Shows the full AI insight narrative + pandas code block.
 * Insight text comes from the enriched LLM insight (base + live data stats).
 */
import React, { useState } from "react";
import {
  Lightbulb, Code2, ChevronDown, ChevronUp, Copy, Check,
  TrendingUp, AlertTriangle, BarChart2
} from "lucide-react";
import { QueryResult } from "../utils/queryEngine";

interface Props { result: QueryResult }

const SECTION_ICONS: Record<number, React.ReactNode> = {
  0: <TrendingUp size={13} className="text-indigo-400 flex-shrink-0 mt-0.5" />,
  1: <AlertTriangle size={13} className="text-amber-400 flex-shrink-0 mt-0.5" />,
  2: <BarChart2 size={13} className="text-purple-400 flex-shrink-0 mt-0.5" />,
};

// Split insight at double newline: first block = LLM narrative, second = stats
function splitInsight(insight: string): { narrative: string[]; stats: string[] } {
  const [narrativePart = "", statsPart = ""] = insight.split("\n\n");
  const narrative = narrativePart
    .split(". ")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => (s.endsWith(".") ? s : s + "."));
  const stats = statsPart.split("\n").filter(Boolean);
  return { narrative, stats };
}

export const InsightPanel: React.FC<Props> = ({ result }) => {
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(result.rawQuery);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const { narrative, stats } = splitInsight(result.insight);

  return (
    <div className="space-y-4">
      {/* ── AI Insight Narrative ── */}
      <div className="bg-gradient-to-br from-indigo-950/60 to-purple-950/40 border border-indigo-500/20 rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-500/20 flex items-center justify-center">
            <Lightbulb size={15} className="text-indigo-400" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-indigo-300">AI-Generated Insights</h3>
            <p className="text-xs text-indigo-500">Powered by LLM analysis + live data stats</p>
          </div>
        </div>

        {/* Narrative sentences */}
        <div className="space-y-2.5 mb-4">
          {narrative.map((sentence, i) => (
            <div key={i} className="flex items-start gap-2.5">
              {SECTION_ICONS[i] ?? <div className="w-3 h-3 rounded-full bg-indigo-500/30 flex-shrink-0 mt-1.5" />}
              <p
                className="text-sm text-gray-300 leading-relaxed"
                dangerouslySetInnerHTML={{
                  __html: sentence.replace(/\*\*(.*?)\*\*/g, '<strong class="text-white font-semibold">$1</strong>'),
                }}
              />
            </div>
          ))}
        </div>

        {/* Live data stats */}
        {stats.length > 0 && (
          <div className="border-t border-indigo-500/15 pt-3.5 mt-3.5 space-y-2">
            <p className="text-xs text-indigo-500 font-semibold uppercase tracking-wider mb-2.5">
              📊 Live Data Stats
            </p>
            {stats.map((line, i) => {
              const clean = line.replace(/\*\*(.*?)\*\*/g, "$1");
              const emoji = clean.slice(0, 2);
              const rest = line.slice(2).replace(/\*\*(.*?)\*\*/g, '<strong class="text-white font-semibold">$1</strong>');
              return (
                <div key={i} className="flex items-start gap-2">
                  <span className="text-base flex-shrink-0 leading-5">{emoji}</span>
                  <p
                    className="text-sm text-gray-400 leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: rest }}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Query Description ── */}
      <div className="bg-gray-800/40 border border-gray-700/50 rounded-2xl p-4">
        <p className="text-xs text-gray-500 font-semibold uppercase tracking-wider mb-2">Query Description</p>
        <p
          className="text-sm text-gray-400 leading-relaxed"
          dangerouslySetInnerHTML={{
            __html: result.description.replace(/\*\*(.*?)\*\*/g, '<strong class="text-gray-200">$1</strong>'),
          }}
        />
      </div>

      {/* ── Pandas Code ── */}
      <div className="bg-gray-800/40 border border-gray-700/50 rounded-2xl overflow-hidden">
        <button
          onClick={() => setShowCode(!showCode)}
          className="w-full flex items-center justify-between px-4 py-3.5 text-sm text-gray-400 hover:text-gray-200 transition-colors group"
        >
          <div className="flex items-center gap-2.5">
            <Code2 size={15} className="text-green-500" />
            <span className="font-medium">Equivalent Pandas Query</span>
            <span className="text-xs bg-green-500/10 text-green-500 border border-green-500/20 px-2 py-0.5 rounded-full">
              Python
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-gray-600 group-hover:text-gray-400">
            {showCode ? "hide" : "show"}
            {showCode ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </div>
        </button>

        {showCode && (
          <div className="border-t border-gray-700/50 relative">
            <div className="flex items-center justify-between px-4 py-2 bg-gray-900/60 border-b border-gray-700/30">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500/60" />
                <span className="w-2.5 h-2.5 rounded-full bg-yellow-500/60" />
                <span className="w-2.5 h-2.5 rounded-full bg-green-500/60" />
                <span className="text-xs text-gray-600 ml-2">pandas_query.py</span>
              </div>
              <button
                onClick={handleCopy}
                className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-300 transition-colors px-2 py-1 rounded-lg hover:bg-gray-700/50"
              >
                {copied ? <><Check size={11} className="text-green-400" />Copied!</> : <><Copy size={11} />Copy</>}
              </button>
            </div>
            <pre className="p-4 text-xs text-green-400 font-mono overflow-x-auto leading-relaxed bg-gray-950/60 whitespace-pre">
              {result.rawQuery}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
};
