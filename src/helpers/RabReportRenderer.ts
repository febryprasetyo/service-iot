import { terbilangRupiah } from './RabCalculator';
import { RAB_CATEGORIES } from '../types/rab.types';

export const CATEGORY_LABELS: Record<string, string> = {
  material: 'Material / Peralatan',
  jasa: 'Jasa / Tenaga Kerja',
  transport: 'Transportasi & Akomodasi',
  lainnya: 'Lain-lain',
};

export const WORK_TYPE_LABELS: Record<string, string> = {
  instalasi: 'Instalasi',
  maintenance: 'Maintenance',
  kalibrasi: 'Kalibrasi',
  lainnya: 'Lainnya',
};

export const STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  submitted: 'Diajukan',
  approved: 'Disetujui',
  rejected: 'Ditolak',
};

export function escapeHtml(value: any): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatRupiah(value: number): string {
  return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(Number(value) || 0);
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 }).format(Number(value) || 0);
}

function formatDate(value: any): string {
  if (!value) return '-';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' });
}

const ROMAN = ['I', 'II', 'III', 'IV'];

/** Fill the RAB HTML template. All user-provided values are escaped. */
export function renderRabReport(template: string, rab: any): string {
  const items: any[] = rab.items || [];
  let rows = '';
  let groupIndex = 0;
  for (const category of RAB_CATEGORIES) {
    const groupItems = items.filter((i) => i.category === category);
    if (!groupItems.length) continue;
    const groupTotal = groupItems.reduce((s, i) => s + Number(i.total_price || 0), 0);
    rows += `<tr class="group-row"><td class="center">${ROMAN[groupIndex] || groupIndex + 1}</td><td colspan="5">${escapeHtml(CATEGORY_LABELS[category])}</td></tr>`;
    groupItems.forEach((item, idx) => {
      rows += `<tr>
        <td class="center">${idx + 1}</td>
        <td>${escapeHtml(item.description)}</td>
        <td class="num">${formatNumber(item.volume)}</td>
        <td class="center">${escapeHtml(item.unit)}</td>
        <td class="num">${formatRupiah(item.unit_price)}</td>
        <td class="num">${formatRupiah(item.total_price)}</td>
      </tr>`;
    });
    rows += `<tr class="group-total"><td></td><td colspan="4">Sub Jumlah ${escapeHtml(CATEGORY_LABELS[category])}</td><td class="num">${formatRupiah(groupTotal)}</td></tr>`;
    groupIndex++;
  }
  if (!rows) rows = '<tr><td colspan="6" class="center">Belum ada item</td></tr>';

  const summary: string[] = [`<tr><td>Jumlah</td><td class="num">Rp ${formatRupiah(rab.subtotal)}</td></tr>`];
  if (Number(rab.overhead_amount) > 0) {
    summary.push(`<tr><td>Overhead &amp; Keuntungan (${formatNumber(rab.overhead_percent)}%)</td><td class="num">Rp ${formatRupiah(rab.overhead_amount)}</td></tr>`);
  }
  if (Number(rab.discount_amount) > 0) {
    summary.push(`<tr><td>Diskon</td><td class="num">- Rp ${formatRupiah(rab.discount_amount)}</td></tr>`);
  }
  summary.push(`<tr><td>PPN (${formatNumber(rab.tax_percent)}%)</td><td class="num">Rp ${formatRupiah(rab.tax_amount)}</td></tr>`);
  summary.push(`<tr class="grand"><td>TOTAL</td><td class="num">Rp ${formatRupiah(rab.grand_total)}</td></tr>`);

  const values: Record<string, string> = {
    rab_no: escapeHtml(rab.rab_no),
    status_label: escapeHtml(STATUS_LABELS[rab.status] || rab.status),
    title: escapeHtml(rab.title),
    rab_date: escapeHtml(formatDate(rab.rab_date)),
    work_type: escapeHtml(WORK_TYPE_LABELS[rab.work_type] || rab.work_type),
    client_name: escapeHtml(rab.client_name || '-'),
    station_name: escapeHtml(rab.station_name || '-'),
    location: escapeHtml(rab.location || '-'),
    item_rows: rows,
    summary_rows: summary.join(''),
    terbilang: escapeHtml(terbilangRupiah(rab.grand_total)),
    notes_block: rab.notes ? `<div class="notes-box"><strong>Catatan:</strong>\n${escapeHtml(rab.notes)}</div>` : '',
    created_by_name: escapeHtml(rab.created_by_name || rab.created_by_username || '-'),
    approved_by_name: rab.status === 'approved' ? escapeHtml(rab.approved_by_name || rab.approved_by_username || '-') : '( ___________________________ )',
    approved_at: rab.status === 'approved' ? escapeHtml(formatDate(rab.approved_at)) : 'PT Cahaya Mas Cemerlang',
    client_sign: escapeHtml(rab.client_name || 'Klien / Instansi'),
  };

  return template.replace(/{{(\w+)}}/g, (_, key) => (key in values ? values[key] : ''));
}
