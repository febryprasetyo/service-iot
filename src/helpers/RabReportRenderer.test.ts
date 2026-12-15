import { groupBySection, renderRabReport, sectionLetter } from './RabReportRenderer';

describe('renderRabReport', () => {
  const template = '{{watermark}}<img src="{{kop_src}}"><p>{{title}}</p><table>{{item_rows}}{{summary_rows}}</table>{{sign_place_date}}{{signature}}{{signer_name}}{{unknown}}';
  const assets = { kop: 'data:image/jpeg;base64,KOP', signature: 'data:image/png;base64,TTD' };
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
    expect(html).toContain('data:image/jpeg;base64,KOP');
    expect(html).not.toContain('{{');
  });

  it('prints signature only when approved, otherwise a watermark', () => {
    expect(renderRabReport(template, base, assets)).not.toContain('base64,TTD');
    expect(renderRabReport(template, base, assets)).toContain('DRAF');
    const approved = renderRabReport(template, { ...base, status: 'approved' }, assets);
    expect(approved).toContain('base64,TTD');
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
