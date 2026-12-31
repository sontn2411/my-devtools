import { Router } from 'express';

const router = Router();

const TOOLS = [
  {
    slug: 'remove-background',
    category: 'Image Tools',
    variant: 'bg-remove',
    badgeVariant: 'purple',
    icon: 'image',
    showSparkle: true,
    title: 'Remove Background',
    description: 'Remove the background from any image quickly and easily.',
    highlights: [
      'Fast processing',
      'High quality output',
      'Free to use',
    ],
    image: '/images/featured-remove-bg.jpg',
    imageAlt: 'Remove Background illustration',
    href: '/tools/remove-background',
    ctaLabel: 'Try Now',
  },
  {
    slug: 'gemini-watermark-remover',
    category: 'Image Tools',
    variant: 'gemini',
    badgeVariant: 'lavender',
    icon: 'sparkle',
    showSparkle: false,
    title: 'Gemini Watermark Remover',
    description: 'Remove the Gemini watermark from images effortlessly.',
    highlights: [
      '100% local browser processing',
      'Lossless reverse alpha blending',
      'Free & private to use',
    ],
    image: '/images/featured-gemini-watermark.jpg',
    imageAlt: 'Gemini Watermark Remover illustration',
    href: '/tools/gemini-watermark-remover',
    ctaLabel: 'Try Now',
  },
];

router.get('/', (req, res) => {
  res.render('pages/home.njk', {
    title: 'My DevTools',
    featuredTools: TOOLS,
  });
});

router.get('/tools', (req, res) => {
  res.render('pages/tools.njk', {
    title: 'All Tools - My DevTools',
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

router.get('/about', (req, res) => {
  res.render('pages/about.njk', {
    title: 'About Me - My DevTools',
  });
});

router.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

export default router;
