# Colliders, broadphase, solver and raycasting

> Module: `physics` · Parent: [INDEX](INDEX.md) · Read this when: you add colliders, spatial hashing, narrowphase tests, rigidbody stepping, or raycasting

- **Colliders (`engine/physics/colliders.js`):** Fixed-capacity SoA store (`SHAPE_SPHERE = 1`, `SHAPE_AABB = 2`, 64-bit centers, radii, half-extents, trigger flags, entity links) synced from `scene.worldPosition`.
- **Broadphase (`engine/physics/broadphase.js`):** Spatial hash grid writing candidate pairs into a preallocated `Int32Array(maxPairs * 2)`.
- **Narrowphase (`engine/physics/narrowphase.js`):** Allocation-free sphere-sphere, sphere-AABB, and AABB-AABB overlap tests writing `[nx, ny, nz, depth]` into a preallocated `Float32Array(4)`.
- **Rigidbody solver (`engine/physics/rigidbody.js`):** Fixed-step velocity, gravity, drag, positional separation, and impulse bounce integration.
- **Raycast (`engine/physics/raycast.js`):** Allocation-free ray vs. sphere/AABB collider query writing `[dist, nx, ny, nz, colliderIdx]` into `Float64Array(5)`.
