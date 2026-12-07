# Shader rules

> Module: `gfx` · Parent: [INDEX](INDEX.md) · Read this when: you write or edit any GLSL


- GLSL ES 3.00 (`#version 300 es`).
- Stored as JS template strings in `engine/gfx/shaders/*.js`: no file loading, no build step.
- `highp` for positions, `mediump` for colour math.
- Compile and link all programs at startup; verify status; on failure show the info log in a plain overlay.
- No dynamic loops with unbounded iteration; constant loop bounds only.
- Branches in fragment shaders only when clearly cheaper than the alternative.
