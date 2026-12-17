const { AsyncLocalStorage } = require('node:async_hooks');
const fs = require('node:fs');
const path = require('node:path');

function parameters(sql) {
  let index = 0;
  // Current application SQL uses ? only as parameter markers, never in literals.
  return sql.replace(/\?/g, () => '$' + (++index));
}
function createDatabase() {
  // Supabase is the live database. Previews must use an isolated DATABASE_URL.
  const connectionString = process.env.VERCEL_ENV === 'production'
    ? process.env.POSTGRES_URL
    : process.env.DATABASE_URL;
  if (!connectionString) {
    if (process.env.VERCEL || process.env.NODE_ENV === 'production') throw Error('DATABASE_URL is required in production; local storage is not persistent on Vercel.');
    fs.mkdirSync('data', { recursive: true });
    const { DatabaseSync } = require('node:sqlite');
    const sqlite = new DatabaseSync(process.env.SQLITE_PATH || 'data/marketplace.db');
    return {
      exec: sql => sqlite.exec(sql),
      prepare: sql => sqlite.prepare(sql),
      transaction: async callback => {
        sqlite.exec('BEGIN IMMEDIATE');
        try { const result = await callback(); sqlite.exec('COMMIT'); return result; }
        catch (error) { sqlite.exec('ROLLBACK'); throw error; }
      },
      migrate: async () => {},
      close: () => sqlite.close(),
      dialect: 'sqlite'
    };
  }
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString, max: 5, idleTimeoutMillis: 10000, connectionTimeoutMillis: 15000 });
  if (process.env.VERCEL) require('@vercel/functions').attachDatabasePool(pool);
  const context = new AsyncLocalStorage();
  const query = (sql, values) => (context.getStore() || pool).query(sql, values);
  return {
    dialect: 'postgres',
    // Schemas are versioned and deployed explicitly, never on every request.
    exec: async sql => { if (/^\s*(PRAGMA|CREATE TABLE)/i.test(sql)) return; return query(sql); },
    prepare: sql => ({
      all: async (...values) => (await query(parameters(sql), values)).rows,
      get: async (...values) => (await query(parameters(sql), values)).rows[0],
      run: async (...values) => { const result = await query(parameters(sql), values); return { changes: result.rowCount }; }
    }),
    transaction: async callback => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await context.run(client, callback);
        await client.query('COMMIT');
        return result;
      } catch (error) { await client.query('ROLLBACK'); throw error; }
      finally { client.release(); }
    },
    close: () => pool.end()
  };
}
module.exports = { createDatabase, parameters };
