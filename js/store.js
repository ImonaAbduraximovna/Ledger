const KEY = 'ledger.v1';

export const CATEGORIES = {
  expense: ['Groceries', 'Rent', 'Transport', 'Eating out', 'Utilities', 'Health', 'Shopping', 'Fun', 'Other'],
  income: ['Salary', 'Freelance', 'Gift', 'Other'],
};

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function iso(d) {
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

// A believable month of data so the app isn't empty on first visit.
function seed() {
  const now = new Date();
  const tx = [];
  const add = (daysAgo, type, category, amount, note) => {
    const d = new Date(now);
    d.setDate(d.getDate() - daysAgo);
    tx.push({ id: uid(), type, category, amount, note, date: iso(d) });
  };
  add(1, 'expense', 'Groceries', 54.2, 'Weekly shop');
  add(2, 'expense', 'Eating out', 18.5, 'Lunch with Sam');
  add(3, 'expense', 'Transport', 30, 'Metro card');
  add(5, 'income', 'Freelance', 420, 'Landing page for a dentist');
  add(6, 'expense', 'Utilities', 61.75, 'Electricity');
  add(8, 'expense', 'Groceries', 47.9, '');
  add(9, 'expense', 'Fun', 24, 'Cinema');
  add(11, 'expense', 'Health', 15.3, 'Pharmacy');
  add(12, 'expense', 'Shopping', 89, 'Winter boots');
  add(14, 'expense', 'Rent', 650, 'December rent');
  add(14, 'income', 'Salary', 1850, '');
  add(18, 'expense', 'Groceries', 38.4, '');
  add(20, 'expense', 'Eating out', 32, 'Pizza night');
  add(24, 'expense', 'Transport', 12.5, 'Taxi');
  add(33, 'expense', 'Groceries', 61, '');
  add(36, 'expense', 'Rent', 650, 'November rent');
  add(36, 'income', 'Salary', 1850, '');
  add(40, 'expense', 'Fun', 45, 'Concert');
  return { transactions: tx, budget: 1400, currency: 'USD' };
}

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn('Could not read saved data, starting fresh', e);
  }
  return seed();
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('Could not save', e);
  }
}

const listeners = new Set();
export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function emit() {
  persist();
  listeners.forEach((fn) => fn(state));
}

export const getState = () => state;

export function addTransaction(t) {
  state.transactions.push({ ...t, id: uid() });
  emit();
}

export function updateTransaction(id, patch) {
  state.transactions = state.transactions.map((t) => (t.id === id ? { ...t, ...patch } : t));
  emit();
}

export function removeTransaction(id) {
  const removed = state.transactions.find((t) => t.id === id);
  state.transactions = state.transactions.filter((t) => t.id !== id);
  emit();
  return removed;
}

export function restoreTransaction(t) {
  state.transactions.push(t);
  emit();
}

export function setBudget(value) {
  state.budget = value;
  emit();
}

export function replaceAll(transactions) {
  state.transactions = transactions.map((t) => ({ ...t, id: uid() }));
  emit();
}

export function resetDemo() {
  state = seed();
  emit();
}

export { iso };
