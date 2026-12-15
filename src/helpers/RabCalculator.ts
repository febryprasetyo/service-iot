import { RabItemInput, RabTotals } from '../types/rab.types';

/** Round to 2 decimals (Rupiah sen) avoiding float drift. */
export function roundMoney(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function calculateItemTotal(volume: number, unitPrice: number): number {
  return roundMoney(Number(volume) * Number(unitPrice));
}

/**
 * Totals of a RAB:
 *   subtotal     = sum(volume x unit_price)
 *   overhead     = subtotal x overhead%
 *   DPP          = max(subtotal + overhead - discount, 0)
 *   tax (PPN)    = DPP x tax%
 *   grand_total  = DPP + tax
 *   rounded      = grand_total rounded down to `roundingUnit` (0 = none)
 *   final_total  = rounded x locationCount
 */
export function calculateRabTotals(
  items: Pick<RabItemInput, 'volume' | 'unit_price'>[],
  overheadPercent: number,
  discountAmount: number,
  taxPercent: number,
  roundingUnit = 0,
  locationCount = 1,
): RabTotals {
  const subtotal = roundMoney(items.reduce((sum, item) => sum + calculateItemTotal(item.volume, item.unit_price), 0));
  const overhead_amount = roundMoney((subtotal * Number(overheadPercent || 0)) / 100);
  const dpp = Math.max(roundMoney(subtotal + overhead_amount - Number(discountAmount || 0)), 0);
  const tax_amount = roundMoney((dpp * Number(taxPercent || 0)) / 100);
  const grand_total = roundMoney(dpp + tax_amount);
  const unit = Number(roundingUnit) || 0;
  // Pembulatan selalu ke bawah, seperti RAB manual (910.046.092 -> 910.000.000).
  const rounded_total = unit > 0 ? Math.floor(grand_total / unit) * unit : grand_total;
  const final_total = roundMoney(rounded_total * Math.max(1, Math.floor(Number(locationCount) || 1)));
  return { subtotal, overhead_amount, tax_amount, grand_total, rounded_total, final_total };
}

const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

export const romanMonth = (month: number) => ROMAN_MONTHS[month - 1];

/** e.g. formatRabNo(7, '2026-12-15') => "007/RAB/CMC/XII/2026"; companyCode follows the issuing company. */
export function formatRabNo(sequence: number, rabDate: string, companyCode = 'CMC'): string {
  const [year, month] = rabDate.split('-').map(Number);
  return `${String(sequence).padStart(3, '0')}/RAB/${companyCode}/${ROMAN_MONTHS[month - 1]}/${year}`;
}

const SATUAN = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];

function terbilangInt(n: number): string {
  if (n < 12) return SATUAN[n];
  if (n < 20) return `${terbilangInt(n - 10)} belas`;
  if (n < 100) return `${terbilangInt(Math.floor(n / 10))} puluh ${terbilangInt(n % 10)}`;
  if (n < 200) return `seratus ${terbilangInt(n - 100)}`;
  if (n < 1000) return `${terbilangInt(Math.floor(n / 100))} ratus ${terbilangInt(n % 100)}`;
  if (n < 2000) return `seribu ${terbilangInt(n - 1000)}`;
  if (n < 1e6) return `${terbilangInt(Math.floor(n / 1000))} ribu ${terbilangInt(n % 1000)}`;
  if (n < 1e9) return `${terbilangInt(Math.floor(n / 1e6))} juta ${terbilangInt(n % 1e6)}`;
  if (n < 1e12) return `${terbilangInt(Math.floor(n / 1e9))} miliar ${terbilangInt(n % 1e9)}`;
  return `${terbilangInt(Math.floor(n / 1e12))} triliun ${terbilangInt(n % 1e12)}`;
}

const capitalizeWords = (text: string) => text.replace(/\s+/g, ' ').trim().replace(/\b\w/g, (c) => c.toUpperCase());

/** Indonesian words for a whole number, capitalised: 2026 => "Dua Ribu Dua Puluh Enam" */
export function terbilang(value: number): string {
  const n = Math.floor(Math.abs(Number(value) || 0));
  return capitalizeWords(n === 0 ? 'nol' : terbilangInt(n));
}

/** Indonesian words for a Rupiah amount (integer part), e.g. 1500 => "Seribu Lima Ratus Rupiah". */
export function terbilangRupiah(amount: number): string {
  const n = Math.floor(Math.abs(Number(amount) || 0));
  const words = n === 0 ? 'nol' : terbilangInt(n);
  const cleaned = words.replace(/\s+/g, ' ').trim();
  return `${cleaned.replace(/\b\w/g, (c) => c.toUpperCase())} Rupiah`;
}
