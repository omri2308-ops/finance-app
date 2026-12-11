// ===== מצב האפליקציה =====
let currentDate = new Date(); // החודש שמוצג כרגע
let currentJob = 'all';       // איזו עבודה מוצגת בלוח: all / security / appraisal

// ===== סוגי משמרות =====
const SHIFT_TYPES = {
  security: [
    { id: 'morning8',  name: 'בוקר 8',    short: 'בוקר',  start: '06:00', end: '14:00' },
    { id: 'noon8',     name: 'צהריים 8',  short: 'צהר׳',  start: '14:00', end: '22:00' },
    { id: 'night8',    name: 'לילה 8',    short: 'לילה',  start: '22:00', end: '06:00' },
    { id: 'morning12', name: 'בוקר 12',   short: 'ב-12',  start: '06:00', end: '18:00' },
    { id: 'night12',   name: 'לילה 12',   short: 'ל-12',  start: '18:00', end: '06:00' },
    { id: 'training',  name: 'יום עיון / אימון ירי', short: 'עיון', start: '08:00', end: '16:00' },
    { id: 'vacation',  name: '🏖️ חופשה', short: 'חופש',  start: '', end: '' },
    { id: 'sick',      name: '🤒 מחלה',  short: 'מחלה',  start: '', end: '' }
  ],
  appraisal: [
    { id: 'workday', name: 'יום עבודה', short: 'שמאות', start: '06:00', end: '14:00' }
  ]
};

// סוגים שהם היעדרות (בוחרים להם טווח תאריכים ולא שעות)
const ABSENCE_TYPES = ['vacation', 'sick'];

// ===== שמירת נתונים במכשיר =====
let shifts = [];
try {
  shifts = JSON.parse(localStorage.getItem('shifts')) || [];
} catch (e) {
  shifts = [];
}

function saveShifts() {
  try {
    localStorage.setItem('shifts', JSON.stringify(shifts));
  } catch (e) {
    alert('לא הצלחתי לשמור את הנתונים');
  }
}

// הופך תאריך לטקסט, למשל "2026-12-10"
function dateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// ===== אלמנטים מהדף =====
const calendarEl = document.getElementById('calendar');
const monthTitleEl = document.getElementById('month-title');
const prevBtn = document.getElementById('prev-month');
const nextBtn = document.getElementById('next-month');

const modal = document.getElementById('shift-modal');
const modalTitle = document.getElementById('modal-title');
const dayShiftsEl = document.getElementById('day-shifts');
const typeSelect = document.getElementById('shift-type');
const startInput = document.getElementById('shift-start');
const endInput = document.getElementById('shift-end');
const timeRow = document.getElementById('time-row');
const rangeRow = document.getElementById('range-row');
const rangeFrom = document.getElementById('range-from');
const rangeTo = document.getElementById('range-to');

// ===== תאריך עברי =====
const hebrewFormatter = new Intl.DateTimeFormat('he-IL-u-ca-hebrew', { day: 'numeric', month: 'long' });

// הופך מספר לאותיות עבריות (10 → י׳, 15 → ט״ו)
function hebrewNumber(n) {
  if (n === 15) return 'ט״ו';
  if (n === 16) return 'ט״ז';
  const tens = ['', 'י', 'כ', 'ל'];
  const ones = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
  const letters = tens[Math.floor(n / 10)] + ones[n % 10];
  if (letters.length === 1) return letters + '׳';
  return letters.slice(0, -1) + '״' + letters.slice(-1);
}

// מחזיר תאריך עברי, למשל "כ״א כסלו"
function getHebrewDate(date) {
  const parts = hebrewFormatter.formatToParts(date);
  const dayValue = parts.find(p => p.type === 'day').value;
  const month = parts.find(p => p.type === 'month').value;
  const dayNumber = Number(dayValue);
  const day = isNaN(dayNumber) ? dayValue : hebrewNumber(dayNumber);
  return day + ' ' + month;
}

// ===== חגים =====
function getHebrewParts(date) {
  const parts = hebrewFormatter.formatToParts(date);
  return {
    day: Number(parts.find(p => p.type === 'day').value),
    month: parts.find(p => p.type === 'month').value
  };
}

// חגים קבועים לפי חודש עברי ויום
const HOLIDAYS = {
  'תשרי': { 1: 'ראש השנה', 2: 'ראש השנה', 10: 'יום כיפור', 15: 'סוכות', 22: 'שמחת תורה' },
  'ניסן': { 15: 'פסח', 21: 'שביעי של פסח' },
  'סיוון': { 6: 'שבועות' }
};

// מחזיר את שם החג, או null אם אין חג
function getHoliday(date) {
  const { day, month } = getHebrewParts(date);
  const weekday = date.getDay();

  if (HOLIDAYS[month] && HOLIDAYS[month][day]) return HOLIDAYS[month][day];

  // יום העצמאות זז כדי לא ליפול על שבת
  if (month === 'אייר') {
    if ((day === 3 || day === 4) && weekday === 4) return 'יום העצמאות';
    if (day === 5 && weekday >= 2 && weekday <= 4) return 'יום העצמאות';
    if (day === 6 && weekday === 2) return 'יום העצמאות';
  }

  if ((month === 'אדר' || month === 'אדר ב׳') && day === 14) return 'פורים';

  // חנוכה: 8 ימים מכ״ה כסלו
  for (let i = 0; i < 8; i++) {
    const past = new Date(date.getFullYear(), date.getMonth(), date.getDate() - i);
    const p = getHebrewParts(past);
    if (p.month === 'כסלו' && p.day === 25) return 'חנוכה';
  }

  return null;
}

function holidayIcon(name) {
  if (name === 'חנוכה') return '🕎';
  if (name === 'פורים') return '🎭';
  return '🇮🇱';
}

// ===== ציור לוח השנה =====
function renderCalendar() {
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  // כותרת: "דצמבר 2026"
  monthTitleEl.textContent = new Intl.DateTimeFormat('he-IL', { month: 'long', year: 'numeric' }).format(currentDate);

  calendarEl.innerHTML = '';

  const firstDay = new Date(year, month, 1).getDay();        // באיזה יום בשבוע מתחיל החודש
  const daysInMonth = new Date(year, month + 1, 0).getDate(); // כמה ימים יש בחודש

  // משבצות ריקות לפני היום הראשון
  for (let i = 0; i < firstDay; i++) {
    const empty = document.createElement('div');
    empty.className = 'day empty';
    calendarEl.appendChild(empty);
  }

  const today = new Date();

  // משבצת לכל יום בחודש
  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(year, month, d);
    const dayEl = document.createElement('div');
    dayEl.className = 'day';

    if (date.toDateString() === today.toDateString()) dayEl.classList.add('today');
    if (date.getDay() === 6) dayEl.classList.add('saturday');

    const holiday = getHoliday(date);
    if (holiday) dayEl.classList.add('holiday');

    // המשמרות של היום הזה (לפי העבודה שנבחרה למעלה)
    const key = dateKey(date);
    const dayShifts = shifts.filter(s => s.date === key && (currentJob === 'all' || s.job === currentJob));
    const chips = dayShifts.map(s => `<span class="chip ${s.job} ${s.type}">${s.special ? '⭐' : ''}${s.short}</span>`).join('');
    const dayTotal = dayShifts.reduce((sum, s) => sum + calcShift(s).total, 0);

    dayEl.innerHTML = `
      <span class="day-num">${d}</span>
      <span class="day-heb">${getHebrewDate(date)}</span>
      ${holiday ? `<span class="day-holiday" title="${holiday}">${holidayIcon(holiday)}</span>` : ''}
      ${chips}
      ${dayTotal ? `<span class="day-total">${formatMoney(Math.round(dayTotal))}</span>` : ''}
    `;

    // לחיצה על יום פותחת את החלונית
    dayEl.addEventListener('click', () => openDay(date));

    calendarEl.appendChild(dayEl);
  }

  renderSummary();
}

// ===== מעבר בין חודשים =====
prevBtn.addEventListener('click', () => {
  currentDate = new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1);
  renderCalendar();
});

nextBtn.addEventListener('click', () => {
  currentDate = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1);
  renderCalendar();
});

// ===== בורר עבודה (הכול / אבטחה / שמאות) =====
document.querySelectorAll('.job-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.job-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentJob = btn.dataset.job;
    renderCalendar();
  });
});

// ===== חלונית יום =====
let selectedDate = null;       // היום שנפתח
let selectedJob = 'security';  // העבודה שנבחרה בחלונית
let editingId = null;          // אם עורכים משמרת – המספר שלה, אחרת null

const specialToggle = document.getElementById('special-toggle');
const specialBox = document.getElementById('special-box');
const specialPct = document.getElementById('special-pct');
const specialHours = document.getElementById('special-hours');
const specialMoney = document.getElementById('special-money');
const saveBtn = document.getElementById('save-shift');
const cancelEditBtn = document.getElementById('cancel-edit');
const formTitle = document.getElementById('form-title');
const holidayNote = document.getElementById('holiday-note');

function openDay(date) {
  selectedDate = dateKey(date);
  const holiday = getHoliday(date);
  modalTitle.textContent =
    date.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' }) +
    (holiday ? ' · ' + holiday : '');

  // תזכורת בחג (לא בחנוכה ופורים)
  if (holiday && holiday !== 'חנוכה' && holiday !== 'פורים') {
    holidayNote.textContent = `🇮🇱 ${holiday} – אם יש תעריף חג, סמן "תעריף מיוחד"`;
    holidayNote.style.display = 'block';
  } else {
    holidayNote.style.display = 'none';
  }

  resetForm();
  renderDayShifts();
  modal.classList.add('show');
}

function closeModal() {
  modal.classList.remove('show');
}

// מחזיר את הטופס למצב "הוספה"
function resetForm() {
  editingId = null;
  setJobChoice('security');
  fillShiftTypes();
  specialToggle.checked = false;
  specialPct.value = '';
  specialHours.value = '';
  specialMoney.value = '';
  specialBox.style.display = 'none';
  formTitle.textContent = 'הוספת משמרת';
  saveBtn.textContent = '➕ הוסף משמרת';
  cancelEditBtn.style.display = 'none';
}

// מסמן איזו עבודה נבחרה בחלונית
function setJobChoice(job) {
  selectedJob = job;
  document.querySelectorAll('.choice').forEach(b => {
    b.classList.toggle('active', b.dataset.job === job);
  });
}

// רשימת המשמרות שכבר קיימות ביום
function renderDayShifts() {
  const list = shifts.filter(s => s.date === selectedDate);
  dayShiftsEl.innerHTML = list.length ? '' : '<p class="empty-text">אין משמרות ביום הזה</p>';

  list.forEach(s => {
    const row = document.createElement('div');
    row.className = 'shift-row ' + s.job;
    if (s.id === editingId) row.classList.add('editing');

    const r = calcShift(s);
    const isAbsence = ABSENCE_TYPES.includes(s.type);

    // בחופשה ומחלה מציגים את מספר היום במקום שעות
    let when = `<span dir="ltr">${s.start}–${s.end}</span>`;
    if (s.type === 'vacation') when = 'יום חופשה';
    if (s.type === 'sick') when = `יום ${s.sickDay} למחלה`;

    row.innerHTML = `
      <div class="shift-info">
        <span>${s.job === 'security' ? '🛡️' : '📋'} ${s.special ? '⭐ ' : ''}${s.name} · ${when}</span>
        <span class="shift-details">${rateDetails(r)}</span>
      </div>
      <span class="shift-pay">${formatMoney(r.total)}</span>
      ${isAbsence ? '' : '<button class="edit-btn">✏️</button>'}
      <button class="delete-btn">🗑️</button>
    `;

    if (!isAbsence) {
      row.querySelector('.edit-btn').addEventListener('click', () => startEdit(s));
    }

    row.querySelector('.delete-btn').addEventListener('click', () => {
      shifts = shifts.filter(x => x.id !== s.id);
      if (editingId === s.id) resetForm();
      saveShifts();
      renderDayShifts();
      renderCalendar();
    });

    dayShiftsEl.appendChild(row);
  });
}

// ממלא את הטופס בנתונים של משמרת קיימת
function startEdit(s) {
  editingId = s.id;
  setJobChoice(s.job);
  fillShiftTypes();
  typeSelect.value = s.type;
  startInput.value = s.start;
  endInput.value = s.end;

  specialToggle.checked = !!s.special;
  specialBox.style.display = s.special ? 'block' : 'none';
  specialPct.value = s.special?.pct || '';
  specialHours.value = s.special?.extraHours || '';
  specialMoney.value = s.special?.extraMoney || '';

  formTitle.textContent = 'עריכת משמרת';
  saveBtn.textContent = '💾 שמור שינויים';
  cancelEditBtn.style.display = 'block';
  renderDayShifts();
  formTitle.scrollIntoView({ behavior: 'smooth' });
}

// ממלא את רשימת סוגי המשמרות לפי העבודה
function fillShiftTypes() {
  typeSelect.innerHTML = '';
  SHIFT_TYPES[selectedJob].forEach(t => {
    const opt = document.createElement('option');
    opt.value = t.id;
    opt.textContent = t.name;
    typeSelect.appendChild(opt);
  });
  applyShiftType();
}

// ממלא שעות התחלה וסיום לפי סוג המשמרת
// בחופשה ומחלה: מסתיר את השעות ומציג טווח תאריכים
function applyShiftType() {
  const type = SHIFT_TYPES[selectedJob].find(t => t.id === typeSelect.value);
  const isAbsence = ABSENCE_TYPES.includes(type.id);

  timeRow.style.display = isAbsence ? 'none' : 'flex';
  rangeRow.style.display = isAbsence ? 'flex' : 'none';

  if (isAbsence) {
    rangeFrom.value = selectedDate;
    rangeTo.value = selectedDate;
  } else {
    startInput.value = type.start;
    endInput.value = type.end;
  }
}

// מוסיף יום חופשה / מחלה לכל יום בטווח (בלי שישי ושבת)
function addAbsence(type, from, to) {
  if (!from || !to || to < from) {
    alert('בדוק את טווח התאריכים');
    return false;
  }

  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  let day = new Date(fy, fm - 1, fd);
  const last = new Date(ty, tm - 1, td);

  let count = 0;       // מספר היום בהיעדרות (בשביל חישוב המחלה)
  let id = Date.now();

  while (day <= last) {
    const weekday = day.getDay();
    if (weekday !== 5 && weekday !== 6) { // שישי ושבת לא נספרים
      count++;
      shifts.push({
        id: id++,
        date: dateKey(day),
        job: 'security',
        type: type.id,
        name: type.name,
        short: type.short,
        start: '',
        end: '',
        special: null,
        sickDay: type.id === 'sick' ? count : null
      });
    }
    day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
  }
  return true;
}

typeSelect.addEventListener('change', applyShiftType);

// בחירת עבודה בתוך החלונית
document.querySelectorAll('.choice').forEach(btn => {
  btn.addEventListener('click', () => {
    setJobChoice(btn.dataset.job);
    fillShiftTypes();
  });
});

// פתיחה וסגירה של "תעריף מיוחד"
specialToggle.addEventListener('change', () => {
  specialBox.style.display = specialToggle.checked ? 'block' : 'none';
});

// כפתור שמירה (הוספה או עריכה)
saveBtn.addEventListener('click', () => {
  const type = SHIFT_TYPES[selectedJob].find(t => t.id === typeSelect.value);

  // חופשה / מחלה: מוסיפים טווח ימים
  if (ABSENCE_TYPES.includes(type.id)) {
    if (!addAbsence(type, rangeFrom.value, rangeTo.value)) return;
    saveShifts();
    resetForm();
    renderDayShifts();
    renderCalendar();
    return;
  }

  const data = {
    job: selectedJob,
    type: type.id,
    name: type.name,
    short: type.short,
    start: startInput.value,
    end: endInput.value,
    special: specialToggle.checked
      ? {
          pct: Number(specialPct.value) || 0,
          extraHours: Number(specialHours.value) || 0,
          extraMoney: Number(specialMoney.value) || 0
        }
      : null
  };

  if (editingId) {
    // עריכה: מעדכנים את המשמרת הקיימת
    const shift = shifts.find(s => s.id === editingId);
    Object.assign(shift, data);
    shift.sent = false; // השתנתה – צריך לשלוח שוב ליומן
  } else {
    // הוספה: משמרת חדשה
    shifts.push({ id: Date.now(), date: selectedDate, ...data });
  }

  saveShifts();
  resetForm();
  renderDayShifts();
  renderCalendar();
});

cancelEditBtn.addEventListener('click', () => {
  resetForm();
  renderDayShifts();
});

// סגירת החלונית
document.getElementById('close-modal').addEventListener('click', closeModal);
modal.addEventListener('click', (e) => {
  if (e.target === modal) closeModal(); // לחיצה על הרקע הכהה
});

// ===== הגדרות תלוש =====
const JOB_NAMES = { security: '🛡️ אבטחה', appraisal: '📋 שמאות' };

// ערכים התחלתיים (תעדכן אותם מהתלוש דרך הכפתור ⚙️)
// (לפי התלושים של נובמבר 2026)
const DEFAULT_SLIPS = {
  security: {
    taxMode: 'brackets', creditPoints: 3.25, creditPointValue: 242, fixedTaxPct: 0,
    blMode: 'normal', travelPerDay: 22.6,
    pensionPct: 7, hishtalmutPct: 2, pensionBase: 'all',
    others: [{ name: 'דמי טיפול', amount: 52 }]
  },
  appraisal: {
    taxMode: 'fixed', creditPoints: 0, creditPointValue: 242, fixedTaxPct: 11,
    blMode: 'full', travelPerDay: 16,
    pensionPct: 6, hishtalmutPct: 0, pensionBase: 'base',
    others: []
  }
};

let slips = DEFAULT_SLIPS;
try {
  slips = JSON.parse(localStorage.getItem('slips-v2')) || DEFAULT_SLIPS;
} catch (e) {
  slips = DEFAULT_SLIPS;
}

function saveSlips() {
  try {
    localStorage.setItem('slips-v2', JSON.stringify(slips));
  } catch (e) {
    alert('לא הצלחתי לשמור את הגדרות התלוש');
  }
}

const slipModal = document.getElementById('slip-modal');
const slipTitle = document.getElementById('slip-title');
const slipTaxMode = document.getElementById('slip-tax-mode');
const slipBrackets = document.getElementById('slip-brackets');
const slipFixed = document.getElementById('slip-fixed');
const slipPoints = document.getElementById('slip-points');
const slipPointValue = document.getElementById('slip-point-value');
const slipFixedPct = document.getElementById('slip-fixed-pct');
const slipPension = document.getElementById('slip-pension');
const slipHishtalmut = document.getElementById('slip-hishtalmut');
const slipPensionBase = document.getElementById('slip-pension-base');
const slipBlMode = document.getElementById('slip-bl-mode');
const slipTravel = document.getElementById('slip-travel');
const slipOthers = document.getElementById('slip-others');
let slipJob = null; // איזו עבודה פתוחה בחלונית

// פותח את חלונית התלוש וממלא את הערכים השמורים
function openSlip(job) {
  slipJob = job;
  const s = slips[job];
  slipTitle.textContent = '⚙️ הגדרות תלוש – ' + JOB_NAMES[job];
  slipTaxMode.value = s.taxMode;
  slipPoints.value = s.creditPoints || '';
  slipPointValue.value = s.creditPointValue || '';
  slipFixedPct.value = s.fixedTaxPct || '';
  slipPension.value = s.pensionPct || '';
  slipHishtalmut.value = s.hishtalmutPct || '';
  slipPensionBase.value = s.pensionBase;
  slipBlMode.value = s.blMode || 'normal';
  slipTravel.value = s.travelPerDay || '';

  slipOthers.innerHTML = '';
  s.others.forEach(o => addOtherRow(o.name, o.amount));

  updateTaxMode();
  slipModal.classList.add('show');
}

// מציג את השדות המתאימים לסוג המס
function updateTaxMode() {
  slipBrackets.style.display = slipTaxMode.value === 'brackets' ? 'block' : 'none';
  slipFixed.style.display = slipTaxMode.value === 'fixed' ? 'block' : 'none';
}
slipTaxMode.addEventListener('change', updateTaxMode);

// שורה של ניכוי נוסף (שם + סכום)
function addOtherRow(name = '', amount = '') {
  const row = document.createElement('div');
  row.className = 'other-row';
  row.innerHTML = `
    <input type="text" class="other-name" placeholder="שם, למשל ועד עובדים">
    <input type="number" class="other-amount" placeholder="₪" step="any" min="0" inputmode="decimal">
    <button class="delete-btn">🗑️</button>
  `;
  row.querySelector('.other-name').value = name;
  row.querySelector('.other-amount').value = amount;
  row.querySelector('.delete-btn').addEventListener('click', () => row.remove());
  slipOthers.appendChild(row);
}
document.getElementById('add-other').addEventListener('click', () => addOtherRow());

// שמירה
document.getElementById('save-slip').addEventListener('click', () => {
  const others = [...slipOthers.querySelectorAll('.other-row')]
    .map(r => ({
      name: r.querySelector('.other-name').value,
      amount: Number(r.querySelector('.other-amount').value) || 0
    }))
    .filter(o => o.name || o.amount);

  slips[slipJob] = {
    taxMode: slipTaxMode.value,
    creditPoints: Number(slipPoints.value) || 0,
    creditPointValue: Number(slipPointValue.value) || TAX.creditPointValue,
    fixedTaxPct: Number(slipFixedPct.value) || 0,
    pensionPct: Number(slipPension.value) || 0,
    hishtalmutPct: Number(slipHishtalmut.value) || 0,
    pensionBase: slipPensionBase.value,
    blMode: slipBlMode.value,
    travelPerDay: Number(slipTravel.value) || 0,
    others: others
  };

  saveSlips();
  slipModal.classList.remove('show');
  renderSummary();
});

// סגירה
document.getElementById('close-slip').addEventListener('click', () => slipModal.classList.remove('show'));
slipModal.addEventListener('click', (e) => {
  if (e.target === slipModal) slipModal.classList.remove('show');
});

// ===== סיכום חודשי =====
function renderSummary() {
  const summaryEl = document.getElementById('month-summary');
  const year = currentDate.getFullYear();
  const month = String(currentDate.getMonth() + 1).padStart(2, '0');
  const monthShifts = shifts.filter(s => s.date.startsWith(`${year}-${month}`));

  const jobs = currentJob === 'all' ? ['security', 'appraisal'] : [currentJob];
  let grandTotal = 0;
  let grandNet = 0;
  let html = '';

  jobs.forEach(job => {
    const list = monthShifts.filter(s => s.job === job);
    if (list.length === 0) return; // אין משמרות בעבודה הזו החודש

    // מחברים את כל המשמרות
    const byRate = {};
    let hours = 0, pay = 0, meal = 0, extra = 0, basePay = 0;
    list.forEach(s => {
      const r = calcShift(s);
      hours += r.hours;
      basePay += r.hours * SETTINGS[job].rate;
      pay += r.pay;
      meal += r.meal;
      extra += r.extra;
      for (const pct in r.byRate) byRate[pct] = (byRate[pct] || 0) + r.byRate[pct];
    });

    const workCount = list.filter(s => !ABSENCE_TYPES.includes(s.type)).length;
    const vacationDays = list.filter(s => s.type === 'vacation').length;
    const sickDays = list.filter(s => s.type === 'sick').length;

    const slip = slips[job];

    // נסיעות: מספר ימי העבודה (בלי חופשה ומחלה) × סכום ליום
    const workDays = new Set(list.filter(s => !ABSENCE_TYPES.includes(s.type)).map(s => s.date)).size;
    const travel = workDays * (slip.travelPerDay || 0);

    const fixed = SETTINGS[job].fixedHours * SETTINGS[job].rate;
    const total = pay + meal + extra + fixed + travel;
    grandTotal += total;

    // נטו
    const n = calcNet(total, slip.pensionBase === 'base' ? basePay : total, slip);
    grandNet += n.net;

    // שורת ניכוי (עם מינוס)
    const minus = (label, value) =>
      value ? `<div class="summary-row sub"><span>${label}</span><span dir="ltr">−${formatMoney(value)}</span></div>` : '';

    const deductions =
      minus('מס הכנסה', n.tax) +
      minus('ביטוח לאומי', n.bl) +
      minus('מס בריאות', n.health) +
      minus('פנסיה', n.pension) +
      minus('קרן השתלמות', n.hishtalmut) +
      slip.others.map(o => minus(o.name || 'ניכוי', o.amount)).join('');

    const rateRows = Object.keys(byRate)
      .sort((a, b) => a - b)
      .map(pct => `<div class="summary-row sub"><span>${pct}%</span><span>${+byRate[pct].toFixed(2)} ש׳</span></div>`)
      .join('');

    html += `
      <div class="summary-card ${job}">
        <h3>${JOB_NAMES[job]}</h3>
        <div class="summary-row"><span>משמרות</span><span>${workCount}</span></div>
        ${vacationDays ? `<div class="summary-row"><span>🏖️ ימי חופשה</span><span>${vacationDays}</span></div>` : ''}
        ${sickDays ? `<div class="summary-row"><span>🤒 ימי מחלה</span><span>${sickDays}</span></div>` : ''}
        <div class="summary-row"><span>סה״כ שעות</span><span>${+hours.toFixed(2)}</span></div>
        ${rateRows}
        <div class="summary-row"><span>שכר שעות</span><span>${formatMoney(pay)}</span></div>
        ${meal ? `<div class="summary-row"><span>כלכלה</span><span>${formatMoney(meal)}</span></div>` : ''}
        ${extra ? `<div class="summary-row"><span>תוספות מיוחדות</span><span>${formatMoney(extra)}</span></div>` : ''}
        ${fixed ? `<div class="summary-row"><span>תוספת קבועה</span><span>${formatMoney(fixed)}</span></div>` : ''}
        ${travel ? `<div class="summary-row"><span>נסיעות (${workDays} ימים)</span><span>${formatMoney(travel)}</span></div>` : ''}
        <div class="summary-row total"><span>ברוטו</span><span>${formatMoney(total)}</span></div>
        ${deductions}
        <div class="summary-row net"><span>נטו (הערכה)</span><span>${formatMoney(n.net)}</span></div>
        <button class="slip-btn" data-job="${job}">⚙️ הגדרות תלוש</button>
      </div>
    `;
  });

  // סה"כ משתי העבודות
  if (jobs.length > 1 && html) {
    html += `
      <div class="summary-card grand">
        <div class="summary-row total"><span>💰 סה״כ ברוטו החודש</span><span>${formatMoney(grandTotal)}</span></div>
        <div class="summary-row net"><span>💵 סה״כ נטו החודש</span><span>${formatMoney(grandNet)}</span></div>
      </div>
    `;
  }

  summaryEl.innerHTML = html || '<p class="empty-text">אין משמרות בחודש הזה</p>';

  // כפתורי ⚙️ הגדרות תלוש
  summaryEl.querySelectorAll('.slip-btn').forEach(btn => {
    btn.addEventListener('click', () => openSlip(btn.dataset.job));
  });

  // הכנסות קבועות (שכירות וכו') – בקובץ incomes.js
  if (typeof renderIncomes === 'function') renderIncomes(grandNet);
}

// ===== שליחה ליומן של האייפון =====

// "2026-12-10" + "18:00" → "20261210T180000"
function icsDateTime(dateStr, time, addDays = 0) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [h, min] = time.split(':').map(Number);
  const dt = new Date(y, m - 1, d + addDays, h, min);
  const pad = n => String(n).padStart(2, '0');
  return `${dt.getFullYear()}${pad(dt.getMonth() + 1)}${pad(dt.getDate())}T${pad(dt.getHours())}${pad(dt.getMinutes())}00`;
}

// "2026-12-10" → "20261210" (ליום שלם)
function icsDate(dateStr, addDays = 0) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + addDays);
  const pad = n => String(n).padStart(2, '0');
  return `${dt.getFullYear()}${pad(dt.getMonth() + 1)}${pad(dt.getDate())}`;
}

// מוריד קובץ למכשיר
function downloadFile(content, fileName, type) {
  const blob = new Blob([content], { type: type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

document.getElementById('export-ics').addEventListener('click', () => {
  // רק משמרות שעוד לא נשלחו (לפי העבודה שנבחרה למעלה)
  const toSend = shifts.filter(s => !s.sent && (currentJob === 'all' || s.job === currentJob));

  if (toSend.length === 0) {
    alert('אין משמרות חדשות לשליחה – הכול כבר ביומן 👍');
    return;
  }

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//finance-app//HE',
    'CALSCALE:GREGORIAN'
  ];

  toSend.forEach(s => {
    const title = `${s.job === 'security' ? '🛡️' : '📋'} ${s.name}`;
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${s.id}@finance-app`);
    lines.push(`DTSTAMP:${icsDateTime(dateKey(new Date()), '00:00')}`);

    if (ABSENCE_TYPES.includes(s.type)) {
      // חופשה / מחלה – אירוע של יום שלם
      lines.push(`DTSTART;VALUE=DATE:${icsDate(s.date)}`);
      lines.push(`DTEND;VALUE=DATE:${icsDate(s.date, 1)}`);
    } else {
      // משמרת – אם הסיום קטן מההתחלה, היא נגמרת למחרת
      const nextDay = s.end <= s.start ? 1 : 0;
      lines.push(`DTSTART:${icsDateTime(s.date, s.start)}`);
      lines.push(`DTEND:${icsDateTime(s.date, s.end, nextDay)}`);
    }

    lines.push(`SUMMARY:${title}`);
    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');
  downloadFile(lines.join('\r\n'), 'shifts.ics', 'text/calendar');

  // מסמנים שנשלחו, כדי לא לשלוח אותן שוב
  toSend.forEach(s => (s.sent = true));
  saveShifts();
});

// ===== גיבוי ושחזור =====
document.getElementById('backup-btn').addEventListener('click', () => {
  const backup = {
    app: 'finance-app',
    date: new Date().toISOString(),
    shifts: shifts,
    slips: slips,
    incomes: JSON.parse(localStorage.getItem('incomes') || 'null'),
    funds: JSON.parse(localStorage.getItem('funds') || 'null'),
    savingsSettings: JSON.parse(localStorage.getItem('savings-settings') || 'null')
  };
  downloadFile(JSON.stringify(backup, null, 2), `backup-${dateKey(new Date())}.json`, 'application/json');
});

document.getElementById('restore-input').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!Array.isArray(data.shifts)) throw new Error('bad file');

      if (!confirm(`לשחזר ${data.shifts.length} משמרות מהגיבוי? הנתונים הנוכחיים יוחלפו.`)) return;

      shifts = data.shifts;
      if (data.slips) slips = data.slips;
      saveShifts();
      saveSlips();
      if (data.incomes) localStorage.setItem('incomes', JSON.stringify(data.incomes));
      if (data.funds) localStorage.setItem('funds', JSON.stringify(data.funds));
      if (data.savingsSettings) localStorage.setItem('savings-settings', JSON.stringify(data.savingsSettings));
      alert('השחזור הצליח ✅');
      location.reload(); // טוען מחדש את כל הלשוניות
    } catch (err) {
      alert('הקובץ לא תקין – בחר קובץ גיבוי של האפליקציה');
    }
    e.target.value = ''; // מאפשר לבחור את אותו קובץ שוב
  };
  reader.readAsText(file);
});

// ===== הפעלה ראשונה =====
renderCalendar();