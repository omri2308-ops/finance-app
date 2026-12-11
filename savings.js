// ===== לשונית חסכונות =====

// ===== מעבר בין לשוניות =====
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    if (tab.disabled) return;
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    document.querySelectorAll('.page').forEach(p => (p.style.display = 'none'));
    document.getElementById(tab.dataset.tab).style.display = 'block';
    if (tab.dataset.tab === 'savings') renderSavings();
  });
});

// ===== סוגי קופות =====
const FUND_TYPES = {
  pension:    { name: 'קרן פנסיה',   icon: '🏛️' },
  hishtalmut: { name: 'קרן השתלמות', icon: '🎓' },
  gemel:      { name: 'גמל להשקעה',  icon: '📈' },
  bank:       { name: 'חיסכון בבנק', icon: '🏦' },
  emergency:  { name: 'קרן חירום',   icon: '🛟' }
};

// ===== הקופות שלך (לפי הנתונים מדצמבר 2026) =====
const DEFAULT_FUNDS = [
  { id: 1, type: 'pension', name: 'פנסיה', company: 'כלל', track: 'S&P 500 + לבני 50 ומטה',
    balance: 182583.03, balanceDate: '2026-10-31', startDate: '2020-03-15', liquidDate: '',
    monthlyDeposit: 2705, feeDeposit: 1.5, feeBalance: 0.15 },
  { id: 2, type: 'gemel', name: 'גמל להשקעה', company: 'כלל', track: 'S&P 500',
    balance: 68118.28, balanceDate: '2026-12-09', startDate: '2023-12-25', liquidDate: '',
    monthlyDeposit: 1200, feeDeposit: 0, feeBalance: 0.7 },
  { id: 3, type: 'hishtalmut', name: 'השתלמות – עירייה', company: 'רום', track: '',
    balance: 20318.16, balanceDate: '2026-12-11', startDate: '2021-04-19', liquidDate: '2027-03-31',
    monthlyDeposit: 0, feeDeposit: 0, feeBalance: 0.39 },
  { id: 4, type: 'hishtalmut', name: 'השתלמות – אבטחה', company: 'מיטב', track: 'S&P 500',
    balance: 14376, balanceDate: '2026-12-11', startDate: '2024-02-28', liquidDate: '2030-02-28',
    monthlyDeposit: 550, feeDeposit: 0, feeBalance: 0.6 },
  { id: 5, type: 'hishtalmut', name: 'השתלמות', company: 'הפניקס', track: 'S&P 500',
    balance: 5238, balanceDate: '2026-12-08', startDate: '', liquidDate: '',
    monthlyDeposit: 0, feeDeposit: 0, feeBalance: 0.18 }
];

// הנחות לתחזית
const DEFAULT_SAVINGS_SETTINGS = {
  birthYear: 1998,      // שנת לידה (בשביל גיל 67)
  expectedReturn: 4,    // תשואה שנתית צפויה (%) – אחרי אינפלציה
  monthlyExpenses: 0,   // הוצאות חודשיות (בשביל קרן חירום)
  emergencyMonths: 6    // כמה חודשי הוצאות בקרן חירום
};

// ===== שמירה במכשיר =====
let funds = DEFAULT_FUNDS;
let savingsSettings = DEFAULT_SAVINGS_SETTINGS;
try {
  funds = JSON.parse(localStorage.getItem('funds')) || DEFAULT_FUNDS;
  savingsSettings = JSON.parse(localStorage.getItem('savings-settings')) || DEFAULT_SAVINGS_SETTINGS;
} catch (e) {
  funds = DEFAULT_FUNDS;
  savingsSettings = DEFAULT_SAVINGS_SETTINGS;
}

function saveFunds() {
  try {
    localStorage.setItem('funds', JSON.stringify(funds));
    localStorage.setItem('savings-settings', JSON.stringify(savingsSettings));
  } catch (e) {
    alert('לא הצלחתי לשמור את החסכונות');
  }
}

// ===== עזרים =====

// מונע תקלות כשיש בשם סימנים כמו < או "
function esc(text) {
  return String(text || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// "2027-03-31" → "31.03.2027"
function showDate(str) {
  if (!str) return '';
  const [y, m, d] = str.split('-');
  return `${d}.${m}.${y}`;
}

// כמה חודשים מהיום עד תאריך (שלילי = עבר)
function monthsUntil(str) {
  const [y, m, d] = str.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  return (target - now) / (1000 * 60 * 60 * 24 * 30.44);
}

// כמה שנים נשארו עד גיל 67
function yearsTo67() {
  const now = new Date();
  const nowYear = now.getFullYear() + now.getMonth() / 12;
  return Math.max(0, savingsSettings.birthYear + 67 - nowYear);
}

// סכום מעוגל לשקלים שלמים
function money0(n) {
  return Math.round(n).toLocaleString('he-IL') + ' ₪';
}

// ===== תחזית =====
// כמה יהיה בקופה בעוד X שנים (חודש אחרי חודש)
function projectFund(f, years, withFees = true) {
  const months = Math.round(years * 12);
  const annual = savingsSettings.expectedReturn - (withFees ? f.feeBalance : 0);
  const i = annual / 100 / 12;
  const deposit = f.monthlyDeposit * (1 - (withFees ? f.feeDeposit : 0) / 100);
  let value = f.balance;
  for (let m = 0; m < months; m++) value = value * (1 + i) + deposit;
  return value;
}

// סך כל הקופות בעוד X שנים
function projectTotal(years) {
  return funds.reduce((sum, f) => sum + projectFund(f, years), 0);
}

// ===== מצב נזילות =====
function liquidityText(f) {
  if (f.type === 'pension') return '🔒 קצבה מגיל 67';
  if (f.type === 'gemel') return '✅ נזיל בכל עת (מס 25% על הרווח במשיכה)';
  if (f.type === 'bank' || f.type === 'emergency') return '✅ נזיל';

  // קרן השתלמות: 6 שנים מהפתיחה
  let liquid = f.liquidDate;
  if (!liquid && f.startDate) {
    const [y, m, d] = f.startDate.split('-');
    liquid = `${Number(y) + 6}-${m}-${d}`;
  }
  if (!liquid) return '❓ תאריך נזילות לא ידוע – אפשר להוסיף ב-✏️';

  const months = monthsUntil(liquid);
  if (months <= 0) return `✅ נזילה מ-${showDate(liquid)}`;
  if (months < 12) return `⏳ נזילה בעוד ${Math.ceil(months)} חודשים (${showDate(liquid)})`;
  return `🔒 נזילה ב-${showDate(liquid)} (בעוד ${(months / 12).toFixed(1)} שנים)`;
}

// ===== ציור הלשונית =====
function renderSavings() {
  const el = document.getElementById('savings-content');
  const years = yearsTo67();

  const total = funds.reduce((s, f) => s + f.balance, 0);
  const monthly = funds.reduce((s, f) => s + f.monthlyDeposit, 0);

  // --- כרטיס סיכום ---
  let html = `
    <div class="sv-total">
      <div class="sv-label">💰 סה״כ חסכונות</div>
      <div class="sv-big">${money0(total)}</div>
      <div class="sv-row"><span>נכנס בכל חודש</span><span>${money0(monthly)}</span></div>
      <div class="sv-proj">
        <div><span>בעוד 5 שנים</span><b>${money0(projectTotal(5))}</b></div>
        <div><span>בעוד 10 שנים</span><b>${money0(projectTotal(10))}</b></div>
        <div><span>בעוד 20 שנים</span><b>${money0(projectTotal(20))}</b></div>
        <div><span>בגיל 67</span><b>${money0(projectTotal(years))}</b></div>
      </div>
      ${chartSvg(years)}
      <p class="sv-note">תחזית לפי תשואה של ${savingsSettings.expectedReturn}% בשנה אחרי אינפלציה, כלומר בכסף של היום. זו הערכה ולא הבטחה.</p>
    </div>
  `;

  // --- קרן חירום ---
  html += emergencyHtml();

  // --- כרטיס לכל קופה ---
  funds.forEach(f => {
    const type = FUND_TYPES[f.type];
    const at67 = projectFund(f, years);
    const feeCost = projectFund(f, years, false) - at67;
    const old = f.balanceDate && monthsUntil(f.balanceDate) < -3;

    let pensionLine = '';
    if (f.type === 'pension') {
      // הערכה גסה: מחלקים את הצבירה בגיל 67 במקדם 200
      const onlyNow = projectFund({ ...f, monthlyDeposit: 0 }, years);
      pensionLine = `
        <div class="sv-row"><span>קצבה משוערת – כולל הפקדות עתידיות</span><span>${money0(at67 / 200)} לחודש</span></div>
        <div class="sv-row muted"><span>רק מהצבירה הקיימת (כמו בדוח של כלל)</span><span>${money0(onlyNow / 200)} לחודש</span></div>
      `;
    }

    html += `
      <div class="fund-card ${f.type}">
        <div class="fund-head">
          <div>
            <div class="fund-name">${type.icon} ${esc(f.name)}</div>
            <div class="fund-sub">${esc(f.company)}${f.track ? ' · ' + esc(f.track) : ''}</div>
          </div>
          <div class="fund-actions">
            <button class="edit-btn" data-id="${f.id}">✏️</button>
            <button class="delete-btn" data-id="${f.id}">🗑️</button>
          </div>
        </div>

        <div class="fund-balance">${formatMoney(f.balance)}</div>
        <div class="fund-date ${old ? 'old' : ''}">
          ${old ? '⚠️ ' : ''}עודכן ב-${showDate(f.balanceDate)}${old ? ' – כדאי לעדכן' : ''}
        </div>

        <div class="fund-liquid">${liquidityText(f)}</div>

        <div class="sv-row"><span>הפקדה חודשית</span><span>${money0(f.monthlyDeposit)}</span></div>
        <div class="sv-row"><span>דמי ניהול</span><span>${f.feeDeposit}% מהפקדה · ${f.feeBalance}% מצבירה</span></div>
        <div class="sv-row"><span>בגיל 67</span><span>${money0(at67)}</span></div>
        ${pensionLine}
        <div class="sv-row fee-cost"><span>דמי הניהול יעלו לך עד גיל 67</span><span>${money0(feeCost)}</span></div>
      </div>
    `;
  });

  html += `<button id="add-fund" class="btn-primary">➕ הוסף קופה</button>`;

  el.innerHTML = html;

  // כפתורים
  el.querySelectorAll('.fund-card .edit-btn').forEach(b =>
    b.addEventListener('click', () => openFund(Number(b.dataset.id))));
  el.querySelectorAll('.fund-card .delete-btn').forEach(b =>
    b.addEventListener('click', () => deleteFund(Number(b.dataset.id))));
  document.getElementById('add-fund').addEventListener('click', () => openFund(null));
  const emBtn = document.getElementById('open-sv-settings');
  if (emBtn) emBtn.addEventListener('click', openSavingsSettings);
}

// ===== קרן חירום =====
function emergencyHtml() {
  const s = savingsSettings;
  if (!s.monthlyExpenses) {
    return `
      <div class="sv-emergency">
        <div class="sv-label">🛟 קרן חירום</div>
        <p class="sv-note">כדי לחשב יעד לקרן חירום, צריך להכניס כמה אתה מוציא בחודש.</p>
        <button id="open-sv-settings" class="btn-outline">⚙️ הגדרות והנחות</button>
      </div>
    `;
  }
  const target = s.monthlyExpenses * s.emergencyMonths;
  const have = funds.filter(f => f.type === 'emergency' || f.type === 'bank').reduce((x, f) => x + f.balance, 0);
  const pct = Math.min(100, Math.round(have / target * 100));
  return `
    <div class="sv-emergency">
      <div class="sv-label">🛟 קרן חירום – ${s.emergencyMonths} חודשי הוצאות</div>
      <div class="sv-row"><span>יעד</span><span>${money0(target)}</span></div>
      <div class="sv-row"><span>יש</span><span>${money0(have)}</span></div>
      <div class="progress"><div class="progress-fill" style="width:${pct}%"></div></div>
      <p class="sv-note">${pct}% מהיעד. נספרות קופות מסוג "חיסכון בבנק" ו"קרן חירום".</p>
      <button id="open-sv-settings" class="btn-outline">⚙️ הגדרות והנחות</button>
    </div>
  `;
}

// ===== גרף =====
function chartSvg(years) {
  const n = Math.ceil(years);
  const points = [];
  for (let y = 0; y <= n; y++) points.push(projectTotal(Math.min(y, years)));
  const max = Math.max(...points);
  const W = 300, H = 110;
  const coords = points.map((v, i) => {
    const x = W - (i / n) * W; // מימין (היום) לשמאל (גיל 67)
    const y = H - (v / max) * (H - 10);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return `
    <svg class="sv-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <polygon points="${W},${H} ${coords.join(' ')} 0,${H}" class="chart-area"/>
      <polyline points="${coords.join(' ')}" class="chart-line"/>
    </svg>
    <div class="chart-labels"><span>היום</span><span>גיל 67</span></div>
  `;
}

// ===== חלונית קופה (הוספה / עריכה) =====
const fundModal = document.getElementById('fund-modal');
let editingFundId = null;

const FUND_FIELDS = ['type', 'name', 'company', 'track', 'balance', 'balanceDate',
  'startDate', 'liquidDate', 'monthlyDeposit', 'feeDeposit', 'feeBalance'];
const NUMBER_FIELDS = ['balance', 'monthlyDeposit', 'feeDeposit', 'feeBalance'];

function openFund(id) {
  editingFundId = id;
  const f = id ? funds.find(x => x.id === id) : {
    type: 'hishtalmut', name: '', company: '', track: '', balance: '',
    balanceDate: dateKey(new Date()), startDate: '', liquidDate: '',
    monthlyDeposit: '', feeDeposit: '', feeBalance: ''
  };
  FUND_FIELDS.forEach(k => (document.getElementById('fund-' + k).value = f[k] ?? ''));
  document.getElementById('fund-title').textContent = id ? '✏️ עריכת קופה' : '➕ קופה חדשה';
  fundModal.classList.add('show');
}

document.getElementById('save-fund').addEventListener('click', () => {
  const data = {};
  FUND_FIELDS.forEach(k => {
    const v = document.getElementById('fund-' + k).value;
    data[k] = NUMBER_FIELDS.includes(k) ? (Number(v) || 0) : v;
  });
  if (!data.name) data.name = FUND_TYPES[data.type].name;

  if (editingFundId) {
    Object.assign(funds.find(x => x.id === editingFundId), data);
  } else {
    funds.push({ id: Date.now(), ...data });
  }
  saveFunds();
  fundModal.classList.remove('show');
  renderSavings();
});

function deleteFund(id) {
  const f = funds.find(x => x.id === id);
  if (!confirm(`למחוק את "${f.name}"?`)) return;
  funds = funds.filter(x => x.id !== id);
  saveFunds();
  renderSavings();
}

document.getElementById('close-fund').addEventListener('click', () => fundModal.classList.remove('show'));
fundModal.addEventListener('click', (e) => {
  if (e.target === fundModal) fundModal.classList.remove('show');
});

// ===== חלונית הגדרות והנחות =====
const svSettingsModal = document.getElementById('sv-settings-modal');
const SV_SETTING_FIELDS = ['birthYear', 'expectedReturn', 'monthlyExpenses', 'emergencyMonths'];

function openSavingsSettings() {
  SV_SETTING_FIELDS.forEach(k => (document.getElementById('sv-' + k).value = savingsSettings[k] || ''));
  svSettingsModal.classList.add('show');
}

document.getElementById('save-sv-settings').addEventListener('click', () => {
  SV_SETTING_FIELDS.forEach(k => {
    savingsSettings[k] = Number(document.getElementById('sv-' + k).value) || 0;
  });
  if (!savingsSettings.birthYear) savingsSettings.birthYear = DEFAULT_SAVINGS_SETTINGS.birthYear;
  saveFunds();
  svSettingsModal.classList.remove('show');
  renderSavings();
});

document.getElementById('close-sv-settings').addEventListener('click', () => svSettingsModal.classList.remove('show'));
svSettingsModal.addEventListener('click', (e) => {
  if (e.target === svSettingsModal) svSettingsModal.classList.remove('show');
});