'use strict';

const KEY = 'monthly-spendings-v1';
const money = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const COLUMNS = {
  subs: [
    { key: 'active', label: 'Active', type: 'checkbox' },
    { key: 'name', label: 'Name', type: 'text' },
    { key: 'amount', label: 'Price (RON)', type: 'amount' },
    { key: 'day', label: 'Day charged', type: 'day' },
  ],
  shop: [
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'name', label: 'Shop', type: 'text' },
    { key: 'amount', label: 'Amount (RON)', type: 'amount' },
    { key: 'notes', label: 'Notes', type: 'text' },
  ],
};
COLUMNS.house = COLUMNS.subs.map(c =>
  c.key === 'name' ? { ...c, label: 'Bill' } :
  c.key === 'amount' ? { ...c, label: 'Amount (RON)' } : c);

const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, '0');
const now = new Date();
const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

function warn(message) {
  $('warning').textContent = message;
  $('warning').hidden = !message;
}

// Accepts "185,50", "185.50" and "1.234,50". Returns null if it is not a valid amount.
function parseAmount(text) {
  let s = String(text).replace(/\s/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

// Keeps only known fields with the right types, so a bad file cannot break the page.
function clean(raw) {
  if (!raw || !['subs', 'house', 'shop'].every(k => Array.isArray(raw[k]))) {
    throw new Error('not a Monthly Spendings backup');
  }
  const result = {};
  for (const list of ['subs', 'house', 'shop']) {
    result[list] = raw[list].map(row => {
      const out = {};
      for (const { key, type } of COLUMNS[list]) {
        const v = row?.[key];
        if (type === 'checkbox') out[key] = v === true;
        else if (type === 'amount') out[key] = Number.isFinite(v) ? v : null;
        else if (type === 'day') out[key] = Number.isInteger(v) && v >= 1 && v <= 31 ? v : null;
        else out[key] = typeof v === 'string' ? v : '';
      }
      return out;
    });
  }
  return result;
}

function load() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return clean(JSON.parse(saved));
  } catch (error) {
    warn('Saved data could not be read. Import a backup before changing anything.');
  }
  return { subs: [], house: [], shop: [] };
}

let data = load();

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    warn('');
  } catch (error) {
    warn('This browser is not saving your data. Use "Export backup" before closing the page.');
  }
}

const sum = rows => rows.reduce((total, row) => total + Math.round((row.amount || 0) * 100), 0) / 100;
const inMonth = row => row.date.startsWith($('month').value);

function updateTotals() {
  const subs = sum(data.subs.filter(r => r.active));
  const house = sum(data.house.filter(r => r.active));
  const shop = sum(data.shop.filter(inMonth));
  $('total-subs').textContent = `${money.format(subs)} RON`;
  $('total-house').textContent = `${money.format(house)} RON`;
  $('total-shop').textContent = `${money.format(shop)} RON`;
  $('total-all').textContent = `${money.format(subs + house + shop)} RON`;
}

// Orange marks an active or shopping row that still lacks a number.
function markMissing(tr, row) {
  const counts = row.active !== false;
  for (const input of tr.querySelectorAll('[data-type=amount], [data-type=day]')) {
    input.classList.toggle('missing', counts && input.value.trim() === '');
  }
}

function cell(label, child, narrow) {
  const td = document.createElement('td');
  td.dataset.label = label;
  if (narrow) td.className = 'narrow';
  td.append(child);
  return td;
}

function buildRow(list, row) {
  const tr = document.createElement('tr');
  for (const { key, label, type } of COLUMNS[list]) {
    const input = document.createElement('input');
    input.dataset.type = type;
    input.setAttribute('aria-label', label);
    if (type === 'checkbox') {
      input.type = 'checkbox';
      input.checked = row[key];
    } else {
      input.type = type === 'date' ? 'date' : 'text';
      if (type === 'amount') input.inputMode = 'decimal';
      if (type === 'day') { input.inputMode = 'numeric'; input.placeholder = '1-31'; }
      input.value = type === 'amount' && row[key] !== null ? money.format(row[key]) : row[key] ?? '';
    }
    input.addEventListener('change', () => {
      if (type === 'checkbox') {
        row[key] = input.checked;
      } else if (type === 'amount') {
        row[key] = parseAmount(input.value);
        input.value = row[key] === null ? '' : money.format(row[key]);
      } else if (type === 'day') {
        const n = Number(input.value);
        row[key] = Number.isInteger(n) && n >= 1 && n <= 31 ? n : null;
        input.value = row[key] ?? '';
      } else {
        row[key] = input.value;
      }
      save();
      markMissing(tr, row);
      updateTotals();
      if (type === 'date') render();
    });
    tr.append(cell(label, input, type === 'checkbox'));
  }

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.textContent = 'Delete';
  remove.addEventListener('click', () => {
    if (!confirm(`Delete "${row.name || 'this row'}"?`)) return;
    data[list].splice(data[list].indexOf(row), 1);
    save();
    render();
  });
  tr.append(cell('', remove, true));
  markMissing(tr, row);
  return tr;
}

function render() {
  $('subs').replaceChildren(...data.subs.map(r => buildRow('subs', r)));
  $('house').replaceChildren(...data.house.map(r => buildRow('house', r)));
  const trips = data.shop.filter(inMonth).sort((a, b) => a.date.localeCompare(b.date));
  $('shop').replaceChildren(...trips.map(r => buildRow('shop', r)));
  updateTotals();
}

for (const button of document.querySelectorAll('[data-add]')) {
  button.addEventListener('click', () => {
    const list = button.dataset.add;
    const month = $('month').value;
    data[list].push(list === 'shop'
      ? { date: today.startsWith(month) ? today : `${month}-01`, name: '', amount: null, notes: '' }
      : { active: false, name: '', amount: null, day: null });
    save();
    render();
  });
}

$('month').value = today.slice(0, 7);
$('month').addEventListener('change', () => {
  if (!$('month').value) $('month').value = today.slice(0, 7);
  render();
});

$('export').addEventListener('click', () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  link.download = `monthly-spendings-${today}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});

$('import').addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    const imported = clean(JSON.parse(await file.text()));
    const hasData = data.subs.length + data.house.length + data.shop.length > 0;
    if (hasData && !confirm('Replace everything on this page with the backup?')) return;
    data = imported;
    save();
    render();
  } catch (error) {
    warn(`Could not import that file: ${error.message}`);
  }
});

render();
