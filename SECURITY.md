# Security Policy

## Local-First Security Model

Voidwright is designed to run locally on a developer's machine (`node tools/serve.js`) with:

- **Strict same-origin policy** and explicit Content Security Policy (`default-src 'self'; script-src 'self'`) — no external CDNs, no remote scripts, and no `eval`/`new Function` execution on script attach.
- **Strict filesystem sandboxing** in `tools/project-server.js` — all `/api/projects/**` endpoints reject path traversal (`..`, absolute paths, invalid slugs) and enforce `.js`-only script file uploads.
- **No external telemetry or network calls** at runtime.

## Reporting a Vulnerability

If you discover a security vulnerability (such as a path traversal bypass, CSP bypass, or unsafe script execution vector):

1. **Do not** open a public GitHub issue with exploit details.
2. Use GitHub's **Private Vulnerability Reporting** (under the repository's **Security** tab) to report the issue directly to the maintainers.
3. Include steps to reproduce and the affected file(s). We will acknowledge receipt and work on a fix promptly.
