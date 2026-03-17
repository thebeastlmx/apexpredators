/**
 * Sidebar.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Left sidebar with three collapsible panels:
 *   1. CSV Upload / dataset switcher
 *   2. Dataset preview (first N rows as mini-table)
 *   3. Active filters (channel, campaign type, segment)
 * ─────────────────────────────────────────────────────────────────────────────
 */
import React, { useRef, useState, useMemo } from "react";
import {
  Upload, Database, Table2, SlidersHorizontal, ChevronDown, ChevronUp,
  CheckCircle, AlertCircle, FileText, RefreshCw, X, Filter, Eye,
} from "lucide-react";
import { parseCSVWithHeaders } from "../utils/queryEngine";
import { profileDataset, formatValue } from "../utils/datasetHelpers";
import type { DataRow } from "../utils/types";


// ── Types ─────────────────────────────────────────────────────────────────────
export interface FilterState {
  channels: string[];
  campaignTypes: string[];
  segments: string[];
}

interface Props {
  data: DataRow[];
  dataLabel: string;
  filters: FilterState;
  onUpload: (data: DataRow[], filename: string, columns: string[]) => void;
  onResetData: () => void;
  onFilterChange: (filters: FilterState) => void;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmt(n: number, prefix = "") {
  if (n >= 1_000_000) return `${prefix}${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `${prefix}${(n / 1_000).toFixed(1)}K`;
  return `${prefix}${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

// ── Sub-component: section accordion ─────────────────────────────────────────
function SidebarSection({
  icon, title, badge, defaultOpen = true, children,
}: {
  icon: React.ReactNode;
  title: string;
  badge?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="section-card overflow-hidden">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-4 py-3.5 hover:bg-white/[0.02] transition-colors group"
      >
        <div className="flex items-center gap-2.5">
          <div className="text-indigo-400">{icon}</div>
          <span className="text-sm font-semibold text-slate-200">{title}</span>
          {badge && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-400 border border-indigo-500/25">
              {badge}
            </span>
          )}
        </div>
        <span className="text-slate-600 group-hover:text-slate-400 transition-colors">
          {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </span>
      </button>
      {open && (
        <div className="border-t border-white/[0.04] px-4 py-4">
          {children}
        </div>
      )}
    </div>
  );
}

// ── Sub-component: filter chip ────────────────────────────────────────────────
function FilterChip({
  label, active, onClick,
}: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`filter-tag ${active ? "active" : ""} flex items-center gap-1 transition-all`}
    >
      {active && <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 inline-block" />}
      {label}
    </button>
  );
}

// ── Main sidebar ──────────────────────────────────────────────────────────────
export const Sidebar: React.FC<Props> = ({
  data, dataLabel, filters, onUpload, onResetData, onFilterChange,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging]   = useState(false);
  const [uploadStatus, setUploadStatus] = useState<"idle" | "success" | "error">("idle");
  const [uploadMsg,    setUploadMsg]    = useState("");
  const [previewRows,  setPreviewRows]  = useState(5);

  // Unique filter options from dataset
  const channelOptions = useMemo(() => [...new Set(data.map((r) => String(r["Channel_Used"] ?? "")).filter(Boolean))].sort(), [data]);
  const typeOptions = useMemo(() => [...new Set(data.map((r) => String(r["Campaign_Type"] ?? "")).filter(Boolean))].sort(), [data]);
  const segmentOptions = useMemo(() => [...new Set(data.map((r) => String(r["Customer_Segment"] ?? "")).filter(Boolean))].sort(), [data]);

  const handleFile = (file: File) => {
    if (!file.name.endsWith(".csv")) {
      setUploadStatus("error"); setUploadMsg("Please upload a .csv file."); return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const { records, columns } = parseCSVWithHeaders(text);
        if (records.length === 0) {
          setUploadStatus("error"); setUploadMsg("CSV appears to be empty or malformed."); return;
        }
        setUploadStatus("success");
        setUploadMsg(`${records.length.toLocaleString()} records loaded from "${file.name}"`);
        onUpload(records, file.name, columns);
      } catch {
        setUploadStatus("error"); setUploadMsg("Failed to parse CSV — check the file format.");
      }
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault(); setDragging(false);
    const f = e.dataTransfer.files[0]; if (f) handleFile(f);
  };

  // Toggle filter helper
  const toggle = (
    key: keyof FilterState,
    value: string
  ) => {
    const current = filters[key] as string[];
    const updated  = current.includes(value)
      ? current.filter((v) => v !== value)
      : [...current, value];
    onFilterChange({ ...filters, [key]: updated });
  };

  const clearAllFilters = () =>
    onFilterChange({ channels: [], campaignTypes: [], segments: [] });

  const activeFilterCount =
    filters.channels.length + filters.campaignTypes.length + filters.segments.length;

  const num = (v: unknown) => { const n = Number(String(v ?? "").replace(/[$,%]/g, "").replace(/,/g, "")); return Number.isFinite(n) ? n : 0; };

  const datasetProfile = useMemo(() => profileDataset(data as any), [data]);
  const primaryMetric = datasetProfile.schema.primaryMetricColumn;
  const secondaryMetric = datasetProfile.schema.metricColumns.find((c) => c.name !== primaryMetric?.name) ?? null;
  const tertiaryMetric = datasetProfile.schema.metricColumns.find((c) => c.name !== primaryMetric?.name && c.name !== secondaryMetric?.name) ?? null;

  // Preview columns (limit to key ones)
  const PREVIEW_COLS = useMemo(() => {
    const preferred = ["Channel_Used", "Campaign_Type", "Revenue", "ROI", "Conversions"];
    const all = Object.keys(data[0] ?? {});
    const preferredPresent = preferred.filter((c) => all.includes(c));
    return (preferredPresent.length ? preferredPresent : all.slice(0, 5));
  }, [data]);

  return (
    <aside className="sidebar-panel h-full flex flex-col gap-3 p-3 overflow-y-auto">

      {/* ── Dataset overview pill ─────────────────────────────────────────── */}
      <div className="section-card px-4 py-3.5 flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database size={14} className="text-indigo-400" />
            <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Dataset</span>
          </div>
          <button
            onClick={onResetData}
            className="flex items-center gap-1 text-[11px] text-slate-600 hover:text-indigo-400 transition-colors"
            title="Reset to sample data"
          >
            <RefreshCw size={10} /> Reset
          </button>
        </div>

        <p className="text-[11px] text-indigo-400 font-medium truncate">{dataLabel}</p>

        {/* Mini stat row */}
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { label: primaryMetric?.label ?? "Rows", value: primaryMetric ? formatValue(datasetProfile.metricTotals[primaryMetric.name] ?? 0, primaryMetric.unit) : fmt(data.length), color: "text-emerald-400" },
            { label: secondaryMetric?.label ?? "Cols", value: secondaryMetric ? formatValue(datasetProfile.metricTotals[secondaryMetric.name] ?? 0, secondaryMetric.unit) : fmt(datasetProfile.schema.columns.length), color: "text-blue-400" },
            { label: tertiaryMetric ? `Avg ${tertiaryMetric.label}` : "Groups", value: tertiaryMetric ? formatValue(datasetProfile.metricAverages[tertiaryMetric.name] ?? 0, tertiaryMetric.unit) : fmt(datasetProfile.schema.dimensionColumns.length), color: "text-purple-400" },
          ].map((s) => (
            <div key={s.label} className="bg-white/[0.03] rounded-lg px-2 py-2 text-center border border-white/[0.04]">
              <p className={`text-sm font-bold font-mono ${s.color}`}>{s.value}</p>
              <p className="text-[10px] text-slate-600 mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── CSV Upload ───────────────────────────────────────────────────────── */}
      <SidebarSection icon={<Upload size={14} />} title="Upload Dataset">
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          className={`
            cursor-pointer border-2 border-dashed rounded-xl p-5 text-center transition-all
            ${dragging
              ? "border-indigo-500 bg-indigo-500/10 scale-[1.01]"
              : "border-slate-700/60 hover:border-indigo-500/50 hover:bg-white/[0.02]"}
          `}
        >
          <input
            ref={inputRef} type="file" accept=".csv" className="hidden"
            onChange={(e) => { if (e.target.files?.[0]) handleFile(e.target.files[0]); }}
          />
          <div className={`w-10 h-10 rounded-xl mx-auto mb-3 flex items-center justify-center transition-all
            ${dragging ? "bg-indigo-500/20 border border-indigo-500/40" : "bg-white/[0.04] border border-white/[0.06]"}`}
          >
            <Upload size={18} className={dragging ? "text-indigo-400" : "text-slate-500"} />
          </div>
          <p className="text-sm font-medium text-slate-300">
            Drop CSV <span className="text-indigo-400">or click to browse</span>
          </p>
          <p className="text-[11px] text-slate-600 mt-1">Upload any CSV. Schema is detected automatically.</p>
        </div>

        {uploadStatus !== "idle" && (
          <div className={`mt-2.5 flex items-start gap-2 px-3 py-2.5 rounded-xl text-xs font-medium ${
            uploadStatus === "success"
              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
              : "bg-red-500/10 text-red-400 border border-red-500/20"
          }`}>
            {uploadStatus === "success"
              ? <CheckCircle size={13} className="flex-shrink-0 mt-0.5" />
              : <AlertCircle size={13} className="flex-shrink-0 mt-0.5" />}
            <span>{uploadMsg}</span>
          </div>
        )}

        <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-slate-600">
          <FileText size={11} />
          <span>The app will infer columns, metrics, dimensions, and dates from your CSV.</span>
        </div>
      </SidebarSection>

      {/* ── Dataset Preview ──────────────────────────────────────────────────── */}
      <SidebarSection icon={<Table2 size={14} />} title="Dataset Preview" badge={`${data.length} rows`}>
        <div className="overflow-auto rounded-xl border border-white/[0.05] max-h-56">
          <table className="w-full text-xs data-table">
            <thead>
              <tr className="border-b border-white/[0.05]">
                {PREVIEW_COLS.map((col) => (
                  <th key={col} className="px-2.5 py-2 text-left text-slate-500 font-semibold uppercase tracking-wider whitespace-nowrap text-[10px]">
                    {String(col).replace(/_/g, " ")}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.slice(0, previewRows).map((row, i) => (
                <tr key={i} className="border-b border-white/[0.03] hover:bg-white/[0.02] transition-colors">
                  {PREVIEW_COLS.map((col) => {
                    const val = row[col as keyof typeof row];
                    const numeric = num(val);
                    const isNum = typeof val === "number" || (typeof val === "string" && String(val).trim() !== "" && !Number.isNaN(Number(String(val).replace(/[$,%]/g, "").replace(/,/g, ""))));
                    const isMoney = /revenue|sales|cost|amount|price|spend/i.test(String(col));
                    const isROI   = /roi|rate|margin|percent|pct/i.test(String(col));
                    return (
                      <td key={col} className="px-2.5 py-2 whitespace-nowrap">
                        <span className={
                          isNum
                            ? isMoney ? "text-emerald-400 font-mono" :
                              isROI   ? "text-purple-400 font-mono"  :
                                        "text-blue-400 font-mono"
                            : "text-slate-300"
                        }>
                          {isNum
                            ? isMoney ? fmt(numeric, "$") :
                              isROI   ? `${numeric.toFixed(1)}%` :
                                        fmt(numeric)
                            : String(val)}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Show more/less */}
        {data.length > 5 && (
          <button
            onClick={() => setPreviewRows((v) => v === 5 ? 15 : 5)}
            className="mt-2.5 flex items-center gap-1.5 text-[11px] text-slate-500 hover:text-indigo-400 transition-colors mx-auto"
          >
            <Eye size={11} />
            {previewRows === 5 ? `Show more rows` : `Show fewer rows`}
          </button>
        )}
      </SidebarSection>

      {/* ── Filters ──────────────────────────────────────────────────────────── */}
      <SidebarSection
        icon={<SlidersHorizontal size={14} />}
        title="Filters"
        badge={activeFilterCount > 0 ? `${activeFilterCount} active` : undefined}
      >
        {activeFilterCount > 0 && (
          <button
            onClick={clearAllFilters}
            className="mb-3 flex items-center gap-1.5 text-[11px] text-rose-400/80 hover:text-rose-400 transition-colors"
          >
            <X size={10} /> Clear all filters
          </button>
        )}

        <div className="space-y-4">
          {/* Channel filter */}
          <div>
            <div className="flex items-center gap-1.5 mb-2">
              <Filter size={10} className="text-slate-600" />
              <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Channel</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {channelOptions.length > 0 ? channelOptions.map((ch) => (
                <FilterChip
                  key={ch} label={ch}
                  active={filters.channels.includes(ch)}
                  onClick={() => toggle("channels", ch)}
                />
              )) : <p className="text-[11px] text-slate-600">No Channel_Used column in this dataset.</p>}
            </div>
          </div>

          {/* Campaign type filter */}
          <div>
            <div className="flex items-center gap-1.5 mb-2">
              <Filter size={10} className="text-slate-600" />
              <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Campaign Type</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {typeOptions.length > 0 ? typeOptions.map((t) => (
                <FilterChip
                  key={t} label={t}
                  active={filters.campaignTypes.includes(t)}
                  onClick={() => toggle("campaignTypes", t)}
                />
              )) : <p className="text-[11px] text-slate-600">No Campaign_Type column in this dataset.</p>}
            </div>
          </div>

          {/* Segment filter */}
          <div>
            <div className="flex items-center gap-1.5 mb-2">
              <Filter size={10} className="text-slate-600" />
              <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Customer Segment</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {segmentOptions.length > 0 ? segmentOptions.map((s) => (
                <FilterChip
                  key={s} label={s}
                  active={filters.segments.includes(s)}
                  onClick={() => toggle("segments", s)}
                />
              )) : <p className="text-[11px] text-slate-600">No Customer_Segment column in this dataset.</p>}
            </div>
          </div>
        </div>

        {activeFilterCount > 0 && (
          <div className="mt-4 px-3 py-2.5 rounded-xl bg-indigo-500/8 border border-indigo-500/15 text-[11px] text-indigo-400">
            <span className="font-semibold">{activeFilterCount} filter{activeFilterCount !== 1 ? "s" : ""} active</span>
            {" "}· Queries will use filtered data
          </div>
        )}
      </SidebarSection>

    </aside>
  );
};
