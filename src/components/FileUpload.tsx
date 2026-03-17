import React, { useRef, useState } from "react";
import { Upload, FileText, CheckCircle, AlertCircle } from "lucide-react";
import { parseCSV } from "../utils/queryEngine";
import type { DataRow } from "../utils/types";

interface Props {
  onUpload: (data: DataRow[], filename: string) => void;
}

export const FileUpload: React.FC<Props> = ({ onUpload }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState<"idle" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  const handleFile = (file: File) => {
    if (!file.name.endsWith(".csv")) {
      setStatus("error");
      setMessage("Please upload a CSV file.");
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const data = parseCSV(text);
        if (data.length === 0) {
          setStatus("error");
          setMessage("CSV appears to be empty or malformed.");
          return;
        }
        setStatus("success");
        setMessage(`Loaded ${data.length.toLocaleString()} records from "${file.name}"`);
        onUpload(data, file.name);
      } catch {
        setStatus("error");
        setMessage("Failed to parse CSV. Please check the file format.");
      }
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  return (
    <div className="space-y-2">
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={`
          cursor-pointer border-2 border-dashed rounded-xl p-5 text-center transition-all
          ${dragging ? "border-indigo-500 bg-indigo-500/10" : "border-gray-700/60 hover:border-indigo-500/50 hover:bg-gray-800/30"}
        `}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".csv"
          className="hidden"
          onChange={(e) => { if (e.target.files?.[0]) handleFile(e.target.files[0]); }}
        />
        <Upload size={22} className="mx-auto mb-2 text-gray-500" />
        <p className="text-sm text-gray-400 font-medium">Drop CSV here or <span className="text-indigo-400">browse</span></p>
        <p className="text-xs text-gray-600 mt-1">Supports marketing campaign datasets</p>
      </div>

      {status !== "idle" && (
        <div className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium ${
          status === "success"
            ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
            : "bg-red-500/10 text-red-400 border border-red-500/20"
        }`}>
          {status === "success"
            ? <><CheckCircle size={13} /> {message}</>
            : <><AlertCircle size={13} /> {message}</>}
        </div>
      )}

      <div className="flex items-center gap-2 text-xs text-gray-600">
        <FileText size={11} />
        <span>Expected columns: Campaign_ID, Channel_Used, Revenue, Conversions, ROI…</span>
      </div>
    </div>
  );
};
