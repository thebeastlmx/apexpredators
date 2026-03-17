import React, { useMemo } from 'react';
import { Activity, BrainCircuit, Cpu, Radar, Sparkles, ShieldCheck, ArrowRight, Orbit, Gauge, Binary } from 'lucide-react';
import type { QueryResult } from '../utils/queryEngine';
import { profileDataset, formatValue, safeNum } from '../utils/datasetHelpers';
import type { DataRow } from '../utils/types';

interface Props {
  data: DataRow[];
  filename: string;
  lastQuery: string;
  loading: boolean;
  result: QueryResult | null;
  onSuggestion: (q: string) => void;
}

function metricLabelize(name: string | null | undefined): string {
  return String(name ?? 'Metric').replace(/_/g, ' ');
}

export const AICommandCenter: React.FC<Props> = ({ data, filename, lastQuery, loading, result, onSuggestion }) => {
  const profile = useMemo(() => profileDataset(data, filename), [data, filename]);

  const analytics = useMemo(() => {
    const metric = profile.primaryMetric;
    const metricValues = metric ? data.map((row) => safeNum(row[metric])) : [];
    const avg = metricValues.length ? metricValues.reduce((sum, n) => sum + n, 0) / metricValues.length : 0;
    const max = metricValues.length ? Math.max(...metricValues) : 0;
    const min = metricValues.length ? Math.min(...metricValues) : 0;
    const variability = avg ? Math.min(99, Math.round(((max - min) / Math.max(avg, 1)) * 18)) : 0;
    const coverageScore = Math.min(100, Math.round((
      (profile.schema.metricColumns.length * 18) +
      (profile.schema.dimensionColumns.length * 10) +
      (profile.schema.temporalColumns.length * 24) +
      Math.min(data.length / 18, 26)
    )));
    const autonomyScore = Math.min(100, Math.round((coverageScore * 0.58) + (variability * 0.42)));
    return { avg, max, min, variability, coverageScore, autonomyScore };
  }, [data, profile]);

  const quickActions = useMemo(() => {
    const actions: string[] = [];
    const metric = metricLabelize(profile.schema.primaryMetricColumn?.label ?? profile.schema.metricColumns[0]?.label);
    const dimension = metricLabelize(profile.schema.primaryDimensionColumn?.label ?? profile.schema.dimensionColumns[0]?.label);
    const date = metricLabelize(profile.schema.primaryDateColumn?.label ?? profile.schema.temporalColumns[0]?.label);
    if (profile.primaryTemporal && profile.primaryMetric) actions.push(`Show monthly ${metric.toLowerCase()} trend over time`);
    if (profile.primaryMetric && profile.primaryDimension) actions.push(`Show total ${metric.toLowerCase()} by ${dimension.toLowerCase()}`);
    if (profile.secondaryMetric && profile.primaryMetric) actions.push(`Compare ${metric.toLowerCase()} vs ${metricLabelize(profile.schema.metricColumns.find((c) => c.name === profile.secondaryMetric)?.label).toLowerCase()}`);
    if (profile.primaryDimension && profile.primaryMetric) actions.push(`Which ${dimension.toLowerCase()} has the highest average ${metric.toLowerCase()}`);
    if (profile.primaryTemporal && profile.primaryMetric) actions.push(`Forecast ${metric.toLowerCase()} using ${date.toLowerCase()} trend`);
    return Array.from(new Set(actions)).slice(0, 4);
  }, [profile]);

  const autonomousFindings = useMemo(() => {
    const findings: Array<{ title: string; detail: string; accent: string }> = [];
    if (profile.primaryMetric) {
      findings.push({
        title: 'Primary signal locked',
        detail: `${metricLabelize(profile.primaryMetric)} is acting as the dominant KPI across ${data.length.toLocaleString()} rows.`,
        accent: 'from-cyan-500/20 to-indigo-500/10',
      });
    }
    if (profile.primaryDimension) {
      findings.push({
        title: 'Segmentation mesh ready',
        detail: `${profile.schema.dimensionColumns.length} dimension fields detected for drilldowns and automated breakdowns.`,
        accent: 'from-fuchsia-500/20 to-violet-500/10',
      });
    }
    findings.push({
      title: 'Autonomy score',
      detail: `${analytics.autonomyScore}/100 confidence for self-generated insights and chart recommendations.`,
      accent: 'from-emerald-500/20 to-cyan-500/10',
    });
    if (result?.insight) {
      findings.push({
        title: 'Latest AI insight',
        detail: result.insight,
        accent: 'from-amber-500/20 to-orange-500/10',
      });
    }
    return findings.slice(0, 4);
  }, [analytics.autonomyScore, data.length, profile, result]);

  const statCards = [
    {
      label: 'AI readiness',
      value: `${analytics.coverageScore}%`,
      sub: `${profile.schema.metricColumns.length} metrics · ${profile.schema.dimensionColumns.length} dimensions`,
      icon: <BrainCircuit size={16} />,
    },
    {
      label: 'Live telemetry',
      value: loading ? 'Streaming' : 'Stable',
      sub: lastQuery ? `Tracking: “${lastQuery.slice(0, 28)}${lastQuery.length > 28 ? '…' : ''}”` : 'Waiting for command',
      icon: <Radar size={16} />,
    },
    {
      label: 'Signal variance',
      value: `${analytics.variability}%`,
      sub: `${metricLabelize(profile.primaryMetric)} avg ${formatValue(analytics.avg, profile.schema.primaryMetricColumn?.unit)}`,
      icon: <Gauge size={16} />,
    },
    {
      label: 'Inference mode',
      value: result?.chartType ? result.chartType.toUpperCase() : 'AUTO',
      sub: result?.ruleLabel ?? 'Schema-aware orchestration enabled',
      icon: <Cpu size={16} />,
    },
  ];

  return (
    <section className="relative overflow-hidden rounded-[28px] border border-cyan-400/15 bg-[linear-gradient(135deg,rgba(8,14,28,0.96),rgba(16,23,40,0.90))] p-5 shadow-[0_0_0_1px_rgba(34,211,238,0.04),0_24px_80px_rgba(2,132,199,0.12)] animate-fade-up">
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute -top-20 right-[-40px] h-56 w-56 rounded-full bg-cyan-500/10 blur-3xl" />
        <div className="absolute bottom-[-50px] left-[-30px] h-48 w-48 rounded-full bg-fuchsia-500/10 blur-3xl" />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-300/50 to-transparent" />
      </div>

      <div className="relative z-10 flex flex-col gap-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-400/8 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.24em] text-cyan-200">
              <Orbit size={12} />
              Neural command center
            </div>
            <h2 className="text-2xl font-semibold tracking-tight text-white">Extreme high-tech analytics shell</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-300/80">
              Autonomous BI cockpit with schema sensing, live telemetry, and AI-guided next actions.
              This layer makes the project feel like a premium data copilot instead of a standard dashboard.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {statCards.map((card) => (
              <div key={card.label} className="rounded-2xl border border-white/8 bg-white/[0.04] px-4 py-3 backdrop-blur-sm">
                <div className="mb-3 flex items-center justify-between text-slate-400">
                  {card.icon}
                  <Binary size={14} className="text-cyan-300/80" />
                </div>
                <div className="text-lg font-semibold text-white">{card.value}</div>
                <div className="mt-1 text-[11px] uppercase tracking-[0.2em] text-slate-500">{card.label}</div>
                <div className="mt-2 text-xs text-slate-400 line-clamp-2">{card.sub}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-[24px] border border-white/8 bg-black/20 p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
              <ShieldCheck size={16} className="text-emerald-300" />
              Autonomous findings
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {autonomousFindings.map((item) => (
                <div key={item.title} className={`rounded-2xl border border-white/8 bg-gradient-to-br ${item.accent} p-4`}>
                  <div className="text-sm font-semibold text-white">{item.title}</div>
                  <div className="mt-2 text-sm leading-6 text-slate-200/80">{item.detail}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[24px] border border-white/8 bg-black/20 p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
              <Sparkles size={16} className="text-fuchsia-300" />
              One-tap high-value actions
            </div>
            <div className="space-y-2.5">
              {quickActions.map((action) => (
                <button
                  key={action}
                  onClick={() => onSuggestion(action)}
                  className="group flex w-full items-center justify-between rounded-2xl border border-white/8 bg-white/[0.04] px-4 py-3 text-left transition hover:border-cyan-300/30 hover:bg-white/[0.07]"
                >
                  <div>
                    <div className="text-sm font-medium text-white">{action}</div>
                    <div className="mt-1 text-xs text-slate-400">AI-generated from live schema profile</div>
                  </div>
                  <ArrowRight size={16} className="text-slate-500 transition group-hover:translate-x-1 group-hover:text-cyan-300" />
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-2xl border border-white/8 bg-white/[0.035] p-4">
            <div className="mb-2 flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-slate-500"><Activity size={14} />Dataset scale</div>
            <div className="text-xl font-semibold text-white">{data.length.toLocaleString()} rows</div>
            <div className="mt-1 text-sm text-slate-400">Ready for interactive slicing and AI summarization.</div>
          </div>
          <div className="rounded-2xl border border-white/8 bg-white/[0.035] p-4">
            <div className="mb-2 flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-slate-500"><Cpu size={14} />Schema mesh</div>
            <div className="text-xl font-semibold text-white">{profile.schema.columns.length} columns</div>
            <div className="mt-1 text-sm text-slate-400">{profile.schema.temporalColumns.length} time fields detected for temporal intelligence.</div>
          </div>
          <div className="rounded-2xl border border-white/8 bg-white/[0.035] p-4">
            <div className="mb-2 flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-slate-500"><Radar size={14} />Primary KPI</div>
            <div className="text-xl font-semibold text-white">{metricLabelize(profile.schema.primaryMetricColumn?.label ?? profile.primaryMetric)}</div>
            <div className="mt-1 text-sm text-slate-400">Peak signal {formatValue(analytics.max, profile.schema.primaryMetricColumn?.unit)} across the active dataset.</div>
          </div>
        </div>
      </div>
    </section>
  );
};
