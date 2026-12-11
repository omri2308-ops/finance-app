// ===== לשונית מטרות =====
// הנתונים נשמרים בתוך הגדרות החסכונות (savingsSettings), כך שהגיבוי כבר כולל אותם

// ===== ערכי התחלה =====
const DEFAULT_BUDGET = {
  avgSalaryNet: 9206,   // נטו ממוצע משתי העבודות (לפי התלושים של נובמבר)
  avgExtra: 0,          // ממוצע הכנסות נוספות (עבודה צדדית) בחודש
  outflows: [
    { name: '🏠 העברה לחשבון המשותף', amount: 7000 },
    { name: '🚗 הוצאות אישיות', amount: 500 },
    { name: '📈 גמל להשקעה', amount: 1200 }
  ]
};

const DEFAULT_GOALS = [
  { id: 1, name: '🛟 קרן חירום', target: 19500, source: 'emergency', saved: 0 },
  { id: 2, name: '💰 חיסכון אישי', target: 0, source: 'manual', saved: 0 }
];

if (!savingsSettings.budget) savingsSettings.budget = DEFAULT_BUDGET;
if (!savingsSettings.goals) savingsSettings.goals = DEFAULT_GOALS;

// ===== מעבר ללשונית =====
document.querySelector('.tab[data-tab="goals"]').addEventListener('click', renderGoals);

// ===== חישובים =====

// שכירות והכנסות קבועות של החודש הנוכחי (מתוך incomes.js)
function fixedIncomesNow() {
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return incomes
    .filter(inc => inc.kind !== 'oneoff')
    .map(inc => ({ name: inc.name, amount: incomeAmount(inc, ym) }))
    .filter(inc => inc.amount > 0);
}

// כמה נשאר לחיסכון בחודש
function monthlyCashflow() {
  const b = savingsSettings.budget;
  const fixed = fixedIncomesNow();
  const income = b.avgSalaryNet + b.avgExtra + fixed.reduce((s, i) => s + i.amount, 0);
  const out = b.outflows.reduce((s, o) => s + o.amount, 0);
  return { fixed, income, out, free: income - out };
}

// כמה כבר נחסך למטרה
function goalSaved(g) {
  if (g.source === 'emergency') {
    // סכום הקופות מסוג "קרן חירום" בלשונית החסכונות
    return funds.filter(f => f.type === 'emergency').reduce((s, f) => s + f.balance, 0);
  }
  return g.saved || 0;
}

// מחלקים את הכסף הפנוי לפי סדר העדיפויות:
// כל מטרה מקבלת עד שהיא מתמלאת, והשאר עובר למטרה הבאה
function planGoals(free) {
  const goals = savingsSettings.goals;
  const state = goals.map(g => ({ g, saved: goalSaved(g), monthly: 0, months: null }));

  // מחשבים חודש אחרי חודש (עד 30 שנה), כדי לדעת מתי כל מטרה מתמלאת
  const sim = state.map(s => s.saved);
  for (let month = 1; month <= 360 && free > 0; month++) {
    let left = free;
    state.forEach((s, i) => {
      if (left <= 0) return;
      const target = s.g.target;
      if (target && sim[i] >= target) return; // כבר מלאה
      const need = target ? target - sim[i] : Infinity;
      const give = Math.min(left, need);
      sim[i] += give;
      left -= give;
      if (month === 1) s.monthly = give;
      if (target && sim[i] >= target && s.months === null) s.months = month;
    });
  }
  return state;
}

// "בעוד 5 חודשים" → "05/2027"
function monthFromNow(n) {
  const d = new Date();
  d.setMonth(d.getMonth() + n);
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

// קרן השתלמות שנזילה בשנה הקרובה (רמז לקרן החירום)
function soonLiquidHishtalmut() {
  return funds.find(f => {
    if (f.type !== 'hishtalmut' || !f.liquidDate) return false;
    const m = monthsUntil(f.liquidDate);
    return m > 0 && m <= 12;
  });
}

// ===== ציור הלשונית =====
function renderGoals() {
  const el = document.getElementById('goals-content');
  const b = savingsSettings.budget;
  const cf = monthlyCashflow();

  // --- תזרים ---
  const incomeRows = `
    <div class="summary-row"><span>💼 נטו מהעבודות (ממוצע)</span><span>${money0(b.avgSalaryNet)}</span></div>
    ${cf.fixed.map(i => `<div class="summary-row"><span>🏘️ ${esc(i.name)}</span><span>${money0(i.amount)}</span></div>`).join('')}
    ${b.avgExtra ? `<div class="summary-row"><span>🔧 הכנסות נוספות (ממוצע)</span><span>${money0(b.avgExtra)}</span></div>` : ''}
  `;
  const outRows = b.outflows
    .map(o => `<div class="summary-row sub"><span>${esc(o.name)}</span><span dir="ltr">−${money0(o.amount)}</span></div>`)
    .join('');

  let html = `
    <div class="sv-total goal-flow">
      <div class="sv-label">📥 נכנס בחודש</div>
      ${incomeRows}
      <div class="summary-row total"><span>סה״כ נכנס</span><span>${money0(cf.income)}</span></div>

      <div class="sv-label" style="margin-top:12px">📤 יוצא בחודש</div>
      ${outRows}

      <div class="goal-free ${cf.free < 0 ? 'negative' : ''}">
        <span>${cf.free >= 0 ? '✅ נשאר לחיסכון' : '⚠️ חסר בכל חודש'}</span>
        <b>${money0(Math.abs(cf.free))}</b>
      </div>
      <button id="edit-budget" class="btn-outline">⚙️ עריכת תזרים</button>
    </div>
  `;

  // --- מטרות ---
  const plan = planGoals(Math.max(0, cf.free));
  const hint = soonLiquidHishtalmut();

  plan.forEach((p, i) => {
    const g = p.g;
    const pct = g.target ? Math.min(100, Math.round(p.saved / g.target * 100)) : null;
    const done = g.target && p.saved >= g.target;

    let when = '';
    if (done) when = '🎉 הושגה!';
    else if (!g.target) when = `נכנס בכל חודש: ${money0(p.monthly)}`;
    else if (p.months) when = `⏳ תושג בעוד ${p.months} חודשים (${monthFromNow(p.months)})`;
    else when = '⏸️ אין כרגע כסף פנוי למטרה הזו';

    let tip = '';
    if (g.source === 'emergency' && !done && hint) {
      tip = `<p class="goal-tip">💡 ${esc(hint.name)} (${money0(hint.balance)}) נזילה ב-${showDate(hint.liquidDate)}. אפשר להשתמש בה כדי למלא את הקרן בבת אחת – ההחלטה שלך.</p>`;
    }

    html += `
      <div class="fund-card goal-card">
        <div class="fund-head">
          <div>
            <div class="fund-name">${i + 1}. ${esc(g.name)}</div>
            <div class="fund-sub">${g.source === 'emergency' ? 'נספר מקופות מסוג "קרן חירום" בלשונית החסכונות' : 'סכום שנחסך – מתעדכן ב-✏️'}</div>
          </div>
          <div class="fund-actions">
            ${i > 0 ? `<button class="edit-btn goal-up" data-i="${i}" title="העבר למעלה">⬆️</button>` : ''}
            <button class="edit-btn goal-edit" data-id="${g.id}">✏️</button>
            <button class="delete-btn goal-delete" data-id="${g.id}">🗑️</button>
          </div>
        </div>

        <div class="fund-balance">${money0(p.saved)}${g.target ? ` <small>מתוך ${money0(g.target)}</small>` : ''}</div>
        ${g.target ? `<div class="progress"><div class="progress-fill" style="width:${pct}%"></div></div>` : ''}
        <div class="goal-when">${when}</div>
        ${g.target && !done ? `<div class="sv-row"><span>מקבלת החודש</span><span>${money0(p.monthly)}</span></div>` : ''}
        ${tip}
      </div>
    `;
  });

  html += `
    <button id="add-goal" class="btn-primary">➕ הוסף מטרה</button>
    <p class="sv-note">הכסף הפנוי מתחלק לפי הסדר: המטרה הראשונה מקבלת עד שהיא מתמלאת, ואז עוברים לבאה. אפשר לשנות סדר עם ⬆️.</p>
  `;

  el.innerHTML = html;

  // כפתורים
  document.getElementById('edit-budget').addEventListener('click', openBudget);
  document.getElementById('add-goal').addEventListener('click', () => openGoal(null));
  el.querySelectorAll('.goal-edit').forEach(btn =>
    btn.addEventListener('click', () => openGoal(Number(btn.dataset.id))));
  el.querySelectorAll('.goal-delete').forEach(btn =>
    btn.addEventListener('click', () => deleteGoal(Number(btn.dataset.id))));
  el.querySelectorAll('.goal-up').forEach(btn =>
    btn.addEventListener('click', () => moveGoalUp(Number(btn.dataset.i))));
}

// ===== חלונות (נבנים מכאן) =====
document.body.insertAdjacentHTML('beforeend', `
  <div id="budget-modal" class="modal">
    <div class="modal-box">
      <div class="modal-header">
        <h3>⚙️ עריכת תזרים</h3>
        <button id="close-budget" class="close-btn">✕</button>
      </div>

      <h4>📥 הכנסות</h4>
      <label for="budget-salary">נטו ממוצע מהעבודות בחודש (₪)</label>
      <input type="number" id="budget-salary" step="any" min="0" inputmode="decimal">

      <label for="budget-extra">ממוצע הכנסות נוספות בחודש (₪)</label>
      <input type="number" id="budget-extra" placeholder="0" step="any" min="0" inputmode="decimal">
      <p class="slip-note">שכירות והכנסות קבועות נלקחות לבד מלשונית הנוכחות.</p>

      <h4>📤 יציאות קבועות</h4>
      <div id="budget-outflows"></div>
      <button id="add-outflow" class="btn-outline">➕ הוסף יציאה</button>

      <button id="save-budget" class="btn-primary">💾 שמור</button>
    </div>
  </div>

  <div id="goal-modal" class="modal">
    <div class="modal-box">
      <div class="modal-header">
        <h3 id="goal-title">מטרה</h3>
        <button id="close-goal" class="close-btn">✕</button>
      </div>

      <label for="goal-name">שם</label>
      <input type="text" id="goal-name" placeholder="למשל 🚗 רכב חדש">

      <label for="goal-target">סכום יעד (₪) – ריק = בלי יעד, חיסכון פתוח</label>
      <input type="number" id="goal-target" step="any" min="0" inputmode="decimal">

      <label for="goal-source">איך יודעים כמה כבר נחסך?</label>
      <select id="goal-source">
        <option value="manual">אני מעדכן ידנית</option>
        <option value="emergency">לפי קופות "קרן חירום" בחסכונות</option>
      </select>

      <div id="goal-saved-box">
        <label for="goal-saved">כמה כבר נחסך (₪)</label>
        <input type="number" id="goal-saved" step="any" min="0" inputmode="decimal">
      </div>

      <button id="save-goal" class="btn-primary">💾 שמור</button>
    </div>
  </div>
`);

// ===== חלונית תזרים =====
const budgetModal = document.getElementById('budget-modal');
const budgetOutflows = document.getElementById('budget-outflows');

function addOutflowRow(name = '', amount = '') {
  const row = document.createElement('div');
  row.className = 'other-row';
  row.innerHTML = `
    <input type="text" class="outflow-name" placeholder="למשל ביטוח רכב">
    <input type="number" class="outflow-amount" placeholder="₪" step="any" min="0" inputmode="decimal">
    <button class="delete-btn">🗑️</button>
  `;
  row.querySelector('.outflow-name').value = name;
  row.querySelector('.outflow-amount').value = amount;
  row.querySelector('.delete-btn').addEventListener('click', () => row.remove());
  budgetOutflows.appendChild(row);
}

function openBudget() {
  const b = savingsSettings.budget;
  document.getElementById('budget-salary').value = b.avgSalaryNet || '';
  document.getElementById('budget-extra').value = b.avgExtra || '';
  budgetOutflows.innerHTML = '';
  b.outflows.forEach(o => addOutflowRow(o.name, o.amount));
  budgetModal.classList.add('show');
}

document.getElementById('add-outflow').addEventListener('click', () => addOutflowRow());

document.getElementById('save-budget').addEventListener('click', () => {
  savingsSettings.budget = {
    avgSalaryNet: Number(document.getElementById('budget-salary').value) || 0,
    avgExtra: Number(document.getElementById('budget-extra').value) || 0,
    outflows: [...budgetOutflows.querySelectorAll('.other-row')]
      .map(r => ({
        name: r.querySelector('.outflow-name').value || 'יציאה',
        amount: Number(r.querySelector('.outflow-amount').value) || 0
      }))
      .filter(o => o.amount)
  };
  saveFunds();
  budgetModal.classList.remove('show');
  renderGoals();
});

document.getElementById('close-budget').addEventListener('click', () => budgetModal.classList.remove('show'));
budgetModal.addEventListener('click', (e) => {
  if (e.target === budgetModal) budgetModal.classList.remove('show');
});

// ===== חלונית מטרה =====
const goalModal = document.getElementById('goal-modal');
const goalSource = document.getElementById('goal-source');
let editingGoalId = null;

function updateGoalSource() {
  document.getElementById('goal-saved-box').style.display = goalSource.value === 'manual' ? 'block' : 'none';
}
goalSource.addEventListener('change', updateGoalSource);

function openGoal(id) {
  editingGoalId = id;
  const g = id ? savingsSettings.goals.find(x => x.id === id) : { name: '', target: '', source: 'manual', saved: '' };
  document.getElementById('goal-title').textContent = id ? '✏️ עריכת מטרה' : '➕ מטרה חדשה';
  document.getElementById('goal-name').value = g.name;
  document.getElementById('goal-target').value = g.target || '';
  goalSource.value = g.source;
  document.getElementById('goal-saved').value = g.saved || '';
  updateGoalSource();
  goalModal.classList.add('show');
}

document.getElementById('save-goal').addEventListener('click', () => {
  const data = {
    name: document.getElementById('goal-name').value || '🎯 מטרה',
    target: Number(document.getElementById('goal-target').value) || 0,
    source: goalSource.value,
    saved: Number(document.getElementById('goal-saved').value) || 0
  };
  if (editingGoalId) {
    Object.assign(savingsSettings.goals.find(x => x.id === editingGoalId), data);
  } else {
    savingsSettings.goals.push({ id: Date.now(), ...data });
  }
  saveFunds();
  goalModal.classList.remove('show');
  renderGoals();
});

function deleteGoal(id) {
  const g = savingsSettings.goals.find(x => x.id === id);
  if (!confirm(`למחוק את "${g.name}"?`)) return;
  savingsSettings.goals = savingsSettings.goals.filter(x => x.id !== id);
  saveFunds();
  renderGoals();
}

// מעביר מטרה מקום אחד למעלה בסדר העדיפויות
function moveGoalUp(i) {
  const list = savingsSettings.goals;
  [list[i - 1], list[i]] = [list[i], list[i - 1]];
  saveFunds();
  renderGoals();
}

document.getElementById('close-goal').addEventListener('click', () => goalModal.classList.remove('show'));
goalModal.addEventListener('click', (e) => {
  if (e.target === goalModal) goalModal.classList.remove('show');
});