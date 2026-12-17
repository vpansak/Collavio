const { AsyncLocalStorage } = require('node:async_hooks');
const fs = require('node:fs');
const path = require('node:path');

// Official Supabase database root CA (prod-ca-2021.crt).
const SUPABASE_CA = `-----BEGIN CERTIFICATE-----
MIIDxDCCAqygAwIBAgIUbLxMod62P2ktCiAkxnKJwtE9VPYwDQYJKoZIhvcNAQEL
BQAwazELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5l
dyBDYXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJh
c2UgUm9vdCAyMDIxIENBMB4XDTIxMDQyODEwNTY1M1oXDTMxMDQyNjEwNTY1M1ow
azELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5ldyBD
YXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJhc2Ug
Um9vdCAyMDIxIENBMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAqQXW
QyHOB+qR2GJobCq/CBmQ40G0oDmCC3mzVnn8sv4XNeWtE5XcEL0uVih7Jo4Dkx1Q
DmGHBH1zDfgs2qXiLb6xpw/CKQPypZW1JssOTMIfQppNQ87K75Ya0p25Y3ePS2t2
GtvHxNjUV6kjOZjEn2yWEcBdpOVCUYBVFBNMB4YBHkNRDa/+S4uywAoaTWnCJLUi
cvTlHmMw6xSQQn1UfRQHk50DMCEJ7Cy1RxrZJrkXXRP3LqQL2ijJ6F4yMfh+Gyb4
O4XajoVj/+R4GwywKYrrS8PrSNtwxr5StlQO8zIQUSMiq26wM8mgELFlS/32Uclt
NaQ1xBRizkzpZct9DwIDAQABo2AwXjALBgNVHQ8EBAMCAQYwHQYDVR0OBBYEFKjX
uXY32CztkhImng4yJNUtaUYsMB8GA1UdIwQYMBaAFKjXuXY32CztkhImng4yJNUt
aUYsMA8GA1UdEwEB/wQFMAMBAf8wDQYJKoZIhvcNAQELBQADggEBAB8spzNn+4VU
tVxbdMaX+39Z50sc7uATmus16jmmHjhIHz+l/9GlJ5KqAMOx26mPZgfzG7oneL2b
VW+WgYUkTT3XEPFWnTp2RJwQao8/tYPXWEJDc0WVQHrpmnWOFKU/d3MqBgBm5y+6
jB81TU/RG2rVerPDWP+1MMcNNy0491CTL5XQZ7JfDJJ9CCmXSdtTl4uUQnSuv/Qx
Cea13BX2ZgJc7Au30vihLhub52De4P/4gonKsNHYdbWjg7OWKwNv/zitGDVDB9Y2
CMTyZKG3XEu5Ghl1LEnI3QmEKsqaCLv12BnVjbkSeZsMnevJPs1Ye6TjjJwdik5P
o/bKiIz+Fq8=
-----END CERTIFICATE-----`;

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
  let poolConnectionString = connectionString;
  let ssl;
  if (process.env.VERCEL_ENV === 'production') {
    const url = new URL(connectionString);
    for (const key of ['sslmode','sslrootcert','sslcert','sslkey','ssl','uselibpqcompat']) url.searchParams.delete(key);
    poolConnectionString = url.toString();
    ssl = { ca: [...require('node:tls').rootCertificates, SUPABASE_CA], rejectUnauthorized: true };
  }
  const pool = new Pool({ connectionString: poolConnectionString, ...(ssl ? { ssl } : {}), max: 5, idleTimeoutMillis: 10000, connectionTimeoutMillis: 15000 });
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
