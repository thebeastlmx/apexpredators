/**
 * InsightsSection.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Bottom section: full-width rich insights panel with three sub-panels:
 *   Left  — AI Narrative insight (sentence-by-sentence with icons)
 *   Center — Live data statistics (top/bottom performers, spread)
 *   Right  — Pandas code block + query description
 * ─────────────────────────────────────────────────────────────────────────────
 */
import React, { useState } from "react";
import {
  Lightbulb, Code2, Copy, Check, ChevronDown, ChevronUp,
  TrendingUp, TrendingDown, BarChart2, AlertTriangle, Zap, BookOpen,
} from "lucide-react";
import { QueryResult } from "../utils/queryEngine";

interface Props { result: QueryResult | null }

// ── HTML renderer for **bold** markdown ──────────────────────────────────────
function InlineMarkdown({ text, className = "" }: { text: string; className?: string }) {
  const html = text.replace(/\*\*(.*?)\*\*/g, '<strong class="text-white font-semibold">$1</strong>');
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

// ── Split insight into narrative + live-stats sections ────────────────────────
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

// ── Sentence icons ─────────────────────────────────────────────────────────────
const SENTENCE_ICONS = [
  <Lightbulb  key="0" size={14} className="text-amber-400  flex-shrink-0 mt-0.5" />,
  <TrendingUp key="1" size={14} className="text-indigo-400 flex-shrink-0 mt-0.5" />,
  <BarChart2  key="2" size={14} className="text-purple-400 flex-shrink-0 mt-0.5" />,
  <Zap        key="3" size={14} className="text-emerald-400 flex-shrink-0 mt-0.5" />,
];

// ── Stat-line renderer ────────────────────────────────────────────────────────
function StatLine({ line }: { line: string }) {
  const isDown = line.includes("lowest") || line.includes("📉") || line.includes("⚠️");
  const isUp   = line.includes("top") || line.includes("📈") || line.includes("⚡");
  const Icon   = isUp ? TrendingUp : isDown ? TrendingDown : BarChart2;
  const color  = isUp ? "text-emerald-400" : isDown ? "text-rose-400" : "text-blue-400";

  const emoji = line.slice(0, 2);
  const rest  = line.slice(2);

  return (
    <div className="flex items-start gap-2.5 py-2.5 border-b border-white/[0.04] last:border-0">
      <span className="text-base flex-shrink-0 leading-5">{emoji}</span>
      <div className="flex-1 min-w-0">
        <InlineMarkdown text={rest} className="text-xs text-slate-400 leading-relaxed" />
      </div>
      <Icon size={12} className={`${color} flex-shrink-0 mt-1`} />
    </div>
  );
}

// ── Code block ────────────────────────────────────────────────────────────────
function CodeBlock({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="code-block overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.05] bg-white/[0.02]">
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500/50" />
            <span className="w-2.5 h-2.5 rounded-full bg-yellow-500/50" />
            <span className="w-2.5 h-2.5 rounded-full bg-green-500/50" />
          </div>
          <span className="text-[10px] text-slate-600 ml-1 font-mono">pandas_query.py</span>
        </div>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 text-[11px] text-slate-600 hover:text-slate-300 transition-colors px-2 py-1 rounded-lg hover:bg-white/[0.05]"
        >
          {copied
            ? <><Check size={10} className="text-emerald-400" /><span className="text-emerald-400">Copied!</span></>
            : <><Copy size={10} /><span>Copy</span></>
          }
        </button>
      </div>
      {/* Code */}
      <pre className="px-4 py-4 text-[11px] text-emerald-400 font-mono overflow-x-auto leading-relaxed whitespace-pre max-h-52">
        {code}
      </pre>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export const InsightsSection: React.FC<Props> = ({ result }) => {
  const [showCode, setShowCode] = useState(false);

  if (!result) return null;

  const { narrative, stats } = splitInsight(result.insight);

  return (
    <div className="w-full animate-fade-up">
      {/* Section header */}
      <div className="flex items-center gap-3 mb-4">
        <div className="flex items-center gap-2">
          <div className="w-1 h-5 rounded-full bg-gradient-to-b from-indigo-500 to-purple-600" />
          <Lightbulb size={16} className="text-amber-400" />
          <h3 className="text-sm font-bold text-slate-200">AI-Generated Insights</h3>
        </div>
        <div className="flex-1 h-px bg-white/[0.04]" />
        <span className="text-[11px] text-slate-600">Powered by LLM analysis + live data</span>
      </div>

      {/* Three-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

        {/* ── Left: AI Narrative ─────────────────────────────────────────── */}
        <div className="section-card p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/20 flex items-center justify-center">
              <Lightbulb size={14} className="text-amber-400" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-300">AI Narrative</p>
              <p className="text-[10px] text-slate-600">Chart selection reasoning</p>
            </div>
          </div>

          <div className="space-y-3">
            {narrative.map((sentence, i) => (
              <div key={i} className="flex items-start gap-2.5">
                {SENTENCE_ICONS[i] ?? <AlertTriangle size={14} className="text-slate-600 flex-shrink-0 mt-0.5" />}
                <p className="text-sm text-slate-400 leading-relaxed">
                  <InlineMarkdown text={sentence} />
                </p>
              </div>
            ))}
          </div>

          {/* Multi-intent breakdown removed — complexQuery field no longer on QueryResult */}

          {/* Query description */}
          <div className="mt-4 pt-4 border-t border-white/[0.04]">
            <div className="flex items-center gap-1.5 mb-2">
              <BookOpen size={11} className="text-slate-600" />
              <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-wider">Query Summary</p>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              <InlineMarkdown text={result.description} />
            </p>
          </div>
        </div>

        {/* ── Center: Live stats ─────────────────────────────────────────── */}
        <div className="section-card p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/20 flex items-center justify-center">
              <BarChart2 size={14} className="text-emerald-400" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-300">Live Data Statistics</p>
              <p className="text-[10px] text-slate-600">From current query results</p>
            </div>
          </div>

          {stats.length > 0 ? (
            <div>
              {stats.map((line, i) => <StatLine key={i} line={line} />)}
            </div>
          ) : (
            <div className="text-xs text-slate-600 italic py-4 text-center">
              No statistics available for this query type.
            </div>
          )}

          {/* Mini data summary */}
          <div className="mt-4 pt-3 border-t border-white/[0.04] grid grid-cols-2 gap-2">
            {[
              { label: "Data Points",  value: String(result.data.length),  color: "text-indigo-400"  },
              { label: "Rule Applied", value: result.ruleLabel.split(" ")[0], color: "text-purple-400" },
            ].map((s) => (
              <div key={s.label} className="bg-white/[0.03] rounded-xl p-2.5 text-center border border-white/[0.04]">
                <p className={`text-sm font-bold font-mono ${s.color}`}>{s.value}</p>
                <p className="text-[10px] text-slate-600 mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
        </div>

        {/* ── Right: Pandas code ─────────────────────────────────────────── */}
        <div className="section-card p-5 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/20 flex items-center justify-center">
              <Code2 size={14} className="text-emerald-400" />
            </div>
            <div className="flex-1">
              <p className="text-xs font-semibold text-slate-300">Equivalent Pandas Query</p>
              <p className="text-[10px] text-slate-600">Auto-generated Python code</p>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/20">
              Python
            </span>
          </div>

          {/* LLM JSON mini preview */}
          <div className="bg-white/[0.02] border border-white/[0.05] rounded-xl p-3 space-y-1.5">
            <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-wider mb-2">LLM Response JSON</p>
            {[
              { k: "chart_type", v: result.llmJson.chart_type },
              { k: "x",          v: result.llmJson.x },
              { k: "y",          v: result.llmJson.y },
            ].map(({ k, v }) => (
              <div key={k} className="flex items-center gap-2 text-[11px] font-mono">
                <span className="text-pink-400/80">"{k}":</span>
                <span className="text-emerald-400/80 truncate">"{v}"</span>
              </div>
            ))}
          </div>

          {/* Toggle pandas code */}
          <button
            onClick={() => setShowCode((v) => !v)}
            className="flex items-center justify-between w-full text-xs text-slate-500 hover:text-slate-300 transition-colors py-1"
          >
            <div className="flex items-center gap-1.5">
              <Code2 size={12} className="text-emerald-500" />
              <span className="font-medium">View pandas code</span>
            </div>
            {showCode ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>

          {showCode && <CodeBlock code={result.rawQuery} />}
        </div>

      </div>
    </div>
  );
};
