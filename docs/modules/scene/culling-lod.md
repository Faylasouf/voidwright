# Culling, LOD and sorting

> Module: `scene` · Parent: [INDEX](INDEX.md) · Read this when: you work on visibility, level of detail or render ordering


- Frustum culling against bounding spheres using [math/aabb-frustum](../math/aabb-frustum.md), writing visible IDs into a preallocated `Uint16Array`/`Int32Array`.
- Distance-based sphere detail (e.g. detail 4/3/2/1 by projected size). Skip entities smaller than about 1 px.
- Render queue keys are **packed integers** (program, material, mesh, depth bucket) sorted in place, no allocation.
- Transparent entities sort far to near.
- Stress test: 2,000-entity world must stay inside [perf budgets](../gfx/perf-budgets.md).
