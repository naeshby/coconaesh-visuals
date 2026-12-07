# Gallery schema and publication rules

This document describes the Phase 2A.3 database design and the rules that sit on top of it. Update it when the schema or the rules change.

## 1. Models

| Model | Table | Purpose |
|---|---|---|
| `Category` | `categories` | Editable categories (Portraits, Events, and so on). A table, not an enum, so categories need no code change |
| `Gallery` | `galleries` | One model for public collections and, later, private client galleries |
| `Photo` | `photos` | One row per photograph: file facts, descriptive details, publication state and processing state |
| `PhotoDerivative` | `photo_derivatives` | Generated sizes and formats, plain and watermarked |
| `GalleryPhoto` | `gallery_photos` | A photograph's membership in a gallery, with its own order and caption |
| `Tag`, `PhotoTag` | `tags`, `photo_tags` | Free-form labels on photographs |

A photograph can belong to many galleries without being duplicated. Gallery-specific order and captions live on `GalleryPhoto`.

## 2. Cover photograph

`Gallery.coverPhotoId` is a composite foreign key: `(id, coverPhotoId)` must exist in `gallery_photos(galleryId, photoId)`. The database therefore guarantees that a gallery's cover belongs to that gallery.

- Setting a cover: the photograph must already be in the gallery. Otherwise the database rejects it.
- Removing a cover photograph from the gallery, or deleting that photograph, is **blocked** while it is the cover. The service must clear `coverPhotoId` first, in the same transaction.
- Deleting a gallery that has a cover works. Its memberships are removed and its photographs survive.
- **Gallery ids are supplied by the application.** A gallery's `id` is also part of the cover key. In testing, Prisma did not fill in the `@default(uuid())` for it, so code that creates a gallery must pass `id: randomUUID()`. The integration test "gallery creation (informational)" reports what the installed engine does.

## 3. Public exposure rules

| Item | Public when |
|---|---|
| Gallery, in listings, portfolio, homepage and sitemap | visibility `PUBLIC` and status `PUBLISHED` |
| Gallery, by direct link only (marked `noindex`, never listed) | visibility `UNLISTED` and status `PUBLISHED` |
| Gallery with visibility `PRIVATE` | Never. Access comes from client authorisation (Phase 3) |
| Gallery in `DRAFT` or `ARCHIVED` | Never. Administrator only |
| Photograph | status `PUBLISHED`, processing `READY`, and in a gallery that permits public access |
| Photograph in `DRAFT` | Never |
| Photograph `ARCHIVED` | Never. It stays stored |

- Unpublishing a photograph removes it from every public gallery view without removing its gallery memberships.
- Archiving a gallery does not archive its photographs.
- The storage layer never decides public access. The service layer decides from the database state.
- **Deferred to Phase 3:** whether DRAFT or ARCHIVED photographs reach private client galleries. That needs the client proofing and delivery workflow designed first.

## 4. Status transitions

The rules are pure functions in `apps/api/src/modules/publication/publication.rules.ts`. The service layer calls them inside a transaction and writes the result.

| Change | `status` | `publishedAt` | `archivedAt` (photographs) |
|---|---|---|---|
| Publish (a photograph must be `READY`) | `PUBLISHED` | set to now, or kept if it already has one | cleared |
| Return to draft | `DRAFT` | cleared | cleared |
| Archive | `ARCHIVED` | kept | set to now |
| Restore an archived item | `PUBLISHED` if it has a `publishedAt`, otherwise `DRAFT` | unchanged | cleared |

- Asking for the status an item already has changes nothing.
- Galleries have no `archivedAt`.
- **The restore default is an inference, not something the owner confirmed.** An archived item can also be moved explicitly to `DRAFT` or `PUBLISHED`.

## 5. Database CHECK constraints

Added by hand to the migration, because Prisma does not model them:

| Constraint | Rule |
|---|---|
| `galleries_published_requires_published_at` | a `PUBLISHED` gallery has `publishedAt` |
| `photos_published_requires_published_at` | a `PUBLISHED` photograph has `publishedAt` |
| `photos_published_requires_ready` | a `PUBLISHED` photograph has processing `READY` |
| `photos_archived_requires_archived_at` | an `ARCHIVED` photograph has `archivedAt` |

**Consequence for reprocessing:** a published photograph can never move to `PENDING`, `PROCESSING` or `FAILED`. Regenerating derivatives (for example when the watermark changes) must write the new files and update their rows while the photograph stays `READY`, or unpublish it first. `checkProcessingStatusChange` encodes this rule.

Not constrained by the database: a `DRAFT` row with a leftover `archivedAt`. Only the rules prevent it. A fifth CHECK (`archivedAt` set only when `ARCHIVED`) is possible if wanted.

## 6. Deletion behaviour

| Deleting | What happens |
|---|---|
| A gallery | Its memberships go. Its photographs survive |
| A photograph | Its derivative rows, memberships and tag links go. **Blocked** if it is a gallery's cover |
| A category | Blocked while galleries use it |
| Stored files | The database never removes files. The service must delete storage objects, otherwise they are orphaned |

Archiving is the normal way to retire a photograph. Hard delete is a rare administrator action.

## 7. Dates, locations and sizes

- `Photo.capturedOn` and `Gallery.shootDate` are calendar dates with no time and no time zone, because camera clocks rarely record one. They are `YYYY-MM-DD` strings at the API boundary.
- GPS and other location data are never stored. A gallery's `location` is free text typed by the photographer and is never derived from EXIF.
- File sizes are `BigInt` columns. `JSON.stringify` rejects `bigint`, so the API converts them to numbers with `bigintToSafeNumber` (`apps/api/src/lib/bigint.ts`), which throws rather than lose precision.
- Photograph dimensions are recorded after EXIF orientation is applied.

## 8. Input validation

The schemas are in `packages/validation` and share one limits table (`TEXT_LIMITS`):

| Field | Limit |
|---|---|
| Title | 150 characters |
| Gallery description | 1,000 |
| Editorial introduction | 5,000 |
| Location | 150 |
| Caption | 500 |
| Alt text | 300 |
| Category name | 80 |
| Category description | 500 |

Text is plain: HTML-like content and control characters are rejected. A blank string or `null` clears an optional field. Create and update schemas reject unknown fields and **cannot set** `status`, `publishedAt`, `archivedAt` or `coverPhotoId`. Those go through the dedicated status and cover schemas, so the rules above always apply. Photograph updates cannot touch file details, dimensions, checksums or processing state.

## 9. Verification

- **Schema check script:** `infrastructure/scripts/verify-phase2a3-schema.sql` runs 26 checks in a transaction it rolls back. It refuses to run unless the database name ends in `_migcheck` or `_test`.
- **Integration tests:** `apps/api/src/db/schema.integration.test.ts` runs the same ground through the real Prisma client, and checks that the publication rules agree with the CHECK constraints.

Running the integration tests:

```bash
docker compose exec -T postgres createdb -U coconaesh coconaesh_test   # once
pnpm db:test:migrate        # apply migrations to coconaesh_test
pnpm test:integration       # run the tests
```

The test database name is derived from `DATABASE_URL` (`coconaesh_dev` becomes `coconaesh_test`) unless `TEST_DATABASE_URL` is set. It must end in `_test` and must not be the development database. The test client also asks the server which database it is connected to and refuses anything else. The tests empty every table in the test database before each test and after the last one. `pnpm test` never touches a database.

## 10. Open points

- The restore default in section 4 is unconfirmed.
- The optional fifth CHECK in section 5.
- Storage files are not removed by database deletes (section 6).
- Phase 3 decides how private galleries treat photograph status (section 3).
