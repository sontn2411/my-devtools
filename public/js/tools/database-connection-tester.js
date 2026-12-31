(() => {
  const root = document.querySelector('[data-dbt-root]');
  if (!root) return;

  const form = root.querySelector('[data-dbt-form]');
  const engineTabs = Array.from(root.querySelectorAll('[data-dbt-engine]'));
  const modeTabs = Array.from(root.querySelectorAll('[data-dbt-mode]'));
  const formPanel = root.querySelector('[data-dbt-panel="form"]');
  const uriPanel = root.querySelector('[data-dbt-panel="uri"]');
  const hostInput = root.querySelector('[data-dbt-field="host"]');
  const portInput = root.querySelector('[data-dbt-field="port"]');
  const userInput = root.querySelector('[data-dbt-field="user"]');
  const passwordInput = root.querySelector('[data-dbt-field="password"]');
  const databaseInput = root.querySelector('[data-dbt-field="database"]');
  const sslSelect = root.querySelector('[data-dbt-field="sslMode"]');
  const uriInput = root.querySelector('[data-dbt-field="uri"]');
  const togglePwBtn = root.querySelector('[data-dbt-toggle-pw]');
  const clearBtn = root.querySelector('[data-dbt-clear]');
  const submitBtn = root.querySelector('[data-dbt-submit]');

  const resultBox = root.querySelector('[data-dbt-result]');
  const resultTitle = root.querySelector('[data-dbt-result-title]');
  const resultLatency = root.querySelector('[data-dbt-result-latency]');
  const resultMeta = root.querySelector('[data-dbt-result-meta]');
  const resultDiag = root.querySelector('[data-dbt-result-diag]');
  const diagTitle = root.querySelector('[data-dbt-diag-title]');
  const diagHint = root.querySelector('[data-dbt-diag-hint]');
  const diagRaw = root.querySelector('[data-dbt-diag-raw]');

  let activeEngine = 'mysql';
  let activeMode = 'form';

  const DEFAULT_PORTS = {
    mysql: '3306',
    mssql: '1433',
  };

  const setEngine = (engine) => {
    const prevDefault = DEFAULT_PORTS[activeEngine];
    activeEngine = engine === 'mssql' ? 'mssql' : 'mysql';

    engineTabs.forEach((btn) => {
      const isSelected = btn.dataset.dbtEngine === activeEngine;
      btn.classList.toggle('is-active', isSelected);
      btn.setAttribute('aria-selected', String(isSelected));
    });

    if (portInput && (!portInput.value || portInput.value === prevDefault)) {
      portInput.value = DEFAULT_PORTS[activeEngine];
    }

    if (userInput) {
      userInput.placeholder = activeEngine === 'mssql' ? 'sa' : 'root';
    }
    if (hostInput) {
      hostInput.placeholder =
        activeEngine === 'mssql'
          ? 'sql.example.com'
          : 'gateway01.ap-northeast-1.prod.aws.tidbcloud.com';
    }
    if (uriInput) {
      uriInput.placeholder =
        activeEngine === 'mssql'
          ? 'Server=host,1433;Database=mydb;User Id=sa;Password=...;Encrypt=true;'
          : 'mysql://user:password@host:3306/database?ssl-mode=REQUIRED';
    }
  };

  const setMode = (mode) => {
    activeMode = mode === 'uri' ? 'uri' : 'form';
    modeTabs.forEach((btn) => {
      const isSelected = btn.dataset.dbtMode === activeMode;
      btn.classList.toggle('is-active', isSelected);
      btn.setAttribute('aria-selected', String(isSelected));
    });
    if (formPanel) formPanel.hidden = activeMode !== 'form';
    if (uriPanel) uriPanel.hidden = activeMode !== 'uri';
  };

  const createMetaItem = (label, value) => {
    const item = document.createElement('div');
    item.className = 'dbt-meta-item';
    const labelEl = document.createElement('span');
    labelEl.className = 'dbt-meta-item__label';
    labelEl.textContent = label;
    const valEl = document.createElement('span');
    valEl.className = 'dbt-meta-item__value';
    valEl.textContent = value;
    item.append(labelEl, valEl);
    return item;
  };

  const renderResult = (data) => {
    if (!resultBox) return;
    resultBox.hidden = false;
    resultBox.classList.remove('is-success', 'is-error');
    resultBox.classList.add(data.ok ? 'is-success' : 'is-error');

    const engineLabel = data.engine === 'mssql' ? 'SQL Server' : 'MySQL / TiDB';
    resultTitle.textContent = data.ok
      ? `Kết nối thành công (${engineLabel})`
      : `Kết nối thất bại (${engineLabel})`;
    resultLatency.textContent =
      typeof data.latencyMs === 'number' ? `${data.latencyMs} ms` : '';
    resultLatency.hidden = typeof data.latencyMs !== 'number';

    if (data.ok && data.server) {
      resultDiag.hidden = true;
      resultMeta.hidden = false;
      const items = [
        createMetaItem('Phiên bản', data.server.version || '-'),
        createMetaItem('Cơ sở liệu', data.server.database || '-'),
        createMetaItem('Tài khoản', data.server.user || '-'),
        createMetaItem(
          'SSL / Bảng',
          `${data.server.ssl ? 'Đang bật' : 'Đã tắt'}${
            typeof data.server.tableCount === 'number' ? ` · ${data.server.tableCount} bảng` : ''
          }`
        ),
      ];
      resultMeta.replaceChildren(...items);
      return;
    }

    resultMeta.hidden = true;
    resultMeta.replaceChildren();
    resultDiag.hidden = false;
    diagTitle.textContent = data.diagnosis || data.error || 'Không thể kết nối';
    diagHint.textContent = data.hint || '';
    diagHint.hidden = !data.hint;
    diagRaw.textContent = data.error || '';
    diagRaw.hidden = !data.error || data.error === data.diagnosis;
  };

  engineTabs.forEach((btn) => {
    btn.addEventListener('click', () => setEngine(btn.dataset.dbtEngine));
  });

  modeTabs.forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.dbtMode));
  });

  togglePwBtn?.addEventListener('click', () => {
    if (!passwordInput) return;
    passwordInput.type = passwordInput.type === 'password' ? 'text' : 'password';
  });

  clearBtn?.addEventListener('click', () => {
    form?.reset();
    if (portInput) portInput.value = DEFAULT_PORTS[activeEngine];
    if (sslSelect) sslSelect.value = 'require';
    if (resultBox) resultBox.hidden = true;
  });

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!submitBtn) return;

    const submitText = submitBtn.querySelector('span');
    submitBtn.disabled = true;
    if (submitText) submitText.textContent = 'Đang kiểm tra...';

    const payload =
      activeMode === 'uri'
        ? {
            engine: activeEngine,
            inputMode: 'uri',
            uri: uriInput?.value || '',
          }
        : {
            engine: activeEngine,
            inputMode: 'form',
            host: hostInput?.value || '',
            port: portInput?.value || DEFAULT_PORTS[activeEngine],
            user: userInput?.value || '',
            password: passwordInput?.value || '',
            database: databaseInput?.value || '',
            sslMode: sslSelect?.value || 'require',
          };

    try {
      const res = await fetch('/api/tools/db-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({
        ok: false,
        diagnosis: 'Phản hồi không hợp lệ từ server',
      }));
      renderResult(data);
    } catch {
      renderResult({
        ok: false,
        engine: activeEngine,
        diagnosis: 'Không thể gửi yêu cầu kiểm tra tới server.',
      });
    } finally {
      submitBtn.disabled = false;
      if (submitText) submitText.textContent = 'Kiểm tra kết nối';
    }
  });
})();
