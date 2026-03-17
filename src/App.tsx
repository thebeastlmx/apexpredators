/**
 * App.tsx — ConvoBI  (Validation-gated edition)
 * ─────────────────────────────────────────────────────────────────────────────
 * Layout:
 *   ┌─────────────────────────────────────────────────────┐
 *   │  TOP BAR  — NL query input + quick-query pills       │
 *   ├──────────────┬──────────────────────────────────────┤
 *   │  LEFT        │  MAIN DASHBOARD                      │
 *   │  SIDEBAR     │  ─ KPI cards                         │
 *   │  • Upload    │  ─ Validation gate result            │
 *   │  • Preview   │  ─ Chart-type rule banner (on pass)  │
 *   │  • Filters   │  ─ Interactive chart (on pass)       │
 *   │              ├──────────────────────────────────────┤
 *   │              │  BOTTOM INSIGHTS (on pass)           │
 *   └──────────────┴──────────────────────────────────────┘
 *
 * Validation pipeline:
 *   userQuery → validateQuery() → [BLOCKED: ValidationErrorCard]
 *                               → [PASS: callLLM() → chart]
 *
 * The AI NEVER runs a query or invents data if validation fails.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { SAMPLE_DATA } from "./data/sampleData";
import { detectSchema, schemaToDynamicRegistry } from "./utils/schemaEngine";
import { buildSmartQueries } from "./utils/datasetHelpers";
import { setDynamicRegistry as setFieldDynamicRegistry, clearDynamicRegistry as clearFieldDynamicRegistry } from "./utils/fieldRegistry";
import { setDynamicRegistry as setLlmDynamicRegistry, clearDynamicRegistry as clearLlmDynamicRegistry } from "./utils/llmEngine";
import { executeQuery, QueryResult, QueryError } from "./utils/queryEngine";
import { TopQueryBar }        from "./components/TopQueryBar";
import { Sidebar, FilterState } from "./components/Sidebar";
import { DashboardPanel }     from "./components/DashboardPanel";
import { InsightsSection }    from "./components/InsightsSection";
import { ExecutiveOverview }  from "./components/ExecutiveOverview";
import { AICommandCenter } from "./components/AICommandCenter";
import { QueryHistory, HistoryItem } from "./components/QueryHistory";
import { ExampleQueriesPanel } from "./components/ExampleQueriesPanel";
import type { DataRow } from "./utils/types";

const LOADING_STEP_COUNT = 5;

export default function App() {
  // ── Dataset ───────────────────────────────────────────────────────────────
  const [rawData,          setRawData]          = useState<DataRow[]>(SAMPLE_DATA as unknown as DataRow[]);
  const [dataLabel,        setDataLabel]        = useState("Sample Dataset (500 records)");
  const [uploadedColumns,  setUploadedColumns]  = useState<string[] | undefined>(undefined);

  // ── Filters ───────────────────────────────────────────────────────────────
  const [filters, setFilters] = useState<FilterState>({
    channels:      [],
    campaignTypes: [],
    segments:      [],
  });

  // Filtered data (recomputed when rawData or filters change)
  const data = useMemo<DataRow[]>(() => {
    let d = rawData;
    if (filters.channels.length)      d = d.filter((r) => filters.channels.includes(String(r.Channel_Used ?? "")));
    if (filters.campaignTypes.length) d = d.filter((r) => filters.campaignTypes.includes(String(r.Campaign_Type ?? "")));
    if (filters.segments.length)      d = d.filter((r) => filters.segments.includes(String(r.Customer_Segment ?? "")));
    return d;
  }, [rawData, filters]);

  // ── Query state ───────────────────────────────────────────────────────────
  const [query,      setQuery]      = useState("");
  const [lastQuery,  setLastQuery]  = useState("");
  const [result,     setResult]     = useState<QueryResult | null>(null);
  const [queryError, setQueryError] = useState<QueryError | null>(null);
  const [loading,    setLoading]    = useState(false);
  const [loadStep,   setLoadStep]   = useState(0);
  const [history,    setHistory]    = useState<HistoryItem[]>([]);
  const activeRunIdRef = useRef(0);
  const timerRefs = useRef<number[]>([]);

  const clearPendingTimers = useCallback(() => {
    for (const timerId of timerRefs.current) {
      window.clearTimeout(timerId);
      window.clearInterval(timerId);
    }
    timerRefs.current = [];
  }, []);

  // ── Run query ─────────────────────────────────────────────────────────────
  const handleRunQuery = useCallback(
    (q: string) => {
      const trimmed = q.trim();
      if (!trimmed) return;

      clearPendingTimers();
      const runId = activeRunIdRef.current + 1;
      activeRunIdRef.current = runId;

      setLoading(true);
      setLoadStep(0);
      setQueryError(null);
      setLastQuery(trimmed);

      const interval = window.setInterval(() => {
        setLoadStep((s) => {
          if (s >= LOADING_STEP_COUNT - 2) {
            window.clearInterval(interval);
            return s;
          }
          return s + 1;
        });
      }, 260);
      timerRefs.current.push(interval);

      const totalTime = 1300 + Math.random() * 500;

      const completionTimer = window.setTimeout(() => {
        if (activeRunIdRef.current !== runId) return;

        window.clearInterval(interval);
        setLoadStep(LOADING_STEP_COUNT - 1);

        const finalizeTimer = window.setTimeout(() => {
          if (activeRunIdRef.current !== runId) return;

          const execResult = executeQuery(trimmed, data, uploadedColumns);

          if (execResult.ok) {
            setResult(execResult.result);
            setQueryError(null);
            setHistory((h) => [
              ...h,
              {
                id: `${Date.now()}-${runId}`,
                query: trimmed,
                timestamp: new Date(),
                chartType: execResult.result.chartType,
              },
            ]);
          } else {
            setQueryError(execResult.error);
          }

          setLoading(false);
          timerRefs.current = timerRefs.current.filter((timerId) => timerId !== interval && timerId !== completionTimer && timerId !== finalizeTimer);
        }, 250);

        timerRefs.current.push(finalizeTimer);
      }, totalTime);

      timerRefs.current.push(completionTimer);
    },
    [clearPendingTimers, data, uploadedColumns]
  );

  useEffect(() => () => {
    clearPendingTimers();
  }, [clearPendingTimers]);

  // Auto-run a demo query on first load
  useEffect(() => {
    handleRunQuery("Show monthly revenue trend over time");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Handlers ──────────────────────────────────────────────────────────────
  const handleSubmit     = () => handleRunQuery(query);
  const handleSuggestion = (q: string) => { setQuery(q); handleRunQuery(q); };
  const handleHistory    = (q: string) => { setQuery(q); handleRunQuery(q); };
  const handleRefresh    = () => handleRunQuery(lastQuery || "Show monthly revenue trend over time");

  const handleUpload = (uploaded: DataRow[], filename: string, columns: string[]) => {
    const schema = detectSchema(uploaded, filename);
    const dynamicRegistry = schemaToDynamicRegistry(schema);
    setFieldDynamicRegistry(dynamicRegistry, schema);
    setLlmDynamicRegistry(dynamicRegistry as any, filename);
    setRawData(uploaded);
    setUploadedColumns(columns);
    setDataLabel(`${filename} (${uploaded.length.toLocaleString()} records · ${columns.length} columns)`);
    setResult(null);
    setQueryError(null);
    setFilters({ channels: [], campaignTypes: [], segments: [] });

    const smartQuery = buildSmartQueries(uploaded, filename)[0];
    if (smartQuery) {
      window.setTimeout(() => handleRunQuery(smartQuery), 50);
    }
  };

  const handleResetData = () => {
    clearFieldDynamicRegistry();
    clearLlmDynamicRegistry();
    setRawData(SAMPLE_DATA as unknown as DataRow[]);
    setUploadedColumns(undefined);
    setDataLabel("Sample Dataset (500 records)");
    setResult(null);
    setQueryError(null);
    setFilters({ channels: [], campaignTypes: [], segments: [] });
  };

  return (
    <div className="min-h-screen bg-[#07080d] text-slate-100 flex flex-col">

      {/* ── Ambient background gradients ─────────────────────────────────── */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute top-0 left-1/3 w-[600px] h-[400px] bg-indigo-600/[0.04] rounded-full blur-[120px]" />
        <div className="absolute bottom-1/4 right-1/4 w-[500px] h-[400px] bg-purple-600/[0.04] rounded-full blur-[100px]" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[300px] bg-fuchsia-600/[0.025] rounded-full blur-[130px]" />
        {/* Red ambient for when there's a validation error */}
        {queryError && (
          <div className="absolute top-1/3 right-1/3 w-[400px] h-[300px] bg-red-600/[0.03] rounded-full blur-[100px] transition-opacity duration-500" />
        )}
      </div>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* TOP: Query input bar (sticky)                                      */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <div className="sticky top-0 z-50">
        <TopQueryBar
          query={query}
          loading={loading}
          dataLabel={dataLabel}
          hasError={!!queryError}
          onQueryChange={setQuery}
          onSubmit={handleSubmit}
          onSuggestion={handleSuggestion}
        />
      </div>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* BODY: Sidebar + Main                                               */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <div className="relative z-10 flex flex-1 min-h-0">

        {/* ── Left sidebar ─────────────────────────────────────────────── */}
        <div className="hidden lg:flex flex-col w-[280px] xl:w-[300px] flex-shrink-0 sticky top-[108px] h-[calc(100vh-108px)] overflow-y-auto">
          <Sidebar
            data={data}
            dataLabel={dataLabel}
            filters={filters}
            onUpload={handleUpload}
            onResetData={handleResetData}
            onFilterChange={setFilters}
          />
        </div>

        {/* ── Main content area ─────────────────────────────────────────── */}
        <main className="flex-1 min-w-0 px-4 py-5 lg:px-5 xl:px-6 space-y-5">

          <AICommandCenter
            data={data}
            filename={dataLabel}
            lastQuery={lastQuery}
            loading={loading}
            result={queryError ? null : result}
            onSuggestion={handleSuggestion}
          />

          {/* ── Main dashboard ──────────────────────────────────────────── */}
          <DashboardPanel
            result={queryError ? null : result}
            queryError={queryError}
            loading={loading}
            loadStep={loadStep}
            data={data}
            lastQuery={lastQuery}
            onRefresh={handleRefresh}
            onSuggestion={handleSuggestion}
          />

          {/* ── Executive overview: more always-on charts ───────────────── */}
          {!loading && data.length > 0 && (
            <ExecutiveOverview data={data} filename={dataLabel} />
          )}

          {/* ── Bottom: AI Insights (only on success) ───────────────────── */}
          {!queryError && result && !loading && (
            <InsightsSection result={result} />
          )}

          {/* ── Example Queries Panel ────────────────────────────────────── */}
          {!loading && (
            <ExampleQueriesPanel
              onRunQuery={handleSuggestion}
              currentQuery={lastQuery}
              isLoading={loading}
            />
          )}

          {/* ── Query history ────────────────────────────────────────────── */}
          {history.length > 0 && !loading && (
            <div className="animate-fade-in">
              <QueryHistory
                history={history}
                onSelect={handleHistory}
                onClear={() => setHistory([])}
              />
            </div>
          )}

          {/* Footer */}
          <footer className="text-center py-6 text-[11px] text-slate-700 border-t border-white/[0.03] mt-4">
            <span className="gradient-text font-semibold">ConvoBI</span>
            <span className="mx-2 text-slate-800">·</span>
            <span>Conversational Business Intelligence</span>
            <span className="mx-2 text-slate-800">·</span>
            <span>React · Recharts · Schema-validated LLM Pipeline</span>
          </footer>
        </main>
      </div>

    </div>
  );
}
