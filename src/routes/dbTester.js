import { Router } from 'express';
import {
  DbTestInputError,
  runDatabaseConnectionTest,
} from '../services/dbTesterService.js';

const router = Router();
const WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 15;
const ipBuckets = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const entry = ipBuckets.get(ip);
  if (!entry || now > entry.resetAt) {
    ipBuckets.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return { allowed: true };
  }
  if (entry.count >= MAX_REQUESTS_PER_WINDOW) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  entry.count += 1;
  return { allowed: true };
}

router.post('/api/tools/db-test', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');

  const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
  const rate = checkRateLimit(clientIp);
  if (!rate.allowed) {
    return res.status(429).json({
      ok: false,
      error: `Bạn đang kiểm tra quá nhanh. Vui lòng thử lại sau ${rate.retryAfterSec}s.`,
    });
  }

  try {
    const result = await runDatabaseConnectionTest(req.body);
    return res.json(result);
  } catch (err) {
    if (err instanceof DbTestInputError) {
      return res.status(400).json({ ok: false, error: err.message });
    }
    console.error('[DB Tester] Unexpected error:', err.message);
    return res.status(500).json({
      ok: false,
      error: 'Không thể thực hiện kiểm tra kết nối lúc này.',
    });
  }
});

export default router;
