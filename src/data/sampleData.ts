/**
 * sampleData.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Generates 500 realistic marketing campaign records.
 *
 * DATA GENERATION PIPELINE (guaranteed non-zero at every stage):
 *
 *   Impressions  →  ×  CTR (1%–6%)         =  Clicks       (≥ 1)
 *   Clicks       →  ×  Lead Rate (15%–45%) =  Leads        (≥ 1)
 *   Leads        →  ×  Conv Rate (5%–20%)  =  Conversions  (≥ 1)
 *   Conversions  →  ×  Rev/conv ($80–$600) =  Revenue      (always > 0)
 *   Conversions  →  ×  Cost/conv ($15–60%) =  Acq. Cost    (always > 0 & < Revenue)
 *   (Revenue - Cost) / Cost × 100          =  ROI          (always defined)
 *
 * Fixed bugs vs. previous version:
 *   1. convRate (0.02–0.15) × tiny leads → Math.floor = 0  → Revenue = 0 for ~40% rows
 *      FIX: raised conv floor to 0.05, added Math.max(1, …) guard at every stage
 *   2. CTR range 0.01–0.08 on impressions up to 500K → extreme click variance
 *      FIX: impressions capped at 300K, CTR narrowed to 0.01–0.06
 *   3. cost = conversions × rand(10, 200) could exceed revenue → negative ROI noise
 *      FIX: costPerConv capped at 60 % of revenuePerConv so ROI is always positive
 * ─────────────────────────────────────────────────────────────────────────────
 */

export interface CampaignRecord {
  Campaign_ID:      string;
  Campaign_Type:    string;
  Target_Audience:  string;
  Duration:         number;
  Channel_Used:     string;
  Impressions:      number;
  Clicks:           number;
  Leads:            number;
  Conversions:      number;
  Revenue:          number;
  Acquisition_Cost: number;
  ROI:              number;
  Language:         string;
  Engagement_Score: number;
  Customer_Segment: string;
  Date:             string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
/** Integer in [min, max] inclusive */
function rand(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** Float in [min, max] rounded to `decimals` places */
function randFloat(min: number, max: number, decimals = 2): number {
  return parseFloat((Math.random() * (max - min) + min).toFixed(decimals));
}

/** Pick one element at random from an array */
function pickOne<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

// ─── Lookup tables ────────────────────────────────────────────────────────────
const campaignTypes = ["Email", "Social Media", "Search", "Display", "Influencer", "Content"];
const channels      = ["Email", "Facebook", "Google Ads", "Instagram", "YouTube", "Twitter", "LinkedIn", "TikTok"];
const audiences     = ["18-24", "25-34", "35-44", "45-54", "55+"];
const languages     = ["English", "Spanish", "French", "German", "Portuguese", "Mandarin"];
const segments      = ["Premium", "Mid-Market", "Budget", "Enterprise", "SMB"];

// ─── Date generator (spread 500 records evenly over 2 years) ─────────────────
function generateDate(index: number, total: number): string {
  const start    = new Date("2023-01-01").getTime();
  const end      = new Date("2024-12-31").getTime();
  const stepMs   = (end - start) / total;
  // add small random jitter (± half a step) so dates aren't perfectly uniform
  const jitter   = (Math.random() - 0.5) * stepMs;
  const ts       = Math.min(end, Math.max(start, start + index * stepMs + jitter));
  return new Date(ts).toISOString().split("T")[0];
}

// ─── Main generator ───────────────────────────────────────────────────────────
export function generateSampleData(count = 500): CampaignRecord[] {
  const data: CampaignRecord[] = [];

  for (let i = 0; i < count; i++) {

    // ── STEP 1: Impressions ──────────────────────────────────────────────────
    // Realistic campaign reach between 10 K and 300 K.
    // Previous range (5 K – 500 K) was too wide and caused extreme outliers.
    const impressions = rand(10_000, 300_000);

    // ── STEP 2: Clicks ───────────────────────────────────────────────────────
    // CTR: 1 % – 6 % (industry average is ~2–4 %).
    // Math.max(1, …) ensures clicks is never 0 even for tiny campaigns.
    const ctr    = randFloat(0.01, 0.06);
    const clicks = Math.max(1, Math.floor(impressions * ctr));

    // ── STEP 3: Leads ────────────────────────────────────────────────────────
    // 15 % – 45 % of people who clicked become identifiable leads.
    // Previous floor was 10 %, which rounded to 0 for small click counts.
    const leadRate = randFloat(0.15, 0.45);
    const leads    = Math.max(1, Math.floor(clicks * leadRate));

    // ── STEP 4: Conversions ───────────────────────────────────────────────────
    // FIX: convRate was 0.02 – 0.15 applied to already-small leads, collapsing
    //      Math.floor to 0 for ~40 % of rows → Revenue = 0, ROI = 0.
    //      New range: 0.05 – 0.20, guaranteed minimum of 1 conversion.
    const convRate    = randFloat(0.05, 0.20);
    const conversions = Math.max(1, Math.floor(leads * convRate));

    // ── STEP 5: Revenue & Acquisition Cost ───────────────────────────────────
    // Revenue per conversion: $80 – $600.
    // Cost per conversion: $15 – 60 % of revenue (ensures ROI is always > 0).
    // Previous: cost used rand(10, 200) independently → could exceed revenue.
    const revenuePerConv = rand(80, 600);
    const maxCostPerConv = Math.max(15, Math.floor(revenuePerConv * 0.60));
    const costPerConv    = rand(15, maxCostPerConv);
    const revenue        = conversions * revenuePerConv;
    const cost           = conversions * costPerConv;

    // ── STEP 6: ROI ───────────────────────────────────────────────────────────
    // cost is always > 0 (guaranteed by rand(15, …)), so no division-by-zero.
    const roi = parseFloat(((revenue - cost) / cost * 100).toFixed(2));

    data.push({
      Campaign_ID:      `C${String(i + 1).padStart(4, "0")}`,
      Campaign_Type:    pickOne(campaignTypes),
      Target_Audience:  pickOne(audiences),
      Duration:         rand(7, 90),
      Channel_Used:     pickOne(channels),
      Impressions:      impressions,
      Clicks:           clicks,
      Leads:            leads,
      Conversions:      conversions,
      Revenue:          revenue,
      Acquisition_Cost: cost,
      ROI:              roi,
      Language:         pickOne(languages),
      Engagement_Score: randFloat(1, 10),
      Customer_Segment: pickOne(segments),
      Date:             generateDate(i, count),
    });
  }

  return data;
}

export const SAMPLE_DATA = generateSampleData(500);
