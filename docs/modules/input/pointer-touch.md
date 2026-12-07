# Pointer and touch handling

> Module: `input` · Parent: [INDEX](INDEX.md) · Read this when: you handle mouse, touch or keyboard events


- Use Pointer Events for mouse, touch and pen. `touch-action: none` on the canvas.
- Track active pointers in a preallocated table (max 5).
- Gestures: 1 pointer = orbit; 2 pointers = pinch zoom plus pan; right-drag or shift-drag = pan (desktop); wheel = zoom.
- Tap vs drag: movement under 4 px is a tap (used for picking).
- Expose state as a plain mutable struct read by the loop; no per-event allocation.
