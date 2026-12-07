/**
 * Pure Context Menu Model for the Voidwright editor.
 * Generates structured menu descriptors without DOM globals.
 */

const VALID_TARGET_TYPES = new Set(['entity', 'viewport', 'hierarchy-empty']);

/**
 * @param {string} id
 * @param {string} label
 * @param {string} [shortcut='']
 * @param {boolean} [disabled=false]
 */
function menuItem(id, label, shortcut = '', disabled = false) {
  return {
    id,
    label,
    shortcut,
    disabled: Boolean(disabled),
    separator: false,
  };
}

/**
 * @param {string} id
 */
function menuSeparator(id) {
  return {
    id,
    label: '',
    shortcut: '',
    disabled: true,
    separator: true,
  };
}

/**
 * Builds a structured context menu for the given editor target and state.
 * @param {'entity' | 'viewport' | 'hierarchy-empty'} targetType
 * @param {{ selectionCount?: number, canPaste?: boolean, canUndo?: boolean, canRedo?: boolean, isPlaying?: boolean }} [state]
 * @returns {Array<{ id: string, label: string, shortcut: string, disabled: boolean, separator: boolean }>}
 */
export function buildContextMenu(targetType, state = {}) {
  if (!VALID_TARGET_TYPES.has(targetType)) {
    throw new RangeError(
      `Invalid context menu targetType "${String(targetType)}"; expected one of: entity, viewport, hierarchy-empty`,
    );
  }

  const selectionCount = Number.isFinite(state?.selectionCount) ? Math.max(0, state.selectionCount) : 0;
  const canPaste = Boolean(state?.canPaste);
  const canUndo = Boolean(state?.canUndo);
  const canRedo = Boolean(state?.canRedo);
  const isPlaying = Boolean(state?.isPlaying);
  const hasSelection = selectionCount > 0;

  if (targetType === 'entity') {
    return [
      menuItem('entity.focus', 'Focus', 'F', !hasSelection),
      menuSeparator('sep.entity.1'),
      menuItem('entity.duplicate', 'Duplicate', 'Ctrl+D', !hasSelection || isPlaying),
      menuItem('entity.copy', 'Copy', 'Ctrl+C', !hasSelection),
      menuItem('entity.paste', 'Paste', 'Ctrl+V', !canPaste || isPlaying),
      menuSeparator('sep.entity.2'),
      menuItem('entity.reset-transform', 'Reset Transform', '', !hasSelection || isPlaying),
      menuItem('entity.delete', 'Delete', 'Del', !hasSelection || isPlaying),
    ];
  }

  const addItems = [
    menuItem('entity.add-sphere', 'Add Sphere', '', isPlaying),
    menuItem('entity.add-box', 'Add Box', '', isPlaying),
    menuItem('entity.add-ring', 'Add Ring', '', isPlaying),
    menuItem('entity.add-light', 'Add Light', '', isPlaying),
  ];

  const editItems = [
    menuSeparator('sep.edit.1'),
    menuItem('entity.paste', 'Paste', 'Ctrl+V', !canPaste || isPlaying),
    menuSeparator('sep.edit.2'),
    menuItem('edit.undo', 'Undo', 'Ctrl+Z', !canUndo || isPlaying),
    menuItem('edit.redo', 'Redo', 'Ctrl+Shift+Z', !canRedo || isPlaying),
  ];

  if (targetType === 'viewport') {
    return [
      ...addItems,
      ...editItems,
      menuSeparator('sep.viewport.3'),
      menuItem('entity.focus', 'Focus', 'F', !hasSelection),
    ];
  }

  // hierarchy-empty
  return [
    ...addItems,
    ...editItems,
  ];
}
