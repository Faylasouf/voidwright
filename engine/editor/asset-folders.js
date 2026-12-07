/**
 * Asset folder hierarchy, drag-and-drop organization, and search store
 * for the Voidwright editor asset browser.
 * Pure ES module, zero dependencies, Node-runnable, quota-safe persistence.
 */

const DEFAULT_KEY = 'voidwright.assetFolders.v1';
const ROOT_ORDER_KEY = '__root__';

/**
 * @typedef {{
 *   id: string,
 *   name: string,
 *   parentId: string | null,
 *   isSystem: boolean
 * }} AssetFolder
 */

/**
 * @typedef {{
 *   id: string | null,
 *   name: string
 * }} FolderBreadcrumbEntry
 */

/**
 * @typedef {{
 *   id: string,
 *   name: string,
 *   category?: string,
 *   subtitle?: string,
 *   badge?: string,
 *   payload?: Record<string, unknown>
 * }} AssetItemLike
 */

export const DEFAULT_ASSET_FOLDERS = Object.freeze([
  Object.freeze({ id: 'folder:primitives', name: 'Primitives', parentId: null, isSystem: true }),
  Object.freeze({ id: 'folder:prefabs', name: 'Prefabs', parentId: null, isSystem: true }),
  Object.freeze({ id: 'folder:models', name: 'Models', parentId: null, isSystem: true }),
  Object.freeze({ id: 'folder:textures', name: 'Textures', parentId: null, isSystem: true }),
  Object.freeze({ id: 'folder:audio', name: 'Audio', parentId: null, isSystem: true }),
  Object.freeze({ id: 'folder:materials', name: 'Materials', parentId: null, isSystem: true }),
  Object.freeze({ id: 'folder:worlds', name: 'World Presets', parentId: null, isSystem: true }),
]);

const SYSTEM_FOLDER_IDS = new Set(DEFAULT_ASSET_FOLDERS.map((f) => f.id));

export const CATEGORY_DEFAULT_FOLDER = Object.freeze({
  primitive: 'folder:primitives',
  prefab: 'folder:prefabs',
  mesh: 'folder:models',
  model: 'folder:models',
  texture: 'folder:textures',
  audio: 'folder:audio',
  material: 'folder:materials',
  world: 'folder:worlds',
  preset: 'folder:worlds',
});

/**
 * Resolves a storage backend (custom mock, globalThis.localStorage, or null).
 * @param {unknown} custom
 */
function resolveStorage(custom) {
  if (custom === null) return null;
  if (custom && typeof custom.getItem === 'function' && typeof custom.setItem === 'function') {
    return custom;
  }
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch (_) {
    // Ignore SecurityError or unavailable storage
  }
  return null;
}

/**
 * Normalizes a folder ID (null/undefined/empty -> null).
 * @param {unknown} folderId
 * @returns {string | null}
 */
function normalizeFolderId(folderId) {
  if (folderId === null || folderId === undefined || folderId === '') return null;
  return typeof folderId === 'string' ? folderId : null;
}

/**
 * Sanitizes persisted folder store state.
 * @param {unknown} raw
 */
function sanitizeState(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};

  /** @type {Array<{ id: string, name: string, parentId: string | null }>} */
  const userFolders = [];
  const seenIds = new Set(SYSTEM_FOLDER_IDS);
  let maxSeq = 0;

  if (Array.isArray(src.userFolders)) {
    for (let i = 0; i < src.userFolders.length; i += 1) {
      const f = src.userFolders[i];
      if (!f || typeof f !== 'object') continue;
      if (typeof f.id !== 'string' || f.id.trim().length === 0) continue;
      if (seenIds.has(f.id)) continue;
      const name = typeof f.name === 'string' ? f.name.trim() : '';
      if (name.length === 0) continue;
      const parentId = normalizeFolderId(f.parentId);
      seenIds.add(f.id);
      userFolders.push({ id: f.id, name, parentId });

      const match = /^folder:user-(\d+)$/.exec(f.id);
      if (match) {
        const num = Number.parseInt(match[1], 10);
        if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
      }
    }
  }

  // Ensure parentId references an existing folder; fallback to null if missing or self-referential
  const validFolderIds = new Set(seenIds);
  for (let i = 0; i < userFolders.length; i += 1) {
    const f = userFolders[i];
    if (f.parentId !== null && (f.parentId === f.id || !validFolderIds.has(f.parentId))) {
      f.parentId = null;
    }
  }

  /** @type {Record<string, string | null>} */
  const itemFolderMap = {};
  if (src.itemFolderMap && typeof src.itemFolderMap === 'object' && !Array.isArray(src.itemFolderMap)) {
    for (const [itemId, targetId] of Object.entries(src.itemFolderMap)) {
      if (typeof itemId !== 'string' || itemId.length === 0) continue;
      const normTarget = normalizeFolderId(targetId);
      if (normTarget === null || validFolderIds.has(normTarget)) {
        itemFolderMap[itemId] = normTarget;
      }
    }
  }

  /** @type {Record<string, string[]>} */
  const folderItemOrder = {};
  if (src.folderItemOrder && typeof src.folderItemOrder === 'object' && !Array.isArray(src.folderItemOrder)) {
    for (const [fKey, list] of Object.entries(src.folderItemOrder)) {
      if (fKey !== ROOT_ORDER_KEY && !validFolderIds.has(fKey)) continue;
      if (!Array.isArray(list)) continue;
      const deduped = [];
      const seenItems = new Set();
      for (let i = 0; i < list.length; i += 1) {
        const id = list[i];
        if (typeof id === 'string' && id.length > 0 && !seenItems.has(id)) {
          seenItems.add(id);
          deduped.push(id);
        }
      }
      if (deduped.length > 0) {
        folderItemOrder[fKey] = deduped;
      }
    }
  }

  const storedSeq = typeof src.nextFolderSeq === 'number' && Number.isInteger(src.nextFolderSeq) && src.nextFolderSeq > 0
    ? src.nextFolderSeq
    : 1;

  return {
    userFolders,
    itemFolderMap,
    folderItemOrder,
    nextFolderSeq: Math.max(storedSeq, maxSeq + 1),
  };
}

/**
 * Creates a persistent asset folder, item assignment, and drag-reorder store.
 * @param {{ storage?: { getItem: (k: string) => string | null, setItem: (k: string, v: string) => void } | null, key?: string }} [options]
 */
export function createAssetFolderStore({ storage, key = DEFAULT_KEY } = {}) {
  const store = resolveStorage(storage);
  const listeners = new Set();

  function loadInitial() {
    if (!store) {
      return {
        userFolders: [],
        itemFolderMap: {},
        folderItemOrder: {},
        nextFolderSeq: 1,
      };
    }
    try {
      const raw = store.getItem(key);
      if (!raw) {
        return {
          userFolders: [],
          itemFolderMap: {},
          folderItemOrder: {},
          nextFolderSeq: 1,
        };
      }
      return sanitizeState(JSON.parse(raw));
    } catch (_) {
      return {
        userFolders: [],
        itemFolderMap: {},
        folderItemOrder: {},
        nextFolderSeq: 1,
      };
    }
  }

  let state = loadInitial();

  function persist() {
    if (!store) return false;
    try {
      store.setItem(key, JSON.stringify(state));
      return true;
    } catch (_) {
      return false; // QuotaExceededError or SecurityError handled silently
    }
  }

  /**
   * Returns all system and user folders as fresh shallow copies.
   * @returns {AssetFolder[]}
   */
  function listAllFolders() {
    /** @type {AssetFolder[]} */
    const result = [];
    for (let i = 0; i < DEFAULT_ASSET_FOLDERS.length; i += 1) {
      result.push({ ...DEFAULT_ASSET_FOLDERS[i] });
    }
    for (let i = 0; i < state.userFolders.length; i += 1) {
      const f = state.userFolders[i];
      result.push({
        id: f.id,
        name: f.name,
        parentId: f.parentId,
        isSystem: false,
      });
    }
    return result;
  }

  /**
   * Finds any folder (system or user) by ID.
   * @param {string} folderId
   * @returns {AssetFolder | null}
   */
  function findFolderById(folderId) {
    for (let i = 0; i < DEFAULT_ASSET_FOLDERS.length; i += 1) {
      if (DEFAULT_ASSET_FOLDERS[i].id === folderId) {
        return { ...DEFAULT_ASSET_FOLDERS[i] };
      }
    }
    for (let i = 0; i < state.userFolders.length; i += 1) {
      if (state.userFolders[i].id === folderId) {
        const f = state.userFolders[i];
        return { id: f.id, name: f.name, parentId: f.parentId, isSystem: false };
      }
    }
    return null;
  }

  /**
   * Checks whether a sibling folder with the same name already exists under parentId.
   * @param {string} name
   * @param {string | null} parentId
   * @param {string | null} [excludeId]
   * @returns {boolean}
   */
  function hasSiblingWithName(name, parentId, excludeId = null) {
    const lower = name.toLowerCase();
    const all = listAllFolders();
    for (let i = 0; i < all.length; i += 1) {
      const f = all[i];
      if (f.id === excludeId) continue;
      if (f.parentId === parentId && f.name.toLowerCase() === lower) {
        return true;
      }
    }
    return false;
  }

  function notify() {
    persist();
    const snapshot = {
      folders: listAllFolders(),
      itemFolderMap: { ...state.itemFolderMap },
    };
    for (const fn of listeners) {
      fn(snapshot);
    }
  }

  /**
   * Resolves the effective folder ID for a catalog item.
   * @param {AssetItemLike} item
   * @returns {string | null}
   */
  function resolveItemFolderId(item) {
    if (Object.prototype.hasOwnProperty.call(state.itemFolderMap, item.id)) {
      const mapped = state.itemFolderMap[item.id];
      if (mapped === null || findFolderById(mapped)) {
        return mapped;
      }
    }
    const cat = typeof item.category === 'string' ? item.category.trim().toLowerCase() : '';
    return CATEGORY_DEFAULT_FOLDER[cat] ?? null;
  }

  /**
   * Builds the breadcrumb trail from Assets root to folderId.
   * @param {string | null} [folderId]
   * @returns {FolderBreadcrumbEntry[]}
   */
  function getBreadcrumb(folderId = null) {
    /** @type {FolderBreadcrumbEntry[]} */
    const root = [{ id: null, name: 'Assets' }];
    const targetId = normalizeFolderId(folderId);
    if (targetId === null) return root;

    /** @type {FolderBreadcrumbEntry[]} */
    const chain = [];
    const visited = new Set();
    let currentId = targetId;

    while (currentId !== null && !visited.has(currentId)) {
      visited.add(currentId);
      const folder = findFolderById(currentId);
      if (!folder) return root;
      chain.push({ id: folder.id, name: folder.name });
      currentId = folder.parentId;
    }

    chain.reverse();
    return root.concat(chain);
  }

  return {
    /**
     * Creates a new user folder inside root (null) or any existing parent folder.
     * @param {string} name
     * @param {string | null} [parentId]
     * @returns {{ ok: boolean, folder: AssetFolder | null, error: string | null }}
     */
    createFolder(name, parentId = null) {
      const trimmed = typeof name === 'string' ? name.trim() : '';
      if (trimmed.length === 0) {
        return { ok: false, folder: null, error: 'Folder name cannot be empty' };
      }

      const normParent = normalizeFolderId(parentId);
      if (normParent !== null && !findFolderById(normParent)) {
        return { ok: false, folder: null, error: `Parent folder not found: ${normParent}` };
      }

      if (hasSiblingWithName(trimmed, normParent)) {
        return { ok: false, folder: null, error: `A folder named "${trimmed}" already exists here` };
      }

      const id = `folder:user-${state.nextFolderSeq}`;
      state.nextFolderSeq += 1;

      const record = { id, name: trimmed, parentId: normParent };
      state.userFolders.push(record);
      notify();

      return {
        ok: true,
        folder: { id: record.id, name: record.name, parentId: record.parentId, isSystem: false },
        error: null,
      };
    },

    /**
     * Renames a user folder. Built-in system folders are protected.
     * @param {string} folderId
     * @param {string} newName
     * @returns {{ ok: boolean, folder: AssetFolder | null, error: string | null }}
     */
    renameFolder(folderId, newName) {
      if (typeof folderId !== 'string' || folderId.length === 0) {
        return { ok: false, folder: null, error: 'Folder ID is required' };
      }
      if (SYSTEM_FOLDER_IDS.has(folderId)) {
        return { ok: false, folder: null, error: 'Built-in system folders cannot be renamed' };
      }

      const target = state.userFolders.find((f) => f.id === folderId);
      if (!target) {
        return { ok: false, folder: null, error: `Folder not found: ${folderId}` };
      }

      const trimmed = typeof newName === 'string' ? newName.trim() : '';
      if (trimmed.length === 0) {
        return { ok: false, folder: null, error: 'Folder name cannot be empty' };
      }

      if (hasSiblingWithName(trimmed, target.parentId, target.id)) {
        return { ok: false, folder: null, error: `A folder named "${trimmed}" already exists here` };
      }

      target.name = trimmed;
      notify();

      return {
        ok: true,
        folder: { id: target.id, name: target.name, parentId: target.parentId, isSystem: false },
        error: null,
      };
    },

    /**
     * Deletes a user folder and moves any items/subfolders inside it back to its parentId (or root).
     * Built-in system folders cannot be deleted.
     * @param {string} folderId
     * @returns {{ ok: boolean, error: string | null }}
     */
    deleteFolder(folderId) {
      if (typeof folderId !== 'string' || folderId.length === 0) {
        return { ok: false, error: 'Folder ID is required' };
      }
      if (SYSTEM_FOLDER_IDS.has(folderId)) {
        return { ok: false, error: 'Built-in system folders cannot be deleted' };
      }

      const idx = state.userFolders.findIndex((f) => f.id === folderId);
      if (idx === -1) {
        return { ok: false, error: `Folder not found: ${folderId}` };
      }

      const target = state.userFolders[idx];
      const fallbackParentId = target.parentId ?? null;

      // Re-parent direct child folders to the deleted folder's parent
      for (let i = 0; i < state.userFolders.length; i += 1) {
        if (state.userFolders[i].parentId === folderId) {
          state.userFolders[i].parentId = fallbackParentId;
        }
      }

      // Move any items assigned to the deleted folder back to fallbackParentId
      for (const [itemId, assignedFolder] of Object.entries(state.itemFolderMap)) {
        if (assignedFolder === folderId) {
          state.itemFolderMap[itemId] = fallbackParentId;
        }
      }

      delete state.folderItemOrder[folderId];
      state.userFolders.splice(idx, 1);
      notify();

      return { ok: true, error: null };
    },

    /**
     * Assigns an asset item to a target folder (or null for root).
     * @param {string} itemId
     * @param {string | null} targetFolderId
     * @returns {{ ok: boolean, error?: string }}
     */
    moveItemToFolder(itemId, targetFolderId) {
      if (typeof itemId !== 'string' || itemId.trim().length === 0) {
        return { ok: false, error: 'Item ID is required' };
      }

      const normTarget = normalizeFolderId(targetFolderId);
      if (normTarget !== null && !findFolderById(normTarget)) {
        return { ok: false, error: `Target folder not found: ${normTarget}` };
      }

      state.itemFolderMap[itemId] = normTarget;

      // Remove from any other folder's custom order list
      const targetOrderKey = normTarget ?? ROOT_ORDER_KEY;
      for (const [fKey, list] of Object.entries(state.folderItemOrder)) {
        if (fKey === targetOrderKey) continue;
        const pos = list.indexOf(itemId);
        if (pos !== -1) {
          list.splice(pos, 1);
          if (list.length === 0) {
            delete state.folderItemOrder[fKey];
          }
        }
      }

      // Append to target folder's custom order list if one already exists
      if (Array.isArray(state.folderItemOrder[targetOrderKey])) {
        const list = state.folderItemOrder[targetOrderKey];
        if (!list.includes(itemId)) {
          list.push(itemId);
        }
      }

      notify();
      return { ok: true };
    },

    /**
     * Reorders a dragged item relative to a target item inside a folder.
     * @param {string | null} folderId
     * @param {string} draggedItemId
     * @param {string} targetItemId
     * @returns {{ ok: boolean, error?: string }}
     */
    reorderItem(folderId, draggedItemId, targetItemId) {
      if (typeof draggedItemId !== 'string' || draggedItemId.trim().length === 0) {
        return { ok: false, error: 'Dragged item ID is required' };
      }
      if (typeof targetItemId !== 'string' || targetItemId.trim().length === 0) {
        return { ok: false, error: 'Target item ID is required' };
      }

      const normFolder = normalizeFolderId(folderId);
      if (normFolder !== null && !findFolderById(normFolder)) {
        return { ok: false, error: `Folder not found: ${normFolder}` };
      }

      if (draggedItemId === targetItemId) {
        return { ok: true };
      }

      const orderKey = normFolder ?? ROOT_ORDER_KEY;
      const order = Array.isArray(state.folderItemOrder[orderKey])
        ? [...state.folderItemOrder[orderKey]]
        : [];

      const dragIdx = order.indexOf(draggedItemId);
      const targetIdx = order.indexOf(targetItemId);

      if (dragIdx !== -1 && targetIdx !== -1) {
        order.splice(dragIdx, 1);
        order.splice(targetIdx, 0, draggedItemId);
      } else if (dragIdx === -1 && targetIdx === -1) {
        order.push(draggedItemId, targetItemId);
      } else if (dragIdx === -1 && targetIdx !== -1) {
        order.splice(targetIdx, 0, draggedItemId);
      } else {
        order.splice(dragIdx, 1);
        order.push(targetItemId, draggedItemId);
      }

      state.folderItemOrder[orderKey] = order;
      notify();
      return { ok: true };
    },

    getBreadcrumb,
    listAllFolders,

    /**
     * Lists folders and items for a folder view, or searches globally across all folders
     * when a non-empty search query is provided.
     * @param {AssetItemLike[]} catalog
     * @param {string | null} [folderId]
     * @param {{ search?: string }} [options]
     * @returns {{ folders: AssetFolder[], items: AssetItemLike[], breadcrumb: FolderBreadcrumbEntry[] }}
     */
    listFolderContents(catalog, folderId = null, { search = '' } = {}) {
      const itemsList = Array.isArray(catalog) ? catalog : [];
      const currentFolderId = normalizeFolderId(folderId);
      const needle = typeof search === 'string' ? search.trim().toLowerCase() : '';
      const breadcrumb = getBreadcrumb(currentFolderId);
      const allFolders = listAllFolders();

      if (needle.length > 0) {
        const matchedFolders = allFolders.filter((f) => {
          const hay = `${f.id} ${f.name}`.toLowerCase();
          return hay.includes(needle);
        });
        const matchedItems = itemsList.filter((item) => {
          if (!item || typeof item !== 'object') return false;
          const hay = `${item.id || ''} ${item.name || ''} ${item.subtitle || ''} ${item.badge || ''} ${item.category || ''}`.toLowerCase();
          return hay.includes(needle);
        });
        return {
          folders: matchedFolders,
          items: matchedItems,
          breadcrumb,
        };
      }

      const childFolders = allFolders.filter((f) => f.parentId === currentFolderId);
      const folderItems = itemsList.filter((item) => {
        if (!item || typeof item !== 'object' || typeof item.id !== 'string') return false;
        return resolveItemFolderId(item) === currentFolderId;
      });

      const orderKey = currentFolderId ?? ROOT_ORDER_KEY;
      const customOrder = state.folderItemOrder[orderKey];
      if (Array.isArray(customOrder) && customOrder.length > 0) {
        const rank = new Map();
        for (let i = 0; i < customOrder.length; i += 1) {
          rank.set(customOrder[i], i);
        }
        folderItems.sort((a, b) => {
          const ra = rank.has(a.id) ? rank.get(a.id) : Number.POSITIVE_INFINITY;
          const rb = rank.has(b.id) ? rank.get(b.id) : Number.POSITIVE_INFINITY;
          return ra - rb;
        });
      }

      return {
        folders: childFolders,
        items: folderItems,
        breadcrumb,
      };
    },

    /**
     * Subscribes to store mutations.
     * @param {(snapshot: { folders: AssetFolder[], itemFolderMap: Record<string, string | null> }) => void} fn
     * @returns {() => void}
     */
    subscribe(fn) {
      if (typeof fn !== 'function') {
        throw new TypeError('subscribe listener must be a function');
      }
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}
