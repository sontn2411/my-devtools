(() => {
  const swiperEl = document.querySelector('[data-featured-swiper]');
  const controls = document.querySelector('[data-featured-controls]');
  const prevBtn = document.querySelector('[data-featured-prev]');
  const nextBtn = document.querySelector('[data-featured-next]');
  if (!swiperEl || !prevBtn || !nextBtn || typeof window.Swiper !== 'function') return;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const syncControlsVisibility = (swiper) => {
    if (controls) {
      controls.hidden = Boolean(swiper.isLocked);
    }
  };

  new window.Swiper(swiperEl, {
    slidesPerView: 1,
    spaceBetween: 24,
    speed: prefersReducedMotion ? 0 : 450,
    grabCursor: true,
    watchOverflow: true,
    keyboard: {
      enabled: true,
    },
    navigation: {
      prevEl: prevBtn,
      nextEl: nextBtn,
    },
    breakpoints: {
      900: {
        slidesPerView: 2,
      },
    },
    on: {
      afterInit: syncControlsVisibility,
      lock: syncControlsVisibility,
      unlock: syncControlsVisibility,
      resize: syncControlsVisibility,
    },
  });
})();
