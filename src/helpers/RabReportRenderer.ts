import { STATUS_LABELS_INTERNAL } from './rabLabels';
import { BA_ISSUER, COMPANY_PROFILES, RabCompany, RabSigner } from './rabCompanies';
import { terbilang, terbilangRupiah } from './RabCalculator';

export { CATEGORY_LABELS, WORK_TYPE_LABELS, STATUS_LABELS } from './rabLabels';

/** Place printed before the date on RAB / letters. */
export const RAB_PLACE = 'Jakarta';

/** Returns a data: URI for a file in views/rab-assets. */
export type AssetLoader = (file: string) => string;

const companyOf = (rab: any) => COMPANY_PROFILES[(rab.company as RabCompany) || 'cmc'] || COMPANY_PROFILES.cmc;

function signerImages(signer: RabSigner, asset: AssetLoader, classes: string[] = []): string {
  return signer.images.map((file, i) => `<img class="${classes[i] || ''}" src="${asset(file)}" alt="">`).join('');
}

function watermarkHtml(rab: any): string {
  return rab.status === 'approved' ? '' : `<div class="watermark">${escapeHtml(STATUS_LABELS_INTERNAL[rab.status] || 'DRAF')}</div>`;
}

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/{{(\w+)}}/g, (_, key) => (key in values ? values[key] : ''));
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

/** 920.000,00 */
export function formatMoneyId(value: number): string {
  return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value) || 0);
}

function formatQtyId(value: number): string {
  return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 3 }).format(Number(value) || 0);
}

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

/** "2026-03-04" -> "04 Maret 2026" (format surat) */
export function formatLetterDate(value: string): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) return value || '-';
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  return `${String(d).padStart(2, '0')} ${BULAN[m - 1]} ${y}`;
}

/** "2026-03-09" -> "Senin tanggal Sembilan bulan Maret tahun Dua Ribu Dua Puluh Enam (09-03-2026)" */
export function formatDateWords(value: string): string {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  const day = HARI[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  const dd = String(d).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  return `${day} tanggal ${terbilang(d)} bulan ${BULAN[m - 1]} tahun ${terbilang(y)} (${dd}-${mm}-${y})`;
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
export function renderRabReport(template: string, rab: any, asset: AssetLoader): string {
  const company = companyOf(rab);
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
  // Terbilang of the amount actually proposed (after rounding and location multiplier).
  summary.push(
    `<tr class="sum words"><td colspan="6"><em>Terbilang: ${escapeHtml(terbilangRupiah(rab.final_total ?? rab.grand_total))}</em></td></tr>`,
  );

  const approved = rab.status === 'approved';
  const values: Record<string, string> = {
    kop_src: asset(company.rabLetterhead),
    title: escapeHtml(rab.title),
    item_rows: rows,
    summary_rows: summary.join(''),
    notes_block: rab.notes ? `<div class="notes"><strong>Catatan:</strong>\n${escapeHtml(rab.notes)}</div>` : '',
    sign_place_date: escapeHtml(`${rab.letter_place || RAB_PLACE}, ${formatLongDate(rab.rab_date)}`),
    // Signature and stamp are only printed once the RAB is approved.
    signature: approved ? signerImages(company.rabSigner, asset, ['ttd']) : '<div class="ttd-empty"></div>',
    // CMC keeps the KLHK template wording; LBL follows its BA-KM letters (company name above the signature).
    sign_heading: company.shortCode === 'CMC' ? 'Mengetahui,' : `<strong>${escapeHtml(company.name)}</strong>`,
    signer_name: escapeHtml(company.rabSigner.name),
    signer_title: escapeHtml(company.rabSigner.title),
    watermark: watermarkHtml(rab),
  };

  return fill(template, values);
}

function itemRowsWithSections(items: any[], cols: (item: any, no: number) => string, colCount: number): string {
  const groups = groupBySection<any>(items);
  const showSections = groups.length > 1;
  let rows = '';
  let running = 0;
  groups.forEach((group, gi) => {
    if (showSections) {
      rows += `<tr class="sec"><td class="center">${sectionLetter(gi)}.</td><td colspan="${colCount - 1}">${escapeHtml(group.title)}</td></tr>`;
    }
    group.items.forEach((item, idx) => {
      running += 1;
      rows += cols(item, showSections ? idx + 1 : running);
    });
  });
  return rows || `<tr><td colspan="${colCount}" class="center">Belum ada item</td></tr>`;
}

/** Surat Penawaran Harga (format contoh SPH PT Laut Bumi Langit). */
export function renderOfferLetter(template: string, rab: any, asset: AssetLoader): string {
  const company = companyOf(rab);
  const rows = itemRowsWithSections(
    rab.items || [],
    (item, no) => `<tr>
      <td class="center">${no}</td>
      <td>${descriptionHtml(item.description)}</td>
      <td class="num">${formatQtyId(item.volume)}</td>
      <td class="center">${escapeHtml(item.unit)}</td>
      <td class="num">${formatMoneyId(item.unit_price)}</td>
      <td class="num">${formatMoneyId(item.total_price)}</td>
    </tr>`,
    6,
  );

  const sum = (label: string, value: string) => `<tr class="tot"><td colspan="5" class="label">${label}</td><td class="num val">${value}</td></tr>`;
  const summary: string[] = [sum('TOTAL', formatMoneyId(rab.subtotal))];
  if (Number(rab.overhead_amount) > 0) summary.push(sum(`OVERHEAD ${formatPercent(rab.overhead_percent)}%`, formatMoneyId(rab.overhead_amount)));
  if (Number(rab.discount_amount) > 0) summary.push(sum('DISKON', `(${formatMoneyId(rab.discount_amount)})`));
  summary.push(sum(`PPN ${formatPercent(rab.tax_percent)}%`, formatMoneyId(rab.tax_amount)));
  summary.push(sum('GRAND TOTAL', formatMoneyId(rab.grand_total)));
  if (Number(rab.rounding_unit) > 0) summary.push(sum('PEMBULATAN', formatMoneyId(rab.rounded_total)));
  if (Number(rab.location_count) > 1) summary.push(sum(`TOTAL ${Number(rab.location_count)} LOKASI`, formatMoneyId(rab.final_total)));

  const terms = String(rab.letter_terms || '').split('\n').map((t) => t.trim()).filter(Boolean);
  const approved = rab.status === 'approved';
  return fill(template, {
    watermark: watermarkHtml(rab),
    kop_src: asset(company.letterLetterhead),
    company_name: escapeHtml(company.name),
    letter_no: escapeHtml(rab.letter_no || '-'),
    letter_subject: escapeHtml(rab.letter_subject || 'Surat Penawaran Harga'),
    recipient: escapeHtml(rab.recipient || ''),
    letter_intro: escapeHtml(rab.letter_intro || ''),
    item_rows: rows,
    summary_rows: summary.join(''),
    final_amount: formatMoneyId(rab.final_total ?? rab.grand_total),
    final_words: escapeHtml(terbilangRupiah(rab.final_total ?? rab.grand_total)),
    terms_block: terms.length ? `<div class="terms">Catatan :<ul>${terms.map((t) => `<li>${escapeHtml(t.replace(/^-\s*/, ''))}</li>`).join('')}</ul></div>` : '',
    notes_block: rab.notes ? `<div class="notes">${escapeHtml(rab.notes)}</div>` : '',
    place_date: escapeHtml(`${rab.letter_place || RAB_PLACE}, ${formatLetterDate(rab.rab_date)}`),
    signature: approved ? signerImages(company.offerSigner, asset) : '',
    signer_name: escapeHtml(company.offerSigner.name),
    signer_title: escapeHtml(company.offerSigner.title),
  });
}

/** Berita Acara Kerusakan Mesin + lampiran dokumentasi (format contoh BA-KM KLHK-301). */
export function renderBeritaAcara(template: string, rab: any, photos: { caption: string | null; mime_type: string; data: Buffer }[], asset: AssetLoader): string {
  const issuer = COMPANY_PROFILES[BA_ISSUER.company];
  const damages: any[] = Array.isArray(rab.ba_damages) ? rab.ba_damages : [];
  const damageRows = damages.length
    ? damages.map((d) => `<tr><td>${escapeHtml(d.equipment)}</td><td>${escapeHtml(d.tool_name || '-')}</td><td>${escapeHtml(d.status || '-')}</td></tr>`).join('')
    : '<tr><td colspan="3">-</td></tr>';
  const para = (text: string) =>
    String(text)
      .split(/\n\s*\n/)
      .map((p) => `<p class="indent">${escapeHtml(p.trim()).replace(/\n/g, '<br>')}</p>`)
      .join('');

  let photosBlock = '';
  if (photos.length) {
    const single = photos.length === 1 ? ' single' : '';
    photosBlock = `<div class="page-break"></div><h3>Lampiran Dokumentasi</h3><div class="photos">${photos
      .map(
        (p, i) =>
          `<div class="photo${single}"><img src="data:${p.mime_type};base64,${Buffer.from(p.data).toString('base64')}" alt=""><div class="cap">Foto ${i + 1}${p.caption ? ` ${escapeHtml(p.caption)}` : ''}</div></div>`,
      )
      .join('')}</div>`;
  }

  const approved = rab.status === 'approved';
  return fill(template, {
    watermark: watermarkHtml(rab),
    kop_src: asset(issuer.letterLetterhead),
    ba_no: escapeHtml(rab.ba_no || '-'),
    ba_date: escapeHtml(rab.ba_date ? formatLetterDate(rab.ba_date) : '-'),
    ba_date_words: escapeHtml(rab.ba_date ? formatDateWords(rab.ba_date) : '-'),
    ba_station_name: escapeHtml(rab.ba_station_name || '-'),
    ba_location: escapeHtml(rab.ba_location || '-'),
    damage_rows: damageRows,
    chronology_block: rab.ba_chronology ? `<h3>C. Kronologi Kejadian</h3><div class="block">${para(rab.ba_chronology)}</div>` : '',
    impact_block: rab.ba_impact ? `<h3>${rab.ba_chronology ? 'D' : 'C'}. Dampak</h3><div class="block">${para(rab.ba_impact)}</div>` : '',
    company_name: escapeHtml(issuer.name),
    role: escapeHtml(BA_ISSUER.role),
    signature: approved ? signerImages(BA_ISSUER.signer, asset, ['stamp', 'sig']) : '',
    signer_name: escapeHtml(BA_ISSUER.signer.name),
    photos_block: photosBlock,
  });
}
