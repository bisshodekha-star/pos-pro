/**
 * receipt.js — Receipt printing (80mm / 58mm thermal) & WhatsApp sending
 *
 * The receipt is rendered inside its own hidden iframe, so the main app's
 * layout never leaks into the print. The page height is measured and set
 * exactly, so the printer always gets ONE page sized to the receipt.
 */
import { getState } from '../store.js';
import { bn, dstr, tm } from '../utils/format.js';

const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = n => (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const METHODS = { cash: 'Cash', bkash: 'bKash', nagad: 'Nagad', rocket: 'Rocket', bank: 'Bank', card: 'Card' };

function fmtDate(d) {
  const p = n => String(n).padStart(2, '0');
  return `${p(d.getDate())}-${MON[d.getMonth()]}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function getReceiptWidth(settings = {}) {
  const mode = String(settings.receipt_width || settings.printer_size || '80');
  const custom = Number(settings.receipt_custom_width);
  return mode === 'custom' ? Math.min(120, Math.max(40, custom || 80)) : (mode === '58' ? 58 : 80);
}

const RECEIPT_CSS = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:#fff;color:#000}
body{--k:1;font-family:'Roboto Condensed','Hind Siliguri','Arial Narrow',Arial,sans-serif;font-size:calc(14px*var(--k));line-height:1.25;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body.narrow{--k:.78}
.receipt{width:100%;padding:3mm 3.5mm 4mm}
.hd{display:flex;align-items:center;justify-content:center;gap:6px}
.hd img{max-height:calc(44px*var(--k));max-width:30%;object-fit:contain}
.sn{font-family:Montserrat,'Roboto Condensed',Arial,sans-serif;font-weight:800;font-size:calc(23px*var(--k));line-height:1.05;text-transform:uppercase}
.ln{text-align:center;margin-top:3px}
.ad{text-transform:uppercase}
hr{border:0;border-top:1px solid #000;margin:6px 0}
.iv{font-size:calc(15px*var(--k));margin:2px 0}
.iv b{font-weight:700}
.cu{margin:3px 0 10px;min-height:1.3em;font-size:calc(15px*var(--k))}
table{width:100%;border-collapse:collapse;table-layout:fixed}
th{font-weight:700;font-size:calc(15px*var(--k));padding:5px 0;border-top:1px solid #000;border-bottom:1px solid #000}
td{padding:5px 0;vertical-align:top;font-size:calc(15px*var(--k));line-height:1.2}
tr.it+tr.it td{border-top:1px dashed #000}
tr.it:last-child td{border-bottom:1px solid #000}
.l{text-align:left}th:nth-child(3),td:nth-child(3){padding-right:5px}.r{text-align:right}.m{text-align:center}
td.nm{padding-right:2px;word-break:break-word}
.tt{text-align:right;font-size:calc(16px*var(--k));margin-top:4px}
.nt{text-align:right;font-weight:700;font-size:calc(22px*var(--k));margin-top:6px;line-height:1.1}
.th{border:1px solid #000;border-radius:7px;text-align:center;font-weight:700;font-size:calc(17px*var(--k));padding:4px 3px;margin-top:14px}
.fn{text-align:center;margin-top:6px;font-size:calc(15px*var(--k));line-height:1.25}
.pw{text-align:center;margin-top:7px;font-size:calc(14px*var(--k))}
`;

function buildReceiptHtml(sale, s) {
  const shop = s.shop_name || 'POS Pro';
  const items = sale.items || [];
  const rows = items.map(it => {
    const qty = parseInt(it.qty) || 1;
    const unit = parseFloat(it.unit_price) || 0;
    let total = parseFloat(it.total);
    if (!Number.isFinite(total)) total = unit * qty - (parseFloat(it.discount) || 0);
    let disc = parseFloat(it.discount);
    if (!Number.isFinite(disc)) disc = Math.max(0, unit * qty - total);
    it._disc = disc;
    return `<tr class="it">
      <td class="l nm">${esc(it.product_name)}${it.barcode ? `<br>(In: ${esc(it.barcode)})` : ''}</td>
      <td class="m">${qty}</td>
      <td class="r">${money(unit)}</td>
      <td class="m">${disc > 0 ? `(Dis: ${money(disc)})` : ''}</td>
      <td class="r">${money(total)}</td>
    </tr>`;
  }).join('');

  const subtotal = items.reduce((a, it) => a + (parseFloat(it.unit_price) || 0) * (parseInt(it.qty) || 1), 0);
  const itemDisc = items.reduce((a, it) => a + (it._disc || 0), 0);
  const allDisc = itemDisc + (parseFloat(sale.bd) || 0);
  const net = parseFloat(sale.t) || 0;
  const vat = parseFloat(sale.vat) || 0;
  const vatPct = parseFloat(sale.vatPct) || 0;
  const paid = parseFloat(sale.paid) || 0;
  const method = METHODS[sale.method] || 'Cash';
  const walkin = !sale.who || sale.who === 'ওয়াক-ইন';
  const cust = (walkin ? '' : esc(sale.who)) + (sale.phone ? (walkin ? '' : ' / ') + esc(sale.phone) : '');
  const date = sale.date ? new Date(sale.date) : new Date();
  const when = fmtDate(isNaN(date) ? new Date() : date);
  const phones = [s.shop_phone, s.shop_phone2].filter(Boolean).join(' / ');
  const footer = s.receipt_footer || 'Exchange allowed within 15 days with this invoice. No cash refund.';

  return `
    <div class="hd">${s.shop_logo ? `<img src="${esc(s.shop_logo)}">` : ''}<div class="sn">${esc(shop)}</div></div>
    ${s.shop_address ? `<div class="ln ad">${esc(s.shop_address)}</div>` : ''}
    ${phones ? `<div class="ln">Mobile: ${esc(phones)}</div>` : ''}
    ${s.shop_bin ? `<div class="ln">VAT Reg. BIN: ${esc(s.shop_bin)}</div>` : ''}
    <hr>
    <div class="iv"><b>INVOICE:</b> ${esc(sale.no)}</div>
    <div class="iv"><b>DATE:</b> ${when}</div>
    <hr>
    <div class="cu">Name / Mobile : ${cust}</div>
    <table>
      <colgroup><col style="width:31%"><col style="width:8%"><col style="width:19%"><col style="width:22%"><col style="width:20%"></colgroup>
      <thead><tr><th class="l">Item</th><th class="m">Qty</th><th class="r">Price</th><th class="m">Discount</th><th class="r">Total</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="tt" style="margin-top:8px">SUB TOTAL: ${money(subtotal)} Tk</div>
    ${allDisc > 0 ? `<div class="tt">DISCOUNT: -${money(allDisc)} Tk</div>` : ''}
    ${vat > 0 ? `<div class="tt">VAT${vatPct ? ' (' + vatPct + '%)' : ''} (Included): ${money(vat)} Tk</div>` : ''}
    <div class="nt">NET AMOUNT: ${money(net)} Tk</div>
    <div class="tt">PAID BY: ${method} (${money(paid)})</div>
    ${sale.ret > 0 ? `<div class="tt">CHANGE: ${money(sale.ret)} Tk</div>` : ''}
    ${sale.due > 0 ? `<div class="tt"><b>DUE: ${money(sale.due)} Tk</b></div>` : ''}
    <div class="th">Thanks for shopping with ${esc(shop)}!</div>
    <div class="fn">${esc(footer)}</div>
    <div class="pw">Powered by Imran</div>`;
}

/** Render `inner` in a hidden iframe, size the page to the content, print once. */
async function printInFrame(inner, width) {
  document.getElementById('pos-receipt-frame')?.remove();
  const f = document.createElement('iframe');
  f.id = 'pos-receipt-frame';
  f.setAttribute('aria-hidden', 'true');
  f.style.cssText = `position:fixed;left:-10000px;top:0;width:${width}mm;height:1200px;border:0;visibility:hidden`;
  document.body.appendChild(f);
  const doc = f.contentDocument;
  doc.open();
  doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Receipt</title>
<link id="gf" rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Roboto+Condensed:wght@400;700&family=Montserrat:wght@800&family=Hind+Siliguri:wght@400;700&display=swap">
<style id="pg">@page{size:${width}mm auto;margin:0}</style><style>${RECEIPT_CSS}</style></head>
<body class="${width < 70 ? 'narrow' : ''}"><div class="receipt" id="rc">${inner}</div></body></html>`);
  doc.close();

  const wait = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);
  const link = doc.getElementById('gf');
  if (!link.sheet) await wait(new Promise(r => { link.onload = link.onerror = r; }), 2500);
  const text = doc.body.innerText || 'a';
  await wait(Promise.all([
    doc.fonts.load('400 14px "Roboto Condensed"', text),
    doc.fonts.load('700 14px "Roboto Condensed"', text),
    doc.fonts.load('800 23px Montserrat', text),
    doc.fonts.load('400 14px "Hind Siliguri"', text),
    doc.fonts.load('700 14px "Hind Siliguri"', text),
  ]).catch(() => {}), 2500);
  await wait(Promise.all([...doc.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }))), 2500);

  const px = doc.getElementById('rc').getBoundingClientRect().height;
  const mm = Math.ceil(px * 25.4 / 96) + 3;
  doc.getElementById('pg').textContent =
    `@page{size:${width}mm ${mm}mm;margin:0}html,body{width:${width}mm;height:${mm}mm;overflow:hidden}`;

  const w = f.contentWindow;
  w.onafterprint = () => setTimeout(() => f.remove(), 500);
  setTimeout(() => f.remove(), 600000);
  w.focus();
  w.print();
}

export function printReceipt(sale) {
  const s = getState().settings || {};
  printInFrame(buildReceiptHtml(sale, s), getReceiptWidth(s));
}

export function printTestReceipt() {
  const s = getState().settings || {};
  const width = getReceiptWidth(s);
  printInFrame(buildReceiptHtml({
    no: 'TEST-0001', t: 1250, paid: 1250, ret: 0, due: 0, bd: 0, vat: 0, method: 'cash', who: '',
    items: [{ product_name: 'Printer Test Item', qty: 1, unit_price: 1250, discount: 0, total: 1250 }],
  }, s), width);
}

export function printTestLabel() {
  const s = getState().settings || {};
  const width = Math.min(100, Math.max(20, Number(s.label_width_mm) || 50));
  const height = Math.min(100, Math.max(10, Number(s.label_height_mm) || 25));
  const area = document.getElementById('print-area') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'print-area' }));
  let style = document.getElementById('pos-label-print-style');
  if (!style) { style = document.createElement('style'); style.id = 'pos-label-print-style'; document.head.appendChild(style); }
  style.textContent = `@page{size:${width}mm ${height}mm;margin:0}@media print{#print-area .lbl{width:${width}mm!important;height:${height}mm!important;break-after:page;page-break-after:always}#print-area .lbl:last-child{break-after:auto;page-break-after:auto}}#print-area .lbl{width:${width}mm;height:${height}mm}#print-area .lbl svg{width:${Math.max(12,width-6)}mm;height:${Math.max(5,Math.min(height*.42,height-12))}mm}`;
  area.innerHTML = `<div class="lbl"><small>${s.shop_name || 'POS Pro'}</small><b>টেস্ট পণ্য (M)</b><svg id="pos-test-barcode"></svg><span>৳ 1,250</span></div>`;
  if (typeof JsBarcode === 'function') JsBarcode('#pos-test-barcode', '8901234567890', { format:'CODE128', width:1.4, height:Math.max(12,height*.42), displayValue:true, fontSize:11, margin:0, background:'#fff' });
  setTimeout(() => window.print(), 150);
}

export function sendWhatsApp(sale) {
  const s = getState().settings;
  const shop = s.shop_name || 'POS Pro';
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  const dateStr = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const itemsText = (sale.items || []).map(it => `• ${it.product_name} × ${parseInt(it.qty)||1} = ${bn(parseFloat(it.total)||0)}`).join('\n');
  const methodLabels = { cash: 'নগদ', bkash: 'bKash', nagad: 'Nagad', rocket: 'Rocket', bank: 'ব্যাংক', card: 'কার্ড' };
  const methodLabel = methodLabels[sale.method] || 'নগদ';

  let msg = `*${shop}*\n`;
  if (s.shop_address) msg += `${s.shop_address}\n`;
  if (s.shop_phone) msg += `📞 ${s.shop_phone}\n`;
  msg += `\n*ইনভয়েস:* ${sale.no}\n*তারিখ:* ${dateStr}\n*কাস্টমার:* ${sale.who || ''}\n`;
  msg += `\n*পণ্য:*\n${itemsText}\n`;
  const allDisc = (sale.items || []).reduce((a, it) => a + (parseFloat(it.discount) || 0), 0) + (parseFloat(sale.bd) || 0);
  if (allDisc > 0) msg += `\n*ছাড়:* -${bn(allDisc)}`;
  if (parseFloat(sale.vat) > 0) msg += `\n*VAT${sale.vatPct ? ' (' + sale.vatPct + '%)' : ''}:* ${bn(sale.vat)}`;
  msg += `\n*মোট:* ${bn(sale.t)}\n*${methodLabel}:* ${bn(sale.paid)}\n`;
  if (sale.ret > 0) msg += `*ফেরত:* ${bn(sale.ret)}\n`;
  if (sale.due > 0) msg += `*বাকি:* ${bn(sale.due)}\n`;
  msg += `\n${s.receipt_footer || '3 দিনের মধ্যে রিটার্ন গ্রহণযোগ্য'}\n`;
  msg += `\n_Powered by POS Pro_`;

  const phone = sale.phone || '';
  const url = phone
    ? `https://api.whatsapp.com/send?phone=88${phone}&text=${encodeURIComponent(msg)}`
    : `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;
  window.open(url, '_blank');
}
