import React, { useMemo, useState } from 'react';
import { Sparkles, Shapes, Table2 } from 'lucide-react';
import { QueryResult } from '../utils/queryEngine';
import { buildChartVariants } from '../utils/chartVariants';
import { DashboardChart } from './DashboardChart';
import { MultiSeriesChart } from './MultiSeriesChart';

export const ChartVariantsGallery: React.FC<{ result: QueryResult }> = ({ result }) => {
  const variants = useMemo(() => buildChartVariants(result), [result]);
  const [activeId, setActiveId] = useState<string>(variants[0]?.id ?? 'primary');
  const active = variants.find((v) => v.id === activeId) ?? variants[0];

  if (!active) return null;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.06] flex items-center justify-between gap-3 flex-wrap">
          <div>
            <div className="flex items-center gap-2 text-slate-200 font-semibold text-sm">
              <Shapes size={15} className="text-indigo-400" />
              Multiple graph views for this query
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Switch between chart types to explore the same query from different angles.
            </p>
          </div>
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <Sparkles size={12} className="text-amber-400" />
            {variants.length} generated views
          </div>
        </div>

        <div className="p-3 flex flex-wrap gap-2 border-b border-white/[0.04] bg-white/[0.01]">
          {variants.map((variant) => {
            const isActive = variant.id === active.id;
            return (
              <button
                key={variant.id}
                onClick={() => setActiveId(variant.id)}
                className={`text-left rounded-xl border px-3 py-2.5 min-w-[150px] transition-all ${
                  isActive
                    ? 'border-indigo-500/40 bg-indigo-500/10 shadow-lg shadow-indigo-500/10'
                    : 'border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.04]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className={`text-xs font-semibold ${isActive ? 'text-indigo-300' : 'text-slate-300'}`}>
                    {variant.label}
                  </span>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full border ${
                    isActive ? 'text-indigo-200 border-indigo-400/30 bg-indigo-400/10' : 'text-slate-500 border-white/[0.08]'
                  }`}>
                    {variant.badge}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">{variant.reason}</p>
              </button>
            );
          })}
        </div>

        <div className="p-5">
          {active.result.isMultiSeries && active.result.seriesKeys && active.chartType !== 'table' ? (
            <MultiSeriesChart
              chartType={active.chartType === 'line' ? 'line' : 'bar'}
              data={active.result.data}
              xKey={active.result.xKey}
              seriesKeys={active.result.seriesKeys}
              metricLabel={active.result.metric ?? active.result.yKeys[0]}
              topPerformer={active.result.topPerformer}
            />
          ) : (
            <DashboardChart result={active.result} />
          )}
        </div>

        <div className="px-4 py-3 border-t border-white/[0.06] text-[11px] text-slate-500 flex items-center gap-1.5">
          <Table2 size={12} className="text-slate-400" />
          Current view: <span className="text-slate-300 font-medium">{active.label}</span>
          <span className="text-slate-700">•</span>
          {active.reason}
        </div>
      </div>
    </div>
  );
};
