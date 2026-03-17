import { QueryResult, ChartType } from './queryEngine';

export interface ChartVariant {
  id: string;
  label: string;
  chartType: ChartType;
  reason: string;
  badge: string;
  result: QueryResult;
}

function inferTimeLike(value: unknown): boolean {
  const s = String(value ?? '').trim();
  if (!s) return false;
  return /^(\d{4}[-\/]\d{1,2}|\d{4}|Q[1-4]\s*\d{4}|\d{4}\s*Q[1-4]|[A-Za-z]{3,9}\s+\d{4})$/i.test(s);
}

function cloneWithChartType(result: QueryResult, chartType: ChartType, titleSuffix: string): QueryResult {
  return {
    ...result,
    chartType,
    title: `${result.title} — ${titleSuffix}`,
  };
}

export function buildChartVariants(result: QueryResult): ChartVariant[] {
  const variants: ChartVariant[] = [];
  const firstX = result.data[0]?.[result.xKey];
  const isTimeSeries = inferTimeLike(firstX) || result.ruleId === 'time_series';
  const pointCount = result.data.length;

  variants.push({
    id: 'primary',
    label: 'Recommended',
    chartType: result.chartType,
    reason: 'Best match for the detected query intent.',
    badge: 'AI Pick',
    result,
  });

  if (!result.isMultiSeries) {
    const addSingle = (id: string, label: string, chartType: ChartType, reason: string, badge: string) => {
      if (variants.some((v) => v.chartType === chartType)) return;
      variants.push({
        id,
        label,
        chartType,
        reason,
        badge,
        result: cloneWithChartType(result, chartType, label),
      });
    };

    if (isTimeSeries) {
      addSingle('line', 'Trend Line', 'line', 'Shows movement and turning points clearly over time.', 'Trend');
      addSingle('area', 'Area View', 'area', 'Highlights overall volume while preserving the time trend.', 'Volume');
      addSingle('bar', 'Column View', 'bar', 'Makes month-to-month comparisons easier when values are close.', 'Compare');
    } else {
      addSingle('bar', 'Bar Ranking', 'bar', 'Best for precise category comparisons and rankings.', 'Compare');
      if (pointCount <= 12) {
        addSingle('pie', 'Share Split', 'pie', 'Useful for a compact share-of-total breakdown.', 'Share');
      }
      addSingle('table', 'Table View', 'table', 'Lets you inspect the exact underlying values.', 'Exact');
      if (pointCount <= 20) {
        addSingle('line', 'Connected View', 'line', 'Helpful for spotting a rise/fall pattern across ordered categories.', 'Pattern');
      }
    }
  } else {
    const baseType: ChartType = result.chartType === 'line' ? 'line' : 'bar';
    if (!variants.some((v) => v.chartType === baseType)) {
      variants.push({
        id: baseType,
        label: baseType === 'line' ? 'Grouped Trend' : 'Grouped Comparison',
        chartType: baseType,
        reason: 'Shows each series side by side for the same query result.',
        badge: 'Series',
        result: cloneWithChartType(result, baseType, baseType === 'line' ? 'Grouped Trend' : 'Grouped Comparison'),
      });
    }

    if (baseType !== 'bar') {
      variants.push({
        id: 'multi-bar',
        label: 'Grouped Bars',
        chartType: 'bar',
        reason: 'Makes cross-series comparisons easier at each x-axis position.',
        badge: 'Compare',
        result: cloneWithChartType(result, 'bar', 'Grouped Bars'),
      });
    }

    if (baseType !== 'line' && pointCount <= 24) {
      variants.push({
        id: 'multi-line',
        label: 'Multi-Line',
        chartType: 'line',
        reason: 'Good for following how each series changes across the axis.',
        badge: 'Trend',
        result: cloneWithChartType(result, 'line', 'Multi-Line'),
      });
    }

    variants.push({
      id: 'multi-table',
      label: 'Data Table',
      chartType: 'table',
      reason: 'Useful for inspecting every series value in a dense result.',
      badge: 'Exact',
      result: cloneWithChartType(result, 'table', 'Data Table'),
    });
  }

  return variants.slice(0, 4);
}
