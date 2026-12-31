import { generateToken, parseCookies, safeEqual, verifySession } from '../utils/adminSecurity.js';

export const ADMIN_SESSION_COOKIE = '__admin_session';
export const ADMIN_CSRF_COOKIE = '__admin_csrf';

/**
 * Returns the normalized private admin base path from ADMIN_PATH (defaults to /admin).
 */
export function getAdminPath() {
  const raw = (process.env.ADMIN_PATH || '/admin').trim();
  const withLeading = raw.startsWith('/') ? raw : `/${raw}`;
  const cleaned = withLeading.replace(/\/+$/, '');
  return cleaned || '/admin';
}

export function isAdminConfigured() {
  return Boolean(
    process.env.ADMIN_USERNAME &&
      process.env.ADMIN_PASSWORD_HASH &&
      process.env.ADMIN_SESSION_SECRET
  );
}

/**
 * Determines whether admin cookies should carry the Secure attribute.
 */
export function shouldUseSecureCookie(req) {
  const override = String(process.env.COOKIE_SECURE || '').trim().toLowerCase();
  if (override === 'true') return true;
  if (override === 'false') return false;
  if (req?.secure) return true;
  const forwardedProto = String(req?.headers?.['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (forwardedProto === 'https') return true;
  return process.env.NODE_ENV === 'production';
}

/**
 * Prevents caching, indexing, and clickjacking on all admin pages.
 */
export function adminNoStore(req, res, next) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-Frame-Options', 'DENY');
  next();
}

/**
 * Issues or reuses an HttpOnly SameSite=Strict CSRF cookie and exposes res.locals.csrfToken.
 */
export function ensureCsrf(req, res, next) {
  const cookies = parseCookies(req.headers.cookie);
  let token = cookies[ADMIN_CSRF_COOKIE];
  if (!token) {
    token = generateToken(24);
    const adminPath = getAdminPath();
    const secureFlag = shouldUseSecureCookie(req) ? '; Secure' : '';
    res.append(
      'Set-Cookie',
      `${ADMIN_CSRF_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=${adminPath}${secureFlag}`
    );
  }
  res.locals.csrfToken = token;
  next();
}

/**
 * Validates the submitted _csrf form token against the HttpOnly CSRF cookie.
 */
export function verifyCsrf(req, res, next) {
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[ADMIN_CSRF_COOKIE];
  const bodyToken = req.body?._csrf;

  if (!cookieToken || !bodyToken || !safeEqual(String(bodyToken), cookieToken)) {
    return res.status(403).send('Invalid CSRF token.');
  }
  return next();
}

/**
 * Returns the decoded admin session payload if the request has a valid signed session cookie.
 */
export function getAdminSession(req) {
  if (!isAdminConfigured()) {
    return null;
  }
  const cookies = parseCookies(req.headers.cookie);
  const sessionToken = cookies[ADMIN_SESSION_COOKIE];
  return verifySession(sessionToken, process.env.ADMIN_SESSION_SECRET);
}

/**
 * Requires a valid signed admin session cookie; redirects unauthenticated requests to login.
 */
export function requireAdminAuth(req, res, next) {
  const adminPath = getAdminPath();
  const payload = getAdminSession(req);

  if (!payload) {
    return res.redirect(`${adminPath}/login`);
  }

  req.adminUser = payload.u;
  return next();
}

/**
 * Requires a valid signed admin session cookie for JSON API routes; returns 401 otherwise.
 */
export function requireAdminApiAuth(req, res, next) {
  const payload = getAdminSession(req);

  if (!payload) {
    return res.status(401).json({ error: 'Admin authentication required.' });
  }

  req.adminUser = payload.u;
  return next();
}
