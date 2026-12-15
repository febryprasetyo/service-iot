import { Knex } from 'knex';
import { RabItemRow, RabMasterItemInput, RabStatus, RabTotals } from '../types/rab.types';

export interface RabListFilter {
  limit: number;
  offset: number;
  status?: RabStatus;
  search?: string;
  createdBy?: number;
}

export class RabRepository {
  constructor(private db: Knex) {}

  // ---------- master items ----------
  async listMasterItems(filter: { search?: string; category?: string; activeOnly?: boolean }) {
    const query = this.db('rab_master_items').select('*');
    if (filter.activeOnly) query.where('is_active', true);
    if (filter.category) query.where('category', filter.category);
    if (filter.search) {
      query.where((qb) => qb.whereRaw('name ILIKE ?', [`%${filter.search}%`]).orWhereRaw('code ILIKE ?', [`%${filter.search}%`]));
    }
    return query.orderBy([{ column: 'category' }, { column: 'name' }]);
  }

  async findMasterItem(id: number) {
    return this.db('rab_master_items').where({ id }).first();
  }

  async findMasterItemByCode(code: string) {
    return this.db('rab_master_items').where({ code }).first();
  }

  async createMasterItem(data: RabMasterItemInput) {
    const [row] = await this.db('rab_master_items').insert(data).returning('*');
    return row;
  }

  async updateMasterItem(id: number, data: Partial<RabMasterItemInput>, now: string) {
    const [row] = await this.db('rab_master_items').where({ id }).update({ ...data, updated_at: now }).returning('*');
    return row;
  }

  async isMasterItemUsed(id: number): Promise<boolean> {
    const row = await this.db('rab_items').where({ master_item_id: id }).first('id');
    return !!row;
  }

  async deleteMasterItem(id: number) {
    return this.db('rab_master_items').where({ id }).del();
  }

  // ---------- RAB ----------
  private baseRabQuery() {
    return this.db('rabs')
      .leftJoin('stations', 'rabs.station_id', 'stations.id')
      .leftJoin('users as creator', 'rabs.created_by', 'creator.id')
      .leftJoin('users as approver', 'rabs.approved_by', 'approver.id')
      .select(
        'rabs.*',
        'stations.nama_stasiun as station_name',
        'creator.fullname as created_by_name',
        'creator.username as created_by_username',
        'approver.fullname as approved_by_name',
        'approver.username as approved_by_username',
      );
  }

  private applyListFilter(qb: Knex.QueryBuilder, filter: RabListFilter) {
    if (filter.status) qb.where('rabs.status', filter.status);
    if (filter.createdBy) qb.where('rabs.created_by', filter.createdBy);
    if (filter.search) {
      qb.where((w) =>
        w.whereRaw('rabs.rab_no ILIKE ?', [`%${filter.search}%`])
          .orWhereRaw('rabs.title ILIKE ?', [`%${filter.search}%`])
          .orWhereRaw('rabs.client_name ILIKE ?', [`%${filter.search}%`]),
      );
    }
    return qb;
  }

  async listRabs(filter: RabListFilter) {
    const data = await this.applyListFilter(this.baseRabQuery(), filter)
      .orderBy('rabs.created_at', 'desc')
      .limit(filter.limit)
      .offset(filter.offset);
    const [{ count }] = await this.applyListFilter(this.db('rabs'), filter).count('rabs.id as count');
    return { data, total: Number(count) };
  }

  async findRab(id: string) {
    return this.baseRabQuery().where('rabs.id', id).first();
  }

  async findRabItems(rabId: string) {
    return this.db('rab_items').where({ rab_id: rabId }).orderBy([{ column: 'sort_order' }, { column: 'id' }]);
  }

  async findStation(id: number) {
    return this.db('stations').where({ id }).first('id', 'nama_stasiun', 'address', 'city_name', 'nama_dinas');
  }

  async findMasterItemIds(ids: number[]): Promise<number[]> {
    if (!ids.length) return [];
    const rows = await this.db('rab_master_items').whereIn('id', ids).select('id');
    return rows.map((r: any) => Number(r.id));
  }

  /** Next running number for RAB numbers within the given year. */
  async nextSequence(trx: Knex.Transaction, year: number): Promise<number> {
    // Serialize number generation across concurrent creates.
    await trx.raw('SELECT pg_advisory_xact_lock(?)', [hashKey(`rab_no_${year}`)]);
    const rows = await trx('rabs').where('rab_no', 'like', `%/${year}`).select('rab_no');
    const max = rows.reduce((m: number, r: any) => Math.max(m, parseInt(String(r.rab_no).split('/')[0], 10) || 0), 0);
    return max + 1;
  }

  async createRab(
    header: Record<string, any>,
    items: RabItemRow[],
    buildNumbers: (seq: number) => Record<string, string>,
    year: number,
  ): Promise<string> {
    return this.db.transaction(async (trx) => {
      const seq = await this.nextSequence(trx, year);
      const [row] = await trx('rabs').insert({ ...header, ...buildNumbers(seq) }).returning('id');
      const rabId = typeof row === 'object' ? row.id : row;
      if (items.length) await trx('rab_items').insert(items.map((i) => ({ ...i, rab_id: rabId })));
      return rabId;
    });
  }

  async updateRab(id: string, header: Record<string, any>, items: RabItemRow[] | null) {
    return this.db.transaction(async (trx) => {
      await trx('rabs').where({ id }).update(header);
      if (items) {
        await trx('rab_items').where({ rab_id: id }).del();
        if (items.length) await trx('rab_items').insert(items.map((i) => ({ ...i, rab_id: id })));
      }
    });
  }

  async updateRabTotals(id: string, totals: RabTotals, now: string) {
    return this.db('rabs').where({ id }).update({ ...totals, updated_at: now });
  }

  async updateStatus(id: string, data: { status: RabStatus } & Record<string, any>) {
    return this.db('rabs').where({ id }).update(data);
  }

  async deleteRab(id: string) {
    return this.db('rabs').where({ id }).del();
  }

  async findReport(id: number) {
    return this.db('reports').where({ id }).first('id');
  }

  // ---------- foto lampiran BA ----------
  async listPhotos(rabId: string) {
    return this.db('rab_ba_photos')
      .where({ rab_id: rabId })
      .orderBy([{ column: 'sort_order' }, { column: 'id' }])
      .select('id', 'caption', 'mime_type', 'sort_order', 'created_at');
  }

  async listPhotosWithData(rabId: string) {
    return this.db('rab_ba_photos').where({ rab_id: rabId }).orderBy([{ column: 'sort_order' }, { column: 'id' }]).select('*');
  }

  async findPhoto(rabId: string, photoId: number) {
    return this.db('rab_ba_photos').where({ rab_id: rabId, id: photoId }).first();
  }

  async insertPhoto(data: { rab_id: string; caption: string | null; mime_type: string; data: Buffer; sort_order: number }) {
    const [row] = await this.db('rab_ba_photos').insert(data).returning(['id', 'caption', 'mime_type', 'sort_order', 'created_at']);
    return row;
  }

  async deletePhoto(rabId: string, photoId: number) {
    return this.db('rab_ba_photos').where({ rab_id: rabId, id: photoId }).del();
  }
}

/** Stable 31-bit hash for pg advisory locks. */
function hashKey(key: string): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return Math.abs(h);
}
