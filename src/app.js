import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import nunjucks from 'nunjucks';
import indexRouter from './routes/index.js';
import aiAgentsRouter from './routes/aiAgents.js';
import dbTesterRouter from './routes/dbTester.js';
import adminRouter from './routes/admin.js';
import authApiRouter from './routes/authApi.js';
import { getAdminPath, getAdminSession } from './middleware/adminAuth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const viewsDir = path.join(__dirname, '..', 'views');
const publicDir = path.join(__dirname, '..', 'public');
const gwrVendorDir = path.join(
  __dirname,
  '..',
  'node_modules',
  '@pilio',
  'gemini-watermark-remover',
  'src'
);
const lenisVendorDir = path.join(__dirname, '..', 'node_modules', 'lenis', 'dist');
const swiperVendorDir = path.join(__dirname, '..', 'node_modules', 'swiper');

const app = express();

const rawTrustProxy = process.env.TRUST_PROXY;
if (rawTrustProxy !== undefined && rawTrustProxy !== '') {
  if (rawTrustProxy === 'true') app.set('trust proxy', true);
  else if (rawTrustProxy === 'false') app.set('trust proxy', false);
  else if (/^\d+$/.test(rawTrustProxy)) app.set('trust proxy', Number(rawTrustProxy));
  else app.set('trust proxy', rawTrustProxy);
} else if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

nunjucks.configure(viewsDir, {
  autoescape: true,
  express: app,
  noCache: process.env.NODE_ENV !== 'production',
});
app.set('view engine', 'njk');

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(publicDir));
app.use('/vendor/gemini-watermark-remover', express.static(gwrVendorDir));
app.use('/vendor/lenis', express.static(lenisVendorDir));
app.use('/vendor/swiper', express.static(swiperVendorDir));

app.use((req, res, next) => {
  const adminSession = getAdminSession(req);
  res.locals.currentPath = req.path;
  res.locals.isAdmin = Boolean(adminSession);
  res.locals.adminUser = adminSession?.u || null;
  next();
});

app.use('/', indexRouter);
app.use('/', aiAgentsRouter);
app.use('/', dbTesterRouter);
app.use('/api/auth', authApiRouter);
app.use(getAdminPath(), adminRouter);

app.use((req, res) => {
  res.status(404).render('errors/404.njk', {
    title: '404 - Không tìm thấy trang',
  });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).render('errors/500.njk', {
    title: '500 - Lỗi hệ thống',
  });
});

export default app;
