import { createLocalStorageAdapter } from "./local-storage.adapter.js";
import type { StorageAdapter } from "./storage.types.js";

/**
 * Storage settings, one shape per driver. Adding an S3-compatible driver
 * means adding a member here and a case below; callers do not change.
 */
export type StorageConfig = { driver: "local"; rootDir: string };

export function createStorage(config: StorageConfig): StorageAdapter {
  switch (config.driver) {
    case "local":
      return createLocalStorageAdapter({ rootDir: config.rootDir });
    default: {
      // If a driver is added to StorageConfig but not handled above, this
      // line stops compiling.
      const unsupported: never = config.driver;
      throw new Error(`Unsupported storage driver: ${String(unsupported)}`);
    }
  }
}