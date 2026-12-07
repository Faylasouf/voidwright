# Main loop

> Module: `app` · Parent: [INDEX](INDEX.md) · Read this when: you touch timing, update stepping or pausing


`requestAnimationFrame`; clamp `dt` to 50 ms; fixed 60 Hz simulation steps with an accumulator (cap at 5 steps per frame to avoid spirals); render once per frame. Pause on `visibilitychange`. Optional 30 fps cap.

`engine/app/stepper.js` exports the browser-independent `createStepper({ stepSec, maxDtSec, maxSteps })`. `advance(dtSec)` clamps positive finite dt, treats negative or non-finite dt as zero, preserves unconsumed time, and returns a numeric step count without allocating. The browser loop resets its timestamp baseline when hidden or resumed so a paused interval is never simulated as one large frame.

`engine/app/loop.js` runs the update callback once per fixed step and the render callback once per animation frame. It pauses on `visibilitychange` and schedules a fresh baseline on resume.
