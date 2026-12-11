// ===== הכנסות: קבועות (שכירות) + נוספות (עבודה צדדית) =====

// שני סוגים באותה רשימה:
// 1. קבועה – שם + רשימת סכומים לפי חודש התחלה (למשל שכירות: מינואר 2026 – 3,300 ₪)
// 2. נוספת (kind: 'oneoff') – סכום חד-פעמי בתאריך מסוים, נקי, בלי חישובים ומסים
const DEFAULT_INCOMES = [
  { id: 1, name: 'שכירות', changes: [{ from: '2026-01', amount: 3300 }] }
];

let incomes = DEFAULT_INCOMES;
try {
  incomes = JSON.parse(localStorage.getItem('incomes')) || DEFAULT_INCOMES;
} catch (e) {
  incomes = DEFAULT_INCOMES;
}

function saveIncomes() {
  try {
    localStorage.setItem('incomes', JSON.stringify(incomes));
  } catch (e) {
    alert('לא הצלחתי לשמור את ההכנסות');
  }
}

// "2026-12" → "12/2026"
function showMonth(ym) {
  const [y, m] = ym.split('-');
  return `${m}/${y}`;
}

// הסכום של הכנסה בחודש מסוים (לפי השינוי האחרון שכבר התחיל)
function incomeAmount(income, ym) {
  const started = income.changes
    .filter(c => c.from && c.from <= ym)
    .sort((a, b) => (a.from < b.from ? -1 : 1));
  return started.length ? started[started.length - 1].amount : 0;
}

// שינוי עתידי (אם יש) – כדי להציג "מ-05/2027: 3,500 ₪"
function nextChange(income, ym) {
  return income.changes
    .filter(c => c.from > ym)
    .sort((a, b) => (a.from < b.from ? -1 : 1))[0];
}

// ===== ציור בסיכום החודשי (נקרא מתוך renderSummary) =====
// net = סה"כ נטו מהעבודות בחודש המוצג
function renderIncomes(net) {
  const el = document.getElementById('income-summary');

  // מציגים רק בתצוגת "הכול"
  if (currentJob !== 'all') {
    el.innerHTML = '';
    return;
  }

  const ym = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}`;

  let totalIncome = 0;
  const fixedList = incomes.filter(inc => inc.kind !== 'oneoff');
  const extraList = incomes
    .filter(inc => inc.kind === 'oneoff' && inc.date.startsWith(ym))
    .sort((a, b) => (a.date < b.date ? -1 : 1));

  const rows = fixedList.map(inc => {
    const amount = incomeAmount(inc, ym);
    totalIncome += amount;
    const next = nextChange(inc, ym);
    return `
      <div class="summary-row">
        <span>${esc(inc.name)} <button class="edit-btn income-edit" data-id="${inc.id}">✏️</button></span>
        <span>${formatMoney(amount)}</span>
      </div>
      ${next ? `<div class="summary-row sub"><span>מ-${showMonth(next.from)}</span><span>${formatMoney(next.amount)}</span></div>` : ''}
    `;
  }).join('');

  // הכנסות נוספות של החודש
  let extraTotal = 0;
  const extraRows = extraList.map(inc => {
    extraTotal += inc.amount;
    const [, m, d] = inc.date.split('-');
    return `
      <div class="summary-row">
        <span>${d}/${m} · ${esc(inc.name)} <button class="delete-btn extra-delete" data-id="${inc.id}">🗑️</button></span>
        <span>${formatMoney(inc.amount)}</span>
      </div>
    `;
  }).join('');
  totalIncome += extraTotal;

  el.innerHTML = `
    <div class="summary-card income">
      <h3>💵 הכנסות קבועות</h3>
      ${rows || '<p class="empty-text">אין הכנסות קבועות</p>'}
      <button id="add-income" class="slip-btn">➕ הוסף הכנסה קבועה</button>
    </div>
    <div class="summary-card extra">
      <h3>🔧 הכנסות נוספות החודש</h3>
      ${extraRows || '<p class="empty-text">עוד לא נוספו הכנסות החודש</p>'}
      ${extraTotal ? `<div class="summary-row total"><span>סה״כ</span><span>${formatMoney(extraTotal)}</span></div>` : ''}
      <button id="add-extra" class="slip-btn">➕ הוסף סכום</button>
    </div>
    <div class="summary-card grand">
      <div class="summary-row net"><span>💰 סה״כ נכנס לחשבון החודש</span><span>${formatMoney(net + totalIncome)}</span></div>
      <p class="sv-note">נטו מהעבודות (הערכה) + הכנסות קבועות + הכנסות נוספות</p>
    </div>
  `;

  el.querySelectorAll('.income-edit').forEach(b =>
    b.addEventListener('click', () => openIncome(Number(b.dataset.id))));
  document.getElementById('add-income').addEventListener('click', () => openIncome(null));
  document.getElementById('add-extra').addEventListener('click', openExtra);
  el.querySelectorAll('.extra-delete').forEach(b =>
    b.addEventListener('click', () => deleteExtra(Number(b.dataset.id))));
}

// ===== חלונית הכנסה =====
const incomeModal = document.getElementById('income-modal');
const incomeName = document.getElementById('income-name');
const incomeChanges = document.getElementById('income-changes');
const deleteIncomeBtn = document.getElementById('delete-income');
let editingIncomeId = null;

// שורה: מחודש + סכום
function addChangeRow(from = '', amount = '') {
  const row = document.createElement('div');
  row.className = 'other-row';
  row.innerHTML = `
    <input type="month" class="change-from">
    <input type="number" class="change-amount" placeholder="₪" step="any" min="0" inputmode="decimal">
    <button class="delete-btn">🗑️</button>
  `;
  row.querySelector('.change-from').value = from;
  row.querySelector('.change-amount').value = amount;
  row.querySelector('.delete-btn').addEventListener('click', () => row.remove());
  incomeChanges.appendChild(row);
}

function openIncome(id) {
  editingIncomeId = id;
  const inc = id ? incomes.find(x => x.id === id) : null;

  document.getElementById('income-title').textContent = inc ? '✏️ עריכת הכנסה' : '➕ הכנסה חדשה';
  incomeName.value = inc ? inc.name : '';
  incomeChanges.innerHTML = '';

  if (inc) {
    inc.changes.forEach(c => addChangeRow(c.from, c.amount));
  } else {
    const ym = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}`;
    addChangeRow(ym, '');
  }

  deleteIncomeBtn.style.display = inc ? 'block' : 'none';
  incomeModal.classList.add('show');
}

document.getElementById('add-change').addEventListener('click', () => addChangeRow());

document.getElementById('save-income').addEventListener('click', () => {
  const changes = [...incomeChanges.querySelectorAll('.other-row')]
    .map(r => ({
      from: r.querySelector('.change-from').value,
      amount: Number(r.querySelector('.change-amount').value) || 0
    }))
    .filter(c => c.from);

  if (changes.length === 0) {
    alert('צריך לבחור לפחות חודש התחלה אחד');
    return;
  }

  const data = { name: incomeName.value || 'הכנסה', changes: changes };

  if (editingIncomeId) {
    Object.assign(incomes.find(x => x.id === editingIncomeId), data);
  } else {
    incomes.push({ id: Date.now(), ...data });
  }

  saveIncomes();
  incomeModal.classList.remove('show');
  renderSummary();
});

deleteIncomeBtn.addEventListener('click', () => {
  if (!confirm('למחוק את ההכנסה?')) return;
  incomes = incomes.filter(x => x.id !== editingIncomeId);
  saveIncomes();
  incomeModal.classList.remove('show');
  renderSummary();
});

document.getElementById('close-income').addEventListener('click', () => incomeModal.classList.remove('show'));
incomeModal.addEventListener('click', (e) => {
  if (e.target === incomeModal) incomeModal.classList.remove('show');
});

// ===== חלונית הכנסה נוספת (נבנית מכאן, בלי לשנות את index.html) =====
document.body.insertAdjacentHTML('beforeend', `
  <div id="extra-modal" class="modal">
    <div class="modal-box">
      <div class="modal-header">
        <h3>🔧 הכנסה נוספת</h3>
        <button id="close-extra" class="close-btn">✕</button>
      </div>

      <label for="extra-date">תאריך</label>
      <input type="date" id="extra-date">

      <label for="extra-name">על מה</label>
      <input type="text" id="extra-name" placeholder="למשל החלפת רפידות, אבחון תקלה">

      <label for="extra-amount">סכום נקי (₪)</label>
      <input type="number" id="extra-amount" placeholder="למשל 350" step="any" min="0" inputmode="decimal">

      <button id="save-extra" class="btn-primary">💾 שמור</button>
    </div>
  </div>
`);

const extraModal = document.getElementById('extra-modal');

function openExtra() {
  // ברירת מחדל: היום, אם החודש המוצג הוא החודש הנוכחי; אחרת ה-1 בחודש המוצג
  const today = new Date();
  const sameMonth = today.getFullYear() === currentDate.getFullYear() && today.getMonth() === currentDate.getMonth();
  document.getElementById('extra-date').value = dateKey(sameMonth ? today : new Date(currentDate.getFullYear(), currentDate.getMonth(), 1));
  document.getElementById('extra-name').value = '';
  document.getElementById('extra-amount').value = '';
  extraModal.classList.add('show');
}

document.getElementById('save-extra').addEventListener('click', () => {
  const date = document.getElementById('extra-date').value;
  const amount = Number(document.getElementById('extra-amount').value) || 0;
  if (!date || !amount) {
    alert('צריך תאריך וסכום');
    return;
  }
  incomes.push({
    id: Date.now(),
    kind: 'oneoff',
    date: date,
    name: document.getElementById('extra-name').value || 'עבודה צדדית',
    amount: amount
  });
  saveIncomes();
  extraModal.classList.remove('show');
  renderSummary();
});

function deleteExtra(id) {
  if (!confirm('למחוק את הסכום?')) return;
  incomes = incomes.filter(x => x.id !== id);
  saveIncomes();
  renderSummary();
}

document.getElementById('close-extra').addEventListener('click', () => extraModal.classList.remove('show'));
extraModal.addEventListener('click', (e) => {
  if (e.target === extraModal) extraModal.classList.remove('show');
});

// ציור ראשון (script.js כבר צייר את הלוח לפני שהקובץ הזה נטען)
renderSummary();