/**
 * MultiSeriesChart.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Renders multi-series (grouped) charts for complex multi-dimensional queries.
 *
 * Supported layouts:
 *   • Grouped Line  — time-series × secondary dimension (e.g. monthly revenue per channel)
 *   • Grouped Bar   — category × secondary dimension (e.g. revenue per channel × campaign type)
 *   • Stacked Bar   — toggle between grouped/stacked mode
 *
 * Also renders:
 *   • Top-performer reference line / annotation
 *   • Series toggle checkboxes (show/hide individual series)
 *   • Data table mode for dense datasets
 * ─────────────────────────────────────────────────────────────────────────────
 */
import React, { useState, useMemo } from "react";
import {
  LineChart, Line,
  BarChart, Bar,
  XAxis, YAxis, CartesianGrid,
  Tooltip, Legend,
  ResponsiveContainer,
  ReferenceLine,
  Cell,
} from "recharts";
import { Eye, EyeOff, BarChart2, TrendingUp, Table2 } from "lucide-react";

// ── Colour palette (12 distinct colours for up to 12 series) ─────────────────
const PALETTE = [
  "#6366f1", "#10b981", "#f59e0b", "#ec4899", "#3b82f6",
  "#8b5cf6", "#ef4444", "#14b8a6", "#f97316", "#84cc16",
  "#a855f7", "#06b6d4",
];

// ── Types ─────────────────────────────────────────────────────────────────────
interface Props {
  chartType: "line" | "bar";
  data: Record<string, unknown>[];
  xKey: string;
  seriesKeys: string[];
  metricLabel: string;
  topPerformer?: { label: string; value: number; seriesKey: string } | null;
}

// ── Value formatter ───────────────────────────────────────────────────────────
function fmt(value: number, metric: string): string {
  if (metric.toLowerCase().includes("roi"))     return `${value.toFixed(1)}%`;
  if (metric.toLowerCase().includes("revenue") ||
      metric.toLowerCase().includes("cost"))    {
    if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
    if (value >= 1_000)     return `$${(value / 1_000).toFixed(1)}K`;
    return `$${Math.round(value).toLocaleString()}`;
  }
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000)     return `${(value / 1_000).toFixed(1)}K`;
  return value.toLocaleString(undefined, { maximumFractionDigits: 1 });
}

// ── Custom multi-series tooltip ───────────────────────────────────────────────
const MultiTooltip: React.FC<{
  active?: boolean;
  payload?: { name: string; value: number; color: string }[];
  label?: string;
  metricLabel: string;
  topPerformer?: { label: string; value: number; seriesKey: string } | null;
}> = ({ active, payload, label, metricLabel, topPerformer }) => {
  if (!active || !payload?.length) return null;

  const sorted = [...payload].sort((a, b) => b.value - a.value);
  const total  = payload.reduce((s, p) => s + (p.value || 0), 0);

  return (
    <div
      className="rounded-xl shadow-2xl text-sm min-w-[200px] overflow-hidden"
      style={{ background: "#0d0e14", border: "1px solid rgba(255,255,255,0.1)" }}
    >
      {/* Header */}
      <div className="px-3 py-2 border-b" style={{ borderColor: "rgba(255,255,255,0.07)" }}>
        <p className="text-[11px] font-bold text-slate-300 uppercase tracking-wide">{label}</p>
        <p className="text-[10px] text-slate-600 mt-0.5">
          Total: <span className="text-slate-400 font-mono">{fmt(total, metricLabel)}</span>
        </p>
      </div>
      {/* Series rows */}
      <div className="px-3 py-2 space-y-1.5">
        {sorted.map((entry, i) => {
          const isTop = topPerformer?.seriesKey === entry.name && topPerformer?.label === label;
          return (
            <div key={i} className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: entry.color }} />
                <span className="text-[11px] text-slate-400 truncate">{entry.name.replace(/_/g, " ")}</span>
                {isTop && <span className="text-[9px] text-emerald-400 font-bold">★ TOP</span>}
              </div>
              <span className="text-white font-bold font-mono text-[11px] flex-shrink-0">
                {fmt(entry.value, metricLabel)}
              </span>
            </div>
          );
        })}
      </div>
      {/* Share bar */}
      {total > 0 && (
        <div className="px-3 pb-2.5">
          <div className="flex rounded-full overflow-hidden h-1.5 mt-1">
            {sorted.map((entry, i) => (
              <div
                key={i}
                style={{
                  width: `${((entry.value / total) * 100).toFixed(1)}%`,
                  background: entry.color,
                  opacity: 0.8,
                }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// ── Series toggle control ─────────────────────────────────────────────────────
const SeriesToggle: React.FC<{
  seriesKeys: string[];
  hidden: Set<string>;
  onToggle: (key: string) => void;
}> = ({ seriesKeys, hidden, onToggle }) => (
  <div className="flex flex-wrap gap-1.5">
    {seriesKeys.map((key, i) => {
      const isHidden = hidden.has(key);
      const color    = PALETTE[i % PALETTE.length];
      return (
        <button
          key={key}
          onClick={() => onToggle(key)}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[10px] font-medium transition-all duration-150"
          style={{
            color:           isHidden ? "#4b5563" : color,
            borderColor:     isHidden ? "rgba(75,85,99,0.3)" : `${color}40`,
            backgroundColor: isHidden ? "transparent" : `${color}10`,
            opacity: isHidden ? 0.5 : 1,
          }}
        >
          {isHidden
            ? <EyeOff size={9} />
            : <Eye size={9} />
          }
          {key.replace(/_/g, " ")}
        </button>
      );
    })}
  </div>
);

// ── Data table for dense datasets ─────────────────────────────────────────────
const DataTable: React.FC<{
  data: Record<string, unknown>[];
  xKey: string;
  seriesKeys: string[];
  metricLabel: string;
  topPerformer?: { label: string; value: number; seriesKey: string } | null;
}> = ({ data, xKey, seriesKeys, metricLabel, topPerformer }) => (
  <div className="overflow-auto rounded-xl border border-white/[0.07] max-h-80">
    <table className="w-full text-[11px]">
      <thead>
        <tr className="bg-white/[0.04] border-b border-white/[0.07]">
          <th className="px-3 py-2.5 text-left text-slate-500 font-semibold uppercase tracking-wide">
            {xKey.replace(/_/g, " ")}
          </th>
          {seriesKeys.map((key, i) => (
            <th
              key={key}
              className="px-3 py-2.5 text-right font-semibold uppercase tracking-wide"
              style={{ color: PALETTE[i % PALETTE.length] }}
            >
              {key.replace(/_/g, " ")}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {data.map((row, ri) => (
          <tr
            key={ri}
            className="border-b border-white/[0.04] hover:bg-white/[0.03] transition-colors"
          >
            <td className="px-3 py-2 text-slate-300">{String(row[xKey])}</td>
            {seriesKeys.map((key, i) => {
              const val   = Number(row[key] ?? 0);
              const isTop = topPerformer?.seriesKey === key && topPerformer?.label === String(row[xKey]);
              return (
                <td
                  key={key}
                  className="px-3 py-2 text-right font-mono"
                  style={{ color: isTop ? "#34d399" : PALETTE[i % PALETTE.length] }}
                >
                  {fmt(val, metricLabel)}
                  {isTop && " ★"}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

// ─────────────────────────────────────────────────────────────────────────────
// Main chart component
// ─────────────────────────────────────────────────────────────────────────────
export const MultiSeriesChart: React.FC<Props> = ({
  chartType,
  data,
  xKey,
  seriesKeys,
  metricLabel,
  topPerformer,
}) => {
  const [hiddenSeries, setHiddenSeries] = useState<Set<string>>(new Set());
  const [stacked,      setStacked]      = useState(false);
  const [showTable,    setShowTable]    = useState(false);

  const visibleKeys = useMemo(
    () => seriesKeys.filter((k) => !hiddenSeries.has(k)),
    [seriesKeys, hiddenSeries]
  );

  const toggleSeries = (key: string) => {
    setHiddenSeries((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else                next.add(key);
      return next;
    });
  };

  // Common axis / grid config
  const commonProps = {
    data,
    margin: { top: 16, right: 30, left: 10, bottom: 60 },
  };

  const xAxisProps = {
    dataKey:     xKey,
    tick:        { fill: "#6b7280", fontSize: 11 },
    tickFormatter: (v: string) => v?.length > 12 ? v.slice(0, 11) + "…" : v,
    angle:       -30 as const,
    textAnchor:  "end" as const,
    axisLine:    { stroke: "#374151" },
    tickLine:    false,
  };

  const yAxisProps = {
    tick:          { fill: "#6b7280", fontSize: 11 },
    tickFormatter: (v: number) => fmt(v, metricLabel),
    width:         72,
    axisLine:      false,
    tickLine:      false,
  };

  const gridProps = {
    strokeDasharray: "3 3" as const,
    stroke:          "#1a1f2e",
    vertical:        false as const,
  };

  // Top-performer reference line value (for single-value highlight)
  const topValue = topPerformer?.value;

  return (
    <div className="flex flex-col gap-3">

      {/* ── Controls bar ─────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        {/* Series toggles */}
        <div className="flex flex-col gap-1.5">
          <p className="text-[10px] text-slate-600 font-semibold uppercase tracking-wider">
            Toggle series ({visibleKeys.length}/{seriesKeys.length} visible)
          </p>
          <SeriesToggle
            seriesKeys={seriesKeys}
            hidden={hiddenSeries}
            onToggle={toggleSeries}
          />
        </div>

        {/* View mode controls */}
        <div className="flex items-center gap-2 flex-shrink-0">
          {chartType === "bar" && (
            <button
              onClick={() => setStacked((v) => !v)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[10px] font-medium transition-all"
              style={{
                color: stacked ? "#6366f1" : "#6b7280",
                borderColor: stacked ? "rgba(99,102,241,0.4)" : "rgba(255,255,255,0.07)",
                background: stacked ? "rgba(99,102,241,0.1)" : "transparent",
              }}
            >
              <BarChart2 size={10} />
              {stacked ? "Stacked" : "Grouped"}
            </button>
          )}
          <button
            onClick={() => setShowTable((v) => !v)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[10px] font-medium transition-all"
            style={{
              color: showTable ? "#6366f1" : "#6b7280",
              borderColor: showTable ? "rgba(99,102,241,0.4)" : "rgba(255,255,255,0.07)",
              background: showTable ? "rgba(99,102,241,0.1)" : "transparent",
            }}
          >
            {showTable ? <TrendingUp size={10} /> : <Table2 size={10} />}
            {showTable ? "Chart" : "Table"}
          </button>
        </div>
      </div>

      {/* ── Table mode ───────────────────────────────────────────────────── */}
      {showTable ? (
        <DataTable
          data={data}
          xKey={xKey}
          seriesKeys={visibleKeys}
          metricLabel={metricLabel}
          topPerformer={topPerformer}
        />
      ) : chartType === "line" ? (

        /* ── Multi-series Line Chart ─────────────────────────────────────── */
        <ResponsiveContainer width="100%" height={400}>
          <LineChart {...commonProps}>
            <defs>
              {visibleKeys.map((key, i) => (
                <filter key={key} id={`ms-glow-${i}`}>
                  <feGaussianBlur stdDeviation="2.5" result="coloredBlur" />
                  <feMerge>
                    <feMergeNode in="coloredBlur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              ))}
            </defs>

            <CartesianGrid {...gridProps} />
            <XAxis {...xAxisProps} />
            <YAxis {...yAxisProps} />

            {/* Top-performer horizontal reference line */}
            {topValue !== undefined && (
              <ReferenceLine
                y={topValue}
                stroke="#10b981"
                strokeDasharray="6 3"
                strokeOpacity={0.6}
                label={{
                  value: `★ Top: ${fmt(topValue, metricLabel)}`,
                  fill: "#34d399",
                  fontSize: 10,
                  position: "insideTopRight",
                }}
              />
            )}

            <Tooltip
              content={
                <MultiTooltip
                  metricLabel={metricLabel}
                  topPerformer={topPerformer}
                />
              }
            />
            <Legend
              formatter={(v) => (
                <span style={{ color: "#d1d5db", fontSize: 11 }}>
                  {v.replace(/_/g, " ")}
                </span>
              )}
              iconType="circle"
              iconSize={7}
              wrapperStyle={{ paddingTop: 12 }}
            />

            {visibleKeys.map((key, i) => (
              <Line
                key={key}
                type="monotone"
                dataKey={key}
                stroke={PALETTE[i % PALETTE.length]}
                strokeWidth={2}
                dot={{ r: 3.5, fill: PALETTE[i % PALETTE.length], strokeWidth: 0 }}
                activeDot={{ r: 6, strokeWidth: 2, stroke: PALETTE[i % PALETTE.length], fill: "#0a0b0f" }}
                filter={`url(#ms-glow-${i})`}
                connectNulls
              />
            ))}
          </LineChart>
        </ResponsiveContainer>

      ) : (

        /* ── Multi-series / Stacked Bar Chart ───────────────────────────── */
        <ResponsiveContainer width="100%" height={400}>
          <BarChart {...commonProps} barCategoryGap="25%" barGap={2}>
            <defs>
              {visibleKeys.map((key, i) => (
                <linearGradient key={key} id={`ms-bar-${i}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%"   stopColor={PALETTE[i % PALETTE.length]} stopOpacity={0.95} />
                  <stop offset="100%" stopColor={PALETTE[i % PALETTE.length]} stopOpacity={0.55} />
                </linearGradient>
              ))}
            </defs>

            <CartesianGrid {...gridProps} />
            <XAxis {...xAxisProps} />
            <YAxis {...yAxisProps} />

            <Tooltip
              content={
                <MultiTooltip
                  metricLabel={metricLabel}
                  topPerformer={topPerformer}
                />
              }
              cursor={{ fill: "rgba(99,102,241,0.05)" }}
            />
            <Legend
              formatter={(v) => (
                <span style={{ color: "#d1d5db", fontSize: 11 }}>
                  {v.replace(/_/g, " ")}
                </span>
              )}
              iconType="square"
              iconSize={7}
              wrapperStyle={{ paddingTop: 12 }}
            />

            {visibleKeys.map((key, i) => (
              <Bar
                key={key}
                dataKey={key}
                stackId={stacked ? "stack" : undefined}
                radius={stacked ? [0, 0, 0, 0] : [4, 4, 0, 0]}
                fill={`url(#ms-bar-${i})`}
              >
                {/* Highlight top-performing cell with a star dot */}
                {data.map((row, ri) => {
                  const isTop = topPerformer?.seriesKey === key &&
                                topPerformer?.label === String(row[xKey]);
                  return (
                    <Cell
                      key={ri}
                      fill={isTop ? "#10b981" : `url(#ms-bar-${i})`}
                      opacity={isTop ? 1 : 0.85}
                    />
                  );
                })}
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      )}

      {/* ── Series count info ──────────────────────────────────────────── */}
      <div className="flex items-center gap-2 text-[10px] text-slate-600 flex-wrap">
        <span>{data.length} {xKey.replace(/_/g, " ")} points</span>
        <span>·</span>
        <span>{seriesKeys.length} series</span>
        {topPerformer && (
          <>
            <span>·</span>
            <span className="text-emerald-500">
              ★ {topPerformer.seriesKey.replace(/_/g, " ")} peaks in {topPerformer.label}
            </span>
          </>
        )}
      </div>
    </div>
  );
};
