---
name: React renderer versions
description: React and ReactDOM peer-version alignment in Vite artifacts within this workspace.
---

When a Replit workspace app must override its React version for a library peer dependency, pin `react` and `react-dom` to the same exact release in that artifact; do not change the root catalog if sibling Expo apps depend on its pin. Vite may retain the previous renderer in its optimized dependency cache after installation, so force dependency re-optimization when the preview still reports a version mismatch.

**Why:** Clerk required a newer supported React release than the workspace catalog, and installing only React plus restarting left the browser using the old ReactDOM bundle.

**How to apply:** Check the package manager's resolved versions for both packages, update them together at the artifact level, then refresh Vite's optimized dependencies before debugging hook errors.
