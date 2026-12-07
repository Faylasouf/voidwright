# Compiled format (`.vwld`)

> Module: `world` · Parent: [INDEX](INDEX.md) · Read this when: you write or change the compiler, the reader, or anything byte-level


Little-endian everywhere. Every chunk is **4-byte aligned** so loaders can make typed-array views with no copying.

## Header (16 bytes)
| Offset | Type | Field |
|---|---|---|
| 0 | char[4] | magic `"VWLD"` |
| 4 | u16 | versionMajor (1) |
| 6 | u16 | versionMinor (0) |
| 8 | u32 | flags (reserved, 0) |
| 12 | u32 | chunkCount |

## Chunk table (chunkCount x 16 bytes, right after the header)
`tag char[4]`, `offset u32` (from file start, aligned), `length u32`, `crc32 u32` (0 = not computed).

## Chunks
| Tag | Content |
|---|---|
| `META` | UTF-8 JSON: name, author, description, tags, bounds, counts, and optional `worldId`, world semver `version`, `authorId`, `license`, `engineMin`, `recommendedTier`, and namespaced `extensions` |
| `STRS` | u32 count, u32 offsets, UTF-8 data (entity names and ids) |
| `SKY ` | seed u32, baseColor RGBA8, nebula colour count + colours, density f32, scale f32 |
| `STAR` | seed u32, count u32, minRadius f32, maxRadius f32, size f32, palette count + RGBA8 colours |
| `MATS` | 12-byte records: kind u8, flags u8, pad u16, colour RGBA8, roughness u8, pad |
| `MESH` | mesh table + vertex/index blobs |
| `ENTS` | entity table, structure-of-arrays |
| `BHVR` | records: type u8, entity index u32, params f32[6] |
| `SIGN` | Reserved for a future signature; not implemented. Loaders skip it as an unknown chunk. |

**Unknown chunks MUST be skipped.** Chunk order does not matter.

## MESH quantisation
Positions 3 x `int16` normalised to the mesh AABB (6 x f32 stored). Normals octahedral 2 x `int8`. Indices `u16` (compiler splits meshes over 65,535 vertices). Stride padded to 4 bytes.

## ENTS layout
Count N, then arrays back to back, each aligned: `position f32[3N]`, `rotation f32[4N]`, `scale f32[3N]`, `parent i32[N]`, `kind u8[N]`, `material u16[N]`, `mesh i32[N]`, `colourOverride RGBA8[N]`, `lightColour RGBA8[N]`, `lightIntensity f32[N]`, `name u32[N]` (index into STRS).

## Versioning
`1.x` additive only (old loaders still work). `2.0` breaking; ship `tools/migrate-world.js` with it.
