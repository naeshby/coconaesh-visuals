-- Phase 2A.5 schema verification: processing lease, attempt rule, derivative profile.
--
-- Run against a THROWAWAY database that has every migration applied:
--   docker exec -i coconaesh-postgres psql -U coconaesh -d coconaesh_migcheck -v ON_ERROR_STOP=1 < infrastructure/scripts/verify-phase2a5-schema.sql
--
-- Everything runs in one transaction that is rolled back at the end. A failed
-- check raises an error and stops the script. Success prints PASS lines and
-- "ALL 14 CHECKS PASSED".

\set ON_ERROR_STOP on

BEGIN;

-- Inserts a minimal photograph and returns its id.
CREATE FUNCTION pg_temp.mk_photo(p_n integer, p_status text, p_lease uuid, p_attempts integer)
RETURNS uuid
LANGUAGE plpgsql
AS $fn$
DECLARE
  v_id uuid := gen_random_uuid();
BEGIN
  INSERT INTO photos (
    "id", "originalFilename", "originalKey", "originalSizeBytes", "checksumSha256",
    "width", "height", "processingStatus", "processingAttempts", "processingLeaseId",
    "processingStartedAt", "updatedAt"
  ) VALUES (
    v_id, 'verify-' || p_n || '.jpg', 'verify-key-' || p_n, 1000, 'verify-sha-' || p_n,
    6000, 4000, p_status::"PhotoProcessingStatus", p_attempts, p_lease,
    CASE WHEN p_status = 'PROCESSING' THEN now() END, now()
  );
  RETURN v_id;
END
$fn$;

-- The statement must succeed.
CREATE FUNCTION pg_temp.expect_accepted(p_label text, p_sql text)
RETURNS void
LANGUAGE plpgsql
AS $fn$
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'FAIL %: rejected with: %', p_label, SQLERRM;
  END;
  RAISE NOTICE 'PASS %', p_label;
END
$fn$;

-- The statement must be rejected by exactly the named CHECK constraint.
CREATE FUNCTION pg_temp.expect_rejected(p_label text, p_sql text, p_constraint text)
RETURNS void
LANGUAGE plpgsql
AS $fn$
DECLARE
  v_name text;
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN check_violation THEN
    GET STACKED DIAGNOSTICS v_name = CONSTRAINT_NAME;
    IF v_name IS DISTINCT FROM p_constraint THEN
      RAISE EXCEPTION 'FAIL %: rejected by % instead of %', p_label, v_name, p_constraint;
    END IF;
    RAISE NOTICE 'PASS %', p_label;
    RETURN;
  END;
  RAISE EXCEPTION 'FAIL %: was accepted but must be rejected by %', p_label, p_constraint;
END
$fn$;

-- 01 columns
DO $t$
BEGIN
  IF (SELECT count(*) FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'photos'
        AND column_name = 'processingLeaseId' AND data_type = 'uuid' AND is_nullable = 'YES') <> 1 THEN
    RAISE EXCEPTION 'FAIL 01: photos.processingLeaseId is missing, not uuid or not nullable';
  END IF;
  IF (SELECT count(*) FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'photo_derivatives'
        AND column_name = 'processingProfile' AND data_type = 'text' AND is_nullable = 'YES') <> 1 THEN
    RAISE EXCEPTION 'FAIL 01: photo_derivatives.processingProfile is missing, not text or not nullable';
  END IF;
  RAISE NOTICE 'PASS 01 both new columns exist, are nullable and have the right types';
END
$t$;

-- 02 constraints (the two new ones and the four from Phase 2A.3)
DO $t$
BEGIN
  IF (SELECT count(*) FROM pg_constraint
      WHERE contype = 'c' AND conname IN (
        'photos_processing_lease_matches_status',
        'photos_processing_attempts_not_negative',
        'galleries_published_requires_published_at',
        'photos_published_requires_published_at',
        'photos_published_requires_ready',
        'photos_archived_requires_archived_at')) <> 6 THEN
    RAISE EXCEPTION 'FAIL 02: one of the six CHECK constraints is missing';
  END IF;
  RAISE NOTICE 'PASS 02 all six CHECK constraints exist';
END
$t$;

-- 03 to 10: lease and attempts
SELECT pg_temp.expect_accepted('03 PENDING without a lease is accepted',
  $q$SELECT pg_temp.mk_photo(3, 'PENDING', NULL, 0)$q$);

SELECT pg_temp.expect_accepted('04 PROCESSING with a lease is accepted',
  $q$SELECT pg_temp.mk_photo(4, 'PROCESSING', gen_random_uuid(), 1)$q$);

SELECT pg_temp.expect_rejected('05 PROCESSING without a lease is rejected',
  $q$SELECT pg_temp.mk_photo(5, 'PROCESSING', NULL, 1)$q$,
  'photos_processing_lease_matches_status');

SELECT pg_temp.expect_rejected('06 READY with a lease is rejected',
  $q$SELECT pg_temp.mk_photo(6, 'READY', gen_random_uuid(), 1)$q$,
  'photos_processing_lease_matches_status');

SELECT pg_temp.expect_rejected('07 FAILED with a lease is rejected',
  $q$SELECT pg_temp.mk_photo(7, 'FAILED', gen_random_uuid(), 1)$q$,
  'photos_processing_lease_matches_status');

SELECT pg_temp.expect_rejected('08 PENDING with a lease is rejected',
  $q$SELECT pg_temp.mk_photo(8, 'PENDING', gen_random_uuid(), 0)$q$,
  'photos_processing_lease_matches_status');

SELECT pg_temp.expect_rejected('09 negative attempts are rejected',
  $q$SELECT pg_temp.mk_photo(9, 'PENDING', NULL, -1)$q$,
  'photos_processing_attempts_not_negative');

SELECT pg_temp.expect_accepted('10 attempts of 0 and 3 are accepted',
  $q$SELECT pg_temp.mk_photo(10, 'PENDING', NULL, 0), pg_temp.mk_photo(110, 'PENDING', NULL, 3)$q$);

-- 11 and 12: completion must clear the lease
DO $t$
DECLARE
  v_ok uuid := pg_temp.mk_photo(11, 'PROCESSING', gen_random_uuid(), 1);
  v_bad uuid := pg_temp.mk_photo(12, 'PROCESSING', gen_random_uuid(), 1);
BEGIN
  PERFORM pg_temp.expect_accepted('11 READY with the lease cleared is accepted',
    format('UPDATE photos SET "processingStatus" = ''READY'', "processingLeaseId" = NULL WHERE id = %L', v_ok));
  PERFORM pg_temp.expect_rejected('12 READY with the lease left in place is rejected',
    format('UPDATE photos SET "processingStatus" = ''READY'' WHERE id = %L', v_bad),
    'photos_processing_lease_matches_status');
END
$t$;

-- 13: derivative profile is optional and stored
DO $t$
DECLARE
  v_photo uuid := pg_temp.mk_photo(13, 'PENDING', NULL, 0);
BEGIN
  PERFORM pg_temp.expect_accepted('13a derivative without a profile is accepted',
    format('INSERT INTO photo_derivatives ("id","photoId","variant","format","storageKey","width","height","sizeBytes","updatedAt") VALUES (gen_random_uuid(), %L, ''WATERMARKED_THUMBNAIL'', ''AVIF'', ''verify-derivative-1'', 480, 320, 1000, now())', v_photo));
  PERFORM pg_temp.expect_accepted('13b derivative with a profile is accepted',
    format('INSERT INTO photo_derivatives ("id","photoId","variant","format","storageKey","width","height","sizeBytes","processingProfile","updatedAt") VALUES (gen_random_uuid(), %L, ''WATERMARKED_THUMBNAIL'', ''WEBP'', ''verify-derivative-2'', 480, 320, 1000, ''pp1-'' || repeat(''a'', 32), now())', v_photo));
END
$t$;

-- 14: an earlier rule still holds next to the new ones
DO $t$
DECLARE
  v_id uuid := pg_temp.mk_photo(14, 'PROCESSING', gen_random_uuid(), 1);
BEGIN
  PERFORM pg_temp.expect_rejected('14 a PROCESSING photograph still cannot be PUBLISHED',
    format('UPDATE photos SET "status" = ''PUBLISHED'', "publishedAt" = now() WHERE id = %L', v_id),
    'photos_published_requires_ready');
END
$t$;

DO $t$
BEGIN
  RAISE NOTICE 'ALL 14 CHECKS PASSED';
END
$t$;

ROLLBACK;