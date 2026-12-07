import { createEngine } from '../../engine/app/engine.js';
import { buildAssetCatalog } from '../../engine/editor/asset-browser.js';
import { createAssetFolderStore } from '../../engine/editor/asset-folders.js';
import {
  createAudioStudio,
  importAudioClip,
  listAllClips,
  removeAudioClip,
} from '../../engine/editor/audio-studio.js';
import { createAutosave } from '../../engine/editor/autosave.js';
import {
  alignEntities,
  deleteEntities,
  distributeEntities,
  duplicateEntities,
  resetEntityTransforms,
  snapEntitiesToGrid,
} from '../../engine/editor/batch-ops.js';
import { CAMERA_PRESETS, computeFocusView, createCameraBookmarks } from '../../engine/editor/camera-bookmarks.js';
import { createClipboard } from '../../engine/editor/clipboard.js';
import { createCommandRegistry } from '../../engine/editor/commands.js';
import {
  setAudioEmitterComponent,
  setColliderComponent,
  snapEntitiesToFloor,
  spawnObjectPattern,
} from '../../engine/editor/components.js';
import { createConsoleStore } from '../../engine/editor/console.js';
import { buildContextMenu } from '../../engine/editor/context-menu.js';
import { stripHeavyAssets } from '../../engine/editor/fast-state.js';
import { createHistoryStack } from '../../engine/editor/history.js';
import { createKeymap } from '../../engine/editor/keymap.js';
import { createLayoutStore } from '../../engine/editor/layout.js';
import {
  addLightEntity,
  updateEntityLight,
  updateMaterialEmission,
  updateShadowSettings,
} from '../../engine/editor/lighting-controls.js';
import {
  assignMaterial,
  createMaterial,
  deleteMaterial,
  listMaterials,
  updateMaterial,
} from '../../engine/editor/materials.js';
import { buildOutlinerTree, reparentEntity } from '../../engine/editor/outliner.js';
import { analyzeTriangleHotspots } from '../../engine/editor/perf-profiler.js';
import { createPlayModeController } from '../../engine/editor/play-mode.js';
import { instantiatePrefab, PREFAB_CATALOG } from '../../engine/editor/prefabs.js';
import {
  applyEnvironmentPreset,
  ENVIRONMENT_PRESETS,
  insertRigPreset,
  RIG_PRESETS,
} from '../../engine/editor/presets.js';
import { auditWorld } from '../../engine/editor/scene-audit.js';
import {
  addCameraEntity,
  addEmptyEntity,
  setMainCamera,
  updateCameraComponent,
} from '../../engine/editor/scene-objects.js';
import {
  attachJsFileToEntity,
  attachScriptToEntity,
  listSceneScripts,
  removeEntityScript,
  SCRIPT_TEMPLATES,
  updateEntityScript,
  validateScriptCode,
} from '../../engine/editor/script-components.js';
import { createSelectionState } from '../../engine/editor/selection.js';
import {
  addUploadedTexture,
  assignTextureToMaterial,
  buildTextureCatalog,
} from '../../engine/editor/texture-library.js';
import { createUserPrefabLibrary } from '../../engine/editor/user-prefabs.js';
import { createViewportState } from '../../engine/editor/viewport-state.js';
import {
  updateWorldLighting,
  updateWorldMeta,
  updateWorldSky,
  updateWorldStars,
} from '../../engine/editor/world-settings.js';
import { snapValue } from '../../engine/gfx/gizmos.js';
import { eulerDegToQuat, quatToEulerDeg } from '../../engine/math/euler.js';
import { normalizeShadowConfig } from '../../engine/gfx/shadows.js';
import { compileWorld } from '../../engine/world/compile.js';
import { validateWorld } from '../../engine/world/validate.js';

// DOM Elements
const ideRoot = document.querySelector('[data-ide-root]');
const canvas = document.querySelector('[data-engine-canvas]');
const viewportEl = document.querySelector('[data-viewport]');
const entityListEl = document.querySelector('[data-entity-list]');
const entityCountEl = document.querySelector('[data-entity-count]');
const outlinerSearchEl = document.querySelector('[data-outliner-search]');
const outlinerFilterEl = document.querySelector('[data-outliner-filter]');
const inspectorEl = document.querySelector('[data-inspector]');
const bottomBodyEl = document.querySelector('[data-bottom-body]');
const consoleBadgeEl = document.querySelector('[data-console-badge]');
const auditBadgeEl = document.querySelector('[data-audit-badge]');
const toastEl = document.querySelector('[data-toast]');
const glbInput = document.querySelector('[data-ed-glb-input]');
const texInput = document.querySelector('[data-ed-tex-input]');
const audInput = document.querySelector('[data-ed-aud-input]');
const jsInput = document.querySelector('[data-ed-js-input]');
const projectSwitcherEl = document.querySelector('[data-project-switcher]');
const saveDiskBtn = document.querySelector('[data-ed-save-disk]');
const loadingOverlayEl = document.querySelector('[data-loading-overlay]');
const loadingTitleEl = document.querySelector('[data-loading-title]');
const loadingSubEl = document.querySelector('[data-loading-sub]');
const outlinerPanelEl = document.querySelector('[data-outliner-panel]');
let activeProjectSlug = new URLSearchParams(window.location.search).get('project') || '';
if (!activeProjectSlug && typeof window !== 'undefined' && window.location) {
  window.location.replace('/hub/');
}
const undoBtn = document.querySelector('[data-ed-undo]');
const redoBtn = document.querySelector('[data-ed-redo]');
const playBtn = document.querySelector('[data-ed-play]');
const stopBtn = document.querySelector('[data-ed-stop]');
const spaceBtn = document.querySelector('[data-ed-space]');
const snapBtn = document.querySelector('[data-ed-snap]');
const snapStepEl = document.querySelector('[data-ed-snap-step]');
const camPresetEl = document.querySelector('[data-cam-preset]');
const prefabSelect = document.querySelector('[data-add-prefab]');
const vpModePill = document.querySelector('[data-vp-mode-pill]');
const vpToolPill = document.querySelector('[data-vp-tool-pill]');
const vpSelPill = document.querySelector('[data-vp-sel-pill]');
const stToolEl = document.querySelector('[data-st-tool]');
const stSnapEl = document.querySelector('[data-st-snap]');
const stBudgetEl = document.querySelector('[data-st-budget]');
const paletteModal = document.querySelector('[data-palette-modal]');
const paletteInput = document.querySelector('[data-palette-input]');
const paletteList = document.querySelector('[data-palette-list]');
const ctxMenuEl = document.querySelector('[data-ctx-menu]');
const botToggleBtn = document.querySelector('[data-bot-toggle]');

// Core Editor Stores
const history = createHistoryStack(100);
const autosave = createAutosave();
const selection = createSelectionState();
const clipboard = createClipboard();
const viewportState = createViewportState();
viewportState.setTool('move'); // Ready for immediate X/Y/Z arrow dragging!
const bookmarks = createCameraBookmarks(9);
const consoleStore = createConsoleStore({ maxEntries: 250 });
const layoutStore = createLayoutStore();
const commands = createCommandRegistry();
const keymap = createKeymap();
const userPrefabs = createUserPrefabLibrary();
const playMode = createPlayModeController();
const audioStudio = createAudioStudio();

const collapsedIds = new Set();
let outlinerSearch = '';
let outlinerFilter = '';
let consoleLevelFilter = 'all';
let consoleSearch = '';
const assetFolders = createAssetFolderStore();
let currentAssetFolderId = null;
let pendingImportFolderId = null;
let draggedAssetId = null;
let assetSearch = '';
let activeScriptKey = null; // `${entityId}::${scriptId}`
let lastOrderedIds = [];
let entityCounter = 1;
let toastTimer = 0;
let paletteIndex = 0;
let paletteResults = [];
let savedEditorCamera = null;

function esc(str) {
  return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function showToast(msg, level = 'info') {
  if (toastEl) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 3000);
  }
  if (level === 'error') consoleStore.error('Editor', msg);
  else if (level === 'warn') consoleStore.warn('Editor', msg);
  else consoleStore.info('Editor', msg);
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ensureMaterial(spec, id, kind, color) {
  if (!spec.materials.some((m) => m.id === id)) {
    spec.materials.push({ id, kind, color, roughness: kind === 'emissive' ? 0.2 : 0.7 });
  }
}

function populatePrefabSelect() {
  if (!prefabSelect) return;
  prefabSelect.innerHTML = '<option value="">+ Add Prefab…</option>';
  for (const [key, item] of Object.entries(PREFAB_CATALOG)) {
    const opt = document.createElement('option');
    opt.value = `builtin:${key}`;
    opt.textContent = `+ ${item.label}`;
    prefabSelect.appendChild(opt);
  }
  const custom = userPrefabs.list();
  if (custom.length > 0) {
    const grp = document.createElement('optgroup');
    grp.label = 'My User Prefabs';
    for (const p of custom) {
      const opt = document.createElement('option');
      opt.value = `user:${p.id}`;
      opt.textContent = `★ ${p.name} (${p.entityCount})`;
      grp.appendChild(opt);
    }
    prefabSelect.appendChild(grp);
  }
}

function applyLayoutToDom() {
  const s = layoutStore.getState();
  ideRoot.style.setProperty('--left-w', `${s.leftWidth}px`);
  ideRoot.style.setProperty('--right-w', `${s.rightWidth}px`);
  ideRoot.style.setProperty('--bottom-h', `${s.bottomHeight}px`);
  ideRoot.classList.toggle('left-collapsed', Boolean(s.leftCollapsed));
  ideRoot.classList.toggle('right-collapsed', Boolean(s.rightCollapsed));
  ideRoot.classList.toggle('bottom-collapsed', Boolean(s.bottomCollapsed));
  botToggleBtn.textContent = s.bottomCollapsed ? '▴' : '▾';

  for (const btn of document.querySelectorAll('[data-insp-tab]')) {
    btn.classList.toggle('active', btn.dataset.inspTab === s.activeInspectorTab);
  }
  for (const btn of document.querySelectorAll('[data-bot-tab]')) {
    btn.classList.toggle('active', btn.dataset.botTab === s.activeBottomTab);
  }
}

function syncToolbarState() {
  if (undoBtn) undoBtn.disabled = !history.canUndo();
  if (redoBtn) redoBtn.disabled = !history.canRedo();

  const pm = playMode.getState();
  if (playBtn) {
    playBtn.setAttribute('aria-pressed', String(pm === 'playing'));
    playBtn.textContent = pm === 'playing' ? '❚❚ Pause' : '▶ Play';
  }
  if (stopBtn) stopBtn.disabled = pm === 'edit';
  if (vpModePill) vpModePill.textContent = pm.toUpperCase();

  const vs = viewportState.getState();
  for (const btn of document.querySelectorAll('[data-tool]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.tool === vs.tool));
  }
  if (spaceBtn) spaceBtn.textContent = vs.space === 'world' ? 'World' : 'Local';
  if (snapBtn) snapBtn.setAttribute('aria-pressed', String(vs.snap.enabled));
  if (vpToolPill) vpToolPill.textContent = `${vs.tool.toUpperCase()} · ${vs.space.toUpperCase()}`;
  if (vpSelPill) vpSelPill.textContent = `${selection.count()} selected`;
  if (stToolEl) stToolEl.textContent = vs.tool[0].toUpperCase() + vs.tool.slice(1);
  if (stSnapEl) stSnapEl.textContent = vs.snap.enabled ? `${vs.snap.translateStep}u` : 'Off';

  engine.setGizmoConfig({
    mode: vs.tool,
    space: vs.space,
    snapConfig: vs.snap,
  });
}

function syncInspectorTransformNumbers(res) {
  if (!res) return;
  if (res.position) {
    const px = inspectorEl.querySelector('[data-in-px]');
    const py = inspectorEl.querySelector('[data-in-py]');
    const pz = inspectorEl.querySelector('[data-in-pz]');
    if (px) px.value = Number(res.position[0].toFixed(3));
    if (py) py.value = Number(res.position[1].toFixed(3));
    if (pz) pz.value = Number(res.position[2].toFixed(3));
  }
  if (res.rotation) {
    const deg = quatToEulerDeg(res.rotation);
    const rx = inspectorEl.querySelector('[data-in-rx]');
    const ry = inspectorEl.querySelector('[data-in-ry]');
    const rz = inspectorEl.querySelector('[data-in-rz]');
    if (rx) rx.value = Number(deg[0].toFixed(1));
    if (ry) ry.value = Number(deg[1].toFixed(1));
    if (rz) rz.value = Number(deg[2].toFixed(1));
  }
  if (res.scale) {
    const sx = inspectorEl.querySelector('[data-in-sx]');
    const sy = inspectorEl.querySelector('[data-in-sy]');
    const sz = inspectorEl.querySelector('[data-in-sz]');
    if (sx) sx.value = Number(res.scale[0].toFixed(3));
    if (sy) sy.value = Number(res.scale[1].toFixed(3));
    if (sz) sz.value = Number(res.scale[2].toFixed(3));
  }
}

const engine = createEngine({
  canvas,
  onSceneLoaded() {
    if (history.size() === 0) {
      history.push(engine.getWorldSpecRef());
    }
    renderAll();
  },
  onSceneError(errors) {
    showToast(`Validation error: ${errors[0] || 'Invalid edit'}`, 'error');
  },
  onEntityPicked(id) {
    if (id) selection.select(id);
    else selection.clear();
    syncToolbarState();
    renderOutliner();
    renderInspector();
  },
  onGizmoChange(_entityId, res) {
    // 60 FPS live numeric sync without rebuilding DOM or GPU!
    syncInspectorTransformNumbers(res);
  },
  onGizmoCommit(summary) {
    // One lightweight history snapshot after drag finishes
    history.push(engine.getWorldSpecRef());
    const { lightSpec } = stripHeavyAssets(engine.getWorldSpecRef());
    autosave.save(lightSpec);
    syncToolbarState();
    showToast(`Moved via ${summary.axis.toUpperCase()} gizmo (${summary.mode})`);
  },
});

engine.setSimulationPaused(true);
engine.start();
syncToolbarState();
consoleStore.info('Engine', 'Voidwright Studio v3.0 ready (Zero-Freeze · Live Gizmos · Scripts · Audio Import)');

async function commitWorld(nextSpec, nextSelectedIds = null, recordHistory = true) {
  const check = validateWorld(nextSpec);
  if (!check.ok) {
    showToast(`Blocked invalid edit: ${check.errors[0]}`, 'error');
    return false;
  }
  const res = await engine.loadScene(nextSpec);
  if (res.ok) {
    const ref = engine.getWorldSpecRef();
    if (recordHistory) history.push(ref);
    // Only autosave lightweight scenes (skip multi-MB embedded meshes to avoid freezing localStorage)
    const { lightSpec, assets } = stripHeavyAssets(ref);
    if (!assets.meshes || assets.meshes.length === 0) {
      autosave.save(lightSpec);
    }
    if (Array.isArray(nextSelectedIds)) {
      if (nextSelectedIds.length === 0) selection.clear();
      else {
        selection.clear();
        for (const id of nextSelectedIds) selection.toggle(id);
      }
      engine.selectEntity(selection.getPrimary());
    } else if (typeof nextSelectedIds === 'string') {
      selection.select(nextSelectedIds);
      engine.selectEntity(nextSelectedIds);
    }
    renderAll();
  }
  return res.ok;
}

// Populate static dropdowns
populatePrefabSelect();
for (const [key, preset] of Object.entries(CAMERA_PRESETS)) {
  const opt = document.createElement('option');
  opt.value = key;
  opt.textContent = preset.label;
  camPresetEl.appendChild(opt);
}

async function saveSceneToDisk() {
  if (!activeProjectSlug) {
    showToast('Open a project from ← Hub to save directly to disk (or use Save JSON)', 'warn');
    return false;
  }
  const spec = engine.getWorldSpecRef();
  const check = validateWorld(spec);
  if (!check.ok) {
    showToast(`Cannot save to disk: ${check.errors[0]}`, 'error');
    return false;
  }
  try {
    const resp = await fetch(`/api/projects/${encodeURIComponent(activeProjectSlug)}/scenes/main`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(spec),
    });
    const data = await resp.json();
    if (!resp.ok || !data.ok) throw new Error(data.error || `HTTP ${resp.status}`);
    showToast(`Saved "${activeProjectSlug}/scenes/main.world.json" to disk`);
    return true;
  } catch (err) {
    showToast(`Disk save failed: ${err.message}`, 'error');
    return false;
  }
}

function showLoadingScreen(title, sub = 'Loading scene, materials, and WebGL2 resources…') {
  if (!loadingOverlayEl) return;
  if (loadingTitleEl) loadingTitleEl.textContent = title;
  if (loadingSubEl) loadingSubEl.textContent = sub;
  loadingOverlayEl.hidden = false;
}

function hideLoadingScreen() {
  if (loadingOverlayEl) loadingOverlayEl.hidden = true;
}

async function refreshProjectSwitcher() {
  if (!projectSwitcherEl) return;
  try {
    const resp = await fetch('/api/projects');
    const data = await resp.json();
    const list = (data && data.ok && Array.isArray(data.projects)) ? data.projects : [];
    projectSwitcherEl.innerHTML = '';
    let found = false;
    for (const proj of list) {
      const opt = document.createElement('option');
      opt.value = proj.slug;
      opt.textContent = proj.name || proj.slug;
      if (proj.slug === activeProjectSlug) { opt.selected = true; found = true; }
      projectSwitcherEl.appendChild(opt);
    }
    if (!found && activeProjectSlug) {
      const opt = document.createElement('option');
      opt.value = activeProjectSlug;
      opt.textContent = activeProjectSlug;
      opt.selected = true;
      projectSwitcherEl.prepend(opt);
    }
  } catch (_) {
    if (activeProjectSlug) {
      projectSwitcherEl.innerHTML = `<option value="${esc(activeProjectSlug)}" selected>${esc(activeProjectSlug)}</option>`;
    }
  }
}

async function loadProjectFromDisk(slug, withOverlay = true) {
  if (!slug) return;
  if (withOverlay) showLoadingScreen(`Loading "${slug}"…`, 'Reading scene & assets from local disk');
  try {
    const resp = await fetch(`/api/projects/${encodeURIComponent(slug)}/scenes/main`);
    const data = await resp.json();
    if (data && data.ok && data.world) {
      activeProjectSlug = slug;
      if (typeof window !== 'undefined' && window.history && window.history.replaceState) {
        window.history.replaceState(null, '', `/editor/index.html?project=${encodeURIComponent(slug)}`);
      }
      const res = await engine.loadScene(data.world);
      if (res.ok) {
        history.clear();
        history.push(engine.getWorldSpecRef());
        selection.clear();
        engine.selectEntity(null);
        document.title = `${slug} — Voidwright Studio`;
        consoleStore.info('Project', `Loaded local project "${slug}" from disk`);
        renderAll();
      }
    } else {
      showToast(`Project "${slug}" not found on disk`, 'warn');
    }
  } catch (err) {
    showToast(`Failed to load project: ${err.message}`, 'error');
  } finally {
    if (withOverlay) setTimeout(hideLoadingScreen, 180);
    refreshProjectSwitcher();
  }
}

if (saveDiskBtn) saveDiskBtn.addEventListener('click', saveSceneToDisk);
if (projectSwitcherEl) {
  projectSwitcherEl.addEventListener('change', () => {
    const nextSlug = projectSwitcherEl.value;
    if (nextSlug && nextSlug !== activeProjectSlug) {
      loadProjectFromDisk(nextSlug, true);
    }
  });
}
if (activeProjectSlug) {
  loadProjectFromDisk(activeProjectSlug, true);
}

// --- Rendering (all read-only renders use engine.getWorldSpecRef() — 0.00 ms!) ---

function renderOutliner() {
  const spec = engine.getWorldSpecRef();
  const { rows } = buildOutlinerTree(spec, {
    search: outlinerSearch,
    primFilter: outlinerFilter,
    collapsedIds,
  });
  lastOrderedIds = rows.map((r) => r.id);
  entityCountEl.textContent = String(spec.entities.length);
  entityListEl.innerHTML = '';

  const primaryId = selection.getPrimary();
  for (const row of rows) {
    const ent = spec.entities.find((e) => e.id === row.id);
    const li = document.createElement('li');
    li.style.paddingLeft = `${6 + row.depth * 14}px`;
    if (selection.has(row.id)) li.classList.add('selected');
    if (row.id === primaryId) li.classList.add('primary');
    li.dataset.entityId = row.id;

    const toggle = document.createElement('span');
    toggle.className = 'vw-tree-toggle';
    toggle.textContent = row.hasChildren ? (row.collapsed ? '▸' : '▾') : '·';
    if (row.hasChildren) {
      toggle.addEventListener('click', (e) => {
        e.stopPropagation();
        if (collapsedIds.has(row.id)) collapsedIds.delete(row.id);
        else collapsedIds.add(row.id);
        renderOutliner();
      });
    }

    const icon = ent && ent.camera ? '🎥 ' : ent && ent.isGroupRoot ? '📁 ' : '';
    const name = document.createElement('span');
    name.className = 'vw-tree-name';
    name.textContent = icon + (row.name || row.id);

    const meta = document.createElement('span');
    meta.className = 'vw-tree-meta';
    meta.textContent = ent && ent.camera ? (ent.camera.isMain ? 'cam★' : 'cam')
      : ent && ent.isGroupRoot ? 'group'
        : ent && ent.light ? (ent.light.type || 'point')
          : row.prim;

    li.append(toggle, name, meta);
    li.addEventListener('click', (e) => {
      if (e.shiftKey) selection.selectRange(lastOrderedIds, row.id);
      else if (e.ctrlKey || e.metaKey) selection.toggle(row.id);
      else selection.select(row.id);
      engine.selectEntity(selection.getPrimary());
      syncToolbarState();
      renderOutliner();
      renderInspector();
    });
    li.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (!selection.has(row.id)) {
        selection.select(row.id);
        engine.selectEntity(row.id);
        syncToolbarState();
        renderOutliner();
        renderInspector();
      }
      openContextMenu(e.clientX, e.clientY, 'entity');
    });
    entityListEl.appendChild(li);
  }
}

function renderInspector() {
  const tab = layoutStore.getState().activeInspectorTab;
  if (tab === 'materials') return renderMaterialsInspector();
  if (tab === 'world') return renderWorldInspector();
  return renderEntityInspector();
}

function renderEntityInspector() {
  const spec = engine.getWorldSpecRef();
  const selIds = selection.getSelectedIds();
  if (selIds.length === 0) {
    inspectorEl.innerHTML = '<p style="color:var(--muted)">Select an entity, Empty group, or Camera to inspect transforms, drag X/Y/Z arrows in the viewport, or attach Unity-style JS scripts.</p>';
    return;
  }

  if (selIds.length > 1) {
    const centroid = selection.computeCentroid(spec.entities);
    inspectorEl.innerHTML = `
      <div class="vw-section">
        <div class="vw-section-title">Multi-Selection (${selIds.length} entities)</div>
        <div style="color:var(--muted);margin-bottom:8px">Centroid: ${centroid ? centroid.map((n) => n.toFixed(1)).join(', ') : '—'}</div>
        <div class="vw-btn-grid">
          <button type="button" data-batch="align-x">Align X</button>
          <button type="button" data-batch="align-y">Align Y</button>
          <button type="button" data-batch="align-z">Align Z</button>
          <button type="button" data-batch="dist-x">Distribute X</button>
          <button type="button" data-batch="floor">Snap to Floor</button>
          <button type="button" data-batch="snap">Snap to Grid</button>
          <button type="button" data-batch="reset">Reset Transform</button>
          <button type="button" data-batch="dup">Duplicate All</button>
          <button type="button" data-batch="del">Delete All</button>
        </div>
      </div>
    `;
    for (const btn of inspectorEl.querySelectorAll('[data-batch]')) {
      btn.addEventListener('click', () => runBatchOp(btn.dataset.batch));
    }
    return;
  }

  const ent = spec.entities.find((e) => e.id === selIds[0]);
  if (!ent) return;

  const spinBh = (ent.behaviours || []).find((b) => b.type === 'spin');
  const bobBh = (ent.behaviours || []).find((b) => b.type === 'bob');
  const scaleArr = Array.isArray(ent.scale) ? ent.scale : [ent.scale ?? 1, ent.scale ?? 1, ent.scale ?? 1];
  const rotQuat = Array.isArray(ent.rotation) && ent.rotation.length === 4 ? ent.rotation : [0, 0, 0, 1];
  const rotDeg = quatToEulerDeg(rotQuat);
  const currentColor = ent.color || (spec.materials.find((m) => m.id === ent.material)?.color) || '#9a63ff';
  const lightType = ent.light ? (ent.light.type || 'point') : 'none';
  const colliderShape = ent.collider ? (ent.collider.shape || 'sphere') : 'none';
  const audioClip = ent.audio ? (ent.audio.clip || '') : '';
  const allClips = listAllClips(spec);
  const attachedScripts = Array.isArray(ent.scripts) ? ent.scripts : [];

  const parentOpts = [`<option value="">(Scene Root)</option>`]
    .concat(
      spec.entities
        .filter((other) => other.id !== ent.id)
        .map((other) => `<option value="${esc(other.id)}" ${ent.parent === other.id ? 'selected' : ''}>${esc(other.name || other.id)}</option>`),
    )
    .join('');
  const matOpts = spec.materials
    .map((m) => `<option value="${esc(m.id)}" ${ent.material === m.id ? 'selected' : ''}>${esc(m.id)} (${m.kind})</option>`)
    .join('');
  const clipOpts = [`<option value="">(None)</option>`]
    .concat(allClips.map((c) => `<option value="${esc(c.id)}" ${audioClip === c.id ? 'selected' : ''}>${esc(c.label || c.name || c.id)} (${c.category})</option>`))
    .join('');
  const scriptTplOpts = Object.values(SCRIPT_TEMPLATES)
    .map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`)
    .join('');

  const cameraSection = ent.camera ? `
    <div class="vw-section">
      <div class="vw-section-title">🎥 Camera Component</div>
      <div class="vw-field"><label>FOV (degrees)</label><input type="number" min="20" max="120" step="5" data-cam-fov value="${ent.camera.fov ?? 60}"></div>
      <div class="vw-field">
        <label>Camera Mode</label>
        <select data-cam-mode>
          <option value="follow" ${ent.camera.mode === 'follow' ? 'selected' : ''}>Follow Parent</option>
          <option value="first-person" ${ent.camera.mode === 'first-person' ? 'selected' : ''}>First-Person</option>
          <option value="fixed" ${ent.camera.mode === 'fixed' ? 'selected' : ''}>Fixed</option>
        </select>
      </div>
      <button type="button" data-cam-main style="width:100%" aria-pressed="${Boolean(ent.camera.isMain)}">${ent.camera.isMain ? '★ Main Play Camera' : 'Set as Main Play Camera'}</button>
    </div>
  ` : '';

  inspectorEl.innerHTML = `
    <div class="vw-section">
      <div class="vw-section-title">Identity & Hierarchy</div>
      <div class="vw-field"><label>Name</label><input type="text" data-in-name value="${esc(ent.name || ent.id)}"></div>
      <div class="vw-field"><label>Parent (attach Camera/Props here)</label><select data-in-parent>${parentOpts}</select></div>
      <button type="button" data-ed-save-prefab style="width:100%">★ Save Subtree as User Prefab</button>
    </div>
    ${cameraSection}
    <div class="vw-section">
      <div class="vw-section-title">Transform (Instant Live)</div>
      <div class="vw-field">
        <label>Position</label>
        <div class="vw-vec3">
          <div class="vw-axis-group"><span class="vw-axis-x">X</span><input type="number" step="0.5" data-in-px value="${Number(ent.position[0].toFixed(3))}"></div>
          <div class="vw-axis-group"><span class="vw-axis-y">Y</span><input type="number" step="0.5" data-in-py value="${Number(ent.position[1].toFixed(3))}"></div>
          <div class="vw-axis-group"><span class="vw-axis-z">Z</span><input type="number" step="0.5" data-in-pz value="${Number(ent.position[2].toFixed(3))}"></div>
        </div>
      </div>
      <div class="vw-field">
        <label>Rotation (Deg)</label>
        <div class="vw-vec3">
          <div class="vw-axis-group"><span class="vw-axis-x">X</span><input type="number" step="5" data-in-rx value="${Number(rotDeg[0].toFixed(1))}"></div>
          <div class="vw-axis-group"><span class="vw-axis-y">Y</span><input type="number" step="5" data-in-ry value="${Number(rotDeg[1].toFixed(1))}"></div>
          <div class="vw-axis-group"><span class="vw-axis-z">Z</span><input type="number" step="5" data-in-rz value="${Number(rotDeg[2].toFixed(1))}"></div>
        </div>
      </div>
      <div class="vw-field">
        <label>Scale</label>
        <div class="vw-vec3">
          <div class="vw-axis-group"><span class="vw-axis-x">X</span><input type="number" step="0.1" min="0.05" data-in-sx value="${Number(scaleArr[0].toFixed(3))}"></div>
          <div class="vw-axis-group"><span class="vw-axis-y">Y</span><input type="number" step="0.1" min="0.05" data-in-sy value="${Number(scaleArr[1].toFixed(3))}"></div>
          <div class="vw-axis-group"><span class="vw-axis-z">Z</span><input type="number" step="0.1" min="0.05" data-in-sz value="${Number(scaleArr[2].toFixed(3))}"></div>
        </div>
      </div>
    </div>
    <div class="vw-section">
      <div class="vw-section-title">Scripts (.js Components · Unity-Style)</div>
      <div style="display:flex;gap:4px;margin-bottom:6px">
        <select data-sc-tpl style="flex:1">${scriptTplOpts}</select>
        <button type="button" data-sc-add>+ Template</button>
        <button type="button" data-sc-file title="Attach a local .js script file">+ .js</button>
      </div>
      ${attachedScripts.length === 0
        ? '<div style="font-size:10px;color:var(--muted)">No scripts attached. Attach a template or custom JS script, then press ▶ Play.</div>'
        : attachedScripts.map((sc) => `
          <div class="vw-mat-card" style="padding:4px 6px">
            <span style="flex:1;font-weight:700">${esc(sc.name)}</span>
            <button type="button" data-sc-edit="${esc(sc.id)}">Edit</button>
            <button type="button" data-sc-del="${esc(sc.id)}">✕</button>
          </div>
        `).join('')}
    </div>
    <div class="vw-section">
      <div class="vw-section-title">Appearance & Blender Light</div>
      <div class="vw-field"><label>Material</label><select data-in-mat>${matOpts}</select></div>
      <div class="vw-field"><label>Tint Colour</label><input type="color" data-in-color value="${esc(currentColor)}"></div>
      <div class="vw-field">
        <label>Light Type</label>
        <select data-in-light-type>
          <option value="none" ${lightType === 'none' ? 'selected' : ''}>Off (No Light)</option>
          <option value="sun" ${lightType === 'sun' ? 'selected' : ''}>Sun (Directional + Shadows)</option>
          <option value="point" ${lightType === 'point' ? 'selected' : ''}>Point Lamp</option>
          <option value="spot" ${lightType === 'spot' ? 'selected' : ''}>Spotlight Cone</option>
        </select>
      </div>
      <div class="vw-field"><label>Light Intensity</label><input type="number" step="0.2" min="0" max="10" data-in-light-int value="${ent.light ? ent.light.intensity : 1.5}"></div>
    </div>
    <div class="vw-section">
      <div class="vw-section-title">Components (Physics & Audio)</div>
      <div class="vw-field">
        <label>Physics Collider</label>
        <select data-in-collider>
          <option value="none" ${colliderShape === 'none' ? 'selected' : ''}>None</option>
          <option value="sphere" ${colliderShape === 'sphere' ? 'selected' : ''}>Sphere Collider</option>
          <option value="aabb" ${colliderShape === 'aabb' ? 'selected' : ''}>Box (AABB) Collider</option>
        </select>
      </div>
      <div class="vw-field"><label>Spatial Audio Clip</label><select data-in-audio>${clipOpts}</select></div>
      <div class="vw-field"><label>Spin Speed (rad/s)</label><input type="number" step="0.1" data-in-spin value="${spinBh ? spinBh.speed : 0}"></div>
      <div class="vw-field"><label>Bob Amplitude</label><input type="number" step="0.1" min="0" data-in-bob value="${bobBh ? bobBh.amplitude : 0}"></div>
    </div>
    <div class="vw-section">
      <div class="vw-section-title">Object Tools & Spawners</div>
      <div class="vw-btn-grid">
        <button type="button" data-ed-floor>Snap to Floor</button>
        <button type="button" data-ed-focus-one>Focus (F)</button>
        <button type="button" data-ed-grid-spawn>Array Grid 3×3</button>
        <button type="button" data-ed-circle-spawn>Array Circle (6)</button>
        <button type="button" data-ed-dup>Duplicate</button>
        <button type="button" data-ed-del>Delete</button>
      </div>
    </div>
  `;

  // Instant zero-freeze O(1) live transform updates while typing/stepping position or scale!
  function applyLiveTransform() {
    const snap = viewportState.getSnapConfig();
    const step = snap.enabled ? snap.translateStep : 0;
    const position = [
      snapValue(Number(inspectorEl.querySelector('[data-in-px]').value) || 0, step),
      snapValue(Number(inspectorEl.querySelector('[data-in-py]').value) || 0, step),
      snapValue(Number(inspectorEl.querySelector('[data-in-pz]').value) || 0, step),
    ];
    const rx = Number(inspectorEl.querySelector('[data-in-rx]').value) || 0;
    const ry = Number(inspectorEl.querySelector('[data-in-ry]').value) || 0;
    const rz = Number(inspectorEl.querySelector('[data-in-rz]').value) || 0;
    const rotation = Array.from(eulerDegToQuat(rx, ry, rz));
    const scale = [
      Math.max(0.05, Number(inspectorEl.querySelector('[data-in-sx]').value) || 1),
      Math.max(0.05, Number(inspectorEl.querySelector('[data-in-sy]').value) || 1),
      Math.max(0.05, Number(inspectorEl.querySelector('[data-in-sz]').value) || 1),
    ];
    engine.updateEntityTransformLive(ent.id, { position, rotation, scale });
  }

  for (const sel of ['[data-in-px]', '[data-in-py]', '[data-in-pz]', '[data-in-rx]', '[data-in-ry]', '[data-in-rz]', '[data-in-sx]', '[data-in-sy]', '[data-in-sz]']) {
    const el = inspectorEl.querySelector(sel);
    el.addEventListener('input', applyLiveTransform);
    el.addEventListener('change', () => {
      applyLiveTransform();
      history.push(engine.getWorldSpecRef());
      syncToolbarState();
    });
  }

  async function applyNonTransformChanges() {
    let next = engine.getWorldSpec();
    const target = next.entities.find((e) => e.id === ent.id);
    if (!target) return;

    target.name = inspectorEl.querySelector('[data-in-name]').value.trim() || target.id;
    target.material = inspectorEl.querySelector('[data-in-mat]').value;
    target.color = inspectorEl.querySelector('[data-in-color]').value;

    const spin = Number(inspectorEl.querySelector('[data-in-spin]').value) || 0;
    const bob = Number(inspectorEl.querySelector('[data-in-bob]').value) || 0;
    const bhs = [];
    if (spin !== 0) bhs.push({ type: 'spin', axis: [0, 1, 0], speed: spin });
    if (bob > 0) bhs.push({ type: 'bob', axis: [0, 1, 0], amplitude: bob, speed: 1.6 });
    target.behaviours = bhs;

    const newLightType = inspectorEl.querySelector('[data-in-light-type]').value;
    const rawLightInt = Number(inspectorEl.querySelector('[data-in-light-int]').value);
    const newLightInt = Number.isFinite(rawLightInt) && rawLightInt >= 0 ? rawLightInt : 1.5;
    const lr = updateEntityLight(next, ent.id, newLightType === 'none' ? null : {
      type: newLightType,
      color: target.color,
      intensity: newLightInt,
    });
    if (lr.ok) next = lr.worldSpec;

    const colVal = inspectorEl.querySelector('[data-in-collider]').value;
    const cr = setColliderComponent(next, ent.id, colVal === 'none' ? null : { shape: colVal, radius: 1, halfExtents: [1, 1, 1] });
    if (cr.ok) next = cr.worldSpec;

    const audVal = inspectorEl.querySelector('[data-in-audio]').value;
    const ar = setAudioEmitterComponent(next, ent.id, audVal ? { clip: audVal, volume: 0.8, maxDistance: 30, loop: false } : null);
    if (ar.ok) next = ar.worldSpec;

    const newParent = inspectorEl.querySelector('[data-in-parent]').value || null;
    if ((target.parent || null) !== newParent) {
      const rp = reparentEntity(next, ent.id, newParent);
      if (!rp.ok) {
        showToast(rp.error || 'Cannot reparent entity', 'error');
        renderInspector();
        return;
      }
      next = rp.worldSpec;
    }

    await commitWorld(next, ent.id);
  }

  for (const sel of ['[data-in-name]', '[data-in-parent]', '[data-in-mat]', '[data-in-color]', '[data-in-light-type]', '[data-in-light-int]', '[data-in-collider]', '[data-in-audio]', '[data-in-spin]', '[data-in-bob]']) {
    const el = inspectorEl.querySelector(sel);
    if (el) el.addEventListener('change', applyNonTransformChanges);
  }

  if (ent.camera) {
    inspectorEl.querySelector('[data-cam-fov]').addEventListener('change', async (e) => {
      const res = updateCameraComponent(engine.getWorldSpec(), ent.id, { fov: Number(e.target.value) || 60 });
      if (res.ok) await commitWorld(res.worldSpec, ent.id);
    });
    inspectorEl.querySelector('[data-cam-mode]').addEventListener('change', async (e) => {
      const res = updateCameraComponent(engine.getWorldSpec(), ent.id, { mode: e.target.value });
      if (res.ok) await commitWorld(res.worldSpec, ent.id);
    });
    inspectorEl.querySelector('[data-cam-main]').addEventListener('click', async () => {
      const res = setMainCamera(engine.getWorldSpec(), ent.id);
      if (res.ok) {
        await commitWorld(res.worldSpec, ent.id);
        showToast(`Set ${ent.name} as Main Play Camera`);
      }
    });
  }

  // Script attach / edit / delete
  inspectorEl.querySelector('[data-sc-file]').addEventListener('click', () => {
    if (jsInput) jsInput.click();
  });
  inspectorEl.querySelector('[data-sc-add]').addEventListener('click', async () => {
    const tplId = inspectorEl.querySelector('[data-sc-tpl]').value;
    const res = attachScriptToEntity(engine.getWorldSpec(), ent.id, { templateId: tplId });
    if (res.ok) {
      activeScriptKey = `${ent.id}::${res.script.id}`;
      layoutStore.setActiveBottomTab('scripts');
      await commitWorld(res.worldSpec, ent.id);
      showToast(`Attached script "${res.script.name}" to ${ent.name}`);
    } else {
      showToast(res.error || 'Could not attach script', 'error');
    }
  });
  for (const btn of inspectorEl.querySelectorAll('[data-sc-edit]')) {
    btn.addEventListener('click', () => {
      activeScriptKey = `${ent.id}::${btn.dataset.scEdit}`;
      layoutStore.setActiveBottomTab('scripts');
      applyLayoutToDom();
      renderBottomDrawer();
    });
  }
  for (const btn of inspectorEl.querySelectorAll('[data-sc-del]')) {
    btn.addEventListener('click', async () => {
      const res = removeEntityScript(engine.getWorldSpec(), ent.id, btn.dataset.scDel);
      if (res.ok) {
        await commitWorld(res.worldSpec, ent.id);
        showToast('Removed script from entity');
      }
    });
  }

  inspectorEl.querySelector('[data-ed-save-prefab]').addEventListener('click', () => {
    const res = userPrefabs.saveFromSelection(engine.getWorldSpecRef(), ent.id, ent.name || ent.id);
    if (res.ok) {
      populatePrefabSelect();
      showToast(`Saved User Prefab "${res.prefab.name}" (${res.prefab.entityCount} entity/s)`);
      renderBottomDrawer();
    } else {
      showToast(res.error || 'Failed to save prefab', 'error');
    }
  });
  inspectorEl.querySelector('[data-ed-floor]').addEventListener('click', () => runBatchOp('floor'));
  inspectorEl.querySelector('[data-ed-focus-one]').addEventListener('click', () => focusSelection());
  inspectorEl.querySelector('[data-ed-grid-spawn]').addEventListener('click', async () => {
    const res = spawnObjectPattern(engine.getWorldSpec(), ent.id, { mode: 'grid', countX: 3, countZ: 3, spacing: 3 });
    if (res.ok) {
      await commitWorld(res.worldSpec, res.addedIds);
      showToast(`Spawned 3×3 grid (${res.addedIds.length} objects)`);
    }
  });
  inspectorEl.querySelector('[data-ed-circle-spawn]').addEventListener('click', async () => {
    const res = spawnObjectPattern(engine.getWorldSpec(), ent.id, { mode: 'circle', countX: 6, radius: 6 });
    if (res.ok) {
      await commitWorld(res.worldSpec, res.addedIds);
      showToast(`Spawned radial ring (${res.addedIds.length} objects)`);
    }
  });
  inspectorEl.querySelector('[data-ed-dup]').addEventListener('click', () => runBatchOp('dup'));
  inspectorEl.querySelector('[data-ed-del]').addEventListener('click', () => runBatchOp('del'));
}

function renderMaterialsInspector() {
  const spec = engine.getWorldSpecRef();
  const mats = listMaterials(spec);
  const textures = buildTextureCatalog(spec);
  const texOptsHtml = (cur) => ['<option value="">(No Texture)</option>']
    .concat(textures.map((t) => `<option value="${esc(t.id)}" ${cur === t.id ? 'selected' : ''}>${esc(t.name)} (${t.source})</option>`))
    .join('');

  inspectorEl.innerHTML = `
    <div class="vw-section">
      <div class="vw-section-title">Create Material & Textures</div>
      <div class="vw-btn-grid">
        <button type="button" data-mat-add="lit">+ Lit Material</button>
        <button type="button" data-mat-add="emissive">+ Emissive Lamp</button>
      </div>
      <button type="button" data-tex-upload style="width:100%;margin-top:5px">+ Upload Texture (.png / .jpg)</button>
    </div>
    <div class="vw-section">
      <div class="vw-section-title">Scene Materials (${mats.length})</div>
      <div data-mat-list></div>
    </div>
  `;

  inspectorEl.querySelector('[data-tex-upload]').addEventListener('click', () => texInput.click());

  for (const btn of inspectorEl.querySelectorAll('[data-mat-add]')) {
    btn.addEventListener('click', async () => {
      const kind = btn.dataset.matAdd;
      const res = createMaterial(engine.getWorldSpec(), {
        kind,
        color: kind === 'emissive' ? '#ffdd88' : '#8c6eff',
      });
      if (!res.ok) return showToast(res.error || 'Failed to create material', 'error');
      let next = res.worldSpec;
      if (kind === 'emissive') {
        const er = updateMaterialEmission(next, res.material.id, 2.2);
        if (er.ok) next = er.worldSpec;
      }
      await commitWorld(next);
      showToast(`Created ${kind} material ${res.material.id}`);
    });
  }

  const listEl = inspectorEl.querySelector('[data-mat-list]');
  for (const m of mats) {
    const emissionVal = Number.isFinite(m.emissionStrength) ? m.emissionStrength : (m.kind === 'emissive' ? 1.8 : 0);
    const card = document.createElement('div');
    card.className = 'vw-mat-card';
    card.style.flexDirection = 'column';
    card.style.alignItems = 'stretch';
    card.innerHTML = `
      <div style="display:flex;align-items:center;gap:6px">
        <span class="vw-swatch" style="background:${esc(m.color)}"></span>
        <div style="flex:1;min-width:0">
          <div style="font-weight:700;overflow:hidden;text-overflow:ellipsis">${esc(m.id)}</div>
          <div style="font-size:10px;color:var(--muted)">${m.kind} · used by ${m.usageCount}</div>
        </div>
        <input type="color" value="${esc(m.color)}" style="width:30px;height:22px" data-mat-col>
        <button type="button" data-mat-apply title="Assign to selected">Use</button>
        <button type="button" data-mat-del title="Delete">✕</button>
      </div>
      <div style="display:flex;gap:4px;align-items:center;margin-top:4px">
        <span style="font-size:10px;color:var(--muted)">Lamp:</span>
        <input type="range" min="0" max="5" step="0.2" value="${emissionVal}" data-mat-emit style="flex:1">
        <span style="font-size:10px;width:24px">${emissionVal.toFixed(1)}</span>
      </div>
      <select data-mat-tex style="margin-top:4px;width:100%">${texOptsHtml(m.textureId || '')}</select>
    `;
    card.querySelector('[data-mat-col]').addEventListener('change', async (e) => {
      const res = updateMaterial(engine.getWorldSpec(), m.id, { color: e.target.value });
      if (res.ok) await commitWorld(res.worldSpec);
    });
    card.querySelector('[data-mat-emit]').addEventListener('change', async (e) => {
      const val = Number(e.target.value) || 0;
      const res = updateMaterialEmission(engine.getWorldSpec(), m.id, val);
      if (res.ok) {
        await commitWorld(res.worldSpec);
        showToast(val > 0 ? `${m.id} emitting lamp light (${val.toFixed(1)})` : `${m.id} set to lit`);
      }
    });
    card.querySelector('[data-mat-tex]').addEventListener('change', async (e) => {
      const tid = e.target.value || null;
      const res = assignTextureToMaterial(engine.getWorldSpec(), m.id, tid);
      if (res.ok) {
        await commitWorld(res.worldSpec);
        showToast(tid ? `Assigned texture ${tid}` : `Cleared texture on ${m.id}`);
      }
    });
    card.querySelector('[data-mat-apply]').addEventListener('click', async () => {
      const ids = selection.getSelectedIds();
      if (ids.length === 0) return showToast('Select at least one entity first', 'warn');
      const res = assignMaterial(engine.getWorldSpec(), ids, m.id, { syncColor: true });
      if (res.ok) {
        await commitWorld(res.worldSpec, ids);
        showToast(`Assigned ${m.id} to ${ids.length} entity(s)`);
      }
    });
    card.querySelector('[data-mat-del]').addEventListener('click', async () => {
      const res = deleteMaterial(engine.getWorldSpec(), m.id);
      if (!res.ok) return showToast(res.error || 'Material is in use', 'warn');
      await commitWorld(res.worldSpec);
      showToast(`Deleted material ${m.id}`);
    });
    listEl.appendChild(card);
  }
}

function renderWorldInspector() {
  const spec = engine.getWorldSpecRef();
  const meta = spec.meta || {};
  const sky = spec.sky || {};
  const stars = spec.stars || {};
  const lighting = spec.lighting || {};
  const sh = normalizeShadowConfig(spec.shadows);

  const envBtns = Object.entries(ENVIRONMENT_PRESETS)
    .map(([k, p]) => `<button type="button" data-env-preset="${esc(k)}">${esc(p.label)}</button>`)
    .join('');
  const rigBtns = Object.entries(RIG_PRESETS)
    .map(([k, p]) => `<button type="button" data-rig-preset="${esc(k)}">+ ${esc(p.label)}</button>`)
    .join('');

  inspectorEl.innerHTML = `
    <div class="vw-section">
      <div class="vw-section-title">Shadows & Performance Control</div>
      <div class="vw-field">
        <label>Shadow Quality (Phone-Safe Budget)</label>
        <select data-sh-qual>
          <option value="off" ${!sh.enabled || sh.quality === 'off' ? 'selected' : ''}>Off (Fastest)</option>
          <option value="low" ${sh.enabled && sh.quality === 'low' ? 'selected' : ''}>Low (512px)</option>
          <option value="medium" ${sh.enabled && sh.quality === 'medium' ? 'selected' : ''}>Medium (1024px)</option>
          <option value="high" ${sh.enabled && sh.quality === 'high' ? 'selected' : ''}>High (2048px)</option>
        </select>
      </div>
      <div class="vw-field">
        <label>Shadow Intensity (${Math.round(sh.intensity * 100)}%)</label>
        <input type="range" min="0" max="1" step="0.05" value="${sh.intensity}" data-sh-int style="width:100%">
      </div>
    </div>
    <div class="vw-section">
      <div class="vw-section-title">World Metadata</div>
      <div class="vw-field"><label>World Name</label><input type="text" data-w-name value="${esc(meta.name || '')}"></div>
      <div class="vw-field"><label>Description (max 128)</label><input type="text" maxlength="128" data-w-desc value="${esc(meta.description || '')}"></div>
    </div>
    <div class="vw-section">
      <div class="vw-section-title">Sky, Stars & Ambient</div>
      <div class="vw-field"><label>Sky Base Colour</label><input type="color" data-w-sky value="${esc(sky.baseColor || '#05020f')}"></div>
      <div class="vw-field"><label>Star Count (0..20000)</label><input type="number" min="0" max="20000" step="500" data-w-stars value="${stars.count ?? 6000}"></div>
      <div class="vw-field"><label>Ambient Light</label><input type="color" data-w-amb value="${esc(lighting.ambient || '#282040')}"></div>
    </div>
    <div class="vw-section">
      <div class="vw-section-title">Environment Presets</div>
      <div class="vw-btn-grid">${envBtns}</div>
    </div>
    <div class="vw-section">
      <div class="vw-section-title">Insert Starter Rig</div>
      <div class="vw-btn-row">${rigBtns}</div>
    </div>
  `;

  inspectorEl.querySelector('[data-sh-qual]').addEventListener('change', async (e) => {
    const q = e.target.value;
    const res = updateShadowSettings(engine.getWorldSpec(), { enabled: q !== 'off', quality: q });
    if (res.ok) {
      await commitWorld(res.worldSpec);
      showToast(`Shadows: ${q.toUpperCase()}`);
    }
  });
  inspectorEl.querySelector('[data-sh-int]').addEventListener('change', async (e) => {
    const val = Number(e.target.value);
    const res = updateShadowSettings(engine.getWorldSpec(), { intensity: val });
    if (res.ok) {
      await commitWorld(res.worldSpec);
      showToast(`Shadow intensity: ${Math.round(val * 100)}%`);
    }
  });
  inspectorEl.querySelector('[data-w-name]').addEventListener('change', async (e) => {
    const res = updateWorldMeta(engine.getWorldSpec(), { name: e.target.value });
    if (res.ok) await commitWorld(res.worldSpec);
  });
  inspectorEl.querySelector('[data-w-desc]').addEventListener('change', async (e) => {
    const res = updateWorldMeta(engine.getWorldSpec(), { description: e.target.value });
    if (res.ok) await commitWorld(res.worldSpec);
  });
  inspectorEl.querySelector('[data-w-sky]').addEventListener('change', async (e) => {
    const res = updateWorldSky(engine.getWorldSpec(), { baseColor: e.target.value });
    if (res.ok) await commitWorld(res.worldSpec);
  });
  inspectorEl.querySelector('[data-w-stars]').addEventListener('change', async (e) => {
    const res = updateWorldStars(engine.getWorldSpec(), { count: Number(e.target.value) || 0 });
    if (res.ok) await commitWorld(res.worldSpec);
  });
  inspectorEl.querySelector('[data-w-amb]').addEventListener('change', async (e) => {
    const res = updateWorldLighting(engine.getWorldSpec(), { ambient: e.target.value });
    if (res.ok) await commitWorld(res.worldSpec);
  });

  for (const btn of inspectorEl.querySelectorAll('[data-env-preset]')) {
    btn.addEventListener('click', async () => {
      const next = applyEnvironmentPreset(engine.getWorldSpec(), btn.dataset.envPreset);
      await commitWorld(next);
      showToast(`Applied ${ENVIRONMENT_PRESETS[btn.dataset.envPreset].label} environment`);
    });
  }
  for (const btn of inspectorEl.querySelectorAll('[data-rig-preset]')) {
    btn.addEventListener('click', async () => {
      const { worldSpec: next, addedIds } = insertRigPreset(engine.getWorldSpec(), btn.dataset.rigPreset);
      await commitWorld(next, addedIds);
      showToast(`Inserted ${RIG_PRESETS[btn.dataset.rigPreset].label}`);
    });
  }
}

function renderBottomDrawer() {
  const spec = engine.getWorldSpecRef();
  const counts = consoleStore.getCounts();
  consoleBadgeEl.textContent = String(counts.total);
  consoleBadgeEl.className = `vw-badge${counts.error > 0 ? ' err' : counts.warn > 0 ? ' warn' : ''}`;

  const audit = auditWorld(spec);
  auditBadgeEl.textContent = audit.overallStatus.toUpperCase();
  auditBadgeEl.className = `vw-badge${audit.overallStatus === 'critical' ? ' err' : audit.overallStatus === 'warn' ? ' warn' : ''}`;
  stBudgetEl.textContent = `${audit.overallStatus.toUpperCase()} (${audit.metrics.entities.count} ents · ${audit.metrics.triangles.count} tris)`;

  const tab = layoutStore.getState().activeBottomTab;
  if (tab === 'assets') return renderAssetsTab(spec);
  if (tab === 'audio') return renderAudioStudioTab(spec);
  if (tab === 'scripts') return renderScriptsTab(spec);
  if (tab === 'audit') return renderAuditTab(spec, audit);
  return renderConsoleTab();
}

function renderAudioStudioTab(spec) {
  const clips = listAllClips(spec);
  const mix = audioStudio.getMixerState();
  const emitters = audioStudio.listSceneAudioEmitters(spec);
  bottomBodyEl.innerHTML = `
    <div style="display:grid;grid-template-columns:1fr 240px;gap:12px">
      <div>
        <div class="vw-section-title" style="display:flex;justify-content:space-between;align-items:center">
          <span>Audio Clips (Built-In + Custom)</span>
          <button type="button" data-aud-import>+ Import Audio (.mp3 / .wav / .ogg)</button>
        </div>
        <div class="vw-btn-row" style="margin-bottom:8px">
          ${clips.map((c) => `
            <span style="display:inline-flex;gap:2px;align-items:center">
              <button type="button" data-aud-play="${esc(c.id)}">▶ ${esc(c.label || c.name || c.id)}</button>
              ${c.isCustom ? `<button type="button" data-aud-del="${esc(c.id)}" title="Delete imported clip">✕</button>` : ''}
            </span>
          `).join('')}
          <button type="button" data-aud-stop>■ Stop Ambient</button>
        </div>
        <div style="font-size:10px;color:var(--muted)">
          Scene Spatial Audio Emitters (${emitters.length}): ${emitters.length ? emitters.map((e) => `${esc(e.name)} → ${esc(e.clip)}`).join(', ') : 'None attached yet (select an entity → Spatial Audio Clip)'}
        </div>
      </div>
      <div>
        <div class="vw-section-title" style="display:flex;justify-content:space-between;align-items:center">
          <span>4-Bus Mixer</span>
          <button type="button" data-aud-mute aria-pressed="${mix.muted}">${mix.muted ? 'Muted' : 'Mute'}</button>
        </div>
        ${['master', 'sfx', 'music', 'ambient'].map((bus) => `
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:3px;font-size:10px">
            <span style="width:52px;text-transform:uppercase;color:var(--muted)">${bus}</span>
            <input type="range" min="0" max="1" step="0.05" value="${mix[bus] ?? 0.8}" data-aud-bus="${bus}" style="flex:1">
          </div>
        `).join('')}
      </div>
    </div>
  `;
  bottomBodyEl.querySelector('[data-aud-import]').addEventListener('click', () => audInput.click());
  for (const btn of bottomBodyEl.querySelectorAll('[data-aud-play]')) {
    btn.addEventListener('click', () => {
      audioStudio.previewClip(btn.dataset.audPlay, engine.getWorldSpecRef());
      showToast(`Playing audio: ${btn.dataset.audPlay}`);
    });
  }
  for (const btn of bottomBodyEl.querySelectorAll('[data-aud-del]')) {
    btn.addEventListener('click', async () => {
      const res = removeAudioClip(engine.getWorldSpec(), btn.dataset.audDel);
      if (res.ok) {
        await commitWorld(res.worldSpec);
        showToast('Removed custom audio clip');
      } else {
        showToast(res.error || 'Clip is in use', 'warn');
      }
    });
  }
  bottomBodyEl.querySelector('[data-aud-stop]').addEventListener('click', () => {
    audioStudio.stopAmbient();
    showToast('Stopped ambient soundscape');
  });
  bottomBodyEl.querySelector('[data-aud-mute]').addEventListener('click', () => {
    audioStudio.toggleMute();
    renderAudioStudioTab(engine.getWorldSpecRef());
  });
  for (const sl of bottomBodyEl.querySelectorAll('[data-aud-bus]')) {
    sl.addEventListener('input', (e) => {
      audioStudio.setBusVolume(sl.dataset.audBus, Number(e.target.value));
    });
  }
}

function renderScriptsTab(spec) {
  const allScripts = listSceneScripts(spec);
  if (allScripts.length === 0) {
    bottomBodyEl.innerHTML = '<div style="color:var(--muted);padding:8px 0">No entity scripts attached yet. Select any entity in the Hierarchy and click <strong>+ Attach</strong> under Scripts in the right Inspector!</div>';
    return;
  }
  let current = allScripts.find((s) => `${s.entityId}::${s.id}` === activeScriptKey) || allScripts[0];
  activeScriptKey = `${current.entityId}::${current.id}`;
  bottomBodyEl.innerHTML = `
    <div style="display:grid;grid-template-columns:210px 1fr;gap:10px;height:100%">
      <div style="display:flex;flex-direction:column;gap:4px;overflow-y:auto">
        <div class="vw-section-title">Attached Scripts (${allScripts.length})</div>
        ${allScripts.map((s) => `
          <button type="button" data-sc-sel="${esc(s.entityId)}::${esc(s.id)}" aria-pressed="${`${s.entityId}::${s.id}` === activeScriptKey}" style="text-align:left">
            ${esc(s.entityName)} · ${esc(s.name)}
          </button>
        `).join('')}
      </div>
      <div style="display:flex;flex-direction:column;gap:5px">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span class="vw-section-title" style="margin:0">${esc(current.entityName)} → ${esc(current.name)}</span>
          <button type="button" data-sc-save>Save & Validate Script</button>
        </div>
        <textarea data-sc-code style="flex:1;min-height:92px;width:100%;background:var(--bg-0);color:var(--text);border:1px solid var(--border);border-radius:5px;padding:6px;font:inherit;font-size:11px;resize:none">${esc(current.code)}</textarea>
      </div>
    </div>
  `;
  for (const btn of bottomBodyEl.querySelectorAll('[data-sc-sel]')) {
    btn.addEventListener('click', () => {
      activeScriptKey = btn.dataset.scSel;
      renderScriptsTab(engine.getWorldSpecRef());
    });
  }
  bottomBodyEl.querySelector('[data-sc-save]').addEventListener('click', async () => {
    const code = bottomBodyEl.querySelector('[data-sc-code]').value;
    const check = validateScriptCode(code);
    if (!check.ok) return showToast(`Script syntax error: ${check.error}`, 'error');
    const res = updateEntityScript(engine.getWorldSpec(), current.entityId, current.id, { code });
    if (res.ok) {
      await commitWorld(res.worldSpec);
      showToast(`Saved script "${current.name}" (press ▶ Play to run)`);
    }
  });
}

function renderConsoleTab() {
  const logs = consoleStore.query({ level: consoleLevelFilter, search: consoleSearch }).slice(-80).reverse();
  bottomBodyEl.innerHTML = `
    <div class="vw-console-bar">
      <select data-c-level>
        <option value="all" ${consoleLevelFilter === 'all' ? 'selected' : ''}>All Levels</option>
        <option value="info" ${consoleLevelFilter === 'info' ? 'selected' : ''}>Info</option>
        <option value="warn" ${consoleLevelFilter === 'warn' ? 'selected' : ''}>Warn</option>
        <option value="error" ${consoleLevelFilter === 'error' ? 'selected' : ''}>Error</option>
      </select>
      <input type="search" data-c-search placeholder="Filter logs…" value="${esc(consoleSearch)}" style="width:190px">
      <button type="button" data-c-clear>Clear</button>
    </div>
    <div class="vw-log-list">
      ${logs.map((l) => `<div class="vw-log-row ${l.level}"><span class="vw-log-cat">[${esc(l.category)}]</span><span>${esc(l.message)}</span></div>`).join('')}
    </div>
  `;
  bottomBodyEl.querySelector('[data-c-level]').addEventListener('change', (e) => {
    consoleLevelFilter = e.target.value;
    renderConsoleTab();
  });
  bottomBodyEl.querySelector('[data-c-search]').addEventListener('input', (e) => {
    consoleSearch = e.target.value;
    renderConsoleTab();
  });
  bottomBodyEl.querySelector('[data-c-clear]').addEventListener('click', () => {
    consoleStore.clear();
    renderBottomDrawer();
  });
}

function buildFullAssetCatalog(spec) {
  const base = buildAssetCatalog(spec);
  const customPrefabs = userPrefabs.list().map((p) => ({
    id: `userprefab:${p.id}`,
    name: p.name,
    category: 'prefab',
    subtitle: `User Prefab · ${p.entityCount} entity(s)`,
    badge: 'USER',
    payload: { type: 'user-prefab', prefabId: p.id },
  }));
  const audioItems = listAllClips(spec).map((c) => ({
    id: `audio:${c.id}`,
    name: c.label || c.name || c.id,
    category: 'audio',
    subtitle: c.isCustom ? 'Imported Audio Clip' : `Procedural ${c.category}`,
    badge: c.isCustom ? 'AUDIO' : 'SFX',
    payload: { type: 'audio', clipId: c.id },
  }));
  const texItems = buildTextureCatalog(spec).map((t) => ({
    id: `tex:${t.id}`,
    name: t.name,
    category: 'texture',
    subtitle: `${t.source} texture`,
    badge: 'TEX',
    payload: { type: 'texture', textureId: t.id },
  }));
  return [...customPrefabs, ...base, ...audioItems, ...texItems];
}

function openCustomMenu(x, y, entries) {
  ctxMenuEl.innerHTML = '';
  for (const entry of entries) {
    if (entry.separator) {
      const sep = document.createElement('div');
      sep.className = 'vw-ctx-sep';
      ctxMenuEl.appendChild(sep);
      continue;
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'vw-ctx-item';
    btn.disabled = Boolean(entry.disabled);
    btn.innerHTML = `<span>${esc(entry.label)}</span>${entry.hint ? `<span class="vw-kbd">${esc(entry.hint)}</span>` : ''}`;
    btn.addEventListener('click', () => {
      ctxMenuEl.hidden = true;
      if (entry.run) entry.run();
    });
    ctxMenuEl.appendChild(btn);
  }
  ctxMenuEl.style.left = `${Math.min(x, window.innerWidth - 225)}px`;
  ctxMenuEl.style.top = `${Math.min(y, window.innerHeight - 280)}px`;
  ctxMenuEl.hidden = false;
}

function openAssetPanelContextMenu(x, y, folder = null) {
  if (folder) {
    openCustomMenu(x, y, [
      { label: `Open "${folder.name}"`, run: () => { currentAssetFolderId = folder.id; renderAssetsTab(engine.getWorldSpecRef()); } },
      { label: 'Rename Folder…', disabled: folder.isSystem, run: () => {
        const nextName = window.prompt('Rename folder:', folder.name);
        if (!nextName) return;
        const r = assetFolders.renameFolder(folder.id, nextName);
        if (!r.ok) showToast(r.error || 'Could not rename folder', 'warn');
        else renderAssetsTab(engine.getWorldSpecRef());
      } },
      { label: 'Delete Folder', disabled: folder.isSystem, run: () => {
        const r = assetFolders.deleteFolder(folder.id);
        if (!r.ok) showToast(r.error || 'Cannot delete system folder', 'warn');
        else {
          if (currentAssetFolderId === folder.id) currentAssetFolderId = folder.parentId || null;
          renderAssetsTab(engine.getWorldSpecRef());
        }
      } },
      { separator: true },
      { label: 'Import .glb into Folder…', run: () => { pendingImportFolderId = folder.id; glbInput.click(); } },
      { label: 'Import Texture into Folder…', run: () => { pendingImportFolderId = folder.id; texInput.click(); } },
      { label: 'Import Audio into Folder…', run: () => { pendingImportFolderId = folder.id; audInput.click(); } },
    ]);
    return;
  }
  openCustomMenu(x, y, [
    { label: '+ New Folder…', run: () => {
      const name = window.prompt('New folder name:', 'New Folder');
      if (!name) return;
      const r = assetFolders.createFolder(name, currentAssetFolderId);
      if (r.ok) {
        showToast(`Created folder "${r.folder.name}"`);
        renderAssetsTab(engine.getWorldSpecRef());
      }
    } },
    { separator: true },
    { label: 'Import 3D Model (.glb/.gltf)…', run: () => { pendingImportFolderId = currentAssetFolderId; glbInput.click(); } },
    { label: 'Import Texture (.png/.jpg)…', run: () => { pendingImportFolderId = currentAssetFolderId; texInput.click(); } },
    { label: 'Import Audio (.mp3/.wav)…', run: () => { pendingImportFolderId = currentAssetFolderId; audInput.click(); } },
  ]);
}

function renderAssetsTab(spec) {
  const fullCatalog = buildFullAssetCatalog(spec);
  const { folders, items, breadcrumb } = assetFolders.listFolderContents(fullCatalog, currentAssetFolderId, { search: assetSearch });

  bottomBodyEl.innerHTML = `
    <div class="vw-console-bar" style="justify-content:space-between">
      <div class="vw-breadcrumb" data-a-crumbs>
        ${breadcrumb.map((b, idx) => `
          ${idx > 0 ? '<span class="vw-crumb-sep">/</span>' : ''}
          <button type="button" class="vw-crumb" data-crumb-id="${esc(b.id ?? '')}">${esc(b.name)}</button>
        `).join('')}
      </div>
      <div style="display:flex;gap:5px;align-items:center">
        <button type="button" data-a-new-folder>+ Folder</button>
        <input type="search" data-a-search placeholder="Search all assets…" value="${esc(assetSearch)}" style="width:170px">
      </div>
    </div>
    <div class="vw-asset-grid" data-a-grid></div>
  `;

  bottomBodyEl.oncontextmenu = (e) => {
    if (e.target.closest('.vw-asset-folder-card')) return;
    e.preventDefault();
    openAssetPanelContextMenu(e.clientX, e.clientY, null);
  };

  bottomBodyEl.querySelector('[data-a-new-folder]').addEventListener('click', () => {
    const name = window.prompt('New folder name:', 'My Assets');
    if (!name) return;
    const r = assetFolders.createFolder(name, currentAssetFolderId);
    if (r.ok) renderAssetsTab(engine.getWorldSpecRef());
  });
  bottomBodyEl.querySelector('[data-a-search]').addEventListener('input', (e) => {
    assetSearch = e.target.value;
    renderAssetsTab(engine.getWorldSpecRef());
  });

  // Breadcrumb click + drop target to move items up a level
  for (const crumb of bottomBodyEl.querySelectorAll('[data-crumb-id]')) {
    const targetId = crumb.dataset.crumbId || null;
    crumb.addEventListener('click', () => {
      currentAssetFolderId = targetId;
      assetSearch = '';
      renderAssetsTab(engine.getWorldSpecRef());
    });
    crumb.addEventListener('dragover', (e) => { e.preventDefault(); crumb.classList.add('drag-over'); });
    crumb.addEventListener('dragleave', () => crumb.classList.remove('drag-over'));
    crumb.addEventListener('drop', (e) => {
      e.preventDefault();
      crumb.classList.remove('drag-over');
      if (draggedAssetId) {
        assetFolders.moveItemToFolder(draggedAssetId, targetId);
        draggedAssetId = null;
        renderAssetsTab(engine.getWorldSpecRef());
      }
    });
  }

  const gridEl = bottomBodyEl.querySelector('[data-a-grid]');

  // Render Folder cards (double-click to open, right-click to rename/delete, drop target to move items in!)
  for (const f of folders) {
    const card = document.createElement('div');
    card.className = 'vw-asset-folder-card';
    card.innerHTML = `
      <div class="vw-asset-top"><span>📁 ${esc(f.name)}</span><span class="vw-badge">${f.isSystem ? 'SYS' : 'DIR'}</span></div>
      <div class="vw-asset-sub">Double-click to open · Drop items here</div>
    `;
    card.addEventListener('dblclick', () => {
      currentAssetFolderId = f.id;
      assetSearch = '';
      renderAssetsTab(engine.getWorldSpecRef());
    });
    card.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openAssetPanelContextMenu(e.clientX, e.clientY, f);
    });
    card.addEventListener('dragover', (e) => { e.preventDefault(); card.classList.add('drag-over'); });
    card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
    card.addEventListener('drop', (e) => {
      e.preventDefault();
      card.classList.remove('drag-over');
      if (draggedAssetId) {
        assetFolders.moveItemToFolder(draggedAssetId, f.id);
        showToast(`Moved item into "${f.name}"`);
        draggedAssetId = null;
        renderAssetsTab(engine.getWorldSpecRef());
      }
    });
    gridEl.appendChild(card);
  }

  // Render Asset cards (draggable to re-sort or move into folders)
  for (const item of items) {
    const card = document.createElement('div');
    card.className = 'vw-asset-card';
    card.draggable = true;
    card.innerHTML = `
      <div class="vw-asset-top"><span>${esc(item.name)}</span><span class="vw-badge">${esc(item.badge)}</span></div>
      <div class="vw-asset-sub">${esc(item.subtitle)}</div>
    `;
    card.addEventListener('click', () => activateAsset(item));
    card.addEventListener('dragstart', () => { draggedAssetId = item.id; card.classList.add('dragging'); });
    card.addEventListener('dragend', () => { draggedAssetId = null; card.classList.remove('dragging'); });
    card.addEventListener('dragover', (e) => { e.preventDefault(); if (draggedAssetId && draggedAssetId !== item.id) card.classList.add('drag-over'); });
    card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
    card.addEventListener('drop', (e) => {
      e.preventDefault();
      card.classList.remove('drag-over');
      if (draggedAssetId && draggedAssetId !== item.id) {
        assetFolders.reorderItem(currentAssetFolderId, draggedAssetId, item.id);
        draggedAssetId = null;
        renderAssetsTab(engine.getWorldSpecRef());
      }
    });
    gridEl.appendChild(card);
  }

  if (folders.length === 0 && items.length === 0) {
    gridEl.innerHTML = '<div style="color:var(--muted);padding:10px">Empty folder — right-click to create a subfolder or import .glb / texture / audio directly here.</div>';
  }
}

function renderAuditTab(spec, audit) {
  const m = audit.metrics;
  const hotspots = analyzeTriangleHotspots(spec);
  const rows = [
    ['Entities', m.entities],
    ['Triangles (est.)', m.triangles],
    ['Lights', m.lights],
    ['Stars', m.stars],
    ['Hierarchy Depth', m.maxHierarchyDepth],
  ];
  bottomBodyEl.innerHTML = `
    <div class="vw-audit-grid">
      ${rows.map(([label, b]) => `
        <div class="vw-audit-card">
          <div class="vw-audit-head"><span>${label}</span><strong>${b.count} / ${b.max}</strong></div>
          <div class="vw-bar ${b.status}"><i style="width:${Math.min(100, b.percent)}%"></i></div>
        </div>
      `).join('')}
    </div>
    ${hotspots.hotspots.length ? `<div style="margin-top:6px;font-size:10px;color:var(--muted)">Top Triangle Hotspots: ${hotspots.hotspots.slice(0, 4).map((h) => `<strong>${esc(h.name)}</strong> (${h.triangles.toLocaleString()} tris, ${h.percentOfScene.toFixed(1)}%)`).join(' · ')}</div>` : ''}
    ${hotspots.advice.length ? `<div style="margin-top:4px;font-size:10px;color:var(--warn)">Perf Tip: ${hotspots.advice.map(esc).join(' · ')}</div>` : ''}
    ${audit.issues.length ? `<div style="margin-top:4px;font-size:10px;color:var(--warn)">Issues: ${audit.issues.map((i) => esc(i.message)).join(' · ')}</div>` : '<div style="margin-top:4px;font-size:10px;color:var(--ok)">All phone-first budgets and schema checks healthy.</div>'}
  `;
}

function renderAll() {
  applyLayoutToDom();
  syncToolbarState();
  renderOutliner();
  renderInspector();
  renderBottomDrawer();
}

// --- Actions ---

async function addPrimitive(type) {
  const next = engine.getWorldSpec();
  entityCounter += 1;
  const id = `${type}_${entityCounter}`;
  ensureMaterial(next, 'ed_lit', 'lit', '#8c6eff');
  next.entities.push({
    id,
    name: `${type[0].toUpperCase()}${type.slice(1)} ${entityCounter}`,
    prim: type,
    material: 'ed_lit',
    color: type === 'box' ? '#5ea8ff' : type === 'torus' ? '#e2c8ff' : '#9a63ff',
    position: [(entityCounter % 5) * 2 - 4, 1, 0],
    scale: type === 'torus' ? [2, 0.25, 2] : 1,
  });
  await commitWorld(next, id);
  showToast(`Added ${type} (${id})`);
}

async function addEmpty() {
  const res = addEmptyEntity(engine.getWorldSpec(), { parent: selection.getPrimary() || null });
  if (!res.ok) return showToast(res.errors[0] || 'Could not add Empty', 'error');
  await commitWorld(res.worldSpec, res.entityId);
  showToast('Added Empty Group / Pivot');
}

async function addCamera() {
  const res = addCameraEntity(engine.getWorldSpec(), { parent: selection.getPrimary() || null });
  if (!res.ok) return showToast(res.errors[0] || 'Could not add Camera', 'error');
  await commitWorld(res.worldSpec, res.entityId);
  showToast(selection.getPrimary() ? 'Attached Camera to selected entity' : 'Added Main Camera');
}

async function addBlenderLight(type) {
  const res = addLightEntity(engine.getWorldSpec(), type);
  if (!res.ok) return showToast(res.errors[0] || 'Could not add light', 'error');
  await commitWorld(res.worldSpec, res.entityId);
  showToast(`Added ${type.toUpperCase()} light`);
}

async function addPrefab(key) {
  const next = engine.getWorldSpec();
  entityCounter += 1;
  const id = `${key.replace(/[^a-z0-9]+/g, '_')}_${entityCounter}`;
  const pos = [(entityCounter % 5) * 2 - 4, 1, 0];
  const { entity, material } = instantiatePrefab(key, id, pos);
  ensureMaterial(next, material.id, material.kind, material.color);
  next.entities.push(entity);
  await commitWorld(next, id);
  showToast(`Added prefab ${entity.name}`);
}

async function spawnUserPrefab(prefabId) {
  const res = userPrefabs.instantiate(engine.getWorldSpec(), prefabId, [0, 1, 0]);
  if (!res.ok) return showToast(res.errors[0] || 'Failed to spawn prefab', 'error');
  await commitWorld(res.worldSpec, res.rootId);
  showToast(`Spawned User Prefab (${res.addedIds.length} entity/s)`);
}

async function activateAsset(item) {
  const p = item.payload;
  if (p.type === 'primitive') return addPrimitive(p.prim);
  if (p.type === 'prefab') return addPrefab(p.prefabKey);
  if (p.type === 'user-prefab') return spawnUserPrefab(p.prefabId);
  if (p.type === 'audio') {
    audioStudio.previewClip(p.clipId, engine.getWorldSpecRef());
    showToast(`Playing audio: ${item.name}`);
    return;
  }
  if (p.type === 'texture') {
    const sel = selection.getPrimary();
    if (!sel) return showToast('Select an entity to apply texture to its material', 'warn');
    const ent = engine.getWorldSpecRef().entities.find((e) => e.id === sel);
    if (ent && ent.material) {
      const r = assignTextureToMaterial(engine.getWorldSpec(), ent.material, p.textureId);
      if (r.ok) { await commitWorld(r.worldSpec, sel); showToast(`Applied texture ${item.name}`); }
    }
    return;
  }
  if (p.type === 'material') {
    const ids = selection.getSelectedIds();
    if (ids.length === 0) return showToast('Select an entity to assign this material', 'warn');
    const res = assignMaterial(engine.getWorldSpec(), ids, p.materialId, { syncColor: true });
    if (res.ok) await commitWorld(res.worldSpec, ids);
    return;
  }
  if (p.type === 'world' && p.url) {
    try {
      const resp = await fetch(p.url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const buf = await resp.arrayBuffer();
      const res = await engine.loadScene(buf);
      if (res.ok) {
        history.push(engine.getWorldSpecRef());
        selection.clear();
        showToast(`Loaded world ${item.name}`);
        renderAll();
      }
    } catch (err) {
      showToast(`Failed to load ${item.name}: ${err.message}`, 'error');
    }
  }
}

async function runBatchOp(op) {
  const ids = selection.getSelectedIds();
  if (ids.length === 0) return;
  const spec = engine.getWorldSpec();
  let res = null;
  if (op === 'dup') res = duplicateEntities(spec, ids);
  else if (op === 'del') res = deleteEntities(spec, ids);
  else if (op === 'align-x') res = alignEntities(spec, ids, 'x', 'center');
  else if (op === 'align-y') res = alignEntities(spec, ids, 'y', 'center');
  else if (op === 'align-z') res = alignEntities(spec, ids, 'z', 'center');
  else if (op === 'dist-x') res = distributeEntities(spec, ids, 'x');
  else if (op === 'snap') res = snapEntitiesToGrid(spec, ids, viewportState.getSnapConfig().translateStep);
  else if (op === 'floor') res = snapEntitiesToFloor(spec, ids, 0);
  else if (op === 'reset') res = resetEntityTransforms(spec, ids);
  if (res && res.worldSpec) {
    await commitWorld(res.worldSpec, res.selectedIds || ids);
    showToast(`Applied ${op}`);
  }
}

function focusSelection() {
  const spec = engine.getWorldSpecRef();
  const ids = selection.getSelectedIds();
  const ents = ids.length > 0 ? spec.entities.filter((e) => ids.includes(e.id)) : spec.entities;
  const view = computeFocusView(ents);
  engine.setCameraView({ target: view.target, radius: view.radius });
  showToast(ids.length > 0 ? `Focused ${ids.length} selected entity(s)` : 'Framed scene');
}

function applyCameraPreset(key) {
  const preset = CAMERA_PRESETS[key];
  if (!preset) return;
  engine.setCameraView({ theta: preset.yaw, phi: Math.PI / 2 - preset.pitch });
  showToast(`Camera: ${preset.label}`);
}

async function handleUndo() {
  const prev = history.undo();
  if (!prev) return;
  await commitWorld(prev, [], false);
  showToast('Undid last edit');
}

async function handleRedo() {
  const next = history.redo();
  if (!next) return;
  await commitWorld(next, [], false);
  showToast('Redid edit');
}

function handleCopy() {
  const ids = selection.getSelectedIds();
  if (ids.length === 0) return;
  clipboard.copy(engine.getWorldSpecRef(), ids);
  showToast(`Copied ${ids.length} entity(s)`);
}

async function handlePaste() {
  if (!clipboard.hasData()) return;
  const res = clipboard.paste(engine.getWorldSpec(), [2, 0, 0]);
  if (res && res.worldSpec) {
    await commitWorld(res.worldSpec, res.pastedIds);
    showToast(`Pasted ${res.pastedIds.length} entity(s)`);
  }
}

function togglePlay() {
  const state = playMode.getState();
  if (state === 'edit') {
    savedEditorCamera = engine.getCameraView();
    playMode.enterPlay(engine.getWorldSpec());
    const scriptCount = engine.compileAndRegisterSceneScripts();
    engine.setSimulationPaused(false);
    showToast(`Play Mode started (${scriptCount} script(s) running)`);
  } else if (state === 'playing') {
    playMode.pause();
    engine.setSimulationPaused(true);
    showToast('Paused Play Mode');
  } else {
    playMode.resume();
    engine.setSimulationPaused(false);
    showToast('Resumed Play Mode');
  }
  syncToolbarState();
}

async function stopPlay() {
  const restored = playMode.stopPlay();
  engine.clearScripts();
  engine.setSimulationPaused(true);
  if (restored && restored.worldSpec) {
    await commitWorld(restored.worldSpec, [], false);
  }
  if (savedEditorCamera) {
    engine.setCameraView(savedEditorCamera);
    savedEditorCamera = null;
  }
  showToast('Stopped Play Mode & restored pre-play scene');
  syncToolbarState();
}

// --- Command Registry & Keymap ---

function registerAllCommands() {
  const defs = [
    { id: 'file.saveDisk', label: 'Save Scene to Local Disk', category: 'File', shortcut: 'Ctrl+S', run: saveSceneToDisk },
    { id: 'edit.undo', label: 'Undo', category: 'Edit', shortcut: 'Ctrl+Z', run: handleUndo },
    { id: 'edit.redo', label: 'Redo', category: 'Edit', shortcut: 'Ctrl+Y', run: handleRedo },
    { id: 'edit.copy', label: 'Copy Selection', category: 'Edit', shortcut: 'Ctrl+C', run: handleCopy },
    { id: 'edit.paste', label: 'Paste', category: 'Edit', shortcut: 'Ctrl+V', run: handlePaste },
    { id: 'edit.duplicate', label: 'Duplicate Selection', category: 'Edit', shortcut: 'Ctrl+D', run: () => runBatchOp('dup') },
    { id: 'edit.delete', label: 'Delete Selection', category: 'Edit', shortcut: 'Delete', run: () => runBatchOp('del') },
    { id: 'edit.selectAll', label: 'Select All Entities', category: 'Edit', shortcut: 'Ctrl+A', run: () => { selection.selectAll(engine.getWorldSpecRef().entities.map((e) => e.id)); engine.selectEntity(selection.getPrimary()); syncToolbarState(); renderOutliner(); renderInspector(); } },
    { id: 'tool.select', label: 'Tool: Select', category: 'Transform', shortcut: 'Q', run: () => { viewportState.setTool('select'); syncToolbarState(); } },
    { id: 'tool.move', label: 'Tool: Move (Drag X/Y/Z Arrows)', category: 'Transform', shortcut: 'W', run: () => { viewportState.setTool('move'); syncToolbarState(); } },
    { id: 'tool.rotate', label: 'Tool: Rotate (Drag X/Y/Z Arrows)', category: 'Transform', shortcut: 'E', run: () => { viewportState.setTool('rotate'); syncToolbarState(); } },
    { id: 'tool.scale', label: 'Tool: Scale (Drag X/Y/Z Arrows)', category: 'Transform', shortcut: 'R', run: () => { viewportState.setTool('scale'); syncToolbarState(); } },
    { id: 'tool.space', label: 'Toggle World / Local Space', category: 'Transform', shortcut: 'X', run: () => { viewportState.toggleSpace(); syncToolbarState(); } },
    { id: 'view.focus', label: 'Focus on Selection', category: 'View', shortcut: 'F', run: focusSelection },
    { id: 'view.grid', label: 'Toggle Ground Grid', category: 'View', shortcut: 'G', run: () => { const on = engine.toggleGrid(); document.querySelector('[data-ed-grid]').setAttribute('aria-pressed', String(on)); } },
    { id: 'view.hud', label: 'Toggle Performance HUD', category: 'View', shortcut: 'H', run: () => { const on = engine.toggleHud(); document.querySelector('[data-ed-hud]').setAttribute('aria-pressed', String(on)); } },
    { id: 'sim.playToggle', label: 'Play / Pause Simulation & Scripts', category: 'Scene', shortcut: 'Space', run: togglePlay },
    { id: 'sim.stop', label: 'Stop & Restore Pre-Play Scene', category: 'Scene', run: stopPlay },
    { id: 'create.empty', label: 'Add Empty Group / Pivot', category: 'Create', run: addEmpty },
    { id: 'create.camera', label: 'Add Camera (Attachable to Player)', category: 'Create', run: addCamera },
    { id: 'create.sphere', label: 'Add Sphere', category: 'Create', run: () => addPrimitive('sphere') },
    { id: 'create.box', label: 'Add Box', category: 'Create', run: () => addPrimitive('box') },
    { id: 'create.torus', label: 'Add Ring (Torus)', category: 'Create', run: () => addPrimitive('torus') },
    { id: 'create.sun', label: 'Add Sun (Directional Light)', category: 'Light', run: () => addBlenderLight('sun') },
    { id: 'create.point', label: 'Add Point Lamp', category: 'Light', run: () => addBlenderLight('point') },
    { id: 'create.spot', label: 'Add Spotlight', category: 'Light', run: () => addBlenderLight('spot') },
    { id: 'ui.audio', label: 'Open Audio Studio Tab', category: 'Audio', run: () => { layoutStore.setActiveBottomTab('audio'); applyLayoutToDom(); renderBottomDrawer(); } },
    { id: 'ui.scripts', label: 'Open Scripts Studio Tab', category: 'Scripts', run: () => { layoutStore.setActiveBottomTab('scripts'); applyLayoutToDom(); renderBottomDrawer(); } },
    { id: 'ui.palette', label: 'Open Command Palette', category: 'Help', shortcut: 'Ctrl+K', run: openPalette },
  ];
  for (const d of defs) commands.register(d);

  // Context-menu aliases
  commands.register({ id: 'entity.focus', label: 'Focus', category: 'View', run: focusSelection });
  commands.register({ id: 'entity.duplicate', label: 'Duplicate', category: 'Edit', run: () => runBatchOp('dup') });
  commands.register({ id: 'entity.copy', label: 'Copy', category: 'Edit', run: handleCopy });
  commands.register({ id: 'entity.paste', label: 'Paste', category: 'Edit', run: handlePaste });
  commands.register({ id: 'entity.resetTransform', label: 'Reset Transform', category: 'Edit', run: () => runBatchOp('reset') });
  commands.register({ id: 'entity.delete', label: 'Delete', category: 'Edit', run: () => runBatchOp('del') });
  commands.register({ id: 'viewport.resetCamera', label: 'Reset Camera', category: 'View', run: () => applyCameraPreset('iso') });

  keymap.bind('ctrl+s', 'file.saveDisk', { allowInInput: true });
  keymap.bind('ctrl+z', 'edit.undo');
  keymap.bind('ctrl+y', 'edit.redo');
  keymap.bind('ctrl+shift+z', 'edit.redo');
  keymap.bind('ctrl+c', 'edit.copy');
  keymap.bind('ctrl+v', 'edit.paste');
  keymap.bind('ctrl+d', 'edit.duplicate');
  keymap.bind('delete', 'edit.delete');
  keymap.bind('backspace', 'edit.delete');
  keymap.bind('ctrl+a', 'edit.selectAll');
  keymap.bind('q', 'tool.select');
  keymap.bind('w', 'tool.move');
  keymap.bind('e', 'tool.rotate');
  keymap.bind('r', 'tool.scale');
  keymap.bind('x', 'tool.space');
  keymap.bind('f', 'view.focus');
  keymap.bind('g', 'view.grid');
  keymap.bind('h', 'view.hud');
  keymap.bind('space', 'sim.playToggle');
  keymap.bind('ctrl+k', 'ui.palette', { allowInInput: true });
}
registerAllCommands();

// --- Command Palette UI ---

function renderPaletteList() {
  paletteResults = commands.search(paletteInput.value, 12);
  paletteIndex = Math.min(paletteIndex, Math.max(0, paletteResults.length - 1));
  paletteList.innerHTML = '';
  paletteResults.forEach((cmd, idx) => {
    const li = document.createElement('li');
    if (idx === paletteIndex) li.className = 'active';
    li.innerHTML = `<span><strong>${esc(cmd.category)}</strong>: ${esc(cmd.label)}</span>${cmd.shortcut ? `<span class="vw-kbd">${esc(cmd.shortcut)}</span>` : ''}`;
    li.addEventListener('click', () => {
      closePalette();
      commands.execute(cmd.id);
    });
    paletteList.appendChild(li);
  });
}

function openPalette() {
  paletteModal.hidden = false;
  paletteInput.value = '';
  paletteIndex = 0;
  renderPaletteList();
  paletteInput.focus();
}

function closePalette() {
  paletteModal.hidden = true;
}

paletteInput.addEventListener('input', () => { paletteIndex = 0; renderPaletteList(); });
paletteInput.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
  else if (e.key === 'ArrowDown') { e.preventDefault(); paletteIndex = (paletteIndex + 1) % Math.max(1, paletteResults.length); renderPaletteList(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); paletteIndex = (paletteIndex - 1 + Math.max(1, paletteResults.length)) % Math.max(1, paletteResults.length); renderPaletteList(); }
  else if (e.key === 'Enter' && paletteResults[paletteIndex]) {
    e.preventDefault();
    const id = paletteResults[paletteIndex].id;
    closePalette();
    commands.execute(id);
  }
});
paletteModal.addEventListener('click', (e) => { if (e.target === paletteModal) closePalette(); });

// --- Context Menu ---

function openContextMenu(x, y, targetType) {
  const items = buildContextMenu(targetType, {
    selectionCount: selection.count(),
    canPaste: clipboard.hasData(),
    canUndo: history.canUndo(),
    canRedo: history.canRedo(),
    isPlaying: playMode.isPlaying(),
  });
  ctxMenuEl.innerHTML = '';
  for (const item of items) {
    if (item.separator) {
      const sep = document.createElement('div');
      sep.className = 'vw-ctx-sep';
      ctxMenuEl.appendChild(sep);
      continue;
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'vw-ctx-item';
    btn.disabled = Boolean(item.disabled);
    btn.innerHTML = `<span>${esc(item.label)}</span>${item.shortcut ? `<span class="vw-kbd">${esc(item.shortcut)}</span>` : ''}`;
    btn.addEventListener('click', () => {
      ctxMenuEl.hidden = true;
      if (commands.list().some((c) => c.id === item.id)) commands.execute(item.id);
    });
    ctxMenuEl.appendChild(btn);
  }
  ctxMenuEl.style.left = `${Math.min(x, window.innerWidth - 210)}px`;
  ctxMenuEl.style.top = `${Math.min(y, window.innerHeight - 260)}px`;
  ctxMenuEl.hidden = false;
}

window.addEventListener('click', () => { ctxMenuEl.hidden = true; });
viewportEl.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  openContextMenu(e.clientX, e.clientY, 'viewport');
});

// --- Global Keyboard Handler ---

window.addEventListener('keydown', (e) => {
  if (!paletteModal.hidden) return;
  const cmdId = keymap.resolve(e);
  if (cmdId) {
    e.preventDefault();
    commands.execute(cmdId);
    return;
  }
  if (!e.ctrlKey && !e.metaKey && !e.altKey && /^[1-9]$/.test(e.key)) {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const slot = Number(e.key);
    if (e.shiftKey) {
      const view = engine.getCameraView();
      if (view) {
        bookmarks.save(slot, view);
        showToast(`Saved camera bookmark ${slot}`);
      }
    } else {
      const saved = bookmarks.recall(slot);
      if (saved) {
        engine.setCameraView(saved);
        showToast(`Recalled camera bookmark ${slot}`);
      }
    }
  }
});

// --- Toolbar & Panel Event Wiring (Tab switches ONLY re-render their own panel — 0 ms!) ---

undoBtn.addEventListener('click', handleUndo);
redoBtn.addEventListener('click', handleRedo);
playBtn.addEventListener('click', togglePlay);
stopBtn.addEventListener('click', stopPlay);
for (const btn of document.querySelectorAll('[data-tool]')) {
  btn.addEventListener('click', () => { viewportState.setTool(btn.dataset.tool); syncToolbarState(); });
}
spaceBtn.addEventListener('click', () => { viewportState.toggleSpace(); syncToolbarState(); });
snapBtn.addEventListener('click', () => { viewportState.toggleSnap(); syncToolbarState(); });
snapStepEl.addEventListener('change', () => { viewportState.setTranslateStep(Number(snapStepEl.value) || 1); syncToolbarState(); });
camPresetEl.addEventListener('change', () => { if (camPresetEl.value) applyCameraPreset(camPresetEl.value); camPresetEl.value = ''; });
document.querySelector('[data-ed-focus]').addEventListener('click', focusSelection);
document.querySelector('[data-ed-grid]').addEventListener('click', (e) => e.currentTarget.setAttribute('aria-pressed', String(engine.toggleGrid())));
document.querySelector('[data-ed-hud]').addEventListener('click', (e) => e.currentTarget.setAttribute('aria-pressed', String(engine.toggleHud())));
document.querySelector('[data-ed-palette]').addEventListener('click', openPalette);

for (const btn of document.querySelectorAll('[data-add-prim]')) {
  btn.addEventListener('click', () => addPrimitive(btn.dataset.addPrim));
}
document.querySelector('[data-add-empty]').addEventListener('click', addEmpty);
document.querySelector('[data-add-camera]').addEventListener('click', addCamera);
for (const btn of document.querySelectorAll('[data-add-light]')) {
  btn.addEventListener('click', () => addBlenderLight(btn.dataset.addLight));
}
prefabSelect.addEventListener('change', () => {
  const val = prefabSelect.value;
  prefabSelect.value = '';
  if (val.startsWith('builtin:')) addPrefab(val.slice(8));
  else if (val.startsWith('user:')) spawnUserPrefab(val.slice(5));
});
outlinerSearchEl.addEventListener('input', () => { outlinerSearch = outlinerSearchEl.value; renderOutliner(); });
outlinerFilterEl.addEventListener('change', () => { outlinerFilter = outlinerFilterEl.value; renderOutliner(); });

// Fast tab switching: NEVER call renderAll() on tab clicks!
for (const btn of document.querySelectorAll('[data-insp-tab]')) {
  btn.addEventListener('click', () => {
    layoutStore.setActiveInspectorTab(btn.dataset.inspTab);
    applyLayoutToDom();
    renderInspector();
  });
}
for (const btn of document.querySelectorAll('[data-bot-tab]')) {
  btn.addEventListener('click', () => {
    layoutStore.setActiveBottomTab(btn.dataset.botTab);
    applyLayoutToDom();
    renderBottomDrawer();
  });
}
botToggleBtn.addEventListener('click', () => { layoutStore.toggleBottomCollapsed(); applyLayoutToDom(); });

function closeAllMenus() {
  for (const pop of document.querySelectorAll('[data-menu-pop]')) pop.hidden = true;
}

for (const btn of document.querySelectorAll('[data-menu-btn]')) {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const key = btn.dataset.menuBtn;
    const pop = document.querySelector(`[data-menu-pop="${key}"]`);
    const wasHidden = pop.hidden;
    closeAllMenus();
    if (wasHidden) {
      const rect = btn.getBoundingClientRect();
      pop.style.left = `${rect.left}px`;
      pop.style.top = `${rect.bottom + 4}px`;
      pop.hidden = false;
    }
  });
}
window.addEventListener('click', closeAllMenus);

function downloadWorldJson() {
  const spec = engine.getWorldSpecRef();
  const check = validateWorld(spec);
  if (!check.ok) return showToast(`Cannot save: ${check.errors[0]}`, 'error');
  const slug = ((spec.meta && spec.meta.name) || activeProjectSlug || 'world').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  downloadBlob(new Blob([JSON.stringify(spec, null, 2)], { type: 'application/json' }), `${slug}.world.json`);
  showToast(`Downloaded ${slug}.world.json`);
}

function exportWorldVwld() {
  const spec = engine.getWorldSpecRef();
  const check = validateWorld(spec);
  if (!check.ok) return showToast(`Cannot export: ${check.errors[0]}`, 'error');
  const bytes = compileWorld(spec);
  const slug = ((spec.meta && spec.meta.name) || activeProjectSlug || 'world').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  downloadBlob(new Blob([bytes], { type: 'application/octet-stream' }), `${slug}.vwld`);
  showToast(`Exported ${slug}.vwld (${bytes.byteLength} bytes)`);
}

for (const item of document.querySelectorAll('[data-menu-act]')) {
  item.addEventListener('click', () => {
    closeAllMenus();
    const act = item.dataset.menuAct;
    if (act === 'save-disk') saveSceneToDisk();
    else if (act === 'import-glb') { pendingImportFolderId = null; glbInput.click(); }
    else if (act === 'import-tex') { pendingImportFolderId = null; texInput.click(); }
    else if (act === 'import-aud') { pendingImportFolderId = null; audInput.click(); }
    else if (act === 'save-json') downloadWorldJson();
    else if (act === 'export-vwld') exportWorldVwld();
    else if (act === 'open-viewer') window.open('/viewer', '_blank');
    else if (act === 'dup') runBatchOp('dup');
    else if (act === 'copy') handleCopy();
    else if (act === 'paste') handlePaste();
    else if (act === 'del') runBatchOp('del');
    else if (act === 'toggle-left') { layoutStore.toggleLeftCollapsed(); applyLayoutToDom(); }
    else if (act === 'toggle-right') { layoutStore.toggleRightCollapsed(); applyLayoutToDom(); }
    else if (act === 'toggle-bottom') { layoutStore.toggleBottomCollapsed(); applyLayoutToDom(); }
  });
}

// Collapsible Left & Right Side Panels
document.querySelector('[data-collapse-left]').addEventListener('click', () => { layoutStore.toggleLeftCollapsed(); applyLayoutToDom(); });
document.querySelector('[data-expand-left]').addEventListener('click', () => { layoutStore.setLeftCollapsed(false); applyLayoutToDom(); });
document.querySelector('[data-collapse-right]').addEventListener('click', () => { layoutStore.toggleRightCollapsed(); applyLayoutToDom(); });
document.querySelector('[data-expand-right]').addEventListener('click', () => { layoutStore.setRightCollapsed(false); applyLayoutToDom(); });

// Blender-style Right-Click Add Menu on Hierarchy / Prefab Left Panel
if (outlinerPanelEl) {
  outlinerPanelEl.addEventListener('contextmenu', (e) => {
    if (e.target.closest('li[data-entity-id]')) return;
    e.preventDefault();
    const spec = engine.getWorldSpecRef();
    const customPrefabs = userPrefabs.list();
    const customFolders = assetFolders.listAllFolders().filter((f) => !f.isSystem);
    const clips = listAllClips(spec).slice(0, 4);

    const entries = [
      { label: '+ Sphere', hint: 'Prim', run: () => addPrimitive('sphere') },
      { label: '+ Box', hint: 'Prim', run: () => addPrimitive('box') },
      { label: '+ Ring (Torus)', hint: 'Prim', run: () => addPrimitive('torus') },
      { label: '+ Empty Group', hint: 'Pivot', run: addEmpty },
      { label: '+ Camera', hint: 'Cam', run: addCamera },
      { separator: true },
      { label: '+ Sun Light', hint: 'Light', run: () => addBlenderLight('sun') },
      { label: '+ Point Lamp', hint: 'Light', run: () => addBlenderLight('point') },
      { label: '+ Spotlight', hint: 'Light', run: () => addBlenderLight('spot') },
      { separator: true },
      ...Object.entries(PREFAB_CATALOG).map(([k, v]) => ({
        label: `+ Prefab: ${v.label}`,
        hint: 'Default',
        run: () => addPrefab(k),
      })),
    ];

    if (customPrefabs.length > 0) {
      entries.push({ separator: true });
      for (const up of customPrefabs) {
        entries.push({ label: `★ User Prefab: ${up.name}`, hint: 'Custom', run: () => spawnUserPrefab(up.id) });
      }
    }
    if (customFolders.length > 0) {
      entries.push({ separator: true });
      for (const cf of customFolders) {
        entries.push({
          label: `📁 Open Asset Folder: ${cf.name}`,
          hint: 'Assets',
          run: () => {
            currentAssetFolderId = cf.id;
            layoutStore.setActiveBottomTab('assets');
            applyLayoutToDom();
            renderBottomDrawer();
          },
        });
      }
    }
    if (clips.length > 0) {
      entries.push({ separator: true });
      for (const c of clips) {
        entries.push({
          label: `🔊 Add Audio Emitter: ${c.label || c.name}`,
          hint: 'Audio',
          run: async () => {
            const emp = addEmptyEntity(engine.getWorldSpec(), { name: `Audio (${c.label || c.name})` });
            if (emp.ok) {
              const ar = setAudioEmitterComponent(emp.worldSpec, emp.entityId, { clip: c.id, volume: 0.8, maxDistance: 30, loop: false });
              if (ar.ok) await commitWorld(ar.worldSpec, emp.entityId);
            }
          },
        });
      }
    }
    openCustomMenu(e.clientX, e.clientY, entries);
  });
}

glbInput.addEventListener('change', async () => {
  const file = glbInput.files && glbInput.files[0];
  glbInput.value = '';
  if (!file) return;
  const res = await engine.importModel(file);
  if (res.ok) {
    history.push(engine.getWorldSpecRef());
    if (res.entities && res.entities.length > 0) {
      selection.select(res.entities[0].id);
    }
    showToast(`Imported ${file.name} grouped under 1 root (${res.stats.triangles.toLocaleString()} tris, ${res.stats.textures || 0} textures)`);
    renderAll();
  }
});

texInput.addEventListener('change', () => {
  const file = texInput.files && texInput.files[0];
  texInput.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    const res = addUploadedTexture(engine.getWorldSpec(), {
      name: file.name,
      mimeType: file.type || 'image/png',
      dataUri: String(reader.result || ''),
    });
    if (res.ok) {
      if (pendingImportFolderId && res.textureId) {
        assetFolders.moveItemToFolder(`tex:${res.textureId}`, pendingImportFolderId);
        pendingImportFolderId = null;
      }
      await commitWorld(res.worldSpec);
      showToast(`Uploaded texture "${file.name}"`);
    } else {
      showToast(res.error || 'Invalid texture file', 'error');
    }
  };
  reader.readAsDataURL(file);
});

if (jsInput) {
  jsInput.addEventListener('change', () => {
    const file = jsInput.files && jsInput.files[0];
    jsInput.value = '';
    if (!file) return;
    const entId = selection.getPrimary();
    if (!entId) return showToast('Select an entity first to attach a .js script', 'warn');
    if (!file.name.toLowerCase().endsWith('.js')) {
      return showToast('Only .js JavaScript files can be attached to objects', 'error');
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const code = String(reader.result || '');
      const check = validateScriptCode(code);
      if (!check.ok) return showToast(`Script syntax error: ${check.error}`, 'error');
      const res = attachJsFileToEntity(engine.getWorldSpec(), entId, {
        filePath: `scripts/${file.name}`,
        name: file.name,
        code,
      });
      if (!res.ok) return showToast(res.error || 'Could not attach .js file', 'error');
      if (activeProjectSlug) {
        fetch(`/api/projects/${encodeURIComponent(activeProjectSlug)}/scripts/${encodeURIComponent(file.name)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code }),
        }).catch(() => {});
      }
      activeScriptKey = `${entId}::${res.script.id}`;
      layoutStore.setActiveBottomTab('scripts');
      await commitWorld(res.worldSpec, entId);
      showToast(`Attached ${file.name} to entity`);
    };
    reader.readAsText(file);
  });
}

audInput.addEventListener('change', () => {
  const file = audInput.files && audInput.files[0];
  audInput.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    const res = importAudioClip(engine.getWorldSpec(), {
      name: file.name.replace(/\.[^.]+$/, ''),
      mimeType: file.type || 'audio/mpeg',
      dataUri: String(reader.result || ''),
    });
    if (res.ok) {
      if (pendingImportFolderId && res.clip) {
        assetFolders.moveItemToFolder(`audio:${res.clip.id}`, pendingImportFolderId);
        pendingImportFolderId = null;
      }
      await commitWorld(res.worldSpec);
      showToast(`Imported audio "${res.clip.label}"`);
    } else {
      showToast(res.error || 'Invalid audio file', 'error');
    }
  };
  reader.readAsDataURL(file);
});



consoleStore.subscribe(() => {
  if (layoutStore.getState().activeBottomTab === 'console') renderBottomDrawer();
  else {
    const c = consoleStore.getCounts();
    consoleBadgeEl.textContent = String(c.total);
  }
});
renderAll();
