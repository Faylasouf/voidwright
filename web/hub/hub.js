const TEMPLATE_LABELS = new Map([
  ['empty-3d', 'Empty 3D'],
  ['space-arena', 'Space Arena'],
  ['action-sandbox', 'Action Sandbox'],
  ['fps-room', 'FPS Room'],
]);

const state = {
  projects: [],
  search: '',
  templateFilter: '',
  sortBy: 'recent',
  loading: false,
  apiError: null,
  pendingDelete: null,
  toastTimer: null,
};

const els = {
  grid: document.querySelector('[data-project-grid]'),
  count: document.querySelector('[data-project-count]'),
  apiStatus: document.querySelector('[data-api-status]'),
  search: document.querySelector('[data-project-search]'),
  templateFilter: document.querySelector('[data-template-filter]'),
  sortSelect: document.querySelector('[data-project-sort]'),
  refreshBtn: document.querySelector('[data-refresh-projects]'),
  openNewBtns: document.querySelectorAll('[data-open-new-project]'),
  newModal: document.querySelector('[data-new-project-modal]'),
  newForm: document.querySelector('[data-new-project-form]'),
  nameInput: document.querySelector('[data-project-name]'),
  descInput: document.querySelector('[data-project-description]'),
  slugPreview: document.querySelector('[data-slug-preview]'),
  selectedTemplate: document.querySelector('[data-selected-template]'),
  templateCards: document.querySelectorAll('[data-template-card]'),
  closeModalBtns: document.querySelectorAll('[data-close-modal]'),
  submitBtn: document.querySelector('[data-submit-project]'),
  deleteModal: document.querySelector('[data-delete-modal]'),
  deleteTargetName: document.querySelector('[data-delete-target-name]'),
  cancelDeleteBtns: document.querySelectorAll('[data-cancel-delete]'),
  confirmDeleteBtn: document.querySelector('[data-confirm-delete]'),
  toast: document.querySelector('[data-hub-toast]'),
};

function slugify(value) {
  const cleaned = String(value ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'untitled-game';
}

function normalizeTemplateKey(raw) {
  const key = String(raw ?? 'empty-3d').toLowerCase().trim().replace(/[_\s]+/g, '-');
  if (TEMPLATE_LABELS.has(key)) return key;
  if (key.includes('space')) return 'space-arena';
  if (key.includes('sandbox') || key.includes('action')) return 'action-sandbox';
  if (key.includes('fps') || key.includes('room')) return 'fps-room';
  return 'empty-3d';
}

function normalizeProject(raw) {
  const slug = String(raw?.slug || raw?.id || slugify(raw?.name || raw?.title));
  const name = String(raw?.name || raw?.title || slug);
  const template = normalizeTemplateKey(raw?.template || raw?.templateId);
  const description = String(raw?.description ?? '').trim();
  const sceneCount = Number.isFinite(Number(raw?.sceneCount))
    ? Number(raw.sceneCount)
    : Array.isArray(raw?.scenes)
      ? raw.scenes.length
      : Number(raw?.stats?.scenes ?? 1);
  const scriptCount = Number.isFinite(Number(raw?.scriptCount))
    ? Number(raw.scriptCount)
    : Array.isArray(raw?.scripts)
      ? raw.scripts.length
      : Number(raw?.stats?.scripts ?? 0);
  const updatedAt = raw?.updatedAt || raw?.lastModified || raw?.modifiedAt || raw?.mtime || raw?.createdAt || null;

  return {
    slug,
    name,
    template,
    templateLabel: TEMPLATE_LABELS.get(template) || String(raw?.template || 'Empty 3D'),
    description,
    sceneCount: Math.max(0, sceneCount),
    scriptCount: Math.max(0, scriptCount),
    updatedAt,
    updatedMs: updatedAt ? Date.parse(updatedAt) || 0 : 0,
  };
}

function formatRelativeTime(isoOrDate) {
  if (!isoOrDate) return 'Recently';
  const ms = typeof isoOrDate === 'number' ? isoOrDate : Date.parse(isoOrDate);
  if (!Number.isFinite(ms) || ms <= 0) return 'Recently';

  const diffSec = Math.round((Date.now() - ms) / 1000);
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;

  try {
    return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return 'Earlier';
  }
}

function formatFullDate(isoOrDate) {
  if (!isoOrDate) return '';
  const ms = typeof isoOrDate === 'number' ? isoOrDate : Date.parse(isoOrDate);
  if (!Number.isFinite(ms) || ms <= 0) return '';
  try {
    return new Date(ms).toLocaleString();
  } catch {
    return '';
  }
}

function showToast(message, variant = 'info', durationMs = 3600) {
  if (!els.toast) return;
  if (state.toastTimer) {
    window.clearTimeout(state.toastTimer);
    state.toastTimer = null;
  }
  els.toast.textContent = message;
  els.toast.className = `hub-toast is-${variant}`;
  els.toast.hidden = false;
  state.toastTimer = window.setTimeout(() => {
    els.toast.hidden = true;
    state.toastTimer = null;
  }, durationMs);
}

async function apiRequest(url, options = {}) {
  const headers = { Accept: 'application/json', ...(options.headers || {}) };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  let response;
  try {
    response = await fetch(url, { ...options, headers });
  } catch (networkErr) {
    throw new Error(`Could not reach Voidwright local server (${networkErr?.message || 'network error'}).`);
  }

  const contentType = response.headers.get('content-type') || '';
  let payload = null;
  if (contentType.includes('application/json')) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  } else {
    const text = await response.text().catch(() => '');
    payload = text ? { message: text.trim() } : null;
  }

  if (!response.ok) {
    const serverMsg = payload?.error || payload?.message || `HTTP ${response.status} ${response.statusText}`;
    throw new Error(serverMsg);
  }

  return payload;
}

function setApiStatus(text, isError = false) {
  if (!els.apiStatus) return;
  els.apiStatus.textContent = text;
  els.apiStatus.classList.toggle('is-error', isError);
}

async function loadProjects({ silent = false } = {}) {
  state.loading = true;
  state.apiError = null;
  if (!silent) renderGrid();

  try {
    const data = await apiRequest('/api/projects');
    const rawList = Array.isArray(data)
      ? data
      : Array.isArray(data?.projects)
        ? data.projects
        : [];
    state.projects = rawList.map(normalizeProject);
    setApiStatus('Connected to local workspace', false);
  } catch (err) {
    state.apiError = err.message;
    setApiStatus('Local API unavailable', true);
    showToast(`Failed to load projects: ${err.message}`, 'err', 5000);
  } finally {
    state.loading = false;
    renderGrid();
  }
}

function getFilteredProjects() {
  const query = state.search.trim().toLowerCase();
  const tpl = state.templateFilter;

  const filtered = state.projects.filter((project) => {
    if (tpl && project.template !== tpl) return false;
    if (!query) return true;
    return (
      project.name.toLowerCase().includes(query) ||
      project.slug.toLowerCase().includes(query) ||
      project.description.toLowerCase().includes(query) ||
      project.templateLabel.toLowerCase().includes(query)
    );
  });

  filtered.sort((a, b) => {
    if (state.sortBy === 'name') {
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    }
    if (state.sortBy === 'scenes') {
      return (b.sceneCount - a.sceneCount) || (b.updatedMs - a.updatedMs);
    }
    return (b.updatedMs - a.updatedMs) || a.name.localeCompare(b.name);
  });

  return filtered;
}

function createProjectCard(project) {
  const card = document.createElement('article');
  card.className = 'hub-card';
  card.dataset.projectSlug = project.slug;

  const banner = document.createElement('div');
  banner.className = 'hub-card-banner';
  banner.dataset.tpl = project.template;

  const tplBadge = document.createElement('span');
  tplBadge.className = 'hub-template-badge';
  tplBadge.dataset.tpl = project.template;
  tplBadge.textContent = project.templateLabel;

  const slugTag = document.createElement('span');
  slugTag.className = 'hub-card-slug';
  slugTag.title = `projects/${project.slug}`;
  slugTag.textContent = `/${project.slug}`;

  banner.append(tplBadge, slugTag);

  const body = document.createElement('div');
  body.className = 'hub-card-body';

  const title = document.createElement('h3');
  title.className = 'hub-card-title';
  title.textContent = project.name;
  title.title = project.name;

  const desc = document.createElement('p');
  desc.className = 'hub-card-desc';
  desc.textContent = project.description || 'Local Voidwright 3D game project ready to edit in Studio.';

  const stats = document.createElement('div');
  stats.className = 'hub-card-stats';

  const sceneChip = document.createElement('span');
  sceneChip.className = 'hub-stat-chip';
  sceneChip.textContent = `${project.sceneCount} ${project.sceneCount === 1 ? 'scene' : 'scenes'}`;

  const scriptChip = document.createElement('span');
  scriptChip.className = 'hub-stat-chip';
  scriptChip.textContent = `${project.scriptCount} ${project.scriptCount === 1 ? 'script' : 'scripts'}`;

  const timeEl = document.createElement('span');
  timeEl.className = 'hub-stat-time';
  timeEl.textContent = formatRelativeTime(project.updatedMs || project.updatedAt);
  const fullDate = formatFullDate(project.updatedMs || project.updatedAt);
  if (fullDate) timeEl.title = `Last modified: ${fullDate}`;

  stats.append(sceneChip, scriptChip, timeEl);
  body.append(title, desc, stats);

  const actions = document.createElement('div');
  actions.className = 'hub-card-actions';

  const openLink = document.createElement('a');
  openLink.className = 'hub-btn hub-btn-primary hub-btn-sm hub-card-open';
  openLink.href = `/editor/index.html?project=${encodeURIComponent(project.slug)}`;
  openLink.textContent = 'Open in Studio';

  const dupBtn = document.createElement('button');
  dupBtn.type = 'button';
  dupBtn.className = 'hub-btn hub-btn-ghost hub-btn-sm';
  dupBtn.textContent = 'Duplicate';
  dupBtn.title = `Duplicate ${project.name}`;
  dupBtn.addEventListener('click', () => handleDuplicateProject(project, dupBtn));

  const delBtn = document.createElement('button');
  delBtn.type = 'button';
  delBtn.className = 'hub-btn hub-btn-danger hub-btn-sm';
  delBtn.textContent = 'Delete';
  delBtn.title = `Delete ${project.name}`;
  delBtn.addEventListener('click', () => openDeleteModal(project));

  actions.append(openLink, dupBtn, delBtn);
  card.append(banner, body, actions);
  return card;
}

function renderEmptyState({ title, message, showCreate = true, showRetry = false }) {
  const wrap = document.createElement('div');
  wrap.className = 'hub-state-card';

  const icon = document.createElement('div');
  icon.className = 'hub-state-icon';
  icon.textContent = showRetry ? '!' : '◇';

  const h3 = document.createElement('h3');
  h3.textContent = title;

  const p = document.createElement('p');
  p.textContent = message;

  const actions = document.createElement('div');
  actions.className = 'hub-state-actions';

  if (showRetry) {
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'hub-btn hub-btn-primary';
    retryBtn.textContent = 'Retry Connection';
    retryBtn.addEventListener('click', () => loadProjects());
    actions.append(retryBtn);
  }

  if (showCreate) {
    const newBtn = document.createElement('button');
    newBtn.type = 'button';
    newBtn.className = 'hub-btn hub-btn-primary';
    newBtn.textContent = '+ New Game Project';
    newBtn.addEventListener('click', openNewProjectModal);
    actions.append(newBtn);
  }

  wrap.append(icon, h3, p, actions);
  return wrap;
}

function renderGrid() {
  if (!els.grid) return;
  els.grid.replaceChildren();

  if (state.loading) {
    for (let i = 0; i < 3; i += 1) {
      const skel = document.createElement('div');
      skel.className = 'hub-skeleton';
      skel.setAttribute('aria-hidden', 'true');
      els.grid.append(skel);
    }
    return;
  }

  const visible = getFilteredProjects();
  if (els.count) {
    els.count.textContent = String(visible.length);
  }

  if (state.apiError && state.projects.length === 0) {
    els.grid.append(
      renderEmptyState({
        title: 'Cannot reach local project server',
        message: state.apiError,
        showCreate: false,
        showRetry: true,
      }),
    );
    return;
  }

  if (state.projects.length === 0) {
    els.grid.append(
      renderEmptyState({
        title: 'No local game projects yet',
        message: 'Create your first Voidwright project from a starter template to open it in Studio.',
        showCreate: true,
      }),
    );
    return;
  }

  if (visible.length === 0) {
    const wrap = document.createElement('div');
    wrap.className = 'hub-state-card';
    const h3 = document.createElement('h3');
    h3.textContent = 'No matching projects';
    const p = document.createElement('p');
    p.textContent = 'Try adjusting your search query or template filter.';
    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'hub-btn hub-btn-ghost';
    clearBtn.textContent = 'Clear Filters';
    clearBtn.addEventListener('click', () => {
      state.search = '';
      state.templateFilter = '';
      if (els.search) els.search.value = '';
      if (els.templateFilter) els.templateFilter.value = '';
      renderGrid();
    });
    wrap.append(h3, p, clearBtn);
    els.grid.append(wrap);
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const project of visible) {
    fragment.append(createProjectCard(project));
  }
  els.grid.append(fragment);
}

function selectTemplate(templateId) {
  const normalized = normalizeTemplateKey(templateId);
  if (els.selectedTemplate) els.selectedTemplate.value = normalized;
  for (const card of els.templateCards) {
    const active = card.dataset.templateCard === normalized;
    card.classList.toggle('is-selected', active);
    card.setAttribute('aria-checked', active ? 'true' : 'false');
  }
}

function openNewProjectModal() {
  if (!els.newModal) return;
  els.newForm?.reset();
  selectTemplate('empty-3d');
  if (els.slugPreview) els.slugPreview.textContent = 'untitled-game';
  els.newModal.hidden = false;
  window.requestAnimationFrame(() => els.nameInput?.focus());
}

function closeNewProjectModal() {
  if (!els.newModal) return;
  els.newModal.hidden = true;
}

function openDeleteModal(project) {
  state.pendingDelete = project;
  if (els.deleteTargetName) {
    els.deleteTargetName.textContent = `"${project.name}"`;
  }
  if (els.deleteModal) {
    els.deleteModal.hidden = false;
    window.requestAnimationFrame(() => els.confirmDeleteBtn?.focus());
  }
}

function closeDeleteModal() {
  state.pendingDelete = null;
  if (els.deleteModal) els.deleteModal.hidden = true;
}

async function handleCreateProject(event) {
  event.preventDefault();
  const name = els.nameInput?.value.trim() || '';
  const description = els.descInput?.value.trim() || '';
  const template = els.selectedTemplate?.value || 'empty-3d';

  if (!name) {
    showToast('Please enter a project name.', 'warn');
    els.nameInput?.focus();
    return;
  }

  if (els.submitBtn) {
    els.submitBtn.disabled = true;
    els.submitBtn.textContent = 'Creating…';
  }

  try {
    const result = await apiRequest('/api/projects', {
      method: 'POST',
      body: JSON.stringify({ name, description, template }),
    });
    const created = normalizeProject(result?.project || result || { name, description, template });
    closeNewProjectModal();
    showToast(`Created "${created.name}" — opening in Studio…`, 'ok');
    await loadProjects({ silent: true });
    window.location.href = `/editor/index.html?project=${encodeURIComponent(created.slug)}`;
  } catch (err) {
    showToast(`Could not create project: ${err.message}`, 'err', 5000);
  } finally {
    if (els.submitBtn) {
      els.submitBtn.disabled = false;
      els.submitBtn.textContent = 'Create Project';
    }
  }
}

async function handleDuplicateProject(project, triggerBtn) {
  const originalLabel = triggerBtn.textContent;
  triggerBtn.disabled = true;
  triggerBtn.textContent = 'Copying…';

  try {
    const result = await apiRequest(`/api/projects/${encodeURIComponent(project.slug)}/duplicate`, {
      method: 'POST',
    });
    const copy = normalizeProject(result?.project || result || { name: `${project.name} Copy` });
    showToast(`Duplicated "${project.name}" as "${copy.name}".`, 'ok');
    await loadProjects({ silent: true });
  } catch (err) {
    showToast(`Duplicate failed: ${err.message}`, 'err', 5000);
  } finally {
    triggerBtn.disabled = false;
    triggerBtn.textContent = originalLabel;
  }
}

async function handleConfirmDelete() {
  const target = state.pendingDelete;
  if (!target) return;

  if (els.confirmDeleteBtn) {
    els.confirmDeleteBtn.disabled = true;
    els.confirmDeleteBtn.textContent = 'Deleting…';
  }

  try {
    await apiRequest(`/api/projects/${encodeURIComponent(target.slug)}`, {
      method: 'DELETE',
    });
    closeDeleteModal();
    state.projects = state.projects.filter((p) => p.slug !== target.slug);
    renderGrid();
    showToast(`Deleted "${target.name}".`, 'ok');
  } catch (err) {
    showToast(`Delete failed: ${err.message}`, 'err', 5000);
  } finally {
    if (els.confirmDeleteBtn) {
      els.confirmDeleteBtn.disabled = false;
      els.confirmDeleteBtn.textContent = 'Delete Project';
    }
  }
}

function bindEvents() {
  els.search?.addEventListener('input', (event) => {
    state.search = event.target.value;
    renderGrid();
  });

  els.templateFilter?.addEventListener('change', (event) => {
    state.templateFilter = event.target.value;
    renderGrid();
  });

  els.sortSelect?.addEventListener('change', (event) => {
    state.sortBy = event.target.value;
    renderGrid();
  });

  els.refreshBtn?.addEventListener('click', () => {
    loadProjects();
  });

  for (const btn of els.openNewBtns) {
    btn.addEventListener('click', openNewProjectModal);
  }

  for (const btn of els.closeModalBtns) {
    btn.addEventListener('click', closeNewProjectModal);
  }

  els.newModal?.addEventListener('click', (event) => {
    if (event.target === els.newModal) closeNewProjectModal();
  });

  els.nameInput?.addEventListener('input', (event) => {
    if (els.slugPreview) {
      els.slugPreview.textContent = slugify(event.target.value);
    }
  });

  for (const card of els.templateCards) {
    card.addEventListener('click', () => {
      selectTemplate(card.dataset.templateCard);
    });
  }

  els.newForm?.addEventListener('submit', handleCreateProject);

  for (const btn of els.cancelDeleteBtns) {
    btn.addEventListener('click', closeDeleteModal);
  }

  els.deleteModal?.addEventListener('click', (event) => {
    if (event.target === els.deleteModal) closeDeleteModal();
  });

  els.confirmDeleteBtn?.addEventListener('click', handleConfirmDelete);

  window.addEventListener('keydown', (event) => {
    const tag = document.activeElement?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    if (event.key === 'Escape') {
      if (els.newModal && !els.newModal.hidden) closeNewProjectModal();
      if (els.deleteModal && !els.deleteModal.hidden) closeDeleteModal();
      return;
    }

    if (isTyping || event.metaKey || event.ctrlKey || event.altKey) return;

    if (event.key === '/') {
      event.preventDefault();
      els.search?.focus();
    } else if (event.key === 'n' || event.key === 'N') {
      if (els.newModal?.hidden && els.deleteModal?.hidden) {
        event.preventDefault();
        openNewProjectModal();
      }
    }
  });
}

bindEvents();
loadProjects();
