import 'dotenv/config';
import mysql from 'mysql2/promise';

let pool = null;

/**
 * Checks whether required database environment variables are present.
 */
export function isDbConfigured() {
  if (process.env.DATABASE_URL) {
    return true;
  }
  return Boolean(process.env.DB_HOST && process.env.DB_USER && process.env.DB_NAME);
}

/**
 * Builds mysql2 pool configuration compatible with TiDB Cloud (TLSv1.2+ on port 4000).
 */
function buildPoolConfig() {
  const useSsl = process.env.DB_SSL !== 'false';
  const ssl = useSsl
    ? {
        minVersion: 'TLSv1.2',
        rejectUnauthorized: true,
      }
    : undefined;

  const baseOptions = {
    waitForConnections: true,
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT) || 10,
    queueLimit: 0,
    enableKeepAlive: true,
    connectTimeout: 10000,
    ssl,
  };

  if (process.env.DATABASE_URL) {
    const parsed = new URL(process.env.DATABASE_URL);
    return {
      ...baseOptions,
      host: parsed.hostname,
      port: Number(parsed.port) || 4000,
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database: parsed.pathname.replace(/^\//, ''),
    };
  }

  return {
    ...baseOptions,
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 4000,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME,
  };
}

/**
 * Returns a lazily initialized mysql2 connection pool.
 */
export function getPool() {
  if (!isDbConfigured()) {
    throw new Error('Database environment variables are not configured.');
  }

  if (!pool) {
    pool = mysql.createPool(buildPoolConfig());
  }

  return pool;
}

/**
 * Runs a parameterized SQL query and returns the result rows.
 */
export async function query(sql, params = []) {
  const [rows] = await getPool().execute(sql, params);
  return rows;
}

/**
 * Verifies database connectivity with a lightweight SELECT 1 probe.
 */
export async function testDbConnection() {
  const rows = await query('SELECT 1 AS ok');
  return { connected: rows?.[0]?.ok === 1 };
}

/**
 * Closes the connection pool gracefully.
 */
export async function closePool() {
  if (pool) {
    const activePool = pool;
    pool = null;
    await activePool.end();
  }
}
