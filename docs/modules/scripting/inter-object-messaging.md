# Inter-Object Scripting & Messaging (`engine/scripting/messaging.js`)

> Module: `scripting` · Parent: [INDEX](INDEX.md) · Read this when: attaching Unity-style `.js` scripts to entities, validating scripts under strict CSP, or using `engine/scripting/messaging.js` for inter-object gameplay communication

**Purpose:** Enables Unity-style `.js` file script components that run safely under strict Content Security Policy (CSP) without `'unsafe-eval'`, and provides a deterministic, error-isolated inter-object messaging and spatial query layer (`engine/scripting/messaging.js`) so entities can discover, measure, and communicate with each other during gameplay.

---

## Unity-Style `.js` File Script Attachment

In Voidwright, game logic lives in standalone `.js` files stored in a project's `projects/<slug>/scripts/` folder (managed by the [Project Brain](../tools/project-server.md)) and attached to entities as script components.

- **Data stays declarative:** A scene's `.world.json` stores only a reference to the script component (`id`, `file` / `templateId`, `name`, `enabled`, and typed `params` overrides)—never arbitrary unvalidated runtime code blobs when using file-backed scripts.
- **Lifecycle hooks:** Each `.js` script exports (or defines) optional lifecycle hooks executed in deterministic registration order by `engine/scripting/runner.js`:
  - `onStart(api, entity, params)` — runs once when entering Play mode (or on dynamic spawn).
  - `onUpdate(api, entity, dt, params)` — runs every frame with clamped delta time `dt` (seconds).
  - `onDestroy(api, entity, params)` — runs when the entity is removed or when exiting Play mode to release subscriptions and state.
- **Per-script error isolation:** If a script throws in `onStart`, `onUpdate`, `onDestroy`, or an `onMessage` callback, only that script instance is faulted and logged; the engine render loop and all other entity scripts continue running cleanly.

---

## CSP-Safe Static Validation (No `new Function` / No `'unsafe-eval'`)

Hardened browser environments and exported static bundles enforce strict Content Security Policy (`script-src 'self'`), which blocks `eval()` and `new Function()`. Voidwright's script pipeline is **100% CSP-safe**:

1. **Static lexical & structural validation:** `validateScriptCode(code)` inspects script source without invoking `new Function()` or `eval()`. It strips single-line (`//`) and block (`/* ... */`) comments, verifies balanced delimiters (`()`, `{}`, `[]`) and terminated string/template literals, and checks for basic syntax integrity purely in JavaScript.
2. **Forbidden API denylist:** Static validation rejects scripts referencing DOM, network, storage, Node, or dynamic-eval globals:
   - `window`, `document`, `globalThis`
   - `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`
   - `Worker`, `SharedWorker`, `ServiceWorker`, `importScripts`
   - `localStorage`, `sessionStorage`, `indexedDB`
   - `eval`, `Function` constructor, dynamic `import()`
   - `process`, `require`
3. **Same-origin `.js` module loading:** File-backed scripts in `projects/<slug>/scripts/*.js` are served by `tools/serve.js` + `tools/project-server.js` as same-origin `text/javascript; charset=utf-8` ES modules, so the browser parses and executes them natively under strict CSP with full DevTools stack traces and zero `'unsafe-eval'` requirement.

---

## Inter-Object Messaging API (`engine/scripting/messaging.js`)

`engine/scripting/messaging.js` is a pure, zero-dependency ES module (Node-testable, no DOM/WebGL imports) exposed to entity scripts on the frozen `api` object (e.g. `api.messaging` / top-level helpers). It reads live entity coordinates directly from the scene's SoA `position` / `rotation` / `scale` arrays.

| Function | Signature | Behavior |
|---|---|---|
| **`sendMessage`** | `sendMessage(targetEntityId, eventName, payload?)` | Delivers `eventName` and `payload` directly to all listeners registered on `targetEntityId`. Returns the number of handlers invoked (`0` if the target has no listener for `eventName`). Handler errors are caught and isolated. |
| **`broadcast`** | `broadcast(eventName, payload?, options?)` | Dispatches `eventName` to every entity subscribed to `eventName` across the active scene. Optional `options` supports `{ excludeEntityId, tag, originEntityId, maxRadius }` for scoped broadcasts. Returns total handlers invoked. |
| **`onMessage`** | `onMessage(entityId, eventName, handler)` | Registers `handler(payload, meta)` for `entityId` on `eventName`, where `meta` includes `{ eventName, targetId, senderId }`. Returns an `unsubscribe()` function. All listeners for an entity are automatically cleared on `onDestroy` / Play-mode reset. |
| **`findEntityByName`** | `findEntityByName(name)` | Finds the first entity in the scene whose `name` (or fallback `id`) matches `name`. Returns a frozen snapshot `{ id, name, tag, position, rotation, scale }` or `null` if not found. |
| **`findEntitiesByTag`** | `findEntitiesByTag(tag)` | Returns an array of frozen entity snapshots for all entities carrying `tag` (e.g. `'enemy'`, `'target'`, `'pickup'`). Returns `[]` when none match. |
| **`getDistance`** | `getDistance(entityIdA, entityIdB)` | Computes the Euclidean 3D distance $\sqrt{\Delta x^2 + \Delta y^2 + \Delta z^2}$ between two entities from their live SoA `scene.position` arrays. Returns `Infinity` if either entity ID does not exist. |
| **`getNearbyEntities`** | `getNearbyEntities(originEntityId, radius, filter?)` | Returns entities within `radius` world units of `originEntityId` (excluding `originEntityId` itself), sorted nearest-first as `{ id, name, tag, distance, position }`. Optional `filter` accepts a `tag` string or predicate `(entity) => boolean`. |

### Guardrails
- **Zero-crash guarantee:** Missing entity IDs, non-finite radii, or throwing listener callbacks never crash the caller or engine loop.
- **Non-destructive Play-mode lifecycle:** Entering Play mode creates a fresh messaging bus bound to the active play scene; pressing **Stop** tears down all `onMessage` subscriptions so no stale listeners leak across editor sessions.

---

## Shooter ↔ Target Combat Pattern

The canonical inter-object gameplay pattern pairs a **Shooter** script (`projects/<slug>/scripts/shooter.js`) with a **Target** script (`projects/<slug>/scripts/target.js`). Neither script accesses DOM or engine internals—both coordinate exclusively through `engine/scripting/messaging.js`.

### 1. `shooter.js` (attached to the Player or Turret entity)

```js
// Params: { range: 15, cooldown: 0.6, damage: 25, targetTag: 'target' }
let timer = 0;

export function onStart(api, entity, params) {
  timer = 0;
}

export function onUpdate(api, entity, dt, params) {
  timer = Math.max(0, timer - dt);
  if (timer > 0) return;

  const range = Number.isFinite(params.range) ? params.range : 15;
  const tag = typeof params.targetTag === 'string' ? params.targetTag : 'target';
  const nearby = api.messaging.getNearbyEntities(entity.id, range, tag);
  if (nearby.length === 0) return;

  const nearest = nearby[0];
  const dist = api.messaging.getDistance(entity.id, nearest.id);
  if (dist <= range) {
    api.messaging.sendMessage(nearest.id, 'damage', {
      amount: Number.isFinite(params.damage) ? params.damage : 25,
      from: entity.id,
      distance: dist,
    });
    timer = Number.isFinite(params.cooldown) ? params.cooldown : 0.6;
  }
}
```

### 2. `target.js` (attached to Enemy / Target entities with `tag: "target"`)

```js
// Params: { maxHp: 100 }
let hp = 100;
let unsubDamage = null;

export function onStart(api, entity, params) {
  hp = Number.isFinite(params.maxHp) ? params.maxHp : 100;
  unsubDamage = api.messaging.onMessage(entity.id, 'damage', (payload) => {
    if (hp <= 0) return;
    const amount = payload && Number.isFinite(payload.amount) ? payload.amount : 10;
    hp = Math.max(0, hp - amount);

    if (hp === 0) {
      // Move defeated target out of play and notify score/HUD listeners
      api.entities.setScale(entity.id, 0.001, 0.001, 0.001);
      api.messaging.broadcast('target:destroyed', {
        targetId: entity.id,
        killerId: payload ? payload.from : null,
      });
    }
  });
}

export function onDestroy() {
  if (unsubDamage) {
    unsubDamage();
    unsubDamage = null;
  }
}
```

---

## Related Docs

- [M9-scripting.md](../../roadmap/M9-scripting.md) — core scripting lifecycle and versioned API milestone
- [scripts-cameras-audio.md](../editor/scripts-cameras-audio.md) — Script Studio inspector and Play-in-Editor workflow
- [project-server.md](../tools/project-server.md) — local `projects/<slug>/scripts/` storage and REST API
- [E4-project-hub-redesign-100.md](../../roadmap/E4-project-hub-redesign-100.md) — E4 100-prompt milestone handoff
