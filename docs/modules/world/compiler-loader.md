# Compiler and reader

> Module: `world` · Parent: [INDEX](INDEX.md) · Read this when: you build `compile-world` or the `.vwld` reader


## `compile(source) -> Uint8Array`
Validate, then lay out chunks per [binary-format](binary-format.md): quantise meshes, build the string table, compute crc32 (implemented in-repo, no library), align every chunk to 4 bytes.

## `read(buffer) -> World`
- Check magic, version, chunk table bounds, crc where present.
- Create typed-array views directly on the buffer (zero copy) for `ENTS`, `MESH` data.
- Skip unknown chunks. Reject truncated or corrupt files with a message naming the failed check.

## Required tests
1. Round trip: `source -> compile -> read` equals the source's meaning for `worlds/home-nebula.world.json`.
2. Loader skips an injected unknown chunk.
3. Truncated file and bad crc are rejected.
4. Compiled home world is under 100 KiB.
