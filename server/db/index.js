const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const config = require('../config');

let pgPool = null;
let pgliteDb = null;
let mode = null;
let initPromise = null;

/**
 * Normalizes a PGlite instance to match pg's query / transaction interface.
 */
async function initDb(customOptions = {}) {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const dbUrl = customOptions.databaseUrl !== undefined ? customOptions.databaseUrl : config.databaseUrl;

    if (dbUrl) {
      mode = 'pg';
      const needsSsl =
        config.pgSsl ||
        dbUrl.includes('sslmode=require') ||
        dbUrl.includes('.neon.tech') ||
        dbUrl.includes('.supabase.') ||
        dbUrl.includes('.render.com');

      pgPool = new Pool({
        connectionString: dbUrl,
        ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 15000,
      });

      // Prevent unhandled error crashes when serverless Postgres (e.g. Neon) closes idle connections
      pgPool.on('error', (err) => {
        console.error('[DB] Idle pool client error:', err.message);
      });

      await pgPool.query('SELECT 1');
      const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
      await pgPool.query(schemaSql);
      console.log('[DB] Connected to PostgreSQL via DATABASE_URL');
      return;
    }

    // Fallback to embedded PostgreSQL (PGlite) for zero-setup local execution
    mode = 'pglite';
    const { PGlite } = await import('@electric-sql/pglite');
    const dataDir = customOptions.pgliteDir !== undefined ? customOptions.pgliteDir : config.pgliteDir;
    if (dataDir && dataDir !== 'memory://') {
      fs.mkdirSync(path.resolve(dataDir), { recursive: true });
      pgliteDb = new PGlite(path.resolve(dataDir));
    } else {
      pgliteDb = new PGlite();
    }
    await pgliteDb.waitReady;
    const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    await pgliteDb.exec(schemaSql);
    console.log(`[DB] Running embedded PostgreSQL (PGlite) at ${dataDir || 'memory://'}`);
  })();

  return initPromise;
}

async function query(text, params = []) {
  await initDb();
  if (mode === 'pg') {
    return pgPool.query(text, params);
  }
  return pgliteDb.query(text, params);
}

async function withTransaction(fn) {
  await initDb();
  if (mode === 'pg') {
    const client = await pgPool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn({
        query: (text, params = []) => client.query(text, params),
      });
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  return pgliteDb.transaction(async (tx) => {
    return fn({
      query: (text, params = []) => tx.query(text, params),
    });
  });
}

function getMode() {
  return mode;
}

async function closeDb() {
  if (pgPool) {
    await pgPool.end();
    pgPool = null;
  }
  if (pgliteDb) {
    await pgliteDb.close();
    pgliteDb = null;
  }
  initPromise = null;
  mode = null;
}

module.exports = {
  initDb,
  query,
  withTransaction,
  getMode,
  closeDb,
};
