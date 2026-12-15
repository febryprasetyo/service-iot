import { RabListFilter, RabRepository } from '../repositories/RabRepository';
import { calculateItemTotal, calculateRabTotals, formatRabNo } from '../helpers/RabCalculator';
import {
  RAB_CATEGORIES,
  RAB_ROUNDING_UNITS,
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
      items,
    };
  }

  private async assertReferences(input: RabInput) {
    if (input.station_id) {
      const station = await this.repository.findStation(input.station_id);
      if (!station) throw createError(`Stasiun dengan ID ${input.station_id} tidak ditemukan`, 'E_BAD_REQUEST');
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
      ...calculateRabTotals(items, input.overhead_percent, input.discount_amount, input.tax_percent, input.rounding_unit, input.location_count),
    };
  }

  // ================= serialization =================
  serializeRab(rab: any, items?: any[]) {
    const out: any = numericFields(rab, MONEY_FIELDS);
    if (out.station_id !== null && out.station_id !== undefined) out.station_id = Number(out.station_id);
    out.rab_date = toDateOnly(out.rab_date);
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
    return this.serializeRab(rab, items);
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
    const id = await this.repository.createRab(header, this.buildItemRows(input.items), (seq) => formatRabNo(seq, input.rab_date), year);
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
    const header = { ...this.headerFromInput(input), status: 'draft', reject_note: null, updated_at: nowWib() };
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
      items: source.items,
    };
    return this.createRab(body, user);
  }
}
