# 📊 ConvoBI — Conversational Business Intelligence System

> Ask business questions in plain English. Get interactive charts, AI insights, and pandas queries — instantly.

![ConvoBI Banner](https://img.shields.io/badge/ConvoBI-Conversational%20BI-6366f1?style=for-the-badge&logo=bar-chart)
![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript)
![Vite](https://img.shields.io/badge/Vite-7.2-646CFF?style=flat-square&logo=vite)
![Tailwind](https://img.shields.io/badge/Tailwind-4.1-38BDF8?style=flat-square&logo=tailwindcss)
![Recharts](https://img.shields.io/badge/Recharts-3.8-FF6384?style=flat-square)
![Python](https://img.shields.io/badge/Python-3.10+-3776AB?style=flat-square&logo=python)
![Streamlit](https://img.shields.io/badge/Streamlit-1.35+-FF4B4B?style=flat-square&logo=streamlit)

---

## 📋 Table of Contents

- [Overview](#-overview)
- [Features](#-features)
- [Project Structure](#-project-structure)
- [Dataset Schema](#-dataset-schema)
- [Tech Stack](#-tech-stack)
- [Frontend Setup (React + Vite)](#-frontend-setup-react--vite)
- [Backend Setup (Streamlit + Python)](#-backend-setup-streamlit--python)
- [Environment Variables](#-environment-variables)
- [10 Example Business Queries](#-10-example-business-queries)
- [Chart Selection Rules](#-chart-selection-rules)
- [AI Validation System](#-ai-validation-system)
- [Conversational Memory](#-conversational-memory)
- [Dynamic CSV Upload](#-dynamic-csv-upload)
- [LLM Response Format](#-llm-response-format)
- [Architecture Diagram](#-architecture-diagram)
- [Screenshots](#-screenshots)
- [Troubleshooting](#-troubleshooting)

---

## 🧠 Overview

**ConvoBI** is a full-stack Conversational Business Intelligence prototype that allows **non-technical users** to explore marketing data using plain English.

Instead of writing SQL or configuring BI tools, users simply type:

```
"Show monthly revenue by channel"
"Which campaign type has the highest ROI?"
"Compare conversion rates by target audience"
```

The system interprets the question, selects the best chart, runs the data aggregation, and generates AI-powered insights — all automatically.

---

## ✨ Features

| Feature | Description |
|---|---|
| 🗣️ **Natural Language Queries** | Type any business question in plain English |
| 🤖 **LLM-Powered Interpretation** | Gemini AI converts questions into structured JSON queries |
| 📊 **Automatic Chart Selection** | 5 rules determine the best visualization type automatically |
| 🧪 **Pre-Query Validation** | Blocks hallucinated fields before any query runs |
| 💬 **Conversational Memory** | Follow-up questions retain full context from previous turns |
| 📁 **Dynamic CSV Upload** | Upload any CSV — schema is auto-detected |
| 🔍 **Schema Explorer** | Inspect column types, stats, and sample values after upload |
| 🎛️ **Interactive Filters** | Filter by Channel, Campaign Type, Segment from the sidebar |
| 💡 **AI Insights** | Every chart comes with a plain-English AI-generated insight |
| 📋 **Pandas Code Export** | See the exact Python/pandas query that was generated |
| 🕓 **Query History** | All previous queries are saved in the session |
| 📱 **Responsive UI** | Works on desktop and tablet |

---

## 📁 Project Structure

```
convobi/
│
├── 📄 README.md                          ← You are here
├── 📄 index.html                         ← App entry point (sets title/fonts)
├── 📄 package.json                       ← Node dependencies
├── 📄 tsconfig.json                      ← TypeScript config
├── 📄 vite.config.ts                     ← Vite build config
│
├── 📁 src/
│   ├── 📄 App.tsx                        ← Root component, state orchestration
│   ├── 📄 main.tsx                       ← React entry point
│   ├── 📄 index.css                      ← Global styles + animations
│   │
│   ├── 📁 components/
│   │   ├── 📄 TopQueryBar.tsx            ← NL query input bar (sticky top)
│   │   ├── 📄 Sidebar.tsx                ← CSV uploader + preview + filters
│   │   ├── 📄 DashboardPanel.tsx         ← Main chart area + KPI cards
│   │   ├── 📄 DashboardChart.tsx         ← Recharts chart renderer
│   │   ├── 📄 InsightsSection.tsx        ← AI insights bottom panel
│   │   ├── 📄 ExampleQueriesPanel.tsx    ← 10 example queries browser
│   │   ├── 📄 ConversationThread.tsx     ← Chat-thread memory UI
│   │   ├── 📄 ContextBadge.tsx           ← Inherited context indicator
│   │   ├── 📄 ValidationErrorCard.tsx    ← Validation error display
│   │   ├── 📄 LLMResponseCard.tsx        ← Raw LLM JSON viewer
│   │   ├── 📄 SchemaPanel.tsx            ← Schema explorer panel
│   │   ├── 📄 InsightPanel.tsx           ← Per-chart insight panel
│   │   ├── 📄 QueryHistory.tsx           ← Session query history list
│   │   ├── 📄 StatsBar.tsx               ← Top stats bar
│   │   └── 📄 FileUpload.tsx             ← Drag-and-drop file uploader
│   │
│   ├── 📁 data/
│   │   ├── 📄 exampleQueries.ts          ← 10 business queries (metadata)
│   │   └── 📄 sampleData.ts             ← Built-in marketing dataset (500 rows)
│   │
│   └── 📁 utils/
│       ├── 📄 schemaEngine.ts            ← CSV schema auto-detection
│       ├── 📄 fieldRegistry.ts           ← Dynamic field registry
│       ├── 📄 validator.ts               ← Pre-query validation engine
│       ├── 📄 llmEngine.ts               ← LLM simulation + Gemini API
│       ├── 📄 queryEngine.ts             ← Query execution + data aggregation
│       ├── 📄 conversationMemory.ts      ← Session memory store
│       └── 📄 cn.ts                      ← Tailwind class utility
│
└── 📁 public/
    └── 📁 streamlit_backend/
        ├── 📄 app.py                     ← Full Streamlit + Pandas + Plotly app
        └── 📄 requirements.txt          ← Python dependencies
```

---

## 🗄️ Dataset Schema

The built-in marketing dataset contains **500 rows** and **16 columns**:

| Column | Type | Description | Example Values |
|---|---|---|---|
| `Campaign_ID` | Identifier | Unique campaign ID | `CAMP_001`, `CAMP_002` |
| `Campaign_Type` | Dimension | Type of campaign | `Social Media`, `Email`, `Search`, `Display` |
| `Target_Audience` | Dimension | Audience segment | `18-24`, `25-34`, `35-44`, `45-54`, `55+` |
| `Duration` | Metric | Campaign length (days) | `7`, `14`, `30`, `60`, `90` |
| `Channel_Used` | Dimension | Marketing channel | `YouTube`, `Google`, `Facebook`, `Instagram`, `Email` |
| `Impressions` | Metric | Total impressions | `10,000` – `5,000,000` |
| `Clicks` | Metric | Total clicks | `500` – `250,000` |
| `Leads` | Metric | Leads generated | `10` – `5,000` |
| `Conversions` | Metric | Total conversions | `5` – `2,500` |
| `Revenue` | Metric | Revenue generated ($) | `$1,000` – `$500,000` |
| `Acquisition_Cost` | Metric | Cost per acquisition ($) | `$5` – `$500` |
| `ROI` | Metric | Return on investment (%) | `-50%` – `400%` |
| `Language` | Dimension | Campaign language | `English`, `Spanish`, `French`, `German` |
| `Engagement_Score` | Metric | Engagement score (0–10) | `1.0` – `10.0` |
| `Customer_Segment` | Dimension | Customer segment | `Premium`, `Standard`, `Budget` |
| `Date` | Temporal | Campaign date | `2024-01-01` – `2024-12-31` |

---

## 🛠️ Tech Stack

### Frontend
| Technology | Version | Purpose |
|---|---|---|
| **React** | 19 | UI framework |
| **TypeScript** | 5.9 | Type safety |
| **Vite** | 7.2 | Build tool + dev server |
| **Tailwind CSS** | 4.1 | Utility-first styling |
| **Recharts** | 3.8 | Interactive charts |
| **Lucide React** | 0.577 | Icon library |
| **PapaParse** | 5.5 | CSV parsing |
| **date-fns** | 4.1 | Date formatting |

### Backend (Streamlit)
| Technology | Version | Purpose |
|---|---|---|
| **Python** | 3.10+ | Runtime |
| **Streamlit** | 1.35+ | Web UI framework |
| **Pandas** | 2.2+ | Data manipulation |
| **Plotly** | 5.22+ | Interactive charts |
| **Google Generative AI** | 0.7+ | Gemini LLM API |
| **NumPy** | 1.26+ | Numerical operations |

---

## 🚀 Frontend Setup (React + Vite)

### Prerequisites
- **Node.js** 18+ ([download](https://nodejs.org))
- **npm** 9+

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/your-org/convobi.git
cd convobi

# 2. Install dependencies
npm install

# 3. Start the development server
npm run dev
```

The app opens at **http://localhost:5173**

### Build for Production

```bash
npm run build
```

Output is in the `dist/` folder. The build is a **single self-contained HTML file** (via `vite-plugin-singlefile`).

### Preview Production Build

```bash
npm run preview
```

---

## 🐍 Backend Setup (Streamlit + Python)

The Streamlit backend lives in `public/streamlit_backend/`.

### Prerequisites
- **Python** 3.10+ ([download](https://python.org))
- **pip** 23+
- **Google Gemini API Key** ([get one free](https://aistudio.google.com/app/apikey))

### Installation

```bash
# 1. Navigate to the backend folder
cd public/streamlit_backend

# 2. Create a virtual environment (recommended)
python -m venv venv

# Activate it:
# macOS/Linux:
source venv/bin/activate
# Windows:
venv\Scripts\activate

# 3. Install Python dependencies
pip install -r requirements.txt

# 4. Set your Gemini API key (see Environment Variables section)
export GEMINI_API_KEY=your_api_key_here   # macOS/Linux
set GEMINI_API_KEY=your_api_key_here      # Windows CMD
$env:GEMINI_API_KEY="your_api_key_here"   # Windows PowerShell

# 5. Run the Streamlit app
streamlit run app.py
```

The Streamlit app opens at **http://localhost:8501**

### requirements.txt

```txt
streamlit>=1.35.0
pandas>=2.2.0
numpy>=1.26.0
plotly>=5.22.0
google-generativeai>=0.7.0
```

---

## 🔑 Environment Variables

### For the Streamlit backend

Create a `.env` file in `public/streamlit_backend/` or set the variable directly:

```env
GEMINI_API_KEY=your_google_gemini_api_key_here
```

Or set it inline when running:

```bash
GEMINI_API_KEY=your_key streamlit run app.py
```

### Getting a Gemini API Key (Free)

1. Go to [Google AI Studio](https://aistudio.google.com/app/apikey)
2. Sign in with your Google account
3. Click **"Create API Key"**
4. Copy the key and set it as `GEMINI_API_KEY`

> **Note:** The React frontend uses a **simulated LLM engine** by default — no API key needed. It faithfully replicates the JSON output format that a real Gemini API call would produce.

---

## 📊 10 Example Business Queries

These 10 queries are built into the app and cover the full range of marketing analytics use cases:

### 🟢 Simple (1–3)

| # | Query | Chart Type | Fields Used |
|---|---|---|---|
| 1 | **Show total revenue by marketing channel** | Bar | `Revenue` × `Channel_Used` |
| 2 | **Show monthly revenue trend** | Line | `Revenue` × `Date` (month) |
| 3 | **Show revenue share by campaign type** | Pie | `Revenue` × `Campaign_Type` |

### 🟡 Intermediate (4–6)

| # | Query | Chart Type | Fields Used |
|---|---|---|---|
| 4 | **Which campaign type has the highest ROI?** | Bar | `ROI` × `Campaign_Type` |
| 5 | **Compare conversion rates by target audience** | Bar | `Conversions` × `Target_Audience` |
| 6 | **Show engagement score trend over time** | Line | `Engagement_Score` × `Date` |

### 🔴 Advanced (7–10)

| # | Query | Chart Type | Fields Used |
|---|---|---|---|
| 7 | **Does higher spend correlate with more conversions?** | Scatter | `Acquisition_Cost` vs `Conversions` |
| 8 | **Top performing channels by impressions and clicks** | Bar | `Impressions` + `Clicks` × `Channel_Used` |
| 9 | **Which customer segment drives the most revenue?** | Pie | `Revenue` × `Customer_Segment` |
| 10 | **Compare ROI across languages and campaign types** | Bar | `ROI` × `Language` + `Campaign_Type` |

### Follow-up Query Examples (Conversational Memory)

```
Turn 1: "Show revenue by channel"
Turn 2: "Now filter only YouTube campaigns"
Turn 3: "Show ROI instead"
Turn 4: "Add a monthly breakdown"
```

---

## 📈 Chart Selection Rules

The system automatically picks the best chart type using 5 deterministic rules:

| Rule | Trigger Keywords | → Chart | Example Query |
|---|---|---|---|
| ⏱️ **Time Series** | month, weekly, quarterly, trend, over time, daily | **Line** | "Show monthly revenue trend" |
| 📊 **Category Comparison** | by channel, by type, by language, compare, across | **Bar** | "Revenue by channel" |
| 🥧 **Parts of Whole** | breakdown, distribution, share, proportion, split | **Pie** | "Revenue share by campaign type" |
| ✦ **Relationship** | vs, versus, correlation, against, scatter, impact | **Scatter** | "Spend vs conversions" |
| 🏆 **Performance** | top, best, highest, lowest, rank, leading, worst | **Bar** (sorted) | "Top channels by impressions" |

The LLM returns this exact JSON structure:

```json
{
  "pandas_query": "df.groupby('Channel_Used')['Revenue'].sum().reset_index()",
  "chart_type": "bar",
  "x": "Channel_Used",
  "y": "Revenue",
  "insight": "YouTube drives 34% of total revenue, outperforming all other channels..."
}
```

---

## 🛡️ AI Validation System

The system **blocks bad queries before they run** using a multi-stage validation gate:

```
User Query
    │
    ▼
┌──────────────────────────────────────────────────┐
│  VALIDATION GATE (runs BEFORE the LLM call)      │
│                                                  │
│  Stage 1 → Empty query check                     │
│  Stage 2 → Hallucinated field detection          │
│            (28 known-bad field patterns)         │
│  Stage 3 → Token extraction + registry lookup    │
│  Stage 4 → CSV schema validation                 │
│  Stage 5 → Return ValidationResult              │
└─────────────────┬──────────────────┬─────────────┘
                  │                  │
             INVALID              VALID
                  │                  │
                  ▼                  ▼
      ValidationErrorCard     callLLM() → chart
      "I cannot answer this   (normal pipeline)
       query because the
       dataset does not
       contain: [field]"
```

### What gets blocked:

```
❌ "Show profit margins"           → 'profit' not in dataset
❌ "Revenue by country"            → 'country' not in dataset
❌ "Monthly churn rate"            → 'churn' not in dataset
❌ "Click-through rate trend"      → 'CTR' not in dataset
❌ "Show sessions by device"       → 'sessions' not in dataset
```

### What passes:

```
✅ "Show revenue by channel"       → Revenue + Channel_Used ✓
✅ "Monthly ROI trend"             → ROI + Date ✓
✅ "Conversions by customer segment" → Conversions + Customer_Segment ✓
```

---

## 💬 Conversational Memory

The system maintains full session context across turns:

```typescript
interface ConversationTurn {
  id:        string;
  query:     string;          // raw user input
  resolved:  string;          // resolved full query
  metric:    string;          // e.g. "Revenue"
  dimension: string;          // e.g. "Channel_Used"
  filters:   Filter[];        // active filter set
  chartType: ChartType;       // chart that was shown
  timestamp: Date;
}
```

### Context resolution rules:

| Follow-up type | Example | System resolves |
|---|---|---|
| **Filter addition** | "Now filter only YouTube" | Keeps metric + dimension, adds `Channel_Used = YouTube` |
| **Metric swap** | "Show ROI instead" | Keeps dimension + filters, swaps metric to `ROI` |
| **Time grouping** | "Break it down by month" | Keeps metric + filters, changes dimension to `Date` → month |
| **Clear context** | "Start over" / "New query" | Resets all context |

---

## 📁 Dynamic CSV Upload

Upload **any CSV file** — the system auto-detects everything:

### Schema Detection Pipeline

```
CSV Upload
    │
    ▼
┌─────────────────────────────────────────────────┐
│  schemaEngine.ts                                │
│                                                 │
│  1. Parse CSV with PapaParse                    │
│  2. Sample up to 100 rows                       │
│  3. For each column:                            │
│     • Is it numeric? → metric                   │
│     • Is it a date? → temporal                  │
│     • Is it a string with low cardinality?      │
│       → dimension                               │
│     • Is it a unique ID? → identifier           │
│  4. Calculate per-column statistics:            │
│     • min, max, mean, nullCount                 │
│     • uniqueCount, sampleValues                 │
│  5. Build dynamic FieldRegistry                 │
│  6. Generate auto-suggested queries             │
└─────────────────────────────────────────────────┘
```

### Supported column types

| Detected Type | Tailwind Badge | Used As |
|---|---|---|
| `metric` | 🔵 Blue | Y-axis values, aggregation targets |
| `dimension` | 🟣 Purple | X-axis grouping, filter categories |
| `temporal` | 🟢 Green | Time-series X-axis, date grouping |
| `identifier` | ⚫ Gray | Excluded from queries (IDs) |

---

## 🏗️ Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                        USER INTERFACE                               │
│                                                                     │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │  STICKY TOP BAR — Natural Language Query Input               │   │
│  │  [ 🔍 Type a business question...              ] [Run ▶]     │   │
│  │  [ pill: Revenue by Channel ] [ pill: Monthly Trend ] ...    │   │
│  └──────────────────────────────────────────────────────────────┘   │
│                                                                     │
│  ┌──────────────┐  ┌────────────────────────────────────────────┐   │
│  │  LEFT SIDEBAR│  │  MAIN DASHBOARD                            │   │
│  │              │  │                                            │   │
│  │  📊 Dataset  │  │  [KPI] Revenue  Conversions  ROI  Clicks  │   │
│  │     Stats    │  │                                            │   │
│  │              │  │  ┌──────────────────────────────────────┐ │   │
│  │  📁 Upload   │  │  │  Chart-Type Rule Banner              │ │   │
│  │     CSV      │  │  │  📊 Category Comparison → Bar Chart  │ │   │
│  │              │  │  └──────────────────────────────────────┘ │   │
│  │  🗂️ Preview  │  │                                            │   │
│  │     Table    │  │  [Interactive Recharts Chart]              │   │
│  │              │  │                                            │   │
│  │  🎛️ Filters  │  │  [Chart] ←→ [LLM JSON] tab toggle         │   │
│  │    Channel   │  │                                            │   │
│  │    CampType  │  └────────────────────────────────────────────┘   │
│  │    Segment   │                                                    │
│  └──────────────┘  ┌────────────────────────────────────────────┐   │
│                    │  BOTTOM — AI INSIGHTS                       │   │
│                    │  [Narrative] [Live Stats] [Pandas Code]     │   │
│                    └────────────────────────────────────────────┘   │
│                                                                     │
│                    ┌────────────────────────────────────────────┐   │
│                    │  EXAMPLE QUERIES BROWSER (10 queries)       │   │
│                    │  [All] [Simple] [Intermediate] [Advanced]   │   │
│                    └────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
                                    │
                    ┌───────────────▼────────────────┐
                    │         QUERY PIPELINE          │
                    │                                │
                    │  1. validateQuery()             │
                    │     ↓ (if invalid → error UI)  │
                    │  2. resolveContext()            │
                    │     (conversation memory)       │
                    │     ↓                          │
                    │  3. callLLM()                  │
                    │     → returns JSON              │
                    │     ↓                          │
                    │  4. executeQuery()              │
                    │     (data aggregation)          │
                    │     ↓                          │
                    │  5. selectChart()               │
                    │     (5-rule engine)             │
                    │     ↓                          │
                    │  6. renderChart()               │
                    │     + generateInsight()         │
                    └────────────────────────────────┘
```

---

## 🖼️ Screenshots

### Main Dashboard
```
┌────────────────────────────────────────────────────────────────┐
│  📊 Revenue by Marketing Channel                               │
│  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━  │
│                                                                │
│  $500K ┤ ████████████                                         │
│  $400K ┤          ████████████                                │
│  $300K ┤                    ████████                          │
│  $200K ┤                            ████████                  │
│  $100K ┤                                    ████████          │
│        └──────────────────────────────────────────────────    │
│         YouTube  Google  Facebook  Instagram  Email           │
└────────────────────────────────────────────────────────────────┘
```

### Validation Error
```
┌────────────────────────────────────────────────────────────────┐
│  ⚠️  Query Validation Failed                                   │
│  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━  │
│                                                                │
│  "I cannot answer this query because the dataset does not      │
│  contain the required fields."                                 │
│                                                                │
│  ❌ Unresolved: profit                                         │
│     → Did you mean: Revenue, ROI, Acquisition_Cost?           │
│                                                                │
│  ✅ Suggested Queries:                                         │
│  • Show Revenue by channel                                     │
│  • Which campaign has highest ROI?                            │
└────────────────────────────────────────────────────────────────┘
```

---

## 🔧 Troubleshooting

### Frontend Issues

| Problem | Solution |
|---|---|
| `npm install` fails | Ensure Node.js 18+ is installed: `node --version` |
| Vite port conflict | Change port: `vite --port 3000` |
| TypeScript errors | Run `npx tsc --noEmit` to see all errors |
| Chart not rendering | Check browser console for Recharts errors |
| CSV not parsing | Ensure CSV has a header row and uses commas as delimiters |

### Streamlit Backend Issues

| Problem | Solution |
|---|---|
| `ModuleNotFoundError` | Run `pip install -r requirements.txt` inside the venv |
| Gemini API 403 error | Check `GEMINI_API_KEY` is set and valid |
| Streamlit port conflict | Run `streamlit run app.py --server.port 8502` |
| CSV upload fails | Check file is UTF-8 encoded, under 200MB |
| Empty chart rendered | Verify the dataset has data for the queried fields |

### Common Query Issues

| Problem | Solution |
|---|---|
| "Field not found" error | Check spelling — use exact column names from the schema |
| Chart renders wrong type | Add explicit chart hints: "line chart", "pie chart" |
| Empty result set | Check your filters — they may exclude all data |
| Follow-up loses context | Start a new query explicitly if you want to reset context |

---

## 📝 License

MIT License — free to use, modify, and distribute.

---

## 🙏 Acknowledgements

- [Google Generative AI](https://ai.google.dev/) — Gemini LLM API
- [Streamlit](https://streamlit.io/) — Python web app framework
- [Recharts](https://recharts.org/) — React chart library
- [Plotly](https://plotly.com/) — Python interactive charts
- [Lucide](https://lucide.dev/) — Icon library
- [Tailwind CSS](https://tailwindcss.com/) — Utility-first CSS

---

<div align="center">

**Built with ❤️ using React, TypeScript, Vite, Tailwind, Streamlit, Pandas, Plotly & Gemini AI**

[⬆ Back to Top](#-convobi--conversational-business-intelligence-system)

</div>
