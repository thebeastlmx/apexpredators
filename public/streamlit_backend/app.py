"""
ConvoBI — Conversational Business Intelligence System
=====================================================
Full Streamlit + Pandas + Plotly + Google Gemini prototype.

Run:
    streamlit run app.py
"""

import os
import io
import json
import textwrap
import traceback

import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import streamlit as st

# ─── Google Gemini ────────────────────────────────────────────────────────────
try:
    import google.generativeai as genai
    GEMINI_AVAILABLE = True
except ImportError:
    GEMINI_AVAILABLE = False

# ══════════════════════════════════════════════════════════════════════════════
# PAGE CONFIG
# ══════════════════════════════════════════════════════════════════════════════
st.set_page_config(
    page_title="ConvoBI – Conversational BI",
    page_icon="📊",
    layout="wide",
    initial_sidebar_state="expanded",
)

# ══════════════════════════════════════════════════════════════════════════════
# CUSTOM CSS
# ══════════════════════════════════════════════════════════════════════════════
st.markdown("""
<style>
    /* Global */
    html, body, [class*="css"] { font-family: 'Inter', sans-serif; }
    .main { background: #0f1117; }
    .stApp { background: linear-gradient(135deg, #0f1117 0%, #1a1b2e 100%); }

    /* Sidebar */
    [data-testid="stSidebar"] {
        background: #161822 !important;
        border-right: 1px solid #2d2d3d;
    }

    /* Cards */
    .metric-card {
        background: linear-gradient(135deg, #1e2030, #252740);
        border: 1px solid #3d3f5a;
        border-radius: 16px;
        padding: 20px;
        text-align: center;
    }
    .metric-value { font-size: 2rem; font-weight: 800; color: #818cf8; }
    .metric-label { font-size: 0.75rem; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.08em; }

    /* Insight box */
    .insight-box {
        background: linear-gradient(135deg, #1e1b4b, #2d2361);
        border: 1px solid #4338ca44;
        border-radius: 16px;
        padding: 20px;
        margin-top: 16px;
    }
    .insight-box h4 { color: #a5b4fc; margin-bottom: 8px; }
    .insight-box p  { color: #d1d5db; font-size: 0.92rem; line-height: 1.7; }

    /* Code block */
    .code-block {
        background: #0d1117;
        border: 1px solid #30363d;
        border-radius: 12px;
        padding: 16px;
        font-family: 'Courier New', monospace;
        font-size: 0.82rem;
        color: #79c0ff;
        overflow-x: auto;
        white-space: pre;
    }

    /* Buttons */
    .stButton > button {
        background: linear-gradient(135deg, #6366f1, #8b5cf6) !important;
        color: white !important;
        border: none !important;
        border-radius: 12px !important;
        padding: 12px 28px !important;
        font-weight: 600 !important;
        font-size: 0.95rem !important;
        transition: all 0.2s !important;
    }
    .stButton > button:hover {
        transform: translateY(-1px) !important;
        box-shadow: 0 8px 25px rgba(99, 102, 241, 0.35) !important;
    }

    /* Text input */
    .stTextInput > div > div > input {
        background: #1e2030 !important;
        border: 1px solid #3d3f5a !important;
        border-radius: 12px !important;
        color: white !important;
        padding: 14px 18px !important;
        font-size: 1rem !important;
    }

    /* Plotly chart container */
    .js-plotly-plot { border-radius: 16px !important; overflow: hidden; }

    /* Divider */
    hr { border-color: #2d2d3d !important; }

    /* Hide Streamlit branding */
    #MainMenu, footer, header { visibility: hidden; }
</style>
""", unsafe_allow_html=True)

# ══════════════════════════════════════════════════════════════════════════════
# CONSTANTS
# ══════════════════════════════════════════════════════════════════════════════
DATASET_COLUMNS = [
    "Campaign_ID", "Campaign_Type", "Target_Audience", "Duration",
    "Channel_Used", "Impressions", "Clicks", "Leads", "Conversions",
    "Revenue", "Acquisition_Cost", "ROI", "Language", "Engagement_Score",
    "Customer_Segment", "Date"
]

NUMERIC_COLS = [
    "Duration", "Impressions", "Clicks", "Leads", "Conversions",
    "Revenue", "Acquisition_Cost", "ROI", "Engagement_Score"
]

CATEGORICAL_COLS = [
    "Campaign_Type", "Target_Audience", "Channel_Used",
    "Language", "Customer_Segment"
]

CHART_COLORS = px.colors.qualitative.Bold

# ══════════════════════════════════════════════════════════════════════════════
# SAMPLE DATA GENERATOR
# ══════════════════════════════════════════════════════════════════════════════
@st.cache_data
def generate_sample_data(n: int = 500) -> pd.DataFrame:
    import numpy as np
    rng = np.random.default_rng(42)

    campaign_types = ["Email", "Social Media", "Search", "Display", "Influencer", "Content"]
    channels       = ["Email", "Facebook", "Google Ads", "Instagram", "YouTube", "Twitter", "LinkedIn", "TikTok"]
    audiences      = ["18-24", "25-34", "35-44", "45-54", "55+"]
    languages      = ["English", "Spanish", "French", "German", "Portuguese", "Mandarin"]
    segments       = ["Premium", "Mid-Market", "Budget", "Enterprise", "SMB"]

    impressions     = rng.integers(5_000, 500_000, n)
    ctr             = rng.uniform(0.01, 0.08, n)
    clicks          = (impressions * ctr).astype(int)
    leads           = (clicks * rng.uniform(0.1, 0.4, n)).astype(int)
    conversions     = (leads * rng.uniform(0.02, 0.15, n)).astype(int)
    revenue         = conversions * rng.integers(50, 800, n)
    acq_cost        = conversions * rng.integers(10, 200, n)
    roi             = np.where(acq_cost > 0, (revenue - acq_cost) / acq_cost * 100, 0)
    dates           = pd.date_range("2023-01-01", periods=n, freq="D")[:n]

    df = pd.DataFrame({
        "Campaign_ID":      [f"C{i+1:04d}" for i in range(n)],
        "Campaign_Type":    rng.choice(campaign_types, n),
        "Target_Audience":  rng.choice(audiences, n),
        "Duration":         rng.integers(7, 91, n),
        "Channel_Used":     rng.choice(channels, n),
        "Impressions":      impressions,
        "Clicks":           clicks,
        "Leads":            leads,
        "Conversions":      conversions,
        "Revenue":          revenue,
        "Acquisition_Cost": acq_cost,
        "ROI":              roi.round(2),
        "Language":         rng.choice(languages, n),
        "Engagement_Score": rng.uniform(1, 10, n).round(2),
        "Customer_Segment": rng.choice(segments, n),
        "Date":             dates.strftime("%Y-%m-%d"),
    })
    return df

# ══════════════════════════════════════════════════════════════════════════════
# GEMINI LLM INTEGRATION
# ══════════════════════════════════════════════════════════════════════════════
def init_gemini(api_key: str):
    """Initialize Gemini with provided API key."""
    genai.configure(api_key=api_key)
    return genai.GenerativeModel("gemini-1.5-flash")

def ask_gemini_for_query(model, user_question: str, columns: list) -> dict:
    """
    Use Gemini to convert a natural language question into a structured
    pandas query specification.
    """
    prompt = f"""
You are a data analyst AI. Convert the user's business question into a structured
JSON specification for a pandas DataFrame query.

DataFrame columns: {columns}

User question: "{user_question}"

Return ONLY valid JSON (no markdown, no explanation) with this structure:
{{
  "operation": "groupby_agg" | "filter" | "value_counts" | "describe" | "top_n",
  "group_by": "<column_name or null>",
  "metric": "<numeric_column_name>",
  "aggregation": "sum" | "mean" | "count" | "max" | "min",
  "filter_col": "<column or null>",
  "filter_val": "<value or null>",
  "time_group": "month" | "quarter" | "year" | null,
  "sort_desc": true | false,
  "limit": <integer or null>,
  "chart_type": "bar" | "line" | "pie" | "area" | "scatter" | "histogram" | "box",
  "title": "<descriptive chart title>",
  "x_label": "<x axis label>",
  "y_label": "<y axis label>"
}}
"""
    response = model.generate_content(prompt)
    raw = response.text.strip()
    # Strip markdown code fences if present
    if raw.startswith("```"):
        raw = "\n".join(raw.split("\n")[1:])
    if raw.endswith("```"):
        raw = "\n".join(raw.split("\n")[:-1])
    return json.loads(raw)

def ask_gemini_for_insights(model, user_question: str, summary: str) -> str:
    """Generate natural language insights from query results."""
    prompt = f"""
You are a senior business analyst. Based on the following data summary, provide
3-5 concise, actionable business insights in plain English. Use bullet points.
Focus on patterns, anomalies, top performers, and recommendations.

Original question: "{user_question}"
Data summary:
{summary}

Keep insights brief, sharp, and business-focused. Use emojis sparingly.
"""
    response = model.generate_content(prompt)
    return response.text.strip()

# ══════════════════════════════════════════════════════════════════════════════
# FALLBACK NLP PARSER (no Gemini)
# ══════════════════════════════════════════════════════════════════════════════
def fallback_parse_query(question: str) -> dict:
    """Rule-based NLP parser when Gemini is unavailable."""
    q = question.lower()

    METRIC_MAP = {
        "revenue": "Revenue", "sales": "Revenue", "income": "Revenue",
        "clicks": "Clicks", "click": "Clicks",
        "impressions": "Impressions", "reach": "Impressions",
        "leads": "Leads", "lead": "Leads",
        "conversions": "Conversions", "conversion": "Conversions",
        "roi": "ROI", "return": "ROI",
        "cost": "Acquisition_Cost", "spend": "Acquisition_Cost",
        "engagement": "Engagement_Score", "score": "Engagement_Score",
    }
    GROUP_MAP = {
        "channel": "Channel_Used", "platform": "Channel_Used",
        "campaign type": "Campaign_Type", "type": "Campaign_Type",
        "audience": "Target_Audience", "age": "Target_Audience",
        "language": "Language",
        "segment": "Customer_Segment", "customer segment": "Customer_Segment",
        "month": "Date", "monthly": "Date", "quarter": "Date",
        "quarterly": "Date", "year": "Date", "yearly": "Date",
    }
    AGG_MAP = {
        "total": "sum", "sum": "sum",
        "average": "mean", "avg": "mean", "mean": "mean",
        "count": "count", "number": "count",
        "max": "max", "highest": "max", "top": "max",
        "min": "min", "lowest": "min",
    }
    CHART_MAP = {
        "pie": "pie", "breakdown": "pie", "distribution": "pie",
        "line": "line", "trend": "line", "over time": "line",
        "area": "area", "scatter": "scatter", "correlation": "scatter",
        "bar": "bar", "histogram": "histogram",
    }
    TIME_MAP = {
        "month": "month", "monthly": "month",
        "quarter": "quarter", "quarterly": "quarter",
        "year": "year", "yearly": "year", "annual": "year",
    }

    metric = "Revenue"
    for kw, col in METRIC_MAP.items():
        if kw in q:
            metric = col
            break

    group_by = "Channel_Used"
    time_group = None
    for kw, col in GROUP_MAP.items():
        if kw in q:
            group_by = col
            if kw in TIME_MAP:
                time_group = TIME_MAP[kw]
                group_by = "Date"
            break

    aggregation = "sum"
    for kw, agg in AGG_MAP.items():
        if kw in q:
            aggregation = agg
            break

    chart_type = "bar"
    if group_by == "Date":
        chart_type = "area"
    elif metric in ["ROI", "Engagement_Score"]:
        chart_type = "bar"
    for kw, ct in CHART_MAP.items():
        if kw in q:
            chart_type = ct
            break

    agg_label = {"sum": "Total", "mean": "Average", "count": "Count", "max": "Max", "min": "Min"}.get(aggregation, "Total")
    metric_label = metric.replace("_", " ")
    group_label = (time_group or group_by).replace("_", " ")
    title = f"{agg_label} {metric_label} by {group_label.title()}"

    return {
        "operation": "groupby_agg",
        "group_by": group_by,
        "metric": metric,
        "aggregation": aggregation,
        "filter_col": None,
        "filter_val": None,
        "time_group": time_group,
        "sort_desc": True,
        "limit": None,
        "chart_type": chart_type,
        "title": title,
        "x_label": group_label.title(),
        "y_label": metric_label,
    }

# ══════════════════════════════════════════════════════════════════════════════
# PANDAS QUERY EXECUTOR
# ══════════════════════════════════════════════════════════════════════════════
def execute_pandas_query(df: pd.DataFrame, spec: dict) -> tuple[pd.DataFrame, str]:
    """
    Execute the query spec against the DataFrame.
    Returns (result_df, pandas_code_string).
    """
    lines = ["import pandas as pd", ""]
    result = df.copy()
    lines.append("df = pd.read_csv('campaign_data.csv')")

    # Filter
    if spec.get("filter_col") and spec.get("filter_val"):
        fc, fv = spec["filter_col"], spec["filter_val"]
        if fc in result.columns:
            result = result[result[fc].astype(str) == str(fv)]
            lines.append(f"df = df[df['{fc}'] == '{fv}']")

    group_by  = spec.get("group_by")
    metric    = spec.get("metric", "Revenue")
    agg       = spec.get("aggregation", "sum")
    time_grp  = spec.get("time_group")
    sort_desc = spec.get("sort_desc", True)
    limit     = spec.get("limit")

    if metric not in result.columns:
        metric = "Revenue"

    # Time bucketing
    if group_by == "Date" and time_grp:
        result["Date"] = pd.to_datetime(result["Date"], errors="coerce")
        lines.append("df['Date'] = pd.to_datetime(df['Date'])")
        if time_grp == "month":
            result["period"] = result["Date"].dt.to_period("M").astype(str)
            lines.append("df['period'] = df['Date'].dt.to_period('M').astype(str)")
        elif time_grp == "quarter":
            result["period"] = result["Date"].dt.to_period("Q").astype(str)
            lines.append("df['period'] = df['Date'].dt.to_period('Q').astype(str)")
        elif time_grp == "year":
            result["period"] = result["Date"].dt.year.astype(str)
            lines.append("df['period'] = df['Date'].dt.year.astype(str)")
        else:
            result["period"] = result["Date"].dt.to_period("W").astype(str)
            lines.append("df['period'] = df['Date'].dt.to_period('W').astype(str)")
        group_by = "period"

    # Aggregation
    if group_by and group_by in result.columns:
        agg_fn = {"sum": "sum", "mean": "mean", "count": "count", "max": "max", "min": "min"}.get(agg, "sum")
        result = result.groupby(group_by)[metric].agg(agg_fn).reset_index()
        lines.append(f"result = df.groupby('{group_by}')['{metric}'].{agg_fn}().reset_index()")

        if sort_desc:
            result = result.sort_values(metric, ascending=False)
            lines.append(f"result = result.sort_values('{metric}', ascending=False)")
        else:
            result = result.sort_values(group_by)
            lines.append(f"result = result.sort_values('{group_by}')")

        if limit:
            result = result.head(int(limit))
            lines.append(f"result = result.head({limit})")
    else:
        result = result[[metric]].describe().reset_index()
        lines.append(f"result = df[['{metric}']].describe().reset_index()")

    lines.append("print(result)")
    return result, "\n".join(lines)

# ══════════════════════════════════════════════════════════════════════════════
# CHART RENDERER
# ══════════════════════════════════════════════════════════════════════════════
PLOTLY_TEMPLATE = dict(
    template="plotly_dark",
    paper_bgcolor="rgba(0,0,0,0)",
    plot_bgcolor="rgba(0,0,0,0)",
    font=dict(color="#d1d5db", family="Inter"),
    margin=dict(t=60, b=60, l=60, r=30),
)

def render_chart(df: pd.DataFrame, spec: dict) -> go.Figure:
    """Build a Plotly figure from the result DataFrame and spec."""
    chart_type = spec.get("chart_type", "bar")
    x_col = df.columns[0]
    y_col = df.columns[1] if len(df.columns) > 1 else df.columns[0]
    title = spec.get("title", "Dashboard")
    x_label = spec.get("x_label", str(x_col))
    y_label = spec.get("y_label", str(y_col))

    kwargs = dict(
        data_frame=df,
        x=x_col,
        y=y_col,
        title=title,
        labels={x_col: x_label, y_col: y_label},
        color_discrete_sequence=CHART_COLORS,
    )

    try:
        if chart_type == "bar":
            fig = px.bar(**kwargs, color=x_col, text_auto=".2s")
            fig.update_traces(textposition="outside", marker_line_width=0, selector=dict(type="bar"))
        elif chart_type == "line":
            fig = px.line(**kwargs, markers=True)
            fig.update_traces(line_width=2.5, marker_size=7)
        elif chart_type == "area":
            fig = px.area(**kwargs)
            fig.update_traces(line_width=2.5)
        elif chart_type == "pie":
            fig = px.pie(df, names=x_col, values=y_col, title=title,
                         color_discrete_sequence=CHART_COLORS, hole=0.4)
            fig.update_traces(textposition="inside", textinfo="percent+label")
        elif chart_type == "scatter":
            fig = px.scatter(**kwargs, size=y_col, color=x_col, size_max=40)
        elif chart_type == "histogram":
            fig = px.histogram(df, x=y_col, title=title, color_discrete_sequence=CHART_COLORS)
        elif chart_type == "box":
            fig = px.box(df, x=x_col, y=y_col, title=title, color_discrete_sequence=CHART_COLORS)
        else:
            fig = px.bar(**kwargs, color=x_col)

        fig.update_layout(
            **PLOTLY_TEMPLATE,
            title=dict(text=title, font=dict(size=18, color="#e5e7eb"), x=0.02),
            xaxis=dict(gridcolor="#1f2937", tickangle=-30),
            yaxis=dict(gridcolor="#1f2937"),
            showlegend=(chart_type in ["pie", "bar"]),
            legend=dict(bgcolor="rgba(0,0,0,0)", font=dict(color="#9ca3af")),
        )
        return fig

    except Exception as e:
        # Fallback: simple bar
        fig = px.bar(df, x=df.columns[0], y=df.columns[1] if len(df.columns) > 1 else df.columns[0],
                     title=f"Error rendering {chart_type}: {e}")
        fig.update_layout(**PLOTLY_TEMPLATE)
        return fig

# ══════════════════════════════════════════════════════════════════════════════
# FALLBACK INSIGHT GENERATOR
# ══════════════════════════════════════════════════════════════════════════════
def fallback_insights(df: pd.DataFrame, spec: dict) -> str:
    """Generate rule-based insights when Gemini is unavailable."""
    if df.empty:
        return "• No data found for this query."

    x_col = df.columns[0]
    y_col = df.columns[1] if len(df.columns) > 1 else df.columns[0]
    metric = spec.get("metric", y_col)

    vals   = df[y_col].values
    labels = df[x_col].values
    max_v, min_v = vals.max(), vals.min()
    avg_v  = vals.mean()
    max_l  = labels[vals.argmax()]
    min_l  = labels[vals.argmin()]
    above  = (vals > avg_v).sum()
    pct_diff = ((max_v - min_v) / min_v * 100) if min_v > 0 else 0

    def fmt(v):
        if metric in ["Revenue", "Acquisition_Cost"]:
            return f"${v:,.0f}"
        if metric == "ROI":
            return f"{v:.1f}%"
        if v >= 1_000_000:
            return f"{v/1_000_000:.1f}M"
        if v >= 1_000:
            return f"{v/1_000:.1f}K"
        return f"{v:,.1f}"

    lines = [
        f"📈 **{max_l}** is the top performer with {fmt(max_v)}.",
        f"📉 **{min_l}** has the lowest value at {fmt(min_v)}.",
        f"📊 Average {metric.replace('_', ' ')} across all groups: **{fmt(avg_v)}**.",
        f"🔍 **{above} of {len(vals)}** groups are above average.",
    ]
    if pct_diff > 50:
        lines.append(f"⚠️ High variance: top performer exceeds bottom by **{pct_diff:.0f}%**.")
    else:
        lines.append(f"✅ Performance is relatively consistent (spread: {pct_diff:.0f}%).")
    return "\n\n".join(lines)

# ══════════════════════════════════════════════════════════════════════════════
# KPI SUMMARY BAR
# ══════════════════════════════════════════════════════════════════════════════
def render_kpi_bar(df: pd.DataFrame):
    total_revenue = df["Revenue"].sum()
    total_conv    = df["Conversions"].sum()
    avg_roi       = df["ROI"].mean()
    total_impr    = df["Impressions"].sum()
    n_campaigns   = len(df)

    cols = st.columns(5)
    kpis = [
        ("💰", "Total Revenue",      f"${total_revenue:,.0f}", "#10b981"),
        ("🎯", "Total Conversions",  f"{total_conv:,}",        "#3b82f6"),
        ("📈", "Avg ROI",            f"{avg_roi:.1f}%",        "#8b5cf6"),
        ("👁️", "Total Impressions",  f"{total_impr/1e6:.1f}M", "#f59e0b"),
        ("📋", "Campaigns",          f"{n_campaigns:,}",       "#ec4899"),
    ]
    for col, (icon, label, value, color) in zip(cols, kpis):
        col.markdown(f"""
        <div class="metric-card">
            <div style="font-size:1.8rem">{icon}</div>
            <div class="metric-value" style="color:{color}">{value}</div>
            <div class="metric-label">{label}</div>
        </div>
        """, unsafe_allow_html=True)

# ══════════════════════════════════════════════════════════════════════════════
# MAIN APP
# ══════════════════════════════════════════════════════════════════════════════
def main():
    # ── Session state ──────────────────────────────────────────────────────
    if "query_history" not in st.session_state:
        st.session_state.query_history = []
    if "gemini_model" not in st.session_state:
        st.session_state.gemini_model = None
    if "df" not in st.session_state:
        st.session_state.df = generate_sample_data()

    # ── Sidebar ────────────────────────────────────────────────────────────
    with st.sidebar:
        st.markdown("## 📊 ConvoBI")
        st.markdown("*Conversational Business Intelligence*")
        st.divider()

        # Gemini API Key
        st.markdown("### 🤖 AI Engine")
        api_key = st.text_input(
            "Google Gemini API Key",
            type="password",
            placeholder="AIza...",
            help="Get your key at https://makersuite.google.com/app/apikey"
        )
        if api_key and GEMINI_AVAILABLE:
            try:
                st.session_state.gemini_model = init_gemini(api_key)
                st.success("✅ Gemini connected")
            except Exception as e:
                st.error(f"❌ {e}")
                st.session_state.gemini_model = None
        elif not GEMINI_AVAILABLE:
            st.info("💡 Install `google-generativeai` for LLM features. Using rule-based NLP.")

        st.divider()

        # Dataset upload
        st.markdown("### 📁 Dataset")
        uploaded = st.file_uploader("Upload CSV", type=["csv"])
        if uploaded:
            try:
                df_up = pd.read_csv(uploaded)
                st.session_state.df = df_up
                st.success(f"✅ Loaded {len(df_up):,} rows × {len(df_up.columns)} cols")
            except Exception as e:
                st.error(f"Error: {e}")

        if st.button("🔄 Reset Sample Data", use_container_width=True):
            st.session_state.df = generate_sample_data()
            st.success("Sample data loaded!")

        st.divider()

        # Query history
        if st.session_state.query_history:
            st.markdown("### 🕒 Recent Queries")
            for i, q in enumerate(reversed(st.session_state.query_history[-8:])):
                if st.button(f"↩ {q[:42]}…" if len(q) > 42 else f"↩ {q}",
                             key=f"hist_{i}", use_container_width=True):
                    st.session_state.prefill_query = q
                    st.rerun()

        st.divider()
        st.markdown("""
        <div style="font-size:0.72rem; color:#6b7280; text-align:center">
            ConvoBI v1.0<br>
            React + Streamlit + Plotly<br>
            Powered by Google Gemini
        </div>
        """, unsafe_allow_html=True)

    # ── Main content ───────────────────────────────────────────────────────
    df = st.session_state.df

    # Header
    st.markdown("""
    <h1 style="font-size:2.4rem; font-weight:800; background:linear-gradient(135deg,#6366f1,#8b5cf6,#ec4899);
               -webkit-background-clip:text; -webkit-text-fill-color:transparent; margin-bottom:4px">
        Conversational Business Intelligence
    </h1>
    <p style="color:#9ca3af; font-size:1.05rem; margin-bottom:24px">
        Ask business questions in plain English → Get interactive dashboards instantly
    </p>
    """, unsafe_allow_html=True)

    # KPI bar
    render_kpi_bar(df)
    st.markdown("<br>", unsafe_allow_html=True)

    # ── Query input ────────────────────────────────────────────────────────
    prefill = st.session_state.pop("prefill_query", "")

    col_input, col_btn = st.columns([5, 1])
    with col_input:
        user_query = st.text_input(
            "🔍 Ask a business question",
            value=prefill,
            placeholder="e.g. Show monthly revenue by channel, Average ROI by customer segment…",
            label_visibility="collapsed",
        )
    with col_btn:
        run = st.button("Generate →", use_container_width=True)

    # Suggested queries
    st.markdown("**Quick questions:**")
    suggestions = [
        "Show monthly revenue by channel",
        "Total conversions by campaign type",
        "Average ROI by customer segment",
        "Clicks by target audience",
        "Revenue trend by quarter",
        "Engagement score by language",
    ]
    cols = st.columns(len(suggestions))
    for col, sug in zip(cols, suggestions):
        if col.button(sug, key=f"sug_{sug}", use_container_width=True):
            user_query = sug
            run = True

    st.divider()

    # ── Execute query ──────────────────────────────────────────────────────
    if run and user_query.strip():
        st.session_state.query_history.append(user_query.strip())

        with st.spinner("🧠 Analyzing your question…"):
            try:
                # Parse intent
                if st.session_state.gemini_model:
                    cols_list = list(df.columns)
                    spec = ask_gemini_for_query(
                        st.session_state.gemini_model,
                        user_query,
                        cols_list
                    )
                else:
                    spec = fallback_parse_query(user_query)

                # Execute pandas query
                result_df, pandas_code = execute_pandas_query(df, spec)

                if result_df.empty:
                    st.warning("⚠️ Query returned no results. Try rephrasing your question.")
                    st.stop()

                # Chart
                st.markdown(f"### 📊 {spec.get('title', 'Dashboard')}")
                fig = render_chart(result_df, spec)
                st.plotly_chart(fig, use_container_width=True)

                # Two-column: data table + insights
                col_data, col_insight = st.columns([1, 1])

                with col_data:
                    st.markdown("#### 📋 Query Results")
                    st.dataframe(
                        result_df.style.format(
                            {c: "{:,.2f}" for c in result_df.select_dtypes("number").columns}
                        ),
                        use_container_width=True, height=300
                    )

                with col_insight:
                    st.markdown("#### 💡 AI Insights")
                    if st.session_state.gemini_model:
                        with st.spinner("Generating insights…"):
                            summary = result_df.to_string(index=False)
                            insights = ask_gemini_for_insights(
                                st.session_state.gemini_model,
                                user_query,
                                summary
                            )
                    else:
                        insights = fallback_insights(result_df, spec)

                    st.markdown(f"""
                    <div class="insight-box">
                        <h4>🤖 Analysis</h4>
                        <p>{insights.replace(chr(10), '<br>')}</p>
                    </div>
                    """, unsafe_allow_html=True)

                # Pandas code
                with st.expander("🐍 Equivalent Pandas Code", expanded=False):
                    st.code(pandas_code, language="python")

                # Spec details (debug)
                with st.expander("⚙️ Query Specification (JSON)", expanded=False):
                    st.json(spec)

            except json.JSONDecodeError:
                st.error("❌ Failed to parse LLM response as JSON. Try rephrasing your question.")
            except KeyError as e:
                st.error(f"❌ Column not found: {e}. Available columns: {list(df.columns)}")
            except Exception as e:
                st.error(f"❌ Error: {e}")
                with st.expander("Stack trace"):
                    st.code(traceback.format_exc())

    elif not user_query.strip() and run:
        st.warning("Please enter a question first.")

    # ── Dataset preview ────────────────────────────────────────────────────
    with st.expander("📁 Dataset Preview", expanded=False):
        st.markdown(f"**{len(df):,} rows × {len(df.columns)} columns**")
        col1, col2 = st.columns(2)
        with col1:
            st.dataframe(df.head(20), use_container_width=True, height=300)
        with col2:
            st.dataframe(df.describe().round(2), use_container_width=True, height=300)

if __name__ == "__main__":
    main()
