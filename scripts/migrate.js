const fs = require('node:fs');
const { Client } = require('pg');
(async () => {
  const connectionString = process.env.DATABASE_URL_UNPOOLED;
  if (!connectionString) throw Error('Set DATABASE_URL_UNPOOLED for migrations.');
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(4488721)");
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations(version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ DEFAULT NOW())');
    for (const name of fs.readdirSync('migrations').filter(x=>x.endsWith('.sql')).sort()) {
      if ((await client.query('SELECT version FROM schema_migrations WHERE version=$1',[name])).rowCount) continue;
      await client.query(fs.readFileSync('migrations/'+name,'utf8'));
      await client.query('INSERT INTO schema_migrations(version) VALUES($1)',[name]);
      console.log('Applied migration:', name);
    }
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { await client.end(); }
})().catch(error=>{console.error('Migration failed:',error.message);process.exit(1)});
