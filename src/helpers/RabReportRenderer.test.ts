import { formatDateWords, groupBySection, renderBeritaAcara, renderOfferLetter, renderRabReport, sectionLetter } from './RabReportRenderer';

describe('renderRabReport', () => {
  const template = '{{watermark}}<img src="{{kop_src}}"><p>{{title}}</p><table>{{item_rows}}{{summary_rows}}</table>{{sign_place_date}}{{sign_heading}}{{signature}}{{signer_name}}{{unknown}}';
  const assets = (file: string) => `asset:${file}`;
  const base = {
    title: 'Pengadaan <OMS-1>', status: 'draft', rab_date: '2026-12-15',
    subtotal: 819_861_344, overhead_percent: 0, overhead_amount: 0, discount_amount: 0, tax_percent: 11,
    tax_amount: 90_184_747.84, grand_total: 910_046_091.84, rounding_unit: 1_000_000, rounded_total: 910_000_000,
    location_count: 17, final_total: 15_470_000_000,
    items: [
      { section: 'Rincian Biaya Pengadaan Peralatan', description: 'Data logger', volume: 1, unit: 'Set', unit_price: 150_000_000, total_price: 150_000_000 },
      { section: 'Sistem Panel Surya (RTU)', description: 'Sistem solar panel dan panel\n- Baterai\n- Solar cell & panel', volume: 1, unit: 'Set', unit_price: 23_000_000, total_price: 23_000_000 },
    ],
  };

  it('follows the manual RAB layout and escapes user input', () => {
    const html = renderRabReport(template, base, assets);
    expect(html).toContain('Pengadaan &lt;OMS-1&gt;');
    expect(html).toContain('B.</td><td class="c-name">Sistem Panel Surya (RTU)');
    expect(html).toContain('Sistem solar panel dan panel<br>- Baterai<br>- Solar cell &amp; panel');
    expect(html).toContain('150,000,000');
    expect(html).toContain('PPn 11%</td><td class="val">90,184,748');
    expect(html).toContain('Jumlah Total</td><td class="val">910,046,092');
    expect(html).toContain('Pembulatan</td><td class="val">910,000,000');
    expect(html).toContain('Total 17 Lokasi</td><td class="val">15,470,000,000');
    expect(html).toContain('Jakarta, 15 Desember 2026');
    expect(html).toContain('Eko Yusanto');
    expect(html).toContain('asset:kop-cmc.jpg');
    expect(html).toContain('Mengetahui,');
    expect(html).toContain('Terbilang: Lima Belas Miliar Empat Ratus Tujuh Puluh Juta Rupiah');
    expect(html).not.toContain('{{');
  });

  it('uses the Laut Bumi Langit letterhead and signer for LBL', () => {
    const html = renderRabReport(template, { ...base, company: 'lbl', status: 'approved' }, assets);
    expect(html).toContain('asset:kop-lbl.png');
    expect(html).toContain('<strong>PT. LAUT BUMI LANGIT</strong>');
    expect(html).toContain('Sendy Hargiyanto');
    expect(html).toContain('asset:ttd-sendy.jpg');
    expect(html).not.toContain('Eko Yusanto');
  });

  it('prints signature only when approved, otherwise a watermark', () => {
    expect(renderRabReport(template, base, assets)).not.toContain('asset:ttd-direktur.png');
    expect(renderRabReport(template, base, assets)).toContain('DRAF');
    const approved = renderRabReport(template, { ...base, status: 'approved' }, assets);
    expect(approved).toContain('asset:ttd-direktur.png');
    expect(approved).not.toContain('watermark');
  });

  it('hides rounding and location rows when not used', () => {
    const html = renderRabReport(template, { ...base, rounding_unit: 0, location_count: 1 }, assets);
    expect(html).not.toContain('Pembulatan');
    expect(html).not.toContain('Lokasi');
  });

  it('letters and groups sections in order', () => {
    expect([0, 1, 25, 26].map(sectionLetter)).toEqual(['A', 'B', 'Z', 'AA']);
    expect(groupBySection([{ section: 'X' }, { section: 'Y' }, { section: 'X' }]).map((g) => [g.title, g.items.length])).toEqual([['X', 2], ['Y', 1]]);
  });
});

describe('renderOfferLetter', () => {
  const template = '{{watermark}}<img src="{{kop_src}}">{{letter_no}}|{{letter_subject}}|{{recipient}}|{{letter_intro}}<table>{{item_rows}}{{summary_rows}}</table>{{final_amount}}|{{final_words}}{{terms_block}}{{place_date}}{{company_name}}{{signature}}{{signer_name}}';
  const rab = {
    company: 'lbl', status: 'approved', rab_date: '2026-03-04', letter_no: '20/III/SPH/04/III/2026', letter_subject: 'Surat Penawaran Harga',
    recipient: 'Pimpinan KLHK Kab. Morowali', letter_intro: 'Menindaklanjuti kebutuhan akan pemeliharaan',
    letter_terms: 'Harga sudah termasuk PPN 11%\n- Harga belum termasuk ongkir',
    subtotal: 1_943_500, overhead_amount: 0, discount_amount: 0, tax_percent: 11, tax_amount: 213_785, grand_total: 2_157_285,
    rounding_unit: 0, rounded_total: 2_157_285, location_count: 1, final_total: 2_157_285,
    items: [
      { section: 'Pemeliharaan', description: 'PSU (120W 24Vdc 5A)', volume: 1, unit: 'pcs', unit_price: 920_000, total_price: 920_000 },
      { section: 'Pemeliharaan', description: 'PSU (75W 12V 6.3A)', volume: 1, unit: 'pcs', unit_price: 1_023_500, total_price: 1_023_500 },
    ],
  };

  it('reproduces the SPH example with LBL letterhead and signer', () => {
    const html = renderOfferLetter(template, rab, (f) => `asset:${f}`);
    expect(html).toContain('asset:kop-lbl.png');
    expect(html).toContain('20/III/SPH/04/III/2026');
    expect(html).toContain('920.000,00');
    expect(html).toContain('1,00');
    expect(html).toContain('GRAND TOTAL</td><td class="num val">2.157.285,00');
    expect(html).toContain('Dua Juta Seratus Lima Puluh Tujuh Ribu Dua Ratus Delapan Puluh Lima Rupiah');
    expect(html).toContain('<li>Harga belum termasuk ongkir</li>');
    expect(html).toContain('Jakarta, 04 Maret 2026');
    expect(html).toContain('PT. LAUT BUMI LANGIT');
    expect(html).toContain('asset:ttd-sendy.jpg');
    expect(html).toContain('Sendy Hargiyanto');
    expect(html).not.toContain('class="sec"'); // single section: flat list like the example
  });
});

describe('renderBeritaAcara', () => {
  const template = '{{watermark}}<img src="{{kop_src}}">{{ba_no}}|{{ba_date}}|{{ba_date_words}}|{{ba_station_name}}<table>{{damage_rows}}</table>{{chronology_block}}{{impact_block}}{{company_name}}{{role}}{{signature}}{{signer_name}}{{photos_block}}';
  const rab = {
    status: 'approved', ba_no: '01/BA-KM/CMC/OMS/III/2026', ba_date: '2026-03-09', ba_station_name: 'KLHK-301',
    ba_location: 'Desa Ungkaya', ba_damages: [{ equipment: 'Power Supply Unit (PSU)', tool_name: 'PSU 12', status: 'Mati Total' }],
    ba_chronology: 'Petir <besar>', ba_impact: 'Offline',
  };

  it('renders the BA with CMC issuer, date in words and photos', () => {
    const html = renderBeritaAcara(template, rab, [{ caption: 'PSU 12 & 24 VDC', mime_type: 'image/jpeg', data: Buffer.from('x') }], (f) => `asset:${f}`);
    expect(html).toContain('asset:kop-cmc-surat.jpg');
    expect(html).toContain('Senin tanggal Sembilan bulan Maret tahun Dua Ribu Dua Puluh Enam (09-03-2026)');
    expect(html).toContain('09 Maret 2026');
    expect(html).toContain('<td>PSU 12</td><td>Mati Total</td>');
    expect(html).toContain('Petir &lt;besar&gt;');
    expect(html).toContain('D. Dampak');
    expect(html).toContain('PT. CAHAYA MAS CEMERLANG');
    expect(html).toContain('PENYEDIA');
    expect(html).toContain('asset:stempel-cmc.png');
    expect(html).toContain('asset:ttd-febri.png');
    expect(html).toContain('Foto 1 PSU 12 &amp; 24 VDC');
    expect(html).toContain('data:image/jpeg;base64,eA==');
  });

  it('omits signature and shows watermark while not approved', () => {
    const html = renderBeritaAcara(template, { ...rab, status: 'draft' }, [], (f) => `asset:${f}`);
    expect(html).not.toContain('ttd-febri');
    expect(html).toContain('DRAF');
    expect(html).not.toContain('Lampiran Dokumentasi');
  });

  it('formats Indonesian date words', () => {
    expect(formatDateWords('2026-12-15')).toBe('Selasa tanggal Lima Belas bulan Desember tahun Dua Ribu Dua Puluh Enam (15-12-2026)');
  });
});
