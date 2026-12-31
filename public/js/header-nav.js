(() => {
  const LOADER_STORAGE_KEY = 'pageLoaderStart';
  const MIN_LOADER_MS = 500;
  const loader = document.querySelector('[data-page-loader]');
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let hideTimer = null;

  const showLoader = () => {
    if (hideTimer) {
      window.clearTimeout(hideTimer);
      hideTimer = null;
    }
    if (loader) loader.classList.add('is-visible');
  };

  const hideLoader = () => {
    if (hideTimer) {
      window.clearTimeout(hideTimer);
      hideTimer = null;
    }
    if (loader) loader.classList.remove('is-visible');
  };

  const finishPageLoad = () => {
    const rawStart = sessionStorage.getItem(LOADER_STORAGE_KEY);
    sessionStorage.removeItem(LOADER_STORAGE_KEY);

    if (!loader || !rawStart || prefersReducedMotion) {
      hideLoader();
      return;
    }

    const start = Number(rawStart);
    const elapsed = Number.isFinite(start) ? Date.now() - start : MIN_LOADER_MS;
    const remaining = Math.max(0, Math.min(MIN_LOADER_MS, MIN_LOADER_MS - elapsed));

    if (remaining === 0) {
      hideLoader();
      return;
    }

    showLoader();
    hideTimer = window.setTimeout(hideLoader, remaining);
  };

  finishPageLoad();

  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      sessionStorage.removeItem(LOADER_STORAGE_KEY);
      hideLoader();
    }
  });

  document.addEventListener('click', (event) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    const link = event.target.closest('a[href]');
    if (!link) return;

    if (
      link.hasAttribute('download') ||
      (link.target && link.target !== '_self')
    ) {
      return;
    }

    const rawHref = link.getAttribute('href') || '';
    if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) {
      return;
    }

    let url;
    try {
      url = new URL(link.href, window.location.href);
    } catch {
      return;
    }

    if (url.origin !== window.location.origin) return;
    if (url.pathname === window.location.pathname && url.search === window.location.search) {
      return;
    }

    try {
      sessionStorage.setItem(LOADER_STORAGE_KEY, String(Date.now()));
    } catch {}
    showLoader();
  });

  const header = document.querySelector('.site-header');
  if (header) {
    const updateScrolled = () => {
      header.classList.toggle('is-scrolled', window.scrollY > 24);
    };
    updateScrolled();
    window.addEventListener('scroll', updateScrolled, { passive: true });
  }

  const nav = document.querySelector('.site-header__nav');
  const indicator = document.querySelector('.site-header__indicator');
  if (!nav || !indicator) return;

  const links = Array.from(nav.querySelectorAll('.site-header__link'));
  const STORAGE_KEY = 'navIndicatorPrev';

  const setIndicator = (el, animate) => {
    if (!el) return;
    if (!animate) {
      indicator.style.transition = 'none';
    }
    indicator.style.width = `${el.offsetWidth}px`;
    indicator.style.transform = `translateX(${el.offsetLeft}px)`;
    indicator.style.opacity = '1';
    if (!animate) {
      indicator.getBoundingClientRect();
      indicator.style.transition = '';
    }
  };

  nav.classList.add('has-indicator');
  const activeLink = nav.querySelector('.site-header__link.is-active') || links[0];

  const prevRaw = sessionStorage.getItem(STORAGE_KEY);
  sessionStorage.removeItem(STORAGE_KEY);

  if (prevRaw && !prefersReducedMotion && activeLink) {
    try {
      const prev = JSON.parse(prevRaw);
      if (typeof prev.left === 'number' && typeof prev.width === 'number') {
        indicator.style.transition = 'none';
        indicator.style.width = `${prev.width}px`;
        indicator.style.transform = `translateX(${prev.left}px)`;
        indicator.style.opacity = '1';
        indicator.getBoundingClientRect();
        indicator.style.transition = '';
        requestAnimationFrame(() => setIndicator(activeLink, true));
      } else {
        setIndicator(activeLink, false);
      }
    } catch {
      setIndicator(activeLink, false);
    }
  } else {
    setIndicator(activeLink, false);
  }

  links.forEach((link) => {
    link.addEventListener('click', (event) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        link.classList.contains('is-active') ||
        prefersReducedMotion
      ) {
        return;
      }

      const currentActive = nav.querySelector('.site-header__link.is-active');
      if (currentActive) {
        sessionStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            left: currentActive.offsetLeft,
            width: currentActive.offsetWidth,
          })
        );
      }
    });
  });

  window.addEventListener('resize', () => {
    const current = nav.querySelector('.site-header__link.is-active') || links[0];
    setIndicator(current, false);
  });
})();
