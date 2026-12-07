-- CocoNaesh Visuals: Phase 2A.3 schema verification.
--
-- Checks the constraints the Phase 2A.3 migration adds: the composite cover
-- photograph key, deletion behaviour, the publication CHECK constraints,
-- categories, and the BigInt size columns.
--
-- Run it ONLY against a throwaway database whose name ends in _migcheck or
-- _test. It refuses to run anywhere else. Everything it does happens inside a
-- transaction that is rolled back at the end, so no data is kept.
--
-- It exits with an error if any check fails.

\set ON_ERROR_STOP on
BEGIN;

DO $$
BEGIN
  IF current_database() !~ '(_migcheck|_test)$' THEN
    RAISE EXCEPTION 'Refusing to run: % is not a throwaway database (its name must end in _migcheck or _test).', current_database();
  END IF;
END $$;

CREATE TEMP TABLE check_results (n serial, name text, outcome text);

-- Records PASS if the statement runs without error.
CREATE FUNCTION pg_temp.expect_ok(label text, stmt text) RETURNS void
LANGUAGE plpgsql AS $f$
BEGIN
  BEGIN
    EXECUTE stmt;
    INSERT INTO check_results (name, outcome) VALUES (label, 'PASS');
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO check_results (name, outcome)
    VALUES (label, 'FAIL: unexpected error ' || SQLSTATE || ' ' || SQLERRM);
  END;
END
$f$;

-- Records PASS only if the statement is rejected with the expected SQLSTATE
-- (23503 foreign key, 23505 unique, 23514 check).
CREATE FUNCTION pg_temp.expect_error(label text, expected_state text, stmt text) RETURNS void
LANGUAGE plpgsql AS $f$
BEGIN
  BEGIN
    EXECUTE stmt;
    INSERT INTO check_results (name, outcome)
    VALUES (label, 'FAIL: the statement succeeded but should have been rejected');
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE = expected_state THEN
      INSERT INTO check_results (name, outcome) VALUES (label, 'PASS');
    ELSE
      INSERT INTO check_results (name, outcome)
      VALUES (label, 'FAIL: expected ' || expected_state || ' but got ' || SQLSTATE || ' ' || SQLERRM);
    END IF;
  END;
END
$f$;

-- ------------------------------------------------------------------
-- Fixtures
-- ------------------------------------------------------------------
INSERT INTO photos (id, "originalFilename", "originalKey", "originalSizeBytes", "checksumSha256", width, height, "updatedAt")
VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'a1.jpg', 'k-a1', 1000, 'sha-a1', 100, 100, now()),
  ('00000000-0000-0000-0000-0000000000a2', 'a2.jpg', 'k-a2', 1000, 'sha-a2', 100, 100, now()),
  ('00000000-0000-0000-0000-0000000000a3', 'a3.jpg', 'k-a3', 1000, 'sha-a3', 100, 100, now()),
  ('00000000-0000-0000-0000-0000000000a4', 'a4.jpg', 'k-a4', 1000, 'sha-a4', 100, 100, now());

INSERT INTO galleries (id, title, slug, "updatedAt")
VALUES
  ('00000000-0000-0000-0000-0000000000b1', 'Gallery 1', 'gallery-1', now()),
  ('00000000-0000-0000-0000-0000000000b2', 'Gallery 2', 'gallery-2', now()),
  ('00000000-0000-0000-0000-0000000000b3', 'Gallery 3', 'gallery-3', now());

INSERT INTO categories (id, name, slug, "updatedAt")
VALUES
  ('00000000-0000-0000-0000-0000000000d1', 'Portraits', 'portraits', now()),
  ('00000000-0000-0000-0000-0000000000d2', 'Unused', 'unused', now());

UPDATE galleries SET "categoryId" = '00000000-0000-0000-0000-0000000000d1'
WHERE id = '00000000-0000-0000-0000-0000000000b3';

-- Hide the empty rows the check helpers return; the report is printed at the end.
\o /dev/null

-- ------------------------------------------------------------------
-- Cover photograph (composite foreign key)
-- ------------------------------------------------------------------
SELECT pg_temp.expect_ok('cover: add photo a1 to gallery b1', $q$
  INSERT INTO gallery_photos (id, "galleryId", "photoId")
  VALUES ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1')
$q$);

SELECT pg_temp.expect_ok('cover: add photo a2 to gallery b2', $q$
  INSERT INTO gallery_photos (id, "galleryId", "photoId")
  VALUES ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a2')
$q$);

SELECT pg_temp.expect_ok('cover: a valid cover (a member photo) is accepted', $q$
  UPDATE galleries SET "coverPhotoId" = '00000000-0000-0000-0000-0000000000a1'
  WHERE id = '00000000-0000-0000-0000-0000000000b1'
$q$);

SELECT pg_temp.expect_error('cover: a photo from ANOTHER gallery is rejected', '23503', $q$
  UPDATE galleries SET "coverPhotoId" = '00000000-0000-0000-0000-0000000000a2'
  WHERE id = '00000000-0000-0000-0000-0000000000b1'
$q$);

SELECT pg_temp.expect_error('cover: a photo that is in no gallery is rejected', '23503', $q$
  UPDATE galleries SET "coverPhotoId" = '00000000-0000-0000-0000-0000000000a3'
  WHERE id = '00000000-0000-0000-0000-0000000000b1'
$q$);

SELECT pg_temp.expect_error('cover: removing the current cover from its gallery is blocked', '23503', $q$
  DELETE FROM gallery_photos
  WHERE "galleryId" = '00000000-0000-0000-0000-0000000000b1' AND "photoId" = '00000000-0000-0000-0000-0000000000a1'
$q$);

SELECT pg_temp.expect_error('cover: deleting the photo that is a cover is blocked', '23503', $q$
  DELETE FROM photos WHERE id = '00000000-0000-0000-0000-0000000000a1'
$q$);

SELECT pg_temp.expect_ok('cover: clearing the cover, then removing the photo from the gallery, works', $q$
  UPDATE galleries SET "coverPhotoId" = NULL WHERE id = '00000000-0000-0000-0000-0000000000b1';
  DELETE FROM gallery_photos
  WHERE "galleryId" = '00000000-0000-0000-0000-0000000000b1' AND "photoId" = '00000000-0000-0000-0000-0000000000a1'
$q$);

SELECT pg_temp.expect_ok('cover: clearing the cover, then deleting the photo, works', $q$
  INSERT INTO gallery_photos (id, "galleryId", "photoId")
  VALUES ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1');
  UPDATE galleries SET "coverPhotoId" = '00000000-0000-0000-0000-0000000000a1'
  WHERE id = '00000000-0000-0000-0000-0000000000b1';
  UPDATE galleries SET "coverPhotoId" = NULL WHERE id = '00000000-0000-0000-0000-0000000000b1';
  DELETE FROM photos WHERE id = '00000000-0000-0000-0000-0000000000a1'
$q$);

SELECT pg_temp.expect_ok('cover: the deleted photo left no gallery membership behind', $q$
  DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM gallery_photos WHERE "photoId" = '00000000-0000-0000-0000-0000000000a1') THEN
      RAISE EXCEPTION 'membership still present';
    END IF;
  END $$
$q$);

SELECT pg_temp.expect_ok('cover: deleting a whole gallery that has a cover works', $q$
  UPDATE galleries SET "coverPhotoId" = '00000000-0000-0000-0000-0000000000a2'
  WHERE id = '00000000-0000-0000-0000-0000000000b2';
  DELETE FROM galleries WHERE id = '00000000-0000-0000-0000-0000000000b2'
$q$);

SELECT pg_temp.expect_ok('cover: that gallery''s memberships are gone but its photo survives', $q$
  DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM gallery_photos WHERE "galleryId" = '00000000-0000-0000-0000-0000000000b2') THEN
      RAISE EXCEPTION 'membership still present';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM photos WHERE id = '00000000-0000-0000-0000-0000000000a2') THEN
      RAISE EXCEPTION 'photo was deleted';
    END IF;
  END $$
$q$);

-- ------------------------------------------------------------------
-- Memberships
-- ------------------------------------------------------------------
SELECT pg_temp.expect_ok('membership: one photo can be in two galleries', $q$
  INSERT INTO gallery_photos (id, "galleryId", "photoId")
  VALUES ('00000000-0000-0000-0000-0000000000c4', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a2'),
         ('00000000-0000-0000-0000-0000000000c5', '00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000a2')
$q$);

SELECT pg_temp.expect_error('membership: the same photo twice in one gallery is rejected', '23505', $q$
  INSERT INTO gallery_photos (id, "galleryId", "photoId")
  VALUES ('00000000-0000-0000-0000-0000000000c6', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a2')
$q$);

-- ------------------------------------------------------------------
-- Publication CHECK constraints
-- ------------------------------------------------------------------
SELECT pg_temp.expect_error('gallery: PUBLISHED without publishedAt is rejected', '23514', $q$
  UPDATE galleries SET status = 'PUBLISHED' WHERE id = '00000000-0000-0000-0000-0000000000b1'
$q$);

SELECT pg_temp.expect_ok('gallery: PUBLISHED with publishedAt is accepted', $q$
  UPDATE galleries SET status = 'PUBLISHED', "publishedAt" = now()
  WHERE id = '00000000-0000-0000-0000-0000000000b1'
$q$);

SELECT pg_temp.expect_error('photo: PUBLISHED without publishedAt is rejected', '23514', $q$
  UPDATE photos SET status = 'PUBLISHED', "processingStatus" = 'READY'
  WHERE id = '00000000-0000-0000-0000-0000000000a4'
$q$);

SELECT pg_temp.expect_error('photo: PUBLISHED while processing is not READY is rejected', '23514', $q$
  UPDATE photos SET status = 'PUBLISHED', "publishedAt" = now()
  WHERE id = '00000000-0000-0000-0000-0000000000a4'
$q$);

SELECT pg_temp.expect_ok('photo: PUBLISHED, READY and with publishedAt is accepted', $q$
  UPDATE photos SET status = 'PUBLISHED', "publishedAt" = now(), "processingStatus" = 'READY'
  WHERE id = '00000000-0000-0000-0000-0000000000a4'
$q$);

SELECT pg_temp.expect_error('photo: ARCHIVED without archivedAt is rejected', '23514', $q$
  UPDATE photos SET status = 'ARCHIVED' WHERE id = '00000000-0000-0000-0000-0000000000a4'
$q$);

SELECT pg_temp.expect_ok('photo: ARCHIVED with archivedAt keeps publishedAt and is accepted', $q$
  UPDATE photos SET status = 'ARCHIVED', "archivedAt" = now()
  WHERE id = '00000000-0000-0000-0000-0000000000a4'
$q$);

SELECT pg_temp.expect_ok('photo: restoring to DRAFT with dates cleared is accepted', $q$
  UPDATE photos SET status = 'DRAFT', "publishedAt" = NULL, "archivedAt" = NULL
  WHERE id = '00000000-0000-0000-0000-0000000000a4'
$q$);

-- ------------------------------------------------------------------
-- Categories
-- ------------------------------------------------------------------
SELECT pg_temp.expect_error('category: deleting a category that galleries use is blocked', '23503', $q$
  DELETE FROM categories WHERE id = '00000000-0000-0000-0000-0000000000d1'
$q$);

SELECT pg_temp.expect_ok('category: deleting an unused category works', $q$
  DELETE FROM categories WHERE id = '00000000-0000-0000-0000-0000000000d2'
$q$);

-- ------------------------------------------------------------------
-- Defaults and column types
-- ------------------------------------------------------------------
SELECT pg_temp.expect_ok('defaults: a new photo is DRAFT, PENDING, with 0 attempts', $q$
  DO $$ BEGIN
    IF NOT EXISTS (
      SELECT 1 FROM photos
      WHERE id = '00000000-0000-0000-0000-0000000000a3'
        AND status = 'DRAFT' AND "processingStatus" = 'PENDING'
        AND "processingAttempts" = 0 AND "isFeatured" = false
    ) THEN
      RAISE EXCEPTION 'unexpected defaults';
    END IF;
  END $$
$q$);

SELECT pg_temp.expect_ok('types: file sizes above 2 GB fit (BigInt is kept)', $q$
  UPDATE photos SET "originalSizeBytes" = 3000000000
  WHERE id = '00000000-0000-0000-0000-0000000000a3'
$q$);

-- ------------------------------------------------------------------
-- Report
-- ------------------------------------------------------------------
\o

SELECT n, outcome, name FROM check_results ORDER BY n;

SELECT count(*) FILTER (WHERE outcome = 'PASS') AS passed,
       count(*) FILTER (WHERE outcome <> 'PASS') AS failed
FROM check_results;

DO $$
DECLARE failed int;
BEGIN
  SELECT count(*) INTO failed FROM check_results WHERE outcome <> 'PASS';
  IF failed > 0 THEN
    RAISE EXCEPTION '% schema check(s) failed. See the list above.', failed;
  END IF;
END $$;

ROLLBACK;