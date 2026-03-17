/**
 * Shared date parsing utilities used across query execution and schema detection.
 */
const MONTH_NAMES: Record<string, string> = {
  jan:"01",feb:"02",mar:"03",apr:"04",may:"05",jun:"06",
  jul:"07",aug:"08",sep:"09",oct:"10",nov:"11",dec:"12",
  january:"01",february:"02",march:"03",april:"04",june:"06",
  july:"07",august:"08",september:"09",october:"10",november:"11",december:"12",
};

export function parseFlexibleDate(raw: unknown): Date | null {
  if (raw === null || raw === undefined || raw === "") return null;

  if (typeof raw === "number") {
    if (raw >= 1 && raw <= 60000) {
      const d = new Date(Date.UTC(1899, 11, 30) + raw * 86400000);
      if (!isNaN(d.getTime())) return d;
    }
    if (raw > 1_000_000_000_000) {
      const d = new Date(raw);
      if (!isNaN(d.getTime())) return d;
    }
    if (raw > 1_000_000_000) {
      const d = new Date(raw * 1000);
      if (!isNaN(d.getTime())) return d;
    }
    return null;
  }

  const s = String(raw).trim();
  if (!s) return null;

  const native = new Date(s);
  if (!isNaN(native.getTime())) return native;

  if (/^\d{8}$/.test(s)) {
    const d = new Date(`${s.slice(0,4)}-${s.slice(4,6)}-${s.slice(6,8)}`);
    if (!isNaN(d.getTime())) return d;
  }

  const ymMatch = s.match(/^(\d{4})[-\/.](\d{1,2})$/);
  if (ymMatch) {
    const d = new Date(`${ymMatch[1]}-${ymMatch[2].padStart(2,"0")}-01`);
    if (!isNaN(d.getTime())) return d;
  }

  const myMatch = s.match(/^(\d{1,2})[\/-](\d{4})$/);
  if (myMatch) {
    const d = new Date(`${myMatch[2]}-${myMatch[1].padStart(2,"0")}-01`);
    if (!isNaN(d.getTime())) return d;
  }

  const mY = s.match(/^([A-Za-z]+)[\s\-\/](\d{4})$/);
  if (mY) {
    const m = MONTH_NAMES[mY[1].toLowerCase()];
    if (m) {
      const d = new Date(`${mY[2]}-${m}-01`);
      if (!isNaN(d.getTime())) return d;
    }
  }

  const dMY = s.match(/^(\d{1,2})[\s\-\/]([A-Za-z]+)[\s\-\/](\d{4})$/);
  if (dMY) {
    const m = MONTH_NAMES[dMY[2].toLowerCase()];
    if (m) {
      const d = new Date(`${dMY[3]}-${m}-${dMY[1].padStart(2,"0")}`);
      if (!isNaN(d.getTime())) return d;
    }
  }

  const mDY = s.match(/^([A-Za-z]+)\s+(\d{1,2})[,\s]+(\d{4})$/);
  if (mDY) {
    const m = MONTH_NAMES[mDY[1].toLowerCase()];
    if (m) {
      const d = new Date(`${mDY[3]}-${m}-${mDY[2].padStart(2,"0")}`);
      if (!isNaN(d.getTime())) return d;
    }
  }

  const dmy = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
  if (dmy) {
    const [, p1, p2, p3] = dmy;
    const n1 = Number(p1);
    const n2 = Number(p2);
    if (n1 > 12) {
      const d = new Date(`${p3}-${p2.padStart(2,"0")}-${p1.padStart(2,"0")}`);
      if (!isNaN(d.getTime())) return d;
    }
    if (n2 > 12) {
      const d = new Date(`${p3}-${p1.padStart(2,"0")}-${p2.padStart(2,"0")}`);
      if (!isNaN(d.getTime())) return d;
    }
    const us = new Date(`${p3}-${p1.padStart(2,"0")}-${p2.padStart(2,"0")}`);
    if (!isNaN(us.getTime())) return us;
    const eu = new Date(`${p3}-${p2.padStart(2,"0")}-${p1.padStart(2,"0")}`);
    if (!isNaN(eu.getTime())) return eu;
  }

  const qA = s.match(/^(\d{4})[-\/\s]?Q(\d)$/i);
  const qB = s.match(/^Q(\d)[-\/\s]?(\d{4})$/i);
  if (qA) {
    const m = (Number(qA[2]) - 1) * 3 + 1;
    const d = new Date(`${qA[1]}-${String(m).padStart(2, "0")}-01`);
    if (!isNaN(d.getTime())) return d;
  }
  if (qB) {
    const m = (Number(qB[1]) - 1) * 3 + 1;
    const d = new Date(`${qB[2]}-${String(m).padStart(2, "0")}-01`);
    if (!isNaN(d.getTime())) return d;
  }

  return null;
}
