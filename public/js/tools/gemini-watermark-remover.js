import { removeWatermarkFromImage } from '/vendor/gemini-watermark-remover/sdk/browser.js';

const root = document.querySelector('[data-gwr]');

if (root) {
  const dropzone = root.querySelector('[data-gwr-dropzone]');
  const fileInput = root.querySelector('[data-gwr-input]');
  const loadingEl = root.querySelector('[data-gwr-loading]');
  const statusEl = root.querySelector('[data-gwr-status]');
  const resultEl = root.querySelector('[data-gwr-result]');
  const compareEl = root.querySelector('[data-gwr-compare]');
  const originalImg = root.querySelector('[data-gwr-original]');
  const cleanedImg = root.querySelector('[data-gwr-cleaned]');
  const rangeInput = root.querySelector('[data-gwr-range]');
  const modeButtons = Array.from(root.querySelectorAll('[data-gwr-mode]'));
  const formatButtons = Array.from(root.querySelectorAll('[data-gwr-format]'));
  const downloadLink = root.querySelector('[data-gwr-download]');
  const resetButton = root.querySelector('[data-gwr-reset]');

  const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
  const EXT_BY_MIME = {
    'image/png': 'png',
    'image/webp': 'webp',
    'image/jpeg': 'jpg',
  };

  let originalUrl = null;
  let cleanedUrl = null;
  let cleanedCanvas = null;
  let currentBaseName = 'gemini-image';
  let currentMime = 'image/png';

  const nextPaint = () =>
    new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

  const clearStatus = () => {
    statusEl.hidden = true;
    statusEl.replaceChildren();
    statusEl.className = 'gwr-status';
  };

  const setErrorStatus = (message) => {
    statusEl.hidden = false;
    statusEl.className = 'gwr-status gwr-status--error';
    statusEl.textContent = message;
  };

  const setSuccessStatus = (tags) => {
    statusEl.hidden = false;
    statusEl.className = 'gwr-status gwr-status--success';
    statusEl.replaceChildren();

    const lead = document.createElement('span');
    lead.className = 'gwr-status__lead';

    const check = document.createElement('span');
    check.className = 'gwr-status__check';
    check.setAttribute('aria-hidden', 'true');
    check.innerHTML =
      '<svg viewBox="0 0 16 16" fill="none"><path d="M4.2 8.3l2.4 2.4 5.2-5.4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    const label = document.createElement('span');
    label.textContent = 'Watermark removed';
    lead.append(check, label);

    const metaWrap = document.createElement('div');
    metaWrap.className = 'gwr-status__meta';
    tags.forEach((tagText) => {
      const tag = document.createElement('span');
      tag.className = 'gwr-status__tag';
      tag.textContent = tagText;
      metaWrap.appendChild(tag);
    });

    statusEl.append(lead, metaWrap);
  };

  const revokeUrls = () => {
    if (originalUrl) {
      URL.revokeObjectURL(originalUrl);
      originalUrl = null;
    }
    if (cleanedUrl) {
      URL.revokeObjectURL(cleanedUrl);
      cleanedUrl = null;
    }
  };

  const canvasToBlob = (canvas, mimeType) =>
    new Promise((resolve, reject) => {
      const quality = mimeType === 'image/png' ? undefined : 0.94;
      const finish = (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not encode output image.'));
      };

      if (typeof canvas.convertToBlob === 'function') {
        canvas.convertToBlob({ type: mimeType, quality }).then(finish, reject);
        return;
      }

      canvas.toBlob(finish, mimeType, quality);
    });

  const refreshOutputBlob = async () => {
    if (!cleanedCanvas) return;
    downloadLink.classList.add('is-busy');

    try {
      const blob = await canvasToBlob(cleanedCanvas, currentMime);
      if (cleanedUrl) {
        URL.revokeObjectURL(cleanedUrl);
      }
      cleanedUrl = URL.createObjectURL(blob);
      cleanedImg.src = cleanedUrl;

      const ext = EXT_BY_MIME[currentMime] || 'png';
      downloadLink.href = cleanedUrl;
      downloadLink.download = `${currentBaseName}-clean.${ext}`;
    } finally {
      downloadLink.classList.remove('is-busy');
    }
  };

  const loadImageElement = (url) =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not decode image file.'));
      img.src = url;
    });

  const setViewMode = (mode) => {
    compareEl.classList.remove('is-cleaned-only', 'is-original-only');
    if (mode === 'cleaned') compareEl.classList.add('is-cleaned-only');
    if (mode === 'original') compareEl.classList.add('is-original-only');

    modeButtons.forEach((btn) => {
      const active = btn.dataset.gwrMode === mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
  };

  const setFormatMode = async (mimeType) => {
    if (currentMime === mimeType) return;
    currentMime = mimeType;

    formatButtons.forEach((btn) => {
      const active = btn.dataset.gwrFormat === mimeType;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    try {
      await refreshOutputBlob();
    } catch (error) {
      setErrorStatus(error?.message || 'Could not change output format.');
    }
  };

  const handleFile = async (file) => {
    if (!file || !ALLOWED_TYPES.has(file.type)) {
      setErrorStatus('Please choose a valid PNG, JPG, or WebP image.');
      return;
    }

    const base = (file.name || 'gemini-image').replace(/\.[^.]+$/, '');
    currentBaseName = base || 'gemini-image';

    dropzone.hidden = true;
    resultEl.hidden = true;
    clearStatus();
    loadingEl.hidden = false;
    revokeUrls();

    try {
      await nextPaint();
      const start = performance.now();
      originalUrl = URL.createObjectURL(file);
      const img = await loadImageElement(originalUrl);
      const { canvas, meta } = await removeWatermarkFromImage(img);

      cleanedCanvas = canvas;
      originalImg.src = originalUrl;
      await refreshOutputBlob();

      resultEl.hidden = false;
      rangeInput.value = '50';
      compareEl.style.setProperty('--split', '50%');
      setViewMode('compare');

      const elapsedMs = Math.max(1, Math.round(performance.now() - start));
      const tags = [`${img.naturalWidth}×${img.naturalHeight}`];
      if (meta?.size) tags.push(`${meta.size}×${meta.size} mark`);
      tags.push(`${elapsedMs} ms`, '100% Local');
      setSuccessStatus(tags);
    } catch (error) {
      revokeUrls();
      dropzone.hidden = false;
      resultEl.hidden = true;
      setErrorStatus(error?.message || 'Failed to process image.');
    } finally {
      loadingEl.hidden = true;
    }
  };

  fileInput.addEventListener('change', () => {
    const [file] = fileInput.files || [];
    if (file) handleFile(file);
    fileInput.value = '';
  });

  ['dragenter', 'dragover'].forEach((evtName) => {
    dropzone.addEventListener(evtName, (event) => {
      event.preventDefault();
      dropzone.classList.add('is-dragover');
    });
  });

  ['dragleave', 'drop'].forEach((evtName) => {
    dropzone.addEventListener(evtName, (event) => {
      event.preventDefault();
      dropzone.classList.remove('is-dragover');
    });
  });

  dropzone.addEventListener('drop', (event) => {
    const [file] = event.dataTransfer?.files || [];
    if (file) handleFile(file);
  });

  window.addEventListener('paste', (event) => {
    const items = Array.from(event.clipboardData?.items || []);
    const imageItem = items.find((item) => item.type.startsWith('image/'));
    const file = imageItem?.getAsFile();
    if (file) handleFile(file);
  });

  rangeInput.addEventListener('input', () => {
    compareEl.style.setProperty('--split', `${rangeInput.value}%`);
  });

  modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => setViewMode(btn.dataset.gwrMode));
  });

  formatButtons.forEach((btn) => {
    btn.addEventListener('click', () => setFormatMode(btn.dataset.gwrFormat));
  });

  resetButton.addEventListener('click', () => {
    revokeUrls();
    cleanedCanvas = null;
    loadingEl.hidden = true;
    resultEl.hidden = true;
    dropzone.hidden = false;
    clearStatus();
  });
}
