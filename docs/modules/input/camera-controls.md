# Orbit camera

> Module: `input` · Parent: [INDEX](INDEX.md) · Read this when: you change how the camera moves


Spherical coordinates (theta, phi) around a target, plus radius. phi clamped to 0.1 to 3.05 rad. Radius clamp 3 to 400 (configurable per world later). Smoothed with a critically damped follow so touch feels fluid. Writes the camera position/target; the matrices are built by [math/mat4](../math/mat4.md).
