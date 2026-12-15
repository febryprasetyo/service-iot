import { RabListFilter, RabRepository } from '../repositories/RabRepository';
import { calculateItemTotal, calculateRabTotals, formatRabNo, romanMonth } from '../helpers/RabCalculator';
import { COMPANY_PROFILES, DEFAULT_LETTER_TERMS, RAB_COMPANIES, defaultLetterIntro } from '../helpers/rabCompanies';
import {
  RAB_CATEGORIES,
  RAB_DOCUMENT_TYPES,
  RAB_ROUNDING_UNITS,
  RabBaDamage,
  RAB_STATUSES,
  RAB_WORK_TYPES,
  RabInput,
  RabItemInput,
  RabItemRow,
  RabMasterItemInput,
  RabStatus,
  RabUser,
} from '../types/rab.types';
import { createError, nowWib } from '../utils/util';

const MONEY_FIELDS = [
  'overhead_percent', 'discount_amount', 'tax_percent', 'subtotal', 'overhead_amount', 'tax_amount', 'grand_total',
  'rounding_unit', 'rounded_total', 'location_count', 'final_total',
];
const ITEM_MONEY_FIELDS = ['volume', 'unit_price', 'total_price'];
const EDITABLE_STATUSES: RabStatus[] = ['draft', 'rejected'];
const PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_PHOTOS = 10;

/** "007/RAB/CMC/XII/2026" -> 7 */
/** Swap the company segment of an existing RAB number (keeps sequence, month and year). */
export function withRabNoCompany(rabNo: string, companyCode: string): string {
  const parts = String(rabNo || '').split('/');
  if (parts.length !== 5 || parts[1] !== 'RAB') return rabNo;
  parts[2] = companyCode;
  return parts.join('/');
}

export function sequenceFromRabNo(rabNo: string): number {
  return parseInt(String(rabNo || '').split('/')[0], 10) || 0;
}

/** e.g. 007/SPH/LBL/XII/2026 */
export function formatLetterNo(sequence: number, company: 'cmc' | 'lbl', date: string): string {
  const [year, month] = date.split('-').map(Number);
  return `${String(sequence).padStart(3, '0')}/SPH/${COMPANY_PROFILES[company].shortCode}/${romanMonth(month)}/${year}`;
}

/** e.g. 007/BA-KM/CMC/OMS/III/2026 (format contoh BA-KM KLHK-301) */
export function formatBaNo(sequence: number, date: string): string {
  const [year, month] = date.split('-').map(Number);
  return `${String(sequence).padStart(3, '0')}/BA-KM/CMC/OMS/${romanMonth(month)}/${year}`;
}

const isAdmin = (user: RabUser) => user.role_id === 'adm';

function toNumber(value: any): number {
  if (value === null || value === undefined || value === '') return NaN;
  return Number(value);
}

function isValidDate(value: any): boolean {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

function optionalText(value: any): string | null {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text.length ? text : null;
}

/** pg parses DATE columns into a local-midnight Date; turn it back into YYYY-MM-DD. */
function toDateOnly(value: any): any {
  if (!(value instanceof Date)) return value;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}

function numericFields<T extends Record<string, any>>(row: T, fields: string[]): T {
  const out: any = { ...row };
  for (const f of fields) if (out[f] !== undefined && out[f] !== null) out[f] = Number(out[f]);
  return out;
}

export class RabService {
  constructor(private repository: RabRepository) {}

  // ================= validation =================
  validateMasterItem(body: any, partial = false): Partial<RabMasterItemInput> {
    const errors: string[] = [];
    const data: Partial<RabMasterItemInput> = {};

    if (!partial || body.name !== undefined) {
      if (!optionalText(body.name)) errors.push('name wajib diisi');
      else data.name = String(body.name).trim();
    }
    if (!partial || body.category !== undefined) {
      if (!RAB_CATEGORIES.includes(body.category)) errors.push(`category harus salah satu dari: ${RAB_CATEGORIES.join(', ')}`);
      else data.category = body.category;
    }
    if (!partial || body.unit !== undefined) {
      if (!optionalText(body.unit)) errors.push('unit wajib diisi');
      else data.unit = String(body.unit).trim();
    }
    if (!partial || body.unit_price !== undefined) {
      const price = toNumber(body.unit_price);
      if (!Number.isFinite(price) || price < 0) errors.push('unit_price harus angka >= 0');
      else data.unit_price = price;
    }
    if (body.code !== undefined) data.code = optionalText(body.code);
    if (body.description !== undefined) data.description = optionalText(body.description);
    if (body.is_active !== undefined) data.is_active = Boolean(body.is_active);

    if (errors.length) throw createError(errors.join('; '), 'E_BAD_REQUEST');
    return data;
  }

  validateRab(body: any): RabInput {
    const errors: string[] = [];

    const title = optionalText(body.title);
    if (!title) errors.push('title wajib diisi');
    if (!RAB_WORK_TYPES.includes(body.work_type)) errors.push(`work_type harus salah satu dari: ${RAB_WORK_TYPES.join(', ')}`);
    if (!isValidDate(body.rab_date)) errors.push('rab_date wajib berformat YYYY-MM-DD');

    let station_id: number | null = null;
    if (body.station_id !== undefined && body.station_id !== null && body.station_id !== '') {
      station_id = toNumber(body.station_id);
      if (!Number.isInteger(station_id)) errors.push('station_id tidak valid');
    }

    const percent = (name: string, fallback: number) => {
      const raw = body[name] === undefined || body[name] === null || body[name] === '' ? fallback : toNumber(body[name]);
      if (!Number.isFinite(raw) || raw < 0 || raw > 100) errors.push(`${name} harus angka 0-100`);
      return raw;
    };
    const overhead_percent = percent('overhead_percent', 0);
    const tax_percent = percent('tax_percent', 11);
    const discount_amount = body.discount_amount === undefined || body.discount_amount === null || body.discount_amount === '' ? 0 : toNumber(body.discount_amount);
    if (!Number.isFinite(discount_amount) || discount_amount < 0) errors.push('discount_amount harus angka >= 0');
    const rounding_unit = body.rounding_unit === undefined || body.rounding_unit === null || body.rounding_unit === '' ? 0 : toNumber(body.rounding_unit);
    if (!(RAB_ROUNDING_UNITS as readonly number[]).includes(rounding_unit)) errors.push(`rounding_unit harus salah satu dari: ${RAB_ROUNDING_UNITS.join(', ')}`);
    const location_count = body.location_count === undefined || body.location_count === null || body.location_count === '' ? 1 : toNumber(body.location_count);
    if (!Number.isInteger(location_count) || location_count < 1) errors.push('location_count harus bilangan bulat >= 1');

    const company = body.company === undefined || body.company === null || body.company === '' ? 'cmc' : body.company;
    if (!RAB_COMPANIES.includes(company)) errors.push(`company harus salah satu dari: ${RAB_COMPANIES.join(', ')}`);
    const document_type = body.document_type === undefined || body.document_type === null || body.document_type === '' ? 'rab' : body.document_type;
    if (!RAB_DOCUMENT_TYPES.includes(document_type)) errors.push(`document_type harus salah satu dari: ${RAB_DOCUMENT_TYPES.join(', ')}`);
    const isOffer = document_type === 'penawaran';
    const recipient = optionalText(body.recipient);
    if (isOffer && !recipient) errors.push('recipient (Kepada Yth) wajib diisi untuk surat penawaran');

    let report_id: number | null = null;
    if (body.report_id !== undefined && body.report_id !== null && body.report_id !== '') {
      report_id = toNumber(body.report_id);
      if (!Number.isInteger(report_id)) errors.push('report_id tidak valid');
    }

    const ba_enabled = body.ba_enabled === true || body.ba_enabled === 'true';
    let ba_damages: RabBaDamage[] | null = null;
    if (ba_enabled) {
      if (!isValidDate(body.ba_date)) errors.push('ba_date wajib berformat YYYY-MM-DD');
      if (!optionalText(body.ba_station_name)) errors.push('ba_station_name wajib diisi');
      if (!Array.isArray(body.ba_damages) || body.ba_damages.length === 0) {
        errors.push('ba_damages minimal satu baris kerusakan');
      } else {
        ba_damages = body.ba_damages.map((d: any, idx: number) => {
          if (!optionalText(d?.equipment)) errors.push(`ba_damages[${idx + 1}].equipment wajib diisi`);
          return {
            equipment: String(d?.equipment ?? '').trim(),
            tool_name: String(d?.tool_name ?? '').trim(),
            status: String(d?.status ?? '').trim(),
          };
        });
      }
    }

    const items: RabItemInput[] = [];
    if (!Array.isArray(body.items)) {
      errors.push('items harus berupa array');
    } else {
      body.items.forEach((item: any, idx: number) => {
        const row = idx + 1;
        const volume = toNumber(item?.volume);
        const unit_price = toNumber(item?.unit_price);
        if (!RAB_CATEGORIES.includes(item?.category)) errors.push(`items[${row}].category tidak valid`);
        if (!optionalText(item?.section)) errors.push(`items[${row}].section wajib diisi`);
        if (!optionalText(item?.description)) errors.push(`items[${row}].description wajib diisi`);
        if (!optionalText(item?.unit)) errors.push(`items[${row}].unit wajib diisi`);
        if (!Number.isFinite(volume) || volume <= 0) errors.push(`items[${row}].volume harus > 0`);
        if (!Number.isFinite(unit_price) || unit_price < 0) errors.push(`items[${row}].unit_price harus >= 0`);
        const masterId = item?.master_item_id ? toNumber(item.master_item_id) : null;
        if (masterId !== null && !Number.isInteger(masterId)) errors.push(`items[${row}].master_item_id tidak valid`);
        items.push({
          master_item_id: masterId,
          section: String(item?.section ?? '').trim().slice(0, 255),
          category: item?.category,
          description: String(item?.description ?? '').replace(/\r\n/g, '\n').trim(),
          volume,
          unit: String(item?.unit ?? '').trim(),
          unit_price,
        });
      });
    }

    if (errors.length) throw createError(errors.join('; '), 'E_BAD_REQUEST');

    return {
      title: title as string,
      work_type: body.work_type,
      station_id,
      client_name: optionalText(body.client_name),
      location: optionalText(body.location),
      rab_date: body.rab_date,
      notes: optionalText(body.notes),
      overhead_percent,
      discount_amount,
      tax_percent,
      rounding_unit,
      location_count,
      company,
      document_type,
      letter_no: optionalText(body.letter_no),
      letter_subject: isOffer ? optionalText(body.letter_subject) || 'Surat Penawaran Harga' : optionalText(body.letter_subject),
      recipient,
      letter_place: optionalText(body.letter_place) || (isOffer ? 'Jakarta' : null),
      letter_intro: body.letter_intro === undefined && isOffer ? defaultLetterIntro(company) : optionalText(body.letter_intro),
      letter_terms: body.letter_terms === undefined && isOffer ? DEFAULT_LETTER_TERMS : optionalText(body.letter_terms),
      report_id,
      ba_enabled,
      ba_no: ba_enabled ? optionalText(body.ba_no) : null,
      ba_date: ba_enabled ? body.ba_date : null,
      ba_station_name: ba_enabled ? optionalText(body.ba_station_name) : null,
      ba_location: ba_enabled ? optionalText(body.ba_location) : null,
      ba_damages: ba_enabled ? ba_damages : null,
      ba_chronology: ba_enabled ? optionalText(body.ba_chronology) : null,
      ba_impact: ba_enabled ? optionalText(body.ba_impact) : null,
      items,
    };
  }

  private async assertReferences(input: RabInput) {
    if (input.station_id) {
      const station = await this.repository.findStation(input.station_id);
      if (!station) throw createError(`Stasiun dengan ID ${input.station_id} tidak ditemukan`, 'E_BAD_REQUEST');
    }
    if (input.report_id && !(await this.repository.findReport(input.report_id))) {
      throw createError(`Laporan dengan ID ${input.report_id} tidak ditemukan`, 'E_BAD_REQUEST');
    }
    const masterIds = Array.from(new Set(input.items.map((i) => i.master_item_id).filter((v): v is number => !!v)));
    const found = await this.repository.findMasterItemIds(masterIds);
    const missing = masterIds.filter((id) => !found.includes(id));
    if (missing.length) throw createError(`Master item tidak ditemukan: ${missing.join(', ')}`, 'E_BAD_REQUEST');
  }

  private buildItemRows(items: RabItemInput[]): RabItemRow[] {
    return items.map((item, idx) => ({
      ...item,
      total_price: calculateItemTotal(item.volume, item.unit_price),
      sort_order: idx + 1,
    }));
  }

  private headerFromInput(input: RabInput) {
    const { items, ...header } = input;
    return {
      ...header,
      ba_damages: header.ba_damages ? JSON.stringify(header.ba_damages) : null,
      ...calculateRabTotals(items, input.overhead_percent, input.discount_amount, input.tax_percent, input.rounding_unit, input.location_count),
    };
  }

  // ================= serialization =================
  serializeRab(rab: any, items?: any[]) {
    const out: any = numericFields(rab, MONEY_FIELDS);
    if (out.station_id !== null && out.station_id !== undefined) out.station_id = Number(out.station_id);
    out.rab_date = toDateOnly(out.rab_date);
    out.ba_date = toDateOnly(out.ba_date);
    if (typeof out.ba_damages === 'string') out.ba_damages = JSON.parse(out.ba_damages);
    if (items) out.items = items.map((i) => numericFields(i, ITEM_MONEY_FIELDS));
    return out;
  }

  serializeMasterItem(item: any) {
    return numericFields(item, ['unit_price']);
  }

  // ================= access =================
  private async getVisibleRab(id: string, user: RabUser) {
    const rab = await this.repository.findRab(id);
    if (!rab) throw createError('RAB tidak ditemukan', 'E_NOT_FOUND');
    if (!isAdmin(user) && Number(rab.created_by) !== Number(user.user_id)) {
      throw createError('RAB tidak ditemukan', 'E_NOT_FOUND');
    }
    return rab;
  }

  // ================= master items =================
  async listMasterItems(query: any) {
    const rows = await this.repository.listMasterItems({
      search: optionalText(query.search) || undefined,
      category: RAB_CATEGORIES.includes(query.category) ? query.category : undefined,
      activeOnly: query.active === 'true' || query.active === true,
    });
    return rows.map((r: any) => this.serializeMasterItem(r));
  }

  async createMasterItem(body: any) {
    const data = this.validateMasterItem(body) as RabMasterItemInput;
    if (data.code && (await this.repository.findMasterItemByCode(data.code))) {
      throw createError(`Kode ${data.code} sudah digunakan`, 'E_BAD_REQUEST');
    }
    return this.serializeMasterItem(await this.repository.createMasterItem(data));
  }

  async updateMasterItem(id: number, body: any) {
    const existing = await this.repository.findMasterItem(id);
    if (!existing) throw createError('Master item tidak ditemukan', 'E_NOT_FOUND');
    const data = this.validateMasterItem(body, true);
    if (data.code && data.code !== existing.code) {
      const dup = await this.repository.findMasterItemByCode(data.code);
      if (dup && Number(dup.id) !== Number(id)) throw createError(`Kode ${data.code} sudah digunakan`, 'E_BAD_REQUEST');
    }
    return this.serializeMasterItem(await this.repository.updateMasterItem(id, data, nowWib()));
  }

  /** Deletes an unused master item; a used one is deactivated so old RABs stay intact. */
  async deleteMasterItem(id: number): Promise<'deleted' | 'deactivated'> {
    const existing = await this.repository.findMasterItem(id);
    if (!existing) throw createError('Master item tidak ditemukan', 'E_NOT_FOUND');
    if (await this.repository.isMasterItemUsed(id)) {
      await this.repository.updateMasterItem(id, { is_active: false }, nowWib());
      return 'deactivated';
    }
    await this.repository.deleteMasterItem(id);
    return 'deleted';
  }

  // ================= RAB =================
  async listRabs(query: any, user: RabUser) {
    const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
    const offset = Math.max(parseInt(query.offset, 10) || 0, 0);
    const filter: RabListFilter = {
      limit,
      offset,
      status: RAB_STATUSES.includes(query.status) ? query.status : undefined,
      search: optionalText(query.search) || undefined,
      createdBy: isAdmin(user) ? undefined : Number(user.user_id),
    };
    const { data, total } = await this.repository.listRabs(filter);
    return { data: data.map((r: any) => this.serializeRab(r)), total };
  }

  async getRab(id: string, user: RabUser) {
    const rab = await this.getVisibleRab(id, user);
    const items = await this.repository.findRabItems(id);
    const photos = await this.repository.listPhotos(id);
    return { ...this.serializeRab(rab, items), photos };
  }

  /** Fills empty letter/BA numbers from the RAB's running number. */
  private autoNumbers(input: RabInput, sequence: number) {
    const extra: Record<string, string> = {};
    if (input.document_type === 'penawaran' && !input.letter_no) extra.letter_no = formatLetterNo(sequence, input.company, input.rab_date);
    if (input.ba_enabled && !input.ba_no && input.ba_date) extra.ba_no = formatBaNo(sequence, input.ba_date);
    return extra;
  }

  async createRab(body: any, user: RabUser) {
    const input = this.validateRab(body);
    await this.assertReferences(input);
    const header = {
      ...this.headerFromInput(input),
      status: 'draft' as RabStatus,
      created_by: Number(user.user_id),
    };
    const year = Number(input.rab_date.slice(0, 4));
    const id = await this.repository.createRab(
      header,
      this.buildItemRows(input.items),
      (seq) => ({ rab_no: formatRabNo(seq, input.rab_date, COMPANY_PROFILES[input.company].shortCode), ...this.autoNumbers(input, seq) }),
      year,
    );
    return this.getRab(id, user);
  }

  async updateRab(id: string, body: any, user: RabUser) {
    const rab = await this.getVisibleRab(id, user);
    if (!EDITABLE_STATUSES.includes(rab.status)) {
      throw createError('Hanya RAB berstatus draft atau ditolak yang dapat diubah', 'E_BAD_REQUEST');
    }
    const input = this.validateRab(body);
    await this.assertReferences(input);
    // Editing a rejected RAB moves it back to draft so it can be re-submitted.
    const header = {
      ...this.headerFromInput(input),
      ...this.autoNumbers(input, sequenceFromRabNo(rab.rab_no)),
      rab_no: withRabNoCompany(rab.rab_no, COMPANY_PROFILES[input.company].shortCode),
      status: 'draft',
      reject_note: null,
      updated_at: nowWib(),
    };
    await this.repository.updateRab(id, header, this.buildItemRows(input.items));
    return this.getRab(id, user);
  }

  async deleteRab(id: string, user: RabUser) {
    const rab = await this.getVisibleRab(id, user);
    if (!EDITABLE_STATUSES.includes(rab.status)) {
      throw createError('Hanya RAB berstatus draft atau ditolak yang dapat dihapus', 'E_BAD_REQUEST');
    }
    await this.repository.deleteRab(id);
  }

  async submitRab(id: string, user: RabUser) {
    const rab = await this.getVisibleRab(id, user);
    if (rab.status !== 'draft') throw createError('Hanya RAB berstatus draft yang dapat diajukan', 'E_BAD_REQUEST');
    const items = await this.repository.findRabItems(id);
    if (!items.length) throw createError('RAB harus memiliki minimal satu item sebelum diajukan', 'E_BAD_REQUEST');
    await this.repository.updateStatus(id, { status: 'submitted', updated_at: nowWib() });
    return this.getRab(id, user);
  }

  async approveRab(id: string, user: RabUser) {
    if (!isAdmin(user)) throw createError('Hanya Admin yang dapat menyetujui RAB', 'E_UNAUTHORIZED');
    const rab = await this.getVisibleRab(id, user);
    if (rab.status !== 'submitted') throw createError('Hanya RAB berstatus diajukan yang dapat disetujui', 'E_BAD_REQUEST');
    const now = nowWib();
    await this.repository.updateStatus(id, { status: 'approved', approved_by: Number(user.user_id), approved_at: now, reject_note: null, updated_at: now });
    return this.getRab(id, user);
  }

  async rejectRab(id: string, note: any, user: RabUser) {
    if (!isAdmin(user)) throw createError('Hanya Admin yang dapat menolak RAB', 'E_UNAUTHORIZED');
    const reason = optionalText(note);
    if (!reason) throw createError('Alasan penolakan (note) wajib diisi', 'E_BAD_REQUEST');
    const rab = await this.getVisibleRab(id, user);
    if (rab.status !== 'submitted') throw createError('Hanya RAB berstatus diajukan yang dapat ditolak', 'E_BAD_REQUEST');
    await this.repository.updateStatus(id, { status: 'rejected', reject_note: reason, updated_at: nowWib() });
    return this.getRab(id, user);
  }

  /** Copies any visible RAB into a new draft dated today. */
  async duplicateRab(id: string, user: RabUser) {
    const source = await this.getRab(id, user);
    const body = {
      ...source,
      title: `${source.title} (Salinan)`.slice(0, 255),
      rab_date: nowWib('YYYY-MM-DD'),
      letter_no: null,
      ba_no: null,
      items: source.items,
    };
    return this.createRab(body, user);
  }

  // ================= foto lampiran BA =================
  async addPhoto(id: string, file: { buffer: Buffer; mimetype: string; size: number } | undefined, caption: any, user: RabUser) {
    const rab = await this.getVisibleRab(id, user);
    if (!EDITABLE_STATUSES.includes(rab.status)) throw createError('Foto hanya bisa diubah saat RAB berstatus draft atau ditolak', 'E_BAD_REQUEST');
    if (!file || !file.buffer) throw createError('File foto wajib diunggah (field "file")', 'E_BAD_REQUEST');
    if (!PHOTO_MIME_TYPES.includes(file.mimetype)) throw createError('Format foto harus JPG, PNG, atau WEBP', 'E_BAD_REQUEST');
    if (file.size > MAX_PHOTO_BYTES) throw createError('Ukuran foto maksimal 5 MB', 'E_BAD_REQUEST');
    const existing = await this.repository.listPhotos(id);
    if (existing.length >= MAX_PHOTOS) throw createError(`Maksimal ${MAX_PHOTOS} foto per RAB`, 'E_BAD_REQUEST');
    const sortOrder = existing.reduce((m: number, p: any) => Math.max(m, Number(p.sort_order) || 0), 0) + 1;
    return this.repository.insertPhoto({
      rab_id: id,
      caption: (optionalText(caption) || '').slice(0, 255) || null,
      mime_type: file.mimetype,
      data: file.buffer,
      sort_order: sortOrder,
    });
  }

  async deletePhoto(id: string, photoId: number, user: RabUser) {
    const rab = await this.getVisibleRab(id, user);
    if (!EDITABLE_STATUSES.includes(rab.status)) throw createError('Foto hanya bisa diubah saat RAB berstatus draft atau ditolak', 'E_BAD_REQUEST');
    const deleted = await this.repository.deletePhoto(id, photoId);
    if (!deleted) throw createError('Foto tidak ditemukan', 'E_NOT_FOUND');
  }

  async getPhoto(id: string, photoId: number, user: RabUser) {
    await this.getVisibleRab(id, user);
    const photo = await this.repository.findPhoto(id, photoId);
    if (!photo) throw createError('Foto tidak ditemukan', 'E_NOT_FOUND');
    return photo;
  }

  /** Photos with binary data, for the PDF. */
  async getPhotosWithData(id: string) {
    return this.repository.listPhotosWithData(id);
  }
}
