import { fileURLToPath } from "node:url";

/**
 * Absolute path of the repository root, worked out from this file's location
 * rather than from the current working directory.
 *
 * This file lives in apps/api/src/config (or apps/api/dist/config once built),
 * four folders below the root. `pnpm dev:api` runs with apps/api as the
 * working directory, so a path relative to the working directory would point
 * at the wrong place. storage-root.test.ts fails if this file is ever moved
 * without updating the number of "../".
 */
export const REPO_ROOT = fileURLToPath(new URL("../../../../", import.meta.url));