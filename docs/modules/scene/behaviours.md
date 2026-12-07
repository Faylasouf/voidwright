# Declarative behaviours

> Module: `scene` · Parent: [INDEX](INDEX.md) · Read this when: you add or change `spin`, `orbit`, `bob`, or a new behaviour


Behaviours live in small typed tables (`type u8`, entity index, params `f32[6]`) iterated per frame. No per-entity callbacks, no user code.

| Type | Params | Effect |
|---|---|---|
| spin | axis, speed (rad/s) | rotates about its own axis |
| orbit | center, axis, speed (rad/s), phase | moves around `center` in a circle (radius from current distance) |
| bob | axis, amplitude, speed | sinusoidal offset along an axis |

## Adding a new behaviour
1. Add the type id and params to [world binary format](../world/binary-format.md) and the validator (minor version bump).
2. Implement in `behaviours.js`, allocation-free.
3. Test deterministic results over N steps with hard-coded expected values.
