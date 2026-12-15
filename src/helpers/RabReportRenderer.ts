import { STATUS_LABELS_INTERNAL } from './rabLabels';

export { CATEGORY_LABELS, WORK_TYPE_LABELS, STATUS_LABELS } from './rabLabels';

/** Signer shown on every RAB, as on the company's manual RAB. */
export const RAB_SIGNER = { name: 'Eko Yusanto', title: 'Direktur Utama', place: 'Jakarta' };

export interface RabReportAssets {
  /** data: URI of the company letterhead */
  kop: string;
  /** data: URI of the director's signature + company stamp */
  signature: string;
}

export function escapeHtml(value: any): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Whole numbers with comma thousands, like the Excel RAB: 125,000,000 */
export function formatMoney(value: number): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(Number(value) || 0));
}

function formatQty(value: number): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 }).format(Number(value) || 0);
}

function formatPercent(value: number): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(Number(value) || 0);
}

export function formatLongDate(value: any): string {
  if (!value) return '-';
  let d: Date;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, day] = value.split('-').map(Number);
    d = new Date(Date.UTC(y, m - 1, day));
  } else {
    d = value instanceof Date ? value : new Date(value);
  }
  if (Number.isNaN(d.getTime())) return String(value);
  const tz = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? 'UTC' : 'Asia/Jakarta';
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: tz });
}

/** A, B, ..., Z, AA, AB ... */
export function sectionLetter(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    out = String.fromCharCode(65 + r) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/** Groups items by section in order of first appearance. */
export function groupBySection<T extends { section?: string | null }>(items: T[]): { title: string; items: T[] }[] {
  const groups: { title: string; items: T[] }[] = [];
  for (const item of items) {
    const title = (item.section || '').trim() || 'Lain-lain';
    let group = groups.find((g) => g.title === title);
    if (!group) {
      group = { title, items: [] };
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups;
}

function descriptionHtml(description: string): string {
  const lines = String(description || '').split('\n').map((l) => l.trimEnd()).filter((l, i) => i === 0 || l.trim().length);
  return lines.map((l) => escapeHtml(l)).join('<br>');
}

/** Fill the RAB HTML template (layout of the company's manual RAB). All user-provided values are escaped. */
export function renderRabReport(template: string, rab: any, assets: RabReportAssets): string {
  const groups = groupBySection<any>(rab.items || []);
  let rows = '';
  groups.forEach((group, gi) => {
    rows += `<tr class="section"><td class="c-no">${sectionLetter(gi)}.</td><td class="c-name">${escapeHtml(group.title)}</td><td></td><td></td><td></td><td></td></tr>`;
    group.items.forEach((item, idx) => {
      rows += `<tr>
        <td class="c-no">${idx + 1}</td>
        <td class="c-name">${descriptionHtml(item.description)}</td>
        <td class="c-price">${formatMoney(item.unit_price)}</td>
        <td class="c-qty">${formatQty(item.volume)}</td>
        <td class="c-unit">${escapeHtml(item.unit)}</td>
        <td class="c-total">${formatMoney(item.total_price)}</td>
      </tr>`;
    });
  });
  if (!rows) rows = '<tr><td colspan="6" style="text-align:center;padding:8px;">Belum ada item</td></tr>';

  const sum = (label: string, value: string, cls = '') =>
    `<tr class="sum ${cls}"><td colspan="5" class="label">${label}</td><td class="val">${value}</td></tr>`;
  const summary: string[] = [sum('Subtotal', formatMoney(rab.subtotal), 'first')];
  if (Number(rab.overhead_amount) > 0) summary.push(sum(`Overhead ${formatPercent(rab.overhead_percent)}%`, formatMoney(rab.overhead_amount)));
  if (Number(rab.discount_amount) > 0) summary.push(sum('Diskon', `(${formatMoney(rab.discount_amount)})`));
  summary.push(sum(`PPn ${formatPercent(rab.tax_percent)}%`, formatMoney(rab.tax_amount)));
  summary.push(sum('Jumlah Total', formatMoney(rab.grand_total), 'bold'));
  if (Number(rab.rounding_unit) > 0) summary.push(sum('Pembulatan', formatMoney(rab.rounded_total), 'boxed'));
  if (Number(rab.location_count) > 1) summary.push(sum(`Total ${Number(rab.location_count)} Lokasi`, formatMoney(rab.final_total), 'boxed'));

  const approved = rab.status === 'approved';
  const values: Record<string, string> = {
    kop_src: assets.kop,
    title: escapeHtml(rab.title),
    item_rows: rows,
    summary_rows: summary.join(''),
    notes_block: rab.notes ? `<div class="notes"><strong>Catatan:</strong>\n${escapeHtml(rab.notes)}</div>` : '',
    sign_place_date: escapeHtml(`${RAB_SIGNER.place}, ${formatLongDate(rab.rab_date)}`),
    // Signature and stamp are only printed once the RAB is approved.
    signature: approved ? `<img class="ttd" src="${assets.signature}" alt="Tanda tangan dan stempel">` : '<div class="ttd-empty"></div>',
    signer_name: escapeHtml(RAB_SIGNER.name),
    signer_title: escapeHtml(RAB_SIGNER.title),
    watermark: approved ? '' : `<div class="watermark">${escapeHtml(STATUS_LABELS_INTERNAL[rab.status] || 'DRAF')}</div>`,
  };

  return template.replace(/{{(\w+)}}/g, (_, key) => (key in values ? values[key] : ''));
}
