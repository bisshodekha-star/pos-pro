/**
 * confirm.js — Modern in-app replacement for window.confirm() / window.prompt().
 *
 * The native browser popups look out of place in a polished POS UI, and on
 * mobile they can't be styled at all. These two helpers render the same
 * dark, rounded modal style already used elsewhere in the app and return
 * a Promise so call sites stay simple:
 *
 *   if (await showConfirmModal('মুছে ফেলবেন?', 'নিশ্চিত হলে ফেরানো যাবে না।')) {
 *     // do the destructive thing
 *   }
 *
 *   const name = await showPromptModal('নতুন ক্যাটাগরি', 'ক্যাটাগরির নাম লিখুন');
 *   if (name) { ... }
 *
 * Both auto-clean themselves on Esc / backdrop click / cancel button.
 */

/**
 * Modern confirmation modal. Returns true if the user confirms, false otherwise.
 *
 * @param {string} title       — short heading ("মুছে ফেলবেন?")
 * @param {string} [message]   — supporting line (optional)
 * @param {object} [opts]
 *   - danger {boolean}    — true = red confirm button (destructive)
 *   - okText {string}     — label for the confirm button
 *   - cancelText {string} — label for the cancel button
 *   - icon {string}       — emoji shown in the round badge (e.g. "🗑️")
 */
export function showConfirmModal(title, message = '', opts = {}) {
  const {
    danger = false,
    okText = 'নিশ্চিত করুন',
    cancelText = 'বাতিল',
    icon = danger ? '⚠️' : '✅',
  } = opts;

  return new Promise(resolve => {
    // Remove any leftover modal — there should never be two at once.
    document.getElementById('app-confirm-modal')?.remove();

    const el = document.createElement('div');
    el.id = 'app-confirm-modal';
    el.className = 'fixed inset-0 z-[150] flex items-center justify-center bg-black/70 p-4 animate-fade-in';
    el.innerHTML = `
      <div class="bg-slate-900 border ${danger ? 'border-red-500/30' : 'border-slate-700'} rounded-3xl p-7 w-full max-w-[380px] text-center shadow-2xl animate-slide-up">
        <div class="w-16 h-16 mx-auto rounded-full flex items-center justify-center text-3xl mb-3"
             style="background:${danger ? 'rgba(239,68,68,.15)' : 'rgba(45,212,191,.15)'}">${icon}</div>
        <h2 class="text-xl font-bold mb-2">${escapeHtml(title)}</h2>
        ${message ? `<p class="text-slate-400 text-sm mb-5">${escapeHtml(message)}</p>` : '<div class="mb-4"></div>'}
        <div class="grid grid-cols-2 gap-2">
          <button class="bg-slate-800 border border-slate-700 text-slate-100 font-bold rounded-xl p-3.5" id="acm-cancel">${escapeHtml(cancelText)}</button>
          <button class="${danger ? 'bg-red-500 text-white' : 'bg-teal-500 text-slate-900'} font-bold rounded-xl p-3.5" id="acm-ok">${escapeHtml(okText)}</button>
        </div>
      </div>`;
    document.body.appendChild(el);

    const done = val => {
      el.remove();
      document.removeEventListener('keydown', onKey);
      resolve(val);
    };
    const onKey = e => {
      if (e.key === 'Escape') done(false);
      else if (e.key === 'Enter') done(true);
    };
    el.querySelector('#acm-cancel').onclick = () => done(false);
    el.querySelector('#acm-ok').onclick = () => done(true);
    el.addEventListener('mousedown', e => { if (e.target === el) done(false); });
    document.addEventListener('keydown', onKey);

    // Auto-focus the SAFER button so an accidental Enter doesn't wipe data:
    // for danger dialogs focus Cancel, otherwise focus OK.
    setTimeout(() => el.querySelector(danger ? '#acm-cancel' : '#acm-ok').focus(), 30);
  });
}

/**
 * Modern prompt modal — a styled replacement for window.prompt().
 * Returns the trimmed value the user typed, or '' if they cancel.
 *
 * @param {string} title         — heading ("নতুন ক্যাটাগরি")
 * @param {string} [placeholder] — input placeholder (optional)
 * @param {object} [opts]
 *   - defaultValue {string}
 *   - okText {string}
 *   - inputmode {string}  — passed through to the input (e.g. "decimal")
 *   - type {string}       — passed through to the input (e.g. "tel")
 */
export function showPromptModal(title, placeholder = '', opts = {}) {
  const {
    defaultValue = '',
    okText = '✅ সেভ করুন',
    inputmode = 'text',
    type = 'text',
  } = opts;

  return new Promise(resolve => {
    document.getElementById('app-prompt-modal')?.remove();

    const el = document.createElement('div');
    el.id = 'app-prompt-modal';
    el.className = 'fixed inset-0 z-[150] flex items-center justify-center bg-black/70 p-4 animate-fade-in';
    el.innerHTML = `
      <div class="bg-slate-900 border border-slate-700 rounded-3xl p-7 w-full max-w-[380px] text-center shadow-2xl animate-slide-up">
        <h2 class="text-xl font-bold mb-4">${escapeHtml(title)}</h2>
        <input
          id="apm-input"
          class="w-full bg-slate-950 border border-slate-700 rounded-xl p-3.5 text-center text-base text-slate-100 outline-none focus:border-teal-500"
          placeholder="${escapeHtml(placeholder)}"
          value="${escapeHtml(defaultValue)}"
          autocomplete="off"
          inputmode="${escapeHtml(inputmode)}"
          type="${escapeHtml(type)}">
        <p class="text-red-400 text-sm min-h-[20px] mt-2" id="apm-err"></p>
        <div class="grid grid-cols-2 gap-2 mt-1">
          <button class="bg-slate-800 border border-slate-700 text-slate-100 font-bold rounded-xl p-3.5" id="apm-cancel">বাতিল</button>
          <button class="bg-teal-500 text-slate-900 font-bold rounded-xl p-3.5" id="apm-ok">${escapeHtml(okText)}</button>
        </div>
      </div>`;
    document.body.appendChild(el);

    const input = el.querySelector('#apm-input');
    const err = el.querySelector('#apm-err');
    setTimeout(() => { input.focus(); input.select(); }, 30);

    const done = val => {
      el.remove();
      document.removeEventListener('keydown', onKey);
      resolve(val);
    };
    const onKey = e => {
      if (e.key === 'Escape') done('');
      else if (e.key === 'Enter') {
        const v = input.value.trim();
        if (v) done(v);
        else err.textContent = 'কিছু লিখুন';
      }
    };
    el.querySelector('#apm-cancel').onclick = () => done('');
    el.querySelector('#apm-ok').onclick = () => {
      const v = input.value.trim();
      if (v) done(v);
      else err.textContent = 'কিছু লিখুন';
    };
    el.addEventListener('mousedown', e => { if (e.target === el) done(''); });
    document.addEventListener('keydown', onKey);
  });
}

/** Tiny HTML-escaper so user-supplied strings never break out of the modal markup. */
function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])
  );
}
