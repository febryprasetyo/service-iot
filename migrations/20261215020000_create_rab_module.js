/**
 * RAB (Rencana Anggaran Biaya) module.
 * - rab_master_items : katalog harga satuan
 * - rabs             : header RAB (draft -> submitted -> approved / rejected)
 * - rab_items        : baris item RAB
 *
 * @param { import("knex").Knex } knex
 */
exports.up = async function (knex) {
  await knex.raw('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');

  await knex.schema.createTable('rab_master_items', (table) => {
    table.increments('id').primary();
    table.string('code', 50).unique();
    table.string('name', 255).notNullable();
    table.string('category', 30).notNullable(); // material | jasa | transport | lainnya
    table.string('unit', 30).notNullable();
    table.decimal('unit_price', 18, 2).notNullable().defaultTo(0);
    table.text('description');
    table.boolean('is_active').notNullable().defaultTo(true);
    table.timestamps(true, true);
  });

  await knex.schema.createTable('rabs', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
    table.string('rab_no', 100).notNullable().unique();
    table.string('title', 255).notNullable();
    table.string('work_type', 30).notNullable(); // instalasi | maintenance | kalibrasi | lainnya
    table.bigInteger('station_id').nullable();
    table.string('client_name', 255);
    table.string('location', 500);
    table.date('rab_date').notNullable();
    table.text('notes');
    table.decimal('overhead_percent', 6, 2).notNullable().defaultTo(0);
    table.decimal('discount_amount', 18, 2).notNullable().defaultTo(0);
    table.decimal('tax_percent', 6, 2).notNullable().defaultTo(11);
    table.decimal('subtotal', 18, 2).notNullable().defaultTo(0);
    table.decimal('overhead_amount', 18, 2).notNullable().defaultTo(0);
    table.decimal('tax_amount', 18, 2).notNullable().defaultTo(0);
    table.decimal('grand_total', 18, 2).notNullable().defaultTo(0);
    table.integer('rounding_unit').notNullable().defaultTo(0); // 0 = tanpa pembulatan, mis. 1000000 = dibulatkan ke bawah per juta
    table.decimal('rounded_total', 18, 2).notNullable().defaultTo(0); // total setelah pembulatan (per lokasi)
    table.integer('location_count').notNullable().defaultTo(1); // jumlah lokasi
    table.decimal('final_total', 18, 2).notNullable().defaultTo(0); // rounded_total x location_count
    table.string('status', 20).notNullable().defaultTo('draft'); // draft | submitted | approved | rejected
    table.integer('created_by').notNullable();
    table.integer('approved_by').nullable();
    table.timestamp('approved_at').nullable();
    table.text('reject_note');
    table.timestamps(true, true);

    table.index(['status']);
    table.index(['created_by']);
    table.index(['station_id']);
  });

  await knex.schema.createTable('rab_items', (table) => {
    table.increments('id').primary();
    table.uuid('rab_id').notNullable().references('id').inTable('rabs').onDelete('CASCADE');
    table.integer('master_item_id').nullable().references('id').inTable('rab_master_items').onDelete('SET NULL');
    table.string('section', 255).notNullable(); // judul bagian A/B/C... (urut sesuai kemunculan)
    table.string('category', 30).notNullable();
    table.text('description').notNullable(); // baris pertama = nama, baris berikutnya = spesifikasi
    table.decimal('volume', 14, 3).notNullable().defaultTo(0);
    table.string('unit', 30).notNullable();
    table.decimal('unit_price', 18, 2).notNullable().defaultTo(0);
    table.decimal('total_price', 18, 2).notNullable().defaultTo(0);
    table.integer('sort_order').notNullable().defaultTo(0);
    table.timestamps(true, true);

    table.index(['rab_id']);
  });
};

/**
 * @param { import("knex").Knex } knex
 */
exports.down = async function (knex) {
  await knex.schema.dropTableIfExists('rab_items');
  await knex.schema.dropTableIfExists('rabs');
  await knex.schema.dropTableIfExists('rab_master_items');
};
