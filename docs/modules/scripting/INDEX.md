# Module: scripting

> Router level 2. Parent: [MASTER](../../../MASTER.md)

**Purpose:** JavaScript game logic constraints, versioned engine API, CSP-safe `.js` file scripts, and inter-object messaging.

**Owns (code):** `engine/scripting/*` (script API, lifecycle runner, inter-object messaging, and script isolation; no editor implementation).

**Depends on:** `runtime`, `scene`, `input`

**Must never:** expose DOM, browser network APIs or implementation internals; require `'unsafe-eval'`; let one bad script crash the loop

**Milestones touching this module:** M9, E4

## Child docs (read only when needed)

| Doc | Read when |
|---|---|
| [inter-object-messaging.md](inter-object-messaging.md) | attaching Unity-style `.js` scripts, running CSP-safe static validation, or using `engine/scripting/messaging.js` (`sendMessage`, `broadcast`, `onMessage`, `findEntityByName`, `findEntitiesByTag`, `getDistance`, `getNearbyEntities`) |

## Related modules

- [runtime](../runtime/INDEX.md)
- [input](../input/INDEX.md)
- [scene](../scene/INDEX.md)
- [tools](../tools/INDEX.md)

## Core constraints

Scripts use lifecycle hooks `onStart`, `onUpdate` and `onDestroy`, plus entity, input, and inter-object messaging access. Updates use one documented deterministic order. The API has a version policy, CSP-safe static validation (no `eval` or `new Function`), and isolated error handling. Declarative behaviours remain supported for simple cases.
