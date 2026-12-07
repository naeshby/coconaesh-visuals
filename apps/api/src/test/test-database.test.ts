import { describe, expect, it } from "vitest";
import { databaseNameOf, resolveTestDatabaseUrl } from "./test-database.js";

const DEV = "postgresql://coconaesh:s3cret@localhost:5432/coconaesh_dev?schema=public";

describe("resolveTestDatabaseUrl", () => {
  it("derives the test database from the development URL, keeping everything else", () => {
    expect(resolveTestDatabaseUrl({ DATABASE_URL: DEV })).toBe(
      "postgresql://coconaesh:s3cret@localhost:5432/coconaesh_test?schema=public",
    );
  });

  it("uses TEST_DATABASE_URL when it is set", () => {
    const explicit = "postgresql://tester:pw@db.internal:5433/photos_test";
    expect(resolveTestDatabaseUrl({ DATABASE_URL: DEV, TEST_DATABASE_URL: explicit })).toBe(explicit);
  });

  it("works with only TEST_DATABASE_URL", () => {
    const explicit = "postgresql://tester:pw@localhost:5432/x_test";
    expect(resolveTestDatabaseUrl({ TEST_DATABASE_URL: explicit })).toBe(explicit);
  });

  it("ignores a blank TEST_DATABASE_URL", () => {
    expect(resolveTestDatabaseUrl({ DATABASE_URL: DEV, TEST_DATABASE_URL: "  " })).toContain(
      "/coconaesh_test",
    );
  });

  it("refuses an explicit URL whose database does not end in _test", () => {
    expect(() =>
      resolveTestDatabaseUrl({ DATABASE_URL: DEV, TEST_DATABASE_URL: DEV }),
    ).toThrow(/_test/);
    expect(() =>
      resolveTestDatabaseUrl({ TEST_DATABASE_URL: "postgresql://u:p@localhost/production" }),
    ).toThrow(/_test/);
  });

  it("refuses a name with unexpected characters", () => {
    expect(() =>
      resolveTestDatabaseUrl({ TEST_DATABASE_URL: 'postgresql://u:p@localhost/x"; DROP_test' }),
    ).toThrow(/lowercase letters/);
    expect(() =>
      resolveTestDatabaseUrl({ TEST_DATABASE_URL: "postgresql://u:p@localhost/UPPER_test" }),
    ).toThrow(/lowercase letters/);
  });

  it("refuses to derive a name when the development database does not end in _dev", () => {
    expect(() =>
      resolveTestDatabaseUrl({ DATABASE_URL: "postgresql://u:p@localhost:5432/coconaesh" }),
    ).toThrow(/TEST_DATABASE_URL/);
  });

  it("refuses when the test and development databases are the same", () => {
    const same = "postgresql://u:p@localhost:5432/coconaesh_test";
    expect(() =>
      resolveTestDatabaseUrl({ DATABASE_URL: same, TEST_DATABASE_URL: same }),
    ).toThrow(/development database/);
  });

  it("fails clearly when nothing is configured or the URL is not PostgreSQL", () => {
    expect(() => resolveTestDatabaseUrl({})).toThrow(/DATABASE_URL/);
    expect(() => resolveTestDatabaseUrl({ DATABASE_URL: "not a url" })).toThrow(/valid database URL/);
    expect(() => resolveTestDatabaseUrl({ DATABASE_URL: "mysql://u:p@localhost/a_dev" })).toThrow(
      /PostgreSQL/,
    );
  });

  it("never puts the password in an error message", () => {
    const attempts: Array<() => unknown> = [
      () => resolveTestDatabaseUrl({ DATABASE_URL: "postgresql://u:s3cret@localhost/coconaesh" }),
      () => resolveTestDatabaseUrl({ TEST_DATABASE_URL: "postgresql://u:s3cret@localhost/prod" }),
      () => resolveTestDatabaseUrl({ DATABASE_URL: "mysql://u:s3cret@localhost/a" }),
    ];
    for (const attempt of attempts) {
      try {
        attempt();
        throw new Error("expected a failure");
      } catch (error) {
        expect((error as Error).message).not.toContain("s3cret");
      }
    }
  });
});

describe("databaseNameOf", () => {
  it("returns the database name", () => {
    expect(databaseNameOf(DEV)).toBe("coconaesh_dev");
  });
});