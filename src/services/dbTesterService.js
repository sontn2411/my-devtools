import dns from 'node:dns/promises';
import net from 'node:net';
import mysql from 'mysql2/promise';
import sql from 'mssql';

const CONNECT_TIMEOUT_MS = 8000;

export class DbTestInputError extends Error {
  constructor(message) {
    super(message);
    this.name = 'DbTestInputError';
  }
}

function isLinkLocalOrMetadataIp(ip) {
  if (!ip) return false;
  const clean = ip.replace(/^::ffff:/i, '').toLowerCase();
  if (clean.startsWith('169.254.')) return true;
  if (clean.startsWith('fe80:')) return true;
  if (clean === 'fd00:ec2::254') return true;
  return false;
}

function isPrivateOrLoopbackIp(ip) {
  if (!ip) return false;
  const clean = ip.replace(/^::ffff:/i, '').toLowerCase();
  if (clean === '::1' || clean === '::' || clean.startsWith('fc') || clean.startsWith('fd')) {
    return true;
  }
  if (!net.isIPv4(clean)) return false;
  const [a, b] = clean.split('.').map(Number);
  if (a === 127 || a === 0) return true;
  if (a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 169 && b === 254) return true;
  return false;
}

async function assertSafeHost(host) {
  const lower = host.toLowerCase();
  if (lower === 'metadata.google.internal' || lower === '169.254.169.254') {
    throw new DbTestInputError('Host này bị chặn vì lý do bảo mật.');
  }

  const blockPrivate =
    process.env.NODE_ENV === 'production' && process.env.ALLOW_PRIVATE_DB_TEST !== 'true';

  if (net.isIP(host)) {
    if (isLinkLocalOrMetadataIp(host) || (blockPrivate && isPrivateOrLoopbackIp(host))) {
      throw new DbTestInputError('Địa chỉ IP này không được phép kiểm tra từ server.');
    }
    return;
  }

  try {
    const records = await dns.lookup(host, { all: true });
    for (const rec of records) {
      if (isLinkLocalOrMetadataIp(rec.address) || (blockPrivate && isPrivateOrLoopbackIp(rec.address))) {
        throw new DbTestInputError('Host phân giải về địa chỉ nội bộ không được phép kiểm tra.');
      }
    }
  } catch (err) {
    if (err instanceof DbTestInputError) throw err;
    // Let the DB driver surface ENOTFOUND cleanly in diagnostics if DNS fails
  }
}

function normalizeSslMode(rawSsl) {
  const val = typeof rawSsl === 'string' ? rawSsl.trim().toLowerCase() : '';
  if (val === 'require' || val === 'true' || val === '1') return 'require';
  if (val === 'skip-verify' || val === 'insecure') return 'skip-verify';
  return 'off';
}

function parseAdoNetString(connStr) {
  const pairs = {};
  for (const part of connStr.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim().toLowerCase();
    const val = part.slice(idx + 1).trim();
    if (key) pairs[key] = val;
  }

  const rawServer = pairs.server || pairs['data source'] || pairs.addr || pairs.address || '';
  if (!rawServer) {
    throw new DbTestInputError('Không tìm thấy Server/Host trong chuỗi kết nối SQL Server.');
  }

  let host = rawServer.replace(/^tcp:/i, '');
  let port = 1433;
  if (host.includes(',')) {
    const [h, p] = host.split(',');
    host = h.trim();
    const parsedPort = Number(p);
    if (Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535) {
      port = parsedPort;
    }
  } else if (host.includes(':')) {
    const [h, p] = host.split(':');
    host = h.trim();
    const parsedPort = Number(p);
    if (Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535) {
      port = parsedPort;
    }
  }

  const user = pairs['user id'] || pairs.uid || pairs.user || pairs.username || '';
  const password = pairs.password || pairs.pwd || '';
  const database = pairs.database || pairs['initial catalog'] || '';
  const encryptRaw = (pairs.encrypt || '').toLowerCase();
  const trustRaw = (pairs.trustservercertificate || pairs['trust server certificate'] || '').toLowerCase();

  let sslMode = 'off';
  if (encryptRaw === 'true' || encryptRaw === 'yes' || encryptRaw === '1') {
    sslMode = trustRaw === 'true' || trustRaw === 'yes' || trustRaw === '1' ? 'skip-verify' : 'require';
  }

  return {
    engine: 'mssql',
    host,
    port,
    user,
    password,
    database,
    sslMode,
  };
}

function parseConnectionUri(rawUri, fallbackEngine) {
  const trimmed = typeof rawUri === 'string' ? rawUri.trim() : '';
  if (!trimmed) {
    throw new DbTestInputError('Vui lòng nhập Connection String.');
  }

  if (!trimmed.includes('://') && /=/.test(trimmed)) {
    return parseAdoNetString(trimmed);
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new DbTestInputError('Connection String không đúng định dạng URI.');
  }

  const proto = parsed.protocol.replace(/:$/, '').toLowerCase();
  let engine = fallbackEngine;
  if (proto === 'mysql' || proto === 'mysql2' || proto === 'mariadb') {
    engine = 'mysql';
  } else if (proto === 'mssql' || proto === 'sqlserver') {
    engine = 'mssql';
  } else {
    throw new DbTestInputError('Chỉ hỗ trợ URI mysql://, mariadb://, mssql:// hoặc sqlserver://.');
  }

  const host = parsed.hostname;
  if (!host) {
    throw new DbTestInputError('Thiếu host trong Connection String.');
  }

  const defaultPort = engine === 'mssql' ? 1433 : 3306;
  const port = parsed.port ? Number(parsed.port) : defaultPort;
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new DbTestInputError('Port không hợp lệ (1 - 65535).');
  }

  const sslParam =
    parsed.searchParams.get('ssl-mode') ||
    parsed.searchParams.get('sslmode') ||
    parsed.searchParams.get('ssl') ||
    parsed.searchParams.get('encrypt') ||
    '';

  let sslMode = normalizeSslMode(sslParam);
  if (sslParam.toLowerCase() === 'verify_identity' || sslParam.toLowerCase() === 'required') {
    sslMode = 'require';
  }

  return {
    engine,
    host,
    port,
    user: decodeURIComponent(parsed.username || ''),
    password: decodeURIComponent(parsed.password || ''),
    database: decodeURIComponent((parsed.pathname || '').replace(/^\/+/, '')),
    sslMode,
  };
}

export function normalizeDbTestInput(raw = {}) {
  const engine = raw.engine === 'mssql' ? 'mssql' : 'mysql';
  const inputMode = raw.inputMode === 'uri' ? 'uri' : 'form';

  if (inputMode === 'uri') {
    const parsed = parseConnectionUri(raw.uri, engine);
    if (!parsed.user) {
      throw new DbTestInputError('Thiếu username trong Connection String.');
    }
    return parsed;
  }

  const host = typeof raw.host === 'string' ? raw.host.trim() : '';
  if (!host) {
    throw new DbTestInputError('Vui lòng nhập Host.');
  }

  const defaultPort = engine === 'mssql' ? 1433 : 3306;
  const port = raw.port === '' || raw.port === undefined || raw.port === null ? defaultPort : Number(raw.port);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new DbTestInputError('Port phải là số nguyên từ 1 đến 65535.');
  }

  const user = typeof raw.user === 'string' ? raw.user.trim() : '';
  if (!user) {
    throw new DbTestInputError('Vui lòng nhập Username.');
  }

  const password = typeof raw.password === 'string' ? raw.password : '';
  const database = typeof raw.database === 'string' ? raw.database.trim() : '';
  const sslMode = normalizeSslMode(raw.sslMode);

  return {
    engine,
    host,
    port,
    user,
    password,
    database,
    sslMode,
  };
}

function diagnoseConnectionError(err, cfg) {
  const msg = String(err?.message || 'Kết nối thất bại.');
  const code = String(err?.code || err?.originalError?.code || '');
  const lower = msg.toLowerCase();

  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN' || lower.includes('getaddrinfo')) {
    return {
      code: code || 'ENOTFOUND',
      diagnosis: 'Không tìm thấy máy chủ (DNS / Sai Host)',
      hint: `Kiểm tra lại tên miền hoặc IP "${cfg.host}".`,
    };
  }

  if (code === 'ECONNREFUSED' || lower.includes('refused')) {
    return {
      code: code || 'ECONNREFUSED',
      diagnosis: 'Kết nối bị từ chối (Sai Port hoặc DB chưa bật)',
      hint: `Đảm bảo dịch vụ ${cfg.engine === 'mssql' ? 'SQL Server' : 'MySQL/TiDB'} đang chạy và mở cổng ${cfg.port}.`,
    };
  }

  if (code === 'ETIMEDOUT' || code === 'ESOCKET' || lower.includes('timeout')) {
    return {
      code: code || 'ETIMEDOUT',
      diagnosis: 'Quá thời gian chờ (Firewall / IP Whitelist)',
      hint: `Kiểm tra Firewall, Security Group hoặc danh sách IP được phép truy cập cổng ${cfg.port}.`,
    };
  }

  if (
    code === 'ER_ACCESS_DENIED_ERROR' ||
    code === 'ELOGIN' ||
    lower.includes('access denied') ||
    lower.includes('login failed')
  ) {
    return {
      code: code || 'AUTH_FAILED',
      diagnosis: 'Sai tài khoản hoặc mật khẩu',
      hint: 'Kiểm tra lại Username, Password hoặc quyền truy cập từ xa của user.',
    };
  }

  if (
    code === 'ER_BAD_DB_ERROR' ||
    lower.includes('unknown database') ||
    lower.includes('cannot open database')
  ) {
    return {
      code: code || 'BAD_DATABASE',
      diagnosis: 'Database không tồn tại hoặc không có quyền truy cập',
      hint: `Kiểm tra lại tên database "${cfg.database}" hoặc thử để trống ô Database.`,
    };
  }

  if (
    lower.includes('ssl') ||
    lower.includes('tls') ||
    lower.includes('certificate') ||
    lower.includes('insecure transport')
  ) {
    return {
      code: code || 'SSL_ERROR',
      diagnosis: 'Lỗi chứng chỉ hoặc yêu cầu SSL/TLS',
      hint: 'Thử đổi tùy chọn SSL/TLS sang "Require SSL" hoặc "SSL (Skip Verify)".',
    };
  }

  return {
    code: code || 'UNKNOWN',
    diagnosis: 'Không thể thiết lập kết nối',
    hint: 'Kiểm tra lại thông số kết nối và trạng thái máy chủ database.',
  };
}

async function testMySqlConnection(cfg) {
  const options = {
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    connectTimeout: CONNECT_TIMEOUT_MS,
  };
  if (cfg.database) {
    options.database = cfg.database;
  }
  if (cfg.sslMode === 'require') {
    options.ssl = { minVersion: 'TLSv1.2', rejectUnauthorized: true };
  } else if (cfg.sslMode === 'skip-verify') {
    options.ssl = { rejectUnauthorized: false };
  }

  let conn = null;
  try {
    conn = await mysql.createConnection(options);
    const [infoRows] = await conn.query(
      'SELECT VERSION() AS version, DATABASE() AS currentDb, CURRENT_USER() AS currentUser'
    );
    const info = infoRows?.[0] || {};

    let tableCount = null;
    if (info.currentDb) {
      try {
        const [countRows] = await conn.query(
          'SELECT COUNT(*) AS cnt FROM information_schema.tables WHERE table_schema = ?',
          [info.currentDb]
        );
        tableCount = Number(countRows?.[0]?.cnt ?? 0);
      } catch {
        tableCount = null;
      }
    }

    return {
      version: info.version || 'MySQL compatible',
      database: info.currentDb || cfg.database || '(none)',
      user: info.currentUser || cfg.user,
      ssl: cfg.sslMode !== 'off',
      tableCount,
    };
  } finally {
    if (conn) {
      await conn.end().catch(() => {});
    }
  }
}

async function testMssqlConnection(cfg) {
  const poolConfig = {
    server: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    connectionTimeout: CONNECT_TIMEOUT_MS,
    requestTimeout: CONNECT_TIMEOUT_MS,
    options: {
      encrypt: cfg.sslMode !== 'off',
      trustServerCertificate: cfg.sslMode === 'skip-verify',
    },
  };
  if (cfg.database) {
    poolConfig.database = cfg.database;
  }

  const pool = new sql.ConnectionPool(poolConfig);
  try {
    await pool.connect();
    const result = await pool
      .request()
      .query(
        'SELECT @@VERSION AS version, DB_NAME() AS currentDb, SUSER_SNAME() AS currentUser'
      );
    const info = result.recordset?.[0] || {};

    let tableCount = null;
    try {
      const countResult = await pool
        .request()
        .query("SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_TYPE = 'BASE TABLE'");
      tableCount = Number(countResult.recordset?.[0]?.cnt ?? 0);
    } catch {
      tableCount = null;
    }

    const shortVersion = String(info.version || 'SQL Server').split(/\r?\n/)[0].trim();

    return {
      version: shortVersion,
      database: info.currentDb || cfg.database || '(default)',
      user: info.currentUser || cfg.user,
      ssl: cfg.sslMode !== 'off',
      tableCount,
    };
  } finally {
    await pool.close().catch(() => {});
  }
}

/**
 * Tests a single database connection with strict timeout and immediate cleanup.
 */
export async function runDatabaseConnectionTest(rawInput) {
  const cfg = normalizeDbTestInput(rawInput);
  await assertSafeHost(cfg.host);

  const startedAt = Date.now();
  try {
    const server =
      cfg.engine === 'mssql' ? await testMssqlConnection(cfg) : await testMySqlConnection(cfg);
    return {
      ok: true,
      engine: cfg.engine,
      latencyMs: Date.now() - startedAt,
      server,
    };
  } catch (err) {
    const diag = diagnoseConnectionError(err, cfg);
    return {
      ok: false,
      engine: cfg.engine,
      latencyMs: Date.now() - startedAt,
      code: diag.code,
      error: String(err?.message || 'Connection failed'),
      diagnosis: diag.diagnosis,
      hint: diag.hint,
    };
  }
}
