import { renderRabReport } from './RabReportRenderer';

describe('renderRabReport', () => {
  const template = '<h1>{{rab_no}}</h1><p>{{title}}</p><table>{{item_rows}}</table>{{summary_rows}}<i>{{terbilang}}</i>{{unknown}}';
  const rab = {
    rab_no: '001/RAB/CMC/XII/2026', title: '<script>alert(1)</script>', status: 'draft', rab_date: '2026-12-15',
    subtotal: 1000, overhead_percent: 0, overhead_amount: 0, discount_amount: 0, tax_percent: 11, tax_amount: 110, grand_total: 1110,
    items: [{ category: 'jasa', description: 'Teknisi & helper', volume: 1, unit: 'hari', unit_price: 1000, total_price: 1000 }],
  };

  it('escapes user input and fills placeholders', () => {
    const html = renderRabReport(template, rab);
    expect(html).toContain('001/RAB/CMC/XII/2026');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>');
    expect(html).toContain('Teknisi &amp; helper');
    expect(html).toContain('Jasa / Tenaga Kerja');
    expect(html).toContain('Seribu Seratus Sepuluh Rupiah');
    expect(html).not.toContain('{{');
  });
});
