// ===== הגדרות שכר =====
const SETTINGS = {
  security:  { rate: 65, mealPerHour: 4, fixedHours: 8 }, // fixedHours = תוספת קבועה בחודש (8 שעות ב-100%)
  appraisal: { rate: 50, fixedHours: 0 }
};

// ===== מסים לשנת 2026 (לעדכן כל שנה) =====
const TAX = {
  // מדרגות מס הכנסה חודשיות
  brackets: [
    { upTo: 7010,     rate: 10 },
    { upTo: 10060,    rate: 14 },
    { upTo: 19000,    rate: 20 },
    { upTo: 25100,    rate: 31 },
    { upTo: 46690,    rate: 35 },
    { upTo: 60130,    rate: 47 },
    { upTo: Infinity, rate: 50 }
  ],
  creditPointValue: 242,   // שווי נקודת זיכוי לחודש
  pensionCreditRate: 35,   // זיכוי ממס על הפקדת עובד לפנסיה (%)
  pensionCreditMaxPct: 7,  // הזיכוי עד 7% מהשכר
  blThreshold: 7703,       // עד הסכום הזה – שיעור מופחת
  blMax: 51910,            // תקרה לביטוח לאומי
  blLow: 1.04,             // ביטוח לאומי עובד – מופחת (%)
  blHigh: 7,               // ביטוח לאומי עובד – מלא (%)
  healthLow: 3.23,         // מס בריאות – מופחת (%)
  healthHigh: 5.17         // מס בריאות – מלא (%)
};

// ===== מנוע החישוב =====

// "06:30" → 390 דקות
function timeToMinutes(t) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

// שבת: שישי 16:00 עד מוצ"ש 04:00
function isShabbat(dt) {
  const day = dt.getDay();
  const h = dt.getHours();
  if (day === 5 && h >= 16) return true;
  if (day === 6) return true;
  if (day === 0 && h < 4) return true;
  return false;
}

// כלכלה: 14:00 עד 06:00
function isMealTime(dt) {
  const h = dt.getHours();
  return h >= 14 || h < 6;
}

// שעות לילה: 22:00 עד 06:00
function isNightTime(dt) {
  const h = dt.getHours();
  return h >= 22 || h < 6;
}

// חישוב רגיל של משמרת: שעות, שעות לפי אחוז, שכר, כלכלה וסה"כ
function calcBaseShift(shift) {
  const result = { hours: 0, byRate: {}, pay: 0, meal: 0, total: 0 };
  const rate = SETTINGS[shift.job].rate;

  // יום עיון / אימון ירי / חופשה: 8 שעות ב-100%, בלי כלכלה
  if (shift.type === 'training' || shift.type === 'vacation') {
    result.hours = 8;
    result.byRate[100] = 8;
    result.pay = 8 * rate;
    result.total = result.pay;
    return result;
  }

  // מחלה: יום 1 ללא תשלום, ימים 2–3 ב-50%, מיום 4 ב-100% (8 שעות, בלי כלכלה)
  if (shift.type === 'sick') {
    if (shift.sickDay === 1) return result;
    const pct = shift.sickDay <= 3 ? 50 : 100;
    result.hours = 8;
    result.byRate[pct] = 8;
    result.pay = 8 * rate * pct / 100;
    result.total = result.pay;
    return result;
  }

  // אורך המשמרת בדקות (אם הסיום קטן מההתחלה – עברנו חצות)
  const [y, mo, d] = shift.date.split('-').map(Number);
  const startMin = timeToMinutes(shift.start);
  let endMin = timeToMinutes(shift.end);
  if (endMin <= startMin) endMin += 24 * 60;
  const totalMin = endMin - startMin;

  // שמאות: הכול 100%, בלי כלכלה
  if (shift.job === 'appraisal') {
    result.hours = totalMin / 60;
    result.byRate[100] = result.hours;
    result.pay = result.hours * rate;
    result.total = result.pay;
    return result;
  }

  // משמרת לילה = לפחות שעתיים בין 22:00 ל-06:00 → בסיס 7 שעות, אחרת 8
  let nightMin = 0;
  for (let i = 0; i < totalMin; i++) {
    if (isNightTime(new Date(y, mo - 1, d, 0, startMin + i))) nightMin++;
  }
  const base = nightMin >= 120 ? 7 * 60 : 8 * 60;

  const minutesByRate = {};
  let mealMin = 0;
  let shabbatMin = 0;       // כמה דקות שבת היו עד עכשיו
  let afterShabbatMin = 0;  // כמה דקות עברו מאז שהשבת יצאה
  let wasShabbat = false;

  // עוברים דקה אחרי דקה
  for (let i = 0; i < totalMin; i++) {
    const dt = new Date(y, mo - 1, d, 0, startMin + i);
    let pct;

    if (isShabbat(dt)) {
      // שבת: 150% ← 175% ← 200%
      if (shabbatMin < base) pct = 150;
      else if (shabbatMin < base + 120) pct = 175;
      else pct = 200;
      shabbatMin++;
      wasShabbat = true;
    } else if (wasShabbat) {
      // אחרי מוצ"ש 04:00: שעה ב-100%, ואחריה 125%
      if (afterShabbatMin < 60) pct = 100;
      else if (afterShabbatMin < 180) pct = 125;
      else pct = 150;
      afterShabbatMin++;
    } else {
      // יום רגיל: 100% ← 125% ← 150% ← 175%
      if (i < base) pct = 100;
      else if (i < base + 120) pct = 125;
      else if (i < base + 240) pct = 150;
      else pct = 175;
    }

    minutesByRate[pct] = (minutesByRate[pct] || 0) + 1;
    if (isMealTime(dt)) mealMin++;
  }

  // ממירים דקות לשעות ולכסף
  for (const pct in minutesByRate) {
    const hours = minutesByRate[pct] / 60;
    result.byRate[pct] = hours;
    result.pay += hours * rate * pct / 100;
  }
  result.hours = totalMin / 60;
  result.meal = (mealMin / 60) * SETTINGS.security.mealPerHour;
  result.total = result.pay + result.meal;
  return result;
}

// חישוב סופי: חישוב רגיל + תעריף מיוחד (אם סומן)
function calcShift(shift) {
  const r = calcBaseShift(shift);
  r.extra = 0;

  const sp = shift.special;
  if (!sp) return r;

  const rate = SETTINGS[shift.job].rate;

  // אחוז אחד לכל שעות המשמרת (למשל 200%)
  if (sp.pct) {
    r.byRate = { [sp.pct]: r.hours };
    r.pay = r.hours * rate * sp.pct / 100;
  }

  // שעות רגילות נוספות (100%)
  if (sp.extraHours) {
    r.byRate[100] = (r.byRate[100] || 0) + sp.extraHours;
    r.pay += sp.extraHours * rate;
  }

  // תוספת בשקלים
  if (sp.extraMoney) r.extra = sp.extraMoney;

  r.total = r.pay + r.meal + r.extra;
  return r;
}

// ===== חישוב נטו =====
// gross = ברוטו, pensionBase = השכר שממנו מחשבים פנסיה, slip = הגדרות התלוש
function calcNet(gross, pensionBase, slip) {
  const r = { tax: 0, bl: 0, health: 0, pension: 0, hishtalmut: 0, other: 0, net: 0 };

  // ביטוח לאומי ומס בריאות: חלק מופחת עד 7,703 וחלק מלא מעליו
  // במשרה נוספת אין שיעור מופחת – הכול בשיעור מלא
  const threshold = slip.blMode === 'full' ? 0 : TAX.blThreshold;
  const low = Math.min(gross, threshold);
  const high = Math.max(0, Math.min(gross, TAX.blMax) - threshold);
  r.bl = low * TAX.blLow / 100 + high * TAX.blHigh / 100;
  r.health = low * TAX.healthLow / 100 + high * TAX.healthHigh / 100;

  // פנסיה, קרן השתלמות וניכויים נוספים
  r.pension = pensionBase * (slip.pensionPct || 0) / 100;
  r.hishtalmut = pensionBase * (slip.hishtalmutPct || 0) / 100;
  r.other = (slip.others || []).reduce((sum, o) => sum + (Number(o.amount) || 0), 0);

  // מס הכנסה
  if (slip.taxMode === 'fixed') {
    // אחוז קבוע (עבודה נוספת / תיאום מס)
    r.tax = gross * (slip.fixedTaxPct || 0) / 100;
  } else {
    // לפי מדרגות
    let tax = 0;
    let prev = 0;
    for (const b of TAX.brackets) {
      if (gross <= prev) break;
      tax += (Math.min(gross, b.upTo) - prev) * b.rate / 100;
      prev = b.upTo;
    }
    // פחות נקודות זיכוי
    tax -= (slip.creditPoints || 0) * (slip.creditPointValue || TAX.creditPointValue);
    // פחות זיכוי על הפקדה לפנסיה
    const pensionForCredit = Math.min(r.pension, gross * TAX.pensionCreditMaxPct / 100);
    tax -= pensionForCredit * TAX.pensionCreditRate / 100;
    r.tax = Math.max(0, tax);
  }

  r.net = gross - r.tax - r.bl - r.health - r.pension - r.hishtalmut - r.other;
  return r;
}

// ===== תצוגה =====

// 1348 → "1,348 ₪"
function formatMoney(n) {
  return n.toLocaleString('he-IL', { maximumFractionDigits: 2 }) + ' ₪';
}

// פירוט: "7 ש׳ 100% · 1 ש׳ 125% · כלכלה 32 ₪"
function rateDetails(r) {
  const parts = Object.keys(r.byRate)
    .sort((a, b) => a - b)
    .map(pct => `${+r.byRate[pct].toFixed(2)} ש׳ ${pct}%`);
  if (r.meal) parts.push('כלכלה ' + formatMoney(r.meal));
  if (r.extra) parts.push('תוספת ' + formatMoney(r.extra));
  return parts.join(' · ') || 'ללא תשלום';
}