import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  ScatterChart,
  Scatter,
  AreaChart,
  Area,
} from 'recharts';
import { Sparkles, TrendingUp, Layers3, Target, Activity } from 'lucide-react';
import type { DataRow } from '../utils/types';
import { profileDataset, safeNum, formatValue } from '../utils/datasetHelpers';
import { parseFlexibleDate } from '../utils/dateParsing';

interface Props {
  data: DataRow[];
  filename?: string;
}

type ChartCardProps = {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  children: React.ReactNode;
};

const PIE_COLORS = ['#818cf8', '#22c55e', '#f59e0b', '#f472b6', '#38bdf8', '#a78bfa'];

function ChartCard({ title, subtitle, icon, children }: ChartCardProps) {
  return (
    <div className="section-card p-4 lg:p-5">
      <div className="flex items-start gap-3 mb-4">
        <div className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/[0.06] flex items-center justify-center text-indigo-300">
          {icon}
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
          <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
        </div>
      </div>
      <div className="h-[250px]">{children}</div>
    </div>
  );
}

function EmptyMiniState({ label }: { label: string }) {
  return (
    <div className="h-full w-full rounded-2xl border border-dashed border-white/[0.08] bg-white/[0.02] flex items-center justify-center px-6 text-center text-sm text-slate-600">
      {label}
    </div>
  );
}

function bucketMonth(raw: unknown): string | null {
  const date = parseFlexibleDate(raw);
  if (!date) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function formatTick(value: number) {
  if (!Number.isFinite(value)) return '0';
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(0)}K`;
  return `${Math.round(value)}`;
}

function toScatterPoints(rows: DataRow[], xMetric: string, yMetric: string, dim?: string | null) {
  return rows
    .map((row) => ({
      x: safeNum(row[xMetric]),
      y: safeNum(row[yMetric]),
      label: dim ? String(row[dim] ?? '') : '',
    }))
    .filter((row) => Number.isFinite(row.x) && Number.isFinite(row.y))
    .slice(0, 120);
}

export const ExecutiveOverview: React.FC<Props> = ({ data, filename = 'dataset.csv' }) => {
  const profile = useMemo(() => profileDataset(data, filename), [data, filename]);
  const { schema, primaryMetric, secondaryMetric, primaryDimension, primaryTemporal } = profile;

  const primaryMetricSchema = schema.metricColumns.find((col) => col.name === primaryMetric) ?? schema.metricColumns[0] ?? null;
  const secondaryMetricSchema = schema.metricColumns.find((col) => col.name === secondaryMetric) ?? schema.metricColumns[1] ?? null;
  const dimensionSchema = schema.dimensionColumns.find((col) => col.name === primaryDimension) ?? schema.dimensionColumns[0] ?? null;
  const secondaryDimensionSchema = schema.dimensionColumns.find((col) => col.name !== dimensionSchema?.name) ?? schema.dimensionColumns[1] ?? null;

  const trendData = useMemo(() => {
    if (!primaryTemporal || !primaryMetric) return [] as Array<{ period: string; value: number }>;
    const groups = new Map<string, number>();
    for (const row of data) {
      const bucket = bucketMonth(row[primaryTemporal]);
      if (!bucket) continue;
      groups.set(bucket, (groups.get(bucket) ?? 0) + safeNum(row[primaryMetric]));
    }
    return Array.from(groups.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-12)
      .map(([period, value]) => ({ period, value }));
  }, [data, primaryMetric, primaryTemporal]);

  const topCategoryData = useMemo(() => {
    if (!dimensionSchema || !primaryMetric) return [] as Array<{ name: string; value: number }>;
    const groups = new Map<string, number>();
    for (const row of data) {
      const key = String(row[dimensionSchema.name] ?? 'Unknown').trim() || 'Unknown';
      groups.set(key, (groups.get(key) ?? 0) + safeNum(row[primaryMetric]));
    }
    return Array.from(groups.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 7);
  }, [data, dimensionSchema, primaryMetric]);

  const compositionData = useMemo(() => {
    const targetDimension = secondaryDimensionSchema ?? dimensionSchema;
    if (!targetDimension || !primaryMetric) return [] as Array<{ name: string; value: number }>;
    const groups = new Map<string, number>();
    for (const row of data) {
      const key = String(row[targetDimension.name] ?? 'Unknown').trim() || 'Unknown';
      groups.set(key, (groups.get(key) ?? 0) + safeNum(row[primaryMetric]));
    }
    return Array.from(groups.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
  }, [data, dimensionSchema, secondaryDimensionSchema, primaryMetric]);

  const scatterData = useMemo(() => {
    if (!primaryMetric || !secondaryMetric || primaryMetric === secondaryMetric) return [];
    return toScatterPoints(data, primaryMetric, secondaryMetric, dimensionSchema?.name);
  }, [data, primaryMetric, secondaryMetric, dimensionSchema]);

  const intensityData = useMemo(() => {
    if (!dimensionSchema || !primaryMetric || !secondaryMetric) return [] as Array<{ name: string; primary: number; secondary: number }>;
    const groups = new Map<string, { primary: number; secondary: number; count: number }>();
    for (const row of data) {
      const key = String(row[dimensionSchema.name] ?? 'Unknown').trim() || 'Unknown';
      const current = groups.get(key) ?? { primary: 0, secondary: 0, count: 0 };
      current.primary += safeNum(row[primaryMetric]);
      current.secondary += safeNum(row[secondaryMetric]);
      current.count += 1;
      groups.set(key, current);
    }
    return Array.from(groups.entries())
      .map(([name, value]) => ({
        name,
        primary: value.primary,
        secondary: value.count ? value.secondary / value.count : 0,
      }))
      .sort((a, b) => b.primary - a.primary)
      .slice(0, 6);
  }, [data, dimensionSchema, primaryMetric, secondaryMetric]);

  const cards = [
    {
      title: primaryMetricSchema ? `${primaryMetricSchema.label} trend` : 'Metric trend',
      subtitle: primaryTemporal ? 'Last 12 monthly buckets' : 'Add a date column to unlock trend analysis',
      icon: <TrendingUp size={16} />,
      render: trendData.length > 1 ? (
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={trendData}>
            <CartesianGrid stroke="rgba(148,163,184,0.12)" vertical={false} />
            <XAxis dataKey="period" tickLine={false} axisLine={false} minTickGap={24} />
            <YAxis tickFormatter={formatTick} tickLine={false} axisLine={false} width={52} />
            <Tooltip formatter={(value: unknown) => formatValue(Number(value ?? 0), primaryMetricSchema?.unit)} />
            <Line type="monotone" dataKey="value" stroke="#818cf8" strokeWidth={3} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      ) : <EmptyMiniState label="No usable time field was detected for a trend chart." />,
    },
    {
      title: dimensionSchema ? `${primaryMetricSchema?.label ?? 'Metric'} by ${dimensionSchema.label}` : 'Category comparison',
      subtitle: 'Top groups ranked by total contribution',
      icon: <Layers3 size={16} />,
      render: topCategoryData.length > 0 ? (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={topCategoryData} layout="vertical" margin={{ left: 8, right: 8 }}>
            <CartesianGrid stroke="rgba(148,163,184,0.10)" horizontal={false} />
            <XAxis type="number" tickFormatter={formatTick} tickLine={false} axisLine={false} />
            <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={92} />
            <Tooltip formatter={(value: unknown) => formatValue(Number(value ?? 0), primaryMetricSchema?.unit)} />
            <Bar dataKey="value" radius={[0, 10, 10, 0]} fill="#22c55e" />
          </BarChart>
        </ResponsiveContainer>
      ) : <EmptyMiniState label="No category field is available for a comparison chart." />,
    },
    {
      title: `${primaryMetricSchema?.label ?? 'Metric'} composition`,
      subtitle: `Share across ${secondaryDimensionSchema?.label ?? dimensionSchema?.label ?? 'top groups'}`,
      icon: <Sparkles size={16} />,
      render: compositionData.length > 0 ? (
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={compositionData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={82} paddingAngle={3}>
              {compositionData.map((entry, index) => (
                <Cell key={entry.name} fill={PIE_COLORS[index % PIE_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip formatter={(value: unknown) => formatValue(Number(value ?? 0), primaryMetricSchema?.unit)} />
          </PieChart>
        </ResponsiveContainer>
      ) : <EmptyMiniState label="Not enough categorical variety to show a composition chart." />,
    },
    {
      title: secondaryMetricSchema ? `${primaryMetricSchema?.label ?? 'Metric'} vs ${secondaryMetricSchema.label}` : 'Metric relationship',
      subtitle: 'Sampled record-level relationship view',
      icon: <Activity size={16} />,
      render: scatterData.length > 3 ? (
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 8, right: 12, left: 8, bottom: 0 }}>
            <CartesianGrid stroke="rgba(148,163,184,0.10)" />
            <XAxis type="number" dataKey="x" tickFormatter={formatTick} tickLine={false} axisLine={false} name={primaryMetricSchema?.label} />
            <YAxis type="number" dataKey="y" tickFormatter={formatTick} tickLine={false} axisLine={false} name={secondaryMetricSchema?.label} />
            <Tooltip cursor={{ strokeDasharray: '3 3' }} formatter={(value: unknown, name) => [formatValue(Number(value ?? 0)), name]} />
            <Scatter data={scatterData} fill="#f59e0b" />
          </ScatterChart>
        </ResponsiveContainer>
      ) : <EmptyMiniState label="Add a second numeric metric to unlock a relationship view." />,
    },
    {
      title: secondaryMetricSchema ? `${dimensionSchema?.label ?? 'Category'} efficiency view` : 'Performance blend',
      subtitle: secondaryMetricSchema ? `Total ${primaryMetricSchema?.label ?? 'metric'} + average ${secondaryMetricSchema.label}` : 'A second metric adds richer comparisons',
      icon: <Target size={16} />,
      render: intensityData.length > 0 ? (
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={intensityData}>
            <defs>
              <linearGradient id="overviewPrimary" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.45} />
                <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="rgba(148,163,184,0.10)" vertical={false} />
            <XAxis dataKey="name" tickLine={false} axisLine={false} minTickGap={18} />
            <YAxis yAxisId="left" tickFormatter={formatTick} tickLine={false} axisLine={false} width={50} />
            <YAxis yAxisId="right" orientation="right" tickFormatter={formatTick} tickLine={false} axisLine={false} width={50} />
            <Tooltip formatter={(value: unknown, name) => [formatValue(Number(value ?? 0)), name]} />
            <Area yAxisId="left" type="monotone" dataKey="primary" stroke="#38bdf8" fill="url(#overviewPrimary)" strokeWidth={2.5} />
            <Line yAxisId="right" type="monotone" dataKey="secondary" stroke="#f472b6" strokeWidth={2.5} dot={false} />
          </AreaChart>
        </ResponsiveContainer>
      ) : <EmptyMiniState label="This chart appears when both a primary and secondary metric are available." />,
    },
  ];

  return (
    <section className="animate-fade-up">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-1 h-5 rounded-full bg-gradient-to-b from-cyan-500 to-indigo-600" />
        <div>
          <h2 className="text-sm font-bold text-slate-200">Executive overview</h2>
          <p className="text-xs text-slate-500">Extra always-on charts for faster dashboard scanning</p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {cards.map((card) => (
          <ChartCard key={card.title} title={card.title} subtitle={card.subtitle} icon={card.icon}>
            {card.render}
          </ChartCard>
        ))}
      </div>
    </section>
  );
};
