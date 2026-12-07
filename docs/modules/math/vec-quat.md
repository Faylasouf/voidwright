# vec3 and quat

> Module: `math` · Parent: [INDEX](INDEX.md) · Read this when: you work with vectors, rotations or positions


## API convention (all math modules)
Output first, then inputs: `vec3.add(out, a, b)` returns `out`. Inputs may alias `out`. Vectors are `Float32Array(3)` (or `Float64Array(3)` for world positions; functions must work with either).
Every function with an `out` argument returns it; scalar functions return numbers and predicates return booleans.

## vec3
`set(out, x, y, z), copy(out, a), add(out, a, b), sub(out, a, b), scale(out, a, scalar), scaleAndAdd(out, a, b, scalar), dot(a, b), cross(out, a, b), length(a), distance(a, b), normalize(out, a), lerp(out, a, b, amount), transformMat4(out, a, matrix)`.

## quat
`identity(out), fromAxisAngle(out, axis, angleRad), fromEuler(out, xRad, yRad, zRad), multiply(out, a, b), normalize(out, a), slerp(out, a, b, amount), rotateVec3(out, rotation, vector), toMat4(out, rotation)`.

Quaternions are `[x, y, z, w]`. `fromAxisAngle(out, axis, angleRad)` normalizes the axis and maps a zero axis to identity. `fromEuler(out, xRad, yRad, zRad)` uses intrinsic XYZ composition (`qz * qy * qx`). `multiply` is the Hamilton product `a * b`; `slerp` takes the shortest path and normalizes its result. `rotateVec3` and `toMat4` expect a unit quaternion. Normalizing a zero quaternion returns identity.

## Tests
Edge cases: zero-length normalize returns zero vector (no NaN), aliasing `out === a`, quaternion round trip with `toMat4`.
