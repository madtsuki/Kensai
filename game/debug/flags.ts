/**
 * Debug tools (overlay, window.__TEST__) exist in development and e2e builds
 * only. Write the same expression inline where code should be stripped from
 * production bundles: bundlers fold it to `false` and drop the branch.
 */
export const DEBUG_TOOLS_ENABLED = process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_E2E === "1";
