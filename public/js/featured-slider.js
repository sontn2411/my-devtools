(() => {
  const track = document.querySelector('[data-featured-track]');
  const controls = document.querySelector('[data-featured-controls]');
  const prevBtn = document.querySelector('[data-featured-prev]');
  const nextBtn = document.querySelector('[data-featured-next]');
  if (!track || !prevBtn || !nextBtn) return;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const getStep = () => {
    const firstCard = track.querySelector('.featured-card');
    if (!firstCard) return 360;
    const style = window.getComputedStyle(track);
    const gap = parseFloat(style.columnGap || style.gap) || 24;
    return firstCard.offsetWidth + gap;
  };

  const updateButtons = () => {
    const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    if (controls) {
      controls.hidden = maxScroll <= 2;
    }
    prevBtn.disabled = track.scrollLeft <= 2;
    nextBtn.disabled = track.scrollLeft >= maxScroll - 2;
  };

  const scrollByStep = (direction) => {
    track.scrollBy({
      left: direction * getStep(),
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  };

  prevBtn.addEventListener('click', () => scrollByStep(-1));
  nextBtn.addEventListener('click', () => scrollByStep(1));
  track.addEventListener('scroll', updateButtons, { passive: true });
  window.addEventListener('resize', updateButtons);

  let isDown = false;
  let startX = 0;
  let scrollStart = 0;
  let moved = false;

  track.addEventListener('mousedown', (event) => {
    if (event.button !== 0 || event.target.closest('a, button')) return;
    isDown = true;
    moved = false;
    startX = event.pageX;
    scrollStart = track.scrollLeft;
    track.classList.add('is-dragging');
  });

  window.addEventListener('mousemove', (event) => {
    if (!isDown) return;
    const delta = event.pageX - startX;
    if (Math.abs(delta) > 4) moved = true;
    track.scrollLeft = scrollStart - delta;
  });

  window.addEventListener('mouseup', () => {
    if (!isDown) return;
    isDown = false;
    track.classList.remove('is-dragging');
  });

  track.addEventListener('click', (event) => {
    if (moved) {
      event.preventDefault();
      moved = false;
    }
  });

  updateButtons();
})();
