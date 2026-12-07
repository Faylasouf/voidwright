# Editor shell and inspector

> Module: `editor` · Parent: [INDEX](INDEX.md) · Read this when: you build panels, selection or picking


Plain DOM and our own CSS. Panels: object list, inspector (name, position, size, colour, spin, orbit), toolbar (add planet/star/shard/ring, duplicate, delete). Picking uses the CPU-side scene (ray vs bounding spheres), not GPU readback. Selection shown with an outline drawn by our renderer. UX reference: the early prototype.
