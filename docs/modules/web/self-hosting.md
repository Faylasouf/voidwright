# Self-hosting rules

> Module: `web` · Parent: [INDEX](INDEX.md) · Read this when: you add any script, style, font, image or request to a page


- Every request must go to **our own origin**. Verify in the browser Network panel.
- World loading follows ADR 0009 (pending owner confirmation): accept a user-picked file or a same-origin URL only; never fetch arbitrary URLs or contact the marketplace website.
- The M0.1 blank `index.html` uses inline CSS for its background and makes no external requests.
- Fonts: start with the system font stack. A self-hosted font file in `web/fonts/` is allowed later; an engine-drawn SDF font is a stretch goal.
- No analytics, no remote logging, no CDN scripts, no `<link>` to external stylesheets.
- The M1.1 page uses `default-src 'self'`; `style-src 'self' 'unsafe-inline'` permits only its inline layout styles. The viewer entry and its module graph load from the same origin.
