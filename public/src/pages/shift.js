/** shift.js — Cash page
 *
 * Redesigned (Fix 2):
 *   ┌──────────────────────────────┐
 *   │ ⚙️ ওপেনিং ক্যাশ (date + amount) │ ← set opening balance (top)
 *   ├──────────────────────────────┤
 *   │      💵 বর্তমান ক্যাশ ব্যালেন্স     │ ← always-visible balance (centre)
 *   │           ৳ 12,450            │
 *   ├──────────────────────────────┤
 *   │ 📋 সাম্প্রতিক লেনদেন              │ ← all entries (+ in / − out)
 *   │  ↗ বিক্রি            + 1,200    │
 *   │  ↘ খরচ             −    250    │
 *   └──────────────────────────────┘
 *
 * The opening cash flows into the cash_ledger as an 'opening' entry;
 * the current balance is just SUM(amount) over all 'cash' ledger
 * entries — money in is +, money out is −. So everything stays
 * automatically calculated with no manual arithmetic.
 *
 * The old shift open/close + day-end reconciliation UIs lived here
 * previously. They are removed from this page because they were the
 * "unnecessary text/entries" the user wanted gone. The underlying
 * /shifts and /reconcile APIs still exist in the backend, untouched.
 */
import { API } from '../api.js';
import { bn, dstr, dateKey, esc, num } from '../utils/format.js';
import { toast } from '../components/toast.js';
import { ENTRY_LABELS } from '../utils/accounts.js';

const INPUT = 'w-full bg-slate-800 border border-slate-700 rounded-xl p-3 text-slate-100 outline-none focus:border-teal-500';

export async function render() {
  // Fetch the cashbook once. /cashbook returns balances for every account
  // and the 60 most recent ledger entries (across all accounts). We then
  // filter to just the 'cash' account on the client — small list, no
  // extra round-trip needed.
  let cashBalance = 0;
  let entries = [];
  let loadErr = null;
  try {
    const r = await API.get('/cashbook?account=cash');
    const d = r.data;
    cashBalance = Number(d.balances?.cash) || 0;
    entries = (d.entries || []).filter(e => e.account === 'cash');
  } catch (err) {
    loadErr = err.message;
  }

  // ── Top: opening-cash setter ───────────────────────────────────────
  const openerHtml = `
    <div class="bg-slate-900 rounded-2xl p-5 mb-4">
      <h2 class="text-lg font-semibold mb-3">⚙️ ওপেনিং ক্যাশ</h2>
      <label class="block text-slate-400 text-sm mb-1">তারিখ</label>
      <input type="date" class="${INPUT} mb-3" id="cash-open-date" value="${dateKey(Date.now())}">
      <label class="block text-slate-400 text-sm mb-1">ক্যাশে এখন কত আছে? ৳</label>
      <input class="${INPUT} mb-3 text-lg" id="cash-open-amount" inputmode="decimal" placeholder="0" autocomplete="off">
      <button class="w-full bg-teal-500 text-slate-900 font-bold rounded-xl p-3.5" id="cash-open-save">✅ সেভ করুন</button>
    </div>
  `;

  // ── Centre: current balance, big and always visible ──────────────
  const balanceHtml = `
    <div class="rounded-2xl p-6 mb-4 text-center" style="background:linear-gradient(135deg,#0f766e,#0d9488);box-shadow:0 12px 30px rgba(13,148,136,.25)">
      <div class="text-slate-200 text-sm mb-1">💵 বর্তমান ক্যাশ ব্যালেন্স</div>
      <div class="text-4xl font-extrabold text-white" style="letter-spacing:.5px">${bn(cashBalance)}</div>
      <div class="text-slate-300/80 text-xs mt-2">সব লেনদেন স্বয়ংক্রিয়ভাবে হিসাব হয়</div>
    </div>
  `;

  // ── Below: transactions list (+ in / − out) ──────────────────────
  let txHtml;
  if (loadErr) {
    txHtml = `<div class="bg-red-500/10 border border-red-500/30 rounded-xl p-4 text-red-400 text-sm">ক্যাশ লোড ব্যর্থ: ${esc(loadErr)}</div>`;
  } else if (!entries.length) {
    txHtml = `<p class="text-slate-400 text-center py-4 m-0">এখনো কোনো লেনদেন নেই — উপরে ওপেনিং ক্যাশ দিন</p>`;
  } else {
    txHtml = entries.map(e => {
      const isIn = Number(e.amount) >= 0;
      const label = ENTRY_LABELS[e.entry_type] || e.entry_type;
      const note = e.note ? ' · ' + esc(e.note) : '';
      const icon = isIn ? '↗' : '↘';
      const sign = isIn ? '+' : '−';
      const tint = isIn ? 'rgba(34,197,94,.15)' : 'rgba(239,68,68,.15)';
      const color = isIn ? '#86efac' : '#fca5a5';
      return `
        <div class="flex items-center gap-3 py-3 border-b border-slate-800 last:border-0">
          <div class="w-10 h-10 rounded-xl flex items-center justify-center text-xl" style="background:${tint};color:${color}">${icon}</div>
          <div class="flex-1 min-w-0">
            <b class="block text-base truncate">${esc(label)}</b>
            <small class="text-slate-400">${dstr(e.entry_date)}${note}</small>
          </div>
          <span class="font-bold text-lg" style="color:${color}">${sign}${bn(Math.abs(Number(e.amount)))}</span>
        </div>`;
    }).join('');
  }

  const listHtml = `
    <div class="bg-slate-900 rounded-2xl p-5">
      <h2 class="text-lg font-semibold mb-2">📋 সাম্প্রতিক লেনদেন</h2>
      ${txHtml}
    </div>
  `;

  return `
    <h1 class="text-3xl font-bold text-center mb-1">⏰ ক্যাশ</h1>
    <p class="text-slate-400 text-center mb-6">ক্যাশ ব্যালেন্স ও লেনদেন</p>
    ${openerHtml}
    ${balanceHtml}
    ${listHtml}
  `;
}

export function init() {
  const saveBtn = document.getElementById('cash-open-save');
  if (!saveBtn) return;
  saveBtn.addEventListener('click', async () => {
    const amount = num(document.getElementById('cash-open-amount').value);
    if (!(amount >= 0)) { toast('টাকার পরিমাণ দিন'); return; }
    const date = document.getElementById('cash-open-date').value || dateKey(Date.now());
    try {
      await API.post('/cashbook', { action: 'opening', account: 'cash', amount, date });
      toast('✓ ওপেনিং ক্যাশ সেভ হয়েছে');
      location.reload();
    } catch (err) { toast('ত্রুটি: ' + err.message); }
  });
  // Enter submits the opening cash form
  const amt = document.getElementById('cash-open-amount');
  if (amt) amt.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); saveBtn.click(); }
  });
}
