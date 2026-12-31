(() => {
  const LUNAR_NEW_YEAR_DATES = [
    '2025-01-29',
    '2026-02-17',
    '2027-02-06',
    '2028-01-26',
    '2029-02-13',
    '2030-02-03',
    '2031-01-23',
    '2032-02-11',
    '2033-01-31',
    '2034-02-19',
    '2035-02-08',
  ];

  const OPTIONS = [
    { id: 'auto', label: 'Tự động theo mùa', icon: '✨' },
    { id: 'spring', label: 'Mùa xuân', icon: '🌸' },
    { id: 'summer', label: 'Mùa hạ', icon: '☀️' },
    { id: 'autumn', label: 'Mùa thu', icon: '🍁' },
    { id: 'winter', label: 'Mùa đông', icon: '❄️' },
    { id: 'lunar-new-year', label: 'Tết Âm lịch', icon: '🧧' },
    { id: 'christmas', label: 'Giáng sinh', icon: '🎄' },
    { id: 'halloween', label: 'Halloween', icon: '🎃' },
    { id: 'valentine', label: 'Valentine', icon: '💖' },
    { id: 'off', label: 'Tắt hiệu ứng', icon: '🚫' },
  ];

  const THEMES = {
    spring: {
      desktopCount: 28,
      mobileCount: 14,
      direction: 'down',
      shapes: ['petal', 'petal', 'petal', 'sparkle'],
      colors: ['#f9a8d4', '#fbcfe8', '#f472b6', '#e9d5ff'],
      sizeRange: [6, 12],
      speedY: [0.45, 1.05],
      speedX: [0.15, 0.55],
      swayAmp: [12, 28],
      swayFreq: [0.008, 0.018],
      opacityRange: [0.5, 0.86],
      spinRange: [-0.025, 0.025],
    },
    summer: {
      desktopCount: 24,
      mobileCount: 12,
      direction: 'float',
      shapes: ['orb', 'orb', 'sparkle', 'petal'],
      colors: ['#bae6fd', '#fde68a', '#ddd6fe', '#ffffff'],
      sizeRange: [5, 11],
      speedY: [-0.45, -0.15],
      speedX: [-0.25, 0.3],
      swayAmp: [8, 20],
      swayFreq: [0.006, 0.015],
      opacityRange: [0.35, 0.78],
      spinRange: [-0.012, 0.012],
    },
    autumn: {
      desktopCount: 24,
      mobileCount: 12,
      direction: 'down',
      shapes: ['leaf', 'leaf', 'leaf', 'sparkle'],
      colors: ['#fb923c', '#f59e0b', '#d97706', '#f97316'],
      sizeRange: [8, 15],
      speedY: [0.45, 1.0],
      speedX: [0.2, 0.65],
      swayAmp: [16, 34],
      swayFreq: [0.008, 0.018],
      opacityRange: [0.55, 0.88],
      spinRange: [-0.028, 0.028],
    },
    winter: {
      desktopCount: 34,
      mobileCount: 16,
      direction: 'down',
      shapes: ['snowflake', 'snowdot', 'snowdot', 'sparkle'],
      colors: ['#ffffff', '#e0f2fe', '#ede9fe', '#c7d2fe'],
      sizeRange: [4, 10],
      speedY: [0.4, 1.15],
      speedX: [-0.15, 0.2],
      swayAmp: [6, 18],
      swayFreq: [0.006, 0.014],
      opacityRange: [0.45, 0.9],
      spinRange: [-0.018, 0.018],
    },
    'lunar-new-year': {
      desktopCount: 28,
      mobileCount: 14,
      direction: 'down',
      shapes: ['petal', 'petal', 'envelope', 'lantern', 'sparkle'],
      colors: ['#fda4af', '#fde047', '#f43f5e', '#fbbf24'],
      sizeRange: [7, 13],
      speedY: [0.45, 1.0],
      speedX: [-0.15, 0.35],
      swayAmp: [10, 24],
      swayFreq: [0.007, 0.016],
      opacityRange: [0.58, 0.9],
      spinRange: [-0.02, 0.02],
    },
    christmas: {
      desktopCount: 32,
      mobileCount: 15,
      direction: 'down',
      shapes: ['snowflake', 'snowdot', 'star', 'ornament'],
      colors: ['#ffffff', '#fde68a', '#fca5a5', '#a7f3d0'],
      sizeRange: [5, 11],
      speedY: [0.42, 1.1],
      speedX: [-0.15, 0.22],
      swayAmp: [8, 20],
      swayFreq: [0.007, 0.015],
      opacityRange: [0.5, 0.9],
      spinRange: [-0.02, 0.02],
    },
    halloween: {
      desktopCount: 22,
      mobileCount: 11,
      direction: 'float',
      shapes: ['ghost', 'pumpkin', 'sparkle', 'orb'],
      colors: ['#c4b5fd', '#fb923c', '#f5f3ff', '#a78bfa'],
      sizeRange: [8, 15],
      speedY: [-0.55, -0.2],
      speedX: [-0.25, 0.25],
      swayAmp: [10, 22],
      swayFreq: [0.008, 0.016],
      opacityRange: [0.45, 0.82],
      spinRange: [-0.012, 0.012],
    },
    valentine: {
      desktopCount: 26,
      mobileCount: 13,
      direction: 'up',
      shapes: ['heart', 'heart', 'petal', 'sparkle'],
      colors: ['#f472b6', '#fb7185', '#fbcfe8', '#f9a8d4'],
      sizeRange: [6, 12],
      speedY: [-0.85, -0.35],
      speedX: [-0.2, 0.2],
      swayAmp: [10, 22],
      swayFreq: [0.007, 0.016],
      opacityRange: [0.5, 0.86],
      spinRange: [-0.015, 0.015],
    },
  };

  function resolveAutoTheme(date = new Date()) {
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const currentUtc = Date.UTC(year, month - 1, day);

    for (const iso of LUNAR_NEW_YEAR_DATES) {
      const [y, m, d] = iso.split('-').map(Number);
      const tetUtc = Date.UTC(y, m - 1, d);
      const diffDays = (currentUtc - tetUtc) / 86400000;
      if (diffDays >= -5 && diffDays <= 5) {
        return 'lunar-new-year';
      }
    }

    if (month === 2 && day >= 10 && day <= 16) {
      return 'valentine';
    }
    if ((month === 10 && day >= 24) || (month === 11 && day <= 1)) {
      return 'halloween';
    }
    if (month === 12 && day >= 18 && day <= 27) {
      return 'christmas';
    }

    if (month >= 3 && month <= 5) return 'spring';
    if (month >= 6 && month <= 8) return 'summer';
    if (month >= 9 && month <= 11) return 'autumn';
    return 'winter';
  }

  window.SEASONAL_CONFIG = {
    storageKey: 'myDevtoolSeasonalTheme',
    options: OPTIONS,
    themes: THEMES,
    resolveAutoTheme,
  };
})();
