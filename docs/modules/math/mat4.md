# mat4

> Module: `math` · Parent: [INDEX](INDEX.md) · Read this when: you build cameras, model matrices or projections


Column-major `Float32Array(16)`, same `out`-first convention.

## API
`identity(out), copy(out, a), multiply(out, a, b), invert(out, a), transpose(out, a), perspective(out, fovYRad, aspect, near, far), lookAt(out, eye, target, up), compose(out, position, quat, scale), translate(out, a, vector), scale(out, a, vector), fromQuat(out, quat)`.

Output functions take `out` first and return it, except `invert` returns `null` for a singular matrix. Matrices multiply as `a * b` with column vectors; `translate` and `scale` post-multiply. `lookAt(out, eye, target, up)` uses a right-handed view basis and chooses deterministic fallback axes if eye equals target or up is parallel to the view direction. `compose` applies translation * rotation * scale and expects a unit quaternion. `perspective` expects `0 < fovYRad < PI`, positive aspect, and `0 < near < far`.

## Rules
- `perspective` uses clip-space depth -1..1 (WebGL convention).
- `invert` returns `null` for singular matrices; never NaN.
- For camera-relative rendering, build the view matrix with the eye at the origin; see [camera-relative](../scene/runtime-model.md).
