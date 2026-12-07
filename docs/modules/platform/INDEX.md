# Module: platform

> Router level 2. Parent: [MASTER](../../../MASTER.md)

**Purpose:** NOTES ONLY: future hosting, metering and payments in a separate repository.

**Owns (code):** nothing in this repository.

**Depends on:** platform receives engine manifests and bundles; the engine never depends on the platform

**Must never:** run third-party code on the platform origin; validate uploads with a different format policy

**Milestones touching this module:** M8

## Child docs (read only when needed)

| Doc | Read when |
|---|---|
| Platform implementation is outside this repository; no child doc exists yet. | planning a future marketplace or hosting service |

## Platform notes

Host on a separate origin and load games in sandboxed iframes with strict CSP. Meter traffic and process payments. Revalidate uploads server-side using the same Node validators. Listings show bundle size and `recommendedTier`.

## What the engine owes the platform

Provide a manifest, accurate bundle-size reporting and a versioned runtime.
