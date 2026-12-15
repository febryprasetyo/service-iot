import { calculateItemTotal, calculateRabTotals, formatRabNo, terbilang, terbilangRupiah } from './RabCalculator';

describe('RabCalculator', () => {
  it('calculates item total with rounding', () => {
    expect(calculateItemTotal(3, 1500.5)).toBe(4501.5);
    expect(calculateItemTotal(0.333, 100)).toBe(33.3);
  });

  it('calculates subtotal, overhead, discount and tax', () => {
    const totals = calculateRabTotals(
      [
        { volume: 2, unit_price: 1_000_000 },
        { volume: 1, unit_price: 500_000 },
      ],
      10, // overhead 10%
      50_000,
      11,
    );
    // subtotal 2.5jt, overhead 250rb, dpp 2.7jt, ppn 297rb
    expect(totals).toEqual({
      subtotal: 2_500_000, overhead_amount: 250_000, tax_amount: 297_000, grand_total: 2_997_000,
      rounded_total: 2_997_000, final_total: 2_997_000,
    });
  });

  it('reproduces the OMS-1 KLHK 17 lokasi template totals', () => {
    const totals = calculateRabTotals([{ volume: 1, unit_price: 819_861_344 }], 0, 0, 11, 1_000_000, 17);
    expect(totals.tax_amount).toBe(90_184_747.84);
    expect(totals.grand_total).toBe(910_046_091.84);
    expect(totals.rounded_total).toBe(910_000_000);
    expect(totals.final_total).toBe(15_470_000_000);
  });

  it('never produces a negative base when discount exceeds subtotal', () => {
    const totals = calculateRabTotals([{ volume: 1, unit_price: 100 }], 0, 1000, 11);
    expect(totals.grand_total).toBe(0);
    expect(totals.tax_amount).toBe(0);
  });

  it('formats RAB number with roman month', () => {
    expect(formatRabNo(7, '2026-12-15')).toBe('007/RAB/CMC/XII/2026');
    expect(formatRabNo(123, '2026-04-01')).toBe('123/RAB/CMC/IV/2026');
    expect(formatRabNo(1, '2026-12-15', 'LBL')).toBe('001/RAB/LBL/XII/2026');
  });

  it('spells rupiah in Indonesian', () => {
    expect(terbilangRupiah(0)).toBe('Nol Rupiah');
    expect(terbilangRupiah(1500)).toBe('Seribu Lima Ratus Rupiah');
    expect(terbilangRupiah(2_997_000)).toBe('Dua Juta Sembilan Ratus Sembilan Puluh Tujuh Ribu Rupiah');
    expect(terbilangRupiah(111)).toBe('Seratus Sebelas Rupiah');
    expect(terbilangRupiah(2_157_285)).toBe('Dua Juta Seratus Lima Puluh Tujuh Ribu Dua Ratus Delapan Puluh Lima Rupiah');
    expect(terbilang(2026)).toBe('Dua Ribu Dua Puluh Enam');
    expect(terbilang(9)).toBe('Sembilan');
  });
});
