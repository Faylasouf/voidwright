# Runtime model and camera-relative rendering

> Module: `scene` · Parent: [INDEX](INDEX.md) · Read this when: you add component data, change transforms, or touch positions


## Structure-of-arrays (integer entity IDs)
- `Float64Array position[3*N]` (64-bit world position)
- `Float32Array rotation[4*N]`, `scale[3*N]`, `worldMatrix[16*N]`
- `Uint16Array kind[N]`, `materialId[N]`, `meshId[N]`, `flags[N]`; `Int32Array parent[N]`
- Capacity is fixed from the world's declared counts at load; **no growth in the frame loop**.

## Camera-relative rendering (ADR 0005, mandatory)
Each frame subtract the camera position **in 64-bit on the CPU**, then write 32-bit results for the GPU. The GPU never sees huge coordinates.

## Update order
behaviours -> parent-before-child transforms -> world matrices -> hand off to culling.

## World swap and resource lifetime
Validate a candidate world before changing the current scene. For a valid swap, release the old world's resources before building the new scene. Every GPU object is created and released through the backend; the sky is re-baked for the incoming world. A lifecycle test loads world A, then B, then A fifty times and checks that object counts remain stable.
