import assert from 'node:assert/strict';
import test from 'node:test';

import { buildAssetCatalog } from '../../engine/editor/asset-browser.js';
import {
  createAssetFolderStore,
  DEFAULT_ASSET_FOLDERS,
} from '../../engine/editor/asset-folders.js';
import {
  createLayoutStore,
  DEFAULT_LAYOUT,
} from '../../engine/editor/layout.js';

function makeMockStorage() {
  const kv = new Map();
  return {
    getItem: (k) => kv.get(k) ?? null,
    setItem: (k, v) => kv.set(k, v),
    _map: kv,
  };
}

function makeSampleCatalog() {
  const base = buildAssetCatalog({
    materials: [
      { id: 'mat_hull', kind: 'lit', color: '#4fd1ff', roughness: 0.5 },
      { id: 'mat_glow', kind: 'emissive', color: '#5efce8', roughness: 0.2 },
    ],
    meshes: [
      {
        id: 'mesh_fighter',
        positions: [0, 0, 0, 1, 0, 0, 0, 1, 0],
        indices: [0, 1, 2],
      },
    ],
  });

  // Include texture, audio, and explicit 'world' category items as well
  return [
    ...base,
    {
      id: 'tex:nebula_albedo',
      name: 'Nebula Albedo',
      category: 'texture',
      subtitle: '1024x1024 PNG',
      badge: 'TEX',
      payload: { type: 'texture' },
    },
    {
      id: 'audio:thruster_loop',
      name: 'Thruster Loop',
      category: 'audio',
      subtitle: 'Procedural synth loop',
      badge: 'AUDIO',
      payload: { type: 'audio' },
    },
    {
      id: 'world:custom_sector',
      name: 'Custom Sector',
      category: 'world',
      subtitle: 'Custom world file',
      badge: 'WORLD',
      payload: { type: 'world' },
    },
  ];
}

// ---------------------------------------------------------------------------
// 1. Default Folder Grouping
// ---------------------------------------------------------------------------

test('DEFAULT_ASSET_FOLDERS exposes all 7 system root folders and groups catalog items by category', () => {
  assert.deepEqual(
    DEFAULT_ASSET_FOLDERS.map((f) => [f.id, f.name, f.parentId, f.isSystem]),
    [
      ['folder:primitives', 'Primitives', null, true],
      ['folder:prefabs', 'Prefabs', null, true],
      ['folder:models', 'Models', null, true],
      ['folder:textures', 'Textures', null, true],
      ['folder:audio', 'Audio', null, true],
      ['folder:materials', 'Materials', null, true],
      ['folder:worlds', 'World Presets', null, true],
    ],
  );

  const store = createAssetFolderStore({ storage: null });
  const catalog = makeSampleCatalog();

  const rootView = store.listFolderContents(catalog, null);
  assert.equal(rootView.folders.length, 7);
  assert.equal(rootView.items.length, 0);
  assert.deepEqual(rootView.breadcrumb, [{ id: null, name: 'Assets' }]);

  const prims = store.listFolderContents(catalog, 'folder:primitives');
  assert.deepEqual(prims.items.map((i) => i.id), ['prim:sphere', 'prim:box', 'prim:torus', 'prim:light']);

  const prefabs = store.listFolderContents(catalog, 'folder:prefabs');
  assert.ok(prefabs.items.length >= 1);
  assert.ok(prefabs.items.every((i) => i.category === 'prefab'));

  const models = store.listFolderContents(catalog, 'folder:models');
  assert.deepEqual(models.items.map((i) => i.id), ['mesh:mesh_fighter']);

  const textures = store.listFolderContents(catalog, 'folder:textures');
  assert.deepEqual(textures.items.map((i) => i.id), ['tex:nebula_albedo']);

  const audio = store.listFolderContents(catalog, 'folder:audio');
  assert.deepEqual(audio.items.map((i) => i.id), ['audio:thruster_loop']);

  const materials = store.listFolderContents(catalog, 'folder:materials');
  assert.deepEqual(materials.items.map((i) => i.id), ['material:mat_hull', 'material:mat_glow']);

  const worlds = store.listFolderContents(catalog, 'folder:worlds');
  assert.ok(worlds.items.some((i) => i.id === 'preset:home-nebula'));
  assert.ok(worlds.items.some((i) => i.id === 'world:custom_sector'));
});

// ---------------------------------------------------------------------------
// 2. Creating, Renaming, Deleting Nested Folders & Breadcrumbs
// ---------------------------------------------------------------------------

test('nested folder creation, renaming, deletion, system folder protection, and breadcrumbs', () => {
  const storage = makeMockStorage();
  const store = createAssetFolderStore({ storage, key: 'vw.test.folders' });
  const catalog = makeSampleCatalog();

  // Reject empty names & invalid parents
  assert.equal(store.createFolder('   ').ok, false);
  assert.equal(store.createFolder('Orphan', 'folder:does-not-exist').ok, false);

  // Create root user folder + nested subfolder inside a system folder + deep child
  const shipsRes = store.createFolder('Player Ships', 'folder:prefabs');
  assert.equal(shipsRes.ok, true);
  assert.equal(shipsRes.folder.parentId, 'folder:prefabs');
  assert.equal(shipsRes.folder.isSystem, false);

  const fightersRes = store.createFolder('Fighters', shipsRes.folder.id);
  assert.equal(fightersRes.ok, true);

  // Duplicate sibling name blocked (case-insensitive)
  assert.equal(store.createFolder('fighters', shipsRes.folder.id).ok, false);

  // Breadcrumb trail for nested folder
  assert.deepEqual(store.getBreadcrumb(fightersRes.folder.id), [
    { id: null, name: 'Assets' },
    { id: 'folder:prefabs', name: 'Prefabs' },
    { id: shipsRes.folder.id, name: 'Player Ships' },
    { id: fightersRes.folder.id, name: 'Fighters' },
  ]);

  // Unknown folder breadcrumb falls back to Assets root
  assert.deepEqual(store.getBreadcrumb('folder:unknown'), [{ id: null, name: 'Assets' }]);

  // System folders are protected from rename and delete
  const sysRename = store.renameFolder('folder:models', 'Custom Models');
  assert.equal(sysRename.ok, false);
  assert.ok(sysRename.error.length > 0);

  const sysDelete = store.deleteFolder('folder:models');
  assert.equal(sysDelete.ok, false);
  assert.ok(sysDelete.error.length > 0);

  // Rename user folder
  assert.equal(store.renameFolder(fightersRes.folder.id, '   ').ok, false);
  const renamed = store.renameFolder(fightersRes.folder.id, 'Interceptors');
  assert.equal(renamed.ok, true);
  assert.equal(renamed.folder.name, 'Interceptors');
  assert.equal(store.getBreadcrumb(fightersRes.folder.id).at(-1).name, 'Interceptors');

  // Move an item into the nested folder, then delete the folder -> item moves back to parent
  store.moveItemToFolder('mesh:mesh_fighter', fightersRes.folder.id);
  assert.deepEqual(
    store.listFolderContents(catalog, fightersRes.folder.id).items.map((i) => i.id),
    ['mesh:mesh_fighter'],
  );

  const delRes = store.deleteFolder(fightersRes.folder.id);
  assert.equal(delRes.ok, true);
  assert.equal(store.listAllFolders().some((f) => f.id === fightersRes.folder.id), false);

  // Item moved up to parent (shipsRes.folder.id)
  assert.deepEqual(
    store.listFolderContents(catalog, shipsRes.folder.id).items.map((i) => i.id),
    ['mesh:mesh_fighter'],
  );

  // Deleting shipsRes moves item back to folder:prefabs
  assert.equal(store.deleteFolder(shipsRes.folder.id).ok, true);
  assert.ok(
    store.listFolderContents(catalog, 'folder:prefabs').items.some((i) => i.id === 'mesh:mesh_fighter'),
  );
});

// ---------------------------------------------------------------------------
// 3. Moving Items, Drag-Reordering, Global Search & Persistence
// ---------------------------------------------------------------------------

test('moveItemToFolder overrides default grouping and supports root assignment', () => {
  const storage = makeMockStorage();
  const store = createAssetFolderStore({ storage, key: 'vw.test.move' });
  const catalog = makeSampleCatalog();

  const favorites = store.createFolder('Favorites', null);
  assert.equal(favorites.ok, true);

  // Move prim:box from Primitives -> Favorites
  assert.equal(store.moveItemToFolder('prim:box', favorites.folder.id).ok, true);
  assert.equal(
    store.listFolderContents(catalog, 'folder:primitives').items.some((i) => i.id === 'prim:box'),
    false,
  );
  assert.deepEqual(
    store.listFolderContents(catalog, favorites.folder.id).items.map((i) => i.id),
    ['prim:box'],
  );

  // Move prim:sphere to root (null)
  assert.equal(store.moveItemToFolder('prim:sphere', null).ok, true);
  assert.deepEqual(
    store.listFolderContents(catalog, null).items.map((i) => i.id),
    ['prim:sphere'],
  );

  // Invalid target folder rejected
  assert.equal(store.moveItemToFolder('prim:torus', 'folder:nonexistent').ok, false);

  // Persistence round-trip
  const reloaded = createAssetFolderStore({ storage, key: 'vw.test.move' });
  assert.deepEqual(
    reloaded.listFolderContents(catalog, favorites.folder.id).items.map((i) => i.id),
    ['prim:box'],
  );
  assert.deepEqual(
    reloaded.listFolderContents(catalog, null).items.map((i) => i.id),
    ['prim:sphere'],
  );
});

test('reorderItem persists per-folder custom sort order in both directions', () => {
  const storage = makeMockStorage();
  const store = createAssetFolderStore({ storage, key: 'vw.test.order' });
  const catalog = makeSampleCatalog();

  // Default primitives order: sphere, box, torus, light
  assert.deepEqual(
    store.listFolderContents(catalog, 'folder:primitives').items.map((i) => i.id),
    ['prim:sphere', 'prim:box', 'prim:torus', 'prim:light'],
  );

  // Drag torus before sphere
  assert.equal(store.reorderItem('folder:primitives', 'prim:torus', 'prim:sphere').ok, true);
  assert.deepEqual(
    store.listFolderContents(catalog, 'folder:primitives').items.map((i) => i.id),
    ['prim:torus', 'prim:sphere', 'prim:box', 'prim:light'],
  );

  // Drag light before torus
  assert.equal(store.reorderItem('folder:primitives', 'prim:light', 'prim:torus').ok, true);
  assert.deepEqual(
    store.listFolderContents(catalog, 'folder:primitives').items.map((i) => i.id),
    ['prim:light', 'prim:torus', 'prim:sphere', 'prim:box'],
  );

  // Drag light down onto sphere
  assert.equal(store.reorderItem('folder:primitives', 'prim:light', 'prim:sphere').ok, true);
  assert.deepEqual(
    store.listFolderContents(catalog, 'folder:primitives').items.map((i) => i.id),
    ['prim:torus', 'prim:sphere', 'prim:light', 'prim:box'],
  );

  // Reload from storage preserves custom order
  const reloaded = createAssetFolderStore({ storage, key: 'vw.test.order' });
  assert.deepEqual(
    reloaded.listFolderContents(catalog, 'folder:primitives').items.map((i) => i.id),
    ['prim:torus', 'prim:sphere', 'prim:light', 'prim:box'],
  );
});

test('global search matches items and folders across all folders regardless of current folder', () => {
  const store = createAssetFolderStore({ storage: null });
  const catalog = makeSampleCatalog();

  const nebulaFolder = store.createFolder('Nebula Props', 'folder:models');
  assert.equal(nebulaFolder.ok, true);

  // Even while browsing folder:audio, searching "nebula" finds folders + textures + world presets
  const res = store.listFolderContents(catalog, 'folder:audio', { search: 'nebula' });
  assert.ok(res.folders.some((f) => f.id === nebulaFolder.folder.id));
  assert.ok(res.items.some((i) => i.id === 'tex:nebula_albedo'));
  assert.ok(res.items.some((i) => i.id === 'preset:home-nebula'));
  assert.ok(res.items.some((i) => i.id === 'preset:nebula-drift'));
  assert.deepEqual(res.breadcrumb, [
    { id: null, name: 'Assets' },
    { id: 'folder:audio', name: 'Audio' },
  ]);
});

test('asset folder store supports subscribe/unsubscribe and quota-safe storage fallback', () => {
  const throwingStorage = {
    getItem() {
      throw new Error('SecurityError');
    },
    setItem() {
      throw new Error('QuotaExceededError');
    },
  };

  const store = createAssetFolderStore({ storage: throwingStorage });
  let notifications = 0;
  const unsub = store.subscribe(() => {
    notifications += 1;
  });

  const created = store.createFolder('SFX', 'folder:audio');
  assert.equal(created.ok, true);
  assert.equal(notifications, 1);

  unsub();
  store.renameFolder(created.folder.id, 'Sound FX');
  assert.equal(notifications, 1);
});

// ---------------------------------------------------------------------------
// 4. Layout Store Left & Right Collapsible Side Panels
// ---------------------------------------------------------------------------

test('layout store supports leftCollapsed and rightCollapsed toggles, setters, persistence, and reset', () => {
  const storage = makeMockStorage();
  const store = createLayoutStore({ storage, key: 'vw.test.collapse' });

  assert.equal(DEFAULT_LAYOUT.leftCollapsed, false);
  assert.equal(DEFAULT_LAYOUT.rightCollapsed, false);
  assert.equal(store.getState().leftCollapsed, false);
  assert.equal(store.getState().rightCollapsed, false);

  const updates = [];
  const unsub = store.subscribe((s) => updates.push([s.leftCollapsed, s.rightCollapsed]));

  store.toggleLeftCollapsed();
  assert.equal(store.getState().leftCollapsed, true);
  assert.equal(store.getState().rightCollapsed, false);

  store.toggleRightCollapsed();
  assert.equal(store.getState().rightCollapsed, true);

  store.setLeftCollapsed(false);
  assert.equal(store.getState().leftCollapsed, false);

  store.setRightCollapsed(false);
  assert.equal(store.getState().rightCollapsed, false);

  store.setLeftCollapsed(true);
  store.setRightCollapsed(true);

  assert.equal(updates.length, 6);

  // Verify persistence across reloads
  const reloaded = createLayoutStore({ storage, key: 'vw.test.collapse' });
  assert.equal(reloaded.getState().leftCollapsed, true);
  assert.equal(reloaded.getState().rightCollapsed, true);

  // Verify corrupted stored collapse values sanitize back to false
  const corruptStore = createLayoutStore({
    storage: {
      getItem: () => JSON.stringify({ leftCollapsed: 'true', rightCollapsed: 1 }),
      setItem: () => {},
    },
  });
  assert.equal(corruptStore.getState().leftCollapsed, false);
  assert.equal(corruptStore.getState().rightCollapsed, false);

  // Reset restores both to false
  store.reset();
  assert.equal(store.getState().leftCollapsed, false);
  assert.equal(store.getState().rightCollapsed, false);

  unsub();
});
