# Decision log (ADRs)

> Section: `project` · Parent: [INDEX](INDEX.md) · Read this when: you want to change architecture, format or constraints, or wonder why something is the way it is


Do not change these without the owner's approval. New decisions: append an entry using the template at the bottom.

## 0001: WebGL2 only, forward renderer
**Context:** phones, small engine. **Decision:** WebGL2, forward rendering, no WebGL1. **Consequence:** simpler code; very old devices unsupported.

## 0002: Plain ES modules, no bundler, no TypeScript
**Decision:** native modules with JSDoc. **Consequence:** zero build step; a minifier tool may come later, written by us.

## 0003: Two world formats
**Decision:** JSON source plus compiled binary `.vwld`. **Consequence:** need a compiler and round-trip tests.

## 0004: Declarative behaviours only
**Status:** UNDER REVIEW: superseded in part by 0009 if approved.
**Decision:** worlds use a closed set (`spin`, `orbit`, `bob`). **Consequence:** remain as simple cases; JavaScript scripts may provide general game logic if 0009 is approved.

## 0005: Camera-relative rendering with 64-bit CPU positions
**Decision:** do it from the start. **Consequence:** universe-scale worlds without jitter; hard to retrofit, so it is not optional.

## 0006: Nebula baked to a cubemap at load
**Decision:** render noise once, sample per frame. **Consequence:** sky costs one texture fetch; must rebake on context restore.

## 0007: PRNG is xoshiro128** seeded by splitmix32
**Decision:** 32-bit integer maths (no BigInt). **Consequence:** fast, deterministic across devices.

## 0008: Engine, editor, runtime and exporter
**Status:** PENDING OWNER CONFIRMATION.
**Decision:** Voidwright is an engine plus browser editor, browser runtime and exporter. The runtime is separate and smaller than the editor.

## 0009: JavaScript game scripts
**Status:** PENDING OWNER CONFIRMATION.
**Decision:** Game logic is JavaScript against a small, versioned, stable engine API. Lifecycle hooks are `onStart`, `onUpdate` and `onDestroy`, with entity and input access. Scripts have no direct DOM or network access. Declarative behaviours remain for simple cases.

## 0010: Hosted-game isolation
**Status:** PENDING OWNER CONFIRMATION.
**Decision:** Hosted games run in a sandboxed iframe on a separate origin with strict CSP. Third-party code never runs on the platform origin.

## 0011: Bundle network policy
**Status:** PENDING OWNER CONFIRMATION.
**Decision:** Runtime code and assets load only from the bundle's own origin. External-service access from games is undecided and remains an open question.

## 0012: glTF 2.0 model import
**Status:** PENDING OWNER CONFIRMATION.
**Decision:** Use glTF 2.0 `.glb`/`.gltf` as the model-import format with our own parser and no import libraries. Users export FBX, Blender or 3ds Max content to glTF first.

## 0013: Separate platform project
**Status:** PENDING OWNER CONFIRMATION.
**Decision:** Hosting, metering and payments belong to a separate repository and project. The engine must remain independent.

## 0014: Default world plus replace-on-import
**Context:** The engine needs a first world before users import their own. **Decision:** Ship `home-nebula` as the bundled starter scene; a valid imported scene replaces the current scene, and users can reset to starter. **Consequence:** the runtime always has a known starting scene. **Approved by:** owner, 2026-12-07

## 0015: World loading sources
**Status:** PENDING OWNER CONFIRMATION.
**Context:** World files are user data and must not introduce network dependencies. **Decision:** Load worlds only from a file picked on the user's device or from our own origin; never arbitrary URLs. **Consequence:** sources remain under user or engine-origin control.

## 0016: World format is a public contract
**Context:** World files need to remain portable across engine releases and tools. **Decision:** Format version 1.x is additive only; reserve a namespaced `extensions` object, and preserve unknown fields. **Consequence:** compatible tools can round-trip future data; breaking changes require a new major version. **Approved by:** owner, 2026-12-07

## Template
```
## NNNN: title
**Context:** ...  **Decision:** ...  **Consequence:** ...  **Approved by:** owner, date
```
