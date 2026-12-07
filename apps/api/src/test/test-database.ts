/**
 * Which database the integration tests may use.
 *
 * The integration tests write and delete rows, so they must never touch the
 * development database. The rules here make that impossible by configuration:
 *
 *  - the test database name must end in "_test";
 *  - it must not be the same database as DATABASE_URL;
 *  - unless TEST_DATABASE_URL is set, it is derived from DATABASE_URL by
 *    changing the database name's "_dev" ending to "_test"
 *    (coconaesh_dev becomes coconaesh_test).
 *
 * Error messages never include passwords.
 */

export interface TestDatabaseEnv {
  DATABASE_URL?: string | undefined;
  TEST_DATABASE_URL?: string | undefined;
}

const TEST_NAME = /^[a-z0-9_]+_test$/;

function parse(value: string, variable: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${variable} is not a valid database URL.`);
  }
  if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") {
    throw new Error(`${variable} must be a PostgreSQL URL.`);
  }
  return url;
}

export function databaseNameOf(url: string): string {
  return decodeURIComponent(parse(url, "database URL").pathname.replace(/^\//, ""));
}

export function resolveTestDatabaseUrl(env: TestDatabaseEnv): string {
  const explicit = env.TEST_DATABASE_URL?.trim();
  const development = env.DATABASE_URL?.trim();

  let testUrl: URL;
  if (explicit) {
    testUrl = parse(explicit, "TEST_DATABASE_URL");
  } else {
    if (!development) {
      throw new Error("Set DATABASE_URL (or TEST_DATABASE_URL) to run the integration tests.");
    }
    testUrl = parse(development, "DATABASE_URL");
    const name = databaseNameOf(development);
    if (!name.endsWith("_dev")) {
      throw new Error(
        'Cannot derive a test database: the DATABASE_URL database name does not end in "_dev". Set TEST_DATABASE_URL to a database whose name ends in "_test".',
      );
    }
    testUrl.pathname = `/${name.slice(0, -"_dev".length)}_test`;
  }

  const testName = databaseNameOf(testUrl.toString());
  if (!TEST_NAME.test(testName)) {
    throw new Error(
      `Refusing to use database "${testName}" for tests: its name must be lowercase letters, digits and underscores, and end in "_test".`,
    );
  }

  if (development) {
    const devUrl = parse(development, "DATABASE_URL");
    if (devUrl.host === testUrl.host && databaseNameOf(development) === testName) {
      throw new Error("Refusing to run tests against the development database.");
    }
  }

  return testUrl.toString();
}