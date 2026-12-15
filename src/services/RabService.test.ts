jest.mock('../utils/util', () => ({
  createError: (message: string, code = 'E_BAD_REQUEST') => Object.assign(new Error(message), { code }),
  nowWib: (format?: string) => (format === 'YYYY-MM-DD' ? '2026-12-15' : '2026-12-15 10:00:00'),
}));

import { RabService } from './RabService';

const admin = { user_id: 1, role_id: 'adm' };
const engineer = { user_id: 2, role_id: 'eng' };

const validBody = {
  title: 'Instalasi Stasiun 315',
  work_type: 'instalasi',
  station_id: 315,
  rab_date: '2026-12-15',
  overhead_percent: 10,
  discount_amount: 0,
  tax_percent: 11,
  rounding_unit: 100_000,
  location_count: 3,
  items: [
    { section: 'Peralatan', category: 'material', description: 'Sensor pH', volume: 2, unit: 'unit', unit_price: 1_000_000, master_item_id: 5 },
    { section: 'Jasa', category: 'jasa', description: 'Teknisi\r\n- 2 orang', volume: 1, unit: 'hari', unit_price: 500_000 },
  ],
};

function makeRepo(overrides: Record<string, any> = {}) {
  return {
    findStation: jest.fn().mockResolvedValue({ id: 315 }),
    findMasterItemIds: jest.fn().mockResolvedValue([5]),
    createRab: jest.fn().mockResolvedValue('rab-1'),
    updateRab: jest.fn().mockResolvedValue(undefined),
    findRab: jest.fn().mockResolvedValue({ id: 'rab-1', status: 'draft', created_by: 2, subtotal: '2500000.00', station_id: '315' }),
    findRabItems: jest.fn().mockResolvedValue([{ id: 1, volume: '2.000', unit_price: '1000000.00', total_price: '2000000.00' }]),
    updateStatus: jest.fn().mockResolvedValue(1),
    deleteRab: jest.fn().mockResolvedValue(1),
    listRabs: jest.fn().mockResolvedValue({ data: [], total: 0 }),
    listPhotos: jest.fn().mockResolvedValue([]),
    findReport: jest.fn().mockResolvedValue({ id: 7 }),
    insertPhoto: jest.fn().mockImplementation(async (row) => ({ id: 1, caption: row.caption })),
    findMasterItem: jest.fn(),
    isMasterItemUsed: jest.fn(),
    updateMasterItem: jest.fn(),
    deleteMasterItem: jest.fn(),
    ...overrides,
  } as any;
}

describe('RabService', () => {
  it('rejects invalid payload with all messages', () => {
    const service = new RabService(makeRepo());
    expect(() => service.validateRab({ items: [{ volume: 0 }] })).toThrow(/title wajib diisi.*work_type.*rab_date.*items\[1\]\.category.*items\[1\]\.section/);
  });

  it('rejects unsupported rounding and location count', () => {
    const service = new RabService(makeRepo());
    expect(() => service.validateRab({ ...validBody, rounding_unit: 500, location_count: 0 })).toThrow(/rounding_unit.*location_count/);
  });

  it('creates RAB with server-side totals and RAB number', async () => {
    const repo = makeRepo();
    const service = new RabService(repo);
    await service.createRab(validBody, engineer);

    const [header, items, buildNo, year] = repo.createRab.mock.calls[0];
    expect(header).toMatchObject({
      subtotal: 2_500_000, overhead_amount: 250_000, tax_amount: 302_500, grand_total: 3_052_500,
      rounding_unit: 100_000, rounded_total: 3_000_000, location_count: 3, final_total: 9_000_000,
      status: 'draft', created_by: 2,
    });
    expect(items[0]).toMatchObject({ section: 'Peralatan', total_price: 2_000_000, sort_order: 1 });
    expect(items[1].description).toBe('Teknisi\n- 2 orang');
    expect(year).toBe(2026);
  });

  it('fails when a referenced master item does not exist', async () => {
    const service = new RabService(makeRepo({ findMasterItemIds: jest.fn().mockResolvedValue([]) }));
    await expect(service.createRab(validBody, admin)).rejects.toThrow('Master item tidak ditemukan: 5');
  });

  it('hides other users RAB from engineering', async () => {
    const service = new RabService(makeRepo({ findRab: jest.fn().mockResolvedValue({ id: 'x', status: 'draft', created_by: 99 }) }));
    await expect(service.getRab('x', engineer)).rejects.toMatchObject({ code: 'E_NOT_FOUND' });
  });

  it('limits engineering list to own RABs', async () => {
    const repo = makeRepo();
    await new RabService(repo).listRabs({ status: 'draft', limit: '500' }, engineer);
    expect(repo.listRabs).toHaveBeenCalledWith(expect.objectContaining({ createdBy: 2, status: 'draft', limit: 100 }));
  });

  it('serializes decimals as numbers', async () => {
    const rab = await new RabService(makeRepo()).getRab('rab-1', engineer);
    expect(rab.subtotal).toBe(2_500_000);
    expect(rab.station_id).toBe(315);
    expect(rab.items[0].unit_price).toBe(1_000_000);
  });

  it('returns rab_date as YYYY-MM-DD', async () => {
    const repo = makeRepo({ findRab: jest.fn().mockResolvedValue({ id: 'r', status: 'draft', created_by: 2, rab_date: new Date(2026, 11, 15) }) });
    expect((await new RabService(repo).getRab('r', engineer)).rab_date).toBe('2026-12-15');
  });

  it('blocks editing a submitted RAB', async () => {
    const service = new RabService(makeRepo({ findRab: jest.fn().mockResolvedValue({ id: 'r', status: 'submitted', created_by: 2 }) }));
    await expect(service.updateRab('r', validBody, engineer)).rejects.toThrow(/draft atau ditolak/);
  });

  it('moves a rejected RAB back to draft on edit', async () => {
    const repo = makeRepo({ findRab: jest.fn().mockResolvedValue({ id: 'r', status: 'rejected', created_by: 2 }) });
    await new RabService(repo).updateRab('r', validBody, engineer);
    expect(repo.updateRab.mock.calls[0][1]).toMatchObject({ status: 'draft', reject_note: null });
  });

  it('follows the issuing company in the RAB number', async () => {
    const repo = makeRepo({ findRab: jest.fn().mockResolvedValue({ id: 'r', status: 'draft', created_by: 2, rab_no: '001/RAB/CMC/XII/2026' }) });
    await new RabService(repo).updateRab('r', { ...validBody, company: 'lbl' }, engineer);
    expect(repo.updateRab.mock.calls[0][1]).toMatchObject({ rab_no: '001/RAB/LBL/XII/2026' });
  });

  it('requires items before submit', async () => {
    const service = new RabService(makeRepo({ findRabItems: jest.fn().mockResolvedValue([]) }));
    await expect(service.submitRab('rab-1', engineer)).rejects.toThrow(/minimal satu item/);
  });

  it('only admin approves submitted RAB', async () => {
    const repo = makeRepo({ findRab: jest.fn().mockResolvedValue({ id: 'r', status: 'submitted', created_by: 2 }) });
    const service = new RabService(repo);
    await expect(service.approveRab('r', engineer)).rejects.toMatchObject({ code: 'E_UNAUTHORIZED' });
    await service.approveRab('r', admin);
    expect(repo.updateStatus).toHaveBeenCalledWith('r', expect.objectContaining({ status: 'approved', approved_by: 1 }));
  });

  it('requires a note to reject', async () => {
    const repo = makeRepo({ findRab: jest.fn().mockResolvedValue({ id: 'r', status: 'submitted', created_by: 2 }) });
    await expect(new RabService(repo).rejectRab('r', '  ', admin)).rejects.toThrow(/Alasan penolakan/);
  });

  it('deactivates instead of deleting a used master item', async () => {
    const repo = makeRepo({ findMasterItem: jest.fn().mockResolvedValue({ id: 5 }), isMasterItemUsed: jest.fn().mockResolvedValue(true) });
    expect(await new RabService(repo).deleteMasterItem(5)).toBe('deactivated');
    expect(repo.deleteMasterItem).not.toHaveBeenCalled();
  });
});
