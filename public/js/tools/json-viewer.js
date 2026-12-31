(() => {
  const root = document.querySelector('[data-jv-root]');
  if (!root) return;

  const dropzone = root.querySelector('[data-jv-dropzone]');
  const gutterEl = root.querySelector('[data-jv-gutter]');
  const inputEl = root.querySelector('[data-jv-input]');
  const formatBtn = root.querySelector('[data-jv-format]');
  const minifyBtn = root.querySelector('[data-jv-minify]');
  const copyInputBtn = root.querySelector('[data-jv-copy-input]');
  const sampleBtn = root.querySelector('[data-jv-sample]');
  const clearBtn = root.querySelector('[data-jv-clear]');
  const parseBtn = root.querySelector('[data-jv-parse]');
  const errorEl = root.querySelector('[data-jv-error]');
  const errorLocEl = root.querySelector('[data-jv-error-loc]');
  const errorHintEl = root.querySelector('[data-jv-error-hint]');
  const errorSnippetEl = root.querySelector('[data-jv-error-snippet]');
  const errorRawEl = root.querySelector('[data-jv-error-raw]');
  const jumpErrorBtn = root.querySelector('[data-jv-jump-error]');
  const autofixBtn = root.querySelector('[data-jv-autofix]');

  const statsEl = root.querySelector('[data-jv-stats]');
  const statSizeEl = root.querySelector('[data-jv-stat-size]');
  const statDepthEl = root.querySelector('[data-jv-stat-depth]');
  const statNodesEl = root.querySelector('[data-jv-stat-nodes]');
  const statUnescapedEl = root.querySelector('[data-jv-stat-unescaped]');

  const viewerEl = root.querySelector('[data-jv-viewer]');
  const modeBtns = Array.from(root.querySelectorAll('[data-jv-mode]'));
  const searchBarEl = root.querySelector('[data-jv-search-bar]');
  const searchInput = root.querySelector('[data-jv-search]');
  const searchCountEl = root.querySelector('[data-jv-search-count]');
  const expandAllBtn = root.querySelector('[data-jv-expand-all]');
  const collapseAllBtn = root.querySelector('[data-jv-collapse-all]');
  const treeEl = root.querySelector('[data-jv-tree]');
  const consoleEl = root.querySelector('[data-jv-console]');
  const modalEl = root.querySelector('[data-jv-modal]');
  const modalCloseEls = modalEl ? Array.from(modalEl.querySelectorAll('[data-jv-modal-close]')) : [];

  if (modalEl && modalEl.parentElement !== document.body) {
    document.body.appendChild(modalEl);
  }

  let parsedData = null;
  let hasParsed = false;
  let activeMode = 'tree';
  let isModalOpen = false;
  let lastErrorIndex = null;
  let lastLineCount = 0;
  let lastErrorLine = null;

  const SAMPLE_JSON = {
    status: 'success',
    requestId: 'req_9f2a18c4',
    pagination: { page: 1, limit: 20, total: 2 },
    data: {
      user: {
        id: 1024,
        name: 'Nguyen Minh',
        roles: ['admin', 'developer'],
        verified: true,
        profile: { theme: 'lavender', timezone: 'Asia/Ho_Chi_Minh' },
      },
      orders: [
        { orderId: 'ORD-001', amount: 450000, paid: true, note: null },
        { orderId: 'ORD-002', amount: 129000, paid: false, tags: ['urgent', 'api'] },
      ],
    },
  };

  const smartParseJson = (rawText) => {
    const trimmed = rawText.trim();
    if (!trimmed) {
      throw new Error('Vui lòng dán chuỗi JSON trước khi phân tích.');
    }

    let current = JSON.parse(trimmed);
    let unescaped = false;

    for (let i = 0; i < 3; i += 1) {
      if (typeof current !== 'string') break;
      const inner = current.trim();
      if (!inner || (inner[0] !== '{' && inner[0] !== '[' && inner[0] !== '"')) break;
      try {
        current = JSON.parse(inner);
        unescaped = true;
      } catch {
        break;
      }
    }

    return { value: current, unescaped };
  };

  const analyzeJson = (val) => {
    let maxDepth = 0;
    let nodeCount = 0;

    const walk = (item, depth) => {
      nodeCount += 1;
      if (depth > maxDepth) maxDepth = depth;
      if (item && typeof item === 'object') {
        const values = Array.isArray(item) ? item : Object.values(item);
        for (const child of values) {
          walk(child, depth + 1);
        }
      }
    };

    walk(val, 0);
    return { maxDepth, nodeCount };
  };

  const formatPath = (parentPath, key, isArrayItem) => {
    if (isArrayItem) {
      return `${parentPath}[${key}]`;
    }
    if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(String(key))) {
      return parentPath ? `${parentPath}.${key}` : String(key);
    }
    const escaped = String(key).replace(/"/g, '\\"');
    return `${parentPath}["${escaped}"]`;
  };

  const copyText = async (text, button, doneLabel = 'Đã chép!') => {
    try {
      await navigator.clipboard.writeText(text);
      const prev = button.textContent;
      button.textContent = doneLabel;
      window.setTimeout(() => {
        button.textContent = prev;
      }, 1200);
    } catch {
      button.textContent = 'Lỗi';
    }
  };

  const buildNode = (key, value, path, depth, isArrayItem, searchTerm) => {
    const isObject = value !== null && typeof value === 'object';
    const isArray = Array.isArray(value);
    const node = document.createElement('div');
    node.className = 'jv-node';
    node.dataset.depth = String(depth);

    const row = document.createElement('div');
    row.className = 'jv-row';

    let childrenWrap = null;
    let toggleBtn = null;

    if (isObject) {
      toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'jv-toggle';
      toggleBtn.textContent = '▾';
      toggleBtn.setAttribute('aria-label', 'Thu gọn / mở rộng');
      row.appendChild(toggleBtn);
    } else {
      const spacer = document.createElement('span');
      spacer.className = 'jv-spacer';
      row.appendChild(spacer);
    }

    if (key !== null) {
      const keyEl = document.createElement('span');
      keyEl.className = 'jv-key';
      keyEl.textContent = isArrayItem ? `[${key}]` : `"${key}"`;
      const colonEl = document.createElement('span');
      colonEl.className = 'jv-colon';
      colonEl.textContent = ':';
      row.append(keyEl, colonEl);
    }

    let ownMatch = false;
    if (searchTerm && key !== null && String(key).toLowerCase().includes(searchTerm)) {
      ownMatch = true;
    }

    if (isObject) {
      const entries = isArray ? value.map((v, i) => [i, v]) : Object.entries(value);
      const openBrace = document.createElement('span');
      openBrace.className = 'jv-brace';
      openBrace.textContent = isArray ? '[' : '{';

      const badge = document.createElement('span');
      badge.className = 'jv-badge';
      badge.textContent = isArray ? `${entries.length} mục` : `${entries.length} khóa`;

      const closeInline = document.createElement('span');
      closeInline.className = 'jv-brace';
      closeInline.textContent = isArray ? ']' : '}';
      closeInline.hidden = true;

      row.append(openBrace, badge, closeInline);

      childrenWrap = document.createElement('div');
      childrenWrap.className = 'jv-children';

      let hasDescendantMatch = false;
      let childMatchCount = 0;

      for (const [childKey, childVal] of entries) {
        const childPath = formatPath(path, childKey, isArray);
        const childBuilt = buildNode(childKey, childVal, childPath, depth + 1, isArray, searchTerm);
        childrenWrap.appendChild(childBuilt.el);
        if (childBuilt.hasMatch) {
          hasDescendantMatch = true;
          childMatchCount += childBuilt.matchCount;
        }
      }

      const closingRow = document.createElement('div');
      closingRow.className = 'jv-row';
      const closingSpacer = document.createElement('span');
      closingSpacer.className = 'jv-spacer';
      const closingBrace = document.createElement('span');
      closingBrace.className = 'jv-brace';
      closingBrace.textContent = isArray ? ']' : '}';
      closingRow.append(closingSpacer, closingBrace);
      childrenWrap.appendChild(closingRow);

      const setCollapsed = (collapsed) => {
        childrenWrap.hidden = collapsed;
        closeInline.hidden = !collapsed;
        toggleBtn.classList.toggle('is-collapsed', collapsed);
      };

      const defaultCollapsed = searchTerm ? !hasDescendantMatch : depth >= 2;
      setCollapsed(defaultCollapsed);

      toggleBtn.addEventListener('click', () => {
        setCollapsed(!childrenWrap.hidden);
      });

      node._setCollapsed = setCollapsed;
      node.append(row, childrenWrap);

      if (ownMatch) row.classList.add('is-match');
      const totalMatches = (ownMatch ? 1 : 0) + childMatchCount;

      const actions = document.createElement('div');
      actions.className = 'jv-row-actions';
      if (path) {
        const pathBtn = document.createElement('button');
        pathBtn.type = 'button';
        pathBtn.className = 'jv-row-btn';
        pathBtn.textContent = 'Path';
        pathBtn.addEventListener('click', () => copyText(path, pathBtn, 'OK'));
        actions.appendChild(pathBtn);
      }
      const valBtn = document.createElement('button');
      valBtn.type = 'button';
      valBtn.className = 'jv-row-btn';
      valBtn.textContent = 'Copy';
      valBtn.addEventListener('click', () => copyText(JSON.stringify(value, null, 2), valBtn, 'OK'));
      actions.appendChild(valBtn);
      row.appendChild(actions);

      return { el: node, hasMatch: ownMatch || hasDescendantMatch, matchCount: totalMatches };
    }

    const valEl = document.createElement('span');
    let rawValText = '';
    if (value === null) {
      valEl.className = 'jv-val--null';
      valEl.textContent = 'null';
      rawValText = 'null';
    } else if (typeof value === 'string') {
      valEl.className = 'jv-val--string';
      valEl.textContent = `"${value}"`;
      rawValText = value;
    } else if (typeof value === 'number') {
      valEl.className = 'jv-val--number';
      valEl.textContent = String(value);
      rawValText = String(value);
    } else if (typeof value === 'boolean') {
      valEl.className = 'jv-val--boolean';
      valEl.textContent = String(value);
      rawValText = String(value);
    }

    if (searchTerm && rawValText.toLowerCase().includes(searchTerm)) {
      ownMatch = true;
    }
    if (ownMatch) {
      row.classList.add('is-match');
    }

    const actions = document.createElement('div');
    actions.className = 'jv-row-actions';
    if (path) {
      const pathBtn = document.createElement('button');
      pathBtn.type = 'button';
      pathBtn.className = 'jv-row-btn';
      pathBtn.textContent = 'Path';
      pathBtn.addEventListener('click', () => copyText(path, pathBtn, 'OK'));
      actions.appendChild(pathBtn);
    }
    const copyValBtn = document.createElement('button');
    copyValBtn.type = 'button';
    copyValBtn.className = 'jv-row-btn';
    copyValBtn.textContent = 'Copy';
    copyValBtn.addEventListener('click', () => copyText(rawValText, copyValBtn, 'OK'));
    actions.appendChild(copyValBtn);

    row.append(valEl, actions);
    node.appendChild(row);
    return { el: node, hasMatch: ownMatch, matchCount: ownMatch ? 1 : 0 };
  };

  const formatConsoleInlineValue = (val) => {
    if (val === null) return 'null';
    if (typeof val === 'string') {
      const short = val.length > 36 ? `${val.slice(0, 36)}…` : val;
      return `'${short}'`;
    }
    if (typeof val === 'number' || typeof val === 'boolean') return String(val);
    if (Array.isArray(val)) return `Array(${val.length})`;
    return '{…}';
  };

  const buildConsolePreview = (value) => {
    if (Array.isArray(value)) {
      const shown = value.slice(0, 4).map((item) => formatConsoleInlineValue(item));
      if (value.length > 4) shown.push('…');
      return `(${value.length}) [${shown.join(', ')}]`;
    }

    const entries = Object.entries(value);
    const shown = entries.slice(0, 4).map(([k, v]) => `${k}: ${formatConsoleInlineValue(v)}`);
    if (entries.length > 4) shown.push('…');
    return `{${shown.join(', ')}}`;
  };

  const buildConsoleNode = (key, value, path, depth, isArrayItem, searchTerm) => {
    const isObject = value !== null && typeof value === 'object';
    const isArray = Array.isArray(value);
    const node = document.createElement('div');
    node.className = 'jv-console__node';
    node.dataset.depth = String(depth);

    const row = document.createElement('div');
    row.className = `jv-console__row${isObject ? ' jv-console__row--branch' : ''}`;

    let ownMatch = false;
    if (searchTerm && key !== null && String(key).toLowerCase().includes(searchTerm)) {
      ownMatch = true;
    }

    if (isObject) {
      const arrow = document.createElement('span');
      arrow.className = 'jv-console__arrow';
      arrow.textContent = '▾';
      row.appendChild(arrow);

      if (key !== null) {
        const keyEl = document.createElement('span');
        keyEl.className = 'jv-console__key';
        keyEl.textContent = String(key);
        const colon = document.createElement('span');
        colon.className = 'jv-console__colon';
        colon.textContent = ':';
        row.append(keyEl, colon);
      }

      const preview = document.createElement('span');
      preview.className = 'jv-console__preview';
      preview.textContent = buildConsolePreview(value);
      row.appendChild(preview);

      const actions = document.createElement('div');
      actions.className = 'jv-row-actions';
      if (path) {
        const pathBtn = document.createElement('button');
        pathBtn.type = 'button';
        pathBtn.className = 'jv-row-btn';
        pathBtn.textContent = 'Path';
        pathBtn.addEventListener('click', (event) => {
          event.stopPropagation();
          copyText(path, pathBtn, 'OK');
        });
        actions.appendChild(pathBtn);
      }
      const copyBranchBtn = document.createElement('button');
      copyBranchBtn.type = 'button';
      copyBranchBtn.className = 'jv-row-btn';
      copyBranchBtn.textContent = 'Copy';
      copyBranchBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        copyText(JSON.stringify(value, null, 2), copyBranchBtn, 'OK');
      });
      actions.appendChild(copyBranchBtn);
      row.appendChild(actions);

      const childrenWrap = document.createElement('div');
      childrenWrap.className = 'jv-console__children';

      const entries = isArray ? value.map((v, i) => [i, v]) : Object.entries(value);
      let hasDescendantMatch = false;
      let childMatchCount = 0;

      for (const [childKey, childVal] of entries) {
        const childPath = formatPath(path, childKey, isArray);
        const childBuilt = buildConsoleNode(childKey, childVal, childPath, depth + 1, isArray, searchTerm);
        childrenWrap.appendChild(childBuilt.el);
        if (childBuilt.hasMatch) {
          hasDescendantMatch = true;
          childMatchCount += childBuilt.matchCount;
        }
      }

      if (isArray) {
        const lenRow = document.createElement('div');
        lenRow.className = 'jv-console__row';
        const lenSpacer = document.createElement('span');
        lenSpacer.className = 'jv-console__spacer';
        const lenKey = document.createElement('span');
        lenKey.className = 'jv-console__key jv-console__key--muted';
        lenKey.textContent = 'length';
        const lenColon = document.createElement('span');
        lenColon.className = 'jv-console__colon';
        lenColon.textContent = ':';
        const lenVal = document.createElement('span');
        lenVal.className = 'jv-console__num';
        lenVal.textContent = String(value.length);
        lenRow.append(lenSpacer, lenKey, lenColon, lenVal);
        childrenWrap.appendChild(lenRow);
      }

      const setCollapsed = (collapsed) => {
        childrenWrap.hidden = collapsed;
        arrow.classList.toggle('is-collapsed', collapsed);
      };

      const defaultCollapsed = searchTerm ? !hasDescendantMatch : depth >= 1;
      setCollapsed(defaultCollapsed);

      row.addEventListener('click', () => {
        setCollapsed(!childrenWrap.hidden);
      });

      if (ownMatch) row.classList.add('is-match');
      node._setCollapsed = setCollapsed;
      node.append(row, childrenWrap);

      return {
        el: node,
        hasMatch: ownMatch || hasDescendantMatch,
        matchCount: (ownMatch ? 1 : 0) + childMatchCount,
      };
    }

    const spacer = document.createElement('span');
    spacer.className = 'jv-console__spacer';
    row.appendChild(spacer);

    if (key !== null) {
      const keyEl = document.createElement('span');
      keyEl.className = 'jv-console__key';
      keyEl.textContent = String(key);
      const colon = document.createElement('span');
      colon.className = 'jv-console__colon';
      colon.textContent = ':';
      row.append(keyEl, colon);
    }

    const valEl = document.createElement('span');
    let rawValText = '';
    if (value === null) {
      valEl.className = 'jv-console__null';
      valEl.textContent = 'null';
      rawValText = 'null';
    } else if (typeof value === 'string') {
      valEl.className = 'jv-console__str';
      valEl.textContent = `'${value}'`;
      rawValText = value;
    } else if (typeof value === 'number') {
      valEl.className = 'jv-console__num';
      valEl.textContent = String(value);
      rawValText = String(value);
    } else if (typeof value === 'boolean') {
      valEl.className = 'jv-console__bool';
      valEl.textContent = String(value);
      rawValText = String(value);
    }

    if (searchTerm && rawValText.toLowerCase().includes(searchTerm)) {
      ownMatch = true;
    }
    if (ownMatch) row.classList.add('is-match');

    const actions = document.createElement('div');
    actions.className = 'jv-row-actions';
    if (path) {
      const pathBtn = document.createElement('button');
      pathBtn.type = 'button';
      pathBtn.className = 'jv-row-btn';
      pathBtn.textContent = 'Path';
      pathBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        copyText(path, pathBtn, 'OK');
      });
      actions.appendChild(pathBtn);
    }
    const copyValBtn = document.createElement('button');
    copyValBtn.type = 'button';
    copyValBtn.className = 'jv-row-btn';
    copyValBtn.textContent = 'Copy';
    copyValBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      copyText(rawValText, copyValBtn, 'OK');
    });
    actions.appendChild(copyValBtn);

    row.append(valEl, actions);
    node.appendChild(row);
    return { el: node, hasMatch: ownMatch, matchCount: ownMatch ? 1 : 0 };
  };

  const renderConsole = () => {
    if (!hasParsed || !consoleEl) return;
    const term = (searchInput?.value || '').trim().toLowerCase();
    const built = buildConsoleNode(null, parsedData, '', 0, false, term);
    consoleEl.replaceChildren(built.el);

    if (term) {
      searchCountEl.hidden = false;
      searchCountEl.textContent = `${built.matchCount} kết quả`;
    } else {
      searchCountEl.hidden = true;
      searchCountEl.textContent = '';
    }
  };

  const renderTree = () => {
    if (!hasParsed) return;
    const term = (searchInput?.value || '').trim().toLowerCase();
    const built = buildNode(null, parsedData, '', 0, false, term);
    treeEl.replaceChildren(built.el);

    if (term) {
      searchCountEl.hidden = false;
      searchCountEl.textContent = `${built.matchCount} kết quả`;
    } else {
      searchCountEl.hidden = true;
      searchCountEl.textContent = '';
    }
  };

  const renderView = () => {
    if (!hasParsed) return;
    const isTree = activeMode === 'tree';
    treeEl.hidden = !isTree;
    consoleEl.hidden = isTree;
    searchBarEl.hidden = false;

    if (isTree) {
      renderTree();
    } else {
      renderConsole();
    }
  };

  const setModalOpen = (next) => {
    if (!modalEl) return;
    isModalOpen = Boolean(next);
    modalEl.hidden = !isModalOpen;
    document.documentElement.style.overflow = isModalOpen ? 'hidden' : '';
    if (isModalOpen) {
      window.__lenis?.stop?.();
    } else {
      window.__lenis?.start?.();
    }
  };

  const getJsonErrorDetails = (rawText, err) => {
    const message = String(err?.message || 'Lỗi cú pháp JSON.');
    let index = null;
    let line = null;
    let column = null;

    const lineColMatch = message.match(/line\s+(\d+)\s+column\s+(\d+)/i);
    const posMatch = message.match(/position\s+(\d+)/i);

    if (lineColMatch) {
      line = Number(lineColMatch[1]);
      column = Number(lineColMatch[2]);
      const lines = rawText.split('\n');
      let acc = 0;
      for (let i = 0; i < line - 1 && i < lines.length; i += 1) {
        acc += lines[i].length + 1;
      }
      index = Math.min(rawText.length, acc + Math.max(0, column - 1));
    } else if (posMatch) {
      index = Math.min(rawText.length, Number(posMatch[1]));
      const before = rawText.slice(0, index);
      const lines = before.split('\n');
      line = lines.length;
      column = lines[lines.length - 1].length + 1;
    }

    let snippet = '';
    if (index !== null && rawText.length > 0) {
      const lineStart = rawText.lastIndexOf('\n', Math.max(0, index - 1)) + 1;
      const rawLineEnd = rawText.indexOf('\n', index);
      const lineEnd = rawLineEnd === -1 ? rawText.length : rawLineEnd;
      const fullLine = rawText.slice(lineStart, lineEnd);
      const colInLine = Math.max(0, index - lineStart);
      const viewStart = Math.max(0, colInLine - 36);
      const viewEnd = Math.min(fullLine.length, colInLine + 44);
      const slice = fullLine.slice(viewStart, viewEnd);
      const prefix = viewStart > 0 ? '…' : '';
      const suffix = viewEnd < fullLine.length ? '…' : '';
      const caretOffset = prefix.length + (colInLine - viewStart);
      snippet = `${prefix}${slice}${suffix}\n${' '.repeat(caretOffset)}^`;
    }

    let hint = 'Kiểm tra dấu phẩy, ngoặc đóng hoặc dấu ngoặc kép quanh vị trí báo lỗi.';
    const lower = message.toLowerCase();
    if (!rawText.trim()) {
      hint = 'Ô nhập đang trống. Hãy dán chuỗi JSON hoặc bấm "Dữ liệu mẫu".';
    } else if (lower.includes('unexpected end')) {
      hint = 'Chuỗi JSON bị cắt cụt hoặc thiếu dấu ngoặc đóng } / ].';
    } else if (/,\s*[\}\]]/.test(rawText)) {
      hint = 'Có dấu phẩy thừa ngay trước dấu đóng } hoặc ]. Hãy xóa hoặc bấm "Thử tự sửa".';
    } else if (lower.includes("'") || /[{,]\s*'/.test(rawText) || /:\s*'/.test(rawText)) {
      hint = 'JSON chuẩn bắt buộc dùng ngoặc kép (") thay cho nháy đơn (\'). Có thể bấm "Thử tự sửa".';
    } else if (/expected property name|unexpected token/i.test(message)) {
      hint = 'Tên khóa (key) có thể chưa được bọc ngoặc kép (") hoặc bị thừa/thiếu dấu phẩy.';
    }

    return { message, index, line, column, snippet, hint };
  };

  const repairLooseJson = (rawText) => {
    let input = rawText
      .replace(/^\uFEFF/, '')
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2018\u2019]/g, "'")
      .trim();

    if (!input) return input;

    // Strip // and /* */ comments outside string literals
    let stripped = '';
    let inStr = false;
    let strQuote = '';
    for (let i = 0; i < input.length; i += 1) {
      const ch = input[i];
      const next = input[i + 1];
      if (inStr) {
        stripped += ch;
        if (ch === '\\' && i + 1 < input.length) {
          stripped += next;
          i += 1;
        } else if (ch === strQuote) {
          inStr = false;
        }
        continue;
      }
      if (ch === '"' || ch === "'") {
        inStr = true;
        strQuote = ch;
        stripped += ch;
      } else if (ch === '/' && next === '/') {
        while (i < input.length && input[i] !== '\n') i += 1;
        stripped += '\n';
      } else if (ch === '/' && next === '*') {
        i += 2;
        while (i < input.length && !(input[i] === '*' && input[i + 1] === '/')) i += 1;
        i += 1;
      } else {
        stripped += ch;
      }
    }

    // Convert single-quoted strings to double-quoted strings outside double-quoted strings
    let normalizedQuotes = '';
    let inDouble = false;
    for (let i = 0; i < stripped.length; i += 1) {
      const ch = stripped[i];
      if (inDouble) {
        normalizedQuotes += ch;
        if (ch === '\\' && i + 1 < stripped.length) {
          normalizedQuotes += stripped[i + 1];
          i += 1;
        } else if (ch === '"') {
          inDouble = false;
        }
        continue;
      }
      if (ch === '"') {
        inDouble = true;
        normalizedQuotes += ch;
      } else if (ch === "'") {
        let content = '';
        i += 1;
        while (i < stripped.length && stripped[i] !== "'") {
          if (stripped[i] === '\\' && i + 1 < stripped.length) {
            const esc = stripped[i + 1];
            content += esc === "'" ? "'" : `\\${esc}`;
            i += 2;
          } else {
            content += stripped[i] === '"' ? '\\"' : stripped[i];
            i += 1;
          }
        }
        normalizedQuotes += `"${content}"`;
      } else {
        normalizedQuotes += ch;
      }
    }

    // Quote unquoted object keys outside strings and replace trailing commas / undefined
    let out = '';
    let inside = false;
    for (let i = 0; i < normalizedQuotes.length; i += 1) {
      const ch = normalizedQuotes[i];
      if (inside) {
        out += ch;
        if (ch === '\\' && i + 1 < normalizedQuotes.length) {
          out += normalizedQuotes[i + 1];
          i += 1;
        } else if (ch === '"') {
          inside = false;
        }
        continue;
      }
      if (ch === '"') {
        inside = true;
        out += ch;
      } else {
        out += ch;
      }
    }

    out = out
      .replace(/([{,]\s*)([A-Za-z_$][A-Za-z0-9_$-]*)(\s*:)/g, '$1"$2"$3')
      .replace(/:\s*undefined\b/g, ': null')
      .replace(/,\s*([}\]])/g, '$1');

    return out;
  };

  const renderLineNumbers = (errorLine = null) => {
    if (!gutterEl || !inputEl) return;
    const lineCount = Math.max(1, inputEl.value.split('\n').length);
    if (lineCount === lastLineCount && errorLine === lastErrorLine) {
      gutterEl.scrollTop = inputEl.scrollTop;
      return;
    }
    lastLineCount = lineCount;
    lastErrorLine = errorLine;
    const linesHtml = [];
    for (let i = 1; i <= lineCount; i += 1) {
      const cls = i === errorLine ? 'jv-editor__line is-error' : 'jv-editor__line';
      linesHtml.push(`<span class="${cls}">${i}</span>`);
    }
    gutterEl.innerHTML = linesHtml.join('');
    gutterEl.scrollTop = inputEl.scrollTop;
  };

  const showParseError = (rawText, err) => {
    const details = getJsonErrorDetails(rawText, err);
    lastErrorIndex = details.index;
    errorEl.hidden = false;
    renderLineNumbers(details.line || null);

    if (errorLocEl) {
      if (details.line && details.column) {
        errorLocEl.hidden = false;
        errorLocEl.textContent = `Dòng ${details.line}, Cột ${details.column}`;
      } else {
        errorLocEl.hidden = true;
      }
    }
    if (jumpErrorBtn) {
      jumpErrorBtn.hidden = details.index === null;
    }
    if (autofixBtn) {
      autofixBtn.hidden = !rawText.trim();
    }
    if (errorHintEl) {
      errorHintEl.hidden = !details.hint;
      errorHintEl.textContent = details.hint;
    }
    if (errorSnippetEl) {
      errorSnippetEl.hidden = !details.snippet;
      errorSnippetEl.textContent = details.snippet;
    }
    if (errorRawEl) {
      errorRawEl.hidden = !details.message;
      errorRawEl.textContent = details.message;
    }
  };

  const parseAndDisplay = () => {
    errorEl.hidden = true;

    try {
      const { value, unescaped } = smartParseJson(inputEl.value);
      parsedData = value;
      hasParsed = true;
      lastErrorIndex = null;
      renderLineNumbers(null);

      const bytes = new Blob([inputEl.value]).size;
      const kb = bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
      const { maxDepth, nodeCount } = analyzeJson(value);

      statSizeEl.textContent = kb;
      statDepthEl.textContent = `Độ sâu: ${maxDepth}`;
      statNodesEl.textContent = `${nodeCount} mục`;
      statUnescapedEl.hidden = !unescaped;
      statsEl.hidden = false;

      renderView();
      setModalOpen(true);
    } catch (err) {
      setModalOpen(false);
      hasParsed = false;
      statsEl.hidden = true;
      showParseError(inputEl.value, err);
    }
  };

  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeMode = btn.dataset.jvMode || 'tree';
      modeBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      renderView();
    });
  });

  parseBtn?.addEventListener('click', parseAndDisplay);

  formatBtn?.addEventListener('click', () => {
    if (!inputEl || !inputEl.value.trim()) return;
    errorEl.hidden = true;
    try {
      const { value } = smartParseJson(inputEl.value);
      inputEl.value = JSON.stringify(value, null, 2);
      lastErrorIndex = null;
      renderLineNumbers(null);
    } catch (err) {
      showParseError(inputEl.value, err);
    }
  });

  minifyBtn?.addEventListener('click', () => {
    if (!inputEl || !inputEl.value.trim()) return;
    errorEl.hidden = true;
    try {
      const { value } = smartParseJson(inputEl.value);
      inputEl.value = JSON.stringify(value);
      lastErrorIndex = null;
      renderLineNumbers(null);
    } catch (err) {
      showParseError(inputEl.value, err);
    }
  });

  copyInputBtn?.addEventListener('click', () => {
    if (!inputEl || !inputEl.value.trim()) return;
    copyText(inputEl.value, copyInputBtn, 'Đã chép!');
  });

  sampleBtn?.addEventListener('click', () => {
    inputEl.value = JSON.stringify(SAMPLE_JSON, null, 2);
    parseAndDisplay();
  });

  modalCloseEls.forEach((el) => {
    el.addEventListener('click', () => setModalOpen(false));
  });

  clearBtn?.addEventListener('click', () => {
    setModalOpen(false);
    inputEl.value = '';
    parsedData = null;
    hasParsed = false;
    lastErrorIndex = null;
    statsEl.hidden = true;
    errorEl.hidden = true;
    if (searchInput) searchInput.value = '';
    renderLineNumbers(null);
  });

  jumpErrorBtn?.addEventListener('click', () => {
    if (lastErrorIndex === null || !inputEl) return;
    inputEl.focus();
    const end = Math.min(inputEl.value.length, lastErrorIndex + 1);
    inputEl.setSelectionRange(lastErrorIndex, end);
    const linesBefore = inputEl.value.slice(0, lastErrorIndex).split('\n').length;
    inputEl.scrollTop = Math.max(0, (linesBefore - 3) * 21);
    if (gutterEl) gutterEl.scrollTop = inputEl.scrollTop;
  });

  autofixBtn?.addEventListener('click', () => {
    if (!inputEl) return;
    const repaired = repairLooseJson(inputEl.value);
    if (!repaired) return;
    try {
      const { value } = smartParseJson(repaired);
      inputEl.value = JSON.stringify(value, null, 2);
      parseAndDisplay();
    } catch (err) {
      showParseError(inputEl.value, err);
      if (errorHintEl) {
        errorHintEl.hidden = false;
        errorHintEl.textContent =
          'Không thể tự sửa hoàn toàn (có thể chuỗi bị cắt cụt hoặc thiếu ngoặc đóng). Hãy dùng "Tới chỗ lỗi" để kiểm tra.';
      }
    }
  });

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isModalOpen) {
      setModalOpen(false);
    }
  });

  const setAllCollapsed = (collapsed) => {
    const container = activeMode === 'tree' ? treeEl : consoleEl;
    const selector = activeMode === 'tree' ? '.jv-node' : '.jv-console__node';
    container?.querySelectorAll(selector).forEach((node) => {
      if (typeof node._setCollapsed === 'function') {
        const depth = Number(node.dataset.depth || 0);
        node._setCollapsed(collapsed ? depth >= 1 : false);
      }
    });
  };

  expandAllBtn?.addEventListener('click', () => setAllCollapsed(false));
  collapseAllBtn?.addEventListener('click', () => setAllCollapsed(true));

  searchInput?.addEventListener('input', () => {
    renderView();
  });

  ['dragenter', 'dragover'].forEach((evt) => {
    dropzone?.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.add('is-dragover');
    });
  });

  ['dragleave', 'drop'].forEach((evt) => {
    dropzone?.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.remove('is-dragover');
    });
  });

  dropzone?.addEventListener('drop', async (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    inputEl.value = await file.text();
    parseAndDisplay();
  });

  inputEl?.addEventListener('input', () => {
    renderLineNumbers(null);
  });

  inputEl?.addEventListener('scroll', () => {
    if (gutterEl) gutterEl.scrollTop = inputEl.scrollTop;
  });

  inputEl?.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      parseAndDisplay();
      return;
    }
    if (event.key !== 'Tab') return;
    event.preventDefault();
    const start = inputEl.selectionStart ?? 0;
    const end = inputEl.selectionEnd ?? start;
    const value = inputEl.value;
    inputEl.value = `${value.slice(0, start)}  ${value.slice(end)}`;
    inputEl.setSelectionRange(start + 2, start + 2);
    renderLineNumbers(null);
  });

  inputEl?.addEventListener('paste', () => {
    window.setTimeout(() => {
      renderLineNumbers(null);
      if (inputEl.value.trim()) parseAndDisplay();
    }, 20);
  });

  renderLineNumbers(null);
})();
