/**
 * format.js — Bengali numeral, currency, date formatting utilities
 *
 * bn()       : currency with numerals → "৳1,250"
 * N()        : plain number with numerals → "1,250"
 * en()       : Bengali digits → English digits (used when parsing input)
 * toBnDigits : kept for backwards compatibility — returns the input unchanged
 *              so that ALL numbers in the UI are shown in English (0-9).
 */

import { WEEKDAYS, MONTHS } from '../config.js';

/** English digit → Bengali digit lookup (kept for en() reverse-mapping) */
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

/**
 * Previously converted English digits → Bengali digits.
 * Now a no-op: the UI must show all numbers in English (0-9), so this
 * function just returns the input string unchanged. Existing call sites
 * that pipe through toBnDigits keep working but display English digits.
 */
export function toBnDigits(s) {
  return String(s);
}

/** Convert Bengali digits in a string back to English digits */
export function en(x) {
  if (x === null || x === undefined) return '';
  return String(x).replace(/[০-৯]/g, d => String(BN_DIGITS.indexOf(d)));
}

/** Currency string with numerals: 1250 → "৳1,250" */
export function bn(n) {
  const num = Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
  return '৳' + toBnDigits(num);
}

/** Plain number with numerals: 1250 → "1,250" */
export function N(x) {
  return toBnDigits(Number(x).toLocaleString('en-US'));
}

/**
 * @deprecated Use en() instead. Kept for backwards compatibility —
 * older code imported `bnd` and used it as a Bengali→English digit
 * converter (despite the misleading name). It now does exactly that.
 */
export function bnd(x) {
  return en(x);
}

/** Parse a value to number (handles Bengali numerals, strings) */
export function num(x) {
  if (x === null || x === undefined || x === '') return 0;
  const s = en(String(x)).replace(/[^\d.-]/g, '');
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

/** Date key: YYYY-MM-DD (local time) — kept in English digits for SQL */
export function dateKey(ts) {
  const d = new Date(ts);
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
}

/** Full date string: বুধবার, 18 নভেম্বর 2026 */
export function dstr(ts) {
  const d = new Date(ts);
  return WEEKDAYS[d.getDay()] + ', ' + toBnDigits(d.getDate()) + ' ' +
         MONTHS[d.getMonth()] + ' ' + toBnDigits(d.getFullYear());
}

/** Time string: দুপুর 1:57 */
export function tm(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const h = d.getHours();
  const period = h < 6 ? 'ভোর' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 18 ? 'বিকাল' : h < 20 ? 'সন্ধ্যা' : 'রাত';
  return period + ' ' + toBnDigits(h % 12 || 12) + ':' + toBnDigits(String(d.getMinutes()).padStart(2, '0'));
}

/** Stock status tone */
export function stockTone(s) {
  return s <= 10 ? 'due' : s <= 20 ? 'low' : 'paid';
}

/** Escape HTML */
export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])
  );
}
