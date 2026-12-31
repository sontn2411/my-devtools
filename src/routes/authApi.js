import { Router } from 'express';
import {
  ADMIN_SESSION_COOKIE,
  adminNoStore,
  getAdminPath,
  isAdminConfigured,
  shouldUseSecureCookie,
} from '../middleware/adminAuth.js';
import {
  checkLoginRateLimit,
  clearLoginFailures,
  parseCookies,
  recordLoginFailure,
  revokeSession,
  safeEqual,
  signSession,
  verifyPassword,
} from '../utils/adminSecurity.js';

const router = Router();
const SESSION_TTL_SEC = 12 * 60 * 60;

router.use(adminNoStore);

router.post('/login', (req, res) => {
  if (!isAdminConfigured()) {
    return res.status(503).json({ error: 'Admin credentials are not configured.' });
  }

  const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
  const rateCheck = checkLoginRateLimit(clientIp);
  if (!rateCheck.allowed) {
    return res.status(429).json({
      error: `Too many failed attempts. Try again in ${rateCheck.retryAfterSec}s.`,
    });
  }

  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');

  const validUser = safeEqual(username, process.env.ADMIN_USERNAME);
  const validPass = verifyPassword(password, process.env.ADMIN_PASSWORD_HASH);

  if (!validUser || !validPass) {
    recordLoginFailure(clientIp);
    return res.status(401).json({ error: 'Invalid username or password.' });
  }

  clearLoginFailures(clientIp);
  const sessionToken = signSession(
    process.env.ADMIN_USERNAME,
    process.env.ADMIN_SESSION_SECRET,
    SESSION_TTL_SEC * 1000
  );
  const secureFlag = shouldUseSecureCookie(req) ? '; Secure' : '';

  res.append(
    'Set-Cookie',
    `${ADMIN_SESSION_COOKIE}=${encodeURIComponent(sessionToken)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_SEC}${secureFlag}`
  );

  return res.json({ ok: true, user: process.env.ADMIN_USERNAME });
});

router.post('/logout', (req, res) => {
  const adminPath = getAdminPath();
  const cookies = parseCookies(req.headers.cookie);
  revokeSession(cookies[ADMIN_SESSION_COOKIE], process.env.ADMIN_SESSION_SECRET);
  const secureFlag = shouldUseSecureCookie(req) ? '; Secure' : '';

  res.append(
    'Set-Cookie',
    `${ADMIN_SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secureFlag}`
  );
  res.append(
    'Set-Cookie',
    `${ADMIN_SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=${adminPath}; Max-Age=0${secureFlag}`
  );

  return res.json({ ok: true });
});

export default router;
