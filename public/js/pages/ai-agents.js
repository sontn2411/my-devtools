(() => {
  const root = document.querySelector('[data-skills-app]');
  if (!root) return;

  const isAdmin = root.dataset.isAdmin === 'true';

  const gridEl = root.querySelector('[data-skills-grid]');
  const countEl = root.querySelector('[data-skills-count]');
  const addBtn = root.querySelector('[data-skill-add]');

  const formModal = document.querySelector('[data-skill-form-modal]');
  const formEl = formModal?.querySelector('[data-skill-form]');
  const formTitleEl = formModal?.querySelector('[data-skill-form-title]');
  const formErrorEl = formModal?.querySelector('[data-skill-form-error]');
  const submitBtn = formModal?.querySelector('[data-skill-submit]');
  const importBox = formModal?.querySelector('[data-github-import-box]');
  const importUrlInput = formModal?.querySelector('[data-github-url]');
  const importBtn = formModal?.querySelector('[data-github-import-btn]');
  const importStatusEl = formModal?.querySelector('[data-github-import-status]');

  const viewModal = document.querySelector('[data-skill-view-modal]');
  const viewCatEl = viewModal?.querySelector('[data-view-category]');
  const viewTitleEl = viewModal?.querySelector('[data-view-title]');
  const viewSummaryEl = viewModal?.querySelector('[data-view-summary]');
  const viewTagsEl = viewModal?.querySelector('[data-view-tags]');
  const viewCmdWrap = viewModal?.querySelector('[data-view-cmd-wrap]');
  const viewCmdEl = viewModal?.querySelector('[data-view-cmd]');
  const viewCopyBtn = viewModal?.querySelector('[data-view-copy]');
  const viewSourceLink = viewModal?.querySelector('[data-view-source]');
  const viewDocsEl = viewModal?.querySelector('[data-view-docs]');

  let allSkills = [];

  const createSvgIcon = (pathD) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 20 20');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', pathD);
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.8');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(path);
    return svg;
  };

  const copyCommand = async (text, button) => {
    try {
      await navigator.clipboard.writeText(text);
      const prev = button.textContent;
      button.textContent = 'Đã chép!';
      window.setTimeout(() => {
        button.textContent = prev;
      }, 1400);
    } catch {
      button.textContent = 'Lỗi';
    }
  };

  const closeModals = () => {
    if (formModal) formModal.hidden = true;
    if (viewModal) viewModal.hidden = true;
  };

  const setImportStatus = (message = '', type = '') => {
    if (!importStatusEl) return;
    importStatusEl.textContent = message;
    importStatusEl.hidden = !message;
    importStatusEl.classList.remove('is-success', 'is-error');
    if (type) {
      importStatusEl.classList.add(type);
    }
  };

  const openFormModal = (skill = null) => {
    if (!isAdmin || !formModal || !formEl) return;
    formErrorEl.hidden = true;
    formErrorEl.textContent = '';
    formEl.classList.remove('is-prefilled');

    if (importBox) {
      importBox.hidden = Boolean(skill);
    }
    if (importUrlInput) {
      importUrlInput.value = '';
    }
    setImportStatus('');

    formEl.querySelector('[data-field="id"]').value = skill ? String(skill.id) : '';
    formEl.querySelector('[data-field="name"]').value = skill?.name || '';
    formEl.querySelector('[data-field="category"]').value = skill?.category || 'Coding';
    formEl.querySelector('[data-field="summary"]').value = skill?.summary || '';
    formEl.querySelector('[data-field="install_command"]').value = skill?.install_command || '';
    formEl.querySelector('[data-field="tags"]').value = skill?.tags || '';
    formEl.querySelector('[data-field="source_url"]').value = skill?.source_url || '';
    formEl.querySelector('[data-field="docs"]').value = skill?.docs || '';

    formTitleEl.textContent = skill ? 'Chỉnh sửa skill' : 'Thêm skill';
    submitBtn.textContent = skill ? 'Cập nhật' : 'Lưu skill';
    formModal.hidden = false;
    formEl.querySelector('[data-field="name"]').focus();
  };

  const openViewModal = (skill) => {
    if (!viewModal) return;
    viewCatEl.textContent = skill.category || 'Chung';
    viewTitleEl.textContent = skill.name;
    viewSummaryEl.textContent = skill.summary || 'Chưa có mô tả.';

    viewTagsEl.replaceChildren();
    const tagList = (skill.tags || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    tagList.forEach((tag) => {
      const span = document.createElement('span');
      span.className = 'skill-tag';
      span.textContent = tag;
      viewTagsEl.appendChild(span);
    });

    if (skill.install_command) {
      viewCmdWrap.hidden = false;
      viewCmdEl.textContent = skill.install_command;
      viewCopyBtn.onclick = () => copyCommand(skill.install_command, viewCopyBtn);
    } else {
      viewCmdWrap.hidden = true;
    }

    if (skill.source_url) {
      viewSourceLink.hidden = false;
      viewSourceLink.href = skill.source_url;
    } else {
      viewSourceLink.hidden = true;
      viewSourceLink.removeAttribute('href');
    }

    viewDocsEl.textContent = skill.docs || 'Chưa có tài liệu hướng dẫn.';
    viewModal.hidden = false;
  };

  const renderGrid = () => {
    countEl.textContent = String(allSkills.length);

    gridEl.replaceChildren();

    if (allSkills.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'skills-empty';

      const title = document.createElement('p');
      title.className = 'skills-empty__title';
      title.textContent = 'Chưa có skill nào được lưu';

      const desc = document.createElement('p');
      desc.className = 'skills-empty__desc';
      desc.textContent = 'Lưu lại các skill, câu lệnh CLI và tài liệu hay dùng tại đây.';

      empty.append(title, desc);
      if (isAdmin) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'skills-btn skills-btn--primary';
        btn.textContent = '+ Thêm skill đầu tiên';
        btn.addEventListener('click', () => openFormModal());
        empty.appendChild(btn);
      }

      gridEl.appendChild(empty);
      return;
    }

    allSkills.forEach((skill) => {
      const card = document.createElement('article');
      card.className = 'skill-card';

      const top = document.createElement('div');
      top.className = 'skill-card__top';

      const catBadge = document.createElement('span');
      catBadge.className = 'skill-card__category';
      catBadge.textContent = skill.category || 'General';

      top.append(catBadge);

      if (isAdmin) {
        const iconActions = document.createElement('div');
        iconActions.className = 'skill-card__icon-actions';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'skill-icon-btn';
        editBtn.title = 'Sửa skill';
        editBtn.setAttribute('aria-label', `Sửa ${skill.name}`);
        editBtn.appendChild(createSvgIcon('M13.5 4.5l2 2L7 15H5v-2l8.5-8.5Z'));
        editBtn.addEventListener('click', () => openFormModal(skill));

        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'skill-icon-btn skill-icon-btn--danger';
        deleteBtn.title = 'Xóa skill';
        deleteBtn.setAttribute('aria-label', `Xóa ${skill.name}`);
        deleteBtn.appendChild(createSvgIcon('M5 6h10M8 6V4h4v2M7 6v9.5a1 1 0 0 0 1 1h4a1 1 0 0 0 1-1V6'));
        deleteBtn.addEventListener('click', async () => {
          if (!window.confirm(`Xóa skill "${skill.name}"?`)) return;
          const res = await fetch(`/api/ai-agents/skills/${skill.id}`, { method: 'DELETE' });
          if (res.ok) {
            allSkills = allSkills.filter((item) => item.id !== skill.id);
            renderGrid();
          }
        });

        iconActions.append(editBtn, deleteBtn);
        top.append(iconActions);
      }

      const title = document.createElement('h2');
      title.className = 'skill-card__title';
      title.textContent = skill.name;

      const summary = document.createElement('p');
      summary.className = 'skill-card__summary';
      summary.textContent = skill.summary || 'Chưa có mô tả.';

      card.append(top, title, summary);

      const tagList = (skill.tags || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      if (tagList.length > 0) {
        const tagsWrap = document.createElement('div');
        tagsWrap.className = 'skill-card__tags';
        tagList.forEach((tag) => {
          const span = document.createElement('span');
          span.className = 'skill-tag';
          span.textContent = tag;
          tagsWrap.appendChild(span);
        });
        card.appendChild(tagsWrap);
      }

      if (skill.install_command) {
        const cmdBox = document.createElement('div');
        cmdBox.className = 'skill-cmd';

        const code = document.createElement('code');
        code.className = 'skill-cmd__code';
        code.textContent = skill.install_command;
        code.title = skill.install_command;

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'skill-cmd__copy';
        copyBtn.textContent = 'Sao chép';
        copyBtn.addEventListener('click', () => copyCommand(skill.install_command, copyBtn));

        cmdBox.append(code, copyBtn);
        card.appendChild(cmdBox);
      }

      const footer = document.createElement('div');
      footer.className = 'skill-card__footer';

      const viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.className = 'skills-btn skills-btn--ghost';
      viewBtn.textContent = 'Xem tài liệu';
      viewBtn.addEventListener('click', () => openViewModal(skill));

      footer.appendChild(viewBtn);
      card.appendChild(footer);
      gridEl.appendChild(card);
    });
  };

  const loadSkills = async () => {
    try {
      const res = await fetch('/api/ai-agents/skills');
      if (!res.ok) return;
      const data = await res.json();
      allSkills = Array.isArray(data.skills) ? data.skills : [];
      renderGrid();
    } catch {
      renderGrid();
    }
  };

  addBtn?.addEventListener('click', () => openFormModal());

  const handleGitHubImport = async () => {
    if (!isAdmin || !importUrlInput || !importBtn || !formEl) return;
    const url = importUrlInput.value.trim();
    if (!url) {
      setImportStatus('Vui lòng dán link GitHub trước.', 'is-error');
      importUrlInput.focus();
      return;
    }

    formErrorEl.hidden = true;
    formErrorEl.textContent = '';
    importBtn.disabled = true;
    const prevLabel = importBtn.textContent;
    importBtn.textContent = 'Đang lấy...';
    setImportStatus('Đang đọc tài liệu từ GitHub...');

    try {
      const res = await fetch('/api/ai-agents/skills/import-github', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setImportStatus(data.error || 'Không thể phân tích link GitHub.', 'is-error');
        return;
      }

      const skill = data.skill || {};
      formEl.querySelector('[data-field="name"]').value = skill.name || '';
      formEl.querySelector('[data-field="category"]').value = skill.category || 'Coding';
      formEl.querySelector('[data-field="summary"]').value = skill.summary || '';
      formEl.querySelector('[data-field="install_command"]').value = skill.install_command || '';
      formEl.querySelector('[data-field="tags"]').value = skill.tags || '';
      formEl.querySelector('[data-field="source_url"]').value = skill.source_url || url;
      formEl.querySelector('[data-field="docs"]').value = skill.docs || '';
      formEl.classList.add('is-prefilled');
      window.setTimeout(() => formEl.classList.remove('is-prefilled'), 1100);

      setImportStatus(
        data.note || 'Đã điền dữ liệu xem trước vào form bên dưới. Hãy kiểm tra và bấm Save Skill.',
        'is-success'
      );
    } catch {
      setImportStatus('Lỗi kết nối khi phân tích link GitHub.', 'is-error');
    } finally {
      importBtn.disabled = false;
      importBtn.textContent = prevLabel;
    }
  };

  importBtn?.addEventListener('click', handleGitHubImport);
  importUrlInput?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      handleGitHubImport();
    }
  });

  document.querySelectorAll('[data-modal-close]').forEach((el) => {
    el.addEventListener('click', closeModals);
  });

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeModals();
  });

  formEl?.addEventListener('submit', async (event) => {
    event.preventDefault();
    formErrorEl.hidden = true;
    submitBtn.disabled = true;

    const id = formEl.querySelector('[data-field="id"]').value.trim();
    const payload = {
      name: formEl.querySelector('[data-field="name"]').value,
      category: formEl.querySelector('[data-field="category"]').value,
      summary: formEl.querySelector('[data-field="summary"]').value,
      install_command: formEl.querySelector('[data-field="install_command"]').value,
      tags: formEl.querySelector('[data-field="tags"]').value,
      source_url: formEl.querySelector('[data-field="source_url"]').value,
      docs: formEl.querySelector('[data-field="docs"]').value,
    };

    try {
      const res = await fetch(id ? `/api/ai-agents/skills/${id}` : '/api/ai-agents/skills', {
        method: id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        formErrorEl.hidden = false;
        formErrorEl.textContent = data.error || 'Không thể lưu skill.';
        return;
      }

      if (id) {
        allSkills = allSkills.map((item) => (item.id === data.skill.id ? data.skill : item));
      } else {
        allSkills = [data.skill, ...allSkills];
      }

      closeModals();
      renderGrid();
    } catch {
      formErrorEl.hidden = false;
      formErrorEl.textContent = 'Lỗi kết nối khi lưu skill.';
    } finally {
      submitBtn.disabled = false;
    }
  });

  const initInitialSkills = () => {
    const dataEl = document.getElementById('ai-skills-initial-data');
    if (dataEl) {
      try {
        const parsed = JSON.parse(dataEl.textContent || '[]');
        if (Array.isArray(parsed)) {
          allSkills = parsed;
          renderGrid();
          return;
        }
      } catch {}
    }
    loadSkills();
  };

  initInitialSkills();
})();
