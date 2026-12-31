(() => {
  const config = window.SEASONAL_CONFIG;
  if (!config) return;

  const canvas = document.querySelector('[data-seasonal-canvas]');
  const trigger = document.querySelector('[data-seasonal-trigger]');
  const triggerIcon = document.querySelector('[data-seasonal-icon]');
  const popover = document.querySelector('[data-seasonal-popover]');
  const optionButtons = Array.from(document.querySelectorAll('[data-seasonal-option]'));
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const validIds = new Set(config.options.map((opt) => opt.id));

  let selectedMode = 'auto';
  try {
    const saved = window.localStorage.getItem(config.storageKey);
    if (saved && validIds.has(saved)) {
      selectedMode = saved;
    }
  } catch {}

  let activeTheme = 'off';
  let particles = [];
  let rafId = null;
  let width = 0;
  let height = 0;
  let dpr = 1;

  const rand = (min, max) => min + Math.random() * (max - min);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  const resolveTheme = (mode) => {
    if (mode === 'off') return 'off';
    if (mode === 'auto') return config.resolveAutoTheme(new Date());
    return config.themes[mode] ? mode : config.resolveAutoTheme(new Date());
  };

  const getOptionMeta = (id) => config.options.find((item) => item.id === id) || config.options[0];

  const renderTriggerSvg = () => {
    if (!triggerIcon) return;
    if (selectedMode === 'off') {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('fill', 'none');
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', '12');
      circle.setAttribute('cy', '12');
      circle.setAttribute('r', '8.5');
      circle.setAttribute('stroke', 'currentColor');
      circle.setAttribute('stroke-width', '1.8');
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      line.setAttribute('d', 'M6.5 6.5l11 11');
      line.setAttribute('stroke', 'currentColor');
      line.setAttribute('stroke-width', '1.8');
      line.setAttribute('stroke-linecap', 'round');
      svg.append(circle, line);
      triggerIcon.replaceChildren(svg);
      return;
    }

    const activeOptionBtn = optionButtons.find((btn) => btn.dataset.seasonalOption === activeTheme);
    const sourceSvg = activeOptionBtn?.querySelector('svg');
    if (sourceSvg) {
      triggerIcon.replaceChildren(sourceSvg.cloneNode(true));
    }
  };

  const syncUi = () => {
    const modeMeta = getOptionMeta(selectedMode);
    const themeMeta = activeTheme === 'off' ? modeMeta : getOptionMeta(activeTheme);

    document.documentElement.dataset.seasonalMode = selectedMode;
    document.documentElement.dataset.seasonalTheme = activeTheme;

    renderTriggerSvg();
    if (trigger) {
      const label = selectedMode === 'auto' ? `Auto (${themeMeta.label})` : modeMeta.label;
      trigger.setAttribute('aria-label', `Seasonal theme: ${label}`);
      trigger.title = `Seasonal theme: ${label}`;
    }

    optionButtons.forEach((btn) => {
      const isSelected = btn.dataset.seasonalOption === selectedMode;
      btn.classList.toggle('is-active', isSelected);
      btn.setAttribute('aria-checked', String(isSelected));
    });
  };

  const resizeCanvas = () => {
    if (!canvas) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  };

  const createParticle = (themeCfg, randomY = false) => {
    const size = rand(themeCfg.sizeRange[0], themeCfg.sizeRange[1]);
    const dir = themeCfg.direction;
    let y = rand(0, height);
    if (!randomY) {
      if (dir === 'down') y = -size * 2;
      else if (dir === 'up') y = height + size * 2;
      else y = rand(0, height);
    }

    return {
      x: rand(0, width),
      y,
      size,
      shape: pick(themeCfg.shapes),
      color: pick(themeCfg.colors),
      vy: rand(themeCfg.speedY[0], themeCfg.speedY[1]),
      vx: rand(themeCfg.speedX[0], themeCfg.speedX[1]),
      swayAmp: rand(themeCfg.swayAmp[0], themeCfg.swayAmp[1]),
      swayFreq: rand(themeCfg.swayFreq[0], themeCfg.swayFreq[1]),
      phase: rand(0, Math.PI * 2),
      angle: rand(0, Math.PI * 2),
      spin: rand(themeCfg.spinRange[0], themeCfg.spinRange[1]),
      opacity: rand(themeCfg.opacityRange[0], themeCfg.opacityRange[1]),
      life: rand(0, 1000),
    };
  };

  const buildParticles = () => {
    particles = [];
    if (activeTheme === 'off' || prefersReducedMotion.matches || !canvas) return;
    const themeCfg = config.themes[activeTheme];
    if (!themeCfg) return;

    const isMobile = window.innerWidth <= 768;
    const isToolDetail = document.body.classList.contains('page-tool-detail');
    let count = isMobile ? themeCfg.mobileCount : themeCfg.desktopCount;
    if (isToolDetail) {
      count = Math.max(6, Math.round(count * 0.5));
    }

    for (let i = 0; i < count; i += 1) {
      particles.push(createParticle(themeCfg, true));
    }
  };

  const drawPetal = (ctx, s) => {
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.bezierCurveTo(s * 0.9, -s * 0.6, s * 0.85, s * 0.7, 0, s);
    ctx.bezierCurveTo(-s * 0.85, s * 0.7, -s * 0.9, -s * 0.6, 0, -s);
    ctx.fill();
  };

  const drawLeaf = (ctx, s) => {
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.quadraticCurveTo(s * 0.95, -s * 0.2, s * 0.6, s * 0.7);
    ctx.lineTo(0, s * 0.45);
    ctx.lineTo(-s * 0.6, s * 0.7);
    ctx.quadraticCurveTo(-s * 0.95, -s * 0.2, 0, -s);
    ctx.fill();
  };

  const drawSnowflake = (ctx, s) => {
    ctx.lineWidth = Math.max(1, s * 0.14);
    ctx.lineCap = 'round';
    ctx.strokeStyle = ctx.fillStyle;
    ctx.beginPath();
    for (let i = 0; i < 3; i += 1) {
      const a = (i * Math.PI) / 3;
      const dx = Math.cos(a) * s;
      const dy = Math.sin(a) * s;
      ctx.moveTo(-dx, -dy);
      ctx.lineTo(dx, dy);
    }
    ctx.stroke();
  };

  const drawStar = (ctx, s) => {
    ctx.beginPath();
    for (let i = 0; i < 5; i += 1) {
      const outer = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      const inner = outer + Math.PI / 5;
      const ox = Math.cos(outer) * s;
      const oy = Math.sin(outer) * s;
      const ix = Math.cos(inner) * (s * 0.45);
      const iy = Math.sin(inner) * (s * 0.45);
      if (i === 0) ctx.moveTo(ox, oy);
      else ctx.lineTo(ox, oy);
      ctx.lineTo(ix, iy);
    }
    ctx.closePath();
    ctx.fill();
  };

  const drawHeart = (ctx, s) => {
    const k = s * 0.65;
    ctx.beginPath();
    ctx.moveTo(0, k * 0.7);
    ctx.bezierCurveTo(k * 1.4, -k * 0.2, k * 0.8, -k * 1.3, 0, -k * 0.4);
    ctx.bezierCurveTo(-k * 0.8, -k * 1.3, -k * 1.4, -k * 0.2, 0, k * 0.7);
    ctx.fill();
  };

  const drawEnvelope = (ctx, s) => {
    const w = s * 1.2;
    const h = s * 1.55;
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-w / 2, -h * 0.12, w, h * 0.16);
  };

  const drawLantern = (ctx, s) => {
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.7, s * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-s * 0.32, -s * 0.95, s * 0.64, s * 0.18);
    ctx.fillRect(-s * 0.25, s * 0.8, s * 0.5, s * 0.16);
  };

  const drawOrnament = (ctx, s) => {
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(-s * 0.22, -s * 0.9, s * 0.44, s * 0.22);
  };

  const drawGhost = (ctx, s) => {
    ctx.beginPath();
    ctx.arc(0, -s * 0.2, s * 0.7, Math.PI, 0);
    ctx.lineTo(s * 0.7, s * 0.75);
    ctx.lineTo(s * 0.25, s * 0.5);
    ctx.lineTo(0, s * 0.75);
    ctx.lineTo(-s * 0.25, s * 0.5);
    ctx.lineTo(-s * 0.7, s * 0.75);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3b2d66';
    ctx.beginPath();
    ctx.arc(-s * 0.24, -s * 0.2, s * 0.11, 0, Math.PI * 2);
    ctx.arc(s * 0.24, -s * 0.2, s * 0.11, 0, Math.PI * 2);
    ctx.fill();
  };

  const drawPumpkin = (ctx, s) => {
    ctx.beginPath();
    ctx.ellipse(0, s * 0.08, s * 0.85, s * 0.68, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#15803d';
    ctx.fillRect(-s * 0.12, -s * 0.82, s * 0.24, s * 0.3);
  };

  const drawParticle = (ctx, p) => {
    ctx.save();
    ctx.globalAlpha = p.opacity;
    ctx.translate(p.x + Math.sin(p.life * p.swayFreq + p.phase) * p.swayAmp, p.y);
    ctx.rotate(p.angle);
    ctx.fillStyle = p.color;

    switch (p.shape) {
      case 'petal':
        drawPetal(ctx, p.size);
        break;
      case 'leaf':
        drawLeaf(ctx, p.size);
        break;
      case 'snowflake':
        drawSnowflake(ctx, p.size);
        break;
      case 'star':
        drawStar(ctx, p.size * 0.85);
        break;
      case 'heart':
        drawHeart(ctx, p.size);
        break;
      case 'envelope':
        drawEnvelope(ctx, p.size);
        break;
      case 'lantern':
        drawLantern(ctx, p.size);
        break;
      case 'ornament':
        drawOrnament(ctx, p.size);
        break;
      case 'ghost':
        drawGhost(ctx, p.size);
        break;
      case 'pumpkin':
        drawPumpkin(ctx, p.size);
        break;
      case 'sparkle':
        drawStar(ctx, p.size * 0.55);
        break;
      case 'orb':
      case 'snowdot':
      default:
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
        break;
    }
    ctx.restore();
  };

  const stopLoop = () => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  const tick = () => {
    if (!canvas || activeTheme === 'off' || prefersReducedMotion.matches || document.hidden) {
      rafId = null;
      return;
    }

    const ctx = canvas.getContext('2d');
    const themeCfg = config.themes[activeTheme];
    if (!ctx || !themeCfg) {
      rafId = null;
      return;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      p.life += 1;
      p.x += p.vx;
      p.y += p.vy;
      p.angle += p.spin;

      const pad = p.size * 3 + p.swayAmp;
      if (p.y > height + pad || p.y < -pad || p.x > width + pad || p.x < -pad) {
        particles[i] = createParticle(themeCfg, false);
        if (p.x > width + pad) particles[i].x = -p.size;
        if (p.x < -pad) particles[i].x = width + p.size;
      }

      drawParticle(ctx, particles[i]);
    }

    rafId = window.requestAnimationFrame(tick);
  };

  const startLoop = () => {
    stopLoop();
    if (activeTheme === 'off' || prefersReducedMotion.matches || document.hidden) return;
    buildParticles();
    rafId = window.requestAnimationFrame(tick);
  };

  const applyTheme = (mode, persist = true) => {
    selectedMode = validIds.has(mode) ? mode : 'auto';
    activeTheme = resolveTheme(selectedMode);

    if (persist) {
      try {
        window.localStorage.setItem(config.storageKey, selectedMode);
      } catch {}
    }

    syncUi();
    startLoop();
    window.dispatchEvent(
      new CustomEvent('seasonalchange', {
        detail: { mode: selectedMode, theme: activeTheme },
      })
    );
  };

  const closePopover = () => {
    if (!popover || !trigger) return;
    popover.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
  };

  trigger?.addEventListener('click', (event) => {
    event.stopPropagation();
    if (!popover) return;
    const willOpen = popover.hidden;
    popover.hidden = !willOpen;
    trigger.setAttribute('aria-expanded', String(willOpen));
  });

  optionButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      applyTheme(btn.dataset.seasonalOption || 'auto', true);
      closePopover();
    });
  });

  document.addEventListener('click', (event) => {
    if (!popover || popover.hidden) return;
    if (!event.target.closest('[data-seasonal-control]')) {
      closePopover();
    }
  });

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && popover && !popover.hidden) {
      closePopover();
    }
  });

  window.addEventListener('resize', () => {
    resizeCanvas();
    if (activeTheme !== 'off') {
      buildParticles();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    } else if (activeTheme !== 'off' && !prefersReducedMotion.matches && rafId === null) {
      rafId = window.requestAnimationFrame(tick);
    }
  });

  prefersReducedMotion.addEventListener?.('change', () => {
    startLoop();
  });

  resizeCanvas();
  applyTheme(selectedMode, false);
})();
