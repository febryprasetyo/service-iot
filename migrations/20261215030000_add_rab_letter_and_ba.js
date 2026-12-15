/**
 * RAB: penerbit (CMC / Laut Bumi Langit), surat penawaran, berita acara kerusakan dan foto lampiran.
 *
 * @param { import("knex").Knex } knex
 */
exports.up = async function (knex) {
  await knex.schema.alterTable('rabs', (table) => {
    table.string('company', 10).notNullable().defaultTo('cmc'); // cmc | lbl
    table.string('document_type', 20).notNullable().defaultTo('rab'); // rab | penawaran

    // Surat penawaran
    table.string('letter_no', 100);
    table.string('letter_subject', 255);
    table.text('recipient'); // "Kepada Yth" (boleh beberapa baris)
    table.string('letter_place', 100);
    table.text('letter_intro');
    table.text('letter_terms'); // catatan, satu baris per poin

    // Berita acara kerusakan
    table.integer('report_id').nullable(); // tautan ke tabel reports (Laporan)
    table.boolean('ba_enabled').notNullable().defaultTo(false);
    table.string('ba_no', 100);
    table.date('ba_date');
    table.string('ba_station_name', 255);
    table.string('ba_location', 500);
    table.jsonb('ba_damages'); // [{ equipment, tool_name, status }]
    table.text('ba_chronology');
    table.text('ba_impact');
  });

  await knex.schema.createTable('rab_ba_photos', (table) => {
    table.increments('id').primary();
    table.uuid('rab_id').notNullable().references('id').inTable('rabs').onDelete('CASCADE');
    table.string('caption', 255);
    table.string('mime_type', 50).notNullable();
    table.binary('data').notNullable();
    table.integer('sort_order').notNullable().defaultTo(0);
    table.timestamps(true, true);
    table.index(['rab_id']);
  });
};

/**
 * @param { import("knex").Knex } knex
 */
exports.down = async function (knex) {
  await knex.schema.dropTableIfExists('rab_ba_photos');
  await knex.schema.alterTable('rabs', (table) => {
    for (const col of [
      'company', 'document_type', 'letter_no', 'letter_subject', 'recipient', 'letter_place', 'letter_intro', 'letter_terms',
      'report_id', 'ba_enabled', 'ba_no', 'ba_date', 'ba_station_name', 'ba_location', 'ba_damages', 'ba_chronology', 'ba_impact',
    ]) table.dropColumn(col);
  });
};
