import React from "react";
import { Clock, ChevronRight, Trash2 } from "lucide-react";

interface HistoryItem {
  id: string;
  query: string;
  timestamp: Date;
  chartType: string;
}

interface Props {
  history: HistoryItem[];
  onSelect: (query: string) => void;
  onClear: () => void;
}

const CHART_EMOJI: Record<string, string> = {
  bar: "📊",
  line: "📈",
  area: "🌊",
  pie: "🥧",
  scatter: "✦",
  table: "🗂️",
  composed: "🔀",
};

export const QueryHistory: React.FC<Props> = ({ history, onSelect, onClear }) => {
  if (!history.length) return null;

  return (
    <div className="bg-gray-800/30 border border-gray-700/40 rounded-2xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-700/40">
        <div className="flex items-center gap-2">
          <Clock size={14} className="text-gray-500" />
          <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Recent Queries</span>
        </div>
        <button
          onClick={onClear}
          className="flex items-center gap-1 text-xs text-gray-600 hover:text-red-400 transition-colors"
        >
          <Trash2 size={12} />
          Clear
        </button>
      </div>
      <div className="divide-y divide-gray-700/30 max-h-60 overflow-y-auto">
        {history.slice().reverse().map((item) => (
          <button
            key={item.id}
            onClick={() => onSelect(item.query)}
            className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-gray-700/30 transition-colors group"
          >
            <span className="text-base flex-shrink-0">{CHART_EMOJI[item.chartType] ?? "📊"}</span>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-gray-300 truncate group-hover:text-white transition-colors">{item.query}</p>
              <p className="text-xs text-gray-600 mt-0.5">
                {item.timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </p>
            </div>
            <ChevronRight size={14} className="text-gray-600 group-hover:text-indigo-400 flex-shrink-0 transition-colors" />
          </button>
        ))}
      </div>
    </div>
  );
};

export type { HistoryItem };
