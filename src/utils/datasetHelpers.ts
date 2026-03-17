import type { DataRow } from './types';
import { detectSchema } from './schemaEngine';

export interface DatasetInsight {
  schema: ReturnType<typeof detectSchema>;
  primaryMetric: string | null;
  primaryDimension: string | null;
  primaryTemporal: string | null;
  secondaryMetric: string | null;
  metricTotals: Record<string, number>;
  metricAverages: Record<string, number>;
}

export function safeNum(v: unknown): number {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const cleaned = String(v).replace(/^\$/, '').replace(/,/g, '').replace(/%$/, '').trim();
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export function formatCompactNumber(n: number, prefix = ''): string {
  if (!Number.isFinite(n)) return `${prefix}0`;
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return `${prefix}${(n / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${prefix}${(n / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${prefix}${(n / 1_000).toFixed(1)}K`;
  return `${prefix}${Math.round(n).toLocaleString()}`;
}

export function formatValue(n: number, unit?: string): string {
  if (unit === '$') return formatCompactNumber(n, '$');
  if (unit === '%') return `${n.toFixed(1)}%`;
  return formatCompactNumber(n);
}

export function profileDataset(data: DataRow[], filename = 'dataset.csv'): DatasetInsight {
  const schema = detectSchema(data, filename);
  const primaryMetric = schema.primaryMetricColumn?.name ?? null;
  const primaryDimension = schema.primaryDimensionColumn?.name ?? null;
  const primaryTemporal = schema.primaryDateColumn?.name ?? null;
  const secondaryMetric = schema.metricColumns.find((c) => c.name !== primaryMetric)?.name ?? null;

  const metricTotals: Record<string, number> = {};
  const metricAverages: Record<string, number> = {};

  for (const col of schema.metricColumns) {
    const values = data.map((row) => safeNum(row[col.name])).filter((n) => Number.isFinite(n));
    metricTotals[col.name] = values.reduce((sum, n) => sum + n, 0);
    metricAverages[col.name] = values.length ? values.reduce((sum, n) => sum + n, 0) / values.length : 0;
  }

  return {
    schema,
    primaryMetric,
    primaryDimension,
    primaryTemporal,
    secondaryMetric,
    metricTotals,
    metricAverages,
  };
}

export function buildSmartQueries(data: DataRow[], filename = 'dataset.csv'): string[] {
  const { schema, primaryMetric, primaryDimension, primaryTemporal, secondaryMetric } = profileDataset(data, filename);
  const metricLabel = schema.primaryMetricColumn?.label ?? schema.metricColumns[0]?.label ?? 'Value';
  const dimensionLabel = schema.primaryDimensionColumn?.label ?? schema.dimensionColumns[0]?.label ?? 'Category';
  const secondaryMetricLabel = schema.metricColumns.find((c) => c.name === secondaryMetric)?.label ?? schema.metricColumns[1]?.label;

  const queries: string[] = [];
  if (primaryTemporal && primaryMetric) queries.push(`Show monthly ${metricLabel.toLowerCase()} trend over time`);
  if (primaryMetric && primaryDimension) queries.push(`Show total ${metricLabel.toLowerCase()} by ${dimensionLabel.toLowerCase()}`);
  if (primaryMetric && primaryDimension) queries.push(`Which ${dimensionLabel.toLowerCase()} has the highest average ${metricLabel.toLowerCase()}`);
  if (secondaryMetric && primaryMetric) queries.push(`Compare ${metricLabel.toLowerCase()} vs ${secondaryMetricLabel?.toLowerCase()}`);
  if (schema.metricColumns.length > 0) queries.push(`Show distribution of ${metricLabel.toLowerCase()}`);
  if (schema.dimensionColumns.length > 1 && primaryMetric) {
    const secondDim = schema.dimensionColumns.find((c) => c.name !== primaryDimension);
    if (secondDim) queries.push(`Break down ${metricLabel.toLowerCase()} by ${secondDim.label.toLowerCase()}`);
  }

  return Array.from(new Set(queries)).slice(0, 6);
}
