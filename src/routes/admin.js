import { Router } from 'express';
import { isDbConfigured, testDbConnection } from '../config/db.js';
import {
  ADMIN_SESSION_COOKIE,
  adminNoStore,
  ensureCsrf,
  getAdminPath,
  isAdminConfigured,
  requireAdminAuth,
  shouldUseSecureCookie,
  verifyCsrf,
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
  verifySession,
} from '../utils/adminSecurity.js';

const router = Router();
const SESSION_TTL_SEC = 12 * 60 * 60;

router.use(adminNoStore);

router.get('/login', ensureCsrf, (req, res) => {
  const adminPath = getAdminPath();
  if (isAdminConfigured()) {
    const cookies = parseCookies(req.headers.cookie);
    const session = verifySession(cookies[ADMIN_SESSION_COOKIE], process.env.ADMIN_SESSION_SECRET);
    if (session) {
      return res.redirect(adminPath);
    }
  }

  return res.render('pages/admin/login.njk', {
    title: 'Admin Login - My DevTools',
    adminPath,
    error: null,
  });
});

router.post('/login', verifyCsrf, ensureCsrf, (req, res) => {
  const adminPath = getAdminPath();

  if (!isAdminConfigured()) {
    return res.status(503).render('pages/admin/login.njk', {
      title: 'Admin Login - My DevTools',
      adminPath,
      error: 'Admin credentials are not configured in .env.',
    });
  }

  const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
  const rateCheck = checkLoginRateLimit(clientIp);
  if (!rateCheck.allowed) {
    return res.status(429).render('pages/admin/login.njk', {
      title: 'Admin Login - My DevTools',
      adminPath,
      error: `Too many failed attempts. Try again in ${rateCheck.retryAfterSec}s.`,
    });
  }

  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');

  const validUser = safeEqual(username, process.env.ADMIN_USERNAME);
  const validPass = verifyPassword(password, process.env.ADMIN_PASSWORD_HASH);

  if (!validUser || !validPass) {
    recordLoginFailure(clientIp);
    return res.status(401).render('pages/admin/login.njk', {
      title: 'Admin Login - My DevTools',
      adminPath,
      error: 'Invalid username or password.',
    });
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

  return res.redirect(adminPath);
});

router.post('/logout', verifyCsrf, (req, res) => {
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
  return res.redirect(`${adminPath}/login`);
});

router.get('/', requireAdminAuth, ensureCsrf, async (req, res) => {
  const adminPath = getAdminPath();
  let dbStatus = 'not_configured';

  if (isDbConfigured()) {
    try {
      await testDbConnection();
      dbStatus = 'connected';
    } catch {
      dbStatus = 'disconnected';
    }
  }

  return res.render('pages/admin/dashboard.njk', {
    title: 'Admin Dashboard - My DevTools',
    adminPath,
    adminUser: req.adminUser,
    dbStatus,
  });
});

export default router;
