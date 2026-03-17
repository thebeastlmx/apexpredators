import React from "react";
interface Props {
  data: Record<string, unknown>[];
}

// ── Safe number coercion ───────────────────────────────────────────────────────
// Handles: numbers, numeric strings ("1200"), comma-formatted ("1,200"),
// currency strings ("$1,200.50"), percentage strings ("45%"), empty strings.
function safeNum(v: unknown): number {
  if (v === null || v === undefined || v === "") return 0;
  if (typeof v === "number") return isNaN(v) || !isFinite(v) ? 0 : v;
  const cleaned = String(v)
    .replace(/\$/g, "")   // strip currency symbol
    .replace(/,/g, "")    // strip thousands separators  e.g. "1,234" → "1234"
    .replace(/%$/, "")    // strip trailing percent
    .trim();
  const n = parseFloat(cleaned);
  return isNaN(n) || !isFinite(n) ? 0 : n;
}

function fmt(n: number, prefix = "") {
  if (!isFinite(n) || isNaN(n)) return `${prefix}0`;
  if (n >= 1_000_000) return `${prefix}${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `${prefix}${(n / 1_000).toFixed(1)}K`;
  return `${prefix}${Math.round(n).toLocaleString()}`;
}

export const StatsBar: React.FC<Props> = ({ data }) => {
  // Cast to generic record so we can safely access columns from uploaded CSVs
  const rows = data as unknown as Record<string, unknown>[];

  const totalRevenue     = rows.reduce((s, r) => s + safeNum(r["Revenue"]),          0);
  const totalConversions = rows.reduce((s, r) => s + safeNum(r["Conversions"]),       0);
  const totalImpressions = rows.reduce((s, r) => s + safeNum(r["Impressions"]),       0);

  // ROI average: only include rows where ROI is a valid non-zero number
  const roiRows   = rows.map((r) => safeNum(r["ROI"])).filter((v) => isFinite(v) && v !== 0);
  const avgROI    = roiRows.length > 0 ? roiRows.reduce((a, b) => a + b, 0) / roiRows.length : 0;

  const stats = [
    { label: "Total Revenue", value: fmt(totalRevenue, "$"), color: "text-emerald-400", bg: "bg-emerald-400/10" },
    { label: "Total Conversions", value: fmt(totalConversions), color: "text-blue-400", bg: "bg-blue-400/10" },
    { label: "Avg ROI", value: `${avgROI.toFixed(1)}%`, color: "text-purple-400", bg: "bg-purple-400/10" },
    { label: "Total Impressions", value: fmt(totalImpressions), color: "text-amber-400", bg: "bg-amber-400/10" },
    { label: "Campaigns", value: data.length.toLocaleString(), color: "text-pink-400", bg: "bg-pink-400/10" },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      {stats.map((s) => (
        <div
          key={s.label}
          className={`${s.bg} border border-gray-700/40 rounded-xl px-4 py-3 flex flex-col gap-1`}
        >
          <span className="text-xs text-gray-500 font-medium uppercase tracking-wide">{s.label}</span>
          <span className={`text-xl font-bold ${s.color} font-mono`}>{s.value}</span>
        </div>
      ))}
    </div>
  );
};
