import { removeBackground } from 'https://esm.sh/@imgly/background-removal@1.7.0';

const root = document.querySelector('[data-rbg]');

if (root) {
  const modelBar = root.querySelector('[data-rbg-model-bar]');
  const modelButtons = Array.from(root.querySelectorAll('[data-rbg-model]'));
  const dropzone = root.querySelector('[data-rbg-dropzone]');
  const fileInput = root.querySelector('[data-rbg-input]');
  const loadingEl = root.querySelector('[data-rbg-loading]');
  const loadingTitleEl = root.querySelector('[data-rbg-loading-title]');
  const loadingPercentEl = root.querySelector('[data-rbg-loading-percent]');
  const progressFillEl = root.querySelector('[data-rbg-progress-fill]');
  const statusEl = root.querySelector('[data-rbg-status]');
  const resultEl = root.querySelector('[data-rbg-result]');
  const compareEl = root.querySelector('[data-rbg-compare]');
  const originalImg = root.querySelector('[data-rbg-original]');
  const cutoutImg = root.querySelector('[data-rbg-cutout]');
  const rangeInput = root.querySelector('[data-rbg-range]');
  const modeButtons = Array.from(root.querySelectorAll('[data-rbg-mode]'));
  const formatButtons = Array.from(root.querySelectorAll('[data-rbg-format]'));
  const bgSwatches = Array.from(root.querySelectorAll('[data-rbg-bg]'));
  const bgColorInput = root.querySelector('[data-rbg-bg-color]');
  const bgPickerWrap = bgColorInput?.closest('.rbg-bg-picker');
  const downloadLink = root.querySelector('[data-rbg-download]');
  const resetButton = root.querySelector('[data-rbg-reset]');

  const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
  const EXT_BY_MIME = {
    'image/png': 'png',
    'image/webp': 'webp',
  };

  let currentModel = 'isnet_quint8';
  let currentMime = 'image/png';
  let currentBg = 'transparent';
  let currentBaseName = 'image';
  let originalUrl = null;
  let cutoutSourceUrl = null;
  let outputUrl = null;
  let cutoutImage = null;

  const nextPaint = () =>
    new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

  const clearStatus = () => {
    statusEl.hidden = true;
    statusEl.replaceChildren();
    statusEl.className = 'rbg-status';
  };

  const setErrorStatus = (message) => {
    statusEl.hidden = false;
    statusEl.className = 'rbg-status rbg-status--error';
    statusEl.textContent = message;
  };

  const setSuccessStatus = (tags) => {
    statusEl.hidden = false;
    statusEl.className = 'rbg-status rbg-status--success';
    statusEl.replaceChildren();

    const lead = document.createElement('span');
    lead.className = 'rbg-status__lead';

    const check = document.createElement('span');
    check.className = 'rbg-status__check';
    check.setAttribute('aria-hidden', 'true');
    check.innerHTML =
      '<svg viewBox="0 0 16 16" fill="none"><path d="M4.2 8.3l2.4 2.4 5.2-5.4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    const label = document.createElement('span');
    label.textContent = 'Đã tách nền';
    lead.append(check, label);

    const metaWrap = document.createElement('div');
    metaWrap.className = 'rbg-status__meta';
    tags.forEach((tagText) => {
      const tag = document.createElement('span');
      tag.className = 'rbg-status__tag';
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
    if (cutoutSourceUrl) {
      URL.revokeObjectURL(cutoutSourceUrl);
      cutoutSourceUrl = null;
    }
    if (outputUrl) {
      URL.revokeObjectURL(outputUrl);
      outputUrl = null;
    }
  };

  const loadImageElement = (url) =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not decode image file.'));
      img.src = url;
    });

  const updateProgress = (key, current, total) => {
    const pct = total > 0 ? Math.min(100, Math.max(4, Math.round((current / total) * 100))) : 15;
    const isFetch = typeof key === 'string' && key.startsWith('fetch:');
    loadingTitleEl.textContent = isFetch ? 'Đang tải mô hình AI...' : 'Đang tách nền ảnh...';
    loadingPercentEl.textContent = isFetch
      ? `${pct}% • Lưu đệm mô hình để dùng nhanh hơn cho lần sau`
      : `${pct}% • Đang xử lý trực tiếp trên trình duyệt`;
    progressFillEl.style.width = `${pct}%`;
  };

  const refreshOutputBlob = async () => {
    if (!cutoutImage) return;
    downloadLink.classList.add('is-busy');

    try {
      const canvas = document.createElement('canvas');
      canvas.width = cutoutImage.naturalWidth;
      canvas.height = cutoutImage.naturalHeight;
      const ctx = canvas.getContext('2d');

      if (currentBg !== 'transparent') {
        ctx.fillStyle = currentBg;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(cutoutImage, 0, 0);

      const quality = currentMime === 'image/png' ? undefined : 0.94;
      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob(
          (result) => (result ? resolve(result) : reject(new Error('Could not encode output image.'))),
          currentMime,
          quality
        );
      });

      if (outputUrl) {
        URL.revokeObjectURL(outputUrl);
      }
      outputUrl = URL.createObjectURL(blob);
      cutoutImg.src = outputUrl;

      const ext = EXT_BY_MIME[currentMime] || 'png';
      downloadLink.href = outputUrl;
      downloadLink.download = `${currentBaseName}-nobg.${ext}`;
    } finally {
      downloadLink.classList.remove('is-busy');
    }
  };

  const setViewMode = (mode) => {
    compareEl.classList.remove('is-cutout-only', 'is-original-only');
    if (mode === 'cutout') compareEl.classList.add('is-cutout-only');
    if (mode === 'original') compareEl.classList.add('is-original-only');

    modeButtons.forEach((btn) => {
      const active = btn.dataset.rbgMode === mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
  };

  const setFormatMode = async (mimeType) => {
    if (currentMime === mimeType) return;
    currentMime = mimeType;

    formatButtons.forEach((btn) => {
      const active = btn.dataset.rbgFormat === mimeType;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    try {
      await refreshOutputBlob();
    } catch (error) {
      setErrorStatus(error?.message || 'Could not change output format.');
    }
  };

  const setBackground = async (colorValue, isCustom = false) => {
    currentBg = colorValue;

    bgSwatches.forEach((btn) => {
      const active = !isCustom && btn.dataset.rbgBg === colorValue;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    if (bgPickerWrap) {
      bgPickerWrap.classList.toggle('is-active', isCustom);
    }

    try {
      await refreshOutputBlob();
    } catch (error) {
      setErrorStatus(error?.message || 'Không thể cập nhật màu nền.');
    }
  };

  const handleFile = async (file) => {
    if (!file || !ALLOWED_TYPES.has(file.type)) {
      setErrorStatus('Vui lòng chọn tệp ảnh PNG, JPG hoặc WebP hợp lệ.');
      return;
    }

    const base = (file.name || 'image').replace(/\.[^.]+$/, '');
    currentBaseName = base || 'image';

    modelBar.hidden = true;
    dropzone.hidden = true;
    resultEl.hidden = true;
    clearStatus();
    loadingTitleEl.textContent = 'Đang chuẩn bị mô hình AI...';
    loadingPercentEl.textContent = '0% • Lần đầu sẽ tải và lưu đệm mô hình trên trình duyệt';
    progressFillEl.style.width = '8%';
    loadingEl.hidden = false;
    revokeUrls();
    cutoutImage = null;

    try {
      await nextPaint();
      const start = performance.now();

      originalUrl = URL.createObjectURL(file);
      const resultBlob = await removeBackground(file, {
        model: currentModel,
        progress: updateProgress,
      });

      cutoutSourceUrl = URL.createObjectURL(resultBlob);
      cutoutImage = await loadImageElement(cutoutSourceUrl);
      originalImg.src = originalUrl;
      await refreshOutputBlob();

      resultEl.hidden = false;
      rangeInput.value = '50';
      compareEl.style.setProperty('--split', '50%');
      setViewMode('compare');

      const elapsedMs = Math.max(1, Math.round(performance.now() - start));
      const modelLabel = currentModel === 'isnet_fp16' ? 'Chất lượng cao' : 'Nhanh';
      setSuccessStatus([
        `${cutoutImage.naturalWidth}×${cutoutImage.naturalHeight}`,
        modelLabel,
        `${elapsedMs} ms`,
        'Xử lý tại máy',
      ]);
    } catch (error) {
      revokeUrls();
      cutoutImage = null;
      modelBar.hidden = false;
      dropzone.hidden = false;
      resultEl.hidden = true;
      setErrorStatus(error?.message || 'Không thể tách nền ảnh.');
    } finally {
      loadingEl.hidden = true;
    }
  };

  modelButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      currentModel = btn.dataset.rbgModel || 'isnet_quint8';
      modelButtons.forEach((item) => {
        const active = item === btn;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-pressed', String(active));
      });
    });
  });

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
    btn.addEventListener('click', () => setViewMode(btn.dataset.rbgMode));
  });

  formatButtons.forEach((btn) => {
    btn.addEventListener('click', () => setFormatMode(btn.dataset.rbgFormat));
  });

  bgSwatches.forEach((btn) => {
    btn.addEventListener('click', () => setBackground(btn.dataset.rbgBg, false));
  });

  bgColorInput?.addEventListener('input', () => {
    setBackground(bgColorInput.value, true);
  });

  resetButton.addEventListener('click', () => {
    revokeUrls();
    cutoutImage = null;
    loadingEl.hidden = true;
    resultEl.hidden = true;
    modelBar.hidden = false;
    dropzone.hidden = false;
    clearStatus();
  });
}
