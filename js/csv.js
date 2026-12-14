const HEADER = ['date', 'type', 'category', 'amount', 'note'];

function cell(v) {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(transactions) {
  const rows = [...transactions]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((t) => HEADER.map((k) => cell(t[k])).join(','));
  return [HEADER.join(','), ...rows].join('\n');
}

// Small RFC 4180 parser: handles quoted fields, escaped quotes and commas inside quotes.
function parseRows(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((f) => f.trim() !== ''));
}

export function fromCsv(text) {
  const [head, ...rows] = parseRows(text.trim());
  if (!head) throw new Error('The file is empty.');
  const idx = Object.fromEntries(head.map((h, i) => [h.trim().toLowerCase(), i]));
  for (const k of ['date', 'type', 'amount']) {
    if (!(k in idx)) throw new Error(`Missing column "${k}".`);
  }
  return rows.map((r, n) => {
    const amount = Number(r[idx.amount]);
    const type = r[idx.type]?.trim();
    const date = r[idx.date]?.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`Row ${n + 2}: date must look like 2026-12-31.`);
    if (type !== 'income' && type !== 'expense') throw new Error(`Row ${n + 2}: type must be income or expense.`);
    if (!(amount > 0)) throw new Error(`Row ${n + 2}: amount must be a positive number.`);
    return {
      date,
      type,
      amount,
      category: r[idx.category]?.trim() || 'Other',
      note: r[idx.note]?.trim() || '',
    };
  });
}
