import { Router } from 'express';
import { isDbConfigured, testDbConnection } from '../config/db.js';
import { warmSkillsCache } from '../services/aiSkillsService.js';

const router = Router();

const TOOLS = [
  {
    slug: 'remove-background',
    category: 'Công cụ hình ảnh',
    variant: 'bg-remove',
    badgeVariant: 'purple',
    icon: 'image',
    showSparkle: true,
    title: 'Xóa nền ảnh',
    description: 'Tách nền khỏi mọi bức ảnh nhanh chóng và tự nhiên.',
    highlights: [
      'Xử lý nhanh bằng AI trên trình duyệt',
      'Chất lượng tách viền sắc nét',
      'Miễn phí & bảo mật 100%',
    ],
    image: '/images/featured-remove-bg.jpg',
    imageAlt: 'Minh họa công cụ Xóa nền ảnh',
    href: '/tools/remove-background',
    ctaLabel: 'Dùng ngay',
  },
  {
    slug: 'gemini-watermark-remover',
    category: 'Công cụ hình ảnh',
    variant: 'gemini',
    badgeVariant: 'lavender',
    icon: 'sparkle',
    showSparkle: false,
    title: 'Xóa Watermark Gemini',
    description: 'Loại bỏ logo watermark Gemini khỏi ảnh chỉ trong tích tắc.',
    highlights: [
      'Xử lý hoàn toàn trên trình duyệt',
      'Giữ nguyên chất lượng gốc không nén',
      'Miễn phí & riêng tư tuyệt đối',
    ],
    image: '/images/featured-gemini-watermark.jpg',
    imageAlt: 'Minh họa công cụ Xóa Watermark Gemini',
    href: '/tools/gemini-watermark-remover',
    ctaLabel: 'Dùng ngay',
  },
  {
    slug: 'database-connection-tester',
    category: 'Công cụ Database',
    variant: 'db-tester',
    badgeVariant: 'purple',
    icon: 'database',
    showSparkle: true,
    title: 'Kiểm tra kết nối Database',
    description: 'Kiểm tra nhanh kết nối MySQL, TiDB Cloud và SQL Server.',
    highlights: [
      'Hỗ trợ MySQL / MariaDB / TiDB & SQL Server',
      'Nhập qua Form hoặc Connection String',
      'Không lưu trữ thông tin đăng nhập',
    ],
    image: '/images/featured-db-tester.jpg',
    imageAlt: 'Minh họa công cụ Kiểm tra kết nối Database',
    href: '/tools/database-connection-tester',
    ctaLabel: 'Dùng ngay',
  },
  {
    slug: 'json-viewer',
    category: 'Công cụ dữ liệu',
    variant: 'json-viewer',
    badgeVariant: 'lavender',
    icon: 'code',
    showSparkle: false,
    title: 'Xem & Định dạng JSON',
    description: 'Xem dạng cây, tìm kiếm và định dạng chuỗi dữ liệu API nhiều cấp.',
    highlights: [
      'Tự giải mã chuỗi JSON bị escape từ log',
      'Xem dạng cây nhiều cấp, copy Path/Value',
      'Tìm kiếm nhanh & xử lý 100% tại máy',
    ],
    image: '/images/featured-json-viewer.jpg',
    imageAlt: 'Minh họa công cụ Xem và Định dạng JSON',
    href: '/tools/json-viewer',
    ctaLabel: 'Dùng ngay',
  },
];

router.get('/', (req, res) => {
  warmSkillsCache();
  res.render('pages/home.njk', {
    title: 'My DevTools',
    featuredTools: TOOLS,
  });
});

router.get('/tools', (req, res) => {
  warmSkillsCache();
  res.render('pages/tools.njk', {
    title: 'Tất cả công cụ - My DevTools',
    tools: TOOLS,
  });
});

router.get('/tools/:slug', (req, res, next) => {
  const tool = TOOLS.find((item) => item.slug === req.params.slug);
  if (!tool) {
    return next();
  }

  return res.render('pages/tool-detail.njk', {
    title: `${tool.title} - My DevTools`,
    tool,
  });
});

router.get('/test', (req, res) => {
  res.render('pages/test.njk', {
    title: 'Test - My DevTools',
  });
});

router.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

router.get('/health/db', async (req, res) => {
  if (!isDbConfigured()) {
    return res.status(503).json({
      status: 'unconfigured',
      database: 'not_configured',
    });
  }

  try {
    await testDbConnection();
    return res.json({
      status: 'ok',
      database: 'connected',
    });
  } catch (err) {
    console.error('[DB] Health check failed:', err.message);
    return res.status(503).json({
      status: 'error',
      database: 'disconnected',
    });
  }
});

export default router;
