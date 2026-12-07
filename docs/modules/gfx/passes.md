# Frame passes

> Module: `gfx` · Parent: [INDEX](INDEX.md) · Read this when: you add or reorder a render pass


1. **Sky**: sample the baked nebula cubemap on a fullscreen triangle ([sky-nebula](sky-nebula.md)).
2. **Opaque**: entities, forward-lit, sorted by program, material, mesh; instanced where a mesh repeats.
3. **Stars**: one `gl.POINTS` draw, additive blend, depth test on, depth write off ([stars](stars.md)).
4. **Transparent / rings**: sorted far to near.
5. **Post (high tier only)**: bloom-lite (downsample, blur, add); skippable.

When render scale is under 1, render into a lower-resolution framebuffer and upscale to the canvas.
