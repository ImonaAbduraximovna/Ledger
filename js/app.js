import * as store from './store.js';
import { CATEGORIES } from './store.js';
import { formatMoney, monthLabel, dayLabel, shiftMonth, daysInMonth, escapeHtml } from './format.js';
import { toCsv, fromCsv } from './csv.js';

const $ = (id) => document.getElementById(id);
const form = $('txForm');

const ui = {
  month: store.iso(new Date()).slice(0, 7),
  editingId: null,
  search: '',
  type: 'all',
  category: 'all',
};

// ---------- form ----------

function fillCategoryOptions(type, selected) {
  form.category.innerHTML = CATEGORIES[type]
    .map((c) => `<option ${c === selected ? 'selected' : ''}>${c}</option>`)
    .join('');
}

function resetForm() {
  ui.editingId = null;
  form.reset();
  form.date.value = store.iso(new Date());
  fillCategoryOptions('expense');
  $('formTitle').textContent = 'Add a transaction';
  $('submitBtn').textContent = 'Add transaction';
  $('cancelEdit').hidden = true;
  $('formError').textContent = '';
}

function startEdit(id) {
  const t = store.getState().transactions.find((x) => x.id === id);
  if (!t) return;
  ui.editingId = id;
  form.querySelector(`input[name="type"][value="${t.type}"]`).checked = true;
  fillCategoryOptions(t.type, t.category);
  form.amount.value = t.amount;
  form.date.value = t.date;
  form.note.value = t.note;
  $('formTitle').textContent = 'Edit transaction';
  $('submitBtn').textContent = 'Save changes';
  $('cancelEdit').hidden = false;
  form.amount.focus();
}

form.addEventListener('change', (e) => {
  if (e.target.name === 'type') fillCategoryOptions(e.target.value);
});

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const amount = Number(form.amount.value.replace(',', '.'));
  const error = $('formError');

  if (!(amount > 0)) { error.textContent = 'Enter an amount greater than zero.'; form.amount.focus(); return; }
  if (amount > 1e7) { error.textContent = 'That amount looks too large. Check for extra zeros.'; return; }
  if (!form.date.value) { error.textContent = 'Pick a date.'; return; }

  const data = {
    type: form.type.value,
    amount: Math.round(amount * 100) / 100,
    date: form.date.value,
    category: form.category.value,
    note: form.note.value.trim(),
  };

  if (ui.editingId) store.updateTransaction(ui.editingId, data);
  else store.addTransaction(data);

  // jump to the month of what was just saved, so it doesn't seem to vanish
  ui.month = data.date.slice(0, 7);
  resetForm();
  render();
});

$('cancelEdit').addEventListener('click', resetForm);

// ---------- toolbar & filters ----------

$('prevMonth').addEventListener('click', () => { ui.month = shiftMonth(ui.month, -1); render(); });
$('nextMonth').addEventListener('click', () => { ui.month = shiftMonth(ui.month, 1); render(); });
$('search').addEventListener('input', (e) => { ui.search = e.target.value.trim().toLowerCase(); renderList(); });
$('typeFilter').addEventListener('change', (e) => { ui.type = e.target.value; renderList(); });
$('categoryFilter').addEventListener('change', (e) => { ui.category = e.target.value; renderList(); });

$('budgetEdit').addEventListener('click', () => {
  const btn = $('budgetEdit');
  const input = document.createElement('input');
  input.className = 'budget-input';
  input.inputMode = 'numeric';
  input.value = store.getState().budget;
  input.setAttribute('aria-label', 'Monthly budget');
  btn.replaceWith(input);
  input.select();

  let done = false;
  const finish = (save) => {
    if (done) return;
    done = true;
    const value = Number(input.value.replace(/[^0-9.]/g, ''));
    input.replaceWith(btn);
    if (save && value > 0) store.setBudget(Math.round(value));
    btn.focus();
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    if (e.key === 'Escape') { e.preventDefault(); finish(false); }
  });
  input.addEventListener('blur', () => finish(true));
});

$('exportBtn').addEventListener('click', () => {
  const blob = new Blob([toCsv(store.getState().transactions)], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `ledger-${store.iso(new Date())}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
});

$('importInput').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const rows = fromCsv(await file.text());
    if (!confirm(`Replace your current data with ${rows.length} transactions from ${file.name}?`)) return;
    store.replaceAll(rows);
    showToast(`Imported ${rows.length} transactions`);
  } catch (err) {
    alert(`Couldn't import that file. ${err.message}`);
  }
});

// ---------- delete with undo ----------

let toastTimer;
let lastRemoved = null;

function showToast(text, undoable = false) {
  $('toastText').textContent = text;
  $('toastUndo').hidden = !undoable;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; lastRemoved = null; }, 5000);
}

$('toastUndo').addEventListener('click', () => {
  if (lastRemoved) store.restoreTransaction(lastRemoved);
  lastRemoved = null;
  $('toast').hidden = true;
});

$('txList').addEventListener('click', (e) => {
  const row = e.target.closest('[data-id]');
  if (!row) return;
  if (e.target.closest('.delete')) {
    lastRemoved = store.removeTransaction(row.dataset.id);
    if (ui.editingId === row.dataset.id) resetForm();
    showToast('Transaction deleted', true);
  } else {
    startEdit(row.dataset.id);
  }
});

$('txList').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('.tx')) startEdit(e.target.dataset.id);
});

// ---------- rendering ----------

function monthTx() {
  return store.getState().transactions.filter((t) => t.date.startsWith(ui.month));
}

function renderSummary(tx) {
  const { budget } = store.getState();
  const spent = tx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const income = tx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const left = budget - spent;

  const thisMonth = store.iso(new Date()).slice(0, 7);
  const total = daysInMonth(ui.month);
  let elapsed = total;
  if (ui.month === thisMonth) elapsed = new Date().getDate();
  else if (ui.month > thisMonth) elapsed = 0;
  const pace = elapsed / total;

  $('monthTitle').textContent = monthLabel(ui.month);
  $('leftAmount').textContent = formatMoney(Math.abs(left));
  $('leftLabel').textContent = left >= 0 ? 'left to spend' : 'over budget';
  $('incomeTotal').textContent = formatMoney(income);
  $('spentTotal').textContent = formatMoney(spent);
  $('budgetEdit').textContent = formatMoney(budget);

  const used = budget > 0 ? spent / budget : 0;
  $('barFill').style.width = `${Math.min(used, 1) * 100}%`;
  $('barPace').style.left = `${pace * 100}%`;
  $('barPace').hidden = elapsed === 0 || elapsed === total;
  document.querySelector('.pace').classList.toggle('over', left < 0);
  document.querySelector('.pace').classList.toggle('ahead', left >= 0 && used > pace + 0.05);
  $('budgetBar').setAttribute('aria-label', `${Math.round(used * 100)}% of budget used`);

  let note;
  if (left < 0) note = `You've gone ${formatMoney(-left)} past this month's budget.`;
  else if (elapsed === 0) note = 'This month hasn\'t started yet.';
  else if (elapsed === total) note = `Month closed at ${Math.round(used * 100)}% of budget.`;
  else {
    const daily = left / (total - elapsed + 1);
    note = used > pace + 0.05
      ? `Spending faster than planned. About ${formatMoney(daily)} a day keeps you on budget.`
      : `On track. You can spend about ${formatMoney(daily)} a day.`;
  }
  $('paceNote').textContent = note;
}

function renderBreakdown(tx) {
  const byCat = {};
  tx.filter((t) => t.type === 'expense').forEach((t) => { byCat[t.category] = (byCat[t.category] || 0) + t.amount; });
  const entries = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const max = entries[0]?.[1] || 1;
  $('categoryBars').innerHTML = entries.length
    ? entries.map(([cat, sum]) => `
        <li>
          <button class="cat-row" data-cat="${escapeHtml(cat)}" aria-pressed="${ui.category === cat}">
            <span class="cat-name">${escapeHtml(cat)}</span>
            <span class="cat-sum">${formatMoney(sum)}</span>
            <span class="cat-track"><span style="width:${(sum / max) * 100}%"></span></span>
          </button>
        </li>`).join('')
    : '<li class="muted">No spending this month.</li>';
}

$('categoryBars').addEventListener('click', (e) => {
  const btn = e.target.closest('.cat-row');
  if (!btn) return;
  ui.category = ui.category === btn.dataset.cat ? 'all' : btn.dataset.cat;
  $('categoryFilter').value = ui.category;
  render();
});

function renderCategoryFilter() {
  const all = [...new Set([...CATEGORIES.expense, ...CATEGORIES.income])];
  $('categoryFilter').innerHTML = '<option value="all">All categories</option>' +
    all.map((c) => `<option ${c === ui.category ? 'selected' : ''}>${c}</option>`).join('');
}

function renderList() {
  const tx = monthTx()
    .filter((t) => ui.type === 'all' || t.type === ui.type)
    .filter((t) => ui.category === 'all' || t.category === ui.category)
    .filter((t) => !ui.search || `${t.note} ${t.category}`.toLowerCase().includes(ui.search))
    .sort((a, b) => b.date.localeCompare(a.date));

  if (!tx.length) {
    const filtered = ui.search || ui.type !== 'all' || ui.category !== 'all';
    $('txList').innerHTML = `<p class="empty">${filtered
      ? 'Nothing matches these filters.'
      : `No transactions in ${monthLabel(ui.month)} yet. Use the form to add one.`}</p>`;
    return;
  }

  const groups = new Map();
  tx.forEach((t) => {
    if (!groups.has(t.date)) groups.set(t.date, []);
    groups.get(t.date).push(t);
  });

  $('txList').innerHTML = [...groups].map(([date, items]) => {
    const net = items.reduce((s, t) => s + (t.type === 'income' ? t.amount : -t.amount), 0);
    return `
      <div class="day">
        <div class="day-head">
          <span>${dayLabel(date)}</span>
          ${items.length > 1 ? `<span class="${net >= 0 ? 'pos' : ''}">${net >= 0 ? '+' : '−'}${formatMoney(Math.abs(net))}</span>` : ''}
        </div>
        ${items.map((t) => `
          <div class="tx ${ui.editingId === t.id ? 'editing' : ''}" data-id="${t.id}" tabindex="0" aria-label="Edit ${escapeHtml(t.category)} ${formatMoney(t.amount)}">
            <span class="tx-cat">${escapeHtml(t.category)}</span>
            <span class="tx-note">${escapeHtml(t.note)}</span>
            <span class="tx-amount ${t.type}">${t.type === 'income' ? '+' : '−'}${formatMoney(t.amount)}</span>
            <button class="delete" aria-label="Delete">×</button>
          </div>`).join('')}
      </div>`;
  }).join('');
}

function render() {
  const tx = monthTx();
  renderSummary(tx);
  renderBreakdown(tx);
  renderCategoryFilter();
  renderList();
}

store.subscribe(render);
resetForm();
render();
