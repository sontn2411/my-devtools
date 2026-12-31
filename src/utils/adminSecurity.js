import crypto from 'node:crypto';

const SCRYPT_KEYLEN = 64;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_WINDOW_MS = 15 * 60 * 1000;
const failedLogins = new Map();
const revokedSessions = new Map();

function pruneRevokedSessions(now = Date.now()) {
  for (const [jti, exp] of revokedSessions.entries()) {
    if (exp <= now) {
      revokedSessions.delete(jti);
    }
  }
}

/**
 * Constant-time UTF-8 string comparison.
 */
export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') {
    return false;
  }
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Hashes a password with a random 16-byte salt using scrypt.
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Verifies a plaintext password against a stored `salt:hash` value.
 */
export function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') {
    return false;
  }
  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return false;
  }
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) {
    return false;
  }
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, expectedBuf.length);
  if (derivedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

/**
 * Parses an HTTP Cookie header into a key/value map.
 */
export function parseCookies(cookieHeader) {
  const result = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') {
    return result;
  }

  for (const pair of cookieHeader.split(';')) {
    const idx = pair.indexOf('=');
    if (idx <= 0) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

/**
 * Generates a cryptographically random hex token.
 */
export function generateToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

/**
 * Signs an admin session token with HMAC-SHA256.
 */
export function signSession(username, secret, ttlMs = 12 * 60 * 60 * 1000) {
  const payload = {
    u: username,
    jti: crypto.randomBytes(16).toString('hex'),
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

/**
 * Verifies an HMAC-SHA256 signed session token and checks expiration and revocation.
 */
export function verifySession(token, secret) {
  if (!token || !secret || typeof token !== 'string') {
    return null;
  }
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) {
    return null;
  }
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');

  if (!safeEqual(sig, expectedSig)) {
    return null;
  }

  try {
    const now = Date.now();
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload?.u || typeof payload.exp !== 'number' || payload.exp <= now) {
      return null;
    }
    if (payload.jti) {
      const revokedUntil = revokedSessions.get(payload.jti);
      if (revokedUntil && revokedUntil > now) {
        return null;
      }
    }
    return payload;
  } catch {
    return null;
  }
}

/**
 * Revokes an active signed session token server-side until its expiration time.
 */
export function revokeSession(token, secret) {
  const payload = verifySession(token, secret);
  if (!payload?.jti) {
    return false;
  }
  pruneRevokedSessions();
  revokedSessions.set(payload.jti, payload.exp);
  return true;
}

export function checkLoginRateLimit(ip) {
  const now = Date.now();
  const entry = failedLogins.get(ip);
  if (!entry) {
    return { allowed: true };
  }
  if (now - entry.firstAttemptAt > LOCK_WINDOW_MS) {
    failedLogins.delete(ip);
    return { allowed: true };
  }
  if (entry.count >= MAX_FAILED_ATTEMPTS) {
    const retryAfterSec = Math.ceil((LOCK_WINDOW_MS - (now - entry.firstAttemptAt)) / 1000);
    return { allowed: false, retryAfterSec };
  }
  return { allowed: true };
}

export function recordLoginFailure(ip) {
  const now = Date.now();
  const entry = failedLogins.get(ip);
  if (!entry || now - entry.firstAttemptAt > LOCK_WINDOW_MS) {
    failedLogins.set(ip, { count: 1, firstAttemptAt: now });
    return;
  }
  entry.count += 1;
}

export function clearLoginFailures(ip) {
  failedLogins.delete(ip);
}
