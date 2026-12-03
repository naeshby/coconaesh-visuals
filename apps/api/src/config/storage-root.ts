import path from "node:path";

/**
 * Turns the STORAGE_ROOT setting into an absolute path.
 *
 * A relative value such as "./storage" is resolved against the repository
 * root, never against the current working directory. An absolute value
 * (production, Docker) is used as it is, with "." and ".." segments resolved.
 */
export function resolveStorageRoot(value: string, repoRoot: string): string {
  return path.resolve(repoRoot, value);
}