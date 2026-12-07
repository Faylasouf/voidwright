# AABB and frustum

> Module: `math` · Parent: [INDEX](INDEX.md) · Read this when: you do culling, bounds or picking


## aabb
`Float32Array(6)` = min xyz, max xyz. `fromPoints(out, packedXYZ), merge(out, a, b), transform(out, box, affineMat4), containsPoint(box, point), intersects(a, b), centerAndRadius(out, box)`.

`fromPoints(out, pointsXYZ)` reads packed triples and produces zero bounds for an empty list. `transform(out, box, affineMat4)` uses center/extents and therefore expects an affine matrix. `containsPoint(box, point)` and `intersects(a, b)` include boundary contact. `centerAndRadius(out, box)` writes `[centerX, centerY, centerZ, radius]` to four output slots.

## frustum
`Float32Array(24)` = 6 planes (a,b,c,d), normalised. `fromViewProj(out, m)` (Gribb-Hartmann). `testSphere(frustum, cx, cy, cz, r)` returns false only if fully outside. `testAabb(frustum, aabb)` returns false only if fully outside.

Planes are stored left, right, bottom, top, near, far; extraction assumes WebGL clip depth -1..1. Sphere and AABB tests return booleans and count touching a plane as not outside.

## Tests
Sphere fully inside, fully outside, straddling each plane; known matrices with hard-coded expected planes.
