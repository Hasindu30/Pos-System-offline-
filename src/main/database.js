const knex = require('knex');
const path = require('path');
const fs = require('fs');
const { app } = require('electron');

async function initDatabase() {
  // Try local first for easier debugging
  const dbDir = path.join(process.cwd(), 'database');
  if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });
  
  const dbPath = path.join(dbDir, 'pos_system.sqlite');
  console.log('--- DATABASE DIAGNOSTIC ---');
  console.log('Process directory:', process.cwd());
  console.log('Target DB path:', dbPath);

  try {
    const db = knex({
      client: 'sqlite3',
      connection: { filename: dbPath },
      useNullAsDefault: true,
    });

    console.log('Knex initialized. Checking tables...');

    // Audit and create
    if (!(await db.schema.hasTable('products'))) {
      await db.schema.createTable('products', (table) => {
        table.increments('id').primary();
        table.string('name').notNullable();
        table.float('price').notNullable();
        table.integer('stock').defaultTo(0);
        table.timestamp('created_at').defaultTo(db.fn.now());
        table.timestamp('updated_at').defaultTo(db.fn.now());
      });
      await db('products').insert([
        { name: 'Sample Tea', price: 100, stock: 50 },
        { name: 'Sample Curry', price: 350, stock: 30 }
      ]);
    } else {
      // Migration: Add updated_at to existing products table if missing
      const hasUpdatedAt = await db.schema.hasColumn('products', 'updated_at');
      if (!hasUpdatedAt) {
        await db.schema.alterTable('products', (table) => {
          table.timestamp('updated_at').defaultTo(db.fn.now());
        });
        console.log('Migration: Added updated_at column to products');
      }
    }

    if (!(await db.schema.hasTable('transactions'))) {
      await db.schema.createTable('transactions', (table) => {
        table.increments('id').primary();
        table.float('total_amount').notNullable();
        table.timestamp('created_at').defaultTo(db.fn.now());
      });
    }

    if (!(await db.schema.hasTable('users'))) {
      await db.schema.createTable('users', (table) => {
        table.increments('id').primary();
        table.string('username').unique().notNullable();
        table.string('password').notNullable();
        table.string('role').defaultTo('admin');
      });
    }

    if (!(await db.schema.hasTable('settings'))) {
      await db.schema.createTable('settings', (table) => {
        table.increments('id').primary();
        table.string('bill_name').defaultTo('NextGen POS');
        table.text('bill_logo').defaultTo('');
        table.string('phone').defaultTo('');
        table.string('address').defaultTo('');
      });
      await db('settings').insert({
        id: 1,
        bill_name: 'NextGen POS',
        bill_logo: '',
        phone: '',
        address: ''
      });
      console.log('Seeded default settings');
    }

    // ALWAYS ensure at least one admin
    const adminNum = await db('users').where({ username: 'admin' }).count('id as count');
    if (adminNum[0].count === 0) {
      await db('users').insert({ username: 'admin', password: 'admin', role: 'admin' });
      console.log('Admin user seeded: admin / admin');
    }

    if (!(await db.schema.hasTable('transaction_items'))) {
      await db.schema.createTable('transaction_items', (table) => {
        table.increments('id').primary();
        table.integer('transaction_id').references('id').inTable('transactions').onDelete('CASCADE');
        table.integer('product_id').references('id').inTable('products');
        table.string('product_name').notNullable();
        table.integer('quantity').notNullable();
        table.float('price').notNullable();
      });
    }

    console.log('Database system fully READY');
    return db;
  } catch (err) {
    console.error('CRITICAL DATABASE ERROR:', err.message);
    throw err;
  }
}

module.exports = { initDatabase };
