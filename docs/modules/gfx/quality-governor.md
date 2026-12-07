# Quality tiers and the governor

> Module: `gfx` · Parent: [INDEX](INDEX.md) · Read this when: you tune quality or performance behaviour at runtime


## Tiers
| | Low | Medium | High |
|---|---|---|---|
| Render scale (start) | 0.6 | 0.8 | 1.0 |
| Max DPR | 1.5 | 2 | 2 |
| Sphere detail | 2 | 3 | 4 |
| Stars drawn | 40% | 70% | 100% |
| Lights shaded | 1 | 2 | 4 |
| Post (bloom-lite) | off | off | on |

Initial tier from a quick probe (GPU renderer string heuristics, screen size, `hardwareConcurrency`).

## Governor (`engine/app/governor.js` owns the logic; gfx exposes the knobs)
- Smoothed frame time from `requestAnimationFrame` deltas (GPU timer queries are unreliable on phones).
- Average over 18 ms for 1 s: step render scale down by 0.1 (floor 0.5), then drop a tier.
- Average under 12 ms for 4 s: step up. Hysteresis prevents flapping.
- Pause when the page is hidden; offer a 30 fps cap.
