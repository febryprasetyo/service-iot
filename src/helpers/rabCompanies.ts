/**
 * Perusahaan penerbit dokumen RAB.
 * - CMC (PT Cahaya Mas Cemerlang): induk, penyedia ke instansi.
 * - LBL (PT Laut Bumi Langit): perusahaan khusus maintenance.
 *
 * Gambar kop, tanda tangan dan stempel ada di src/views/rab-assets/.
 */
export const RAB_COMPANIES = ['cmc', 'lbl'] as const;
export type RabCompany = (typeof RAB_COMPANIES)[number];

export interface RabSigner {
  name: string;
  title: string;
  /** file names in rab-assets; drawn on top of each other */
  images: string[];
}

export interface RabCompanyProfile {
  code: RabCompany;
  shortCode: string;
  name: string; // as printed above the signature
  displayName: string;
  /** letterhead for the RAB table format */
  rabLetterhead: string;
  /** letterhead for letters (surat penawaran, berita acara) */
  letterLetterhead: string;
  rabSigner: RabSigner;
  offerSigner: RabSigner;
}

export const COMPANY_PROFILES: Record<RabCompany, RabCompanyProfile> = {
  cmc: {
    code: 'cmc',
    shortCode: 'CMC',
    name: 'PT. CAHAYA MAS CEMERLANG',
    displayName: 'PT Cahaya Mas Cemerlang',
    rabLetterhead: 'kop-cmc.jpg',
    letterLetterhead: 'kop-cmc-surat.jpg',
    rabSigner: { name: 'Eko Yusanto', title: 'Direktur Utama', images: ['ttd-direktur.png'] },
    offerSigner: { name: 'Eko Yusanto', title: 'Direktur Utama', images: ['ttd-direktur.png'] },
  },
  lbl: {
    code: 'lbl',
    shortCode: 'LBL',
    name: 'PT. LAUT BUMI LANGIT',
    displayName: 'PT Laut Bumi Langit',
    rabLetterhead: 'kop-lbl.png',
    letterLetterhead: 'kop-lbl.png',
    rabSigner: { name: 'Sendy Hargiyanto', title: 'Direktur Utama', images: ['ttd-sendy.png'] },
    offerSigner: { name: 'Sendy Hargiyanto', title: 'Direktur Utama', images: ['ttd-sendy.png'] },
  },
};

/** Berita acara kerusakan selalu dari CMC sebagai penyedia, seperti contoh BA-KM KLHK-301. */
export const BA_ISSUER = {
  company: 'cmc' as RabCompany,
  role: 'PENYEDIA',
  signer: { name: 'Febri Joko Prasetyo', title: '', images: ['stempel-cmc.png', 'ttd-febri.png'] } as RabSigner,
};

export const DEFAULT_LETTER_TERMS = [
  'Harga sudah termasuk PPN 11%',
  'Harga dapat berubah sesuai dengan kondisi di lapangan',
  'Harga hanya berlaku untuk item yang tertulis',
  'Harga penawaran tersebut berlaku selama 1 bulan sejak surat penawaran terbit',
  'Harga belum termasuk ongkir',
].join('\n');

export const defaultLetterIntro = (company: RabCompany) =>
  `Menindaklanjuti kebutuhan akan pemeliharaan, maka perkenankan kami ${COMPANY_PROFILES[company].name} memberikan informasi harga sebagai berikut:`;
