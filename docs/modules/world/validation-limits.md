# Validation rules and limits

> Module: `world` · Parent: [INDEX](INDEX.md) · Read this when: you validate worlds, change limits, or handle untrusted files


## Limits (v1; loaders **reject**, never silently truncate)
| Limit | Hard max | Recommended |
|---|---|---|
| Compiled file size | 4 MiB | under 1 MiB |
| Entities | 4,096 | under 500 |
| Meshes | 256 | under 32 |
| Vertices per mesh | 65,535 | under 10,000 |
| Total visible triangles | 300,000 | under 120,000 |
| Stars | 20,000 | 6,000 |
| Lights | 8 | 4 |
| Behaviours | 4,096 | n/a |
| String length | 128 chars | n/a |

## Rules
- `format` and `version` required. Major above the engine's supported major is rejected with a clear message.
- All `id`s unique; every reference (`material`, `mesh`, `parent`) resolves; parent chains have no cycles and depth at most 16.
- No NaN or Infinity anywhere. Colours match `#rrggbb`.
- Strings are display text only. Nothing in a world is ever executed or fetched.

## Required tests
One test per rule above, each with a minimal bad world that must be rejected with a message naming the problem.
