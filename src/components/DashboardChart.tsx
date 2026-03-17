/**
 * DashboardChart.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Renders the correct chart based on the LLM's chart_type selection.
 * Chart types: line | bar | pie | scatter | area | table
 * ─────────────────────────────────────────────────────────────────────────────
 */
import React from "react";
import {
  BarChart, Bar,
  LineChart, Line,
  AreaChart, Area,
  PieChart, Pie, Cell,
  ScatterChart, Scatter, ZAxis,
  XAxis, YAxis, CartesianGrid,
  Tooltip, Legend,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import { QueryResult } from "../utils/queryEngine";

// ── Colour palette ────────────────────────────────────────────────────────────
const PALETTE = [
  "#6366f1", "#8b5cf6", "#ec4899", "#f59e0b", "#10b981",
  "#3b82f6", "#ef4444", "#14b8a6", "#f97316", "#84cc16",
  "#a855f7", "#06b6d4",
];

interface Props { result: QueryResult }

// ── Value formatter ───────────────────────────────────────────────────────────
function formatValue(value: number, metric: string): string {
  if (metric === "Revenue" || metric === "Acquisition_Cost") {
    if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
    if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
    return `$${value.toLocaleString()}`;
  }
  if (metric === "ROI") return `${value.toFixed(1)}%`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toLocaleString(undefined, { maximumFractionDigits: 1 });
}

// ── Custom tooltip ────────────────────────────────────────────────────────────
const CustomTooltip: React.FC<{
  active?: boolean;
  payload?: { name: string; value: number; color: string }[];
  label?: string;
  metric: string;
}> = ({ active, payload, label, metric }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-gray-900 border border-gray-700/80 rounded-xl p-3 shadow-2xl text-sm min-w-[150px] backdrop-blur-sm">
      <p className="text-gray-400 font-medium mb-2.5 text-xs uppercase tracking-wide pb-2 border-b border-gray-700/60">
        {label}
      </p>
      {payload.map((entry, i) => (
        <div key={i} className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: entry.color }} />
            <span className="text-gray-400 text-xs">{entry.name.replace(/_/g, " ")}</span>
          </div>
          <span className="text-white font-bold font-mono">{formatValue(entry.value, metric)}</span>
        </div>
      ))}
    </div>
  );
};

// ── Scatter tooltip ───────────────────────────────────────────────────────────
const ScatterTooltip: React.FC<{
  active?: boolean;
  payload?: { name: string; value: number; color: string }[];
  xKey: string;
  yKey: string;
}> = ({ active, payload, xKey, yKey }) => {
  if (!active || !payload?.length) return null;
  const xVal = payload.find((p) => p.name === xKey);
  const yVal = payload.find((p) => p.name === yKey);
  return (
    <div className="bg-gray-900 border border-gray-700/80 rounded-xl p-3 shadow-2xl text-sm min-w-[160px]">
      <p className="text-gray-500 text-xs mb-2 pb-1.5 border-b border-gray-700/60">Campaign Data Point</p>
      {xVal && (
        <div className="flex items-center justify-between gap-3 mb-1">
          <span className="text-gray-400 text-xs">{xKey.replace(/_/g, " ")}</span>
          <span className="text-amber-400 font-bold font-mono text-xs">{formatValue(xVal.value, xKey)}</span>
        </div>
      )}
      {yVal && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-gray-400 text-xs">{yKey.replace(/_/g, " ")}</span>
          <span className="text-indigo-400 font-bold font-mono text-xs">{formatValue(yVal.value, yKey)}</span>
        </div>
      )}
    </div>
  );
};

// ── Table view ────────────────────────────────────────────────────────────────
const TableView: React.FC<{ result: QueryResult }> = ({ result }) => {
  const { data, xKey, yKeys } = result;
  const metric = yKeys[0];
  const max = Math.max(...data.map((d) => Number(d[metric])));

  return (
    <div className="overflow-auto rounded-xl border border-gray-700/50 max-h-96">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-gray-800/80 border-b border-gray-700">
            <th className="px-4 py-3 text-left text-gray-400 font-semibold uppercase text-xs tracking-wider">#</th>
            <th className="px-4 py-3 text-left text-gray-400 font-semibold uppercase text-xs tracking-wider">
              {xKey.replace(/_/g, " ")}
            </th>
            <th className="px-4 py-3 text-right text-gray-400 font-semibold uppercase text-xs tracking-wider">
              {metric.replace(/_/g, " ")}
            </th>
            <th className="px-4 py-3 text-right text-gray-400 font-semibold uppercase text-xs tracking-wider">Share</th>
          </tr>
        </thead>
        <tbody>
          {data.map((row, i) => {
            const val = Number(row[metric]);
            const pct = ((val / max) * 100).toFixed(0);
            return (
              <tr
                key={i}
                className={`border-b border-gray-700/30 hover:bg-gray-800/40 transition-colors ${i % 2 === 0 ? "bg-transparent" : "bg-gray-800/10"}`}
              >
                <td className="px-4 py-3 text-gray-600 font-mono text-xs">{i + 1}</td>
                <td className="px-4 py-3 text-gray-200">{String(row[xKey])}</td>
                <td className="px-4 py-3 text-right text-indigo-400 font-mono font-medium">
                  {formatValue(val, metric)}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-2">
                    <div className="w-16 bg-gray-700/40 rounded-full h-1.5">
                      <div
                        className="h-1.5 rounded-full bg-indigo-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-xs text-gray-500 w-8 text-right">{pct}%</span>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Main chart component
// ─────────────────────────────────────────────────────────────────────────────
export const DashboardChart: React.FC<Props> = ({ result }) => {
  const { chartType, data, xKey, yKeys } = result;
  const metric = yKeys[0];

  const tickFormatter = (v: number) => formatValue(v, metric);
  const labelFormatter = (v: string) => (v?.length > 13 ? v.slice(0, 12) + "…" : v);

  const commonProps = {
    data,
    margin: { top: 10, right: 30, left: 10, bottom: 65 },
  };

  const gridProps = {
    strokeDasharray: "3 3" as const,
    stroke: "#1f2937",
    vertical: false as const,
  };

  const xAxisProps = {
    dataKey: xKey,
    tick: { fill: "#6b7280", fontSize: 11 },
    tickFormatter: labelFormatter,
    angle: -35 as const,
    textAnchor: "end" as const,
    axisLine: { stroke: "#374151" },
    tickLine: false,
  };

  const yAxisProps = {
    tick: { fill: "#6b7280", fontSize: 11 },
    tickFormatter: tickFormatter,
    width: 72,
    axisLine: false,
    tickLine: false,
  };

  // ── Table ──────────────────────────────────────────────────────────────────
  if (chartType === "table") return <TableView result={result} />;

  // ── Pie chart ──────────────────────────────────────────────────────────────
  if (chartType === "pie") {
    const total = data.reduce((sum, d) => sum + Number(d[metric]), 0);
    return (
      <ResponsiveContainer width="100%" height={380}>
        <PieChart>
          <defs>
            {data.map((_, i) => (
              <radialGradient key={i} id={`pie-grad-${i}`} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={PALETTE[i % PALETTE.length]} stopOpacity={0.9} />
                <stop offset="100%" stopColor={PALETTE[i % PALETTE.length]} stopOpacity={0.65} />
              </radialGradient>
            ))}
          </defs>
          <Pie
            data={data}
            dataKey={metric}
            nameKey={xKey}
            cx="50%"
            cy="45%"
            outerRadius={145}
            innerRadius={70}
            paddingAngle={3}
            strokeWidth={0}
            label={({ name, percent }) => {
              const n = String(name);
              const label = n.length > 11 ? n.slice(0, 10) + "…" : n;
              return `${label} ${((percent ?? 0) * 100).toFixed(1)}%`;
            }}
            labelLine={{ stroke: "#4b5563", strokeWidth: 1 }}
          >
            {data.map((_, index) => (
              <Cell key={index} fill={`url(#pie-grad-${index % PALETTE.length})`} />
            ))}
          </Pie>
          <Tooltip
            formatter={(value) => [
              formatValue(Number(value), metric),
              `${metric.replace(/_/g, " ")} (${((Number(value) / total) * 100).toFixed(1)}%)`,
            ]}
            contentStyle={{ background: "#111827", border: "1px solid #374151", borderRadius: "12px", padding: "10px 14px" }}
            labelStyle={{ color: "#9ca3af", fontSize: 11 }}
            itemStyle={{ color: "#ffffff" }}
          />
          <Legend
            formatter={(value) => (
              <span style={{ color: "#d1d5db", fontSize: 12 }}>{value}</span>
            )}
            iconType="circle"
            iconSize={8}
          />
        </PieChart>
      </ResponsiveContainer>
    );
  }

  // ── Scatter plot ───────────────────────────────────────────────────────────
  if (chartType === "scatter") {
    const xMetric = xKey;
    const yMetric = metric;
    // Compute averages for reference lines
    const xVals = data.map((d) => Number(d[xMetric])).filter((v) => !isNaN(v));
    const yVals = data.map((d) => Number(d[yMetric])).filter((v) => !isNaN(v));
    const xAvg = xVals.length ? xVals.reduce((a, b) => a + b, 0) / xVals.length : 0;
    const yAvg = yVals.length ? yVals.reduce((a, b) => a + b, 0) / yVals.length : 0;

    return (
      <ResponsiveContainer width="100%" height={380}>
        <ScatterChart margin={{ top: 20, right: 30, left: 10, bottom: 20 }}>
          <defs>
            <radialGradient id="scatter-dot" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#6366f1" stopOpacity={0.9} />
              <stop offset="100%" stopColor="#8b5cf6" stopOpacity={0.5} />
            </radialGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
          <XAxis
            dataKey={xMetric}
            type="number"
            name={xMetric}
            tick={{ fill: "#6b7280", fontSize: 11 }}
            tickFormatter={(v) => formatValue(v, xMetric)}
            axisLine={{ stroke: "#374151" }}
            tickLine={false}
            label={{
              value: xMetric.replace(/_/g, " "),
              position: "insideBottom",
              offset: -10,
              fill: "#6b7280",
              fontSize: 11,
            }}
          />
          <YAxis
            dataKey={yMetric}
            type="number"
            name={yMetric}
            tick={{ fill: "#6b7280", fontSize: 11 }}
            tickFormatter={(v) => formatValue(v, yMetric)}
            width={72}
            axisLine={false}
            tickLine={false}
            label={{
              value: yMetric.replace(/_/g, " "),
              angle: -90,
              position: "insideLeft",
              fill: "#6b7280",
              fontSize: 11,
            }}
          />
          <ZAxis range={[40, 40]} />
          <ReferenceLine
            x={xAvg}
            stroke="#6366f1"
            strokeDasharray="4 4"
            strokeOpacity={0.4}
            label={{ value: `avg ${formatValue(xAvg, xMetric)}`, fill: "#6366f1", fontSize: 9, position: "top" }}
          />
          <ReferenceLine
            y={yAvg}
            stroke="#ec4899"
            strokeDasharray="4 4"
            strokeOpacity={0.4}
            label={{ value: `avg ${formatValue(yAvg, yMetric)}`, fill: "#ec4899", fontSize: 9, position: "right" }}
          />
          <Tooltip
            cursor={{ strokeDasharray: "3 3", stroke: "#374151" }}
            content={<ScatterTooltip xKey={xMetric} yKey={yMetric} />}
          />
          <Scatter
            name={`${xMetric.replace(/_/g, " ")} vs ${yMetric.replace(/_/g, " ")}`}
            data={data}
            fill="url(#scatter-dot)"
            fillOpacity={0.75}
          />
        </ScatterChart>
      </ResponsiveContainer>
    );
  }

  // ── Line chart ─────────────────────────────────────────────────────────────
  if (chartType === "line") {
    return (
      <ResponsiveContainer width="100%" height={380}>
        <LineChart {...commonProps}>
          <defs>
            {yKeys.map((key, i) => (
              <filter key={key} id={`line-glow-${i}`}>
                <feGaussianBlur stdDeviation="3" result="coloredBlur" />
                <feMerge>
                  <feMergeNode in="coloredBlur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            ))}
          </defs>
          <CartesianGrid {...gridProps} />
          <XAxis {...xAxisProps} interval="preserveStartEnd" />
          <YAxis {...yAxisProps} />
          <Tooltip content={<CustomTooltip metric={metric} />} />
          <Legend
            formatter={(v) => <span style={{ color: "#d1d5db", fontSize: 12 }}>{v.replace(/_/g, " ")}</span>}
            iconType="circle"
            iconSize={8}
          />
          {yKeys.map((key, i) => (
            <Line
              key={key}
              type="monotone"
              dataKey={key}
              stroke={PALETTE[i % PALETTE.length]}
              strokeWidth={2.5}
              dot={{ r: 4, fill: PALETTE[i % PALETTE.length], strokeWidth: 0 }}
              activeDot={{ r: 7, strokeWidth: 2, stroke: PALETTE[i % PALETTE.length], fill: "#0a0b0f" }}
              filter={`url(#line-glow-${i})`}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    );
  }

  // ── Area chart ─────────────────────────────────────────────────────────────
  if (chartType === "area") {
    return (
      <ResponsiveContainer width="100%" height={380}>
        <AreaChart {...commonProps}>
          <defs>
            {yKeys.map((key, i) => (
              <linearGradient key={key} id={`area-grad-${i}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={PALETTE[i % PALETTE.length]} stopOpacity={0.45} />
                <stop offset="85%" stopColor={PALETTE[i % PALETTE.length]} stopOpacity={0.03} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid {...gridProps} />
          <XAxis {...xAxisProps} interval="preserveStartEnd" />
          <YAxis {...yAxisProps} />
          <Tooltip content={<CustomTooltip metric={metric} />} />
          <Legend
            formatter={(v) => <span style={{ color: "#d1d5db", fontSize: 12 }}>{v.replace(/_/g, " ")}</span>}
            iconType="circle"
            iconSize={8}
          />
          {yKeys.map((key, i) => (
            <Area
              key={key}
              type="monotone"
              dataKey={key}
              stroke={PALETTE[i % PALETTE.length]}
              strokeWidth={2.5}
              fill={`url(#area-grad-${i})`}
              dot={{ r: 3, fill: PALETTE[i % PALETTE.length], strokeWidth: 0 }}
              activeDot={{ r: 6, strokeWidth: 2, stroke: PALETTE[i % PALETTE.length], fill: "#0a0b0f" }}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    );
  }

  // ── Bar chart (default — category comparison & performance) ───────────────
  const avg = data.length
    ? data.reduce((s, d) => s + Number(d[metric]), 0) / data.length
    : 0;

  return (
    <ResponsiveContainer width="100%" height={380}>
      <BarChart {...commonProps} barCategoryGap="35%">
        <defs>
          {data.map((_, i) => (
            <linearGradient key={i} id={`bar-grad-${i}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={PALETTE[i % PALETTE.length]} stopOpacity={0.95} />
              <stop offset="100%" stopColor={PALETTE[i % PALETTE.length]} stopOpacity={0.6} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid {...gridProps} />
        <XAxis {...xAxisProps} />
        <YAxis {...yAxisProps} />
        <ReferenceLine
          y={avg}
          stroke="#6b7280"
          strokeDasharray="4 4"
          strokeOpacity={0.5}
          label={{
            value: `avg ${formatValue(avg, metric)}`,
            fill: "#6b7280",
            fontSize: 10,
            position: "insideTopRight",
          }}
        />
        <Tooltip
          content={<CustomTooltip metric={metric} />}
          cursor={{ fill: "rgba(99,102,241,0.06)" }}
        />
        <Legend
          formatter={(v) => <span style={{ color: "#d1d5db", fontSize: 12 }}>{v.replace(/_/g, " ")}</span>}
          iconType="square"
          iconSize={8}
        />
        {yKeys.map((key) => (
          <Bar key={key} dataKey={key} radius={[5, 5, 0, 0]}>
            {data.map((_, idx) => (
              <Cell key={idx} fill={`url(#bar-grad-${idx % PALETTE.length})`} />
            ))}
          </Bar>
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
};
