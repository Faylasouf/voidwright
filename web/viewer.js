import { createEngine } from '../engine/app/engine.js';

const app = document.getElementById('app');
const canvas = document.querySelector('[data-engine-canvas]');
const worldNameEl = document.querySelector('[data-world-name]');
const worldSelect = document.querySelector('[data-world-select]');
const importBtn = document.querySelector('[data-btn-import]');
const importModelBtn = document.querySelector('[data-btn-import-model]');
const setDefaultBtn = document.querySelector('[data-btn-set-default]');
const resetBtn = document.querySelector('[data-btn-reset]');
const gridBtn = document.querySelector('[data-btn-grid]');
const hudBtn = document.querySelector('[data-btn-hud]');
const fileInput = document.querySelector('[data-file-input]');
const modelInput = document.querySelector('[data-model-input]');
const toastEl = document.querySelector('[data-toast]');

let toastTimer = 0;

function showToast(message, kind = 'info') {
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.dataset.kind = kind;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 4200);
}

function updateMetaLabel(meta) {
  if (!worldNameEl || !meta) return;
  const suffix = meta.isCustomDefault ? ' ★' : '';
  const objs = meta.entities > 0 ? ` (${meta.entities})` : '';
  worldNameEl.textContent = `${meta.name}${objs}${suffix}`;
}

const engine = createEngine({
  canvas,
  onSceneLoaded(meta) {
    updateMetaLabel(meta);
  },
  onSceneError(errors) {
    showToast(`Invalid file (kept current scene): ${errors[0] || 'Validation failed'}`, 'error');
  },
});

engine.start();
updateMetaLabel(engine.getCurrentWorldMeta());

if (worldSelect) {
  worldSelect.addEventListener('change', async () => {
    const url = worldSelect.value;
    if (!url) return;
    const res = await engine.loadScene(url);
    if (res.ok) {
      showToast(`Loaded "${res.meta.name}"`);
    }
    worldSelect.value = '';
  });
}

if (importBtn && fileInput) {
  importBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files && fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    const res = await engine.loadScene(file);
    if (res.ok) {
      showToast(`Imported world "${res.meta.name}"`);
    }
  });
}

async function handleModelImport(file) {
  const res = await engine.importModel(file);
  if (res.ok) {
    const warnText = res.warnings.length > 0 ? ` (${res.warnings.length} warning: ${res.warnings[0]})` : '';
    showToast(`Imported 3D model: ${res.stats.triangles} tris${warnText}`);
  }
}

if (importModelBtn && modelInput) {
  importModelBtn.addEventListener('click', () => modelInput.click());
  modelInput.addEventListener('change', async () => {
    const file = modelInput.files && modelInput.files[0];
    modelInput.value = '';
    if (!file) return;
    await handleModelImport(file);
  });
}

if (app) {
  app.addEventListener('dragover', (event) => {
    event.preventDefault();
    app.classList.add('vw-drop-active');
  });
  app.addEventListener('dragleave', (event) => {
    if (event.target === app) app.classList.remove('vw-drop-active');
  });
  app.addEventListener('drop', async (event) => {
    event.preventDefault();
    app.classList.remove('vw-drop-active');
    const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.glb') || lower.endsWith('.gltf')) {
      await handleModelImport(file);
    } else {
      const res = await engine.loadScene(file);
      if (res.ok) showToast(`Imported world "${res.meta.name}"`);
    }
  });
}

if (setDefaultBtn) {
  setDefaultBtn.addEventListener('click', () => {
    const ok = engine.setAsDefault();
    const meta = engine.getCurrentWorldMeta();
    if (ok) showToast(`Saved "${meta.name}" as your default world`);
    else showToast('Could not save default world to browser storage', 'error');
  });
}

if (resetBtn) {
  resetBtn.addEventListener('click', () => {
    const res = engine.resetToStarter();
    if (res.ok) showToast('Reset to starter world (Home nebula)');
  });
}

if (gridBtn) {
  gridBtn.addEventListener('click', () => {
    const visible = engine.toggleGrid();
    gridBtn.setAttribute('aria-pressed', String(visible));
  });
}

if (hudBtn) {
  hudBtn.addEventListener('click', () => {
    const visible = engine.toggleHud();
    hudBtn.setAttribute('aria-pressed', String(visible));
  });
}