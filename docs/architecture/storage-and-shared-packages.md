# Shared packages and photograph storage

This document describes two foundations added in Phase 2 (batch 2A.2): the shared packages, and the storage layer that keeps photographs. Update it when either changes.

## 1. Shared packages

| Package | Name | Contents today |
|---|---|---|
| `packages/types` | `@coconaesh/types` | The API response envelope types, `HealthReport`, and the gallery and photo enum values (as constant arrays plus their union types) |
| `packages/validation` | `@coconaesh/validation` | `uuidSchema`, `slugSchema`, `paginationQuerySchema` (default page size 24, maximum 100) and the gallery visibility and status schemas |

### How they are built and used

- Each package compiles to `dist` with `tsc` (`pnpm packages:build`). The `exports` field points at `dist`, so Node, Vite and Vitest all load the same compiled output.
- The packages are compiled rather than imported as TypeScript source because the API runs on plain Node after `tsc`, and its `rootDir: src` setting rejects source files from outside the app.
- `pnpm dev:api`, `pnpm dev:web`, `pnpm typecheck` and `pnpm test` compile the packages first. `pnpm build` (`pnpm -r build`) builds them before the apps because the apps depend on them.
- Today the web app and the API's health service import only types from `@coconaesh/types`, so they need `dist` at type-check time but not at run time. `@coconaesh/validation` is not used by an app yet; the gallery API will be its first consumer.
- Packages depend on each other through `workspace:*`. In fish, quote it: `pnpm --filter <name> add '@coconaesh/types@workspace:*'`.

### Adding to a package

1. Edit the package's `src/` and export it from `src/index.ts` (relative imports end in `.js`).
2. Run `pnpm packages:build`. Apps see the change only after the packages are rebuilt.
3. Add a test next to the code when the package contains logic (`packages/validation` has Vitest set up).

### Enum values and Prisma

The generated Prisma client exists only in the API, so `packages/types` keeps its own copy of the gallery and photo enum values. `apps/api/src/lib/prisma-enums.test.ts` compares each shared list with the generated Prisma enum and fails if they differ. When `prisma/schema.prisma` changes an enum, update `packages/types/src/gallery.ts` in the same change.

## 2. Photograph storage

Code: `apps/api/src/lib/storage/`. Settings: `STORAGE_DRIVER` and `STORAGE_ROOT`.

### Areas

| Area | Purpose | Public? |
|---|---|---|
| `originals` | The photographer's untouched files | **Never.** Read only by the API after authorisation |
| `derivatives` | Generated sizes and formats, plain and watermarked | Not automatically. Which derivatives may be shown publicly is decided by the service layer from the database |
| `temporary` | Uploads and work in progress | No. Safe to clear |

The storage interface has no "public URL" method. Files reach a browser only through an API route. The rule that public pages show only the `WATERMARKED_*` derivatives of PUBLIC, PUBLISHED galleries belongs in the gallery service, not in storage.

### The interface

`StorageAdapter` (`storage.types.ts`) offers `ensureReady`, `put`, `getStream`, `stat`, `exists`, `delete`, `move` and `list`. Every operation takes an area and a key. Gallery logic depends only on this interface, so a different driver can replace the local one without changing it.

- `put` never replaces an existing object unless called with `overwrite: true`; otherwise it rejects with `StorageAlreadyExistsError`.
- `move` works between areas (for example `temporary` to `originals`). If the two sit on different drives it copies and then removes the source.
- `delete` resolves `true` if something was removed and `false` if nothing was there.
- `list` returns sorted keys under an optional prefix and walks the whole area, so it is meant for maintenance, not for per-request use.

### Keys

A key is a relative, slash-separated name, such as `3f2b…/original.jpg`. It is never a path. `storage-key.ts` accepts only:

- ASCII letters, digits, `_`, `-` and `.`;
- segments that start with a letter, digit or `_` (so no `.`, `..` or hidden names);
- no empty segments (so no leading, trailing or doubled slash), at most 200 characters per segment and 512 in total.

Everything else is rejected with `StorageInvalidKeyError`: absolute paths, `..`, backslashes, `:`, `%`, spaces, null bytes and non-ASCII characters. Because valid keys cannot start with a dot, the adapter's own temporary files (`.tmp-…`) can never collide with a key.

### Local driver safety

`local-storage.adapter.ts` stores objects as files under `<root>/<area>/<key>` and applies these rules, each covered by tests:

- The key is validated first. The resulting path is then checked again, after resolving symbolic links, to confirm it is inside its area.
- Symbolic links inside an area are refused. An area folder itself may be a symlink, for example to another drive.
- A write goes to a hidden temporary file in the target folder and is then moved into place, so a reader never sees a half-written photograph. A failed write cleans up its temporary file.
- Existing objects are protected from silent overwrite (the check is atomic, using a hard link).
- Files are created owner-only (`0600`) and folders `0700`.
- Errors never contain filesystem paths. The original low-level error is kept in `cause` for server logs.

### Configuration

| Variable | Default | Meaning |
|---|---|---|
| `STORAGE_DRIVER` | `local` | Storage driver. Only `local` exists today |
| `STORAGE_ROOT` | `./storage` | Folder holding the three areas |

A relative `STORAGE_ROOT` is resolved against the **repository root**, found from the code's own location (`apps/api/src/config/paths.ts`), never from the folder the API is started from. `pnpm dev:api` runs inside `apps/api`, so resolving against the working directory would have created `apps/api/storage`. An absolute value is used as it is. Use an absolute path in production.

At startup the API creates the three areas if needed and checks that they are readable and writable. If not, it prints `Storage is not ready` with the reason and does not start.

### Adding another driver (for example S3-compatible)

1. Implement `StorageAdapter` in a new file, mapping the area to a bucket or prefix and the key to an object name. Keep the key validation: call `assertValidStorageKey` first.
2. Add a member to `StorageConfig` in `create-storage.ts` and a `case` in `createStorage`. The compiler flags a driver that is declared but not handled.
3. Extend `STORAGE_DRIVER` in `src/config/env.ts` and add the new settings (bucket, endpoint, credentials) there. Credentials stay on the backend and are never exposed to the frontend.
4. Reuse the behaviour tests: the same expectations (no silent overwrite, missing objects, invalid keys, error mapping) apply to every driver.

### Known limits

- Writes that must not overwrite rely on hard links, which btrfs and ext4 support. FAT and exFAT drives do not.
- Deleting an object leaves its (empty) folder behind.
- Storage readiness is not part of `GET /api/v1/health` yet.
- The storage adapter is created and checked at startup but is not yet used by any module. The upload importer and the image pipeline come in later Phase 2 batches.